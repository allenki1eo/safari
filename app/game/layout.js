/**
 * Herd placement for the daily route. Pure, so the same Dar day and the same
 * spot on the journey always rebuild the same animal.
 */
import { herdRng } from '../data/daily.js';

export const HERD_STEP = 22;

/** First herd mark at or ahead of journey distance J, on the shared grid. */
export function herdCursor(J) {
  const step = HERD_STEP;
  return Math.ceil(Math.max(0, J) / step) * step;
}

function weighted(list, rng) {
  let total = 0;
  for (const entry of list) total += entry[entry.length - 1];
  let r = rng() * total;
  for (const entry of list) if ((r -= entry[entry.length - 1]) <= 0) return entry;
  return list[0];
}

// Plains animals that graze, wander and trot; the rest keep the mode their region gives them.
export const ROAMERS = new Set(['zebra', 'giraffe', 'elephant', 'wildebeest', 'buffalo', 'lion', 'rhino', 'gazelle', 'warthog', 'wilddog', 'okapi']);

/** Mothers that sometimes bring a calf, which keeps to their side (world.js). */
export const CALVES = { elephant: 'elephant_calf', giraffe: 'giraffe_calf' };

/** Mixes a region's usual mode for an animal with the others, so a herd never moves as one. */
function vary(kind, mode, rng) {
  if (!ROAMERS.has(kind)) return mode;
  const r = rng();
  if (mode === 'walk') return r < 0.55 ? 'walk' : r < 0.85 ? 'idle' : 'run';
  return r < 0.6 ? 'idle' : r < 0.92 ? 'walk' : 'run';
}

/** How a roaming animal changes its mind: idle for a while, wander, now and then a trot. */
export function nextMode(mode, r) {
  if (mode === 'run') return r < 0.6 ? 'walk' : 'idle';
  if (mode === 'walk') return r < 0.5 ? 'idle' : r < 0.8 ? 'walk' : 'run';
  return r < 0.55 ? 'walk' : r < 0.9 ? 'idle' : 'run';
}

/** Ground speed for each mode, in metres per second, scaled by the animal's own pace. */
export const MODE_SPEED = { idle: 0, walk: 1, run: 4.5 };

/**
 * One herd animal at journey distance `wz`. Returns null where the region has
 * no herd — callers skip it rather than inventing an animal.
 */
export function planHerd(region, day, wz) {
  if (!region.herd?.length) return null;
  const rng = herdRng(day, wz);
  const [kind, mode] = weighted(region.herd, rng);
  const water = region.ground.water ? region.ground.waterSide ?? -1 : 0;
  const wet = kind === 'hippo' || kind === 'flamingo' || kind === 'dolphin';
  let side = rng() < 0.5 ? -1 : 1;
  if (wet && water) side = water;
  else if (water && !wet && kind !== 'crab') side = -water;
  const big = kind === 'elephant' || kind === 'giraffe';
  const monkey = kind === 'goldenMonkey' || kind === 'colobus';
  // small animals sit close to the trail so they read; the big ones stand well back
  const xr = kind === 'dolphin' ? [22, 60] : wet && water ? [17, 40] : kind === 'crab' || monkey ? [4.5, 10] : kind === 'gorilla' ? [6, 16] : big ? [10, 26] : [7.5, 23];
  const span = xr[1] - xr[0];
  return {
    kind,
    mode: vary(kind, mode, rng),
    x: side * (xr[0] + rng() ** (ROAMERS.has(kind) ? 2 : 1) * span),
    y: wet && water && kind === 'hippo' ? -0.55 : kind === 'dolphin' ? 0.3 : 0,
    walkV: 0.6 + rng() * 0.8,
    dir: side,
    rot: rng() * Math.PI * 2,
    xr,
    calf: CALVES[kind] && rng() < 0.4 ? CALVES[kind] : null,
  };
}

// Scenery animals never enter collision lanes. Grazers bolt obliquely away,
// larger animals and predators turn toward the trail to watch the runner.
const FLIGHT = new Set(['zebra', 'gazelle', 'warthog', 'wildebeest', 'okapi']);
export function respondToRunner(a, u, gap, dt) {
  if (u.reacted || gap < -4 || gap > 38 || Math.abs(a.position.x) > 27) return false;
  const flee = FLIGHT.has(u.type);
  const side = Math.sign(a.position.x);
  const target = side * (flee ? -0.82 : 1.18);
  const delta = target - a.rotation.y;
  a.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 6));
  u.mode = flee ? 'run' : 'idle';
  u.modeT = 2;
  if (flee && Math.abs(a.position.x) < u.xr[1] + 4) {
    const step = MODE_SPEED.run * u.walkV * dt;
    a.position.x += side * Math.max(0, -side * Math.sin(a.rotation.y)) * step;
    u.wz += Math.cos(a.rotation.y) * step;
  }
  if (gap <= 0) u.reacted = true;
  return true;
}
