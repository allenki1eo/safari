// Each milestone pays once per unbroken chain.
const steps = [[10, 50], [25, 150], [50, 400], [100, 1000], [200, 2500]];
export const comboWindow = (perk) => perk === 'combo' ? 1.35 : 0.9;
export const nextCombo = (count) => steps.find(([n]) => n > count)?.[0];
export const comboBonus = (count) => steps.find(([n]) => n === count)?.[1] ?? 0;

// A short pull can refresh a fading magnet, but never shorten a collected gem.
export function pullSeeds(game, seconds) {
  if ((game.boosts.magnet ?? 0) >= seconds) return;
  game.boosts.magnet = seconds;
  game.magnetDuration = seconds;
  game.emit('boost', { id: 'magnet', on: true });
}
