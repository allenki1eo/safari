import { expect, it, vi } from 'vitest';
import { BOOSTS, RUNNERS } from '../app/data/content.js';
import { chunkPlan, newRoute, ROUTE_RE } from '../app/data/daily.js';
import { REGIONS } from '../app/data/regions.js';
import { CHARGE, SKILLS, SECOND_SKILL_M, REFILL_PRICE, advanceSkill, refillSkill, checkShortcut, dailyTrailKey, eventAt, hasTrailEvents, rainAt, trailEvent, useSkill } from '../app/game/trail.js';

const key = dailyTrailKey('2026-12-12');
const course = (i, region = REGIONS[0]) => trailEvent(key, i, chunkPlan(key, eventAt(i)), region);

it('keeps new route keys shareable and legacy courses intact', () => {
  for (const route of [newRoute(), key]) {
    expect(ROUTE_RE.test(route)).toBe(true);
    expect(hasTrailEvents(route)).toBe(true);
  }
  for (const old of ['r3abc123', '2026-12-12']) expect(hasTrailEvents(old)).toBe(false);
  expect(key).toBe(dailyTrailKey('2026-12-12'));
  expect(key).not.toBe(dailyTrailKey('2026-12-13'));
});

it('fades showers in and out with distance and repeats them on replay', () => {
  const rain = Array.from({ length: 850 }, (_, d) => rainAt(key, d));
  expect(rain[0]).toBe(0);
  expect(rain.at(-1)).toBe(0);
  expect(Math.max(...rain)).toBe(1);
  expect(rain.every((v, i) => v === rainAt(key, i) && (!i || Math.abs(v - rain[i - 1]) < 0.025))).toBe(true);
});

it('offers a clear outside lane and avoids herds in snow and wildlife-free regions', () => {
  for (const region of REGIONS) {
    for (const i of [0, 1, 40, 41]) {
      const { ops, event: e, len } = course(i, region);
      expect(course(i, region).ops).toEqual(ops);
      expect(len + 170).toBeLessThan(400);
      const obs = ops.filter(([type]) => type === 'obs');
      if (e.herd) {
        expect(region.wild).not.toBe(false);
        expect(region.weather).not.toBe('snow');
        for (const [at, lane] of [[e.z, e.side], [e.second, 1]]) {
          const blocked = obs.filter(op => op[4].herdAt === at).map(op => op[2]);
          expect(blocked).toEqual([0, 1, 2].filter(l => l !== lane));
        }
      } else {
        expect(obs.every(op => op[2] !== 2 - e.side)).toBe(true);
        expect(obs.filter(op => op[2] === e.side).map(op => op[1])).toEqual(['log', 'gate']);
      }
    }
  }
  expect(course(1).event.herd).toBe(true);
});

it('requires both moves, in order, without switching lanes or claiming twice', () => {
  const { event: e } = course(0);
  const jump = () => checkShortcut(e, e.z - 0.1, e.z + 0.1, e.side, { y: 1.2 });
  const slide = () => checkShortcut(e, e.second - 0.1, e.second + 0.1, e.side, { grounded: true, slide: 0.3 });
  expect(slide()).toBe(false);
  expect(jump()).toBe(false);
  checkShortcut(e, e.z + 1, e.z + 2, 1, {});
  expect(slide()).toBe(false);
  jump();
  expect(slide()).toBe(true);
  expect(checkShortcut(e, e.second + 0.1, e.second + 1, e.side, { grounded: true, slide: 0.3 })).toBe(false);
});

