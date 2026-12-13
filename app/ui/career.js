import { LEGENDS, RUNNERS } from '../data/content.js';
import { shareBadge } from './share.js';
import { LEVELS, badges, choosePath, goalsFor, levelOf, mastery, trainingRank, totals } from '../data/career.js';
import { save, persist } from '../data/save.js';
import { syncSave } from './account.js';
import { t } from '../i18n.js';
import { closesAt, timeLeft } from './prizes.js';

const fmt = n => Math.floor(n ?? 0).toLocaleString();
const meter = (value, max) => `<progress value="${Math.min(value, max)}" max="${max}"></progress>`;
const stat = (label, value) => `<div><b>${value}</b><span>${t(label)}</span></div>`;

export function careerSummary(result) {
  const { xp, before, level, earned, won, previous, highest } = result;
  const unlocked = LEGENDS.filter(o => o.level > previous && o.level <= highest);
  const notes = [
    ...earned.map(g => '✓ ' + t(g.label, { n: fmt(g.target) })),
    ...won.map(([icon, name]) => icon + ' ' + t(name)),
    ...unlocked.map(o => '✨ ' + o.name),
  ];
  return `<button class="career-link" data-act="career" type="button">
    <span>${level > before ? '⬆ ' : ''}${t('Level {n}', { n: level })} · +${fmt(xp)} XP
      ${notes.length ? `<small>${notes.join(' · ')}</small>` : ''}</span>
    <strong>${t('Profile')} ›</strong></button>`;
}

function runnerPane(r, level) {
  const tier = Math.max(1, trainingRank(level));
  const paths = [['swift', 'Quick charge', '{n} fewer seeds', tier], ['lasting', 'Endurance', '+{n}s per timed effect', tier * 0.5]];
  return `<div class="career-stats">${stat('Runs', fmt(r.runs))}${stat('Distance', fmt(r.distance) + 'm')}${stat('Best score', fmt(r.best))}</div>
    <p>${t('Earn 1 XP per 10 m, 1 per 3 seeds and 50 for a daily finish.')}</p>
    <section><h3>${t('Training')}</h3>
      <p>${t('Choose a path at level 2. It improves at levels 4 and 6. Switch freely between runs.')}</p>
      <div class="career-paths">${paths.map(([id, name, effect, n]) => `
        <button type="button" data-path="${id}" aria-pressed="${r.path === id}" ${level < 2 ? 'disabled' : ''}>
          <b>${r.path === id ? '✓ ' : ''}${t(name)}</b>
          <span>${t(effect, { n })}</span>
          <div class="career-nodes">${[2, 4, 6].map(l => `<i class="${level >= l ? 'open' : ''}">${l}</i>`).join('')}</div>
        </button>`).join('')}</div>
      <p>${t('Daily runs and friend challenges use base skills.')}</p></section>
    <section><h3>${t('Legendary outfits')}</h3>
      <p>${t('Reach the level with any runner, then equip the outfit in Runners.')}</p>
      ${LEGENDS.map(o => `<div class="career-row"><i class="fabric ${o.id}"></i><div><b>${o.name}</b><small>${o.line}</small></div>
        <strong>${mastery(save.career) >= o.level ? '✓' : '🔒 ' + t('Level {n}', { n: o.level })}</strong></div>`).join('')}</section>`;
}

function goalsPane() {
  const goals = goalsFor(save.career);
  return `<p>${t('Bonus XP goes to the runner who completes each goal. Resets follow Dar es Salaam time.')}</p>
    ${['day', 'week'].map(kind => `<section>
      <h3>${t(kind === 'day' ? 'Daily missions' : 'Weekly missions')} <small>⏳ ${timeLeft(closesAt(kind))}</small></h3>
      ${goals.filter(g => g.kind === kind).map(g => `<div class="career-row">
        <div><b>${t(g.label, { n: fmt(g.target) })}</b>${meter(g.value, g.target)}
        <small>${fmt(g.value)} / ${fmt(g.target)}</small></div>
        <strong>${g.value >= g.target ? '✓ ' : '+'}${g.xp} XP</strong></div>`).join('')}</section>`).join('')}`;
}

function badgesPane() {
  const s = totals(save.career);
  return `<section><h3>${t('All-time records')}</h3>
    <div class="career-stats">${stat('Runs', fmt(save.runs))}${stat('Best score', fmt(save.best))}${stat('Longest run', fmt(save.bestDistance) + 'm')}</div>
    <p>${t('Tracking since the career update')}</p>
    <div class="career-stats">${stat('Distance', fmt(s.distance) + 'm')}${stat('Seeds', fmt(s.seeds))}${stat('Best combo', '×' + fmt(s.combo))}</div></section>
    <section><h3>${t('Trophies')}</h3>
      ${badges(save.career).map(([icon, label, n, goal], i) => `<div class="career-row">
        <span class="badge-icon">${icon}</span><div><b>${t(label)}</b>${meter(n, goal)}</div>
        <strong>${n >= goal ? `<button class="cup-link" data-badge="${i}">✓ ${t('Share')}</button>` : fmt(n) + ' / ' + fmt(goal)}</strong></div>`).join('')}</section>`;
}

// An overlay keeps a pending result and its leaderboard form intact.
export function openCareer(ui, initial, runnerId, backIcon) {
  const runner = RUNNERS.find(o => o.id === runnerId) ?? RUNNERS[0];
  const r = save.career.runners[runner.id] ?? {};
  const xp = r.xp ?? 0;
  const level = levelOf(xp);
  const max = LEVELS[level];
  const el = document.createElement('div');
  el.className = 'screen scrim-full career';
  el.innerHTML = `<div class="sheet-head"><button class="icon-btn" data-close aria-label="${t('Back')}">${backIcon}</button>
    <h2>${t('Profile')}</h2><button class="cup-link" data-cup>🏆 ${t('Cup')} ›</button></div>
    <div class="sheet-body">
      <header><small data-player></small>
        <h2>${runner.name}<b>${t('Level {n}', { n: level })}</b></h2>
        ${max ? meter(xp - LEVELS[level - 1], max - LEVELS[level - 1]) : meter(1, 1)}
        <small>${fmt(xp)}${max ? ' / ' + fmt(max) : ' ★'} XP</small>
      </header>
      <div class="career-tabs">${['Runner', 'Goals', 'Badges'].map(tab => `<button data-tab="${tab}">${t(tab)}</button>`).join('')}</div>
      <div class="career-pane"></div>
    </div>`;
  el.querySelector('[data-player]').textContent = (save.emblem || '🐾') + ' ' + (save.name || t('Kimbia runner'));
  const pane = el.querySelector('.career-pane');
  const render = tab => {
    for (const b of el.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    pane.innerHTML = tab === 'Runner' ? runnerPane(r, level) : tab === 'Goals' ? goalsPane() : badgesPane();
  };
  el.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if ('close' in d) el.remove();
    else if ('cup' in d) ui.showBoard('season');
    else if (d.badge != null) {
      const [icon, label, n, goal] = badges(save.career)[Number(d.badge)];
      if (n >= goal) shareBadge(icon, t(label)).catch(() => ui.toast('📡', t('Try again')));
    }
    else if (d.tab) render(d.tab);
    else if (d.path && choosePath(save.career, runner.id, d.path)) {
      persist();
      syncSave();
      render('Runner');
      pane.querySelector('[data-path="' + d.path + '"]').focus({ preventScroll: true });
    }
  });
  render(initial);
  ui.overlay(el);
}
