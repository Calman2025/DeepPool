// Original hunters. Coordinates are local to the actor, +Z faces the player.
import * as T from './assets/three.js';
import { Batch } from './geometry.js';
import { random, clamp } from './levels.js';

const tau = Math.PI * 2,
  ink = 0x110f19,
  gold = 0xe2a03c,
  silk = 0xb41519,
  pearl = 0xe8e1cb;
const sides = [-1, 1];
function part(parent, b, mat, x = 0, y = 0, z = 0) {
  const mesh = b.mesh(mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
// Irregular elliptical cross-sections model jawlines, draped hems, ears and tendrils.
function loft(b, rows, k, col, fold = 0, segments = 28) {
  const xyz = [],
    uv = [],
    idx = [];
  for (const [i, [y, w, d, z = 0, x = 0]] of rows.entries()) {
    for (let j = 0; j <= segments; j++) {
      const a = (tau * j) / segments,
        fluting = Math.cos(9 * a + 0.64 * i) * fold;
      xyz.push(
        x + w * Math.sin(a) * (1 + fluting),
        y + fold * 0.28 * Math.cos(a * 5),
        z + d * Math.cos(a) * (1 + fluting),
      );
      uv.push(j / segments, i / (rows.length - 1));
      const v = xyz.length / 3 - 1;
      if (i && j) idx.push(v - segments - 2, v - segments - 1, v, v - segments - 2, v, v - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, k, col);
}
// Model the brow ridge, eye sockets, bridge, lips and chin in head space.
// Pores and makeup use a shared atlas. The back and temples taper into the scalp.
function faceShape(batch, index) {
  const monster = index === 3,
    bride = index === 0;
  const w = monster ? 0.635 : bride ? 0.243 : 0.273;
  const h = monster ? 1.057 : 0.484;
  const x0 = monster ? 0.022 : 0.006;
  const v = [],
    uv = [],
    idx = [];
  const eye = [0.257, 0.166, 0.24, 0.19][index],
    nose = [0.587, 0.421, 0.494, 0.598][index];
  const mouth = [0.817, 0.685, 0.755, 0.72][index];
  const cols = 56,
    rows = 52;
  const hill = (x, y) => Math.exp(-x * x - y * y);
  for (let i = 0; i <= rows; i++) {
    const t = (i / rows) * 1.52 - 0.42;
    const z = monster ? 0.071 : 0.049;
    const jaw = Math.max(0.002, 1 - Math.pow(Math.max(0, (t - 0.32) / 0.78), bride ? 2.21 : 3.21));
    const width = Math.sqrt(
      jaw * Math.max(0.002, 1 - Math.pow(Math.max(0, (0.254 - t) / 0.68), 2.33)),
    );
    for (let j = 0; j <= cols; j++) {
      const angle = tau * (j / cols - 0.5),
        x = Math.sin(angle) * width,
        c = Math.cos(angle);
      const u = 0.5 + x * 0.518 - x0;
      const dx = Math.abs(u - 0.5 - x0);
      const socket = hill((dx - 0.243) / 0.133, (t - eye) / 0.099);
      const ridge = hill((dx - 0.24) / 0.191, (t - eye + 0.114) / 0.066);
      const bridge = hill((u - 0.5 - x0) / 0.079, (t - (eye + nose) * 0.5) / 0.228);
      const tip = hill(
        (u - 0.5 - x0) / (monster ? 0.095 : 0.121),
        (t - nose) / (monster ? 0.219 : 0.09),
      );
      const cheek = hill((dx - 0.287) / 0.189, (t - eye - 0.173) / 0.142);
      const lips = hill((u - 0.5 - x0) / 0.227, (t - mouth) / 0.068);
      const chin = hill((u - 0.5 - x0) / 0.186, (t - 0.948) / 0.095);
      const brow = monster ? 0.158 : 0.077;
      const relief =
        -0.117 * socket +
        brow * ridge +
        0.13 * bridge +
        (monster ? 0.512 : 0.234) * tip +
        0.079 * cheek +
        0.083 * lips +
        0.116 * chin;
      const y = monster ? 0.438 - h * t : 0.18 - h * t;
      const depth =
        width * c * (monster ? 0.516 : 0.237) +
        z +
        0.087 * w * Math.max(t, 0) +
        w * relief * Math.max(c, 0);
      v.push(w * x, y, depth);
      uv.push(c < 0 ? -1 : u, 1 - t);
      const k = v.length / 3 - 1;
      if (i && j) idx.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  batch.add(
    g,
    -30 - index,
    monster ? 0x4c502d : bride ? 0xc3ada7 : index === 1 ? 0xb4a9a0 : 0x453f45,
  );
}
function fingers(b, s, x, y, z, tone) {
  b.ball(x, y, z, 0.14, 0.089, 0.21, -3, tone);
  for (let j = -2; j < 3; j++) {
    const p = [x + j * 0.054, y, z + 0.07],
      a = [x + j * 0.082, y + 0.057 - Math.abs(j) * 0.051, z + 0.3 - 0.032 * j * j];
    const d = [a[0] - s * 0.024, a[1] - 0.16, a[2] + 0.085];
    b.pipe(p, a, 0.034, -3, tone, 0.027, 7);
    b.pipe(a, d, 0.027, -3, tone, 0.018, 7);
    b.pipe(d, [d[0], d[1] - 0.087, d[2] - 0.05], 0.019, -3, ink, 0.002, 6);
  }
}
function spectre(mat, bride, white) {
  const root = new T.Group(),
    body = new Batch(),
    head = new Batch(),
    arms = [],
    tresses = [];
  const cloth = bride ? silk : white ? 0xe1dfd4 : 0x181726;
  const tone = bride ? 0xe6dece : white ? 0xd8d3bd : 0x7d7680;
  const trim = bride ? gold : white ? ink : 0xc2b58a;
  const rand = random(bride ? 883 : white ? 28 : 32);
  loft(
    body,
    [
      [-0.32, 0.62, 0.48, -0.29],
      [0.26, 0.56, 0.36, -0.18],
      [0.83, 0.426, 0.31, -0.08],
      [1.27, 0.278, 0.19],
      [1.65, 0.41, 0.24],
      [1.85, 0.49, 0.18],
      [1.96, 0.12, 0.15],
    ],
    bride ? -27 : -24,
    cloth,
    0.079,
    54,
  );
  loft(
    body,
    [
      [1.14, 0.302, 0.224],
      [1.29, 0.319, 0.236],
    ],
    -24,
    trim,
  );
  body.pipe([0, 1.82, 0], [0, 2.24, 0.08], 0.144, -3, tone, 0.138);
  for (const s of sides) {
    body.rope(
      [
        [s * 0.18, 1.96, 0],
        [s * 0.25, 1.86, 0.162],
        [-s * 0.08, 1.48, 0.257],
        [-s * 0.24, 1.24, 0.177],
      ],
      0.042,
      -24,
      trim,
    );
    for (let j = 0; j < 4; j++) {
      const x = s * (0.08 + j * 0.069);
      body.rope(
        [
          [x, 1.18, 0.213],
          [x * 1.6, 0.66, 0.227],
          [x * 2, 0.04, 0.166],
        ],
        0.009,
        3,
        trim,
      );
    }
    const sleeve = new Batch();
    loft(
      sleeve,
      [
        [-1.06, 0.33, 0.32, 0.65, s * 0.25],
        [-0.64, 0.27, 0.277, 0.47, s * 0.25],
        [-0.48, 0.19, 0.21, 0.12, s * 0.23],
        [-0.13, 0.164, 0.16, 0.02, s * 0.133],
        [0.08, 0.16, 0.126],
      ],
      bride ? -27 : -24,
      cloth,
      0.093,
      38,
    );
    loft(
      sleeve,
      [
        [-1.063, 0.34, 0.329, 0.65, s * 0.25],
        [-0.982, 0.337, 0.32, 0.614, s * 0.25],
      ],
      -24,
      trim,
      0.077,
    );
    sleeve.pipe([s * 0.26, -0.95, 0.61], [s * 0.22, -1.098, 0.9], 0.088, -3, tone, 0.075);
    fingers(sleeve, s, s * 0.22, -1.092, 0.91, tone);
    arms.push(part(root, sleeve, mat, s * 0.384, 1.8, 0));
    // Hair falls in locks behind the cheeks and streams back during a pass.
    const strand = new Batch();
    for (let j = 0; j < 16; j++) {
      const len = 0.54 + rand() * 1.68,
        x = s * (0.18 + rand() * 0.113),
        z = -0.16 + 0.31 * rand();
      strand.rope(
        [
          [x * 0.64, 0.26, z],
          [x, -0.16, z + 0.07],
          [x * 1.12, -len * 0.55, z - 0.13],
          [x * 1.76, -len, z - 0.39 - rand() * 0.23],
        ],
        0.012 + rand() * 0.028,
        -24,
        ink,
      );
    }
    tresses.push(part(root, strand, mat, 0, 2.23, 0.049));
  }
  part(root, body, mat);
  head.ball(0, 0.08, -0.055, 0.291, 0.367, 0.284, -22, ink);
  faceShape(head, bride ? 0 : white ? 1 : 2);
  if (bride) {
    head.ball(0, 0.4, -0.07, 0.29, 0.26, 0.21, -24, ink);
    for (let j = -5; j <= 5; j++) {
      const a = j * 0.251,
        x = 0.338 * Math.sin(a),
        z = 0.293 * Math.cos(a),
        y = 0.24 + 0.17 * Math.cos(a);
      head.pipe([x, 0.16, z - 0.023], [x, y + 0.084, z], 0.013, 3, gold, 0.008);
      for (let i = 0; i < 6; i++) {
        const angle = (i * tau) / 6;
        head.ball(
          x + Math.sin(angle) * 0.037,
          y + Math.cos(angle) * 0.044,
          z,
          0.026,
          0.041,
          0.018,
          -24,
          j % 2 ? 0xe60c11 : gold,
          angle,
          8,
        );
      }
      head.ball(x, y, z + 0.028, 0.021, 0.028, 0.023, 4, 0xffab2b);
    }
    for (const s of sides) {
      head.pipe([s * 0.16, 0.27, 0.06], [s * 0.54, 0.5, 0.027], 0.033, 3, gold, 0.019);
      for (let i = 0; i < 5; i++) {
        const x = s * (0.294 + i * 0.047),
          h = 0.37 + i * 0.027;
        head.pipe([x, h, 0.153], [x, h - 0.38 - 0.067 * i, 0.153], 0.006, 3, gold);
        for (let j = 0; j < 6; j++)
          head.ball(x, h - j * 0.074, 0.153, 0.016, 0.02, 0.016, 3, pearl, 0, 7);
        head.pipe([x, h - 0.4, 0.15], [x, h - 0.69, 0.15], 0.015, -24, silk, 0.037);
      }
    }
  } else {
    loft(
      head,
      [
        [0.215, 0.368, 0.316],
        [0.315, 0.331, 0.289],
        [1.03, 0.236, 0.213],
        [1.091, 0.059, 0.051],
      ],
      -24,
      cloth,
      0.018,
    );
    head.pipe([0, 0.204, 0], [0, 0.254, 0], 0.381, -24, trim, 0.395, 20);
    for (let i = 0; i < 4; i++) {
      const y = 0.383 + i * 0.142;
      head.box(0, y, 0.291 - 0.015 * i, 0.096, 0.095, 0.007, -24, trim, null, 0.78);
    }
    if (white)
      loft(
        head,
        [
          [-0.618, 0.025, 0.011, 0.24],
          [-0.51, 0.058, 0.024, 0.32],
          [-0.28, 0.061, 0.021, 0.29],
          [-0.213, 0.056, 0.019, 0.259],
        ],
        -24,
        0x853c39,
      );
    const chain = new Batch();
    for (let i = 0; i < 21; i++) {
      const u = i / 20;
      chain.add(
        new T.TorusGeometry(0.074, 0.014, 6, 12)
          .scale(0.86, 1.5, 1)
          .rotateY(i % 2 ? 1.26 : 0.27)
          .translate(
            (white ? 1 : -1) * (0.27 + 0.27 * u),
            -1.07 - i * 0.074,
            1 + 0.14 * Math.sin(u * 4),
          ),
        -23,
        0x968366,
      );
    }
    arms[white ? 1 : 0].add(chain.mesh(mat));
  }
  const face = part(root, head, mat, 0, 2.26, 0.086);
  root.animate = (t, chase, dist, shock) => {
    const lift = chase ? 1 : 0;
    face.rotation.z = 0.097 * Math.sin(t * 1.5) + 0.16 * lift + 0.12 * shock;
    face.rotation.x = 0.18 + 0.16 * lift + 0.07 * Math.sin(t * 3);
    arms.forEach((a, i) => {
      const s = i * 2 - 1;
      a.rotation.x = -0.24 - 0.57 * lift + s * 0.106 * Math.sin(t * 4);
      a.rotation.z = s * (0.13 + lift * 0.91 + 0.15 * Math.sin(t * 2.8));
      tresses[i].rotation.x = 0.13 + 0.65 * lift + 0.089 * Math.sin(t * 4 + s);
    });
  };
  return root;
}
function wardens(mat) {
  const root = new T.Group(),
    pair = [spectre(mat, false, false), spectre(mat, false, true)];
  root.add(...pair);
  root.animate = (t, chase, dist, shock) => {
    pair.forEach((a, i) => {
      const s = i * 2 - 1,
        beat = Math.sin(t * 2.45 + i * 3.14);
      a.position.set(s * (0.98 + 0.18 * beat), 0.16 + 0.19 * beat, 0.28 * s + beat * 0.18);
      a.rotation.y = -s * 0.19;
      a.rotation.x = chase ? 0.24 : 0.05;
      a.animate(t + i, chase, dist, shock);
    });
  };
  return root;
}
export function sedan(mat) {
  const root = new T.Group(),
    b = new Batch(),
    curtains = [],
    charms = [];
  for (const s of sides) {
    b.pipe([s * 0.89, 0.31, -2.01], [s * 0.89, 0.31, 2.01], 0.064, -23, 0x591d0e, 0.064, 12);
    for (const end of sides) {
      b.pipe([s * 0.89, 0.31, end * 1.95], [s * 0.89, 0.31, end * 2.05], 0.077, 3, gold);
      b.pipe([s * 0.81, 0.24, end * 0.81], [s * 0.81, 2.14, end * 0.81], 0.069, -24, 0x9c1013);
      const a = new Batch();
      a.pipe([0, 0, 0], [0, -0.29, 0], 0.011, 3, gold);
      a.ball(0, -0.43, 0, 0.116, 0.17, 0.116, -29, 0xff4814);
      a.pipe([0, -0.54, 0], [0, -0.86, 0], 0.026, -24, silk, 0.055);
      charms.push(part(root, a, mat, s * 1.13, 2.46, end * 1.13));
    }
    b.box(s * 0.79, 1.22, 0, 0.072, 1.68, 1.61, -27, 0xa40c12);
    for (let i = -3; i <= 3; i++) b.box(s * 0.846, 1.53, i * 0.167, 0.033, 0.62, 0.055, 3, gold);
    for (let j = 0; j < 3; j++) b.box(s * 0.849, 1.24 + j * 0.3, 0, 0.042, 0.038, 1.47, 3, gold);
    const curtain = new Batch();
    for (let j = 0; j < 11; j++) {
      const x = s * (0.046 + j * 0.072),
        z = 0.028 * Math.cos(j * 1.87),
        h = 1.66 - 0.042 * (j % 2);
      curtain.pipe([x, 0, z], [x, -h, z], 0.066, -27, j % 2 ? silk : 0xea2015, 0.077);
      curtain.pipe([x, -h, z], [x, -h - 0.071, z], 0.075, 3, gold);
    }
    curtains.push(part(root, curtain, mat, 0, 2.13, 0.814));
  }
  b.box(0, 1.19, -0.82, 1.64, 1.8, 0.082, -27, 0x4e080e);
  for (const y of [0.19, 0.41, 2.06, 2.27]) {
    b.box(0, y, 0, 1.88, 0.213, 1.9, -24, y < 0.3 ? 0x550910 : silk);
    b.box(0, y + 0.079, 0, 1.92, 0.04, 1.94, 3, gold);
  }
  for (let i = 0; i < 9; i++) {
    const r = 2.14 - i * 0.189;
    b.box(0, 2.33 + i * 0.063, 0, r, 0.093, r, -24, i % 3 ? 0xaa0a11 : 0xca1811);
  }
  b.ball(0, 2.98, 0, 0.144, 0.19, 0.144, 3, gold);
  for (const s of sides)
    for (const e of sides)
      b.rope(
        [
          [0, 2.89, 0],
          [s * 0.92, 2.44, e * 0.92],
          [s * 1.28, 2.57, e * 1.28],
        ],
        0.041,
        3,
        gold,
      );
  part(root, b, mat);
  root.animate = (open, t) => {
    curtains.forEach((c, i) => {
      const s = i * 2 - 1;
      c.position.x = s * (open * 0.72 + 0.014 * Math.sin(t * 3));
      c.scale.x = 1 - 0.69 * open;
      c.rotation.z = s * 0.21 * open;
    });
    charms.forEach(
      (m, i) => (m.rotation.z = 0.11 * Math.sin(t * 2 + i) + open * 0.37 * Math.sin(t * 8)),
    );
  };
  return root;
}
function goblin(mat) {
  const root = new T.Group(),
    b = new Batch(),
    head = new Batch(),
    arms = [];
  const hide = 0x647039,
    dark = 0x39412a;
  loft(
    b,
    [
      [-0.74, 0.49, 0.55, -0.48],
      [0.4, 0.62, 0.51, -0.296],
      [0.69, 0.7, 0.45, -0.21],
      [1.2, 0.89, 0.52],
      [1.52, 0.81, 0.51],
      [1.91, 0.33, 0.23],
    ],
    -22,
    hide,
    0.039,
  );
  for (const s of sides) {
    b.ball(s * 0.34, 1.24, 0.42, 0.43, 0.225, 0.19, -22, hide, s * 0.18);
    b.ball(s * 0.64, 1.41, 0.125, 0.396, 0.342, 0.391, -22, hide);
    const a = new Batch();
    a.pipe([0, 0, 0], [s * 0.46, -0.64, 0.36], 0.255, -22, hide, 0.182);
    a.ball(s * 0.45, -0.61, 0.37, 0.202, 0.24, 0.212, -22, hide);
    a.pipe([s * 0.45, -0.6, 0.38], [s * 0.31, -0.59, 1.1], 0.242, -22, hide, 0.113);
    for (let i = 0; i < 3; i++)
      a.pipe(
        [s * 0.354, -0.6, 0.87 + i * 0.07],
        [s * 0.343, -0.6, 0.93 + i * 0.07],
        0.163,
        3,
        i % 2 ? 0x986339 : 0x3c2920,
      );
    fingers(a, s, s * 0.3, -0.59, 1.24, hide);
    arms.push(part(root, a, mat, s * 0.76, 1.44, 0.097));
    loft(
      head,
      [
        [-0.14, 0.19, 0.072, 0, s * 0.54],
        [0.16, 0.34, 0.109, 0.02, s * 0.69],
        [0.38, 0.246, 0.08, -0.046, s * 0.921],
        [0.66, 0.001, 0.002, -0.21, s * 1.49],
      ],
      -22,
      hide,
    );
    head.rope(
      [
        [s * 0.45, 0.099, 0.08],
        [s * 0.72, 0.29, 0.144],
        [s * 1.26, 0.543, -0.1],
      ],
      0.044,
      -22,
      dark,
    );
    head.add(new T.TorusGeometry(0.136, 0.028, 8, 18).translate(0.711 * s, -0.056, 0.018), 3, gold);
  }
  faceShape(head, 3);
  head.ball(0, 0.299, -0.159, 0.561, 0.526, 0.465, -22, hide, 0, 28);
  for (const s of sides) {
    head.pipe([s * 0.326, -0.439, 0.525], [s * 0.361, -0.16, 0.58], 0.077, -3, 0xceba93, 0.003);
  }
  const face = part(root, head, mat, 0, 1.88, 0.54);
  part(root, b, mat);
  root.animate = (t, chase, d, shock) => {
    const p = Math.sin(t * (chase ? 9 : 2));
    face.rotation.x = 0.18 + 0.09 * p - 0.25 * shock;
    face.rotation.y = Math.sin(t * 1.93) * 0.11;
    arms.forEach(
      (m, i) => (m.rotation.x = (chase ? -0.41 : 0.34) + p * (i ? 1 : -1) * (chase ? 0.68 : 0.16)),
    );
  };
  return root;
}
function alien(mat) {
  const root = new T.Group(),
    shell = new Batch(),
    tendrils = [],
    rand = random(829);
  const glaze = 0x403671,
    carapace = 0x221f45,
    acid = 0x50f5ec;
  loft(
    shell,
    [
      [-0.87, 0.41, 0.63, -0.48],
      [0.37, 0.66, 0.71, -0.28],
      [1.11, 0.89, 0.57, -0.15],
      [1.86, 0.57, 0.43, 0],
      [2.33, 0.68, 0.91, -0.34],
      [2.73, 0.44, 0.73, -0.64],
      [2.914, 0.03, 0.03, -0.82],
    ],
    -23,
    glaze,
    0.088,
    64,
  );
  for (const s of sides) {
    for (let i = 0; i < 7; i++) {
      const y = 0.59 + i * 0.173;
      shell.rope(
        [
          [s * 0.16, y - 0.2, 0.44],
          [s * 0.71, y, 0.29],
          [s * 0.88, y + 0.24, -0.18],
          [s * 0.39, y + 0.47, -0.7],
        ],
        0.094,
        -23,
        carapace,
      );
      shell.ball(s * 0.31, y - 0.045, 0.433, 0.031, 0.043, 0.011, 4, acid);
    }
    for (let i = 0; i < 4; i++) {
      shell.ball(
        s * (0.261 + i * 0.114),
        2.24 - i * 0.058,
        0.547 - i * 0.056,
        0.071,
        0.039,
        0.049,
        4,
        i === 0 ? 0xedeaff : acid,
        s * 0.37,
      );
      shell.pipe(
        [s * 0.48, 1.5 + i * 0.21, -0.23],
        [s * (1.7 - i * 0.23), 2.07 + i * 0.319, -1.13],
        0.225,
        -23,
        carapace,
        0.003,
      );
    }
  }
  shell.ball(0, 1.76, 0.541, 0.41, 0.509, 0.157, -3, 0x0a0314);
  for (let j = 0; j < 34; j++) {
    const a = (j * tau) / 34,
      x = Math.cos(a) * 0.391,
      y = Math.sin(a) * 0.46;
    shell.pipe(
      [x, 1.76 + y, 0.61],
      [x * (0.24 + 0.59 * rand()), 1.76 + y * 0.48, 0.811],
      0.036,
      -3,
      0xdbe6d2,
      0.001,
      7,
    );
  }
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1,
      a = new Batch();
    const rows = [];
    for (let j = 0; j <= 16; j++) {
      const p = j / 16,
        x = s * (p * 1.79 + 0.31 * Math.sin(p * 4)),
        z = p * 1.312,
        y = p * (1.35 - i * 0.057) - 0.61 * Math.sin(p * 4);
      rows.push([y, 0.15 * (1 - p) + 0.012, 0.146 * (1 - p) + 0.009, z, x]);
      if (j % 2 === 0) a.ball(x, y, z + 0.12 * (1 - p), 0.051, 0.04, 0.024, 4, acid);
    }
    loft(a, rows, -23, glaze, 0.06, 14);
    tendrils.push(part(root, a, mat, s * 0.56, 0.13 + i * 0.126, -0.28 + i * 0.082));
  }
  part(root, shell, mat);
  root.animate = (t, chase) => {
    tendrils.forEach((m, i) => {
      const a = t * (chase ? 7.7 : 2.3) + i * 1.72;
      m.rotation.x = 0.47 * Math.sin(a) + (chase ? 0.38 : -0.31);
      m.rotation.z = (i % 2 ? 1 : -1) * (0.33 * Math.cos(a) + 0.11 * i - 0.68);
      m.rotation.y = (i % 2 ? -1 : 1) * (0.48 * Math.cos(a * 0.53) + (chase ? 0.53 : 0));
    });
  };
  return root;
}
export const spirits = {
  goblin,
  alien,
  wardens,
  keeper: (mat) => sentinel(mat, false),
  frost: (mat) => sentinel(mat, true),
  bride: (mat) => spectre(mat, true, false),
};

// A hooded bell keeper in the nave, a crown of split ice along the polar ridge.
function sentinel(mat, frost) {
  const root = new T.Group(),
    body = new Batch(),
    mask = new Batch(),
    hands = [];
  const tone = frost ? 0x94dcef : 0x342233,
    eye = frost ? 0x76e7ff : 0xff9b31;
  const metal = frost ? 0x81bfd8 : 0x956533;
  loft(
    body,
    [
      [-0.62, 1, 0.62, -0.3],
      [0.2, 0.8, 0.61, -0.03],
      [1.02, 0.51, 0.35],
      [1.68, 0.74, 0.46],
      [1.96, 0.88, 0.438],
      [2.16, 0.44, 0.26],
    ],
    frost ? -23 : -24,
    tone,
    0.109,
    56,
  );
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = s * (0.29 + i * 0.185);
      const y = 2.14 - i * 0.078;
      if (frost)
        body.pipe(
          [x * 0.73, y - 0.54, -0.31],
          [x * 1.86, y + 1.25 - i * 0.286, -0.62],
          0.233,
          -23,
          metal,
          0.001,
          5,
        );
      else
        body.rope(
          [
            [s * 0.62, y, 0.106],
            [s * 0.33, y - 0.23, 0.47],
            [0, y - 0.48, 0.57],
          ],
          0.024,
          3,
          metal,
        );
    }
    const palm = new Batch();
    palm.pipe([0, 0, 0], [s * 0.45, -0.5, 0.46], 0.26, -24, tone, 0.305, 14);
    palm.pipe([s * 0.45, -0.5, 0.46], [s * 0.34, -0.56, 1.08], 0.31, -24, tone, 0.19, 12);
    palm.pipe([s * 0.34, -0.56, 1.04], [s * 0.34, -0.56, 1.12], 0.209, -23, metal, 0.207);
    fingers(palm, s, s * 0.37, -0.56, 1.24, frost ? 0xc0ebf3 : 0x776956);
    hands.push(part(root, palm, mat, s * 0.68, 1.84, 0.04));
    mask.ball(s * 0.157, 0.048, 0.403, 0.134, 0.049, 0.034, 4, eye, s * 0.21);
    mask.rope(
      [
        [s * 0.36, 0.121, 0.248],
        [s * 0.24, 0.221, 0.435],
        [s * 0.03, 0.16, 0.456],
      ],
      0.061,
      -23,
      metal,
    );
    for (let i = 0; i < 3; i++)
      mask.pipe(
        [s * (0.05 + i * 0.081), -0.035, 0.421 - i * 0.043],
        [s * (0.032 + i * 0.029), -0.444 + i * 0.066, 0.38],
        0.053,
        -23,
        metal,
        0.011,
        6,
      );
  }
  if (frost) {
    for (let i = -4; i <= 4; i++)
      mask.pipe(
        [i * 0.076, 0.28, 0.143],
        [i * 0.174, 1.26 - 0.11 * Math.abs(i), -0.235],
        0.122,
        -23,
        tone,
        0.001,
        5,
      );
  } else {
    mask.add(new T.TorusGeometry(0.711, 0.039, 8, 44).translate(0, 0.19, -0.26), 3, metal);
    for (let j = 0; j < 21; j++) {
      const a = (j / 20) * Math.PI;
      mask.pipe(
        [0.705 * Math.cos(a), 0.19 + 0.705 * Math.sin(a), -0.26],
        [0.864 * Math.cos(a), 0.19 + 0.864 * Math.sin(a), -0.26],
        0.027,
        3,
        metal,
        0.002,
      );
    }
    mask.pipe([0, 0.084, 0.407], [0, -0.19, 0.711], 0.12, 3, metal, 0.016, 6);
  }
  mask.ball(0, 0.089, -0.042, 0.48, 0.54, 0.433, -24, tone);
  mask.ball(0, 0, 0.148, 0.388, 0.44, 0.256, -3, ink);
  part(root, body, mat);
  const head = part(root, mask, mat, 0, 2.34, 0.21);
  root.animate = (t, chase, d, shock) => {
    head.rotation.x = 0.22 + 0.14 * Math.sin(1.86 * t) + shock * 0.21;
    head.rotation.z = 0.08 * Math.cos(t * 1.67);
    hands.forEach((m, i) => {
      const s = i ? 1 : -1;
      m.rotation.x = chase ? -0.41 + s * 0.28 * Math.sin(8 * t) : 0.24 + 0.13 * s * Math.sin(2 * t);
      m.rotation.z = s * (chase ? 0.14 : 0.41);
    });
  };
  return root;
}
