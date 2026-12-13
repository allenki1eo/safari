import { RUNNERS } from './content.js';
import { darDay, darWeekStart, seedFromDay } from './daily.js';

export const LEVELS = [0, 100, 300, 650, 1100, 1800, 2700, 4000];
export const levelOf = xp => LEVELS.filter(n => (xp ?? 0) >= n).length;
const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const fields = ['xp', 'runs', 'distance', 'seeds', 'combo', 'daily', 'calls', 'allies', 'best'];
const goals = [
  ['distance', 750, 'Run {n} m'],
  ['seeds', 80, 'Collect {n} seeds'],
  ['jumps', 12, 'Jump {n} times'],
  ['slides', 8, 'Slide {n} times'],
  ['allies', 3, 'Meet {n} allies'],
];

// Levels beyond six are cosmetic. They never speed up skill recharges.
export const trainingRank = level => Math.min(3, Math.floor(level / 2));

export function training(career, id, competitive = false) {
  const record = career?.runners?.[id];
  const rank = competitive ? 0 : trainingRank(levelOf(record?.xp));
  return {
    discount: record?.path === 'swift' ? rank : 0,
    extra: record?.path === 'lasting' ? rank * 0.5 : 0,
  };
}

export function choosePath(career, id, path) {
  const record = career?.runners?.[id];
  if (!record || levelOf(record.xp) < 2 || !['swift', 'lasting'].includes(path)) return false;
  record.path = path;
  return true;
}

export function mastery(career) {
  return Math.max(1, ...RUNNERS.map(r => levelOf(career?.runners?.[r.id]?.xp)));
}

export function totals(career) {
  const result = {};
  for (const k of fields) {
    const values = RUNNERS.map(r => count(career?.runners?.[r.id]?.[k]));
    result[k] = k === 'best' || k === 'combo' ? Math.max(...values) : values.reduce((a, b) => a + b, 0);
  }
  return result;
}

export function badges(career) {
  const s = totals(career);
  return [
    ['👟', 'First finish', s.runs, 1],
    ['🔥', 'Best combo', s.combo, 25],
    ['🐾', 'Allies', s.allies, 15],
    ['🌀', 'Close calls', s.calls, 20],
    ['🏁', 'Daily finishes', s.daily, 5],
    ['🏆', 'Distance (m)', s.distance, 10000],
  ];
}

// Only the current two goal periods are kept. A crossed threshold pays
// immediately to the runner who finishes it, with no separate claim request.
export function goalsFor(career, day = darDay()) {
  return ['day', 'week'].flatMap(kind => {
    const key = kind === 'day' ? day : darWeekStart(day);
    const start = seedFromDay(kind + key) % goals.length;
    return [0, 2].map(offset => {
      const [stat, n, label] = goals[(start + offset) % goals.length];
      const target = n * (kind === 'day' ? 1 : 5);
      const value = career?.[kind]?.key === key ? count(career[kind][stat]) : 0;
      return { kind, key, stat, label, target, value, xp: kind === 'day' ? 40 : 150 };
    });
  });
}

export function recordRun(save, run, day = darDay()) {
  const career = save.career ??= { runners: {} };
  const id = RUNNERS.find(r => r.id === run.runner)?.id ?? 'zuri';
  const r = career.runners[id] ??= {};
  const before = levelOf(r.xp);
  const previous = mastery(career);
  const stats = run.stats ?? {};
  const distance = count(run.distance);
  const seeds = count(run.seeds);
  const earned = [];
  const oldBadges = badges(career);
  for (const goal of goalsFor(career, day)) {
    const { kind, key, stat, target, value } = goal;
    if (career[kind]?.key !== key) career[kind] = { key };
    const gain = stat === 'distance' ? distance : stat === 'seeds' ? seeds : count(stats[stat]);
    const next = Math.min(target, value + gain);
    career[kind][stat] = next;
    if (value < target && next === target) earned.push(goal);
  }
  const xp = Math.floor(distance / 10) + Math.floor(seeds / 3) + (run.daily && run.finished ? 50 : 0)
    + earned.reduce((n, goal) => n + goal.xp, 0);
  const gains = { xp, runs: 1, distance, seeds, daily: Number(!!(run.daily && run.finished)), calls: count(stats.nearMiss), allies: count(stats.allies) };
  for (const [k, n] of Object.entries(gains)) r[k] = count(r[k]) + n;
  r.combo = Math.max(count(r.combo), count(stats.bestCombo));
  r.best = Math.max(count(r.best), count(run.score));
  const won = badges(career).filter(([, , n, target], i) => oldBadges[i][2] < target && n >= target);
  return { xp, before, level: levelOf(r.xp), earned, won, previous, highest: mastery(career) };
}

// Recovery uses high-water marks, like the existing wallet merge. Repeated
// restores must never double the XP, or re-open a completed goal.
export function mergeCareer(a, b) {
  const out = { runners: {} };
  for (const { id } of RUNNERS) {
    const x = a?.runners?.[id], y = b?.runners?.[id];
    if (!x && !y) continue;
    const r = out.runners[id] = {};
    for (const k of fields) r[k] = Math.max(count(x?.[k]), count(y?.[k]));
    const path = count(y?.xp) > count(x?.xp) ? y?.path ?? x?.path : x?.path ?? y?.path;
    if (path) choosePath(out, id, path);
  }
  for (const kind of ['day', 'week']) {
    const periods = [a?.[kind], b?.[kind]].filter(p => /^\d{4}-\d\d-\d\d$/.test(p?.key));
    if (!periods.length) continue;
    const key = periods.map(p => p.key).sort().at(-1);
    const latest = periods.filter(p => p.key === key);
    out[kind] = { key };
    for (const [stat] of goals) out[kind][stat] = Math.max(...latest.map(p => count(p[stat])));
  }
  return out;
}
