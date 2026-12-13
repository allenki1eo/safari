import * as THREE from 'three';
import { rngAt } from '../data/daily.js';
import { regionAt } from '../data/regions.js';
import { bend, SWAY_EXT } from './materials.js';
import { cutGround } from './river.js';

// Leaves, flowers or seed heads, stone, foliage height, blade width and rock relief.
// Colours stay local to the tile when two parks are visible at the same time.
export const habitats = {
  serengeti:      [0xc29433, 0xffe58a, 0x93664e, 0.84, 0.08, 0.55],
  ngorongoro:     [0x71a143, 0xffbd35, 0x70645a, 0.68, 0.12, 0.85],
  manyara:        [0x6e9d46, 0xff94ac, 0xb49a7f, 1.12, 0.11, 0.45],
  tarangire:      [0xb48839, 0xff9138, 0x995531, 0.95, 0.09, 0.85],
  kilimanjaro:    [0x73847b, 0xd5e6fa, 0x65718c, 0, 0, 1.75],
  ruaha:          [0xaf7d30, 0xf9cf61, 0x994f34, 0.68, 0.09, 1.2],
  selous:         [0x6a932e, 0xfff4be, 0x97705c, 1.16, 0.16, 0.5],
  zanzibar:       [0x419853, 0xff6b63, 0xd9bb96, 0.54, 0.19, 0.45],
  mara:           [0xbb832d, 0xffdd7a, 0x95583c, 1.06, 0.07, 0.58],
  amboseli:       [0xba9748, 0xffefae, 0xad8978, 0.57, 0.08, 0.65],
  bwindi:         [0x237345, 0xe76ab5, 0x455348, 1.38, 0.31, 0.93],
  nyiragongo:     [0x506732, 0xff6622, 0x453d48, 0.36, 0.12, 1.55],
  congo:          [0x258653, 0xff8736, 0x594b36, 1.42, 0.33, 0.72],
  volcanoes:      [0x3e8247, 0xd698ff, 0x51555b, 1.25, 0.26, 1.26],
  nyungwe:        [0x327e3e, 0xff6154, 0x585342, 1.5, 0.29, 0.94],
  akagera:        [0x88a549, 0xfbd756, 0xa56142, 0.96, 0.11, 0.7],
  queenelizabeth: [0x8f9a45, 0xffb597, 0x8d674b, 0.82, 0.13, 0.45],
  murchison:      [0x9b9c36, 0xffea80, 0x855030, 0.74, 0.12, 1.33],
  nakuru:         [0x84a03b, 0xff83b0, 0x967c74, 0.73, 0.11, 0.63],
  lamu:           [0x699b43, 0xfff1cb, 0xedceaa, 0.46, 0.17, 0.36],
};

export const TILE = 40;
const BUNCHES = 54;
// Each bunch has at most 10 two-triangle leaves and a five-petal bloom,
// or a six-sided outcrop. Refill the fixed buffers only on a tile change.
export function vergeGeometry() {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['color', 3], ['aSway', 1]]) {
    const data = new Float32Array(BUNCHES * 25 * 3 * size);
    g.setAttribute(name, new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage));
  }
  return g;
}

export function plantTile(geometry, day, start, high) {
  const rng = rngAt(day, 47, start);
  const { position, color, aSway } = geometry.attributes;
  const tint = new THREE.Color();
  let count = 0;
  function vertex(x, y, z, light, sway = 0) {
    position.setXYZ(count, x, y, z);
    color.setXYZ(count, tint.r * light, tint.g * light, tint.b * light);
    aSway.setX(count++, sway);
  }
  for (let i = 0; i < (high ? BUNCHES : 32); i++) {
    const z = -rng() * TILE;
    const park = regionAt(start - z);
    const [leaf, bloom, rock, height, width, relief] = habitats[park.id];
    const side = i % 2 ? -1 : 1;
    const shore = park.ground.water && side === (park.ground.waterSide ?? -1);
    const x = side * (5.6 + rng() ** 2 * (shore ? 5.4 : 7.7));
    if (!height || rng() < 0.24) {
      const radius = Math.min(Math.abs(x) - 4.7, 0.22 + rng() * 1.55);
      const h = relief * radius * (0.45 + rng() * 0.7);
      const offset = rng() * 6;
      for (let j = 0; j < 6; j++) {
        const a = offset + j * Math.PI / 3, b = a + Math.PI / 3;
        const dx = radius * Math.cos(a), dz = radius * Math.sin(a);
        const ex = radius * Math.cos(b), ez = radius * Math.sin(b);
        const shade = 0.68 + 0.22 * Math.cos(a);
        tint.setHex(rock);
        vertex(x + dx, -0.1, z + dz, shade * 0.6);
        vertex(x + ex, -0.1, z + ez, shade * 0.6);
        vertex(x + dx * 0.57, h, z + dz * 0.57, shade);
        vertex(x + ex, -0.1, z + ez, shade * 0.6);
        vertex(x + ex * 0.57, h, z + ez * 0.57, shade);
        vertex(x + dx * 0.57, h, z + dz * 0.57, shade);
        if (park.weather === 'snow') tint.setHex(bloom);
        vertex(x + dx * 0.57, h, z + dz * 0.57, 1);
        vertex(x + ex * 0.57, h, z + ez * 0.57, 1);
        vertex(x, h * 1.22, z, 1.18);
      }
      continue;
    }
    const size = height * (0.57 + rng() * 0.62);
    for (let j = 0; j < (high ? 10 : 6); j++) {
      const a = j * 2.4 + rng() * 0.4;
      const dx = Math.cos(a), dz = Math.sin(a);
      const span = 0.23 + rng() * 0.6, h = size * (1.2 - span * 0.7);
      const mx = x + dx * span * 0.42, mz = z + dz * span * 0.42;
      tint.setHex(leaf).multiplyScalar(0.76 + rng() * 0.45);
      vertex(x, -0.05, z, 0.35);
      vertex(mx - dz * width, h * 0.75, mz + dx * width, 0.88, 0.04);
      vertex(mx + dz * width, h * 0.75, mz - dx * width, 0.75, 0.04);
      vertex(mx - dz * width, h * 0.75, mz + dx * width, 0.88, 0.04);
      vertex(mx + dz * width, h * 0.75, mz - dx * width, 0.75, 0.04);
      vertex(x + dx * span, h, z + dz * span, 1.4, 0.13);
    }
    if (rng() < 0.48) {
      tint.setHex(bloom);
      for (let j = 0; j < 5; j++) {
        const a = j * Math.PI * 0.4;
        vertex(x, size * 0.7, z, 0.78, 0.06);
        for (const b of [a, a + 0.92]) vertex(x + Math.cos(b)*0.18, size, z + Math.sin(b)*0.18, 1.4, 0.1);
      }
    }
  }
  geometry.setDrawRange(0, count);
  for (const attr of Object.values(geometry.attributes)) attr.needsUpdate = true;
}

