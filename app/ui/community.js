import { EMBLEMS, TEAMS, RACE_M } from '../data/community.js';
import { save, persist } from '../data/save.js';
import { playerToken } from './leaderboard.js';
import { lang, t } from '../i18n.js';
import { audio } from '../game/audio.js';

const l = (en, sw) => (lang === 'sw' ? sw : en);
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const button = (op, label, value = '') =>
  `<button type="button" data-op="${op}" data-value="${esc(value)}">${label}</button>`;
const field = (name, label, n = 16) =>
  `<input name="${name}" maxlength="${n}" placeholder="${label}" aria-label="${label}" autocomplete="off">`;
const fmt = (n) => Number(n).toLocaleString();

async function request(op, fields = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch('/api/scores', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'community', token: op === 'watch' ? undefined : playerToken(), op, ...fields }),
      signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(t(data.error)), { status: response.status });
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

const tabs = () => [l('Race', 'Mbio'), l('Friends', 'Marafiki'), l('Clubs', 'Vilabu'), l('Weekend', 'Wikendi')];
const codeField = () => field('code', l('8-character code', 'Msimbo wa herufi 8'), 8);
const watch = () => button('watch', l('Watch', 'Tazama'));
const nameForm = () => `<section><h3>${l('Choose a runner name', 'Chagua jina la mkimbiaji')}</h3>
  ${field('name', t('Your name'))}${button('register', t('Save'))}</section>
  <section>${codeField()}${watch()}</section>`;

