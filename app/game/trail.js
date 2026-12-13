import { rngAt, seedFromDay } from '../data/daily.js';

// Legacy random keys had at most seven digits after r. The eighth
// identifies the new layout without invalidating existing challenge links.
export const hasTrailEvents = (route) => /^r[345][0-9a-z]{7}$/.test(route);
export const dailyTrailKey = (day) => 'r5' + seedFromDay(day).toString(36).padStart(7, '0');

export const CHARGE = 60;
export const SECOND_SKILL_M = 1000;
export const REFILL_PRICE = 300;

// Only the first charge uses pickups. Distance starts at activation, so hoarding
// the first skill never grants two consecutive uses. Reviving keeps these fields.
export function advanceSkill(game, pickup = false) {
  if (game.live || game.state !== 'running' || game.skillUses >= 2) return;
  if (!game.skillUses && pickup) game.charge = Math.min(game.chargeLimit, game.charge + 1);
  if (game.skillUses === 1 && game.D >= game.secondSkillAt) game.charge = game.chargeLimit;
}

export function canRefill(game) {
  return !game.dailyRun && !game.live && game.linkedRoute == null && game.skillUses >= 2 && game.charge === 0;
}

export function refillSkill(game, wallet) {
  if (game.state !== 'paused' || !canRefill(game) || !(wallet.seeds >= REFILL_PRICE)) return false;
  wallet.seeds -= REFILL_PRICE;
  game.charge = game.chargeLimit;
  return true;
}

// Timed boosts use the same effects as gems. Distinct combinations keep the
// active skill separate from the runner's permanent perk.
export const SKILLS = {
  zuri: { magnet: 5, score: 4 },
  juma: { wind: 0, score: 5 },
  bahati: { slow: 4, magnet: 5 },
  neema: { kinga: 5 },
  keza: { leap: 5, gold: 4 },
  baraka: { magnet: 5, gold: 3 },
  ilunga: { score: 7 },
  amani: { gold: 5 },
  nakato: { wind: 0, gold: 3 },
  chebet: { kinga: 3, magnet: 4 },
  kito: { slow: 5, kinga: 2 },
};

export function useSkill(game) {
  if (game.live || game.state !== 'running' || game.charge < (game.chargeLimit ?? CHARGE) || game.freeze > 0) return false;
  const effects = Object.entries(SKILLS[game.runnerId]).map(([id, seconds]) =>
    [id, seconds ? seconds + (game.skillExtra ?? 0) : 0]);
  if (effects.every(([id, duration]) => id !== 'wind' && game.boosts[id] >= duration)) return false;
  game.charge = 0;
  game.skillUses = (game.skillUses ?? 0) + 1;
  if (game.skillUses === 1) game.secondSkillAt = game.D + SECOND_SKILL_M;
  for (const [id, duration] of effects) {
    if (id === 'wind') game.kimbunga();
    else if (duration > (game.boosts[id] ?? 0)) {
      game.boosts[id] = duration;
      game.boostLengths[id] = duration;
      if (id === 'magnet') game.magnetDuration = duration;
      game.emit('boost', { id, on: true });
    }
  }
  return true;
}

// Clock and frame rate never affect the start of a shower.
export function rainAt(route, distance) {
  const period = Math.floor(distance / 850);
  const start = 125 + rngAt(route, 31, period)() * 260;
  const x = distance % 850 - start;
  return Math.max(0, Math.min(1, x / 48, (245 - x) / 65));
}

export const eventAt = (i) => 300 + i * 400;

export function trailEvent(route, i, plan, region) {
  const { z: start, speed } = plan;
  const side = rngAt(route, 32, i)() < 0.5 ? 0 : 2;
  const adventure = route.startsWith('r5');
  const ops = [];
  // Leave an approach and an exit. The next normal chunk still gets its gap.
  const z = start + speed * 2.25;
  const gap = speed * 1.35;
  const end = z + gap + speed * 0.8;
  const herd = i % 2 === 1 && region.wild !== false && region.weather !== 'snow';
  const event = { start, z, second: z + gap, end, side, herd };
  if (herd) {
    // The second opening is always one swipe from the first. Distance-locked
    // motion prevents the herds converging when the player slows down.
    const openings = [[z, side], [event.second, 1]];
    if (adventure && i % 4 === 1) {
      event.turn = event.second + speed * 1.3;
      event.exit = rngAt(route, 33, i)() < 0.5 ? 0 : 2;
      openings.push([event.turn, event.exit]);
      event.end = event.turn + speed * 0.7;
    }
    for (const [at, open] of openings) {
      for (const lane of [0, 1, 2]) {
        if (lane === open) ops.push(['line', lane, at - 9, at + 4, 1.7]);
        else ops.push(['obs', 'wildebeest', lane, at, { herdAt: at, moving: 6 }]);
      }
    }
  } else {
    if (adventure) {
      event.reverse = i % 4 === 2;
      event.cache = event.second + speed * 1.7;
      event.reward = rngAt(route, 34, i)() < 0.2 ? 120 : 35;
      event.end = event.cache + speed * 0.35;
    }
    const jump = event.reverse ? event.second : z;
    const slide = event.reverse ? z : event.second;
    // Keep the safe lane open even when the centre is hit by falling debris.
    const falling = region.style?.fall === 'coconut' ? 'coconut' : region.specials?.rockfall ? 'rockfall' : null;
    const divider = adventure && falling ? falling : region.blocks[0];
    ops.push(['obs', divider, 1, z, {}], ['obs', region.blocks[0], 1, event.second, {}],
      ['obs', 'log', side, jump, {}], ['obs', 'gate', side, slide, {}],
      ['line', 2 - side, z - 8, event.second + 5, 3],
      ['arc', side, jump], ['line', side, slide - 5, slide + 4, 1.5]);
  }
  // Version 3 replays keep their original gap after the herd.
  if (herd && (route.startsWith('r4') || adventure) && i % 4 === 3) {
    event.river = event.second + speed * 1.65;
    event.end = event.river + speed * 0.9;
    for (const lane of [0, 1, 2]) ops.push(['obs', 'water', lane, event.river, {}]);
    ops.push(['arc', 1, event.river]);
  }
  return { ops, event, len: event.end - start };
}

// Commit to one outside lane through both obstacles. Check crossings so a
// long frame cannot skip a move or unlock a second chest.
export function checkShortcut(event, prev, distance, lane, player) {
  if (event.herd || event.cancelled || event.unlocked) return false;
  const jump = player.y >= 0.85;
  const slide = player.grounded && player.slide > 0;
  if (prev < event.z && distance >= event.z) event.firstMove = event.reverse ? slide : jump;
  if (lane !== event.side) event.firstMove = false;
  if (!event.firstMove || prev >= event.second || distance < event.second) return false;
  if (!(event.reverse ? jump : slide)) return false;
  event.unlocked = true;
  return true;
}
