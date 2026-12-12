/**
 * The game's preference starts on; browser permission is separate and can only be
 * requested from an explicit player action. An explicit off survives reloads.
 */
import { save, persist } from '../data/save.js';
import { lang } from '../i18n.js';
import { device, standalone } from './install.js';
import { playerToken } from './leaderboard.js';

const hasPush = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const NOTIFICATION_PREF_KEY = 'kimbia.notify.v1';
export function notificationsWanted() {
  try {
    const value = localStorage.getItem(NOTIFICATION_PREF_KEY);
    if (value === 'on' || value === 'off') return value === 'on';
  } catch { /* use the saved preference when storage is unavailable */ }
  return save.notify !== false;
}

function setNotificationPreference(wanted) {
  // A separate key prevents another tab's stale game save from undoing an opt-out.
  try { localStorage.setItem(NOTIFICATION_PREF_KEY, wanted ? 'on' : 'off'); } catch { /* best effort */ }
  save.notify = wanted;
  persist();
}
let registered = false;

export function notifyState() {
  if (!notificationsWanted()) return 'off';
  if (device.platform === 'ios' && !standalone()) return device.iosVersion >= 16.4 || device.safariVersion >= 16 ? 'ios-install' : 'no';
  if (!hasPush()) return 'no';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'granted' && registered) return 'on';
  return 'yes';
}

let ready = null;
let readyAsk = null;
export async function pushReady() {
  readyAsk ??= api().then((d) => (ready = d.publicKey || '')).catch(() => (readyAsk = null, ''));
  return !!(await readyAsk);
}
export const pushReadyNow = () => !!ready;

async function api(body) {
  const res = await fetch('/api/push', {
    method: body ? 'POST' : 'GET',
    headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Notifications are unavailable.'), { status: res.status });
  return data;
}

function keyBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Serialize registration and removal so an opt-out can't be overwritten by a late POST.
let pending = Promise.resolve();
function ordered(fn) {
  const job = pending.then(fn);
  pending = job.catch(() => {});
  return job;
}

async function startSubscription() {
  if (!notificationsWanted() || Notification.permission !== 'granted') return 'off';
  if (!(await pushReady())) throw Object.assign(new Error('Notifications are unavailable.'), { status: 503 });
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.active || !reg.pushManager) throw new Error('Notifications are unavailable.');
  let sub = await reg.pushManager.getSubscription();
  if (!notificationsWanted()) return 'off';
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(ready) });
  if (!notificationsWanted()) return 'off';
  await api({ action: 'subscribe', token: playerToken(), subscription: sub.toJSON(), lang });
  registered = notificationsWanted();
  return registered ? 'on' : 'off';
}

async function removeSubscription() {
  const reg = await navigator.serviceWorker?.getRegistration?.();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  await Promise.allSettled([
    api({ action: 'unsubscribe', endpoint: sub.endpoint }),
    sub.unsubscribe(),
  ]);
}

export async function enableNotifications() {
  const state = notifyState();
  if (state !== 'yes') return state;
  if (!pushReadyNow()) throw new Error('Notifications are unavailable.');
  // Don't put network or service-worker waits before the user-gesture-sensitive call.
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  return ordered(startSubscription);
}

export function enableNotificationPreference() {
  setNotificationPreference(true);
  return refreshNotifications();
}

export function disableNotifications() {
  setNotificationPreference(false);
  registered = false;
  return ordered(removeSubscription);
}

/** Restore granted subscriptions, and retry removal if the last opt-out happened offline. */
export function refreshNotifications() {
  if (!hasPush()) return Promise.resolve();
  return ordered(async () => {
    try {
      if (!notificationsWanted()) {
        registered = false;
        await removeSubscription();
      }
      else if (Notification.permission === 'granted') await startSubscription();
    } catch {
      // The next visit or reconnection retries; the preference is not changed here.
    }
  });
}
