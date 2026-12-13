import { openCommunity } from './community.js';
import { careerSummary, openCareer } from './career.js';
import { LEVELS, levelOf, mastery, recordRun } from '../data/career.js';
import { CHARGE, SKILLS, SECOND_SKILL_M, REFILL_PRICE, canRefill, refillSkill } from '../game/trail.js';
import { comboWindow, nextCombo } from '../game/combo.js';
import { RUNNERS, ALLIES, ALLY_IDS, UPGRADE_COSTS, INTRO, OUTFITS, LEGENDS, outfitId, HUNT_WORDS, BOOSTS, DERBY, REFERRAL, TUTORIAL, SHOP_PACKS, MAX_REVIVES, REVIVE_COSTS, EARNED_HEARTS, derbyLive, derbyShown, wearable } from '../data/content.js';
import { TIKTOK_ICON, captureInvite, fetchInviter, fetchInvites, fetchSocial, inviteLink, tiktokUrl } from './social.js';
import { bettableSeeds, checkOrder, heartsTotal, onSaleNow, shopReady, shopReadyNow, startCheckout, syncWallet, tsh, useHeart } from './shop.js';
import { adoptSide, fetchDerby, joinSide, km } from './derby.js';
import { applyUpdate, markUpdateSeen, unseenUpdate, updateWaiting } from './updates.js';
import { ago, describe, fetchInbox, markInboxRead, unreadCount } from './inbox.js';
import { NAME_ATTRS, bindNameField, clampName } from './namefield.js';
import { REGIONS, COUNTRIES, regionIndexAt } from '../data/regions.js';
import {
  save, persist, ensureMissions, checkMissions, claimMissionSet, multiplier, claimDaily, dailyReward, dailyDue, hasProgress,
  collectMission, skipMission, skipCost, setBonus, missionSetReady, uncollected,
} from '../data/save.js';
import { audio } from '../game/audio.js';
import { challengeUrl, makeCard, shareText } from './share.js';
import { BOARD_PAGE, fetchBoard, leaveDecision, postScore, renderRows, rowHtml, runnerName, scoreSavePlan } from './leaderboard.js';
import { DAILY_RUN_M, darDay, ghostFrom, huntWord, parseShareLink, routeForLink, weekPark } from '../data/daily.js';
import { disableNotifications, enableNotificationPreference, enableNotifications, notificationsWanted, notifyState, pushReady, pushReadyNow } from './notify.js';
import { MEDAL, PRIZES, closesAt, collectPrizes, ordinal, periodName, timeLeft } from './prizes.js';
import {
  STAKES, acceptBet, challengeKey, collectBets, createChallenge, fetchChallenge, finishBet, isChallengeDone, linkOrigin,
  markChallengeDone, rememberChallengeDone, withoutChallenge,
} from './challenges.js';
import { install, device, standalone } from './install.js';
import { VIEW_MIN, VIEW_MAX } from '../game/game.js';
import { recoverRunner, setRecoveryPin, syncSave } from './account.js';
import { applyProgress, carryCodeIntoInstall, cleanCode, createProgressCode, fetchProgress, prettyCode, restoreLink } from './transfer.js';
import { onLoading } from '../game/loading.js';
import { t, missionText, shareMessage, lang, LANGS, setLang } from '../i18n.js';

const $ = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const fmt = (n) => Math.floor(n).toLocaleString();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CHARM_COST = 300; // seeds for one Ngao shield charm

/** The moves, for the controls card and How to play (gestures animate in styles.css). */
const CONTROLS = [
  { g: 'lr', act: 'lane', label: 'Swipe ← → to change lane', why: 'Dodge boulders, rhinos and trucks.' },
  { g: 'up', act: 'up', label: 'Swipe ↑ to jump', why: 'Leap over logs and rivers.' },
  { g: 'down', act: 'down', label: 'Swipe ↓ to slide', why: 'Duck under branches and gates.' },
];