export class Verges {
  constructor(scene) {
    const material = cutGround(bend(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), SWAY_EXT));
    this.tiles = Array.from({ length: 4 }, () => {
      const tile = new THREE.Mesh(vergeGeometry(), material);
      tile.frustumCulled = false;
      scene.add(tile);
      return tile;
    });
    this.material = material;
  }

  update(day, distance, high, night, rain) {
    this.material.color.setRGB(1, 0.99, 0.94).multiplyScalar(1 - 0.64 * night - 0.16 * rain);
    const first = Math.floor((distance - 12) / TILE);
    const visible = high ? 4 : 3;
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[(first + i + this.tiles.length) % this.tiles.length];
      tile.visible = i < visible;
      if (!tile.visible) continue;
      const start = (first + i) * TILE;
      const u = tile.userData;
      if (u.start !== start || u.day !== day || u.high !== high) {
        plantTile(tile.geometry, day, start, high);
        Object.assign(u, { start, day, high });
      }
      tile.position.z = distance - start;
    }
  }
}

// A flock on a shallow banking turn. Two hinged sections per wing let the
// tips trail the downstroke. One dynamic draw, independent of herd models.
export class Flock {
  constructor(scene) {
    const geo = new THREE.BufferGeometry();
    this.vertices = new THREE.BufferAttribute(new Float32Array(9 * 30 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.vertices);
    this.mesh = new THREE.Mesh(geo, bend(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false })));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(region, time, high, night, rain) {
    const coastal = region.ocean;
    const pink = region.herd.some(([name]) => name === 'flamingo');
    const forest = region.forest || region.peak === 'green';
    const count = pink ? 9 : coastal ? 5 : forest ? 3 : 4;
    const phase = (time * 0.052) % 1;
    const mesh = this.mesh;
    const fade = THREE.MathUtils.smoothstep;
    mesh.material.opacity = (1 - fade(night, 0.25, 0.6)) * (1 - fade(rain, 0.45, 0.95))
      * fade(Math.min(phase, 1 - phase), 0, 0.12);
    mesh.visible = mesh.material.opacity > 0.01;
    if (!mesh.visible) return;
    mesh.material.color.setHex(pink ? 0xff8fa0 : coastal ? 0xfff8d4 : forest ? 0x1b5246 : 0x3e2a24);
    const path = phase * 120 - 60;
    const bank = Math.sin(phase * Math.PI * 2) * 0.27;
    let n = 0;
    for (let i = 0; i < (high ? count : Math.min(4, count)); i++) {
      const rank = Math.ceil(i / 2);
      const x = path - rank * 2.4;
      const y = 12 + Math.sin(time * 0.8 + i) * 0.38 + rank * 0.38;
      const z = -46 + (i % 2 ? -1 : 1) * rank * 2.6 + Math.sin(time * 0.33) * 8;
      const flap = time * (pink ? 7 : coastal ? 5 : 4.5) + i * 1.7;
      const beat = pink ? 1 : Math.max(0, Math.sin(time * 0.9 + i * 0.2));
      const span = pink ? 1.5 : forest ? 0.85 : 1.35;
      const v = (a, b, c) => this.vertices.setXYZ(n++, x + a * 1.35, y + b, z + c);
      for (const side of [-1, 1]) {
        const elbow = span * (0.15 + Math.sin(flap) * beat * 0.42 + side * bank) * 0.55;
        const tip = elbow + span * (Math.sin(flap - 0.8) * beat * 0.42 + side * bank) * 0.45;
        const mid = side * span * 0.55;
        v(-0.25, 0, 0); v(0.2, 0, 0); v(0.09, elbow, mid);
        v(-0.25, 0, 0); v(0.09, elbow, mid); v(-0.24, elbow, mid);
        v(-0.24, elbow, mid); v(0.09, elbow, mid); v(-0.33, tip, side * span);
        v(-0.56, 0, 0); v(0.07, -0.14, 0); v(0.13, 0, side * 0.12);
        v(0.07, -0.14, 0); v(pink ? 0.84 : 0.4, 0.03, 0); v(0.13, 0, side * 0.12);
      }
    }
    mesh.geometry.setDrawRange(0, n);
    this.vertices.needsUpdate = true;
  }
}
