import { spirits } from './spirits.js';
import * as T from './assets/three.js';
import { Batch } from './geometry.js';
import { companion } from './characters.js';
import { nailong } from './entities.js';
import { clamp } from './levels.js';

// Reuse the little figures' moving faces, with separate geometry and pigments.
// The hunter still uses the world's single pursuit clock and waterline.
function darken(rig, mouse) {
  rig.traverse((m) => {
    if (!m.isMesh) return;
    const a = m.geometry.getAttribute('surface');
    for (let i = 0; i < a.count; i++) {
      const k = a.getX(i);
      if (k === -17 || k === -12) a.setXYZW(i, -19, 1, 0.31, 0.065);
      else if (k === -18 && a.getZ(i) > a.getY(i)) a.setXYZW(i, k, 0.19, 0.285, 0.375);
      else if (k === -14 || k === -13) a.setXYZW(i, k, 0.47, 0.59, 0.66);
      else if (k === -15) a.setXYZW(i, k, 0.045, 0.046, 0.087);
      else if (k === -16) a.setXYZW(i, k, 0.47, 0.022, 0.041);
      else if (a.getY(i) > 0.48) a.setXYZW(i, k, 0.55, 0.034, mouse ? 0.18 : 0.075);
    }
  });
}
export function hunter(mat, kind) {
  if (spirits[kind]) return spirits[kind](mat);
  if (kind === 'dragon') return nailong(mat);
  const root = new T.Group(),
    mouse = kind === 'mouse';
  const rig = companion(mat, kind);
  root.add(rig);
  rig.scale.setScalar(mouse ? 8.9 : 6.5);
  darken(rig, mouse);
  const jaw = new Batch(),
    claws = [];
  for (const s of [-1, 1]) {
    const x = mouse ? -0.048 + s * 0.061 : s * 0.055;
    const y = mouse ? 0.108 : -0.245,
      z = mouse ? 0.25 : 0.294;
    jaw.pipe([x, y, z], [x - s * 0.009, y - 0.061, z + 0.01], 0.016, -10, 0xffe6b6, 0.001);
    // A pair of webbed hands rises in front of the swimmer during the chase.
    const arm = new Batch();
    arm.pipe([0, -1.2, -1.1], [0, 0, 0], 0.29, -2, 0x203747, 0.19);
    arm.ball(0, 0, 0, 0.31, 0.22, 0.27, -2, 0x1f3140);
    for (let j = -1; j <= 1; j++) {
      const tip = [0.29 * j, 0.27 + 0.13 * (1 - j * j), 0.32];
      arm.pipe([0.14 * j, 0, 0], tip, 0.132, -2, 0x21313b, 0.064);
      arm.pipe(tip, [j * 0.31, tip[1] - 0.11, 0.55], 0.068, -10, 0xdcd5ad, 0.001);
    }
    const hand = arm.mesh(mat);
    root.add(hand);
    claws.push(hand);
  }
  rig.head.add(jaw.mesh(mat));
  root.animate = (t, chasing, dist, shock) => {
    const near = chasing ? clamp((10 - dist) / 7, 0, 1) : 0;
    const pulse = Math.sin(t * (chasing ? 8 : 2.6));
    rig.position.y = (mouse ? -1.62 : -1.75) + 0.08 * pulse + 0.29 * near;
    rig.rotation.z = 0.046 * Math.sin(t * 1.8) + 0.09 * shock;
    rig.animate(t * (chasing ? 0.72 : 0.34), {
      state: 'idle',
      speech: near,
      mouth: 0.33 + 0.44 * near + 0.21 * pulse,
      surprise: 0.35 + 0.6 * near,
      interest: 0.3,
    });
    for (let i = 0; i < 2; i++) {
      const s = 2 * i - 1;
      claws[i].position.set(
        s * (1.62 - 0.51 * near),
        0.21 + near * 1.33 + 0.26 * s * pulse,
        1.16 + near * 0.69,
      );
      claws[i].rotation.x = 0.33 + 0.41 * s * pulse;
    }
  };
  root.animate(0, false, 0, 0);
  return root;
}
