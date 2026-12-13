import { expect, it, vi } from 'vitest';
import { choosePath, goalsFor, levelOf, mastery, mergeCareer, recordRun, totals, training } from '../app/data/career.js';
import { wearable, dressFor } from '../app/data/content.js';
import { darDay } from '../app/data/daily.js';
import { useSkill } from '../app/game/trail.js';
import { mergeSaves } from '../app/data/save.js';

const day = '2026-12-13';
const run = { runner: 'zuri', distance: 1000, seeds: 100, score: 5200, daily: true, finished: true,
  stats: { jumps: 12, slides: 8, allies: 3, nearMiss: 2, bestCombo: 30 } };

it('banks a runner’s XP, trophies, and goals without changing the wallet', () => {
  const s = { seeds: 26 };
  const first = recordRun(s, run, day);
  expect(first.xp).toBe(100 + 33 + 50 + 80);
  expect(first.earned).toHaveLength(2);
  expect(first.won.map(b => b[1])).toEqual(['First finish', 'Best combo']);
  const second = recordRun(s, { ...run, runner: 'juma' }, day);
  expect(second.xp).toBe(183);
  expect(second.won).toEqual([]);
  expect(s.seeds).toBe(26);
  expect(s.career.runners.zuri.xp).toBe(first.xp);
  expect(totals(s.career)).toMatchObject({ runs: 2, distance: 2000, best: 5200, daily: 2, combo: 30 });
});

it('resets at Dar midnight and Monday and pays each weekly goal once', () => {
  const s = {};
  const earned = Array.from({ length: 5 }, () => recordRun(s, run, day)).flatMap(r => r.earned);
  expect(earned.filter(g => g.kind === 'week')).toHaveLength(2);
  expect(recordRun(s, run, day).earned).toHaveLength(0);
  const before = darDay(new Date('2026-12-13T20:59:59Z'));
  const after = darDay(new Date('2026-12-13T21:00:00Z'));
  expect(goalsFor(s.career, before).every(g => g.value === g.target)).toBe(true);
  expect(goalsFor(s.career, after).every(g => g.value === 0)).toBe(true);
  recordRun(s, run, after);
  expect(goalsFor(s.career, '2026-12-15').map(g => g.value > 0)).toEqual([false, false, true, true]);
});

it('upgrades one branch at a time and leaves competitive skills unchanged', () => {
  const c = { runners: { zuri: { xp: 99 } } };
  expect(choosePath(c, 'zuri', 'swift')).toBe(false);
  for (const [xp, tier] of [[100, 1], [650, 2], [1800, 3]]) {
    c.runners.zuri.xp = xp;
    expect(choosePath(c, 'zuri', 'swift')).toBe(true);
    expect(training(c, 'zuri')).toEqual({ discount: tier, extra: 0 });
    expect(training(c, 'zuri', true)).toEqual({ discount: 0, extra: 0 });
    expect(choosePath(c, 'zuri', 'lasting')).toBe(true);
    expect(training(c, 'zuri')).toEqual({ discount: 0, extra: tier / 2 });
  }
  const g = { runnerId: 'zuri', state: 'running', charge: 22, chargeLimit: 22, boosts: {}, boostLengths: {}, emit: vi.fn() };
  expect(useSkill(g)).toBe(true);
  expect(g.boosts.score).toBe(4);
  g.skillExtra = 1.5;
  g.charge = g.chargeLimit = 25;
  expect(useSkill(g)).toBe(true);
  expect(g.boosts.score).toBe(5.5);
});

it('unlocks both outfits and preserves per-runner records through repeated recovery', () => {
  const a = {}, b = {};
  recordRun(a, run, day);
  recordRun(b, { ...run, runner: 'juma' }, '2026-12-14');
  a.career.runners.zuri.xp = 300;
  expect(wearable(null, mastery(a.career)).map(o => o.id)).toContain('dawn');
  expect(wearable(null, mastery(a.career)).map(o => o.id)).not.toContain('summit');
  a.career.runners.zuri.xp = 1800;
  choosePath(a.career, 'zuri', 'swift');
  const merged = mergeSaves(a, b).career;
  expect(levelOf(merged.runners.zuri.xp)).toBe(6);
  expect(merged.runners.zuri.path).toBe('swift');
  expect(merged.day.key).toBe('2026-12-14');
  expect(mergeCareer(merged, a.career)).toEqual(merged);
  expect(totals(merged).runs).toBe(2);
  expect(wearable(null, mastery(merged)).at(-1).id).toBe('summit');
  expect(dressFor({}, 'summit')[1]).toBe('journey');
  expect(dressFor({}, 'dawn')[1]).toBe('jersey');
});

it('imports old progress and carries training through export and restore', async () => {
  const { save, importSave, exportSave } = await import('../app/data/save.js');
  const previous = exportSave();
  try {
    importSave({ runs: 17, seeds: 420, best: 8900, outfit: 'summit' });
    expect(save).toMatchObject({ runs: 17, seeds: 420, best: 8900, outfit: 'kit', career: { runners: {} } });
    recordRun(save, run, day);
    choosePath(save.career, 'zuri', 'lasting');
    const copy = exportSave();
    importSave({});
    importSave(copy);
    expect(save.career.runners.zuri.path).toBe('lasting');
    expect(goalsFor(save.career, day).filter(g => g.value >= g.target)).toHaveLength(2);
    expect(JSON.stringify(copy).length).toBeLessThan(32768);
  } finally {
    importSave(previous);
  }
});

it('sends the last training choice after rapid PIN-backed saves', async () => {
  const { save } = await import('../app/data/save.js');
  const { syncSave } = await import('../app/ui/account.js');
  const start = { pinSet: save.pinSet, playerToken: save.playerToken, career: save.career };
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetch);
  try {
    Object.assign(save, { pinSet: true, playerToken: 'test', career: { runners: { zuri: { xp: 300 } } } });
    syncSave();
    choosePath(save.career, 'zuri', 'swift');
    syncSave();
    choosePath(save.career, 'zuri', 'lasting');
    syncSave();
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body).save.career.runners.zuri.path).toBe('lasting');
  } finally {
    Object.assign(save, start);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('unlocks new outfits at the exact mastery thresholds and restores them', () => {
  for (const [id, threshold, cut] of [['reef', 650, 'kanga'], ['eclipse', 4000, 'jersey']]) {
    const career = { runners: { juma: { xp: threshold - 1 } } };
    expect(wearable(null, mastery(career)).some(o => o.id === id)).toBe(false);
    const result = recordRun({ career }, { runner: 'juma', distance: 10 }, day);
    expect(result.highest).toBe(result.previous + 1);
    const restored = mergeCareer({}, career);
    expect(wearable(null, mastery(restored)).some(o => o.id === id)).toBe(true);
    const [def, shape] = dressFor({ dress: 0xffffff }, id);
    expect(shape).toBe(cut);
    expect(def.legendary).toBe(id);
    expect(def.dress).toBeUndefined();
  }
});

it('keeps advanced mastery cosmetic for both training paths', () => {
  for (const [xp, level] of [[2699, 6], [2700, 7], [3999, 7], [4000, 8], [99000, 8]]) {
    expect(levelOf(xp)).toBe(level);
    const career = { runners: { zuri: { xp, path: 'swift' } } };
    expect(training(career, 'zuri')).toEqual({ discount: 3, extra: 0 });
    choosePath(career, 'zuri', 'lasting');
    expect(training(career, 'zuri')).toEqual({ discount: 0, extra: 1.5 });
    expect(training(career, 'zuri', true)).toEqual({ discount: 0, extra: 0 });
  }
});