it('gives every runner a distinct ability and spends only one full charge', () => {
  expect(new Set(Object.values(SKILLS).map(s => JSON.stringify(s))).size).toBe(RUNNERS.length);
  for (const { id } of RUNNERS) {
    const game = { state: 'paused', charge: CHARGE, runnerId: id, boosts: {}, boostLengths: {}, emit: vi.fn(), kimbunga: vi.fn() };
    expect(useSkill(game)).toBe(false);
    game.state = 'running';
    expect(useSkill(game)).toBe(true);
    expect(game.charge).toBe(0);
    expect(useSkill(game)).toBe(false);
    for (const [key, duration] of Object.entries(SKILLS[id])) {
      expect(BOOSTS[key]).toBeDefined();
      if (key === 'wind') expect(game.kimbunga).toHaveBeenCalledTimes(1);
      else expect(game.boosts[key]).toBe(duration);
    }
  }
});

it('keeps a longer gem and saves the charge if it would have no effect', () => {
  const game = { state: 'running', runnerId: 'neema', boosts: { kinga: 6 }, charge: CHARGE };
  expect(useSkill(game)).toBe(false);
  expect(game.charge).toBe(CHARGE);
  expect(game.boosts.kinga).toBe(6);
});

it('awards only two free uses even with unlimited pickups and a late first activation', () => {
  const g = { state: 'running', charge: 0, chargeLimit: CHARGE, skillUses: 0, D: 2300,
    runnerId: 'zuri', boosts: {}, boostLengths: {}, emit: vi.fn() };
  for (let i = 0; i < 59; i++) advanceSkill(g, true);
  expect(useSkill(g)).toBe(false);
  advanceSkill(g, true);
  expect(useSkill(g)).toBe(true);
  g.boosts = {};
  g.D += SECOND_SKILL_M - 0.1;
  for (let i = 0; i < 300; i++) advanceSkill(g, true);
  expect(useSkill(g)).toBe(false);
  g.D = 3300;
  advanceSkill(g);
  expect(useSkill(g)).toBe(true);
  g.boosts = {};
  g.D = 50000;
  for (let i = 0; i < 300; i++) advanceSkill(g, true);
  expect(useSkill(g)).toBe(false);
  expect(g.skillUses).toBe(2);
});

it('buys exactly one extra use with banked seeds, only in a paused solo run', () => {
  const g = { state: 'paused', charge: 0, chargeLimit: CHARGE, skillUses: 2,
    runnerId: 'zuri', boosts: {}, boostLengths: {}, emit: vi.fn() };
  const wallet = { seeds: REFILL_PRICE * 2 };
  for (const excluded of [{ dailyRun: true }, { live: true }, { linkedRoute: key }, { state: 'running' }, { skillUses: 1 }]) {
    expect(refillSkill({ ...g, ...excluded }, wallet)).toBe(false);
  }
  expect(refillSkill(g, { seeds: REFILL_PRICE - 1 })).toBe(false);
  expect(refillSkill(g, wallet)).toBe(true);
  expect(refillSkill(g, wallet)).toBe(false);
  expect(wallet.seeds).toBe(REFILL_PRICE);
  g.state = 'running';
  expect(useSkill(g)).toBe(true);
  expect(g.skillUses).toBe(3);
  expect(g.charge).toBe(0);
  g.state = 'paused';
  expect(refillSkill(g, wallet)).toBe(true);
  expect(wallet.seeds).toBe(0);
});

it('gives the chase a river jump after the second opening and preserves old routes', () => {
  const { event, ops } = course(3);
  expect(event.herd).toBe(true);
  expect(event.river - event.second).toBeGreaterThan(chunkPlan(key, eventAt(3)).speed * 1.5);
  expect(ops.filter(op => op[1] === 'water').map(op => op[2])).toEqual([0, 1, 2]);
  expect(ops).toContainEqual(['arc', 1, event.river]);
  const old = 'r3' + key.slice(2);
  expect(hasTrailEvents(old)).toBe(true);
  expect(trailEvent(old, 3, chunkPlan(old, eventAt(3)), REGIONS[0]).event.river).toBeUndefined();
  expect(course(3, { ...REGIONS[0], wild: false }).event.river).toBeUndefined();
  expect(course(3, { ...REGIONS[0], weather: 'snow' }).event.river).toBeUndefined();
});
