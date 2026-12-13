import * as THREE from 'three';
import { basic, runnerShadowTexture } from './materials.js';
import { cutGround } from './river.js';

// Pull back over the first two seconds. Lane changes add a short, bounded
// lateral follow without rolling the horizon or affecting the simulation.
export function frameRun(eye, target, player, elapsed, laneX, reduced) {
  if (reduced) return;
  const launch = 1 - THREE.MathUtils.smoothstep(elapsed, 0, 2);
  const turn = THREE.MathUtils.clamp(laneX - player.x, -1, 1);
  eye.z -= Math.min(1.25, eye.z * 0.16) * launch;
  eye.y -= 0.54 * launch;
  eye.x += 0.22 * launch - turn * 0.12;
  target.x += turn * 0.32;
}

// The ankle anchor sits above the sole. Lose contact as the foot lifts.
export function contactScale(height) {
  return 1 - THREE.MathUtils.smoothstep(height, 0.09, 0.42);
}

export class FootShadows {
  constructor(scene) {
    const material = cutGround(basic(0xffffff, { map: runnerShadowTexture(), transparent: true, opacity: 0.65 }));
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, material, 2);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.pose = new THREE.Object3D();
  }

  update(runner, ground, pose) {
    const mesh = this.mesh;
    mesh.visible = false;
    if (!runner.feet || !runner.root.visible || (pose !== 'run' && pose !== 'idle')) return;
    mesh.count = 0;
    const stamp = this.pose;
    for (const foot of runner.feet) {
      foot.getWorldPosition(stamp.position);
      const size = contactScale(stamp.position.y - ground);
      if (size <= 0.01) continue;
      stamp.position.y = ground + 0.052;
      stamp.rotation.y = runner.root.rotation.y;
      stamp.scale.set(0.37 * size, 1, 0.59 * size);
      stamp.updateMatrix();
      mesh.setMatrixAt(mesh.count++, stamp.matrix);
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

// Preserve the sampled GLTF animation. Some clips leave parts of the skeleton
// unkeyed, so each offset must be undone before the next mixer update.
export function wildlifeMotion(model, phase = 0) {
  const parts = [];
  model.traverse(bone => {
    if (!bone.isBone) return;
    const name = bone.name.toLowerCase().replace(/-node$/, '');
    const ear = /(?:^|_)ear(?:_1)?_(l|r|left|right)$/.exec(name);
    const trunk = /trunk_([3579])$/.exec(name);
    const tail = /(?:^|_)tail(?:_?0?1|_start)?$/.test(name);
    if (!ear && !trunk && !tail) return;
    const side = ear && ear[1].startsWith('r') ? -1 : 1;
    parts.push({ bone, base: bone.quaternion.clone(), ear: !!ear, side, segment: trunk ? Number(trunk[1]) : 0 });
  });
  let time = phase, applied = false;
  return {
    restore() {
      if (!applied) return;
      for (const p of parts) p.bone.quaternion.copy(p.base);
      applied = false;
    },
    update(dt, mode) {
      time += dt * (mode === 'run' ? 1.55 : 1);
      for (const { bone, base, ear, side, segment } of parts) {
        base.copy(bone.quaternion);
        if (ear) {
          const tick = Math.max(0, Math.cos(time * 1.85 + side * 0.19)) ** 30;
          bone.rotateZ(side * tick * Math.sin(time * 24) * 0.19);
        } else if (segment) {
          bone.rotateY(0.036 * Math.sin(time * 2.5 - segment * 0.28));
        } else {
          bone.rotateZ(0.12 * Math.sin(time * 3.6) + 0.07 * Math.sin(time * 6.7));
        }
      }
      applied = true;
    },
  };
}
