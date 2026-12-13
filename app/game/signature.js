// Visual traits only. Race speed, jump height and skill costs stay in the simulation.
export const signatures = {
  zuri:   { cadence: 1.02, lean: 0.06, twist: 0.11, lift: 0.13, color: 0xff9738, shape: 'sun' },
  juma:   { cadence: 1.09, lean: 0.13, twist: 0.16, lift: 0.19, color: 0x6aff9e, shape: 'spiral' },
  bahati: { cadence: 0.97, lean: 0.08, twist: 0.08, lift: 0.09, color: 0x50edff, shape: 'wave' },
  neema:  { cadence: 0.94, lean: 0.04, twist: 0.10, lift: 0.12, color: 0xff5968, shape: 'beads' },
  keza:   { cadence: 1.04, lean: 0.03, twist: 0.18, lift: 0.24, color: 0xff71bf, shape: 'petals' },
  baraka: { cadence: 0.91, lean: 0.11, twist: 0.12, lift: 0.15, color: 0xffc654, shape: 'compass' },
  ilunga: { cadence: 0.96, lean: 0.02, twist: 0.15, lift: 0.10, color: 0xff59ca, shape: 'diamond' },
  amani:  { cadence: 1.01, lean: 0.09, twist: 0.07, lift: 0.11, color: 0x84baff, shape: 'stars' },
  nakato: { cadence: 1.06, lean: 0.05, twist: 0.14, lift: 0.17, color: 0xb6ff61, shape: 'twins' },
  chebet: { cadence: 1.12, lean: 0.15, twist: 0.06, lift: 0.16, color: 0x61ffca, shape: 'streak' },
  kito:   { cadence: 1.15, lean: 0.07, twist: 0.17, lift: 0.22, color: 0xffdc38, shape: 'crown' },
};

// Restore the unmodified clip before mixing the next frame. Otherwise even
// tiny rotations accumulate on bones that are not keyed in every clip.
export function motionLayer(style, spine, head, left, right) {
  const bones = [spine, head, left, right];
  const rest = bones.map(b => b.quaternion.clone());
  let active = false, landing = 0, elapsed = 0, previous = '';
  return {
    restore() {
      if (active) bones.forEach((b, i) => b.quaternion.copy(rest[i]));
    },
    pose(dt, state, phase, hit = false) {
      elapsed = state === previous ? elapsed + dt : 0;
      if (state === 'run' && previous === 'jump') landing = 0.22;
      if (state === 'run' && previous === 'slide') landing = 0.32;
      previous = state;
      landing = Math.max(0, landing - dt);
      active = !hit && ['run', 'slide', 'jump', 'idle'].includes(state);
      if (!active) return;
      bones.forEach((b, i) => rest[i].copy(b.quaternion));
      if (state === 'idle') {
        const look = Math.max(0, Math.sin(elapsed * 1.5 - 2.4));
        head.rotateY(0.24 * look * look);
        head.rotateX(0.04 * Math.sin(elapsed * 2.8));
        head.rotateZ(style.twist * 0.4 * Math.sin(elapsed * 1.6));
      } else if (state === 'run') {
        const swing = Math.sin(phase * Math.PI * 2);
        const dip = style.lean + landing * 0.7;
        spine.rotateX(dip);
        spine.rotateY(swing * style.twist);
        head.rotateY(-swing * style.twist * 0.65);
        head.rotateX(-dip * 0.7);
        left.rotateX(style.lift * swing);
        right.rotateX(-style.lift * swing);
        // Subtle lateral thigh movement follows each hip drive.
        const drive = style.twist * (0.14 + 0.08 * Math.cos(phase * Math.PI * 4));
        left.rotateZ(-drive * (1 + swing));
        right.rotateZ(drive * (1 - swing));
        spine.rotateZ(style.lift * 0.18 * swing);
      } else if (state === 'jump') {
        const tuck = Math.sin(Math.PI * Math.min(1, elapsed / 0.77));
        spine.rotateX(tuck * style.lift);
        left.rotateX(-tuck * style.lift);
        right.rotateX(tuck * style.lift * 0.6);
        head.rotateX(-tuck * 0.12);
      } else {
        const lean = Math.sin(Math.PI * Math.min(1, elapsed / 0.62));
        spine.rotateZ(lean * (0.1 + style.twist));
        head.rotateZ(-lean * style.twist);
        head.rotateX(lean * 0.14);
      }
    },
  };
}

// Reuse the same instanced mesh on all devices. u is the position in a closed loop.
export function placeSpark(pose, shape, u, t, burst) {
  const a = u * Math.PI * 2;
  const spin = a + t * 3.6;
  const r = 0.6 + burst * 0.35;
  const c = Math.cos(spin), s = Math.sin(spin);
  let x = c * r, y = 0.48 + Math.sin(spin * 2) * 0.22, z = s * r;
  let stretch = 1;
  if (burst > 0) {
    switch (shape) {
      case 'sun': y = 1 + Math.sin(a) * r; x = Math.cos(a) * r; z = 0.18; break;
      case 'spiral': y = 0.15 + u * 1.8; break;
      case 'wave': x = (u - 0.5) * 2.6; z = Math.cos(spin); y += 0.3; break;
      case 'beads': y = 1 + s * 0.7; z = s * 0.48; break;
      case 'petals': y = 0.9 + Math.cos(a * 5 + t * 4) * 0.55; break;
      case 'compass': x = Math.cos(a) * r; z = Math.sin(a) * r; y = 0.16; stretch = 2; break;
      case 'diamond': x = c * Math.abs(c); y = 1 + s * Math.abs(s); z = 0.2; break;
      case 'stars': y = 0.1 + ((u * 7 + t) % 1) * 2; z += u * 1.6; break;
      case 'twins': x = (u < 0.5 ? -0.65 : 0.65) + Math.cos(2 * spin) * 0.4; y = 1 + Math.sin(2 * spin) * 0.4; break;
      case 'streak': x = u < 0.5 ? -0.42 : 0.42; z = (u % 0.5) * 5; stretch = 6; break;
      case 'crown': x *= 0.55; z *= 0.55; y = 1.94 + 0.16 * Math.cos(a * 4); break;
    }
  }
  pose.position.set(x, y, z);
  pose.rotation.set(0, spin, a);
  pose.scale.setScalar(0.042 + 0.016 * Math.cos(spin * 3) + 0.033 * burst);
  pose.scale.z *= stretch;
}
