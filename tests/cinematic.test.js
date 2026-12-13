import { makeKilimanjaro } from '../app/game/models.js';
import { expect, it } from 'vitest';
import { Bone, Group, Vector3 } from 'three';
import { frameRun, contactScale, wildlifeMotion } from '../app/game/cinematic.js';
import { skyLight } from '../app/game/atmosphere.js';
import { streamMaterial, waterMaterial } from '../app/game/materials.js';

it('eases back to ordinary framing and respects reduced motion', () => {
  for (const reduced of [true, false]) {
    const player = { x: 0 };
    const eye = new Vector3(0, 4, 7);
    const target = new Vector3(0, 1, -9);
    frameRun(eye, target, player, 0, 2.4, reduced);
    expect(player.x).toBe(0);
    expect(eye.z).toBeGreaterThanOrEqual(7 * 0.84);
    expect(eye.z).toBeLessThanOrEqual(7);
    expect(Math.abs(target.x)).toBeLessThanOrEqual(0.32);
    if (reduced) {
      expect(eye.toArray()).toEqual([0, 4, 7]);
      expect(target.toArray()).toEqual([0, 1, -9]);
    } else expect(eye.z).toBeLessThan(7);
  }
  const eye = new Vector3(0, 4, 7);
  frameRun(eye, new Vector3(), { x: 2.4 }, 2, 2.4, false);
  expect(eye.toArray()).toEqual([0, 4, 7]);
});

it('fades each foot shadow as the ankle rises above the local ground', () => {
  expect(contactScale(-0.01)).toBe(1);
  expect(contactScale(0.09)).toBe(1);
  expect(contactScale(0.25)).toBeGreaterThan(contactScale(0.38));
  expect(contactScale(0.42)).toBe(0);
  expect(contactScale(1.8)).toBe(0);
});

it('layers secondary motion on named joints without accumulating rotation or moving legs', () => {
  const model = new Group();
  const names = ['Elephantidae_Trunk_7', 'Elephantidae_Ear_1_R', 'Bovidae_ear_L', 'tail_start', 'tail_01-node', 'rear_left_leg'];
  const bones = names.map(name => {
    const bone = new Bone();
    bone.name = name;
    model.add(bone);
    return bone;
  });
  const motion = wildlifeMotion(model);
  const moved = new Set();
  for (let i = 0; i < 360; i++) {
    const source = Math.sin(i / 11) * 0.1;
    for (const bone of bones) bone.rotation.set(source, 0, 0);
    const base = bones.map(b => b.quaternion.clone());
    motion.update(1/60, i < 180 ? 'idle' : 'run');
    bones.forEach((b, j) => {
      const angle = b.quaternion.angleTo(base[j]);
      if (angle > 0.001) moved.add(b.name);
      expect(angle).toBeLessThan(0.2);
    });
    motion.restore();
    expect(bones.every((b,j) => b.quaternion.equals(base[j]))).toBe(true);
  }
  expect([...moved].sort()).toEqual(names.slice(0,-1).sort());
});

it('shares sky time, weather and light with both coastal and river shaders', () => {
  for (const m of [waterMaterial(0x557799), waterMaterial(0x557799, { open: true }), streamMaterial(0x557799)]) {
    const shader = { vertexShader: '', fragmentShader: '', uniforms: {} };
    m.onBeforeCompile(shader);
    for (const [key, uniform] of Object.entries(skyLight)) expect(shader.uniforms[key]).toBe(uniform);
    m.dispose();
  }
});

it('closes the UV seam on every ring of the mountain and snow cap', () => {
  const mountain = makeKilimanjaro();
  for (const { geometry } of mountain.children.slice(0, 2)) {
    const { radialSegments, heightSegments } = geometry.parameters;
    const pos = geometry.attributes.position;
    for (let row = 0; row <= heightSegments; row++) {
      const i = row * (radialSegments + 1);
      const first = new Vector3().fromBufferAttribute(pos, i);
      const last = new Vector3().fromBufferAttribute(pos, i + radialSegments);
      expect(first.distanceTo(last)).toBeLessThan(0.0001);
    }
  }
});
