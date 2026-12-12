import { expect, it, vi } from 'vitest';
import { comboBonus, comboWindow, nextCombo, pullSeeds } from '../app/game/combo.js';

it('keeps the target and score in sync through the last milestone', () => {
  for (const [n, points] of [[10, 50], [25, 150], [50, 400], [100, 1000], [200, 2500]]) {
    expect(nextCombo(n - 1)).toBe(n);
    expect(comboBonus(n)).toBe(points);
    expect(comboBonus(n + 1)).toBe(0);
  }
  expect(nextCombo(200)).toBeUndefined();
  expect(comboWindow('combo')).toBe(1.35);
  expect(comboWindow('current')).toBe(0.9);
});

it('preserves longer pulls and refreshes a fading magnet with a new timer', () => {
  const game = { boosts: { magnet: 7 }, magnetDuration: 10, emit: vi.fn() };
  pullSeeds(game, 3);
  expect(game.boosts.magnet).toBe(7);
  expect(game.magnetDuration).toBe(10);
  expect(game.emit).not.toHaveBeenCalled();
  game.boosts.magnet = 0.1;
  pullSeeds(game, 3);
  pullSeeds(game, 1.5);
  expect(game.boosts.magnet).toBe(3);
  expect(game.magnetDuration).toBe(3);
  expect(game.emit).toHaveBeenCalledTimes(1);
  expect(game.emit).toHaveBeenCalledWith('boost', { id: 'magnet', on: true });
});