function pane(data, tab) {
  if (!data) return nameForm();
  const { me, friends, invites, members, clubs, regions, period } = data;
  if (tab === 0)
    return `<section class="race-hero">
    <small>500 M · SERENGETI</small><h3>${l('Head to head', 'Ana kwa ana')}</h3>
    <p>${l('Collect seeds to run faster. First to 500 m wins. If both crash, the longer distance wins. No revives or prizes.', 'Kusanya mbegu kuongeza kasi. Wa kwanza kufika mita 500 anashinda. Wote wakianguka, aliyefika mbali anashinda. Hakuna nafasi ya pili au zawadi.')}</p>
    ${button('host', l('Create race', 'Anzisha mbio'))}</section>
    ${invites.map((i) => `<section>${esc(i.name)} · ${esc(i.code)} ${button('join', l('Accept race', 'Kubali mbio'), i.code)}</section>`).join('')}
    <section><h3>${l('Have a room code?', 'Una msimbo wa mbio?')}</h3>${codeField()}
    <div class="social-pair">${button('join', l('Join', 'Jiunge'))}${watch()}</div></section>
    <section><h3>${t('Profile')} · ${esc(me.name)}</h3>
    <p>${l('Choose an emblem and the team to represent. No location tracking.', 'Chagua nembo na timu utakayowakilisha. Hatufuatilii eneo lako.')}</p>
    <div class="social-pair"><select name="emblem" aria-label="${l('Emblem', 'Nembo')}">${EMBLEMS.map((e) => `<option ${e === me.emblem ? 'selected' : ''}>${e}</option>`).join('')}</select>
    <select name="region" aria-label="${l('Region', 'Mkoa')}"><option value="">${l('No region', 'Bila mkoa')}</option>${TEAMS.map((r) => `<option ${r === me.region ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
    ${button('profile', l('Save profile', 'Hifadhi wasifu'))}</section>`;
  if (tab === 1)
    return `<section>${field('name', l('Exact runner name', 'Jina la mkimbiaji'))}${button('request', l('Add friend', 'Ongeza rafiki'))}</section>
    ${friends
      .map(
        (f) => `<section><h3>${esc(f.emblem || '🐾')} ${esc(f.name)}</h3>
    <p>${f.accepted ? `${t('Best score')} ${fmt(f.best)} · ${l('Your wins / losses', 'Ushindi / kushindwa')} ${f.wins} / ${f.losses}` : f.sender === me.id ? l('Request sent', 'Ombi limetumwa') : l('Friend request', 'Ombi la urafiki')}</p>
    <div class="social-pair">${f.accepted ? button('host', l('Race', 'Shindana'), f.id) : f.sender !== me.id ? button('accept', l('Accept', 'Kubali'), f.id) : ''}
    ${button('remove', f.accepted ? l('Unfriend', 'Ondoa rafiki') : l('Cancel', 'Ghairi'), f.id)}</div></section>`,
      )
      .join('')}
    <p>${l('Refresh to see new requests. Race invitations appear in Race.', 'Onyesha upya kuona maombi. Mialiko ya mbio ipo kwenye Mbio.')}</p>`;
  if (tab === 2)
    return me.club
      ? `<section><h3>${esc(me.clubName)}</h3>
    <p>${l('Share this code with teammates', 'Wape wenzako msimbo huu')}</p>
    <b class="race-code">${esc(me.club)}</b>
    ${members.map((m) => `<div class="team-row">${esc(m.emblem)} ${esc(m.name)}</div>`).join('')}
    ${button('leaveClub', l('Leave club', 'Ondoka kwenye klabu'))}</section>`
      : `<section><h3>${l('Start a club', 'Unda klabu')}</h3>${field('name', l('Club name', 'Jina la klabu'), 24)}${button('createClub', l('Create club', 'Unda klabu'))}</section>
    <section>${codeField()}${button('joinClub', l('Join club', 'Jiunge na klabu'))}</section>`;
  const board = (heading, rows) =>
    `<section><h3>${heading}</h3>${
      rows
        .map(
          (r, i) => `<div class="team-row">
    <span>${i + 1}. ${esc(r.name)} · ${r.runners}</span><b>${fmt(r.score)}</b></div>`,
        )
        .join('') || l('No scores yet', 'Hakuna matokeo bado')
    }</section>`;
  return `<section><h3>${period.active ? l('Live weekend', 'Wikendi hii') : l('Last weekend', 'Wikendi iliyopita')} · ${esc(period.saturday)}</h3>
    <p>${l('Saturday and Sunday in Dar. Choose your region in Race. Each team adds the best posted score per member, capped at ×10. Live duels are separate.', 'Jumamosi na Jumapili kwa saa za Dar. Chagua mkoa kwenye Mbio. Kila timu hujumlisha pointi bora za kila mwanachama kwa kizidishi hadi ×10. Mbio za ana kwa ana ni tofauti.')}</p></section>
    ${board(l('Regions', 'Mikoa'), regions)}${board(l('Running clubs', 'Vilabu vya mbio'), clubs)}`;
}

export function openCommunity(ui, backIcon) {
  const el = document.createElement('div');
  el.className = 'screen scrim-full community';
  el.innerHTML = `<div class="sheet-head">${button('back', backIcon)}<h2>${l('Community', 'Jamii')}</h2>${button('home', '↻')}</div>
    <div class="social-tabs">${tabs()
      .map((label, i) => button('tab', label, i))
      .join('')}</div>
    <div role="status"></div><div class="sheet-body"></div>`;
  el.querySelector('[data-op=back]').setAttribute('aria-label', t('Back'));
  el.querySelector('[data-op=home]').setAttribute('aria-label', l('Refresh', 'Onyesha upya'));
  const body = el.querySelector('.sheet-body'),
    status = el.querySelector('[role=status]');
  let tab = 0,
    data = null,
    busy = false;
  const render = () => {
    el.querySelector('.social-tabs').style.display = data ? '' : 'none';
    body.innerHTML = pane(data, tab);
    body.scrollTop = 0;
    el.querySelectorAll('[data-op=tab]').forEach((b, i) => b.setAttribute('aria-pressed', String(i === tab)));
  };
  async function act(op, value = '') {
    if (op === 'back') return el.remove();
    if (busy) return;
    if (op === 'tab') {
      tab = Number(value);
      status.textContent = '';
      render();
      return;
    }
    busy = true;
    status.textContent = '…';
    const input = (k) => body.querySelector('[name="' + k + '"]')?.value.trim() || '';
    const name = input('name'),
      code = value || input('code');
    try {
      if (op === 'register') {
        if (!name || !(await ui.claimName(name, { quiet: true })).ok)
          throw Object.assign(Error(l('Choose another name', 'Chagua jina jingine')), { status: 400 });
        op = 'home';
      }
      if (['host', 'join', 'watch'].includes(op)) {
        const room = await request(op, op === 'host' ? { invite: value ? Number(value) : null } : { code });
        if (!el.isConnected) return;
        el.remove();
        return raceRoom(ui, room);
      }
      data = await request(op, { name, code, id: Number(value), emblem: input('emblem'), region: input('region') });
      if (!el.isConnected) return;
      save.emblem = data.me.emblem || '🐾';
      persist();
      render();
      status.textContent = op === 'home' ? '' : l('Saved', 'Imehifadhiwa');
    } catch (err) {
      if (err.status === 403 && op === 'home') {
        data = null;
        render();
      }
      status.textContent = err.status
        ? err.message
        : l('Check your connection and retry.', 'Angalia mtandao na ujaribu tena.');
    } finally {
      busy = false;
    }
  }
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) {
      audio.unlock();
      act(b.dataset.op, b.dataset.value);
    }
  };
  ui.overlay(el);
  render();
  if (save.name) act('home');
}

function raceRoom(ui, room) {
  const el = document.createElement('div');
  el.className = 'screen scrim-full community race-room';
  const { code, slot } = room,
    other = slot === 'a' ? 'b' : 'a';
  const game = ui.game;
  let playing = false,
    stopped = false,
    timer,
    launch,
    pending = false,
    queued = null,
    failedAt = 0;
  const name = (s) => esc(room[s].name || l('Waiting…', 'Inasubiri…'));
  const live = () => !room.closed && room.start && room.now >= room.start;
  function draw() {
    if (playing && !room.closed) {
      const rival = room[other];
      const chip = ui.hud?.querySelector('.live-gap');
      if (chip) chip.textContent = rival.name + ' · ' + rival.distance + 'm' + (rival.out ? ' ✕' : '');
      return;
    }
    const title = room.closed
      ? room.winner
        ? '🏆 ' + name(room.winner)
        : l('Draw or cancelled', 'Sare au imeghairiwa')
      : live()
        ? l('Live race', 'Mbio zinaendelea')
        : room.start
          ? l('Get ready!', 'Jiandae!')
          : l('Race room', 'Chumba cha mbio');
    el.innerHTML = `<div class="sheet-body"><section class="race-hero">
      <small>${slot ? '500 M · SERENGETI' : l('SPECTATOR', 'MTAZAMAJI')}</small><h3>${title}</h3>
      <b class="race-code">${code}</b>
      <p>${room.start ? '' : l('Give the code to a rival or spectator. The host starts the race.', 'Mpe mpinzani au mtazamaji msimbo. Mwenyeji huanzisha mbio.')}</p>
      ${['a', 'b']
        .map(
          (
            s,
          ) => `<div class="team-row"><span>${name(s)}</span><b>${room[s].distance} m ${room[s].out ? '⚑' : ''}</b></div>
        <progress value="${room[s].distance}" max="${RACE_M}"></progress>`,
        )
        .join('')}
      ${room.start && !live() && !room.closed ? `<h3>${Math.ceil((room.start - room.now) / 1000)}</h3>` : ''}
      ${!room.closed && !room.start && room.b.name && slot === 'a' ? button('start', l('Start race', 'Anzisha mbio')) : ''}
      ${button('leave', room.closed ? t('Back') : l('Leave', 'Ondoka'))}</section></div>`;
  }
  function finish() {
    queued = null;
    clearTimeout(launch);
    if (playing) {
      ui.removeHud();
      game.toMenu();
      playing = false;
    }
    el.hidden = false;
    el.style.display = '';
    draw();
  }
  function begin() {
    if (stopped || room.closed || playing || !slot || room[slot].out) return;
    playing = true;
    el.style.display = 'none';
    ui.beginDuel(room);
    draw();
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(launch);
    if (playing) ui.removeHud();
    game.linkedRoute = null;
    game.linkedStart = null;
    ui.duel = null;
    el.remove();
    ui.title();
  }
  async function poll(force) {
    if (stopped || room.closed) return;
    // A tap or finish during an in-flight distance report must not wait another second.
    if (pending) {
      queued = force || 'tick';
      return;
    }
    pending = true;
    clearTimeout(timer);
    try {
      const out = playing && ['dying', 'over', 'finishing'].includes(game.state);
      const op = force || (!slot ? 'watch' : playing ? 'tick' : 'poll');
      const next = await request(op, { code, distance: Math.min(RACE_M, Math.floor(game.D)), out });
      if (stopped) return;
      room = next;
      failedAt = 0;
      if (room.closed || (playing && room[slot].out)) finish();
      else {
        if (slot && room.start && !launch && !room[slot].out)
          launch = setTimeout(begin, Math.max(0, room.start - room.now));
        draw();
      }
    } catch (err) {
      if (stopped) return;
      failedAt ||= Date.now();
      if (err.status === 404 || Date.now() - failedAt > 15000) {
        stop();
        ui.toast('📡', l('Race unavailable', 'Mbio hazipatikani'));
        return;
      }
      if (playing) ui.hud.querySelector('.live-gap').textContent = l('Reconnecting…', 'Inaunganisha…');
      else el.querySelector('small').textContent = l('Reconnecting…', 'Inaunganisha…');
    } finally {
      pending = false;
      if (!stopped && !room.closed) {
        const next = queued;
        queued = null;
        timer = setTimeout(() => poll(next), failedAt ? 2200 : next ? 0 : room.start ? 950 : 1600);
      }
    }
  }
  const leave = () => {
    if (slot && !room.closed) request('leave', { code }).catch(() => {});
    stop();
  };
  el.onclick = (e) => {
    const op = e.target.closest('button')?.dataset.op;
    if (op === 'leave') leave();
    if (op === 'start') poll('start');
  };
  ui.duel = { leave, report: () => poll('tick') };
  ui.overlay(el);
  draw();
  if (!room.closed) poll();
}
