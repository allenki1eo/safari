import { Bone, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { RUNNERS } from '../app/data/content.js';
import { motionLayer, placeSpark, signatures } from '../app/game/signature.js';

describe('runner signatures', () => {
  it('gives every playable runner a distinct cadence and effect', () => {
    const styles = RUNNERS.map(r => signatures[r.id]);
    expect(new Set(styles.map(s => s.shape)).size).toBe(RUNNERS.length);
    expect(new Set(styles.map(s => s.cadence)).size).toBe(RUNNERS.length);
  });

  it('keeps both particle budgets finite and close to the runner', () => {
    const p = new Object3D();
    for (const style of Object.values(signatures)) {
      for (const count of [8, 16]) {
        for (const intensity of [0, 0.5, 1]) {
          for (let i = 0; i < count; i++) {
            placeSpark(p, style.shape, i / count, 25.2, intensity);
            p.updateMatrix();
            expect(p.matrix.elements.every(Number.isFinite)).toBe(true);
            expect(p.position.length()).toBeLessThan(3);
            expect(p.scale.x).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('restores the base clip exactly across jumps, slides, landings and hits', () => {
    const bones = Array.from({ length: 4 }, () => new Bone().rotateX(0.23));
    const base = bones.map(b => b.quaternion.clone());
    const layer = motionLayer(signatures.keza, ...bones);
    for (const state of ['idle', 'run', 'jump', 'run', 'slide', 'run', 'dead']) {
      for (let i = 0; i < 60; i++) {
        layer.pose(1 / 60, state, i / 60, i === 50);
        if (i === 50 || state === 'dead') expect(bones.every((b, j) => b.quaternion.equals(base[j]))).toBe(true);
        layer.restore();
        expect(bones.every((b, j) => b.quaternion.equals(base[j]))).toBe(true);
      }
    }
  });
});
