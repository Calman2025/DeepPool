import * as T from './assets/three.js';
import { landscape } from './scenery.js';
import { rgb } from './materials.js';
import { DOOR, THRESHOLD, STEPS, TREAD, DROP } from './exit.js';
import { random, pad, clamp, DECK } from './levels.js';
const PI = Math.PI;
export const V = (...a) => new T.Vector3(...a);
const UP = V(0, 1, 0);
export class Batch {
  constructor() {
    this.parts = [];
  }
  add(g, k, color = 0xffffff, uv = [1, 1], off = [0, 0]) {
    this.parts.push({ g, k, tint: rgb(color), uv, off });
    return this;
  }
  box(x, y, z, w, h, d, k = 1, color = 0xffffff, repeat = null, angle = 0) {
    const g = new T.BoxGeometry(w, h, d);
    if (!repeat) {
      const uv = g.attributes.uv,
        n = g.attributes.normal;
      const unit = k === 2 ? 3.65 : k === 3 ? 2 : 4.7;
      for (let i = 0; i < uv.count; i++) {
        const a = Math.abs(n.getX(i)) > 0.5 ? d : w,
          b = Math.abs(n.getY(i)) > 0.5 ? d : h;
        uv.setXY(i, (uv.getX(i) * a) / unit, (uv.getY(i) * b) / unit);
      }
    }
    if (angle) g.rotateY(angle);
    return this.add(g.translate(x, y, z), k, color, repeat || [1, 1]);
  }
  pipe(a, b, r, k = 3, color = 0xaaa9a3, tip = r, steps = 10) {
    const v = V(...b).sub(V(...a));
    const g = new T.CylinderGeometry(tip, r, v.length(), steps);
    const len = v.length();
    const q = new T.Quaternion().setFromUnitVectors(UP, v.normalize());
    const mid = V(...a).lerp(V(...b), 0.5);
    return this.add(g.applyQuaternion(q).translate(...mid.toArray()), k, color, [1, len * 0.5]);
  }
  ball(x, y, z, w, h, d, k, color, roll = 0, steps = 16) {
    const g = new T.SphereGeometry(1, steps, Math.max(6, steps / 2)).scale(w, h, d);
    g.rotateZ(roll);
    g.translate(x, y, z);
    return this.add(g, k, color);
  }
  rope(points, r, k = 3, color = 0x847970) {
    const curve = new T.CatmullRomCurve3(points.map((v) => V(...v)));
    return this.add(
      new T.TubeGeometry(curve, Math.min(32, points.length * 6), r, 6),
      k,
      color,
      [5, 0.25],
    );
  }
  bake() {
    const geometry = new T.BufferGeometry();
    let total = 0,
      nidx = 0;
    for (const { g } of this.parts) {
      total += g.attributes.position.count;
      nidx += g.index?.count ?? g.attributes.position.count;
    }
    const xyz = new Float32Array(total * 3),
      norm = new Float32Array(total * 3),
      uvs = new Float32Array(total * 2),
      props = new Float32Array(total * 4),
      index = total > 65534 ? new Uint32Array(nidx) : new Uint16Array(nidx);
    let offset = 0,
      el = 0;
    for (const { g, k, tint, uv, off } of this.parts) {
      const attr = g.attributes,
        c = attr.position.count;
      xyz.set(attr.position.array, offset * 3);
      norm.set(attr.normal.array, offset * 3);
      for (let i = 0; i < c; i++) {
        const j = offset + i;
        uvs[2 * j] = attr.uv.getX(i) * uv[0] + off[0];
        uvs[2 * j + 1] = attr.uv.getY(i) * uv[1] + off[1];
        props[j * 4] = k;
        props[j * 4 + 1] = tint.x;
        props[j * 4 + 2] = tint.y;
        props[j * 4 + 3] = tint.z;
      }
      if (g.index) for (const a of g.index.array) index[el++] = a + offset;
      else for (let i = 0; i < c; i++) index[el++] = offset + i;
      offset += c;
      g.dispose();
    }
    for (const [name, a, num] of [
      ['position', xyz, 3],
      ['normal', norm, 3],
      ['surface', props, 4],
      ['uv', uvs, 2],
    ])
      geometry.setAttribute(name, new T.BufferAttribute(a, num));
    geometry.setIndex(new T.BufferAttribute(index, 1));
    this.parts = [];
    return geometry;
  }
  mesh(mat) {
    return new T.Mesh(this.bake(), mat);
  }
}
export function raft(b, l) {
  const batch = new Batch();
  const shape = new T.Shape(b.outline.map(([x, z]) => new T.Vector2(x, z)));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.171,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.011,
    bevelSegments: 2,
  });
  // Local +Z in physics points towards the exit, -Z in the world.
  g.rotateX(-PI / 2);
  g.translate(0, -0.183, 0);
  const uv = g.attributes.uv,
    pos = g.attributes.position,
    n = g.attributes.normal;
  const seed = random(812 * b.id + 57 * l.n);
  const length = clamp(b.w / 3.55, 0.32, 0.962),
    bands = clamp(b.d / 2.14, 0.15, 0.94);
  const offset = (1 - length) * (b.trap ? 0.5 : seed()),
    row = (1 - bands) * seed();
  for (let i = 0; i < uv.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    if (Math.abs(n.getY(i)) > 0.65)
      uv.setXY(i, (x / b.w + 0.5) * length + offset, (z / b.d + 0.5) * bands + row);
    else uv.setXY(i, (x + z) * 0.32 + 0.15, 0.6 + pos.getY(i) * 0.51);
  }
  batch.add(g, b.trap ? 6 : 0, [0xc7b194, 0xe4e5e2, 0xf9ddbd, 0xe4d5bb, 0xfff8f0][b.id % 5]);
  // Fit battens and nails to the true cross section instead of the bounding box.
  for (const side of [-1, 1]) {
    const x = side * b.w * (b.solo ? 0.29 : b.shape === 'beam' ? 0.41 : 0.317);
    const span = [];
    for (let j = 0; j < b.outline.length; j++) {
      const [u, v] = b.outline[j],
        [p, q] = b.outline[(j + 1) % b.outline.length];
      if (x < u !== x < p) span.push(-(v + ((q - v) * (x - u)) / (p - u)));
    }
    if (span.length < 2) continue;
    let lo = Math.min(...span) + 0.068,
      hi = Math.max(...span) - 0.068;
    const mid = (hi + lo) * 0.5,
      len = hi - lo;
    if (len < 0.21) continue;
    batch.box(x, -0.222, mid, b.solo ? 0.089 : 0.133, 0.138, len, 0, 0x998064, [0.23, 0.82]);
    if (!b.solo && (l.n % 3 === 0 || b.shape === 'beam')) {
      batch.box(x, 0.009, mid, 0.066, 0.014, len, 3, 0xc4aa87, [0.12, 0.8]);
    }
    for (const z of [lo + 0.048, hi - 0.048])
      batch.pipe([x, 0.004, z], [x, 0.027, z], 0.025, 3, 0xcbbca8, 0.031, 8);
    if (l.swamp) {
      for (let k = 0; k < 3; k++) {
        const a = seed() * 0.071;
        batch.ball(
          x + (seed() - 0.5) * 0.21,
          -0.046,
          (side < 0 ? lo : hi) + a,
          0.117 + a,
          0.06,
          0.093,
          1,
          0x687d36,
          0,
          7,
        );
      }
    }
  }
  return batch.bake();
}
export function gradient(type) {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  const g = el.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (type === 'halo') {
    grad.addColorStop(0, 'rgba(255,255,255,.96)');
    grad.addColorStop(0.08, 'rgba(255,255,255,.72)');
    grad.addColorStop(0.23, 'rgba(255,255,255,.26)');
    grad.addColorStop(0.5, 'rgba(255,255,255,.08)');
  } else {
    grad.addColorStop(0, 'white');
    grad.addColorStop(0.52, 'rgba(255,255,255,.8)');
  }
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(el);
}
export function room(scene, l, mat, halo) {
  const b = new Batch(),
    w = l.half,
    e = l.end,
    depth = e + 13,
    H = 11 + (l.n % 3),
    r = random(438 + l.n);
  const brick = l.n % 3,
    lamps = [];
  const cool = new T.Color(l.light);
  const rust = 0xa09580,
    concrete = 0xb7c2c0,
    steel = 0x888f91;
  const bright = 0xff9f50;
  const wallHeight = l.channel ? 4.1 : H;
  const chinese = ['hades', 'bamboo'].includes(l.id);
  for (const z of [3.2, -e - 3.2]) {
    const bank = z > 0 ? 6.4 : THRESHOLD;
    b.box(0, -0.24, (Math.sign(z) * bank) / 2 - (z > 0 ? 0 : e), w * 2 + 3, 1.1, bank, 2, 0xb1bfbb);
    const dir = z > 0 ? 1 : -1,
      edge = z > 0 ? 0 : -e;
    b.box(0, 0.312, edge + dir * 0.12, w * 2, 0.012, 0.24, 2, 0xf9eedb);
    for (const i of [-1, 1]) {
      b.box(i * w * 0.5, 0.321, edge + dir * 0.32, w, 0.015, 0.055, -1, 0xc08b40);
      b.box(i * w * 0.5, 0.312, edge + dir * 0.57, w, 0.01, 0.21, 3, 0x696d69);
    }
    for (let x = -w; x < w; x += 0.135)
      b.box(x, 0.322, edge + dir * 0.57, 0.04, 0.01, 0.21, -1, 0x242225);
    for (let x = -w + 1.55; x < w; x += 3.9) {
      b.box(x, 0.319, edge + dir * 2.87, 0.092, 0.018, 4.28, 2, 0x3e6661);
    }
    if (z > 0) {
      if (!l.channel) b.box(0, H * 0.5, z + 3.25, w * 2 + 2, H, 0.5, 1, concrete);
    } else {
      for (const side of [-1, 1])
        b.box(
          side * (1.74 + w / 2),
          wallHeight / 2,
          -e - DOOR - 0.32,
          w,
          wallHeight,
          0.47,
          1,
          concrete,
        );
      b.box(
        0,
        (wallHeight + 3.88) / 2,
        -e - DOOR - 0.32,
        3.48,
        wallHeight - 3.88,
        0.47,
        1,
        concrete,
      );
    }
  }
  let signals = [];
  if (l.channel) signals = landscape(scene, l, b, mat, lamps, r);
  else industrial();
  function industrial() {
    b.box(0, H, -e / 2, w * 2 + 1, 0.45, depth, 1, 0x6a7579);
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1,
        x = side * w;
      b.box(x + side * 0.9, H / 2, -e / 2, 0.7, H, depth, 1, concrete);
      b.box(x + side * 0.5, 1.1, -e / 2, 1, 3.1, depth, 2, brick === 2 ? 0x9aacbc : 0xb9c6ba);
      b.box(x + side * 0.45, 2.18, -e / 2, 1.01, 0.25, depth, 2, 0x2f5755);
      b.box(x + side * 0.4, 2.62, -e / 2, 1.34, 0.18, depth, 1, 0x899c9a);
      for (let y of [3.2, 3.72])
        b.pipe([x - 0.16 * side, y, 5], [x - 0.16 * side, y, -e - 6], 0.051, 3, rust);
      for (let z = 4.5; z > -e - 6; z -= 2.2)
        b.pipe([x - 0.16 * side, 2.62, z], [x - 0.16 * side, 3.77, z], 0.056, 3, rust);
      for (let j = 0; j < 3; j++) {
        const xx = side * (w - 3 - j * 0.68),
          y = H - 1.8 - j * 0.27;
        const radius = [0.42, 0.21, 0.24][j];
        b.pipe([xx, y, 6], [xx, y, -e - 6], radius, 3, j === 0 ? 0xa19380 : steel, radius, 16);
        for (let z = 4; z > -e - 6; z -= 4.5)
          b.pipe([xx, y, z], [xx, y, z - 0.13], radius + 0.059, 3, 0xb3aaa1);
      }
      for (let z = 5.5; z > -e - 5; z -= 8) {
        b.box(x - side * 0.67, H * 0.5, z, 1.47, H, 1.45, 1, concrete);
        b.box(x - side * 0.67, 0.72, z, 1.63, 1.85, 1.66, 2, 0x75888a);
        b.box(x - side * 0.67, 1.34, z, 1.65, 0.2, 1.69, 3, 0xc29067);
        for (let y of [4.37, 6.22, H - 1.4])
          b.box(x - side * 0.67, y, z, 1.53, 0.19, 1.53, 3, 0x787674);
        const lx = x - side * 1.5;
        b.box(lx, 2.95, z, 0.19, 0.51, 0.41, 3, steel);
        b.box(lx - side * 0.13, 2.95, z, 0.12, 0.34, 0.24, 4, bright);
        lamps.push([lx - side * 0.28, 2.95, z, 2.85, 0xff7d35]);
        b.pipe(
          [x - side * 1.25, H - 4, z],
          [x - side * 4.6, H - 0.7, z],
          0.25,
          1,
          concrete,
          0.25,
          5,
        );
        if (i === 0) b.box(0, H - 0.69, z, w * 2, 1.15, 0.76, 1, concrete);
        for (let j = 0; j < 2; j++) {
          const start = x - side * (1.63 + r());
          b.rope(
            [
              [start, H - 1, z],
              [start + side * r(), H - (3 + r() * 4), z - 3.7],
              [start, H - 1, z - 8],
            ],
            0.021 + r() * 0.038,
            3,
            0x444744,
          );
        }
        if (z < 3 && z > -e) {
          const px = x - side * 0.52;
          for (let f of [-0.38, 0.38])
            b.rope(
              [
                [px, 0, z - 3 + f],
                [px, 2.82, z - 3 + f],
                [px + side * 0.3, 3.1, z - 3 + f],
                [x, 2.72, z - 3 + f],
              ],
              0.044,
              3,
              0xd1d3cc,
            );
          for (let j = 0; j < 9; j++)
            b.pipe(
              [px, 0.28 + j * 0.29, z - 3 - 0.38],
              [px, 0.28 + j * 0.29, z - 3 + 0.38],
              0.036,
              3,
              steel,
            );
        }
        if (l.swamp) {
          for (let j = 0; j < 25; j++) {
            const a = r() * 2.5,
              x0 = lx + side * (r() - 0.3),
              zz = z + r() * 1.5;
            b.rope(
              [
                [x0, 6, zz],
                [x0 - side * a * 0.6, 4, zz + 1],
                [x0 - side * a, 1.5 - r() * 2, zz],
              ],
              0.04 * r() + 0.012,
              1,
              0x667a3e,
            );
          }
        }
      }
    }
    // Overhead light wells and service trusses
    for (let z = -4; z > -e - 6; z -= 14) {
      const top = H - 1.42;
      b.box(0, top, z, 6.24, 0.2, 3.36, 4, l.light);
      for (let x = -3.2; x <= 3.3; x += 0.41) b.box(x, top - 0.16, z, 0.1, 0.14, 3.5, 3, 0x474c49);
      for (let k = -1.7; k < 1.8; k += 0.43)
        b.box(0, top - 0.2, z + k, 6.5, 0.14, 0.1, 3, 0x555d5d);
      lamps.push([0, top - 0.38, z, 11, l.light]);
      for (let side of [-1, 1]) {
        const x = side * 7.8;
        b.box(x, H - 2.2, z, 1.08, 1.28, depth * 0.04, 1, 0x797f7a);
        b.rope(
          [
            [x, H - 2.4, z],
            [x * 0.6, H - 4.7, z - 0.6],
            [0, H - 2.35, z - 0.7],
          ],
          0.05,
          3,
          0x443f3c,
        );
        if (l.original % 2 === 0) b.pipe([x, 5.4, z], [x, H, z], 0.39, 3, 0x655951);
        for (const y of [7.25, 7.58])
          b.pipe([side * 10, y, z], [side * 10, y, z - 13.98], 0.075, 3, rust);
        b.box(side * 9, 7.1, z - 0.8, 2.13, 0.1, 0.36, 4, l.light);
        lamps.push([side * 9, 7, z - 0.8, 3.8, l.light]);
      }
    }
    // Stage-specific silhouettes stay above the jump envelope.
    for (let z = -3.5; z > -e; z -= 10.5) {
      for (const side of [-1, 1]) {
        const wall = side * (w - 1.4);
        if ([2, 3, 8].includes(l.original)) {
          const x = wall - side * 0.82,
            y = 5.45;
          b.pipe([x, y, z + 2.82], [x, y, z - 2.82], 1.23, 3, 0xa28568, 1.23, 20);
          for (const off of [-2.8, 2.8]) {
            b.ball(x, y, z + off, 1.2, 1.21, 0.47, 3, 0x907a64, 0, 18);
            b.pipe([x, y, z + off], [x, y, z + off + 0.14], 1.31, 3, steel, 1.31, 22);
          }
          b.rope(
            [
              [x, y, z],
              [x - side * 1.7, y, z],
              [x - side * 2.16, 6.35, z],
              [x - side * 2.16, H, z],
            ],
            0.23,
            3,
            rust,
          );
          for (const dz of [-1.64, 1.64]) {
            b.pipe([x, y, z + dz], [x, y, z + dz + 0.17], 1.27, 3, steel, 1.27, 20);
            b.box(x, 4.25, z + dz, 3.2, 0.18, 0.38, 3);
          }
          if (l.original === 8)
            for (let i = 0; i < 5; i++)
              b.pipe(
                [x - side * 1.29, y - 0.3, z - 1 + 0.36 * i],
                [x - side * 1.29, y + 0.3, z - 1 + 0.36 * i],
                0.042,
                4,
                0xff4822,
              );
        }
        if ([4, 5, 9].includes(l.original)) {
          const a = side * 1.48;
          b.rope(
            [
              [wall, H - 1, z],
              [wall * 0.67, 6, z],
              [wall * 0.31, 5, z],
              [a, 5.2, z],
            ],
            0.21,
            3,
            0x967b64,
          );
          b.box(wall * 0.52, 5.12, z, Math.abs(wall) - 3.2, 0.24, 2.16, 3, 0xa4b4b8);
          for (let off of [-1, 1]) {
            b.pipe([wall, 6.34, z + off], [a, 6.34, z + off], 0.051, 3, steel);
            for (let j = 2; j < 16; j += 1.65)
              b.pipe([side * j, 5.17, z + off], [side * j, 6.34, z + off], 0.036, 3, steel);
          }
          for (const x of [wall, side * 3.45]) b.pipe([x, 5.12, z], [x, H, z], 0.067, 3, steel);
          b.box(a * 1.4, 5.14, z + 1.16, 0.22, 0.22, 0.12, 4, 0xff7043);
          lamps.push([a * 1.4, 5.14, z + 1.32, 1.35, 0xff692a]);
        }
        if (l.swamp) {
          // Sagging overhead roots and fibrous hanging moss.
          for (let i = 0; i < 5; i++) {
            const xx = side * (1 + r() * 12),
              endY = 3.75 + 4 * r(),
              sz = z + i * 1.6;
            b.rope(
              [
                [wall, H - 1, sz],
                [xx * 1.25, 8, sz - 0.64],
                [xx, endY + 1, sz - 0.43],
                [xx + 0.35, endY, sz],
              ],
              0.06 + r() * 0.11,
              1,
              0x635236,
            );
            for (let j = 0; j < 5; j++) {
              const offset = r() * 0.54;
              b.rope(
                [
                  [xx, endY + 1.13, sz],
                  [xx + offset, endY + 0.68, sz + 0.36],
                  [xx + offset - 0.2, endY - r() * 0.22, sz + 0.35],
                ],
                0.012 + r() * 0.032,
                1,
                0x779339,
              );
            }
          }
          for (let i = 0; i < 14; i++) {
            const x = wall - side * r() * 0.45,
              y = 0.6 + 1.25 * r(),
              zk = z - r() * 3;
            b.pipe([x, 0, zk], [x + r() * 0.45, y, zk + r() * 0.4], 0.033, 1, 0x85974c, 0.004, 4);
          }
        }
      }
    }
  }
  // Two sliding steel leaves and an open passage through the back wall.
  const doors = [-1, 1].map((side) => {
    const leaf = new Batch();
    leaf.box(0, 0, 0, 1.74, 3.54, 0.16, chinese ? 0 : 3, chinese ? 0xba3321 : 0x505c5e);
    for (const y of [-0.79, 0.79]) {
      leaf.box(0, y, 0.085, 1.38, 1.28, 0.04, 3, 0x283b40);
      leaf.box(0, y, 0.111, 1.23, 1.13, 0.025, chinese ? 0 : 1, chinese ? 0x981e13 : 0x4a5955);
      for (const h of [-0.67, 0.67]) {
        for (const v of [-0.61, 0.61]) leaf.ball(h, y + v, 0.118, 0.035, 0.035, 0.02, 3, steel);
      }
    }
    leaf.box(-side * 0.82, 0, 0.107, 0.04, 3.49, 0.04, 4, 0xffbf68);
    leaf.box(0, -0.03, 0.12, 1.44, 0.12, 0.04, 3, 0xca753b);
    leaf.box(-side * 0.51, -0.19, 0.17, 0.073, 0.74, 0.13, 3, steel);
    const panel = leaf.mesh(mat);
    panel.position.set(side * 0.87, DECK + 1.77, -e - DOOR);
    scene.add(panel);
    return panel;
  });
  const stairEnd = THRESHOLD + TREAD * STEPS,
    floorY = DECK - DROP * STEPS;
  b.box(0, 3.94, -e - DOOR + 0.17, 4.12, 0.28, 0.54, 3, steel);
  b.box(0, 3.81, -e - DOOR + 0.46, 3.76, 0.09, 0.06, 4, 0xffb667);
  for (let i = 0; i < STEPS; i++) {
    const y = DECK - DROP * (i + 1),
      z = -e - THRESHOLD - i * TREAD;
    b.box(0, y - 0.15, z - TREAD / 2, 3.46, 0.3, TREAD, 2, 0x829797);
    b.box(0, y + 0.003, z - TREAD + 0.042, 3.4, 0.015, 0.075, 3, 0xd4b17c);
    for (const s of [-1, 1])
      b.box(1.26 * s, y + 0.012, z - TREAD + 0.04, 0.44, 0.018, 0.055, 4, 0xffaf59);
  }
  b.box(0, floorY - 0.15, -e - stairEnd - 2.47, 3.5, 0.3, 5, 2, concrete);
  b.box(0, floorY + 2.9, -e - stairEnd - 4.67, 3.5, 6.2, 0.22, -1, 0x081217);
  b.box(0, 4, -e - THRESHOLD - 4.8, 3.6, 0.25, 9.6, 1, concrete);
  for (const side of [-1, 1]) {
    b.box(side * 1.87, 0.87, -e - THRESHOLD - 4.8, 0.32, 6.5, 9.6, 1, 0x587877);
    b.box(side * 1.92, 2.09, -e - DOOR + 0.19, 0.35, 3.55, 0.49, 3, steel);
    const rail = (i) => [side * 1.49, DECK + 0.92 - i * DROP, -e - THRESHOLD - i * TREAD];
    b.pipe(rail(0), rail(STEPS), 0.048, 3, 0xf4b256);
    for (let i = 0; i <= STEPS; i += 2) {
      const [x, y, z] = rail(i);
      b.pipe([x, y, z], [x, y - 1.15, z], 0.031, 3, steel);
    }
    for (const i of [1, 5, 9, 13]) {
      b.box(side * 1.69, 2.27 - i * DROP, -e - THRESHOLD - i * TREAD, 0.11, 0.11, 0.86, 4, l.light);
    }
  }
  for (let a of [-1, 1]) {
    b.box(a * 1.76, 2.1, -e - DOOR + 0.45, 0.1, 3.53, 0.1, 4, 0xffb868);
    lamps.push([a * 1.77, 2.6, -e - 5.29, 4.1, 0xff8b42]);
    for (let j = 0; j < (l.channel ? 0 : 3); j++) {
      b.box(a * (4.2 + j * 4.3), H * 0.5, -e - 5.85, 1.13, H, 0.51, 1, concrete);
      b.box(a * (4.2 + j * 4.3), 2.5, -e - 5.52, 0.18, 0.34, 0.17, 4, bright);
    }
  }
  scene.add(b.mesh(mat));
  const sign = document.createElement('canvas');
  sign.width = 512;
  sign.height = 128;
  const ctx = sign.getContext('2d');
  ctx.fillStyle = chinese ? '#311411' : '#0b2924';
  ctx.fillRect(0, 0, 512, 128);
  ctx.font = 'bold 75px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = chinese ? '#ffd78c' : '#afffe4';
  ctx.fillText(chinese ? '归 途' : 'EXIT   /   ' + pad(l.n), 256, 92);
  const map = new T.CanvasTexture(sign);
  map.colorSpace = T.SRGBColorSpace;
  const marker = new T.Mesh(new T.PlaneGeometry(3.1, 0.78), new T.MeshBasicMaterial({ map }));
  marker.position.set(0, 4.65, -e - 5.45);
  scene.add(marker);
  for (const [x, y, z, size, color] of lamps) {
    const lens = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color,
        depthWrite: false,
        transparent: true,
        opacity: 0.88,
        blending: T.AdditiveBlending,
      }),
    );
    lens.scale.setScalar(size);
    lens.position.set(x, y, z);
    scene.add(lens);
  }
  // Transparent diagonal shafts beneath grilles, with soft edges.
  const beamMat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { col: { value: cool }, limit: { value: l.range } },
    vertexShader: `varying vec2 v;varying float d;void main(){v=uv;vec4 a=modelViewMatrix*vec4(position,1.);d=length(a.xyz);gl_Position=projectionMatrix*a;}`,
    fragmentShader: `varying vec2 v;varying float d; uniform vec3 col;uniform float limit;
      void main(){float b=pow(sin(v.x*3.14159),2.)*v.y*(.49+.19*sin(v.x*54.)+.18*sin(v.x*111.));gl_FragColor=vec4(col,b*.22*(1.-smoothstep(0.,limit,d)));}`,
  });
  for (let z = -4; z > -e - 4; z -= 14) {
    const shaft = new T.Mesh(new T.PlaneGeometry(10, H - 1.65), beamMat);
    const pos = shaft.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++)
      pos.setX(j, pos.getX(j) * (j < 2 ? 0.7 : 1.22) + (j < 2 ? 0 : -4));
    shaft.position.set(
      l.channel ? l.channel[Math.min(l.channel.length - 1, Math.round(-z * 2))].x : 0,
      (H - 1.65) / 2,
      z,
    );
    scene.add(shaft);
  }
  const drops = new T.BufferGeometry(),
    arr = [];
  for (let i = 0; i < 1000; i++) arr.push((r() * 2 - 1) * w, r() * H, 3 - r() * (e + 6));
  drops.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
  const dust = new T.Points(
    drops,
    new T.PointsMaterial({
      color: l.light,
      size: 0.022,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  scene.add(dust);
  return { dust, doors, signals };
}
