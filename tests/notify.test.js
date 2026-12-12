import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ save: {}, persist: vi.fn(), device: { platform: 'android' }, standalone: vi.fn() }));
vi.mock('../app/data/save.js', () => ({ save: st.save, persist: st.persist }));
vi.mock('../app/i18n.js', () => ({ lang: 'sw' }));
vi.mock('../app/ui/install.js', () => ({ device: st.device, standalone: st.standalone }));
vi.mock('../app/ui/leaderboard.js', () => ({ playerToken: () => 'test-player' }));

let api, permission, subscribe, unsubscribe, current;
beforeEach(() => {
  vi.resetModules();
  delete st.save.notify;
  st.persist.mockClear();
  st.device.platform = 'android';
  st.standalone.mockReturnValue(false);
  current = null;
  unsubscribe = vi.fn(async () => { current = null; });
  subscribe = vi.fn(async () => {
    current = { endpoint: 'https://push.example.test/device', toJSON() { return { endpoint: this.endpoint }; }, unsubscribe };
    return current;
  });
  const reg = { active: true, pushManager: { getSubscription: async () => current, subscribe } };
  permission = {
    permission: 'default',
    requestPermission: vi.fn(async () => (permission.permission = 'granted')),
  };
  api = vi.fn(async (_url, req) => ({ ok: true, json: async () => req.method === 'GET' ? { publicKey: 'dGVzdA' } : {} }));
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => reg } });
  vi.stubGlobal('window', { Notification: permission, PushManager: true });
  vi.stubGlobal('Notification', permission);
  vi.stubGlobal('fetch', api);
  const storage = new Map();
  vi.stubGlobal('localStorage', { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

describe('notification preference and browser permission', () => {
  it('defaults the preference on without asking at startup; asks directly on explicit enable', async () => {
    const n = await import('../app/ui/notify.js');
    expect(n.notificationsWanted()).toBe(true);
    expect(n.notifyState()).toBe('yes');
    await n.refreshNotifications();
    expect(permission.requestPermission).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
    await n.pushReady();
    const enabled = n.enableNotifications();
    expect(permission.requestPermission).toHaveBeenCalledOnce();
    await expect(enabled).resolves.toBe('on');
    expect(subscribe).toHaveBeenCalledOnce();
    expect(n.notifyState()).toBe('on');
  });

  it('restores a previously granted browser without prompting', async () => {
    permission.permission = 'granted';
    const n = await import('../app/ui/notify.js');
    await n.refreshNotifications();
    expect(n.notifyState()).toBe('on');
    expect(permission.requestPermission).not.toHaveBeenCalled();
  });

  it('unsubscribes, preserves off on another load, and permits re-enabling', async () => {
    permission.permission = 'granted';
    const n = await import('../app/ui/notify.js');
    await n.refreshNotifications();
    await n.disableNotifications();
    expect(st.save.notify).toBe(false);
    expect(st.persist).toHaveBeenCalled();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(api.mock.calls.map(([, req]) => req.body && JSON.parse(req.body).action)).toContain('unsubscribe');
    // Another tab can overwrite the main game save with an older copy.
    st.save.notify = true;
    vi.resetModules();
    const next = await import('../app/ui/notify.js');
    await next.refreshNotifications();
    expect(next.notifyState()).toBe('off');
    expect(subscribe).toHaveBeenCalledOnce();
    await next.enableNotificationPreference();
    expect(next.notifyState()).toBe('on');
    expect(subscribe).toHaveBeenCalledTimes(2);
  });

  it('respects browser denial without resetting the preference or subscribing', async () => {
    permission.permission = 'denied';
    const n = await import('../app/ui/notify.js');
    await n.refreshNotifications();
    expect(n.notificationsWanted()).toBe(true);
    expect(n.notifyState()).toBe('blocked');
    await expect(n.enableNotifications()).resolves.toBe('blocked');
    expect(permission.requestPermission).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });
});