/** The keyboard version of a move, on computers only. */
function desktopKeys(act) {
  if (typeof matchMedia !== 'function' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return '';
  return { lane: t('← → or A D keys'), up: t('↑, W or Space'), down: t('↓ or S') }[act] ?? '';
}

const outline = path => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const ICON = {
  runner: outline('M15 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0M4 10l4-3 5 1 3 4h5M13 8l-4 6 6 2 2 6M9 14l-3 5H2'),
  shop: outline('M4 8h16l1 13H3L4 8Zm4 2V6a4 4 0 0 1 8 0v4'),
  mission: outline('M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4M12 12l9-9M17 3v4h4'),
  map: outline('M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17M15 5v17'),
  inbox: outline('M3 5h18v14H3zM3 6l9 7 9-7'),
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  addHome: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/></svg>',
  install: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11M7.5 9.5 12 14l4.5-4.5"/><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg>',
};

/* ---------- illustrated story panels (pure CSS/SVG so they load instantly) ---------- */
const hills = (fill, h = 38) => `
  <svg viewBox="0 0 400 ${h + 60}" preserveAspectRatio="none" style="height:${h}%">
    <path d="M0 ${h} Q60 ${h - 14} 130 ${h - 4} T260 ${h - 8} T400 ${h - 12} V${h + 60} H0Z" fill="${fill}"/>
    <g fill="${fill}">
      <rect x="300" y="${h - 46}" width="4" height="40"/>
      <ellipse cx="302" cy="${h - 48}" rx="34" ry="7"/><ellipse cx="288" cy="${h - 53}" rx="18" ry="5"/><ellipse cx="318" cy="${h - 52}" rx="18" ry="5"/>
      <rect x="60" y="${h - 34}" width="3" height="28"/>
      <ellipse cx="61" cy="${h - 36}" rx="24" ry="5"/>
    </g>
  </svg>`;

const ART = {
  dawn: () => `
    <div class="sky" style="background:linear-gradient(#3b2a6e 0%,#c0436a 35%,#ff7a2f 60%,#ffc940 85%)"></div>
    <div class="sunball" style="bottom:22%;width:46vw;height:46vw;max-width:260px;max-height:260px;background:radial-gradient(circle,#fff6d6,#ffd34d 60%,#ff9a2f);box-shadow:0 0 120px #ffb347"></div>
    ${hills('#2b1a0e', 34)}
    <div class="emo march" style="bottom:10%;left:0;font-size:46px;white-space:nowrap;filter:brightness(0.15) drop-shadow(0 0 0 #000)">🦓 🦓 🦒 🐘 🦓 🦬 🦬</div>`,
  heart: () => `
    <div class="sky" style="background:radial-gradient(90% 60% at 50% 45%,#6a3a8a 0%,#2a1745 50%,#0c0718 100%)"></div>
    <div class="glow-seed"></div>
    ${hills('#120a06', 30)}
    <div class="emo float" style="left:12%;top:18%;font-size:28px">✨</div>
    <div class="emo float" style="right:14%;top:26%;font-size:22px;animation-delay:1s">✨</div>`,
  fisi: () => `
    <div class="sky" style="background:linear-gradient(#0c0718 0%,#3a1020 60%,#7a2418 100%)"></div>
    ${hills('#080404', 40)}
    <div class="eyes" style="left:18%;bottom:30%"><i></i><i></i></div>
    <div class="eyes" style="left:56%;bottom:36%;transform:scale(1.4)"><i></i><i></i></div>
    <div class="eyes" style="left:76%;bottom:27%"><i></i><i></i></div>
    <div class="emo" style="left:50%;top:22%;transform:translateX(-50%);font-size:88px">😈</div>
    <div class="emo march" style="bottom:12%;font-size:54px;filter:brightness(0.35);animation-duration:6s">🚛</div>`,
  scatter: () => `
    <div class="sky" style="background:linear-gradient(#4f9be0 0%,#ffe2ac 70%)"></div>
    ${hills('#c28c55', 36)}
    ${Array.from({ length: 14 }, (_, i) => `<div class="emo float" style="left:${(i * 37) % 92 + 3}%;top:${30 + ((i * 53) % 40)}%;font-size:22px;animation-delay:${(i % 5) * 0.4}s"><span class="seed"></span></div>`).join('')}
    <div class="emo march" style="bottom:20%;font-size:46px;animation-duration:7s">🚛💨</div>`,
  elder: () => `
    <div class="sky" style="background:linear-gradient(#ff9a5c 0%,#ffc98a 55%,#f5d9a6 100%)"></div>
    <div class="sunball" style="top:12%;left:72%;width:90px;height:90px;background:radial-gradient(circle,#fff6d6,#ffd34d);box-shadow:0 0 60px #ffd34d"></div>
    ${hills('#7a5a2e', 34)}
    <div class="emo float" style="left:8%;bottom:18%;font-size:140px">🐘</div>
    <div class="emo" style="right:16%;bottom:16%;font-size:72px">🧒🏾</div>`,
};

const skillText = (id, extra = 0) => Object.entries(SKILLS[id])
  .map(([key, seconds]) => BOOSTS[key].name + (seconds ? ' ' + (seconds + extra) + 's' : '')).join(' + ');

function trailHint(cue) {
  switch (cue) {
    case 'bossLeft': return t('Fisi is chasing you! ← Left');
    case 'bossRight': return t('Fisi is chasing you! Right →');
    case 'river': return t('↑ Jump the river');
    case 'goldLeft': return t('← Treasure ↑ ↓ · Safe →');
    case 'goldRight': return t('← Safe · Treasure ↑ ↓ →');
    case 'reverseLeft': return t('← Treasure ↓ ↑ · Safe →');
    case 'reverseRight': return t('← Safe · Treasure ↓ ↑ →');
    case 'holdCentre': return t('💎 Stay in the centre');
    case 'treasure': return t('💎 Move to the centre');
    case 'jump': return t('↑ Jump the log');
    case 'forkLeft': return t('← Shortcut ↑ ↓ · Safe →');
    case 'forkRight': return t('← Safe · Shortcut ↑ ↓ →');
    case 'slide': return t('↓ Slide under the gate');
    case 'left': return t('Stampede · Go left ←');
    case 'right': return t('Stampede · Go right →');
    case 'centre': return t('Stampede · Move to centre');
    default: return '';
  }
}

export class UI {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.screen = null;
    this.hud = null;
    this.params = new URLSearchParams(location.search);
    this.link = parseShareLink(this.params);
    this.route = routeForLink(this.link);
    this.challenge = this.route.challenge;
    // the shadow runner only ever comes from a friend's challenge
    this.ghostRun = ghostFrom(this.route.friend);
    this.remote = null; // the challenge as the server has it (recording, bet)
    this.bet = null; // a bet taken on this device, settled when the next run ends
    // a challenge you've already played, turned down or that ran out isn't shown again
    this.challengeKey = this.challenge ? challengeKey(this.route.id, this.link) : null;
    this.challengeDone = isChallengeDone(this.challengeKey);
    if (this.challengeDone) this.forgetChallengeLink();
    if (this.route.id) this.loadChallenge(this.route.id);
    // progress carried over from another browser (the iPhone home-screen app opens with this)
    const restore = cleanCode(this.params.get('restore'));
    if (restore) this.restoreFromLink(restore);
    // a friend's invite link: kept on a brand-new device so the invite counts once they run
    const invite = captureInvite(this.params);
    if (invite) this.greetInvite(invite);
    // back from a Snippe checkout: the home screen checks the order and celebrates
    const paid = String(this.params.get('paid') ?? '');
    // a pack's payment link comes back to one fixed address (?paid=1): the order is the last one opened here
    if (/^kb[0-9a-f]{24}$/.test(paid)) this.returnedOrder = paid;
    else if (paid && /^kb[0-9a-f]{24}$/.test(save.lastOrder ?? '')) this.returnedOrder = save.lastOrder;
    if (this.params.has('paid')) {
      const url = new URL(location.href);
      url.searchParams.delete('paid');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    this.missionTick = 0;
    this.selIdx = Math.max(0, RUNNERS.findIndex((r) => r.id === save.runner));
    this.postedRunId = null;
    this.postedEntry = null;
    this.lastTop = [];
    this._submitTask = null;
    this.leaveLock = false;

    game.on('hud', (g) => this.updateHud(g));
    game.on('seed', () => this.bumpSeeds());
    game.on('power', (e) => this.onPower(e));
    game.on('boost', (e) => this.onBoost(e));
    game.on('boostIntro', ({ id }) => {
      const b = BOOSTS[id];
      this.later(() => this.speech(b.emoji, t('New powerup · {name}', { name: b.name }), b.intro, b.color), 1400);
    });
    game.on('chapter', (c) => this.onChapter(c));
    game.on('tutorial', (t) => this.tip(t));
    game.on('move', (a) => {
      const want = this.coachAct;
      if (want && (want === 'lane' ? a === 'left' || a === 'right' : a === want)) this.dismissCoach(true);
    });
    game.on('shout', (s) => this.shout(s));
    game.on('over', (r) => this.onOver(r));
    game.on('raceFinish', () => this.duel?.report());
    game.on('pause', () => this.showPause());
    game.on('warn', (w) => this.onWarn(w));
    game.on('combo', (n) => this.onCombo(n));
    game.on('shield', (e) => this.onShield(e));
    game.on('lap', (e) => this.onLap(e));
    game.on('prize', (e) => this.onPrize(e));
    game.on('letter', (e) => this.paintHunt(e.word, e.got));
    // the next word in today's chain takes over once the prize card has had its moment
    game.on('hunt', (e) => setTimeout(() => this.paintHunt(e.word, e.got, true), e.delay));
    game.on('quality', () => this.toast('✨', t('Switched to Low graphics to keep things smooth — change it in Settings.')));
  }

  /* ---------------------------------------------------------- plumbing */
  show(el) {
    this.stageObserver?.disconnect();
    this.stageObserver = null;
    const old = this.screen;
    if (old) {
      old.classList.add('leaving');
      setTimeout(() => old.remove(), 250);
    }
    this.screen = el;
    this.root.appendChild(el);
    el.querySelectorAll('[data-click]').forEach((b) => b.addEventListener('pointerdown', () => audio.click()));
    return el;
  }

  overlay(el) {
    this.root.appendChild(el);
    return el;
  }

  toast(emoji, html, ms = 2800) {
    if (this.hud && this.game.state === 'running') return this.feed({ icon: emoji, html, ms });
    const t = $(`<div class="toast"><span class="e">${emoji}</span><div>${html}</div></div>`);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  /* ------------------------------------------------------------- title */
  title() {
    this.removeHud();
    this.game.toMenu('menu');
    const missions = ensureMissions();
    const missionsReady = missions.some((m) => m.done && !m.claimed) || missionSetReady();
    const start = REGIONS[Math.min(save.startRegion ?? 0, save.regionMax ?? 0)];
    const canAfford = RUNNERS.some((r) => !save.owned.includes(r.id) && r.cost <= save.seeds);
    const canUpgrade = ALLY_IDS.some((id) => (save.upgrades[id] ?? 0) < 5 && UPGRADE_COSTS[save.upgrades[id] ?? 0] <= save.seeds);
    const el = $(`
      <div class="screen title scrim-bottom">
        <div class="title-top">
          <div class="chips">
            <div class="chip"><span class="seed"></span><span>${fmt(save.seeds)}</span></div>
            <div class="chip">✖️ ${multiplier()} <span class="muted mult-word" style="font-size:12px">${t('MULTIPLIER')}</span></div>
            <div class="chip-row">${this.heartsChipHtml()}</div>
          </div>
          <div class="title-actions">
            ${install.offered ? `<button class="install-pill" data-act="install" data-click aria-label="${t('Install Kimbia! on this device')}">${ICON.install}<span>${t('Install')}</span></button>` : ''}
            <button class="icon-btn inbox-btn" data-act="inbox" data-click aria-label="${t('Inbox')}" title="${t('Inbox')}">${ICON.inbox}<b class="count" hidden></b></button>
            <button class="icon-btn" data-act="board" data-click aria-label="${t('Leaderboard')}" title="${t('Leaderboard')}">${ICON.trophy}</button>
            <button class="icon-btn" data-act="settings" data-click aria-label="${t('Settings')}">${ICON.gear}</button>
          </div>
        </div>
        <div class="logo">
          <h1>KIMBIA!</h1>
          <div class="sub">${t('SPIRIT OF THE SERENGETI')}</div>
        </div>
        <div class="title-bottom">
          <div class="trail-brief">
            ${this.challengeCardHtml() || this.inviteCardHtml()}
            <div class="profile-pair"><button class="career-link" data-act="career" data-click>
              <span>🏅 ${t('Profile')} · ${esc(RUNNERS.find(r => r.id === save.runner)?.name ?? 'Zuri')}</span>
              <strong>${t('Level {n}', { n: levelOf(save.career.runners[save.runner]?.xp) })} ›</strong>
            </button>
            <button class="career-link social-entry" data-act="community" data-click>⚡ ${t('Community')}</button></div>
            <details class="events" ${derbyShown() ? 'open' : ''}>
              <summary>${t('Events and rewards')} <span>${t('Invite')} +${fmt(REFERRAL.reward)} <i class="seed"></i></span></summary>
            ${derbyShown() ? this.derbyCardHtml() : `<button class="prize-ribbon" data-act="board" data-click>
              <span class="gift">🎁</span>
              <span class="what" data-daily-place>${t("Today's #1 wins {n}", { n: `<b>${fmt(PRIZES.day[0])}</b>` })}<i class="seed"></i></span>
              <span class="ends" data-ends>${timeLeft(closesAt('day'))}</span>
            </button>`}
            ${this.weekChipHtml()}
            <div class="title-meta">
              ${save.best ? `<div class="best-line">${t('Best run {score} pts · {dist}m', { score: `<b>${fmt(save.best)}</b>`, dist: `<b>${fmt(save.bestDistance)}` })}</b></div>` : ''}
              <button class="invite-chip" data-act="invite" data-click>🤝 ${t('Invite')} <b>+${fmt(REFERRAL.reward)}</b><i class="seed"></i></button>
              ${save.tiktok ? this.tiktokButtonHtml() : ''}
            </div>
            </details>
            <div class="herd-loading" hidden><span class="label">${t('🐾 The herd is on its way…')}</span><i><b></b></i></div>
          </div>
          <div class="trail-launch">
            <button class="start-chip" data-act="journey" data-click>
              <span class="flag">${COUNTRIES[start.country].flag}</span>
              <span><small>${t('Starting at')}</small><b>${esc(start.name)}</b></span>
              <span class="go">🗺️ ${t('Change')}</span>
            </button>
            <div class="trail-run-row">
              <button class="btn big play-btn" data-act="play" data-click><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 3 Q5 1 7 2L21 11Q23 12 21 13L7 22Q5 23 5 21Z"/></svg>${t('RUN!')}</button>
              <button class="btn ghost daily-btn" data-act="daily" data-click>☀️ ${t("Today's {n} m run", { n: fmt(DAILY_RUN_M) })}</button>
            </div>
          </div>
          <div class="nav-row">
            <button class="nav-btn" data-act="runners" data-click><span class="ico">${ICON.runner}</span>${t('Runners')}${canAfford ? '<i class="badge-dot"></i>' : ''}</button>
            <button class="nav-btn" data-act="store" data-click><span class="ico">${ICON.shop}</span>${t('Shop')}${canUpgrade ? '<i class="badge-dot"></i>' : ''}</button>
            <button class="nav-btn" data-act="missions" data-click><span class="ico">${ICON.mission}</span>${t('Missions')}${missionsReady ? '<i class="badge-dot"></i>' : ''}</button>
            <button class="nav-btn" data-act="journey" data-click><span class="ico">${ICON.map}</span>${t('Journey')}${(save.regionMax ?? 0) > (save.mapSeen ?? 0) ? '<i class="badge-dot"></i>' : ''}</button>
          </div>
        </div>
      </div>`);
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      audio.unlock();
      if (act === 'play') this.play();
      else if (act === 'daily') this.playDaily();
      else if (act === 'week') this.showBoard('week');
      else if (act === 'settings') this.settings();
      else if (act === 'community') openCommunity(this, ICON.back);
      else if (act === 'career') openCareer(this, 'Runner', save.runner, ICON.back);
      else if (act === 'runners') this.runners();
      else if (act === 'store') this.shopSheet();
      else if (act === 'missions') this.missions();
      else if (act === 'journey') this.journey();
      else if (act === 'board') this.showBoard();
      else if (act === 'install') this.installApp();
      else if (act === 'take-bet') this.takeBet(e.target.closest('button'));
      else if (act === 'decline-challenge') this.closeChallenge('declined');
      else if (act === 'derby') this.derbySheet();
      else if (act === 'inbox') this.showInbox();
      else if (act === 'invite') this.inviteSheet();
      else if (act === 'shop') this.shopSheet({ tab: 'hearts' });
    });
    this.show(el);
    this.collectWinnings();
    this.collectPrizeMoney();
    this.collectInvites();
    this.paintTiktok(el);
    this.collectWallet(el);
    if (this.returnedOrder) {
      const order = this.returnedOrder;
      this.returnedOrder = null;
      this.nudgedThisVisit = true; // the payment takes this visit's one pop-up slot
      setTimeout(() => this.shopSheet({ tab: 'hearts', waitFor: order }), 400);
    }
    this.checkForUpdate(el);
    // the daily reward greets you on the title screen only; it never opens over a run
    if (save.introSeen && dailyDue()) {
      this.nudgedThisVisit = true; // the reward takes this visit's one pop-up slot
      setTimeout(() => { if (this.onTitle()) this.daily(); }, 600);
    }
    this.maybeShowWhatsNew();
    this.paintInboxCount(el);
    const ends = el.querySelector('[data-ends]');
    const tick = setInterval(() => {
      if (!ends?.isConnected) return clearInterval(tick);
      ends.textContent = timeLeft(derbyShown() ? DERBY.closes : closesAt('day'));
    }, 15000);
    this.paintDerby(el);
    this.paintDailyPlace(el);
    this.maybeNudgeInstall();
    this.maybeOfferRestore();
    this.maybeAskForPin();
    pushReady(); // warm the answer for Settings
    this.maybeAskForNotify();
    // the pill glows once the browser says it can install; it leaves once installed
    this.offInstall?.();
    this.offInstall = install.on((ev) => {
      const pill = el.querySelector('.install-pill');
      if (ev === 'ready') pill?.classList.add('ready');
      if (ev === 'installed' || ev === 'accepted') pill?.remove();
    });
    if (install.how === 'prompt') el.querySelector('.install-pill')?.classList.add('ready');
    // the models download in the background; show them arriving (a run can start any time)
    this.offLoading?.();
    const bar = el.querySelector('.herd-loading');
    let settled = true; // already all here when the screen opened: no bar at all
    this.offLoading = onLoading(({ done, total, ready }) => {
      if (!total || (ready && settled)) return;
      settled = false;
      bar.hidden = false;
      bar.querySelector('b').style.width = `${Math.round((done / total) * 100)}%`;
      bar.classList.toggle('done', ready);
      if (ready) {
        bar.querySelector('.label').textContent = t('🐾 The herd is here');
        setTimeout(() => (bar.hidden = true), 2000);
      }
    });
  }

  play() {
    if (!save.introSeen) return this.intro(() => this.startRun());
    this.startRun();
  }

  playDaily() {
    if (!save.introSeen) return this.intro(() => this.startRun({ daily: true }));
    this.startRun({ daily: true });
  }

  /* ------------------------------------------------------------- intro */
  intro(done) {
    let i = 0;
    let typing;
    const el = $(`
      <div class="screen intro">
        <div class="art"></div>
        <div class="text">
          <div class="speaker"><span class="e"></span><span class="n"></span></div>
          <div class="line"></div>
          <div class="controls">
            <button class="skip" data-act="skip">${t('Skip story')}</button>
            <div class="progress">${INTRO.map(() => '<i></i>').join('')}</div>
            <button class="btn" data-act="next" data-click style="min-height:50px;font-size:20px">${t('Next ›')}</button>
          </div>
        </div>
      </div>`);
    const art = el.querySelector('.art');
    const line = el.querySelector('.line');
    const render = () => {
      const p = INTRO[i];
      art.innerHTML = `<div class="scene-art">${ART[p.art]()}</div>`;
      el.querySelector('.speaker .e').textContent = p.emoji;
      el.querySelector('.speaker .n').textContent = p.speaker;
      el.querySelectorAll('.progress i').forEach((d, k) => d.classList.toggle('on', k <= i));
      el.querySelector('[data-act=next]').textContent = i === INTRO.length - 1 ? t('Run! ›') : t('Next ›');
      clearInterval(typing);
      let n = 0;
      line.textContent = '';
      typing = setInterval(() => {
        n += 2;
        line.textContent = p.text.slice(0, n);
        if (n >= p.text.length) clearInterval(typing);
      }, 22);
    };
    const finish = () => {
      clearInterval(typing);
      save.introSeen = true;
      persist();
      done();
    };
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'skip') return finish();
      if (act === 'next' || e.target.closest('.art')) {
        if (line.textContent.length < INTRO[i].text.length) {
          clearInterval(typing);
          line.textContent = INTRO[i].text;
          return;
        }
        if (++i >= INTRO.length) return finish();
        audio.click();
        render();
      }
    });
    this.show(el);
    render();
  }

  /* --------------------------------------------------------------- run */
  beginDuel(room) {
    audio.unlock();
    this.game.linkedStart = 0;
    this.game.linkedRoute = 'r3' + room.code.slice(0, 7).toLowerCase();
    this.game.setGhost(null);
    this.show($('<div class="screen" style="pointer-events:none"></div>'));
    this.buildHud();
    this.hud.classList.add('duel-hud');
    this.hud.insertAdjacentHTML('beforeend', '<div class="live-gap"></div>');
    this.game.start({ live: true });
  }

  startRun(opts = {}) {
    audio.unlock();
    this.wantDaily = !!opts.daily;
    if (this.wantDaily) {
      this.game.linkedStart = null;
      this.game.linkedRoute = null;
      this.game.setGhost(null);
    } else {
      this.game.linkedStart = this.route.startRegion;
      this.game.linkedRoute = this.route.route;
      this.game.setGhost(this.ghostRun);
    }
    this.show($('<div class="screen" style="pointer-events:none"></div>'));
    this.buildHud();
    this.game.start({ daily: this.wantDaily });
    this.missionTick = 0;
    // the tutorial run teaches move by move; the next few runs open with the moves at a glance
    if (save.tutorialDone && (save.runs ?? 0) < 4) this.controlsCard();
  }

  buildHud() {
    this.removeHud();
    const runner = RUNNERS.find((r) => r.id === save.runner) ?? RUNNERS[0];
    const el = $(`
      <div class="screen hud">
        <div class="hud-top">
          <div class="score-box">
            <div class="score">0</div>
            <div class="mult">×${multiplier()}</div>
            <div class="ghost-chip" hidden></div>
          </div>
          <div class="hud-right">
            <div class="row">
              <div class="chip seeds-chip"><span class="seed lg"></span><span class="n">0</span><b class="x2" hidden>×2</b></div>
              <button class="icon-btn" data-act="pause" aria-label="${t('Pause')}" style="width:46px;height:46px">${ICON.pause}</button>
            </div>
            <div class="dist">0m</div>
          </div>
        </div>
        <div class="park-meter"><span></span><div><i></i></div></div>
        <div class="hunt" aria-label="${t('Word hunt')}"></div>
        <div class="combo">
          <div><b></b> <span>${t('combo')}</span></div>
          <small></small>
          <i></i>
        </div>
        <div class="powers"></div>
        <div class="warns"></div>
        <div class="feed" aria-live="polite"></div>
        <div class="trail-cue" role="status" hidden></div>
        <button type="button" class="skill-btn" data-act="skill" aria-label="${esc(t('Runner skill') + ' · ' + skillText(runner.id))}" disabled>
          <span>${Object.keys(SKILLS[runner.id]).map(id => BOOSTS[id].emoji).join('')}</span>
          <b>0/${CHARGE}</b>
        </button>
        <button class="shield-btn" data-act="shield" aria-label="${t('Use Ngao shield')}"><span class="i">🛡️</span><b class="n">${save.charms ?? 0}</b><i class="ring"></i></button>
      </div>`);
    el.querySelector('[data-act=pause]').addEventListener('click', () => this.game.pause());
    const skill = el.querySelector('[data-act=skill]');
    skill.addEventListener('click', () => {
      if (canRefill(this.game)) this.game.pause();
      else this.game.input('skill');
    });
    const sb = el.querySelector('[data-act=shield]');
    sb.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (!this.game.useShield()) this.toast('🛡️', (save.charms ?? 0) > 0 ? t('Shield already up!') : t('No Ngao charms — get more in the Shop'));
    });
    sb.classList.toggle('empty', (save.charms ?? 0) <= 0);
    this.hud = el;
    this.hudEls = {
      park: el.querySelector('.park-meter span'),
      progress: el.querySelector('.park-meter i'),
      score: el.querySelector('.score'),
      mult: el.querySelector('.mult'),
      seeds: el.querySelector('.seeds-chip .n'),
      seedsChip: el.querySelector('.seeds-chip'),
      x2: el.querySelector('.seeds-chip .x2'),
      dist: el.querySelector('.dist'),
      ghost: el.querySelector('.ghost-chip'),
      powers: el.querySelector('.powers'),
      skill, skillLabel: skill.querySelector('b'), cue: el.querySelector('.trail-cue'),
      combo: el.querySelector('.combo'),
      warns: el.querySelector('.warns'),
      feed: el.querySelector('.feed'),
      shield: sb,
    };
    this.powerEls = {};
    this.boostEls = {};
    this.last = {};
    this.overlay(el);
    const today = save.hunt?.day === darDay();
    const resting = today && (save.hunt.nextAt ?? 0) > Date.now();
    this.paintHunt(resting ? null : huntWord(HUNT_WORDS, darDay(), today ? save.hunt.done ?? 0 : 0).word, today ? save.hunt.got : 0);
  }

  removeHud() {
    this.hud?.remove();
    this.hud = null;
    (this.timers ?? []).forEach(clearTimeout);
    this.timers = [];
  }

  /** setTimeout that dies with the HUD, so stale bubbles never leak into the next run. */
  later(fn, ms) {
    (this.timers ??= []).push(setTimeout(fn, ms));
  }

  updateHud(g) {
    if (!this.hud) return;
    const E = this.hudEls;
    const remaining = g.skillUses === 1 ? Math.max(0, Math.ceil(g.secondSkillAt - g.D)) : 0;
    if (g.charge !== this.last.charge || remaining !== this.last.remaining || g.skillUses !== this.last.uses) {
      this.last.charge = g.charge;
      this.last.remaining = remaining;
      this.last.uses = g.skillUses;
      const ready = g.charge >= g.chargeLimit;
      const buy = canRefill(g);
      E.skill.disabled = !ready && !buy;
      E.skill.classList.toggle('refill', buy);
      E.skill.style.setProperty('--charge', remaining ? 1 - remaining / SECOND_SKILL_M : g.charge / g.chargeLimit);
      const label = ready ? t('Tap!') : remaining ? remaining + ' m' : buy ? t('Refill') :
        g.skillUses >= 2 ? t('Used up') : g.charge + '/' + g.chargeLimit;
      E.skillLabel.textContent = label;
      E.skill.setAttribute('aria-label', t('Runner skill') + ' · ' + label);
    }
    if (g.trailCue !== this.last.cue) {
      this.last.cue = g.trailCue;
      E.cue.hidden = !g.trailCue;
      E.cue.textContent = trailHint(g.trailCue);
    }
    const s = Math.floor(g.score);
    if (s !== this.last.score) E.score.textContent = fmt((this.last.score = s));
    const d = Math.floor(g.D);
    if (d !== this.last.d) {
      this.last.d = d;
      const { index, local } = regionIndexAt(g.J);
      const park = REGIONS[index];
      if (index !== this.last.park) {
        E.park.textContent = park.name;
        this.last.park = index;
      }
      E.progress.style.transform = 'scaleX(' + local / park.len + ')';
      E.dist.textContent = g.finishAt
        ? t('{done} / {total} m', { done: fmt(Math.min(d, g.finishAt)), total: fmt(g.finishAt) })
        : `${fmt(d)}m`;
    }
    if (g.seeds !== this.last.seeds) E.seeds.textContent = fmt((this.last.seeds = g.seeds));
    const boost = g.seedBoost > 0;
    if (boost !== this.last.boost) E.x2.hidden = !(this.last.boost = boost);
    if (boost) E.x2.classList.toggle('ending', g.seedBoost < 2.5);
    if (g.combo >= 2) {
      const remaining = g.comboT / comboWindow(g.perk);
      E.combo.style.setProperty('--remaining', remaining.toFixed(3));
      E.combo.classList.toggle('urgent', remaining < 0.3);
    }
    const m = multiplier() * (g.powers.simba ? 2 : 1) * (g.boosts.score ? 2 : 1);
    if (m !== this.last.mult) {
      this.last.mult = m;
      E.mult.textContent = `×${m}`;
      E.mult.classList.toggle('hot', !!(g.powers.simba || g.boosts.score));
    }
    for (const [id, el] of Object.entries(this.powerEls)) {
      const left = g.powers[id] ?? 0;
      const p = Math.max(0, left / g.duration(id));
      el.style.setProperty('--p', p.toFixed(3));
      el.classList.toggle('ending', left < 1.5);
    }
    for (const [id, el] of Object.entries(this.boostEls)) {
      const left = g.boosts[id] ?? 0;
      el.style.setProperty('--p', Math.max(0, left / (id === 'magnet' ? g.magnetDuration : g.boostLengths[id] ?? g.boostDur(id))).toFixed(3));
      el.classList.toggle('ending', left < 1.5);
    }
    if (g.shield > 0) E.shield.style.setProperty('--p', (g.shield / 30).toFixed(3));
    const ghost = g.ghostRun;
    if (E.ghost) {
      if (!ghost) E.ghost.hidden = true;
      else {
        const dist = Math.min(ghost.distance, (ghost.distance / ghost.duration) * g.runTime);
        const ahead = Math.round(dist - g.D);
        E.ghost.hidden = false;
        E.ghost.textContent = ahead >= 0 ? t('{name} · {m}m ahead', { name: ghost.name, m: fmt(ahead) }) : t('Passed {name}', { name: ghost.name });
      }
    }
    // missions — checked a few times per second
    if (!g.live && (this.missionTick += 1) % 20 === 0) {
      for (const done of checkMissions(g.stats)) this.toast('🎯', `<b>${t('Mission complete!')}</b><br>${esc(missionText(done))}<br><span class="toast-reward">+${fmt(done.reward)} <span class="seed"></span> ${t('to collect at the finish')}</span>`);
    }
  }

  bumpSeeds() {
    const c = this.hudEls?.seedsChip;
    if (!c) return;
    c.classList.remove('bump');
    void c.offsetWidth;
    c.classList.add('bump');
  }

  onPower({ id, on, line }) {
    if (!this.hud) return;
    const a = ALLIES[id];
    if (on) {
      if (!this.powerEls[id]) {
        const el = $(`<div class="power" style="--c:${a.color}"><span>${a.emoji}</span></div>`);
        this.hudEls.powers.appendChild(el);
        this.powerEls[id] = el;
      }
      this.speech(a.emoji, t('{name} the {species}', { name: a.name, species: a.species }), line, a.color);
    } else {
      this.powerEls[id]?.remove();
      delete this.powerEls[id];
    }
  }

  /** A timed powerup's chip sits with the allies' chips and drains as it runs out. */
  onBoost({ id, on }) {
    if (!this.hud) return;
    if (on && !this.boostEls[id]) {
      const b = BOOSTS[id];
      const el = $(`<div class="power boost" style="--c:${b.color}" title="${esc(b.name)}"><span>${b.emoji}</span>${b.tag ? `<b class="tag">${esc(b.tag)}</b>` : ''}</div>`);
      this.hudEls.powers.appendChild(el);
      this.boostEls[id] = el;
    } else if (!on) {
      this.boostEls[id]?.remove();
      delete this.boostEls[id];
    }
  }

  /**
   * Everything said during a run goes to one slim strip high in the sky: below the score and
   * the lane warnings, above the trail, never over the runner. Two lines at most; a new one
   * pushes the oldest out.
   */
  feed({ icon = '', title = '', text = '', html = '', kind = '', ms = 2600, color }) {
    const box = this.hudEls?.feed;
    if (!box) return;
    const el = $(`<div class="feed-item ${kind}" ${color ? `style="--c:${color}"` : ''}>${icon ? `<span class="ic">${icon}</span>` : ''}<div class="tx">${title ? `<b>${esc(title)}</b>` : ''}${text ? `<span>${esc(text)}</span>` : ''}${html ? `<span>${html}</span>` : ''}</div></div>`);
    box.prepend(el);
    while (box.children.length > 2) box.lastElementChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 300);
    }, ms);
  }

  speech(emoji, who, what, color = 'var(--sun)') {
    this.feed({ icon: emoji, title: who, text: what, color, kind: 'say', ms: 3600 });
  }

  onChapter(c) {
    if (!this.hud) return;
    const country = COUNTRIES[c.country];
    // just the place name, in the strip; the narrator's story lives on the Journey map
    const sub = [c.title, c.lap ? t('Legend lap {n}', { n: c.lap + 1 }) : '', c.unlocked ? t('✨ New region unlocked') : ''].filter(Boolean).join(' · ');
    this.feed({ icon: country.flag, title: c.name, text: sub, kind: 'region', ms: 3400 });
  }

  onWarn({ lane, icon }) {
    if (!this.hud) return;
    const el = $(`<div class="warn" style="left:${[20, 50, 80][lane]}%"><span>${icon}</span><i>!</i></div>`);
    this.hudEls.warns.appendChild(el);
    setTimeout(() => el.remove(), 1600);
    audio.tone('square', 880, 880, 0.06, 0.05);
    audio.tone('square', 880, 880, 0.06, 0.05, 0.12);
  }

  onCombo(n) {
    const el = this.hudEls?.combo;
    if (!el) return;
    if (n < 2) {
      el.classList.remove('on');
      return;
    }
    const target = nextCombo(n);
    el.querySelector('b').textContent = `×${n}`;
    el.querySelector('small').textContent = target ? `🧲 ${n} / ${target}` : '★ 200+';
    el.classList.add('on');
  }

  onShield({ on, broke }) {
    const b = this.hudEls?.shield;
    if (!b) return;
    b.classList.toggle('active', on);
    b.querySelector('.n').textContent = save.charms ?? 0;
    b.classList.toggle('empty', !on && (save.charms ?? 0) <= 0);
    if (broke) this.flash('rgba(127,224,255,0.55)');
  }

  onLap({ lap }) {
    this.shout({ text: t('Journey complete!'), sub: `${t('Legend lap {n}', { n: lap + 1 })} · +${fmt(5000 * multiplier())}` });
    this.toast('🏆', t('<b>You crossed five countries!</b> The song grows stronger — keep running.'), 3600);
  }

  flash(color) {
    const f = $(`<div class="flash" style="background:radial-gradient(circle, rgba(255,255,255,0) 40%, ${color})"></div>`);
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 650);
  }

  /**
   * A tutorial step, as a coach card over the trail: the move, an animated gesture, and how far
   * through the lesson they are. It stays until the player makes that move (then cheers), so
   * nobody misses it; a step with nothing to do fades on its own.
   */
  tip(tp) {
    if (!this.hud) return;
    this.dismissCoach(false, true);
    const step = Math.max(0, TUTORIAL.indexOf(tp));
    const keys = desktopKeys(tp.act);
    const el = $(`
      <div class="coach" role="status">
        <div class="gest g-${tp.g ?? 'tap'}" aria-hidden="true"><i></i></div>
        <div class="tx"><b>${esc(tp.text)}</b>${keys ? `<small>${keys}</small>` : ''}</div>
        <div class="steps" aria-label="${t('Step {n} of {m}', { n: step + 1, m: TUTORIAL.length })}">${TUTORIAL.map((_, i) => `<i class="${i < step ? 'done' : i === step ? 'on' : ''}"></i>`).join('')}</div>
      </div>`);
    this.hud.appendChild(el);
    this.coachEl = el;
    this.coachAct = tp.act ?? null;
    this.coachTimer = setTimeout(() => this.dismissCoach(false), tp.act ? 7000 : 4200);
  }

  /** Clears the coach card: with a cheer when they made the move, quietly otherwise. */
  dismissCoach(done, now = false) {
    const el = this.coachEl;
    clearTimeout(this.coachTimer);
    this.coachEl = null;
    this.coachAct = null;
    if (!el) return;
    if (now) return el.remove();
    if (done) {
      el.classList.add('done');
      el.querySelector('.tx').innerHTML = `<b>${t('✓ Nice!')}</b>`;
      audio.tone('sine', 660, 990, 0.12, 0.08);
      setTimeout(() => el.classList.add('out'), 520);
    } else {
      el.classList.add('out');
    }
    setTimeout(() => el.remove(), 900);
  }

  /** The moves at a glance, for a few seconds at the start of a player's early runs. */
  controlsCard() {
    if (!this.hud) return;
    this.hud.querySelector('.controls-card')?.remove();
    const el = $(`<div class="controls-card" aria-hidden="true">${CONTROLS.map((c) => `
      <div class="ctl"><div class="gest g-${c.g}"><i></i></div><span>${t(c.label)}</span></div>`).join('')}</div>`);
    this.hud.appendChild(el);
    setTimeout(() => el.classList.add('out'), 4200);
    setTimeout(() => el.remove(), 4800);
  }

  /** How to play: every move, the shield and the animal allies, with a practice run. */
  howToPlay({ fromPause = false } = {}) {
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal how-to">
          <h2>${t('How to play')}</h2>
          <div class="muted">${t('Outrun Fisi the hyena king across Tanzania, Kenya, Uganda, Congo and Rwanda.')}</div>
          <div class="how-list">
            ${CONTROLS.map((c) => `
              <div class="how-row"><div class="gest g-${c.g}"><i></i></div><div><b>${t(c.label)}</b><small>${t(c.why)}${desktopKeys(c.act) ? ` · ${desktopKeys(c.act)}` : ''}</small></div></div>`).join('')}
            <div class="how-row"><div class="how-ico">⚡</div><div><b>${t('Runner skill')}</b><small>${t('Collect {n} seeds and tap the skill or press E. Run another {m} m after using it for your second free use. Buy extras in solo runs only.', { n: fromPause ? this.game.chargeLimit : CHARGE, m: fmt(SECOND_SKILL_M) })} ${esc(skillText(this.game.runnerId, fromPause ? this.game.skillExtra : 0))}</small></div></div>
            <div class="how-row"><div class="how-ico">↗</div><div><b>${t('Shortcut!')}</b><small>${t('Jump the log and slide under the gate in the marked lane for a protected dash.')}</small></div></div>
            <div class="how-row"><div class="how-ico">🛡️</div><div><b>${t('Tap the shield')}</b><small>${t('An Ngao charm takes one crash for you. Get more in the Shop.')}</small></div></div>
            <div class="how-row"><div class="how-ico">🐾</div><div><b>${t('Grab glowing totems')}</b><small>${t('An animal ally joins you: ride Tembo, fly with Tai, dash with Duma…')}</small></div></div>
            <div class="how-row"><div class="how-ico"><span class="seed"></span></div><div><b>${t('Collect seeds')}</b><small>${t('Spend them on runners and allies, and to revive after a crash.')}</small></div></div>
          </div>
          <div class="stack">
            <button class="btn" data-act="ok" data-click>${fromPause ? t('▶ Back to the run') : t('Got it!')}</button>
            ${fromPause ? '' : `<button class="btn ghost" data-act="practice" data-click>${t('🎓 Practice run')}</button>`}
          </div>
        </div>
      </div>`);
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'ok' || e.target === el) el.remove();
      if (act === 'practice') {
        // the next run is the scripted lesson again
        save.tutorialDone = false;
        persist();
        el.remove();
        this.root.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
        this.play();
      }
    });
    this.overlay(el);
  }

  /** Shows the word being hunted, its found letters lit; a new word slides in fresh. */
  paintHunt(word, got, fresh = false) {
    const row = this.hud?.querySelector('.hunt');
    if (!row) return;
    row.hidden = !word; // no word while the hunt rests after one is spelled
    if (!word) return;
    if (row.dataset.word !== word) {
      row.dataset.word = word;
      row.innerHTML = [...word].map((c) => `<i>${c}</i>`).join('');
      row.classList.toggle('long', word.length > 8);
      row.setAttribute('aria-label', t('Word hunt: {word}', { word }));
    }
    row.querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < got));
    row.classList.toggle('done', got >= word.length);
    row.classList.remove('pop', 'fresh');
    void row.offsetWidth;
    row.classList.add(fresh ? 'fresh' : 'pop');
  }

  /** A Zawadi box bursts open: the prize pops up over the trail. */
  onPrize({ emoji, title, sub, big }) {
    this.feed({ icon: emoji, title, text: sub ?? '', kind: 'gold', ms: big ? 3000 : 2000 });
  }

  shout({ text, sub, warn }) {
    this.feed({ title: text, text: sub ?? '', kind: warn ? 'warn' : 'shout', ms: 1500 });
    if (warn) {
      const f = $('<div class="flash"></div>');
      document.body.appendChild(f);
      setTimeout(() => f.remove(), 650);
    }
  }

  /** Settings → Player size: a slider from 80% to 180%, applied live. */
  sizeControl() {
    const pct = Math.round((Number(save.view) || 1) * 100);
    return `
      <div class="size-row">
        <div class="size-head"><span>${t('🔍 Player size')}</span><b data-size-val>${pct}%</b></div>
        <div class="size-ctl">
          <button class="size-step" data-size-step="-10" aria-label="${t('Smaller')}">−</button>
          <input type="range" min="${VIEW_MIN * 100}" max="${VIEW_MAX * 100}" step="5" value="${pct}" data-size aria-label="${t('Player size')}" />
          <button class="size-step" data-size-step="10" aria-label="${t('Bigger')}">+</button>
        </div>
      </div>`;
  }

  bindSizeControl(el) {
    const input = el.querySelector('[data-size]');
    if (!input) return;
    const set = (pct) => {
      const v = Math.min(VIEW_MAX * 100, Math.max(VIEW_MIN * 100, Math.round(pct / 5) * 5));
      input.value = v;
      el.querySelector('[data-size-val]').textContent = `${v}%`;
      save.view = v / 100;
      persist();
    };
    input.addEventListener('input', () => set(Number(input.value)));
    el.querySelectorAll('[data-size-step]').forEach((b) => b.addEventListener('click', () => {
      set(Number(input.value) + Number(b.dataset.sizeStep));
      audio.click();
    }));
  }

  /* ------------------------------------------------------------- pause */
  showPause() {
    if (this.duel) {
      const el = $(`<div class="duel-pause"><p>${t('The race clock keeps running.')}</p>
        <button class="btn" data-resume>${t('Resume race')}</button>
        <button class="btn" data-leave>${t('Leave race')}</button></div>`);
      el.querySelector('[data-resume]').onclick = () => { el.remove(); this.game.resume(); };
      el.querySelector('[data-leave]').onclick = () => this.duel?.leave();
      this.hud.appendChild(el);
      return;
    }
    const ms = ensureMissions();
    // sits at the top over a light scrim, so the runner stays in view while Player size changes
    const el = $(`
      <div class="screen modal-wrap pause-wrap">
        <div class="panel modal">
          <h2>${t('Paused')}</h2>
          <div class="pause-stats">
            <span>${t('Distance')} <b>${fmt(Math.floor(this.game.D))}m</b></span>
            <span>${t('Seeds')} <b>${fmt(this.game.seeds)}</b></span>
          </div>
          ${canRefill(this.game) ? `<div class="refill-box">
            <b>${t('One extra skill use this run')}</b>
            <span>${t('Saved seeds')} · ${fmt(save.seeds)}</span>
            <button class="btn small" data-act="refill" ${save.seeds < REFILL_PRICE ? 'disabled' : ''}>${t('Buy for {n} seeds', { n: REFILL_PRICE })}</button>
          </div>` : ''}
          <div class="mission-mini" style="margin-top:16px">
            ${ms.map((m) => `<div><span class="tick ${m.done ? 'done' : ''}">${m.done ? '✓' : ''}</span>${esc(missionText(m))}</div>`).join('')}
          </div>
          ${this.sizeControl()}
          <div class="stack">
            <button class="btn" data-act="resume" data-click>${t('▶ Keep running')}</button>
            <button class="btn ghost" data-act="how" data-click>${t('❓ How to play')}</button>
            <div class="row2">
              <button class="btn ghost" data-act="sound" data-click>${save.music ? t('🔊 Music') : t('🔇 Music')}</button>
              <button class="btn ghost" data-act="sfx" data-click>${save.sound ? t('🔊 Sound effects') : t('🔇 Sound effects')}</button>
            </div>
            <button class="btn ghost" data-act="home" data-click>${t('🏠 Home')}</button>
          </div>
        </div>
      </div>`);
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'refill') {
        const button = e.target.closest('button');
        if (!button.dataset.confirm) {
          button.dataset.confirm = '1';
          button.textContent = t('Confirm · {n} seeds', { n: REFILL_PRICE });
        } else if (refillSkill(this.game, save)) {
          persist();
          syncSave();
          audio.buy();
          el.querySelector('.refill-box').textContent = t('Skill ready!');
          this.updateHud(this.game);
        }
      } else if (act === 'resume') {
        el.remove();
        this.countdownResume();
      } else if (act === 'how') {
        this.howToPlay({ fromPause: true });
      } else if (act === 'sound') {
        save.music = !save.music;
        audio.setMusic(save.music);
        persist();
        e.target.closest('button').textContent = save.music ? t('🔊 Music') : t('🔇 Music');
      } else if (act === 'sfx') {
        save.sound = !save.sound;
        audio.setSound(save.sound);
        persist();
        e.target.closest('button').textContent = save.sound ? t('🔊 Sound effects') : t('🔇 Sound effects');
      } else if (act === 'home') {
        el.remove();
        const run = this.game.summary();
        this.bankRun(run);
        if (this.bet) this.settleBet(null, run); // leaving a bet run counts as its finish
        this.title();
      }
    });
    this.bindSizeControl(el);
    this.overlay(el);
  }

  countdownResume() {
    let n = 3;
    const el = $('<div class="shout" style="animation:none"><b>3</b></div>');
    this.hud.appendChild(el);
    const tick = setInterval(() => {
      n--;
      if (n <= 0) {
        clearInterval(tick);
        el.remove();
        this.game.resume();
      } else el.querySelector('b').textContent = n;
      audio.click();
    }, 550);
  }

  /* --------------------------------------------------------- game over */
  reviveCost() {
    return REVIVE_COSTS[Math.min(this.game.revives, REVIVE_COSTS.length - 1)];
  }

  onOver(run) {
    if (this.duel) return this.duel.report();
    if (run.finished) return this.results(run);
    const cost = this.reviveCost();
    const seedsOk = this.game.revives < REVIVE_COSTS.length && save.seeds + run.seeds >= cost;
    const heartsOk = this.game.revives < MAX_REVIVES && heartsTotal() > 0;
    const freeOk = !!this.game.freeRevive; // Kito's perk
    if (seedsOk || heartsOk || freeOk) this.revivePrompt(run, cost, { seedsOk, heartsOk, freeOk });
    else this.results(run);
  }

  /**
   * Second wind: a heart (won on the trail or bought in the shop) or seeds bring the runner back.
   * Hearts are bought after the run, from the results screen or the Shop, never mid-crash.
   */
  revivePrompt(run, cost, { seedsOk = true, heartsOk = false, freeOk = false } = {}) {
    const hearts = heartsTotal();
    if (freeOk) {
      // Kito's free revive comes first, and alone: nothing to spend
      heartsOk = false;
      seedsOk = false;
    }
    const el = $(`
      <div class="screen over scrim-full">
        <div class="panel card">
          <div style="font-size:64px">🐘</div>
          <h2 class="h-display" style="font-size:32px;color:var(--sun-2)">${t('Second wind?')}</h2>
          <p class="muted" style="margin:6px 0 18px">${t('Bibi Tembo can scare Fisi away — for a heart or a few golden seeds.')}</p>
          <div class="stack revive-stack">
            ${freeOk ? `<button class="btn big flame" data-act="free" data-click>💫 ${t('Free revive')} <small>${t('Kito’s perk')}</small><i class="bar"></i></button>` : ''}
            ${heartsOk && hearts > 0 ? `<button class="btn big heart-btn" data-act="heart" data-click>❤️ ${t('Use a heart')} <small>${t('{n} left', { n: fmt(hearts) })}</small><i class="bar"></i></button>` : ''}
            ${seedsOk ? `<button class="btn ${heartsOk && hearts > 0 ? 'ghost' : 'flame big'} revive" data-act="revive" data-click>${t('Revive')} · ${fmt(cost)} <span class="seed"></span>${heartsOk && hearts > 0 ? '' : '<i class="bar"></i>'}</button>` : ''}
            <button class="btn ghost" data-act="skip" data-click>${t('No thanks')}</button>
          </div>
        </div>
      </div>`);
    let done = false;
    const finish = (how) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      el.remove();
      if (how === 'seeds') {
        // spend run seeds first, then the bank
        const fromRun = Math.min(this.game.seeds, cost);
        this.game.seeds -= fromRun;
        save.seeds -= cost - fromRun;
        persist();
        this.countdownRevive();
      } else if (how === 'heart') {
        this.countdownRevive('heart');
      } else if (how === 'free') {
        this.game.freeRevive = false;
        this.countdownRevive();
      } else this.results(run);
    };
    const timer = setTimeout(() => finish(null), 6000);
    el.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      const act = btn?.dataset.act;
      if (act === 'revive') finish('seeds');
      if (act === 'free') finish('free');
      if (act === 'skip') finish(null);
      if (act === 'heart' && !done) {
        clearTimeout(timer);
        btn.disabled = true;
        if (await useHeart()) finish('heart');
        else {
          this.toast('❤️', t("Couldn't use a heart just now."));
          finish(null);
        }
      }
    });
    this.overlay(el);
  }

  countdownRevive(how) {
    this.game.revive();
    this.speech(how === 'heart' ? '❤️' : '🐘', 'Bibi Tembo', t('Shoo, Fisi! Off you go, little one — run!'), how === 'heart' ? '#ff5d73' : '#ffb347');
  }

  /** Banks a finished run into the save exactly once. */
  bankRun(run) {
    if (this.bankedId === this.game.runId) return this.lastBank;
    this.bankedId = this.game.runId;
    // racing a friend's challenge answers it: its card won't wait on the title screen again
    if (this.challenge && !this.challengeDone) this.closeChallenge('played');
    const newBest = run.score > save.best;
    save.seeds += run.seeds;
    save.runs++;
    const career = recordRun(save, run);
    if (newBest) save.best = run.score;
    save.bestDistance = Math.max(save.bestDistance, run.distance);
    checkMissions(run.stats);
    persist();
    syncSave(); // the cloud copy, for players who set a recovery PIN
    this.lastBank = { newBest, career };
    return this.lastBank;
  }

  results(run) {
    const { newBest, career } = this.bankRun(run);
    this.removeHud();
    const ri = Math.max(0, run.chapter);
    const reg = REGIONS[ri];
    const next = REGIONS[ri + 1];
    const beatChallenge = this.challenge && run.score > this.challenge.score;
    const el = $(`
      <div class="screen over scrim-full">
        <div class="panel card">
          <div class="caught">${run.finished ? t("🏁 You finished today's run!") : run.caught ? t('🐾 Fisi caught you!') : t('💥 Ouch!')}</div>
          ${this.shareCardHtml(run)}
          <div class="finish-line">${esc(RUNNERS.find(r => r.id === run.runner)?.name ?? '')} · ${esc(reg.name)} · <span aria-label="${t('Run time')}">${Math.floor(run.duration / 60)}:${String(run.duration % 60).padStart(2, '0')}</span></div>
          <div class="big-score">${fmt(run.score)}</div>
          ${newBest ? `<div class="new-best">${t('★ NEW BEST ★')}</div>` : `<div class="muted">${t('Best {n}', { n: fmt(save.best) })}</div>`}
          ${beatChallenge ? `<div class="challenge" style="margin-top:12px;justify-content:center">🏆 ${t('You beat')} <b>&nbsp;${esc(this.challenge.name)}</b>!</div>` : ''}
          <div class="stat-grid">
            <div class="stat"><b><span class="seed"></span>${fmt(run.seeds)}</b><span>${t('Seeds')}</span></div>
            <div class="stat"><b>${fmt(run.distance)}m</b><span>${t('Distance')}</span></div>
            <div class="stat"><b>${run.stats.allies}</b><span>${t('Allies')}</span></div>
            <div class="stat"><b>🎁 ${run.stats.boxes ?? 0}</b><span>Zawadi</span></div>
          </div>
          <div class="run-skills">
            <span>${t('Best combo')} <b>×${run.stats.bestCombo ?? 0}</b></span>
            <span>${t('Close calls')} <b>${run.stats.nearMiss ?? 0}</b></span>
          </div>
          ${careerSummary(career)}
          <div class="lb">
            <div class="lb-head"><b>${t('Savanna board')}</b><span class="muted">${t('Top runs')}</span></div>
            <div class="lb-slot"><p class="muted">${t('Saving your run…')}</p></div>
          </div>
          <div class="story-unlock"><span class="e">${COUNTRIES[reg.country].flag}</span><div><b>${esc(reg.name)} · ${esc(reg.title)}</b><br><span class="muted">${next ? t('Next: {place}', { place: `${COUNTRIES[next.country].flag} ${esc(next.name)}` }) : t('You crossed all five countries!')}</span></div></div>
          <div class="bet-slot"></div>
          <div class="chal-slot"></div>
          ${this.heartsLineHtml()}
          <button class="invite-line" type="button" data-act="invite"><span class="e">🤝</span><span>${t('Invite a friend: you get {a}, they get {b}', { a: `<b>${fmt(REFERRAL.reward)}</b>`, b: `<b>${fmt(REFERRAL.welcome)}</b>` })}<i class="seed"></i></span><span class="go">›</span></button>
          <div class="over-actions">
            <button class="btn again" type="button" data-act="again">${t('↻ Run again')}</button>
            <button class="btn teal share" type="button" data-act="share" aria-label="WhatsApp">${ICON.share.replace('<svg', '<svg width="22" height="22"')}<span>WhatsApp</span></button>
            <button class="btn ghost home" type="button" data-act="home" aria-label="${t('🏠 Home')}">🏠</button>
          </div>
        </div>
      </div>`);
    el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'again' || act === 'home') {
        this.leaveResults(el, run, act);
      } else if (act === 'career') {
        openCareer(this, 'Runner', run.runner, ICON.back);
      } else if (act === 'post') {
        this.postRun(el, run);
      } else if (act === 'share') {
        this.challengeSheet(run);
      } else if (act === 'board') {
        this.showBoard();
      } else if (act === 'invite') {
        this.inviteSheet();
      } else if (act === 'get-hearts') {
        this.shopSheet({ tab: 'hearts', onClose: () => el.querySelector('.hearts-line')?.replaceWith($(this.heartsLineHtml())) });
      }
    });
    this.overlay(el);
    this.cardFor(run); // draw the score card now, so the share can happen inside the tap
    this.recordFinishedRun(el, run);
    this.mountChallenges(el.querySelector('.chal-slot'));
    if (this.bet) this.settleBet(el, run);
  }

  /* ------------------------------------------------------ friend challenges */
  /** Opens a friend's challenge from the server: their route, shadow-runner recording and bet. */
  async loadChallenge(id) {
    try {
      const ch = await fetchChallenge(id);
      this.remote = ch;
      if (ch.done && !this.bet) this.closeChallenge(null);
      this.route = { ...this.route, id: ch.id, route: ch.route, startRegion: ch.startRegion };
      this.challenge = { name: ch.name, score: ch.score };
      this.ghostRun = ghostFrom(ch);
      if (this.screen?.classList.contains('title')) this.title();
    } catch {
      /* the link's own numbers still make a challenge, just without the recording or bet */
    }
  }

  /**
   * You're finished with the friend's challenge (`reason`: played or declined; null when the
   * server says so already): its card goes, here, after a reload and on your other devices.
   */
  closeChallenge(reason) {
    if (!this.challenge || this.challengeDone) return;
    this.challengeDone = true;
    rememberChallengeDone(this.challengeKey);
    if (reason && this.route.id) markChallengeDone(this.route.id, reason);
    this.forgetChallengeLink();
    if (reason === 'declined') {
      // turned down: the next run is your own again, without their route or shadow runner
      this.challenge = null;
      this.remote = null;
      this.ghostRun = null;
      this.route = routeForLink(null);
    }
    const card = this.screen?.querySelector('.challenge-card:not(.invite-card)');
    if (card) this.title();
  }

  forgetChallengeLink() {
    try {
      const search = withoutChallenge(location.search);
      if (search !== location.search) history.replaceState(history.state, '', location.pathname + search + location.hash);
    } catch {
      /* not in a browser */
    }
  }

  challengeCardHtml() {
    if (!this.challenge || this.challengeDone) return '';
    const ch = this.remote;
    const name = `<b>${esc(this.challenge.name)}</b>`;
    let bet = '';
    if (ch?.stake > 0) {
      const own = (save.betsOut ?? []).includes(ch.id);
      const pot = `<b>${fmt(ch.stake * 2)}</b>&nbsp;<span class="seed"></span>`;
      if (this.bet?.id === ch.id) {
        bet = `<div class="bet-line on">🤝 ${t('Bet on! Beat {score} to win {pot}', { score: `<b>${fmt(ch.score)}</b>`, pot })}</div>`;
      } else if (own) {
        bet = `<div class="bet-line">${t('Your bet: {stake} coins on this run', { stake: fmt(ch.stake) })}</div>`;
      } else if (ch.status === 'open') {
        const short = bettableSeeds() < ch.stake;
        bet = `
          <div class="bet-line">${t('Bet {stake} coins · winner takes {pot}', { stake: `<b>${fmt(ch.stake)}</b>`, pot })}</div>
          <button class="btn small flame bet-take" data-act="take-bet" data-click ${short ? 'disabled' : ''}>🤝 ${t('Take the bet')} · ${fmt(ch.stake)} <span class="seed"></span></button>
          ${short ? `<div class="bet-note">${t('You need {n} coins to take this bet.', { n: fmt(ch.stake) })}</div>` : ''}`;
      } else {
        bet = `<div class="bet-line">${ch.rivalName ? t('{name} already took this bet — race the shadow anyway.', { name: esc(ch.rivalName) }) : t('This bet is closed — race the shadow anyway.')}</div>`;
      }
    }
    return `
      <div class="challenge challenge-card">
        ${this.bet ? '' : `<button class="ch-close" data-act="decline-challenge" data-click aria-label="${t('Dismiss')}" title="${t('Dismiss')}">✕</button>`}
        <span class="ch-ico">🔥</span>
        <div class="ch-body">
          <div>${t('{name} challenges you to beat {score}!', { name, score: `<b>${fmt(this.challenge.score)}</b>` })}</div>
          ${this.ghostRun ? `<div class="ch-sub">👻 ${t('Their shadow runner races you on the same route.')}</div>` : ''}
          ${bet}
        </div>
      </div>`;
  }

  async takeBet(btn) {
    const ch = this.remote;
    if (!ch || this.bet) return;
    if (bettableSeeds() < ch.stake) return this.toast('🌰', t("Seeds bought in the shop can't be bet. Win more on the trail!"), 3200);
    btn.disabled = true;
    try {
      await acceptBet(ch.id, save.name || t('A friend'));
      this.bet = { id: ch.id, stake: ch.stake, pot: ch.stake * 2, score: ch.score, name: ch.name };
      audio.buy();
      this.toast('🤝', t('Bet on! Beat {score} to win {pot} coins.', { score: fmt(ch.score), pot: fmt(ch.stake * 2) }));
      this.startRun();
    } catch (err) {
      if (err.code === 'TAKEN' || err.code === 'OWN') this.remote = { ...ch, status: 'taken' };
      this.toast('⚠️', esc(err.message));
      this.title();
    }
  }

  /** Reports a bet run and shows who took the pot. `root` is the results card (or null). */
  async settleBet(root, run) {
    const bet = this.bet;
    this.bet = null;
    const slot = root?.querySelector('.bet-slot');
    if (slot) slot.innerHTML = `<div class="bet-result pending">🤝 ${t('Checking the bet…')}</div>`;
    try {
      const res = await finishBet(bet.id, run);
      if (this.remote?.id === bet.id) this.remote = { ...this.remote, status: 'settled' };
      const won = res.winner === 'rival';
      const html = won
        ? `<div class="bet-result won">🏆 <div><b>${t('You won the bet!')}</b><span>${t('+{pot} coins from {name}', { pot: fmt(res.pot), name: esc(res.hostName) })}</span></div></div>`
        : `<div class="bet-result lost">😬 <div><b>${t('{name} keeps the pot', { name: esc(res.hostName) })}</b><span>${t('You needed more than {score}.', { score: fmt(res.hostScore) })}</span></div></div>`;
      if (slot?.isConnected) {
        slot.innerHTML = html;
        root.querySelectorAll('.bank').forEach((b) => (b.textContent = fmt(save.seeds)));
      }
      else this.toast(won ? '🏆' : '😬', won ? t('You won the bet! +{pot} coins', { pot: fmt(res.pot) }) : t('{name} keeps the pot', { name: esc(res.hostName) }));
      if (won) audio.buy();
    } catch (err) {
      if (slot?.isConnected) slot.innerHTML = `<div class="bet-result lost">⚠️ <div><b>${t('The bet could not be settled')}</b><span>${esc(err.message)}</span></div></div>`;
    }
  }

  /** Winnings, refunds and news from your own bets, collected quietly in the background. */
  async collectWinnings() {
    if (this.collecting || Date.now() - (this.collectedAt ?? 0) < 20000) return;
    this.collecting = true;
    try {
      const payouts = await collectBets();
      this.collectedAt = Date.now();
      payouts.forEach((p, i) => setTimeout(() => {
        if (p.kind === 'won') this.toast('🏆', `<b>${t('{name} could not beat you!', { name: esc(p.rivalName) })}</b><br>${t('+{n} coins from your bet', { n: fmt(p.amount) })}`, 4200);
        else if (p.kind === 'forfeit') this.toast('🏆', `<b>${t('{name} never finished your challenge', { name: esc(p.rivalName ?? '') })}</b><br>${t('+{n} coins from your bet', { n: fmt(p.amount) })}`, 4200);
        else if (p.kind === 'refund') this.toast('↩️', t('Nobody took your bet — {n} coins back', { n: fmt(p.amount) }), 4200);
        else if (p.kind === 'lost') this.toast('😬', t('{name} beat your challenge and took the pot', { name: esc(p.rivalName) }), 4200);
      }, i * 4400));
      if (payouts.some((p) => p.amount > 0)) {
        audio.buy();
        if (this.screen?.classList.contains('title')) {
          const chip = this.screen.querySelector('.title-top .chip span:last-child');
          if (chip) chip.textContent = fmt(save.seeds);
        }
      }
    } catch {
      /* try again next time */
    } finally {
      this.collecting = false;
    }
  }

  /**
   * The challenge sheet: send your run to a friend, with an optional coin bet. A free
   * challenge is posted the moment the sheet opens, so Send works in one tap; a bet is locked
   * in first (the coins leave your bank), then sent.
   */
  challengeSheet(run) {
    const base = { ...run, runner: run.runner || save.runner };
    const links = new Map(); // stake → link
    let stake = 0;
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal challenge-sheet">
          <h2>${t('Challenge a friend')}</h2>
          <div class="muted">${t('They race your shadow on this exact route.')}</div>
          ${save.name ? '' : `<input class="name-input" data-name placeholder="${t('Your runner name')}" ${NAME_ATTRS}><div class="name-status" data-name-status></div>`}
          <div class="bet-head"><b>${t('Bet coins?')}</b><span>${t('Winner takes all')}</span></div>
          <div class="stakes">
            ${STAKES.map((n) => `<button class="stake ${n === 0 ? 'on' : ''}" data-stake="${n}" ${n > bettableSeeds() ? 'disabled' : ''}>${n ? `${fmt(n)}<span class="seed"></span>` : t('Free')}</button>`).join('')}
          </div>
          <div class="pot-line" data-pot></div>
          <div data-notify-slot></div>
          <div class="stack">
            <button class="btn teal big send" data-send>${ICON.share.replace('<svg', '<svg width="24" height="24"')} ${t('Send on WhatsApp')}</button>
            <button class="btn ghost" data-close data-click>${t('Not now')}</button>
          </div>
        </div>
      </div>`);
    const send = el.querySelector('[data-send]');
    const pot = el.querySelector('[data-pot]');
    const nameOf = () => runnerName(el.querySelector('[data-name]')?.value ?? '') || save.name;
    const paint = () => {
      el.querySelectorAll('[data-stake]').forEach((b) => b.classList.toggle('on', Number(b.dataset.stake) === stake));
      const ready = links.has(stake);
      pot.innerHTML = stake
        ? `${t('You put in {n}. If they take the bet and lose, you win {pot}.', { n: `<b>${fmt(stake)}</b>`, pot: `<b>${fmt(stake * 2)}</b>` })}`
        : t('Just for bragging rights.');
      const label = stake && !ready ? `🔒 ${t('Lock bet')} · ${fmt(stake)} <span class="seed"></span>` : `${ICON.share.replace('<svg', '<svg width="24" height="24"')} ${t('Send on WhatsApp')}`;
      send.innerHTML = label;
      send.classList.toggle('flame', !!stake && !ready);
      send.classList.toggle('teal', !stake || ready);
    };
    const nameInput = el.querySelector('[data-name]');
    const nameField = nameInput ? bindNameField(nameInput, el.querySelector('[data-name-status]')) : null;
    const make = async (n) => {
      const name = nameOf();
      if (!name) throw Object.assign(new Error(t('Pick a runner name first.')), { code: 'NAME' });
      if (!save.name) {
        // claim it on the leaderboard first, so it is really theirs (and not someone else's)
        const res = await this.claimName(name, { quiet: true });
        if (res.taken) {
          nameField?.taken(name, res.suggestions);
          throw Object.assign(new Error(t('“{name}” is taken. Pick another name.', { name })), { code: 'NAME' });
        }
        if (!save.name) throw Object.assign(new Error(t("Couldn't reach the leaderboard. Your name wasn't changed.")), { code: 'NAME' });
        nameInput?.remove();
        el.querySelector('[data-name-status]')?.remove();
      }
      const { id } = await createChallenge(base, n, name);
      const url = challengeUrl({ ...base, name, challengeId: id }).replace(/^https?:\/\/[^/]+/, linkOrigin());
      links.set(n, url);
      return url;
    };
    // a free challenge, ready before the first tap
    if (save.name) make(0).then(paint, () => {});
    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]') || e.target === el) return el.remove();
      const chip = e.target.closest('[data-stake]');
      if (chip && !chip.disabled) {
        stake = Number(chip.dataset.stake);
        audio.click();
        return paint();
      }
      if (!e.target.closest('[data-send]') || send.disabled) return;
      const url = links.get(stake);
      if (url) {
        this.shareOnWhatsApp({ ...base, stake }, url);
        return;
      }
      send.disabled = true;
      try {
        await make(stake);
        if (stake) {
          audio.buy();
          el.querySelectorAll('[data-stake]').forEach((b) => (b.disabled = Number(b.dataset.stake) !== stake));
          this.toast('🔒', t('Bet locked: {n} coins. Now send it!', { n: fmt(stake) }));
          this.offerNotifyInline(el.querySelector('[data-notify-slot]'));
        } else this.shareOnWhatsApp(base, links.get(0));
      } catch (err) {
        if (stake) this.toast('⚠️', `${esc(err.message)}<br>${t('Bets need a connection.')}`);
        else if (err.code === 'NAME') this.toast('✏️', esc(err.message));
        else this.shareOnWhatsApp(base); // offline: the plain link still makes a challenge
      } finally {
        send.disabled = false;
        paint();
      }
    });
    paint();
    this.overlay(el);
  }

  shareCardHtml(run) {
    const miss = run.nearMiss?.line
      ? `${esc(run.nearMiss.line)} · ${esc(run.nearMiss.shout)}`
      : t('Clean run · no close call');
    return `
      <div class="share-card">
        <div class="share-kicker">${t("Today's route")}</div>
        <div class="share-dist">${fmt(run.distance)}m</div>
        <div class="share-rank" data-share-rank>${save.name ? `${t('Today')} <span class="muted">…</span>` : `<span class="muted">${t('Save a name to get ranked today')}</span>`}</div>
        <div class="share-miss">${miss}</div>
      </div>`;
  }

  paintDailyRank(root, daily, failed = false) {
    const el = root.querySelector('[data-share-rank]');
    if (!el) return;
    if (daily?.rank) {
      const prize = PRIZES.day[daily.rank - 1];
      el.innerHTML = `${t('Today')} <b>#${fmt(daily.rank)}</b>${prize ? ` <span class="rank-prize">🎁 ${fmt(prize)}<i class="seed"></i></span>` : ''}`;
      return;
    }
    el.textContent = failed ? t("Today's rank didn't save") : t('Today — off the board');
  }

  /** The run's score card as a PNG file, drawn once per score and rank and kept ready. */
  cardFor(run) {
    const key = `${run.score}|${run.distance}|${run.rank ?? ''}`;
    if (this.card?.key !== key) {
      const card = { key, file: null };
      card.ready = makeCard(run)
        .then((blob) => (card.file = blob ? new File([blob], 'kimbia-score.png', { type: 'image/png' }) : null))
        .catch(() => null);
      this.card = card;
    }
    return this.card;
  }

  /**
   * Shares the score card image with the challenge link. Phones that can share files open the
   * share sheet (WhatsApp is right there); anything else falls back to a WhatsApp text link.
   */
  async shareOnWhatsApp(run, url) {
    const r = { ...run, name: save.name || run.name, runner: run.runner || save.runner };
    url ??= challengeUrl(r);
    const card = this.cardFor(r);
    // usually ready already; waiting briefly keeps us inside the tap that allows sharing
    const file = card.file ?? (await Promise.race([card.ready, new Promise((ok) => setTimeout(ok, 900))]));
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${shareMessage(r, shareText(r))} ${url}`, title: 'KIMBIA!' });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return; // closed the sheet
      }
    }
    const href = `https://wa.me/?text=${encodeURIComponent(`${shareMessage(r, shareText(r))} ${url}`)}`;
    const opened = window.open(href, '_blank', 'noopener,noreferrer');
    if (!opened) {
      navigator.clipboard?.writeText(href).then(
        () => this.toast('🔗', t('WhatsApp link copied — send it to a friend!')),
        () => this.toast('📲', href),
      );
    }
  }

  /** Saves a finished run. A stored name posts immediately; otherwise the card asks. */
  recordFinishedRun(root, run) {
    const plan = scoreSavePlan(save.name);
    if (plan.action === 'save' && run.score > 0) {
      this.submitRun(root, run, plan.name);
      return;
    }
    if (!(run.score > 0)) this.paintDailyRank(root, null);
    this.loadPreview(root, run, plan.action === 'ask');
  }

  async loadPreview(root, run, ask) {
    let top = [];
    let error = '';
    try {
      top = (await fetchBoard()).top || [];
    } catch (err) {
      error = err.message || t('The board is quiet right now.');
    }
    if (!root.isConnected || this.postedRunId === this.game.runId) return;
    this.lastTop = top;
    this.paintBoard(root, top, null, error, run, ask);
  }

  /**
   * Posts this run once. Later callers share the same request so Run again
   * cannot fire a second insert or leave before the first one finishes.
   */
  submitRun(root, run, name) {
    if (this.postedRunId === this.game.runId) return Promise.resolve(true);
    if (this._submitTask) return this._submitTask;
    const slot = root.querySelector('.lb-slot');
    if (slot && !slot.querySelector('.lb-list') && !slot.querySelector('[data-lb-name]')) {
      slot.innerHTML = `<p class="muted">${t('Saving your run…')}</p>`;
    }
    let finish;
    const task = new Promise((resolve) => {
      finish = resolve;
    });
    this._submitTask = task;
    (async () => {
      try {
        const data = await postScore({
          name,
          score: run.score,
          distance: run.distance,
          seeds: run.seeds,
          allies: run.stats?.allies ?? 0,
          chapter: Math.max(0, run.chapter || 0),
          runner: save.runner,
          duration: Math.max(0, Math.round(run.duration || 0)),
          mult: run.mult,
        });
        save.name = data.entry.name;
        save.playerId = data.entry.id;
        persist();
        this.postedRunId = this.game.runId;
        this.postedEntry = data.entry;
        this.lastTop = data.top;
        if (data.derby?.side) {
          adoptSide(data.derby.side);
          const side = DERBY.sides[data.derby.side];
          if (data.derby.added > 0) this.toast(side.emoji, t('<b>+{km}</b> for {side}', { km: km(data.derby.added), side: esc(t(side.name)) }), 3200);
        }
        if (data.daily?.rank) {
          run.rank = data.daily.rank;
          this.cardFor(run); // redraw with today's rank on it
        }
        if (root.isConnected) {
          this.paintBoard(root, data.top, data.entry, '', run);
          this.paintDailyRank(root, data.daily);
        }
        if (data.entry.improved && data.entry.rank) audio.buy();
        finish(true);
      } catch (err) {
        if (root.isConnected) {
          let top = this.lastTop;
          try { top = (await fetchBoard()).top || top; } catch { /* keep the card usable */ }
          this.lastTop = top;
          const message = err.code === 'NAME_TAKEN'
            ? t('“{name}” is taken. Pick another name.', { name })
            : (err.message || t('Could not save your score'));
          this.paintBoard(root, top, null, err.code === 'NAME_TAKEN' ? '' : message, run, true);
          this.paintDailyRank(root, null, true);
          if (err.code === 'NAME_TAKEN') {
            this.nameField?.taken(name, err.suggestions);
            // maybe it's theirs, from another browser or phone: offer to get it back
            const btn = $(`<button class="btn small lb-recover" type="button">🔑 ${t("It's me — get my runner back")}</button>`);
            btn.addEventListener('click', () => this.recoverSheet(name, () => this.submitRun(root, run, save.name)));
            root.querySelector('[data-name-status]')?.after(btn);
          } else root.querySelector('[data-lb-name]')?.focus();
        }
        finish(false);
      }
    })();
    return task.finally(() => {
      if (this._submitTask === task) this._submitTask = null;
    });
  }

  leaveResults(root, run, where) {
    if (this.leaveLock) return;
    this.leaveLock = true;
    this.finishLeave(root, run, where).finally(() => {
      this.leaveLock = false;
    });
  }

  async finishLeave(root, run, where) {
    const typed = root.querySelector('[data-lb-name]')?.value ?? '';
    const worthSaving = run.score > 0 || !!runnerName(typed);
    const decision = leaveDecision({
      alreadySaved: this.postedRunId === this.game.runId || !worthSaving,
      savedName: run.score > 0 ? save.name : '',
      typedName: typed,
    });
    if (decision.action === 'ask') {
      this.paintBoard(root, this.lastTop, null, t('Add your name so this run is saved.'), run, true);
      root.querySelector('[data-lb-name]')?.focus();
      return;
    }
    if (decision.action === 'save') {
      const ok = await this.submitRun(root, run, decision.name);
      if (!ok || !root.isConnected) return;
    }
    root.remove();
    if (where === 'again') this.startRun({ daily: this.wantDaily });
    else this.title();
  }

  paintBoard(root, top, entry, error, run, needName = false) {
    const slot = root.querySelector('.lb-slot');
    if (!slot) return;
    const preview = (top || []).slice(0, 5);
    let head = '';
    if (entry) {
      const rank = entry.rank ? t("You're <b>#{n}</b> on the savanna board", { n: fmt(entry.rank) }) : t('Finish a run with points to make the board');
      const note = entry.improved ? t('🎉 New personal best!') : t('Your best: <b>{n}</b>', { n: fmt(entry.score) });
      head = `<div class="lb-placed">${rank}<span class="lb-note">${note}</span></div>`;
    } else if (needName) {
      const draft = slot.querySelector('[data-lb-name]')?.value ?? save.name;
      head = `
        <p class="lb-ask">${t("Pick your runner name. It's yours for good, and your best run will post by itself after every game.")}</p>
        <form class="lb-form">
          <input class="name-input" data-lb-name placeholder="${t('Your name')}" value="${esc(draft)}" ${NAME_ATTRS} />
          <div class="name-status" data-name-status></div>
          <button class="btn teal wide" type="submit" data-act="post">${t('Save score')}</button>
        </form>`;
    }
    const msg = `<p class="lb-msg">${esc(error)}</p>`;
    const youId = save.playerId ?? null;
    const list = preview.length
      ? renderRows(preview, { youId, youName: '' })
      : (error ? '' : `<p class="muted lb-empty">${t('No scores yet. Be the first name on the board.')}</p>`);
    slot.innerHTML = `${head}${msg}${list}<button class="lb-more" type="button" data-act="board">${t('Full board ›')}</button>`;
    slot.querySelector('form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.postRun(root, run);
    });
    const field = slot.querySelector('[data-lb-name]');
    this.nameField = field ? bindNameField(field, slot.querySelector('[data-name-status]'), { current: save.name }) : null;
  }

  /** Name picked on the game-over card: claim it and post this run in one go. */
  postRun(root, run) {
    const input = root.querySelector('[data-lb-name]');
    const decision = leaveDecision({ alreadySaved: false, savedName: '', typedName: input?.value ?? '' });
    if (decision.action !== 'save') {
      const msg = root.querySelector('.lb-msg');
      if (msg) msg.textContent = t('Add your name so this run is saved.');
      input?.focus();
      return;
    }
    this.submitRun(root, run, decision.name);
  }

  /* ------------------------------------------------------------ inbox */
  /** The unread count on the title screen's 📬 button. */
  async paintInboxCount(root = this.screen) {
    try {
      const messages = await fetchInbox();
      // a brand-new runner has nothing waiting for them: older announcements don't count as unread
      if (save.inboxSeen == null && !(save.runs > 0)) markInboxRead(messages);
      const n = unreadCount(messages);
      const badge = root?.querySelector('.inbox-btn .count');
      if (!badge) return;
      badge.hidden = n === 0;
      badge.textContent = n > 9 ? '9+' : String(n);
    } catch {
      /* no badge when offline */
    }
  }

  /** Prizes, bet results and announcements, newest first; opening it marks them read. */
  showInbox() {
    this.root.querySelector('.inbox-screen')?.remove();
    const el = $(`
      <div class="screen scrim-full inbox-screen">
        <div class="sheet-head">
          <button class="icon-btn" data-act="back" data-click aria-label="${t('Back')}">${ICON.back}</button>
          <h2>${t('Inbox')}</h2>
          <div class="chip">📬</div>
        </div>
        <div class="sheet-body"><p class="muted">${t('Loading…')}</p></div>
      </div>`);
    const body = el.querySelector('.sheet-body');
    el.querySelector('[data-act=back]').addEventListener('click', () => {
      el.remove();
      this.paintInboxCount();
    });
    this.overlay(el);
    (async () => {
      try {
        const messages = await fetchInbox(true);
        if (!body.isConnected) return;
        const seen = save.inboxSeen ?? 0;
        body.innerHTML = messages.length
          ? `<div class="inbox-list">${messages.map((m, i) => {
            const d = describe(m);
            return `
              <div class="msg ${d.tone ?? ''} ${m.at > seen ? 'new' : ''}" style="animation-delay:${Math.min(i, 8) * 0.04}s">
                <span class="ic">${d.icon}</span>
                <span class="tx"><b>${esc(d.title)}</b>${d.body ? `<span>${esc(d.body)}</span>` : ''}</span>
                <small>${ago(m.at)}</small>
              </div>`;
          }).join('')}</div>
            <p class="muted inbox-foot">${t('Messages stay here for 30 days.')}</p>`
          : `<div class="panel lb-empty-card"><div class="e">📭</div><p>${t('Nothing yet. Prizes you win, your bet results and news from the game will show up here.')}</p></div>`;
        markInboxRead(messages);
      } catch (err) {
        if (body.isConnected) body.innerHTML = `<div class="panel lb-empty-card"><div class="e">🌫️</div><p>${esc(err.message)}</p></div>`;
      }
    })();
  }

  showBoard(board = 'day') {
    const tab = ['day', 'week', 'month', 'season', 'all'].includes(board) ? board : 'day';
    this.root.querySelector('.lb-screen')?.remove();
    const el = $(`
      <div class="screen scrim-full lb-screen">
        <div class="sheet-head">
          <button class="icon-btn" data-act="back" data-click aria-label="${t('Back')}">${ICON.back}</button>
          <h2>${t('Leaderboard')}</h2>
          <div class="chip">🏆</div>
        </div>
        <div class="sheet-body">
          <div class="lb-tabs">
            <button type="button" data-board="day"${tab === 'day' ? ' class="on"' : ''}>${t('Today')}</button>
            <button type="button" data-board="week"${tab === 'week' ? ' class="on"' : ''}>${t('Week')}</button>
            <button type="button" data-board="month"${tab === 'month' ? ' class="on"' : ''}>${t('Month')}</button>
            <button type="button" data-board="season"${tab === 'season' ? ' class="on"' : ''}>${t('Cup')}</button>
            <button type="button" data-board="all"${tab === 'all' ? ' class="on"' : ''}>${t('All-time')}</button>
          </div>
          <div class="lb-rows"></div>
        </div>
      </div>`);
    const rows = el.querySelector('.lb-rows');
    const load = which => {
      const page = document.createElement('div');
      rows.replaceChildren(page);
      this.fillBoard(page, which);
    };
    const close = () => el.remove();
    el.querySelector('[data-act=back]').addEventListener('click', close);
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-click]')) audio.click();
    });
    el.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-board]');
      if (tab) {
        el.querySelectorAll('[data-board]').forEach((b) => b.classList.toggle('on', b === tab));
        load(tab.dataset.board);
        return;
      }
      if (e.target.closest('[data-act=retry]')) {
        const which = el.querySelector('[data-board].on')?.dataset.board || 'day';
        load(which);
      }
    });
    this.overlay(el);
    load(tab);
  }

  async fillBoard(body, board = 'day') {
    if (board !== 'all') return this.fillPrizeBoard(body, board);
    const daily = board === 'daily';
    body.innerHTML = `<p class="muted">${daily ? t("Loading today's route…") : t('Loading the savanna board…')}</p>`;
    try {
      if (this._submitTask) await this._submitTask;
      const data = await fetchBoard(daily ? 'daily' : undefined, daily ? null : this.boardPageAt(0));
      if (!body.isConnected) return;
      const youId = save.playerId ?? null;
      const top = data.top || [];
      const intro = daily
        ? `<p class="muted" style="margin:0 4px">${t("Today's route · {day} · resets at midnight in Dar es Salaam.", { day: esc(data.day || '') })}</p>`
        : `<p class="muted" style="margin:0 4px">${t('One best run per runner, ranked by score.')}</p>`;
      const empty = daily
        ? `<div class="panel lb-empty-card"><div class="e">🌅</div><p>${t("No scores on today's route yet. Finish a run and it lands here.")}</p></div>`
        : `<div class="panel lb-empty-card"><div class="e">🌱</div><p>${t('No scores yet. Finish a run and put your name on the board.')}</p></div>`;
      if (!top.length) body.innerHTML = empty;
      else if (daily) body.innerHTML = `${intro}${renderRows(top, { youId, youName: '' })}`;
      else this.pagedRows(body, intro, '', data, board, { youId, youName: '' });
    } catch (err) {
      if (!body.isConnected) return;
      body.innerHTML = `
        <div class="panel lb-empty-card">
          <div class="e">🌫️</div>
          <p>${esc(err.message || t('Could not load the board'))}</p>
          <button class="btn" data-act="retry" data-click style="margin-top:14px">${t('Try again')}</button>
        </div>`;
    }
  }

  /** A day, week or month board: what each place wins, a live countdown, last time's champion. */
  async fillPrizeBoard(body, kind) {
    clearInterval(this.boardTick);
    body.innerHTML = `<p class="muted">${t('Loading the board…')}</p>`;
    try {
      if (this._submitTask) await this._submitTask;
      const data = await fetchBoard(kind, this.boardPageAt(0));
      if (!body.isConnected) return;
      const top = data.top || [];
      if (kind === 'season') {
        if (data.kind !== 'season') throw new Error(t('Could not load the board'));
        const head = `<div class="prize-card season-card">
          <div class="prize-top"><b>🏆 ${t('Savanna Cup')} · ${esc(data.period)}</b></div>
          <p>${t('Your three best days this quarter count. Each day contributes one posted score, capped at ×10 for ranking.')}</p>
          <b>⏳ ${timeLeft(data.endsAt)}</b>
          ${data.champion ? `<div class="champ">👑 ${t('Last champion')} · ${esc(data.champion.name)} · ${fmt(data.champion.score)}</div>` : ''}
        </div>`;
        const foot = `<p class="muted lb-foot">${t('The winner wears the crown next season. No seed payout.')}</p>`;
        if (!top.length) {
          body.innerHTML = head + `<p class="muted lb-foot">${t('Nobody has run yet. Finish a run and the top spot is yours.')}</p>` + foot;
          return;
        }
        this.pagedRows(body, head, foot, data, kind, {
          youId: save.playerId, youName: save.name, crown: data.champion?.name,
          daysLabel: n => t('{n} of 3 days', { n }),
        });
        return;
      }
      const title = { day: t("Today's prizes"), week: t("This week's prizes"), month: t("This month's prizes") }[kind];
      const last = { day: t("Yesterday's champion"), week: t("Last week's champion"), month: t("Last month's champion") }[kind];
      const p = data.prizes || PRIZES[kind];
      const champ = data.champion;
      const head = `
        <div class="prize-card">
          <div class="prize-top"><b>🎁 ${title}</b><span class="ends">⏳ <span data-ends>${timeLeft(data.endsAt)}</span></span></div>
          <div class="podium">
            ${[1, 0, 2].map((i) => `<div class="step s${i + 1}"><span class="m">${MEDAL[i]}</span><b>${fmt(p[i])}</b><i class="seed"></i></div>`).join('')}
          </div>
          <div class="prize-rest">${t('4th–10th place: {n} each', { n: `<b>${fmt(p[3])}</b>` })}<i class="seed"></i></div>
          ${champ ? `<div class="champ">👑 ${last}: <b>${esc(champ.name)}</b> · ${fmt(champ.score)}</div>` : ''}
        </div>`;
      const foot = `<p class="muted lb-foot">${t('Your best run in the period counts. Prizes land in your bank the next time you open the game.')}<br>${t('⚖️ For prizes, multipliers count up to ×10 — so everyone has a fair shot.')}</p>`;
      if (top.length) {
        this.pagedRows(body, head, foot, data, kind, {
          youId: save.playerId ?? null,
          youName: save.playerId == null ? save.name || '' : '',
          crown: champ?.name,
          counts: (n) => t('⚖️ counts {n}', { n }),
        });
      } else {
        body.innerHTML = `${head}<div class="panel lb-empty-card"><div class="e">🌅</div><p>${t('Nobody has run yet. Finish a run and the top spot is yours.')}</p></div>${foot}`;
      }
      const ends = body.querySelector('[data-ends]');
      this.boardTick = setInterval(() => {
        if (!ends.isConnected) return clearInterval(this.boardTick);
        ends.textContent = timeLeft(data.endsAt);
      }, 1000);
    } catch (err) {
      if (!body.isConnected) return;
      body.innerHTML = `
        <div class="panel lb-empty-card">
          <div class="e">🌫️</div>
          <p>${esc(err.message || t('Could not load the board'))}</p>
          <button class="btn" data-act="retry" data-click style="margin-top:14px">${t('Try again')}</button>
        </div>`;
    }
  }

  /** The page of a board starting at `from`, asking for this runner's own place on the first one. */
  boardPageAt(from) {
    return { from, me: from === 0 ? save.playerId ?? null : null };
  }

  /**
   * A board's rows a page at a time, so every runner has a place on it: "Show more" adds the next
   * 50, and until your own row has loaded it stays pinned to the bottom of the screen.
   */
  pagedRows(body, head, foot, data, board, rowOpts) {
    const total = data.total ?? data.top.length;
    body.innerHTML = `
      ${head}
      <div class="lb-count"><span>👥 ${t('{n} runners', { n: `<b>${fmt(total)}</b>` })}</span>${data.you ? `<span class="me">${t('You: {rank}', { rank: `<b>#${fmt(data.you.rank)}</b>` })}</span>` : ''}</div>
      <div class="lb-list" data-rows>${data.top.map((row) => rowHtml(row, rowOpts)).join('')}</div>
      <button class="btn ghost lb-load" type="button" data-act="more" data-click hidden></button>
      ${foot}
      <div class="lb-you" data-you hidden></div>`;
    const list = body.querySelector('[data-rows]');
    const more = body.querySelector('[data-act=more]');
    const pin = body.querySelector('[data-you]');
    const shown = new Set(data.top.map((row) => row.id));
    let next = data.from + data.top.length;
    const sync = (hasMore) => {
      more.hidden = !hasMore;
      more.disabled = false;
      more.innerHTML = t('Show more · {a}–{b} of {n}', { a: fmt(next + 1), b: fmt(Math.min(next + BOARD_PAGE, total)), n: fmt(total) });
      const you = data.you;
      pin.hidden = !you || shown.has(you.id);
      if (!pin.hidden) pin.innerHTML = `<div class="k">${t('Your place')}</div>${rowHtml(you, rowOpts)}`;
    };
    sync(data.more);
    more.addEventListener('click', async () => {
      more.disabled = true;
      more.textContent = t('Loading…');
      try {
        const page = await fetchBoard(board, this.boardPageAt(next));
        if (!list.isConnected) return;
        const fresh = (page.top || []).filter((row) => !shown.has(row.id)); // a run can shuffle rows between pages
        fresh.forEach((row) => shown.add(row.id));
        list.insertAdjacentHTML('beforeend', fresh.map((row) => rowHtml(row, rowOpts)).join(''));
        next = page.from + (page.top || []).length;
        sync(page.more);
      } catch {
        if (!list.isConnected) return;
        sync(true);
        this.toast('📡', t('Could not load the board'));
      }
    });
  }

  /** Prizes won on a board that has closed, collected when the title screen opens. */
  async collectPrizeMoney() {
    if (this.collectingPrizes || Date.now() - (this.prizesAt ?? 0) < 60000) return;
    this.collectingPrizes = true;
    try {
      const prizes = await collectPrizes();
      this.prizesAt = Date.now();
      if (prizes.length) this.prizeSheet(prizes);
    } catch {
      /* try again next time */
    } finally {
      this.collectingPrizes = false;
    }
  }

  prizeSheet(prizes) {
    const total = prizes.reduce((sum, p) => sum + p.amount, 0);
    const best = Math.min(...prizes.map((p) => p.rank));
    const el = $(`
      <div class="screen modal-wrap scrim-full prize-win">
        <div class="panel modal">
          <div class="rays"></div>
          <div class="trophy">${best <= 3 ? '🏆' : '🎁'}</div>
          <h2>${best === 1 ? t('Champion!') : t('You won a prize!')}</h2>
          <div class="muted">${t('You finished in the top spots. Here is your reward.')}</div>
          <div class="win-list">
            ${prizes.map((p) => `
              <div class="win-row">
                <span class="m">${MEDAL[p.rank - 1] ?? '🎖️'}</span>
                <span class="w"><b>${t('{place} on {board}', { place: ordinal(p.rank), board: esc(periodName(p.kind, p.period)) })}</b><small>${fmt(p.score)} ${t('pts')}</small></span>
                <span class="a">+${fmt(p.amount)}<i class="seed"></i></span>
              </div>`).join('')}
          </div>
          <div class="win-total"><span class="seed lg"></span><b data-count>0</b></div>
          <div class="stack"><button class="btn big" data-ok data-click>${t('Collect')}</button></div>
        </div>
      </div>`);
    const count = el.querySelector('[data-count]');
    const t0 = performance.now();
    const roll = (now) => {
      const k = Math.min(1, (now - t0) / 1200);
      count.textContent = `+${fmt(total * (1 - (1 - k) ** 3))}`;
      if (k < 1 && count.isConnected) requestAnimationFrame(roll);
    };
    requestAnimationFrame(roll);
    el.querySelector('[data-ok]').addEventListener('click', () => {
      audio.buy();
      el.remove();
      const chip = this.screen?.querySelector('.title-top .chip span:last-child');
      if (chip) chip.textContent = fmt(save.seeds);
    });
    this.overlay(el);
    audio.buy();
  }

  missionSetComplete() {
    const bonus = claimMissionSet();
    if (!bonus) return false;
    audio.buy();
    this.toast('🎉', `<b>${t('Mission set complete!')}</b><br>${t('Multiplier is now ×{m} · +{s} seeds', { m: multiplier(), s: fmt(bonus) })}`, 3600);
    return true;
  }

  /* -------------------------------------------------------- challenges */
  /**
   * The three missions with live progress. Finished ones are collected here for their seeds
   * (coins fly into the bank); unfinished ones can be skipped for a fee, confirmed with a
   * second tap. Once all three are settled the set bonus raises the multiplier.
   */
  mountChallenges(slot, onSet) {
    if (!slot) return;
    const render = (fresh = false) => {
      slot.innerHTML = this.challengesHtml(fresh);
      // keep the sheet's own bank chip in step
      document.querySelectorAll('.sheet-head .bank').forEach((b) => (b.textContent = fmt(save.seeds)));
    };
    render();
    let confirmTimer = 0;
    slot.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled || slot.dataset.busy) return;
      const bank = slot.querySelector('.bank');
      if (btn.dataset.collect || btn.hasAttribute('data-collect-all')) {
        const ids = btn.dataset.collect ? [btn.dataset.collect] : uncollected().map((m) => m.id);
        const from = save.seeds;
        let paid = 0;
        for (const id of ids) paid += collectMission(id);
        if (!paid) return render();
        slot.dataset.busy = '1';
        btn.disabled = true;
        await this.flySeeds(btn, slot.querySelector('.bank-chip'), Math.min(12, 4 + ids.length * 3), from, save.seeds, bank);
        delete slot.dataset.busy;
        render();
      } else if (btn.dataset.skip) {
        if (!btn.classList.contains('confirm')) {
          // first tap arms it, so a stray tap never spends seeds
          slot.querySelectorAll('.chal-skip.confirm').forEach((b) => { b.classList.remove('confirm'); b.innerHTML = b.dataset.label; });
          btn.dataset.label = btn.innerHTML;
          btn.classList.add('confirm');
          btn.innerHTML = `${t('Pay {n}?', { n: fmt(skipCost(ensureMissions().find((m) => m.id === btn.dataset.skip))) })} <span class="seed"></span>`;
          clearTimeout(confirmTimer);
          confirmTimer = setTimeout(() => { if (btn.isConnected) { btn.classList.remove('confirm'); btn.innerHTML = btn.dataset.label; } }, 3000);
          return;
        }
        clearTimeout(confirmTimer);
        const from = save.seeds;
        if (!skipMission(btn.dataset.skip)) return render();
        audio.buy();
        this.countTo(bank, from, save.seeds, 500);
        btn.closest('.chal')?.classList.add('skipping');
        setTimeout(render, 420);
      } else if (btn.hasAttribute('data-set-bonus')) {
        const from = save.seeds;
        if (!this.missionSetComplete()) return render();
        slot.dataset.busy = '1';
        await this.flySeeds(btn, slot.querySelector('.bank-chip'), 14, from, save.seeds, bank);
        delete slot.dataset.busy;
        render(true);
        onSet?.();
      }
    });
  }

  challengesHtml(fresh = false) {
    const ms = ensureMissions();
    const waiting = uncollected();
    const owed = waiting.reduce((n, m) => n + m.reward, 0);
    return `
      <div class="chal-wrap">
        <div class="chal-head">
          <b>${t('Challenges')}</b>
          <span class="chal-mult">×${multiplier()}</span>
          <span class="chip bank-chip"><span class="seed"></span><span class="bank">${fmt(save.seeds)}</span></span>
        </div>
        ${ms.map((m, i) => this.challengeRow(m, fresh, i)).join('')}
        ${waiting.length > 1 ? `<button class="btn wide chal-all" data-collect-all>${t('Collect all')} · +${fmt(owed)} <span class="seed"></span></button>` : ''}
        ${missionSetReady() ? `<button class="btn flame wide chal-set" data-set-bonus>🎉 ${t('Set bonus')} · +${fmt(setBonus(save.missionLevel))} <span class="seed"></span></button>` : ''}
      </div>`;
  }

  challengeRow(m, fresh, i) {
    const best = Math.min(m.n, m.best ?? 0);
    const pct = m.done ? 100 : Math.round((100 * best) / m.n);
    let act;
    let meta;
    if (m.skipped) {
      act = `<span class="chal-tag">${t('Skipped')}</span>`;
      meta = t('Counts towards the set');
    } else if (m.claimed) {
      act = `<span class="chal-tag paid">✓ +${fmt(m.reward)}</span>`;
      meta = t('Collected');
    } else if (m.done) {
      act = `<button class="btn small chal-collect" type="button" data-collect="${m.id}">${t('Collect')} +${fmt(m.reward)} <span class="seed"></span></button>`;
      meta = `<b>${t('Done!')}</b>`;
    } else {
      const cost = skipCost(m);
      act = `<button class="btn small ghost chal-skip" type="button" data-skip="${m.id}" ${save.seeds < cost ? 'disabled' : ''}>${t('Skip')} · ${fmt(cost)} <span class="seed"></span></button>`;
      meta = `<span><b>${fmt(best)}</b> / ${fmt(m.n)}</span><span class="pays"><b>+${fmt(m.reward)}</b><span class="seed"></span></span>`;
    }
    const cls = m.skipped ? 'skipped' : m.claimed ? 'claimed' : m.done ? 'ready' : '';
    return `
      <div class="chal ${cls}" style="${fresh ? `animation:rise .45s ${i * 0.08}s ease both` : ''}">
        <span class="chal-ico">${m.skipped ? '⏭' : m.done ? '✓' : '🎯'}</span>
        <div class="chal-body">
          <div class="chal-txt">${esc(missionText(m))}</div>
          <div class="chal-bar"><i style="width:${pct}%"></i></div>
          <div class="chal-foot"><div class="chal-meta">${meta}</div><div class="chal-act">${act}</div></div>
        </div>
      </div>`;
  }

  /** Counts a number up (or down) in place. */
  countTo(el, from, to, ms = 700) {
    if (!el) return;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Coins burst from `fromEl` and arc into `toEl`, the bank ticking up as each lands. */
  flySeeds(fromEl, toEl, n, from, to, numEl) {
    const a = fromEl.getBoundingClientRect();
    const b = (toEl ?? fromEl).getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    const bx = b.left + 18;
    const by = b.top + b.height / 2;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !toEl) {
      this.countTo(numEl, from, to, 400);
      audio.coin(3);
      return new Promise((r) => setTimeout(r, 400));
    }
    const jobs = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('span');
      c.className = 'seed fly-seed';
      document.body.appendChild(c);
      const sx = (Math.random() - 0.5) * 90;
      const sy = -30 - Math.random() * 60;
      const anim = c.animate(
        [
          { transform: `translate(${ax}px, ${ay}px) scale(0.4)`, opacity: 0 },
          { transform: `translate(${ax + sx}px, ${ay + sy}px) scale(1.15)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${bx}px, ${by}px) scale(0.7)`, opacity: 1 },
        ],
        { duration: 720 + i * 18, delay: i * 55, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' },
      );
      jobs.push(anim.finished.then(() => {
        c.remove();
        audio.coin(i);
        if (numEl) numEl.textContent = fmt(from + ((to - from) * (i + 1)) / n);
        toEl.classList.remove('bump');
        void toEl.offsetWidth;
        toEl.classList.add('bump');
      }));
    }
    return Promise.all(jobs).then(() => numEl && (numEl.textContent = fmt(to)));
  }

  /* ------------------------------------------------------------ sheets */
  sheet(title, body, onBack = () => this.title()) {
    const el = $(`
      <div class="screen scrim-full">
        <div class="sheet-head">
          <button class="icon-btn" data-act="back" data-click aria-label="${t('Back')}">${ICON.back}</button>
          <h2>${title}</h2>
          <div class="chip"><span class="seed"></span><span class="bank">${fmt(save.seeds)}</span></div>
        </div>
        <div class="sheet-body"></div>
      </div>`);
    el.querySelector('[data-act=back]').addEventListener('click', onBack);
    const b = el.querySelector('.sheet-body');
    if (typeof body === 'string') b.innerHTML = body;
    else b.appendChild(body);
    this.show(el);
    return el;
  }

  missions() {
    const el = this.sheet(t('Missions'), `
      <button class="career-link" data-goals><span>🎯 ${t('Daily missions')} · ${t('Weekly missions')}</span><strong>XP ›</strong></button>
      <div class="panel mult-hero">
        <div class="x">×${multiplier()}</div>
        <div><b style="font-size:18px">${t('Score multiplier')}</b><div class="muted" style="font-size:14px">${t('Each mission pays seeds. Settle all three — finish them or skip them — to raise your multiplier and win the set bonus.')}</div></div>
      </div>
      <div class="panel chal-panel"><div class="chal-slot"></div></div>
    `);
    el.querySelector('[data-goals]').onclick = () => openCareer(this, 'Goals', save.runner, ICON.back);
    this.mountChallenges(el.querySelector('.chal-slot'), () => {
      el.querySelector('.mult-hero .x').textContent = `×${multiplier()}`;
    });
  }

  journey() {
    save.mapSeen = save.regionMax ?? 0;
    persist();
    const max = save.regionMax ?? 0;
    const sel = Math.min(save.startRegion ?? 0, max);
    let html = `
      <div class="journey-head panel">
        <div>${t('<b>{n}</b> / {total} regions discovered', { n: max + 1, total: REGIONS.length })}</div>
        <div class="journey-bar"><i style="width:${((max + 1) / REGIONS.length) * 100}%"></i></div>
        <button class="btn ghost wide" data-act="intro" data-click style="min-height:46px;font-size:17px">${t('📖 Replay the prologue')}</button>
      </div>`;
    let lastCountry = null;
    REGIONS.forEach((r, i) => {
      const c = COUNTRIES[r.country];
      if (r.country !== lastCountry) {
        lastCountry = r.country;
        html += `<div class="country-head" style="--cc:${c.color}"><span>${c.flag}</span>${esc(c.name)}</div>`;
      }
      const open = i <= max;
      html += `
        <div class="panel region-card ${open ? '' : 'locked'} ${i === sel ? 'selected' : ''}" style="animation-delay:${i * 0.04}s">
          <div class="node">${open ? r.emoji : '🔒'}</div>
          <div class="info">
            <div class="num">${i === 0 ? t('START') : `${(r.at / 1000).toFixed(1)} km`} · ${esc(r.title)}</div>
            <h3>${open ? esc(r.name) : '???'}</h3>
            <p>${open ? esc(r.blurb) : t('Keep running to discover this place.')}</p>
            ${open ? `<blockquote>“${esc(r.line)}” <span class="muted">— ${esc(r.speaker)}</span></blockquote>` : ''}
            ${open ? `<button class="btn ${i === sel ? 'ghost' : 'teal'} start-here" data-start="${i}" ${i === sel ? 'disabled' : ''}>${i === sel ? t('✓ Starting here') : t('Start runs here')}</button>` : ''}
          </div>
        </div>`;
    });
    const el = this.sheet(t('The Journey'), html);
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-act=intro]')) return this.intro(() => this.journey());
      const st = e.target.closest('[data-start]');
      if (st) {
        save.startRegion = Number(st.dataset.start);
        persist();
        audio.buy();
        this.title();
      }
    });
  }

  runners() {
    this.game.toMenu('select');
    let wardrobe = false;
    let preview = null;
    this.selIdx = Math.max(0, RUNNERS.findIndex((r) => r.id === save.runner));
    const render = (scroll = 0) => {
      const r = RUNNERS[this.selIdx];
      const xp = save.career.runners[r.id]?.xp ?? 0;
      const level = levelOf(xp);
      const target = LEVELS[level];
      const floor = LEVELS[level - 1];
      const highest = mastery(save.career);
      const clothes = [...wearable(save.side), ...LEGENDS];
      const outfit = clothes.find(o => o.id === (preview ?? save.outfit)) ?? OUTFITS[0];
      if (this.game.runnerId !== r.id || this.game.outfitId !== outfit.id) this.game.setRunner(r.id, outfit.id);
      this.game.runner.root.rotation.y = this.game.previewAngle;
      const owned = save.owned.includes(r.id);
      const selected = save.runner === r.id;
      const el = $(`
        <div class="screen select scrim-bottom">
          <div class="sheet-head">
            <button class="icon-btn" data-act="back" data-click aria-label="${t('Back')}">${ICON.back}</button>
            <h2>${t('Runners')}</h2>
            <div class="chip"><span class="seed"></span><span>${fmt(save.seeds)}</span></div>
          </div>
          <div class="runner-stage">
            <div class="stage-tools">
              <button data-act="portrait" data-click aria-pressed="${this.game.previewClose}">${t(this.game.previewClose ? 'Full view' : 'Close-up')}</button>
              <button data-act="turn" data-click>↻ ${t('Turn')}</button>
            </div>
            <div class="stage-tools">
            <button data-act="demo" data-click>⚡ ${t('Demo')}</button>
            <button data-act="sprint" data-click aria-pressed="${this.game.previewSprint}">${t(this.game.previewSprint ? 'Stand' : 'Sprint')}</button>
            </div>
          </div>
          <div class="panel select-card">
            <div class="runner-info">
              <div class="runner-heading">
                <h2 aria-live="polite">${esc(r.name)} <small>${this.selIdx + 1}/${RUNNERS.length}</small></h2>
                <button class="runner-level" data-act="training">${t('Level {n}', { n: level })} ›</button>
              </div>
              <div class="role">${r.country ? `${COUNTRIES[r.country].flag} ` : ''}${esc(r.title)}</div>
              <div class="xp-track"><progress max="${target ? target - floor : 1}" value="${target ? xp - floor : 1}"></progress><b>${fmt(xp)}${target ? ' / ' + fmt(target) : ' ★'} XP</b></div>
              <div class="kit-tabs">
                <button data-tab="runner" aria-pressed="${!wardrobe}">${t('Runner')}</button>
                <button data-tab="outfit" aria-pressed="${wardrobe}">${t('Outfit')} · ${esc(outfit.name)}</button>
              </div>
              <div class="closet" ${wardrobe ? '' : 'hidden'}>
                <div class="outfits" role="group" aria-label="${t('Outfit')}">
                  ${clothes.map(o => {
                    const locked = o.level > highest;
                    return `<button type="button" class="${o.id === outfit.id ? 'on' : ''}" data-outfit="${o.id}" aria-pressed="${o.id === outfit.id}">
                      <i class="fabric ${o.id}" aria-hidden="true"></i>
                      ${esc(o.name)}${locked ? '<small>🔒</small>' : ''}</button>`;
                  }).join('')}
                </div>
                <div class="outfit-line">${outfit.level > highest ? '🔒 ' + t('Level {n}', { n: outfit.level }) + ' · ' : ''}${esc(outfit.line)}</div>
              </div>
              <div ${wardrobe ? 'hidden' : ''}>
              <p>${esc(r.bio)}</p>
              ${r.perk ? `<div class="perk-badge"><span class="pi">${r.perk.icon}</span><span><b>${esc(t(r.perk.name))}</b><small>${esc(t(r.perk.desc))}</small></span></div>` : ''}
              <div class="skill-detail">⚡ ${t('Runner skill')} · ${esc(skillText(r.id))}<br>${t('Two free uses per run')}</div>
              </div>
            </div>
            <div class="select-nav">
              <button class="arrow" data-act="prev" aria-label="${t('Previous')}">‹</button>
              ${outfit.level > highest
                ? `<button class="btn ghost" data-act="training" data-click>🔒 ${t('Level {n}', { n: outfit.level })} · ${t('Profile')} ›</button>`
                : owned
                ? `<button class="btn ${selected ? 'ghost' : ''}" data-act="pick" data-click ${selected ? 'disabled' : ''}>${selected ? t('✓ Selected') : t('Select')}</button>`
                : `<button class="btn flame" data-act="buy" data-click ${save.seeds < r.cost ? 'disabled' : ''}>${t('Unlock · {cost}', { cost: fmt(r.cost) })} <span class="seed"></span></button>`}
              <button class="arrow" data-act="next" aria-label="${t('Next')}">›</button>
            </div>
          </div>
        </div>`);
      el.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'back') {
          this.game.setRunner(save.runner);
          return this.title();
        }
        if (act === 'training') return openCareer(this, 'Runner', r.id, ICON.back);
        if (act === 'portrait' || act === 'demo') {
          const game = this.game;
          game.previewClose = act === 'portrait' && !game.previewClose;
          game.previewTime = act === 'demo' ? 4 : 0;
          game.skillBurst = 0;
          game.previewSprint = false;
          const portrait = el.querySelector('[data-act=portrait]');
          portrait.textContent = t(game.previewClose ? 'Full view' : 'Close-up');
          portrait.setAttribute('aria-pressed', String(game.previewClose));
          const sprint = el.querySelector('[data-act=sprint]');
          sprint.textContent = t('Sprint');
          sprint.setAttribute('aria-pressed', 'false');
          return;
        }
        if (act === 'turn') {
          this.game.previewAngle += Math.PI / 2;
          return;
        }
        if (act === 'sprint') {
          const button = e.target.closest('button');
          this.game.previewTime = 0;
          this.game.previewSprint = !this.game.previewSprint;
          button.setAttribute('aria-pressed', String(this.game.previewSprint));
          button.textContent = t(this.game.previewSprint ? 'Stand' : 'Sprint');
          return;
        }
        if (act === 'prev' || act === 'next') {
          this.game.previewAngle = 0;
          this.selIdx = (this.selIdx + (act === 'next' ? 1 : -1) + RUNNERS.length) % RUNNERS.length;
          audio.click();
          return render();
        }
        if (act === 'buy' && save.seeds >= r.cost) {
          save.seeds -= r.cost;
          save.owned.push(r.id);
          save.runner = r.id;
          persist();
          audio.buy();
          this.toast(r.emoji, t('<b>{name}</b> joins the run!', { name: esc(r.name) }));
          return render();
        }
        if (act === 'pick') {
          save.runner = r.id;
          persist();
          render();
        }
        const tab = e.target.closest('[data-tab]');
        if (tab) {
          wardrobe = tab.dataset.tab === 'outfit';
          preview = null;
          return render();
        }
        const outfitBtn = e.target.closest('[data-outfit]');
        if (outfitBtn) {
          const choice = clothes.find(o => o.id === outfitBtn.dataset.outfit);
          if (!choice) return;
          if (choice.level > highest) {
            preview = choice.id;
            return render(el.querySelector('.runner-info').scrollTop);
          }
          preview = null;
          save.outfit = outfitId(choice.id);
          persist();
          audio.click();
          render(el.querySelector('.runner-info').scrollTop);
        }
      });
      // A vertical swipe scrolls the details on small screens.
      let sx = null, sy = 0;
      el.addEventListener('touchstart', (e) => {
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }, { passive: true });
      el.addEventListener('touchend', (e) => {
        if (sx == null) return;
        const dx = e.changedTouches[0].clientX - sx;
        sx = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - sy)) {
          this.game.previewAngle = 0;
          this.selIdx = (this.selIdx + (dx < 0 ? 1 : -1) + RUNNERS.length) % RUNNERS.length;
          render();
        }
      });
      this.show(el);
      el.querySelector('.runner-info').scrollTop = scroll;
      const stage = el.querySelector('.runner-stage');
      const frame = () => {
        if (this.screen === el) this.game.frameRunner(stage.getBoundingClientRect());
      };
      frame();
      this.stageObserver = new ResizeObserver(frame);
      this.stageObserver.observe(stage);
      this.stageObserver.observe(el);
    };
    render();
  }

  /** Installs the game: the browser's own prompt where there is one, otherwise a how-to. */
  /**
   * Install. One tap where the browser can install (Android, desktop Chrome/Edge); on iPhone
   * and iPad, steps for this exact browser with pictures of the buttons, and an arrow that
   * points at the Share button; elsewhere, how to get to a browser that can install.
   */
  async installApp() {
    audio.click();
    if (install.how === 'prompt') {
      const outcome = await install.prompt();
      if (outcome === 'accepted') this.toast('📲', t('Kimbia! is on your home screen. Karibu tena!'));
      if (outcome !== 'unavailable') return;
    }
    const how = install.how;
    const key = (icon) => `<span class="key">${icon}</span>`;
    const step = (n, html) => `<li><b>${n}</b><span>${html}</span></li>`;
    const addRow = `<span class="ios-row">${key(ICON.addHome)} ${t('Add to Home Screen')}</span>`;
    const where = device.ipad ? t('at the top right of Safari') : t('in the bar at the bottom of Safari');
    const steps = {
      'ios-safari': [
        step(1, t('Tap <b>Share</b> {icon} {where}', { icon: key(ICON.share), where })),
        step(2, t('Scroll down and tap {row}', { row: addRow })),
        step(3, t('Tap <b>Add</b>. Kimbia! opens full screen, even offline')),
      ],
      'ios-safari26': [
        step(1, t('Tap {icon} at the bottom right of Safari', { icon: key(ICON.dots) })),
        step(2, t('Tap <b>Share</b> {icon}', { icon: key(ICON.share) })),
        step(3, t('Tap {row}, then <b>Add</b>', { row: addRow })),
      ],
      'ios-browser': [
        step(1, t('Tap <b>Share</b> {icon} at the top right, in the address bar', { icon: key(ICON.share) })),
        step(2, t('Scroll down and tap {row}', { row: addRow })),
        step(3, t('Tap <b>Add</b>. Kimbia! opens full screen, even offline')),
      ],
      'ios-open': [
        step(1, t('Copy the game link with the button below')),
        step(2, t('Open <b>Safari</b> and paste it into the address bar')),
        step(3, t('Then tap <b>Share</b> {icon} → {row}', { icon: key(ICON.share), row: addRow })),
      ],
      inapp: [
        step(1, t('Tap the <b>⋮</b> or <b>•••</b> menu in this app')),
        step(2, t('Choose <b>Open in browser</b> (Chrome or Safari)')),
        step(3, t('Tap <b>Install</b> on the Kimbia! home screen there')),
      ],
      menu: [
        step(1, t('Open your browser menu <b>⋮</b>')),
        step(2, t('Tap <b>Install app</b> or <b>Add to Home screen</b>')),
        step(3, t('Confirm. Kimbia! opens full screen, even offline')),
      ],
    }[how] ?? [];
    const ios = device.platform === 'ios';
    const name = { safari: 'Safari', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' }[device.browser];
    const chip = ios ? `${device.ipad ? 'iPad' : 'iPhone'}${device.inApp ? '' : name ? ` · ${name}` : ''}` : '';
    const canPoint = ['ios-safari', 'ios-safari26', 'ios-browser'].includes(how);
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal install-card">
          <div class="install-icon"><img src="/icons/apple-touch-icon.png" alt="" width="72" height="72" /></div>
          ${chip ? `<div class="device-chip">📱 ${esc(chip)}</div>` : ''}
          <h2>${t(ios ? 'Add to Home Screen' : 'Install Kimbia!')}</h2>
          <p class="muted">${how === 'ios-open' ? t('iPhone can only add games to the home screen from Safari.') : t('Play from your home screen: full screen, quicker to open, and it works offline.')}</p>
          <ol class="install-steps">${steps.join('')}</ol>
          ${ios ? `<div class="carry-box" data-carry><span class="spin"></span>${t('Packing your progress for the home-screen app…')}</div>` : ''}
          <div class="stack">
            ${canPoint ? `<button class="btn" data-act="point" data-click>👆 ${t('Show me where')}</button>` : ''}
            ${how === 'ios-open' ? `<button class="btn" data-act="copy" data-click>🔗 ${t('Copy game link')}</button>` : ''}
            <button class="btn ${canPoint || how === 'ios-open' ? 'ghost' : ''}" data-act="close" data-click>${t('Got it')}</button>
          </div>
        </div>
      </div>`);
    el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'point') {
        el.remove();
        this.pointAtShare(how);
      } else if (act === 'copy') {
        const url = carried ? restoreLink(carried) : location.origin + location.pathname;
        try {
          await navigator.clipboard.writeText(url);
          this.toast('🔗', t('Link copied — now open Safari and paste it'));
        } catch {
          this.toast('🔗', esc(url), 6000);
        }
      } else if (act === 'close' || e.target === el) el.remove();
    });
    this.overlay(el);
    // iPhone keeps the home-screen app's storage apart from Safari's: carry the progress over
    let carried = null;
    if (ios) {
      const box = el.querySelector('[data-carry]');
      createProgressCode().then((code) => {
        carried = code;
        if (how !== 'ios-open') carryCodeIntoInstall(code);
        box.innerHTML = `<b>🎒 ${t('Your progress comes too')}</b><span>${t('The home-screen app opens with your coins, runners and name. If it ever asks, your code is')}</span><code>${prettyCode(code)}</code>`;
        box.classList.add('ready');
      }, () => {
        box.innerHTML = `<span>${t('Offline? Your progress stays in this browser — you can move it later in Settings → Move my progress.')}</span>`;
      });
    }
  }

  /** A bouncing arrow at the browser's Share (or •••) button, which lives outside the page. */
  pointAtShare(how) {
    const spot = how === 'ios-safari26' ? 'bottom-right' : how === 'ios-browser' || device.ipad ? 'top-right' : 'bottom';
    const label = how === 'ios-safari26'
      ? t('Tap ••• here, then Share → Add to Home Screen')
      : t('Tap Share here, then Add to Home Screen');
    const el = $(`
      <div class="share-pointer ${spot}" role="status">
        <div class="bubble">${ICON.addHome}<span>${label}</span></div>
        <div class="arrow">${spot === 'top-right' ? '⬆' : '⬇'}</div>
      </div>`);
    const close = () => el.remove();
    el.addEventListener('click', close);
    document.body.appendChild(el);
    setTimeout(close, 9000);
  }

  /**
   * iPhone and iPad never offer to install on their own, so a returning player is asked once,
   * gently, after a couple of runs.
   */
  maybeNudgeInstall() {
    if (device.platform !== 'ios' || !install.offered || save.iosNudge || (save.runs ?? 0) < 2) return;
    if (install.how === 'ios-open') return; // can't install from here; the Install button explains
    setTimeout(() => {
      if (!this.claimNudge()) return; // another pop-up had this visit: try next time
      save.iosNudge = true;
      persist();
      const el = $(`
        <div class="install-nudge panel">
          <img src="/icons/apple-touch-icon.png" alt="" width="48" height="48" />
          <div class="txt"><b>${t('Play Kimbia! like an app')}</b><span>${t('Add it to your Home Screen: full screen and it works offline.')}</span></div>
          <div class="acts"><button class="btn small" data-act="show">${t('Show me')}</button><button class="later" data-act="later">${t('Later')}</button></div>
        </div>`);
      el.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        el.remove();
        if (act === 'show') this.installApp();
      });
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 12000);
    }, 1800);
  }

  /* ------------------------------------------------ getting a runner back */
  /** Runners with a name but no recovery PIN are asked once to protect it. */
  /* ---------------------------------------------------------- updates */
  /** A newer version is live: a banner on the home screen refreshes onto it with one tap. */
  async checkForUpdate(root = this.screen) {
    if (!this.watchingUpdates) {
      this.watchingUpdates = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.screen?.classList.contains('title')) this.checkForUpdate(this.screen);
      });
    }
    if (!(await updateWaiting())) return;
    if (!root?.isConnected || !root.classList.contains('title') || root.querySelector('.update-bar')) return;
    const bar = $(`
      <button class="update-bar" data-click>
        <span class="spark">✨</span>
        <span class="tx"><b>${t('A new update is ready')}</b><small>${t('Tap to get the latest version')}</small></span>
        <span class="go">${t('Update')}</span>
      </button>`);
    bar.addEventListener('click', () => {
      bar.classList.add('busy');
      bar.querySelector('.go').textContent = '…';
      applyUpdate();
    });
    root.querySelector('.trail-brief')?.prepend(bar);
  }

  /** Once after each update: what changed, so returning players know what to try. */
  maybeShowWhatsNew() {
    const entry = unseenUpdate();
    if (!entry || this.whatsNewShown) return;
    this.whatsNewShown = true;
    this.askedThisVisit = true; // no notification ask on top of it this visit
    setTimeout(() => {
      if (!this.claimNudge()) {
        this.whatsNewShown = false;
        return;
      }
      const el = $(`
        <div class="screen modal-wrap scrim-full">
          <div class="panel modal whats-new">
            <div class="kicker">${t("What's new")}</div>
            <div class="badge">${entry.emoji}</div>
            <h2>${esc(t(entry.title))}</h2>
            <ul>${entry.items.map((line) => `<li>${esc(t(line))}</li>`).join('')}</ul>
            <div class="stack"><button class="btn big" data-ok data-click>${t("Let's go!")}</button></div>
          </div>
        </div>`);
      el.querySelector('[data-ok]').addEventListener('click', () => {
        markUpdateSeen(entry.id);
        el.remove();
      });
      this.overlay(el);
    }, 900);
  }

  /* ------------------------------------------ today's place and this week's park */
  weekChipHtml() {
    const park = weekPark();
    const flag = COUNTRIES[park.country]?.flag ?? '';
    return `<button class="week-chip" data-act="week" data-click>
      <span class="flag">${flag}</span>
      <span><small>${t("This week's park")}</small><b>${esc(park.name)}</b></span>
      <span class="go">${t("Week's #1 wins {n}", { n: `<b>${fmt(PRIZES.week[0])}</b>` })}<i class="seed"></i></span>
    </button>`;
  }

  /** Fills "You're #n today" on the prize ribbon once the daily board answers. */
  async paintDailyPlace(root) {
    const slot = root.querySelector('[data-daily-place]');
    if (!slot || save.playerId == null) return;
    try {
      const data = await fetchBoard('day', { from: 0, me: save.playerId });
      if (!slot.isConnected) return;
      const rank = data.you?.rank;
      if (!rank) return;
      slot.innerHTML = t("You're #{n} today", { n: `<b>${fmt(rank)}</b>` });
      slot.closest('.prize-ribbon')?.classList.add('placed');
    } catch {
      /* offline or a quiet board: leave the prize line as it is */
    }
  }

  /* -------------------------------------------------------- derby day */
  /** The tug of war on the title screen; the numbers arrive from the server a moment later. */
  derbyCardHtml() {
    const live = derbyLive();
    const mine = DERBY.sides[save.side];
    const [g, r] = Object.values(DERBY.sides);
    return `
      <div class="derby-card ${live ? '' : 'over'}" data-act="derby" data-click role="button">
        <div class="derby-top">
          <b>⚽ ${t('Kariakoo Derby Special')}</b>
          ${live ? `<span class="ends">⏳ <span data-ends>${timeLeft(DERBY.closes)}</span></span>` : `<span class="ends">${t('Final score')}</span>`}
        </div>
        <div class="rope" data-rope style="--g:50%">
          <i class="g"></i><i class="r"></i><span class="knot"></span>
        </div>
        <div class="derby-legend">
          <span><b data-km="green">…</b><small>${g.emoji} ${t(g.name)}</small></span>
          <div class="derby-cta" data-cta>${live
            ? mine ? `${mine.emoji} ${t('Your side')}` : `<span class="pick">${t('Pick your side')}</span>`
            : ''}</div>
          <span class="right"><b data-km="red">…</b><small>${t(r.name)} ${r.emoji}</small></span>
        </div>
      </div>`;
  }

  async paintDerby(root) {
    const card = root.querySelector('.derby-card');
    if (!card) return;
    try {
      const data = await fetchDerby();
      if (!card.isConnected) return;
      // the rope and the numbers compare metres per fan (server/derby.js), so a big crowd or one
      // marathon runner can't settle it alone; older servers only send the totals
      const g = data.sides.green.perFan ?? data.sides.green.distance;
      const r = data.sides.red.perFan ?? data.sides.red.distance;
      const share = g + r ? Math.round((g / (g + r)) * 1000) / 10 : 50;
      card.querySelector('[data-rope]').style.setProperty('--g', `${Math.min(92, Math.max(8, share))}%`);
      const perFan = data.sides.green.perFan != null ? `<em>/${esc(t('fan'))}</em>` : '';
      card.querySelector('[data-km=green]').innerHTML = `${esc(km(g))}${perFan}`;
      card.querySelector('[data-km=red]').innerHTML = `${esc(km(r))}${perFan}`;
      if (!data.live) {
        const lead = g === r ? null : DERBY.sides[g > r ? 'green' : 'red'];
        card.querySelector('[data-cta]').innerHTML = lead ? t('{side} won the Kariakoo Derby!', { side: `<b>${lead.emoji} ${esc(t(lead.name))}</b>` }) : t("It's a draw!");
      }
    } catch {
      card.querySelector('[data-km=green]').textContent = '–';
      card.querySelector('[data-km=red]').textContent = '–';
    }
  }

  /** Pick a side: two kits, one choice, and that kit is yours to keep. */
  derbySheet() {
    if (!derbyLive() || save.side) return this.derbyInfo();
    let pick = null;
    const kit = (s) => `
      <button type="button" class="kit-card ${s.id}" data-side="${s.id}" style="--c:${s.color};--a:${s.accent}">
        <span class="shirt"><i></i></span>
        <b>${esc(t(s.name))}</b>
      </button>`;
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal derby-pick">
          <div class="kicker">⚽ ${t('Kariakoo Derby Special')}</div>
          <h2>${t('Pick your side')}</h2>
          <div class="muted">${t('Every run you finish adds its distance to your side. The bigger total when the whistle blows wins the Kariakoo Derby.')}</div>
          <div class="kits">${Object.values(DERBY.sides).map(kit).join('')}</div>
          <p class="muted fine">${t('One side per runner — no switching. The limited kit stays yours after the Kariakoo Derby Special.')}</p>
          <div class="stack">
            <button class="btn big" data-ok data-click disabled>${t('Choose a kit')}</button>
            <button class="btn ghost" data-no data-click>${t('Not now')}</button>
          </div>
        </div>
      </div>`);
    const ok = el.querySelector('[data-ok]');
    el.addEventListener('click', async (e) => {
      const card = e.target.closest('[data-side]');
      if (card) {
        pick = card.dataset.side;
        el.querySelectorAll('[data-side]').forEach((c) => c.classList.toggle('on', c === card));
        ok.disabled = false;
        ok.textContent = t('Join {side}', { side: t(DERBY.sides[pick].name) });
        audio.click();
        return;
      }
      if (e.target.closest('[data-no]')) return el.remove();
      if (e.target.closest('[data-ok]') && pick) {
        ok.disabled = true;
        await joinSide(pick);
        audio.buy();
        el.remove();
        this.game.setRunner(save.runner);
        const s = DERBY.sides[save.side];
        this.toast(s.emoji, t("You're {side}! Your limited kit is on — now run for your side.", { side: `<b>${esc(t(s.name))}</b>` }), 4200);
        if (this.screen?.classList.contains('title')) this.title();
      }
    });
    this.overlay(el);
  }

  derbyInfo() {
    const mine = DERBY.sides[save.side];
    const wearing = String(save.outfit).startsWith('derby-');
    if (mine && !wearing) {
      save.outfit = `derby-${mine.id}`;
      persist();
      this.game.setRunner(save.runner);
      this.toast(mine.emoji, t('Kit on: {side}', { side: esc(t(mine.name)) }));
      return;
    }
    this.toast('⚽', mine ? t('You run for {side} — every run pulls the rope', { side: `<b>${esc(t(mine.name))}</b>` }) : t('The Kariakoo Derby Special is over — thanks for running!'), 3200);
  }

  /* ----------------------------------------------------- notifications */
  /** Offer browser permission once, after a player has tried the game. */
  maybeAskForNotify() {
    if (save.notifyAsked || (save.runs ?? 0) < 1 || this.askedThisVisit) return;
    if (notifyState() !== 'yes' || Notification.permission !== 'default') return;
    this.askedThisVisit = true;
    setTimeout(async () => {
      if (!(await pushReady())) return; // not set up on the server yet: ask another day
      if (save.notifyAsked || notifyState() !== 'yes' || Notification.permission !== 'default') return;
      if (!this.claimNudge()) return;
      save.notifyAsked = true;
      persist();
      this.notifySheet();
    }, 2600);
  }

  /** Why say yes: the three things we will ever send. */
  notifySheet() {
    const state = notifyState();
    const ios = state === 'ios-install';
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal notify-card">
          <div class="bell"><span>🔔</span><i></i></div>
          <h2>${t('Never miss a prize')}</h2>
          <div class="notify-list">
            <div><span>🏆</span><p><b>${t('Prize wins')}</b>${t('When you finish in the top spots of the day, week or month.')}</p></div>
            <div><span>🎯</span><p><b>${t('Challenge results')}</b>${t('The moment a friend takes your bet, and who won.')}</p></div>
            <div><span>🏁</span><p><b>${t('A nudge to run')}</b>${t("In the evening, when today's race is still open. Never more than once a day.")}</p></div>
          </div>
          ${ios ? `<p class="muted">${t('On iPhone, notifications work once Kimbia! is on your home screen.')}</p>` : ''}
          <div class="stack">
            <button class="btn big" data-ok data-click>${ios ? t('📲 Install Kimbia!') : t('🔔 Turn on')}</button>
            <button class="btn ghost" data-no data-click>${t('Not now')}</button>
          </div>
        </div>
      </div>`);
    el.querySelector('[data-no]').addEventListener('click', () => el.remove());
    el.querySelector('[data-ok]').addEventListener('click', async (e) => {
      if (ios) {
        el.remove();
        return this.installApp();
      }
      e.currentTarget.disabled = true;
      await this.turnOnNotify();
      el.remove();
    });
    this.overlay(el);
  }

  async turnOnNotify() {
    try {
      const res = await enableNotifications();
      if (res === 'on') {
        audio.buy();
        this.toast('🔔', t("Notifications are on. We'll tell you when you win."));
      } else if (res === 'blocked') {
        this.toast('🔕', t('Notifications are blocked for this site. Allow them in your browser settings.'), 4200);
      }
      return res;
    } catch (err) {
      this.toast('📡', esc(t(err.message || 'Notifications are unavailable.')));
      return 'off';
    }
  }

  /** On the challenge sheet, once a bet is locked: hear the result the moment it lands. */
  async offerNotifyInline(slot) {
    if (!slot || notifyState() !== 'yes' || !(await pushReady())) return;
    slot.innerHTML = `<button class="notify-inline" data-click>🔔 <span>${t('Tell me when they finish')}</span></button>`;
    slot.querySelector('button').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const res = await this.turnOnNotify();
      slot.innerHTML = res === 'on' ? `<div class="notify-inline done">✅ <span>${t("We'll tell you who wins.")}</span></div>` : '';
    });
  }

  notifyRow() {
    const wanted = notificationsWanted();
    const state = notifyState();
    const label = t('🔔 Notifications');
    const note = {
      off: 'Off on this device',
      'ios-install': 'Install the app to turn on',
      blocked: 'Blocked in browser settings',
      no: 'This browser does not support push notifications.',
      on: 'Browser alerts are active.',
      yes: pushReadyNow() ? 'Allow browser alerts to finish setup.' : 'Notifications are unavailable.',
    }[state];
    const action = state === 'ios-install'
      ? `<button class="btn small" data-act="install" data-click>${t('Install')}</button>`
      : state === 'yes' && pushReadyNow()
        ? `<button class="btn small" data-act="notify-allow" data-click>${t('Allow')}</button>` : '';
    return `<div class="toggle-row"><span>${label}<small class="row-note" aria-live="polite">${t(note)}</small></span><button class="switch ${wanted ? 'on' : ''}" data-act="notify" role="switch" aria-checked="${wanted}" aria-label="${label}"></button></div>${action ? `<div class="toggle-row">${action}</div>` : ''}`;
  }

  paintNotifyRow(sheet, focus) {
    const slot = sheet.querySelector('[data-notify-settings]');
    if (!slot) return;
    slot.innerHTML = this.notifyRow();
    if (focus) slot.querySelector('[data-act=notify]').focus();
  }

  async toggleNotify(sheet, allow = false) {
    const button = sheet.querySelector(allow ? '[data-act=notify-allow]' : '[data-act=notify]');
    if (!button || button.disabled) return;
    button.disabled = true;
    audio.click();
    try {
      if (allow) {
        save.notifyAsked = true;
        persist();
        await this.turnOnNotify();
      } else {
        const sync = notificationsWanted() ? disableNotifications() : enableNotificationPreference();
        this.paintNotifyRow(sheet, true);
        await sync;
      }
    } catch {
      // The preference was saved; startup or reconnection retries the device sync.
    } finally {
      if (sheet.isConnected) this.paintNotifyRow(sheet, sheet.contains(document.activeElement));
    }
  }

  maybeAskForPin() {
    if (!save.name || save.pinSet || save.pinAsked || (save.runs ?? 0) < 1) return;
    setTimeout(() => {
      if (!this.claimNudge()) return;
      save.pinAsked = true;
      persist();
      this.pinSheet(false, true);
    }, 2200);
  }

  /** Set (or change) the recovery PIN for this device's runner. */
  pinSheet(afterRecovery = false, nudge = false) {
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal pin-card">
          <div style="font-size:50px">🔐</div>
          <h2>${afterRecovery ? t('Lock it in') : t('Protect your runner')}</h2>
          <p class="muted">${t('Choose a 4–6 digit PIN. With your runner name and this PIN you can get <b>{name}</b> — coins, runners and best score — back on any phone, any time.', { name: esc(save.name) })}</p>
          <div class="pin-fields">
            <input class="name-input pin-input" data-pin type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="${t('PIN')}" autocomplete="new-password" />
            <input class="name-input pin-input" data-pin2 type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="${t('Again')}" autocomplete="new-password" />
          </div>
          <p class="pin-err" data-err></p>
          <div class="stack">
            <button class="btn" data-act="save" data-click>${t('Save PIN')}</button>
            <button class="btn ghost" data-act="close" data-click>${nudge ? t('Later') : t('Close')}</button>
          </div>
        </div>
      </div>`);
    const err = el.querySelector('[data-err]');
    el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close' || e.target === el) return el.remove();
      if (act !== 'save') return;
      const pin = el.querySelector('[data-pin]').value.trim();
      if (!/^\d{4,6}$/.test(pin)) return (err.textContent = t('Use 4 to 6 numbers.'));
      if (pin !== el.querySelector('[data-pin2]').value.trim()) return (err.textContent = t("The two PINs don't match."));
      const btn = e.target.closest('button');
      btn.disabled = true;
      try {
        await setRecoveryPin(pin);
        el.remove();
        audio.buy();
        this.toast('🔐', t('PIN saved. Your runner is safe — remember it!'), 3600);
        if (this.screen?.classList.contains('title')) this.title();
      } catch (ex) {
        err.textContent = ex.code === 'NO_RUNNER' ? t('Finish a run and save your score with your name first.') : ex.message;
      } finally {
        btn.disabled = false;
      }
    });
    this.overlay(el);
    setTimeout(() => el.querySelector('[data-pin]')?.focus(), 350);
  }

  /** Runner name + PIN (or a recovery code from the admin) on any phone or browser. */
  recoverSheet(name = '', onDone) {
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal pin-card">
          <div style="font-size:50px">🔑</div>
          <h2>${t('Get my runner back')}</h2>
          <p class="muted">${t('Type your runner name and the PIN you set. Your name, coins and runners come back to this phone.')}</p>
          <input class="name-input" data-name placeholder="${t('Runner name')}" value="${esc(name)}" ${NAME_ATTRS} />
          <input class="name-input pin-input" data-pin maxlength="9" placeholder="${t('PIN or recovery code')}" autocomplete="off" autocapitalize="characters" spellcheck="false" />
          <p class="pin-err" data-err></p>
          <div class="stack">
            <button class="btn" data-act="go" data-click>${t('Get it back')}</button>
            <button class="btn ghost" data-act="close" data-click>${t('Close')}</button>
          </div>
        </div>
      </div>`);
    const err = el.querySelector('[data-err]');
    el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close' || e.target === el) return el.remove();
      if (act !== 'go') return;
      const nm = runnerName(el.querySelector('[data-name]').value);
      const pin = el.querySelector('[data-pin]').value.trim();
      if (!nm) return (err.textContent = t('Type your runner name.'));
      if (!pin) return (err.textContent = t('Type your PIN.'));
      const btn = e.target.closest('button');
      btn.disabled = true;
      err.textContent = '';
      try {
        const res = await recoverRunner(nm, pin);
        el.remove();
        audio.buy();
        this.toast('🎉', t('Karibu tena, <b>{name}</b>! Your runner is back.', { name: esc(res.name) }), 4000);
        onDone?.(res);
        if (res.needsPin) setTimeout(() => this.pinSheet(true), 600);
        else if (this.screen?.classList.contains('title')) this.title();
      } catch (ex) {
        if (ex.code === 'NO_PIN') {
          err.innerHTML = t("This runner never set a recovery PIN, so it can't be checked yet. Ask the game's admin for a <b>recovery code</b> and type it here instead of a PIN.");
        } else if (ex.code === 'WRONG_PIN') {
          err.textContent = ex.triesLeft > 0 ? t('That PIN is not right. {n} tries left.', { n: ex.triesLeft }) : t('That PIN is not right. Try again in 15 minutes.');
        } else if (ex.code === 'NO_RUNNER') err.textContent = t('No runner has that name.');
        else err.textContent = ex.message;
      } finally {
        btn.disabled = false;
      }
    });
    this.overlay(el);
    setTimeout(() => el.querySelector(name ? '[data-pin]' : '[data-name]')?.focus(), 350);
  }

  /* ------------------------------------------------- moving progress */
  /** Opened with ?restore=CODE: take the progress parked under it (once). */
  async restoreFromLink(code) {
    const strip = () => {
      const url = new URL(location.href);
      url.searchParams.delete('restore');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    };
    if (save.restoredCode === code) return strip();
    let data;
    try {
      data = await fetchProgress(code);
    } catch {
      return strip(); // expired or offline: play on with what's here
    }
    if (!hasProgress()) return applyProgress(data, code);
    this.confirmRestore(data, code, strip);
  }

  /** This browser already has progress: ask before swapping it for the incoming one. */
  confirmRestore(data, code, onKeep = () => {}) {
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal restore-card">
          <div style="font-size:52px">🎒</div>
          <h2>${t('Bring your progress over?')}</h2>
          <div class="restore-cmp">
            <div><span>${t('Incoming')}</span><b>${esc(data.name || t('Runner'))}</b><em><span class="seed"></span>${fmt(data.seeds ?? 0)} · ${t('best {n}', { n: fmt(data.best ?? 0) })}</em></div>
            <div><span>${t('On this app now')}</span><b>${esc(save.name || t('Runner'))}</b><em><span class="seed"></span>${fmt(save.seeds ?? 0)} · ${t('best {n}', { n: fmt(save.best ?? 0) })}</em></div>
          </div>
          <div class="stack">
            <button class="btn" data-act="take" data-click>${t('Use the incoming progress')}</button>
            <button class="btn ghost" data-act="keep" data-click>${t('Keep this one')}</button>
          </div>
        </div>
      </div>`);
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'take') applyProgress(data, code);
      else if (act === 'keep') {
        save.restoredCode = code; // don't ask again on the next launch
        persist();
        el.remove();
        onKeep();
      }
    });
    this.overlay(el);
  }

  /**
   * A brand-new home-screen app on iPhone (normally restored from its start link) asks once
   * whether the player has progress elsewhere, in case the link didn't carry it.
   */
  maybeOfferRestore() {
    if (device.platform !== 'ios' || !standalone() || save.restoreAsked || hasProgress() || this.params.get('restore')) return;
    setTimeout(() => {
      if (!this.claimNudge()) return;
      save.restoreAsked = true;
      persist();
      this.progressSheet(true);
    }, 900);
  }

  /** Settings → Move my progress: get a code here, or type one from elsewhere. */
  progressSheet(welcome = false) {
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal progress-card">
          <div style="font-size:48px">${welcome ? '👋' : '📦'}</div>
          <h2>${welcome ? t('Karibu to the app!') : t('Move my progress')}</h2>
          <p class="muted">${welcome
            ? t('Played in Safari before? Type the code from Safari (Settings → Move my progress) to bring your coins, runners and name here.')
            : t('Take your coins, runners, missions and name to another browser or to the home-screen app. Codes last 7 days.')}</p>
          ${welcome ? '' : `<button class="btn teal" data-act="get" data-click>${t('Get my code')}</button><div class="code-out" hidden></div>`}
          <div class="code-in">
            <input class="name-input" data-code maxlength="9" placeholder="ABCD-2345" autocomplete="off" autocapitalize="characters" spellcheck="false" />
            <button class="btn" data-act="use" data-click>${t('Restore')}</button>
          </div>
          <div class="stack"><button class="btn ghost" data-act="close" data-click>${welcome ? t('Start fresh') : t('Done')}</button></div>
        </div>
      </div>`);
    el.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close' || e.target === el) return el.remove();
      if (act === 'get') {
        const out = el.querySelector('.code-out');
        const btn = e.target.closest('button');
        btn.disabled = true;
        try {
          const code = await createProgressCode();
          out.hidden = false;
          out.innerHTML = `<code>${prettyCode(code)}</code><span>${t('Type this code in the other browser, or open this link there:')}</span><button class="link-copy" data-act="copylink">${esc(restoreLink(code).replace(/^https?:\/\//, ''))}</button>`;
          out.dataset.code = code;
        } catch (err) {
          this.toast('⚠️', esc(err.message));
        } finally {
          btn.disabled = false;
        }
      } else if (act === 'copylink') {
        const link = restoreLink(el.querySelector('.code-out').dataset.code);
        navigator.clipboard?.writeText(link).then(() => this.toast('🔗', t('Link copied')), () => {});
      } else if (act === 'use') {
        const code = cleanCode(el.querySelector('[data-code]').value);
        if (!code) return this.toast('✏️', t('Codes look like ABCD-2345.'));
        try {
          const data = await fetchProgress(code);
          el.remove();
          if (hasProgress()) this.confirmRestore(data, code);
          else applyProgress(data, code);
        } catch (err) {
          this.toast('⚠️', esc(err.message));
        }
      }
    });
    this.overlay(el);
    if (welcome) setTimeout(() => el.querySelector('[data-code]')?.focus(), 400);
  }

  settings() {
    const row = (key, en) => { const label = t(en); return `<div class="toggle-row"><span>${label}</span><button class="switch ${save[key] ? 'on' : ''}" data-key="${key}" aria-label="${label}"></button></div>`; };
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal" style="text-align:left">
          <h2 style="text-align:center">${t('Settings')}</h2>
          ${row('music', '🎵 Music')}
          ${row('sound', '🔊 Sound effects')}
          ${row('haptics', '📳 Vibration')}
          <div class="toggle-row"><span>${t('✨ Graphics')}</span><div class="seg" role="group">${['auto', 'high', 'low'].map((q) => `<button class="${(save.quality ?? 'auto') === q ? 'on' : ''}" data-q="${q}">${t(q[0].toUpperCase() + q.slice(1))}</button>`).join('')}</div></div>
          ${this.sizeControl()}
          <div class="toggle-row"><span>${t('🌍 Language')}</span><div class="seg" role="group">${Object.entries(LANGS).map(([k, n]) => `<button class="${lang === k ? 'on' : ''}" data-lang="${k}">${n}</button>`).join('')}</div></div>
          <div data-notify-settings>${this.notifyRow()}</div>
          ${install.offered ? `<div class="toggle-row"><span>${t('📲 Play from your home screen')}</span><button class="btn small" data-act="install" data-click>${t('Install')}</button></div>` : ''}
          ${save.name ? `<div class="toggle-row"><span>${t('🔐 Recovery PIN')}${save.pinSet ? ` <em class="pin-on">${t('on')}</em>` : ''}</span><button class="btn small ${save.pinSet ? 'ghost' : ''}" data-act="pin" data-click>${save.pinSet ? t('Change') : t('Set PIN')}</button></div>` : ''}
          <div class="toggle-row"><span>${t('🛍️ Shop')}<small class="row-note">${t('Allies, shields, hearts and seed packs')}</small></span><button class="btn small" data-act="shop" data-click>${t('Open')}</button></div>
          <div class="toggle-row"><span>${t('❓ How to play')}</span><button class="btn small ghost" data-act="how" data-click>${t('Open')}</button></div>
          <div class="toggle-row"><span>${t('🤝 Invite friends')}<small class="row-note">${t('+{n} seeds for each friend who joins', { n: fmt(REFERRAL.reward) })}</small></span><button class="btn small" data-act="invite" data-click>${t('Invite')}</button></div>
          ${save.tiktok ? `<div class="toggle-row"><span class="tt-label">${TIKTOK_ICON} ${t('Follow us on TikTok')}<small class="row-note">@${esc(save.tiktok)}</small></span><a class="btn small tt-btn" href="${tiktokUrl(save.tiktok)}" target="_blank" rel="noopener" data-click>${t('Follow')}</a></div>` : ''}
          <div class="toggle-row"><span>${t('🔑 Get my runner back')}</span><button class="btn small ghost" data-act="recover" data-click>${t('Open')}</button></div>
          <div class="toggle-row"><span>${t('📦 Move my progress')}</span><button class="btn small ghost" data-act="progress" data-click>${t('Open')}</button></div>
          <div style="margin:18px 0 6px" class="muted">${t('Your runner name (shown on challenges)')}</div>
          <input class="name-input" data-settings-name placeholder="${t('e.g. Zuri')}" value="${esc(save.name)}" ${NAME_ATTRS} />
          <div class="name-status" data-name-status></div>
          <div class="stack"><button class="btn" data-act="close" data-click>${t('Done')}</button></div>
          <p class="muted" style="text-align:center;font-size:12px;margin:16px 0 0">${t('Swipe to move · Arrow keys / WASD on desktop')}</p>
          <p class="muted credits" style="text-align:center;font-size:11px;margin:10px 0 0;line-height:1.5">${t('Runners: Quaternius (CC0). Animals: © Wildfire Games, from')} <a href="https://play0ad.com" target="_blank" rel="noopener">0 A.D.</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>.</p>
        </div>
      </div>`);
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-act=install]')) return this.installApp();
      if (e.target.closest('[data-act=notify]')) return this.toggleNotify(el);
      if (e.target.closest('[data-act=notify-allow]')) return this.toggleNotify(el, true);
      if (e.target.closest('[data-act=progress]')) return this.progressSheet();
      if (e.target.closest('[data-act=pin]')) return this.pinSheet();
      if (e.target.closest('[data-act=recover]')) return this.recoverSheet();
      if (e.target.closest('[data-act=invite]')) return this.inviteSheet();
      if (e.target.closest('[data-act=how]')) return this.howToPlay();
      if (e.target.closest('[data-act=shop]')) return this.shopSheet();
      const lb = e.target.closest('[data-lang]');
      if (lb) return setLang(lb.dataset.lang);
      const qb = e.target.closest('[data-q]');
      if (qb) {
        this.game.setQuality(qb.dataset.q);
        el.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b === qb));
        audio.click();
      }
      const sw = e.target.closest('[data-key]');
      if (sw) {
        const k = sw.dataset.key;
        save[k] = !save[k];
        sw.classList.toggle('on', save[k]);
        if (k === 'music') audio.setMusic(save.music);
        if (k === 'sound') audio.setSound(save.sound);
        persist();
        audio.click();
      }
      if (e.target.closest('[data-act=close]') || e.target === el) closeSettings();
    });
    const nameInput = el.querySelector('[data-settings-name]');
    const nameField = bindNameField(nameInput, el.querySelector('[data-name-status]'), { current: save.name });
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        nameInput.blur();
        closeSettings();
      }
    });
    let closing = false;
    const closeSettings = async () => {
      if (closing) return;
      const name = runnerName(clampName(nameInput.value));
      if (!name || name === save.name) return el.remove();
      closing = true;
      const done = el.querySelector('[data-act=close]');
      done.disabled = true;
      done.textContent = t('Saving…');
      const res = await this.claimName(name, { quiet: true });
      closing = false;
      done.disabled = false;
      done.textContent = t('Done');
      if (res.ok) return el.remove();
      if (res.taken) {
        nameField.taken(name, res.suggestions);
        nameInput.focus();
        return;
      }
      this.toast('📡', t("Couldn't reach the leaderboard. Your name wasn't changed."));
    };
    this.bindSizeControl(el);
    this.overlay(el);
    if (!pushReadyNow()) pushReady().then((ready) => {
      if (ready && el.isConnected) this.paintNotifyRow(el);
    });
  }

  /**
   * Claims (or renames to) a unique runner name without posting a run. Resolves
   * { ok } once it is theirs, { taken, suggestions } if someone else has it, or { error }.
   * With `quiet`, a taken name is left for the caller to show next to its name box.
   */
  async claimName(name, { quiet = false } = {}) {
    try {
      const data = await postScore({ name, score: 0, distance: 0, seeds: 0, allies: 0, chapter: 0, runner: save.runner });
      save.name = data.entry.name;
      save.playerId = data.entry.id;
      persist();
      this.toast('✅', t("You're now <b>{name}</b> on the leaderboard.", { name: esc(save.name) }));
      return { ok: true };
    } catch (err) {
      if (err.code === 'NAME_TAKEN') {
        if (!quiet) {
          this.toast('🙅', t('<b>{name}</b> is already taken. Try another name.', { name: esc(name) }), 3200);
          this.recoverSheet(name);
        }
        return { taken: true, suggestions: err.suggestions ?? [] };
      }
      if (err.status === 503) {
        // no leaderboard configured (e.g. local dev): keep the name locally
        save.name = name;
        persist();
        return { ok: true };
      }
      if (!quiet) this.toast('📡', t("Couldn't reach the leaderboard. Your name wasn't changed."));
      return { error: true };
    }
  }

  daily() {
    if (!this.onTitle()) return; // asked again next time the title screen opens
    const d = claimDaily();
    if (!d) return;
    const el = $(`
      <div class="screen modal-wrap scrim-full">
        <div class="panel modal sunrise">
          <div class="sunrise-art" aria-hidden="true"></div>
          <h2>${t('Jambo! Day {n}', { n: d.streak })}</h2>
          <div class="muted">${t('The savanna rewards those who return.')}</div>
          <div class="daily-days">
            ${Array.from({ length: 7 }, (_, i) => `<div class="${i < d.streak ? 'on' : ''}" ${i + 1 === d.streak ? 'aria-current="step"' : ''}><span>${t('Day {n}', { n: i + 1 })}</span><b>${dailyReward(i + 1)}</b></div>`).join('')}
          </div>
          <div style="display:flex;align-items:center;justify-content:center;gap:10px;font-family:var(--display);font-size:34px;color:var(--sun-2)"><span class="seed lg"></span>+${fmt(d.reward)}</div>
          <div class="stack"><button class="btn big" data-act="ok" data-click>Asante!</button></div>
        </div>
      </div>`);
    el.querySelector('[data-act=ok]').addEventListener('click', () => {
      audio.unlock();
      audio.buy();
      el.remove();
      // repaint the seed count, but never pull a running player back to the menu
      if (this.onTitle()) this.title();
    });
    this.overlay(el);
  }

  /** True while the title screen is what the player sees (no run, no other modal on top). */
  onTitle() {
    return this.game.state === 'menu' && !!this.screen?.classList.contains('title') && !document.querySelector('.modal-wrap, .career, .lb-screen, .community');
  }

  /* ------------------------------------------------------------------ shop */
  heartsChipHtml() {
    // always there, so players find the hearts; the + shows once the shop takes payments
    return `<button class="chip hearts-chip" data-act="shop" data-click aria-label="${t('Hearts')}">❤️ <span>${fmt(heartsTotal())}</span>${shopReadyNow() ? '<b>+</b>' : ''}</button>`;
  }

  /** On the results screen: the hearts you hold, and where more come from. */
  heartsLineHtml() {
    const n = heartsTotal();
    return `
      <button class="hearts-line" type="button" data-act="get-hearts" data-click>
        <span class="e">❤️</span>
        <span><b>${n ? t('{n} hearts ready', { n: fmt(n) }) : t('No hearts yet')}</b><small>${t('A heart revives you after a crash. Win them on the trail, or get more here.')}</small></span>
        <span class="go">${t('Get hearts')} ›</span>
      </button>`;
  }

  /** Hearts (and bought seeds still to bank) from the server, at most once a minute. */
  async collectWallet(el) {
    await shopReady();
    if (save.playerId == null || this.walletBusy || Date.now() - (this.walletAt ?? 0) < 60000) return this.paintHearts(el);
    this.walletBusy = true;
    try {
      const before = save.seeds;
      const { seeds } = await syncWallet();
      this.walletAt = Date.now();
      if (seeds > 0) this.toast('🌰', t('+{n} seeds from the shop', { n: fmt(seeds) }));
      if (save.seeds !== before) {
        const chip = el.querySelector('.title-top .chip span:last-child');
        if (chip) chip.textContent = fmt(save.seeds);
      }
    } catch {
      /* next time */
    } finally {
      this.walletBusy = false;
      this.paintHearts(el);
    }
  }

  paintHearts(el) {
    if (!el?.isConnected) return;
    const row = el.querySelector('.chip-row');
    row?.querySelector('.hearts-chip')?.remove();
    row?.insertAdjacentHTML('beforeend', this.heartsChipHtml());
  }

  /** The Shop's Allies tab: Ngao charms and ally upgrades, paid with seeds won on the trail. */
  alliesHtml() {
    const cards = ALLY_IDS.map((id, i) => {
      const a = ALLIES[id];
      const lvl = save.upgrades[id] ?? 0;
      const cost = UPGRADE_COSTS[lvl];
      const dur = a.base + a.perLevel * lvl;
      return `
        <div class="panel list-card" style="--c:${a.color};animation-delay:${(i + 1) * 0.05}s">
          <div class="art">${a.emoji}</div>
          <div class="info">
            <h3>${a.name} <span class="muted" style="font-family:var(--body);font-size:13px">${lang === 'sw' ? a.species : `the ${a.species}`}</span></h3>
            <div style="font-size:13px;color:${a.color}">${a.power} · ${dur.toFixed(1)}s</div>
            <p>${a.desc}</p>
            <div class="pips">${Array.from({ length: 5 }, (_, k) => `<i class="${k < lvl ? 'on' : ''}"></i>`).join('')}</div>
          </div>
          ${lvl < 5 ? `<button class="btn buy" data-up="${id}" data-click ${save.seeds < cost ? 'disabled' : ''}><span class="seed"></span>${fmt(cost)}</button>` : `<div class="chip">${t('MAX')}</div>`}
        </div>`;
    }).join('');
    return `
      <p class="muted shop-lead">${t('Grab glowing totems on the trail to call an ally. Upgrade them to make their help last longer.')}</p>
      <div class="panel list-card" style="--c:#7fe0ff">
        <div class="art">🛡️</div>
        <div class="info">
          <h3>${t('Ngao Shield')} <span class="muted" style="font-family:var(--body);font-size:13px">${t('× {n} owned', { n: save.charms ?? 0 })}</span></h3>
          <div style="font-size:13px;color:#7fe0ff">${t('Tap 🛡️ while running · 30s')}</div>
          <p>${t('A Maasai-style shield charm that absorbs one crash and keeps your run alive.')}</p>
        </div>
        <button class="btn buy" data-charm data-click ${save.seeds < CHARM_COST ? 'disabled' : ''}><span class="seed"></span>${fmt(CHARM_COST)}</button>
      </div>
      ${cards}`;
  }

  /** The Shop's Hearts tab opens with the free ways to win one. */
  earnHeartsHtml() {
    const won = save.earnedHearts ?? 0;
    const today = save.heartDay === darDay();
    return `
      <div class="earn-hearts">
        <div class="earn-head"><b>❤️ ${t('Win hearts on the trail')}</b><span>${t('{n} of {m} won', { n: won, m: EARNED_HEARTS.cap })}</span></div>
        <div class="earn-row ${today ? 'done' : ''}"><span class="e">🏃🏾</span><span>${t('Your first run past {m} m each day', { m: fmt(EARNED_HEARTS.dailyM) })}</span><i>${today ? `✓ ${t('Won today')}` : t('Today')}</i></div>
        <div class="earn-row"><span class="e">🎁</span><span>${t('Zawadi boxes sometimes hold one')}</span><i>${t('Lucky')}</i></div>
        ${won >= EARNED_HEARTS.cap ? `<p>${t('You hold all the hearts you can win. Use one, and you can win it back!')}</p>` : ''}
      </div>`;
  }

  /**
   * The Shop: animal allies and Ngao charms for seeds, then hearts and seed packs for mobile
   * money. Buying a pack opens Snippe's checkout in a new tab (the home or results screen waits
   * here) and this sheet waits for the payment; `waitFor` reopens it on an order the player came
   * back from. `onClose` runs on the way out (the results screen repaints its hearts).
   */
  shopSheet({ tab = 'allies', waitFor = null, onClose = null } = {}) {
    this.root.querySelector('.shop-screen')?.remove();
    const el = $(`
      <div class="screen scrim-full lb-screen shop-screen">
        <div class="sheet-head">
          <button class="icon-btn" data-act="back" data-click aria-label="${t('Back')}">${ICON.back}</button>
          <h2>${t('Shop')}</h2>
          <div class="shop-wallet">
            <div class="chip"><span class="seed"></span><span data-bank></span></div>
            <div class="chip hearts">❤️ <span data-hearts></span></div>
          </div>
        </div>
        <div class="sheet-body"></div>
      </div>`);
    const body = el.querySelector('.sheet-body');
    const close = () => {
      clearInterval(this.orderPoll);
      el.remove();
      if (onClose) onClose();
      else if (this.screen?.classList.contains('title')) this.title();
    };
    const paintWallet = () => {
      el.querySelector('[data-bank]').textContent = fmt(save.seeds);
      el.querySelector('[data-hearts]').textContent = fmt(heartsTotal());
    };
    const packCard = (p) => `
      <button class="pack ${p.kind}" data-pack="${p.id}" data-click ${onSaleNow(p.id) ? '' : 'disabled'}>
        ${p.tag ? `<span class="tag">${t(p.tag)}</span>` : ''}
        <span class="ico">${p.kind === 'hearts' ? '❤️' : '<span class="seed"></span>'}</span>
        <b>${p.kind === 'hearts' ? t('{n} hearts', { n: fmt(p.hearts) }) : t('{n} seeds', { n: fmt(p.seeds) })}</b>
        <small>${p.kind === 'hearts' ? t('Revive after a crash') : t('For runners and allies')}</small>
        <span class="price">${onSaleNow(p.id) ? tsh(p.price) : `${tsh(p.price)} · ${t('soon')}`}</span>
      </button>`;
    const packsHtml = () => `
      ${tab === 'hearts' ? this.earnHeartsHtml() : ''}
      ${shopReadyNow() ? '' : `<div class="shop-soon">🛠️ ${t('Payments open very soon — have a look at what’s coming!')}</div>`}
      <div class="packs">${SHOP_PACKS.filter((p) => p.kind === tab).map(packCard).join('')}</div>
      <div class="shop-notes">
        <p>📱 ${t('Pay with M-Pesa, Mixx by Yas, Airtel Money or Halotel on Snippe’s secure page.')}</p>
        ${tab === 'seeds' ? `<p>🤝 ${t('Bought seeds are for runners, allies and revives — they can’t be bet in friend challenges.')}</p>` : ''}
        <p>👪 ${t('Under 18? Ask a parent or guardian before you buy.')}</p>
      </div>`;
    const paint = () => {
      paintWallet();
      const tabs = [
        ['allies', `🐘 ${t('Allies')}`],
        ['hearts', `❤️ ${t('Hearts')}`],
        ['seeds', `<span class="seed"></span> ${t('Seeds')}`],
      ];
      body.innerHTML = `
        <div class="lb-tabs shop-tabs" role="tablist">${tabs.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}" class="${tab === id ? 'on' : ''}" aria-selected="${tab === id}">${label}</button>`).join('')}</div>
        ${tab === 'allies' ? this.alliesHtml() : packsHtml()}`;
    };
    const success = (data) => {
      clearInterval(this.orderPoll);
      paintWallet();
      const pack = SHOP_PACKS.find((p) => p.id === data.pack);
      audio.buy();
      body.innerHTML = `
        <div class="shop-done">
          <div class="burst">${pack?.kind === 'seeds' ? '<span class="seed"></span>' : '❤️'}</div>
          <h3>${t('Asante! Payment received')}</h3>
          <p>${pack?.kind === 'seeds' ? t('+{n} seeds are in your bank.', { n: fmt(pack.seeds) }) : t('+{n} hearts — you have {m} now.', { n: fmt(pack?.hearts ?? 0), m: fmt(heartsTotal()) })}</p>
          <button class="btn big" data-act="back" data-click>${t('Great!')}</button>
        </div>`;
    };
    const wait = (order, url) => {
      body.innerHTML = `
        <div class="shop-wait">
          <div class="spin big"></div>
          <h3>${t('Finish paying on the Snippe page')}</h3>
          <p class="muted">${t('Approve the payment on your phone. This page updates by itself when it’s done.')}</p>
          ${url ? `<a class="btn ghost" href="${esc(url)}" target="_blank" rel="noopener" data-click>${t('Open the checkout again')}</a>` : ''}
          <button class="btn ghost" data-act="cancel-wait" data-click>${t('Choose another pack')}</button>
        </div>`;
      clearInterval(this.orderPoll);
      const until = Date.now() + 15 * 60 * 1000;
      const tick = async () => {
        if (!el.isConnected || Date.now() > until) return clearInterval(this.orderPoll);
        try {
          const data = await checkOrder(order);
          if (!el.isConnected) return;
          if (data.status === 'paid') return success(data);
          if (data.status !== 'pending') {
            clearInterval(this.orderPoll);
            this.toast('⌛', t('That checkout closed without a payment.'));
            paint();
          }
        } catch {
          /* keep waiting */
        }
      };
      this.orderPoll = setInterval(tick, 3000);
      tick();
    };
    const buyCharm = () => {
      if (save.seeds < CHARM_COST) return;
      save.seeds -= CHARM_COST;
      save.charms = (save.charms ?? 0) + 1;
      persist();
      audio.buy();
      this.toast('🛡️', t('Ngao shield ready! You have <b>{n}</b>.', { n: save.charms }));
      paint();
    };
    const upgrade = (id) => {
      const lvl = save.upgrades[id] ?? 0;
      const cost = UPGRADE_COSTS[lvl];
      if (lvl >= 5 || save.seeds < cost) return;
      save.seeds -= cost;
      save.upgrades[id] = lvl + 1;
      persist();
      audio.buy();
      this.toast(ALLIES[id].emoji, t('<b>{name}</b> upgraded to level {n}!', { name: ALLIES[id].name, n: lvl + 1 }));
      paint();
    };
    el.addEventListener('click', async (e) => {
      const target = e.target.closest('[data-act], [data-tab], [data-pack], [data-charm], [data-up]');
      if (!target) return;
      if (target.dataset.act === 'back') return close();
      if (target.dataset.act === 'cancel-wait') {
        clearInterval(this.orderPoll);
        return paint();
      }
      if (target.dataset.tab) {
        tab = target.dataset.tab;
        return paint();
      }
      if (target.hasAttribute('data-charm')) return buyCharm();
      if (target.dataset.up) return upgrade(target.dataset.up);
      if (target.dataset.pack) {
        if (save.playerId == null) return this.toast('🏷️', t('Pick your runner name first (Settings), then come back.'), 3200);
        // a tab opened inside the tap, so phones don't block it; Snippe's page loads into it
        const tabWin = window.open('', '_blank');
        target.disabled = true;
        try {
          const url = await startCheckout(target.dataset.pack);
          if (tabWin) tabWin.location.href = url;
          else location.assign(url); // pop-ups blocked: go there, Snippe brings them back
          wait(save.lastOrder, url);
        } catch (err) {
          tabWin?.close();
          target.disabled = false;
          this.toast('⚠️', esc(err.message), 3200);
        }
      }
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-click]')) audio.click();
    });
    this.overlay(el);
    if (waitFor) wait(waitFor, null);
    else paint();
  }

  /* ------------------------------------------------------- invites & TikTok */
  /** A friend's invite opened this brand-new game: find out who, for the welcome card. */
  async greetInvite(code) {
    const who = await fetchInviter(code);
    if (!who) {
      // not a real invite: forget it
      delete save.ref;
      delete save.invitedBy;
      persist();
      return;
    }
    save.invitedBy = { code, name: who.name };
    persist();
    const card = this.screen?.querySelector('.invite-card');
    if (card) card.outerHTML = this.inviteCardHtml();
  }

  /** "Juma invited you": shown until their first qualifying run. */
  inviteCardHtml() {
    const by = save.invitedBy;
    if (!by || (save.bestDistance ?? 0) >= REFERRAL.qualifyM) return '';
    const who = by.name ? `<b>${esc(by.name)}</b>` : t('A friend');
    return `
      <div class="challenge challenge-card invite-card">
        <span class="ch-ico">🤝</span>
        <div class="ch-body">
          <div>${t('{name} invited you to Kimbia!', { name: who })}</div>
          <div class="ch-sub">${t('Run {m} m and you both get seeds: {n} for you.', { m: fmt(REFERRAL.qualifyM), n: `<b>${fmt(REFERRAL.welcome)}</b>&nbsp;<span class="seed"></span>` })}</div>
        </div>
      </div>`;
  }

  tiktokButtonHtml() {
    return `<a class="tt-icon" href="${tiktokUrl(save.tiktok)}" target="_blank" rel="noopener" data-click aria-label="${t('Follow us on TikTok')}" title="${t('Follow us on TikTok')}">${TIKTOK_ICON}</a>`;
  }

  /** Learns (or forgets) the game's TikTok, then shows or hides its button on the home screen. */
  async paintTiktok(el) {
    if (this.socialAt && Date.now() - this.socialAt < 10 * 60 * 1000) return;
    this.socialAt = Date.now();
    const handle = await fetchSocial();
    if (!el.isConnected) return;
    const btn = el.querySelector('.tt-icon');
    if (!handle) return btn?.remove();
    const html = this.tiktokButtonHtml();
    if (btn) btn.outerHTML = html;
    else el.querySelector('.invite-chip')?.insertAdjacentHTML('afterend', html);
  }

  /** Seeds for friends who joined (and a newcomer's welcome gift), collected on the home screen. */
  async collectInvites() {
    if (save.playerId == null || this.collectingInvites || Date.now() - (this.invitesAt ?? 0) < 60000) return;
    this.collectingInvites = true;
    try {
      const data = await fetchInvites();
      this.invitesAt = Date.now();
      if (data.welcome > 0) {
        const by = save.invitedBy?.name;
        delete save.invitedBy;
        persist();
        this.screen?.querySelector('.invite-card')?.remove();
        this.toast('🎁', by ? t('Welcome gift from {name}: +{n} seeds', { name: `<b>${esc(by)}</b>`, n: fmt(data.welcome) }) : t('Welcome gift: +{n} seeds', { n: fmt(data.welcome) }), 3600);
      }
      if (data.collected > 0) {
        this.later(() => this.toast('🤝', t('Your friends joined! +{n} seeds', { n: fmt(data.collected) }), 3600), data.welcome > 0 ? 3800 : 0);
      }
      if (data.welcome > 0 || data.collected > 0) {
        audio.buy();
        const chip = this.screen?.querySelector('.title-top .chip span:last-child');
        if (chip) chip.textContent = fmt(save.seeds);
      }
    } catch {
      /* try again next time */
    } finally {
      this.collectingInvites = false;
    }
  }

  /** Your invite link, how to send it, and the friends who came with it. */
  inviteSheet() {
    this.root.querySelector('.invite-screen')?.remove();
    const el = $(`
      <div class="screen scrim-full lb-screen invite-screen">
        <div class="sheet-head">
          <button class="icon-btn" data-act="back" data-click aria-label="${t('Back')}">${ICON.back}</button>
          <h2>${t('Invite friends')}</h2>
          <div class="chip">🤝</div>
        </div>
        <div class="sheet-body">
          <div class="invite-hero">
            <div class="gifts"><span>🤝</span></div>
            <h3>${t('Bring your friends, earn seeds')}</h3>
            <div class="deal">
              <div><b>+${fmt(REFERRAL.reward)}</b><i class="seed"></i><small>${t('for you')}</small></div>
              <div><b>+${fmt(REFERRAL.welcome)}</b><i class="seed"></i><small>${t('for your friend')}</small></div>
            </div>
            <p>${t('When a friend opens your link, picks a name and runs {m} m, you both get seeds.', { m: fmt(REFERRAL.qualifyM) })}</p>
          </div>
          <div class="invite-body"><p class="muted">${t('Loading…')}</p></div>
          ${save.tiktok ? `<a class="tt-card" href="${tiktokUrl(save.tiktok)}" target="_blank" rel="noopener" data-click>${TIKTOK_ICON}<span><b>${t('Follow us on TikTok')}</b><small>@${esc(save.tiktok)} · ${t('clips, events and prize news')}</small></span><span class="go">${t('Follow')}</span></a>` : ''}
        </div>
      </div>`);
    const body = el.querySelector('.invite-body');
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-click]')) audio.click();
    });
    el.querySelector('[data-act=back]').addEventListener('click', () => el.remove());
    this.overlay(el);
    this.fillInvites(body);
  }

  async fillInvites(body) {
    if (save.playerId == null) {
      // the link is made from their runner, so they pick a name first
      body.innerHTML = `
        <div class="invite-name">
          <b>${t('First, pick your runner name')}</b>
          <p class="muted">${t('Your friends will see it when they open your link.')}</p>
          <input class="name-input" data-invite-name placeholder="${t('e.g. Zuri')}" value="${esc(save.name)}" ${NAME_ATTRS} />
          <div class="name-status" data-name-status></div>
          <button class="btn" data-act="claim" data-click>${t('Get my invite link')}</button>
        </div>`;
      const input = body.querySelector('[data-invite-name]');
      const field = bindNameField(input, body.querySelector('[data-name-status]'), { current: save.name });
      const go = async () => {
        const name = runnerName(clampName(input.value));
        if (!name) return input.focus();
        const btn = body.querySelector('[data-act=claim]');
        btn.disabled = true;
        btn.textContent = t('Saving…');
        const res = await this.claimName(name, { quiet: true });
        if (!body.isConnected) return;
        btn.disabled = false;
        btn.textContent = t('Get my invite link');
        if (res.taken) return field.taken(name, res.suggestions);
        if (res.error || save.playerId == null) return this.toast('📡', t("Couldn't reach the leaderboard. Your name wasn't changed."));
        this.fillInvites(body);
      };
      body.querySelector('[data-act=claim]').addEventListener('click', go);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          go();
        }
      });
      return;
    }
    const link = inviteLink();
    const message = t('Run with me in KIMBIA! 🦁 Use my link and we both get free seeds:');
    body.innerHTML = `
      <div class="invite-link">
        <input readonly value="${esc(link)}" aria-label="${t('Your invite link')}" />
        <button class="btn small" data-act="copy" data-click>${t('Copy')}</button>
      </div>
      <div class="invite-share">
        <a class="btn teal" href="https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}" target="_blank" rel="noopener" data-click>${ICON.share.replace('<svg', '<svg width="20" height="20"')} WhatsApp</a>
        ${navigator.share ? `<button class="btn ghost" data-act="share" data-click>📤 ${t('More')}</button>` : ''}
      </div>
      <div class="invite-stats" data-stats><p class="muted">${t('Loading…')}</p></div>`;
    body.querySelector('[data-act=copy]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        const input = body.querySelector('.invite-link input');
        input.select();
        document.execCommand?.('copy');
      }
      btn.textContent = t('Copied ✓');
      setTimeout(() => btn.isConnected && (btn.textContent = t('Copy')), 1800);
    });
    body.querySelector('[data-act=share]')?.addEventListener('click', () => {
      navigator.share({ title: 'KIMBIA!', text: message, url: link }).catch(() => {});
    });
    const stats = body.querySelector('[data-stats]');
    try {
      const data = await fetchInvites();
      if (!stats.isConnected) return;
      if (data.collected > 0) this.toast('🤝', t('Your friends joined! +{n} seeds', { n: fmt(data.collected) }), 3200);
      const full = data.joined >= data.cap;
      stats.innerHTML = `
        <div class="invite-tiles">
          <div><b>${fmt(data.joined)}</b><small>${t('friends joined')}</small></div>
          <div><b>${fmt(data.pending)}</b><small>${t('on their way')}</small></div>
          <div><b>${fmt(data.earned)}</b><small>${t('seeds earned')}</small></div>
        </div>
        ${data.friends.length ? `<div class="invite-friends">${data.friends.map((f) => `<span class="${f.done ? 'done' : ''}">${f.done ? '✓' : '⏳'} ${esc(f.name)}</span>`).join('')}</div>` : `<p class="muted invite-empty">${t('No friends yet. Send your link on WhatsApp — every friend who runs {m} m earns you {n} seeds.', { m: fmt(REFERRAL.qualifyM), n: fmt(REFERRAL.reward) })}</p>`}
        <p class="muted lb-foot">${full ? t('You have earned the most seeds invites can give — thank you for spreading the word!') : t('Seeds for up to {n} friends. ⏳ means they still need to run {m} m.', { n: fmt(data.cap), m: fmt(REFERRAL.qualifyM) })}</p>`;
    } catch {
      if (!stats.isConnected) return;
      stats.innerHTML = `<p class="muted">${t("Couldn't load your friends right now. Your link still works.")}</p>`;
    }
  }

  /** One pop-up per visit: a nudge only shows if nothing else has asked this visit. */
  claimNudge() {
    if (this.nudgedThisVisit || !this.onTitle()) return false;
    this.nudgedThisVisit = true;
    return true;
  }
}
