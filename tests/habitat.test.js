import { expect, it } from 'vitest';
import * as THREE from 'three';
import { REGIONS } from '../app/data/regions.js';
import { habitats, plantTile, vergeGeometry, Verges, Flock, TILE } from '../app/game/habitat.js';
import { planHerd, respondToRunner } from '../app/game/layout.js';

const day = '2026-12-13';

it('keeps vegetation and rocks clear of the trail even at full sway in every park', () => {
  const g = vergeGeometry();
  const { position, color, aSway } = g.attributes;
  for (const region of REGIONS) {
    expect(habitats[region.id]).toHaveLength(6);
    for (const high of [false, true]) {
      plantTile(g, day, region.at, high);
      const n = g.drawRange.count;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(position.count);
      expect(n % 3).toBe(0);
      let clearance = Infinity;
      for (let i = 0; i < n; i++) {
        clearance = Math.min(clearance, Math.abs(position.getX(i)) - 1.3 * aSway.getX(i));
      }
      expect(clearance).toBeGreaterThan(4.5);
      for (const attr of [position, color]) expect(attr.array.subarray(0, n * 3).every(Number.isFinite)).toBe(true);
    }
  }
});

it('reuses tile buffers and reproduces the daily scenery after a restart', () => {
  const verge = new Verges(new THREE.Scene());
  const buffers = verge.tiles.map(t => t.geometry.attributes.position);
  verge.update(day, 0, true, 0, 0);
  const n = verge.tiles[0].geometry.drawRange.count * 3;
  const start = buffers[0].array.slice(0, n);
  verge.update(day, TILE * 4 + 15, false, 0, 0);
  expect(verge.tiles.filter(t => t.visible)).toHaveLength(3);
  verge.update(day, 0, true, 0, 0);
  expect(verge.tiles.every((t, i) => t.visible && t.geometry.attributes.position === buffers[i])).toBe(true);
  expect(buffers[0].array.slice(0, n).every((v, i) => v === start[i])).toBe(true);
});

it('reduces flock size on low graphics and fades out in storms and darkness', () => {
  const birds = new Flock(new THREE.Scene());
  const lake = REGIONS.find(r => r.id === 'manyara');
  birds.update(lake, 9, true, 0, 0);
  expect(birds.mesh.geometry.drawRange.count).toBe(9 * 30);
  birds.update(lake, 9, false, 0, 0.7);
  expect(birds.mesh.geometry.drawRange.count).toBe(4 * 30);
  expect(birds.mesh.material.opacity).toBeCloseTo(0.5);
  for (const [night, rain] of [[1, 0], [0, 1]]) {
    birds.update(lake, 9, true, night, rain);
    expect(birds.mesh.visible).toBe(false);
  }
});

it('places water animals and land mammals on opposite sides of the trail', () => {
  for (const r of REGIONS.filter(r => r.ground.water)) {
    for (let i = 0; i < 50; i++) {
      const { kind, x } = planHerd(r, day, r.at + i * 22);
      if (kind === 'crab') continue;
      const wet = ['hippo', 'flamingo', 'dolphin'].includes(kind);
      expect(Math.sign(x)).toBe(r.ground.waterSide * (wet ? 1 : -1));
    }
  }
});

it('turns elephants toward the runner and sends zebras away once per encounter', () => {
  for (const side of [-1, 1]) {
    for (const type of ['elephant', 'zebra']) {
      const a = new THREE.Object3D();
      a.position.x = side * 12;
      const u = { type, xr: [10, 26], walkV: 1, wz: 45 };
      expect(respondToRunner(a, u, 45, 0.05)).toBe(false);
      for (let gap = 38; gap >= 0; gap--) respondToRunner(a, u, gap, 0.05);
      if (type === 'elephant') {
        expect(a.rotation.y * side).toBeCloseTo(1.18);
        expect(a.position.x).toBe(side * 12);
      } else {
        expect(a.position.x * side).toBeGreaterThan(12);
        expect(u.mode).toBe('run');
      }
      expect(respondToRunner(a, u, 1, 0.05)).toBe(false);
    }
  }
});
