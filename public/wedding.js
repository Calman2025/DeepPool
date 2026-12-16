// Actor space faces +Z. The four panels in wedding.png are unwrapped separately.
import * as T from './assets/three.js';
import { Batch } from './geometry.js';
import { WATER_LINE } from './jump.js';
import { clamp, random } from './levels.js';
import { processionPose } from './ambush.js';

const VEIL = -34,
  SILK = -35,
  FACE = -36,
  CURTAIN = -37;
const METAL = -38,
  HAIR = -39,
  SKIN = -40,
  LACQUER = -41;
const gold = 0xe7ac53,
  brass = 0x9c5321,
  red = 0x9e1019,
  black = 0x180e17;
const sides = [-1, 1],
  tau = Math.PI * 2;
const { sin, cos, exp, abs } = Math;
const mix = (a, b, t) => a + (b - a) * t;

function attach(parent, batch, mat, x = 0, y = 0, z = 0) {
  const object = batch.mesh(mat);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

// Continuous folds and seams, with optional UVs for paired or curved panels.
function panel(b, kind, cols, rows, point, uv, tint) {
  const vertices = [],
    tex = [],
    indices = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const u = j / cols,
        v = i / rows,
        k = i * (cols + 1) + j;
      vertices.push(...point(u, v));
      tex.push(...(uv ? uv(u, v) : [u, v]));
      if (i && j) indices.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(g, kind, tint);
}

function edging(b, point, count, radius, color = gold) {
  const points = Array.from({ length: count + 1 }, (_, i) => point(i / count));
  b.rope(points, radius, METAL, color);
}

function headpiece(mat) {
  const b = new Batch();
  b.ball(0, 0.018, -0.024, 0.125, 0.174, 0.118, HAIR, black);
  // Tapered jaw, cheeks, nose tip and lip relief under the edge of the cloth.
  const width = (v) => 0.113 * Math.sqrt(1 - (1 - v) ** 2);
  panel(
    b,
    FACE,
    52,
    36,
    (u, v) => {
      const a = Math.PI * (u - 0.5),
        x = sin(a) * width(v);
      const bump = (xx, yy, sx, sy) => exp(-(((abs(x) - xx) / sx) ** 2 + ((v - yy) / sy) ** 2));
      const sculpt =
        0.023 * bump(0, 0.88, 0.016, 0.14) +
        0.008 * bump(0, 0.49, 0.036, 0.085) +
        0.009 * bump(0, 0.22, 0.041, 0.129) +
        0.012 * bump(0.058, 0.7, 0.028, 0.24);
      return [x, -0.148 + v * 0.169, 0.015 + cos(a) * (0.094 + sculpt) - 0.043 * (1 - v) ** 4];
    },
    (u, v) => [0.5 + (sin(Math.PI * (u - 0.5)) * width(v)) / 0.15, v],
  );

  // The silk wraps over the crown. The embroidered moth faces forward.
  function veil(u, v) {
    const a = u * 2 - 1,
      side = a * a;
    const hem = -0.023 - 0.012 * cos(5 * a) - 0.234 * side ** 1.63;
    const y = mix(hem, 0.218 - 0.058 * side, v);
    const pleat = 0.009 * sin(17 * a + v) * side + 0.003 * sin(8 * a - 0.9 * v);
    const z = 0.174 - 0.229 * side - 0.129 * v ** 3 + 0.021 * sin(3 * v) + pleat;
    return [a * (0.221 - 0.092 * v ** 2), y, z];
  }
  panel(b, VEIL, 52, 24, veil);
  panel(b, SILK, 36, 16, (u, v) => {
    const [w, y, z] = veil(1, v),
      a = Math.PI * u;
    return [w * cos(a), y - sin(a) * (1 - v) * 0.23, z - sin(a) * (0.19 + 0.012 * sin(a * 12))];
  });
  panel(b, SILK, 32, 10, (u, v) => {
    const [x, y, z] = veil(u, 1);
    const curve = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
    return [x, y + sin(v * Math.PI) * curve * 0.03, mix(z, -0.184 - curve * 0.19, v)];
  });
  for (const v of [0, 0.035]) edging(b, (u) => veil(u, v), 28, v ? 0.0013 : 0.0027);
  for (const s of sides) {
    edging(b, (v) => veil((s + 1) / 2, v), 10, 0.0031);
    for (let j = 0; j < 12; j++) {
      const [x, y, z] = veil(0.5 + s * (0.22 + j * 0.024), 0);
      const length = 0.011 + (j % 3 === 0 ? 0.038 : 0.016) + j * 0.003;
      b.pipe([x, y, z], [x, y - length, z], 0.0012, METAL, gold, 0.001, 5);
      b.ball(x, y - length, z, 0.0035, 0.005, 0.0035, METAL, j % 3 ? gold : 0xffe9c7, 0, 6);
    }
    // Hairpins and strings of pearls at the temples.
    const x = 0.19 * s;
    b.pipe([s * 0.12, 0.119, -0.04], [x, 0.145, -0.065], 0.005, METAL, gold, 0.003);
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      b.ball(
        x + 0.019 * sin(a),
        0.146 + 0.019 * cos(a),
        -0.053,
        0.009,
        0.019,
        0.006,
        METAL,
        0xbb782c,
        -a,
        10,
      );
    }
    b.ball(x, 0.146, -0.04, 0.009, 0.009, 0.009, LACQUER, 0x9c0909);
    for (let i = 0; i < 3; i++) {
      const q = x + s * 0.015 * i,
        end = -0.134 - 0.046 * i;
      b.pipe([x, 0.135, -0.048], [q, end, -0.04], 0.0016, METAL, gold);
      for (let j = 1; j <= 6; j++)
        b.ball(
          mix(x, q, j / 6),
          mix(0.135, end, j / 6),
          -0.045,
          0.004,
          0.006,
          0.004,
          METAL,
          0xffda94,
          0,
          6,
        );
      b.pipe([q, end, -0.04], [q, end - 0.095, -0.06], 0.004, LACQUER, red, 0.012);
    }
  }
  return b.mesh(mat);
}

function hand(mat, s) {
  const b = new Batch(),
    bone = 0xaca3a3,
    nail = 0x290e19;
  panel(
    b,
    SKIN,
    24,
    14,
    (u, v) => {
      const a = tau * u,
        palm = exp(-(((v - 0.754) / 0.274) ** 2));
      const taper = 1 - 0.44 * v ** 14;
      return [
        sin(a) * (0.024 + 0.019 * palm) * taper,
        cos(a) * (0.021 - 0.004 * palm) * taper,
        -0.052 + v * 0.143,
      ];
    },
    null,
    bone,
  );
  for (let j = 0; j < 5; j++) {
    const thumb = j === 0,
      d = j - 2.4,
      len = [0.058, 0.091, 0.098, 0.092, 0.073][j];
    const base = [s * d * 0.016, 0, thumb ? 0.035 : 0.075];
    const joint = [s * d * 0.026, thumb ? -0.018 : 0.012 + 0.008 * cos(j), base[2] + len * 0.49];
    const tip = [s * d * 0.035, -0.028 - 0.008 * cos(j * 3), base[2] + len * 0.97];
    b.ball(...base, 0.0102, 0.0112, 0.015, SKIN, bone, 0, 10);
    b.pipe(base, joint, 0.0096, SKIN, bone, 0.008, 12);
    b.ball(...joint, 0.0086, 0.0086, 0.009, SKIN, bone, 0, 8);
    b.pipe(joint, tip, 0.0085, SKIN, 0x92828a, 0.0059, 12);
    b.pipe(
      tip,
      [tip[0] - s * 0.008, tip[1] - 0.043, tip[2] + 0.016],
      0.0062,
      LACQUER,
      nail,
      0.0006,
      10,
    );
  }
  for (let i = 0; i < 17; i++) {
    const a = (i * tau) / 17;
    b.ball(
      0.027 * cos(a),
      0.027 * sin(a),
      -0.018,
      0.0052,
      0.0052,
      0.0052,
      METAL,
      i % 3 ? brass : gold,
      0,
      8,
    );
  }
  return b.mesh(mat);
}

function sleeve(mat, s) {
  const b = new Batch();
  function shape(u, v) {
    const a = tau * u,
      r = 1 + 0.052 * sin(a * 8 + v);
    const h = 0.081 + 0.136 * v ** 2;
    return [
      s * 0.067 * sin(v * 2) + (0.083 + v * 0.065) * r * sin(a),
      -0.096 * sin(v * 2.8) - 0.143 * v * v + h * r * cos(a),
      -0.068 + 0.486 * v - 0.059 * v * (1 - cos(a)),
    ];
  }
  panel(b, SILK, 44, 12, shape);
  for (const v of [1, 0.951, 0.88])
    edging(b, (u) => shape(u, v), 28, v === 1 ? 0.0047 : 0.0021, v === 1 ? 0xc99a54 : brass);
  panel(
    b,
    SILK,
    44,
    9,
    (u, v) => {
      const [x, y, z] = shape(u, 1);
      return [mix(x, s * 0.066, v), mix(y, -0.105, v), z - 0.189 * v];
    },
    null,
    0x492331,
  );
  // Keep the inner cuff aligned with the sleeve as the fingers curl.
  b.pipe(
    [s * 0.068, -0.132, 0.204],
    [s * 0.06, -0.071, 0.414],
    0.056,
    LACQUER,
    0x46081a,
    0.036,
    20,
  );
  for (const z of [0.405, 0.382])
    b.add(
      new T.TorusGeometry(0.038, 0.002, 6, 24)
        .rotateX(-0.25)
        .translate(s * 0.06, -0.071 + (z - 0.414) * 0.29, z),
      METAL,
      brass,
    );
  const arm = b.mesh(mat),
    fingers = hand(mat, s);
  fingers.position.set(s * 0.06, -0.074, 0.444);
  arm.add(fingers);
  arm.fingers = fingers;
  return arm;
}

export function bride(mat) {
  const root = new T.Group(),
    b = new Batch(),
    head = headpiece(mat);
  const arms = [],
    hair = [],
    rand = random(1721);
  // Bell skirt, fitted waist and overlapping lapels. The origin is at eye level.
  function robe(u, v) {
    const a = tau * (u - 0.5),
      flare = (1 - v) ** 2;
    const fold = 1 + (0.038 + flare * 0.067) * cos(14 * a + v);
    const w = 0.132 + 0.27 * flare + 0.081 * exp(-(((v - 0.94) / 0.084) ** 2));
    return [
      w * fold * sin(a),
      -1.59 + v * 1.405 + 0.044 * flare * cos(7 * a),
      (0.119 + 0.188 * flare) * fold * cos(a) - 0.25 * flare,
    ];
  }
  panel(b, SILK, 80, 26, robe, (u, v) => [u, v]);
  for (const v of [0.018, 0.043, 0.7, 0.775]) edging(b, (u) => robe(u, v), 32, 0.005);
  panel(
    b,
    LACQUER,
    48,
    4,
    (u, v) => {
      const [x, y, z] = robe(u, 0.7 + 0.071 * v);
      return [x * 1.07, y, z * 1.11];
    },
    null,
    0x550711,
  );
  b.pipe([0, -0.29, 0], [0, -0.074, 0], 0.079, SKIN, 0xc9b5aa, 0.059);
  b.ball(0, -0.214, 0, 0.194, 0.073, 0.124, SILK, 0xe3c4ad);
  for (const s of sides) {
    const edge = [
      [s * 0.105, -0.148, 0.016],
      [s * 0.103, -0.219, 0.111],
      [-s * 0.039, -0.36, 0.14],
      [-s * 0.142, -0.52, 0.075],
    ];
    b.rope(edge, 0.024, LACQUER, 0x63090f);
    b.rope(
      edge.map(([x, y, z]) => [x, y, z + 0.021]),
      0.004,
      METAL,
      gold,
    );
    for (let i = 0; i < 4; i++) {
      const x = s * (0.018 + 0.025 * i);
      b.rope(
        [
          [x, -0.573, 0.132],
          [x * 1.72, -0.96, 0.141],
          [x * 2.56, -1.48, 0.09],
        ],
        0.003,
        METAL,
        brass,
      );
    }
    const locks = new Batch();
    for (let j = 0; j < 19; j++) {
      const x = s * (0.075 + rand() * 0.081),
        len = 0.41 + rand() * 0.98;
      const z = 0.076 - 0.173 * rand();
      const points = [
        [x * 0.59, -0.015, z - 0.053],
        [x, -0.118, z],
        [x * 1.43, -len * 0.48, z - 0.081],
        [x * 2.2, -len * 0.85, z - 0.18],
        [x * 2.47, -len, z - 0.29 - rand() * 0.2],
      ];
      locks.rope(points, 0.003 + rand() * 0.009, HAIR, j % 3 ? black : 0x28141c);
    }
    hair.push(attach(root, locks, mat));
    const arm = sleeve(mat, s);
    arm.position.set(s * 0.177, -0.236, 0);
    arms.push(arm);
  }
  b.ball(0, -0.551, 0.13, 0.049, 0.049, 0.019, METAL, gold);
  b.ball(0, -0.551, 0.148, 0.023, 0.028, 0.012, LACQUER, red);
  const body = attach(root, b, mat);
  body.add(...arms);
  root.add(head);
  root.animate = (t, flight) => {
    const lunge = +flight;
    body.rotation.x = 0.096 + 0.87 * lunge;
    head.rotation.set(
      0.2 - 0.234 * lunge,
      0.07 * sin(t * 2.1),
      -0.12 + 0.31 * lunge + 0.04 * sin(t * 3),
    );
    for (const [i, s] of sides.entries()) {
      const reach = clamp(lunge * 1.46 + s * 0.16, 0, 1);
      const arm = arms[i];
      arm.rotation.set(
        0.94 - reach * 0.98 - body.rotation.x + s * (0.24 * reach - 0.08),
        s * (0.12 * reach - 0.12),
        s * (0.13 + 0.44 * reach + 0.058 * sin(5 * t + s)),
        'YXZ',
      );
      arm.fingers.rotation.x = -0.15 + 0.38 * reach + s * 0.11;
      arm.fingers.rotation.z = s * (0.52 - 0.17 * reach);
      hair[i].rotation.x = 0.11 + 0.84 * lunge + 0.056 * sin(t * 4 + s);
      hair[i].rotation.z = s * (0.038 + 0.22 * lunge + 0.03 * cos(5 * t + s));
    }
  };
  return root;
}

function lantern(mat) {
  const b = new Batch();
  b.pipe([0, 0, 0], [0, -0.165, 0], 0.007, METAL, gold);
  b.ball(0, -0.263, 0, 0.103, 0.143, 0.103, -29, 0xff4512, 0, 20);
  for (const y of [-0.134, -0.397]) {
    b.pipe([0, y, 0], [0, y - 0.023, 0], 0.064, METAL, brass, 0.061);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    const x = 0.104 * sin(a),
      z = 0.104 * cos(a);
    b.rope(
      [
        [x * 0.5, -0.144, z * 0.5],
        [x, -0.263, z],
        [x * 0.5, -0.399, z * 0.5],
      ],
      0.003,
      METAL,
      brass,
    );
  }
  b.ball(0, -0.444, 0, 0.025, 0.034, 0.025, METAL, gold);
  b.pipe([0, -0.475, 0], [0, -0.68, 0], 0.015, LACQUER, red, 0.046);
  return b.mesh(mat);
}

export function sedan(mat) {
  const root = new T.Group(),
    b = new Batch();
  const curtains = [],
    lamps = [];
  // Gilt rails, deep recessed cabin and brocade side windows.
  for (const s of sides) {
    b.pipe([s * 0.783, 0.39, -1.81], [s * 0.783, 0.39, 1.81], 0.044, LACQUER, 0x481413, 0.044, 14);
    for (const e of sides) {
      b.pipe(
        [s * 0.783, 0.39, 1.72 * e],
        [s * 0.783, 0.39, 1.83 * e],
        0.049,
        METAL,
        gold,
        0.051,
        12,
      );
      b.ball(s * 0.783, 0.39, 1.834 * e, 0.052, 0.052, 0.058, METAL, brass);
      const x = s * 0.674,
        z = e * 0.695;
      b.pipe([x, 0.24, z], [x, 1.916, z], 0.061, LACQUER, red, 0.061, 12);
      for (const y of [0.34, 0.452, 1.727, 1.798])
        b.pipe([x, y, z], [x, y + 0.039, z], 0.067, METAL, gold, 0.069, 12);
      const lamp = lantern(mat);
      lamp.position.set(s * 1.026, 2.244, e * 1.026);
      root.add(lamp);
      lamps.push(lamp);
    }
    b.box(s * 0.658, 1.086, 0, 0.04, 1.48, 1.356, SILK, 0xffffff, [1, 1]);
    for (let j = -3; j <= 3; j++) {
      b.box(s * 0.689, 1.253, j * 0.161, 0.031, 0.726, 0.024, METAL, brass);
    }
    for (const y of [0.886, 1.071, 1.429, 1.611])
      b.box(s * 0.689, y, 0, 0.038, 0.026, 1.3, METAL, gold);

    // Shared centre UV keeps the double-happiness motif intact until the split.
    const c = new Batch();
    function fold(u, v) {
      return [
        s * (0.659 * u - 0.002),
        0.346 + 1.501 * v + 0.014 * cos(u * 26) * (1 - v),
        0.709 + (0.042 * cos(25 * u) + 0.015 * sin(43 * u + v)) * (1.0 - 0.25 * v),
      ];
    }
    panel(c, CURTAIN, 40, 12, fold, (u, v) => [0.5 + s * 0.5 * u, v]);
    for (const v of [0.008, 0.029]) edging(c, (u) => fold(u, v), 16, 0.006);
    for (let i = 0; i < 19; i++) {
      const [x, y, z] = fold((i + 0.5) / 19, 0);
      c.pipe([x, y, z], [x, y - 0.047, z], 0.005, METAL, gold, 0.009, 5);
    }
    curtains.push(attach(root, c, mat));
  }
  b.box(0, 1.08, -0.694, 1.36, 1.57, 0.051, SILK, 0x310d11, [1, 1]);
  b.box(0, 1.78, 0, 1.24, 0.04, 1.35, SILK, 0x300b16, [1, 1]);
  b.box(0, 0.348, 0, 1.33, 0.02, 1.37, SILK, 0x510b21, [1, 1]);
  b.box(0, 0.162, 0, 1.485, 0.31, 1.54, LACQUER, 0x530815);
  for (const y of [0.082, 0.277, 1.835, 1.991]) {
    b.box(0, y, 0, 1.585, 0.086, 1.616, LACQUER, red);
    b.box(0, y + 0.028, 0, 1.607, 0.023, 1.637, METAL, gold);
  }
  b.box(0, 1.919, 0, 1.49, 0.155, 1.52, SILK, 0xffffff, [1, 0.2]);
  b.ball(0, 1.924, 0.784, 0.112, 0.105, 0.039, METAL, brass);
  b.ball(0, 1.924, 0.809, 0.062, 0.064, 0.023, LACQUER, red);

  // Swept ridges rise at the four corners. Each pitched face has a scalloped valance.
  for (let face = 0; face < 4; face++) {
    const angle = (face * Math.PI) / 2;
    function roof(u, v) {
      const a = 2 * u - 1,
        w = mix(1.05, 0.073, v);
      const y =
        2.005 + 0.245 * a ** 4 * (1 - v) ** 2 + 0.63 * v ** 1.8 + 0.013 * cos(a * 33) * (1 - v);
      return [w * (a * cos(angle) + sin(angle)), y, w * (cos(angle) - a * sin(angle))];
    }
    panel(b, SILK, 36, 13, roof);
    edging(b, (v) => roof(0, v), 16, 0.028);
    edging(b, (u) => roof(u, 0), 32, 0.022);
    for (let i = 1; i < 8; i++) edging(b, (v) => roof(i / 8, v), 9, 0.008, brass);
    const scallop = (u, v) => {
      const [x, y, z] = roof(u, 0);
      return [x, y - (0.14 + 0.041 * sin(4 * Math.PI * u) ** 2) * (1 - v), z];
    };
    panel(b, SILK, 48, 3, scallop, (u, v) => [u, v * 0.164]);
    edging(b, (u) => scallop(u, 0), 32, 0.0075);
    for (let i = 0; i < 32; i++) {
      const [x, y, z] = scallop((i + 0.5) / 32, 0);
      b.pipe([x, y, z], [x, y - 0.089, z], 0.006, METAL, gold, 0.009, 5);
    }
  }
  b.ball(0, 2.631, 0, 0.154, 0.058, 0.154, METAL, brass);
  b.ball(0, 2.721, 0, 0.088, 0.114, 0.088, METAL, gold);
  b.pipe([0, 2.78, 0], [0, 2.934, 0], 0.051, METAL, gold, 0.006);
  attach(root, b, mat);
  root.animate = (open, t) => {
    for (const [i, c] of curtains.entries()) {
      c.position.x = sides[i] * open * 0.556;
      c.scale.x = 1 - 0.81 * open;
      c.rotation.z = sides[i] * open * 0.048;
    }
    lamps.forEach((lamp, i) => {
      lamp.rotation.z = 0.116 * sin(t * 3.7 + i) + open * 0.23 * cos(t * 7 + i);
      lamp.rotation.x = 0.166 + 0.097 * sin(t * 3 + i);
    });
  };
  return root;
}

export function drawProcession(chair, ghost, h, target, t, dt, wake) {
  const { surface, open, flight } = processionPose(h, t);
  chair.visible = surface > 0.001;
  ghost.visible = !!(
    target?.wet &&
    !target.down &&
    target.floor === null &&
    (h.mode === 'open' || h.mode === 'strike') &&
    open > 0.26
  );
  const smooth = h.mode === 'chase' && chair.lastTarget === h.target ? 1 - exp(-dt * 27) : 1;
  chair.lastTarget = h.target;
  const y = (surface - 1) * 3.12 + 0.016 + 0.033 * sin(t * 3.6);
  chair.position.set(mix(chair.position.x, h.x, smooth), y, mix(chair.position.z, -h.z, smooth));
  chair.rotation.set(0.013 * cos(t * 2.7), h.yaw ?? 0, 0.022 * sin(t * 2.8), 'YXZ');
  // Hide the legacy monster-shaped shadow as well as the hull at rest.
  if (!chair.visible) {
    wake.set(1000, 1000, 0);
    return;
  }
  wake.set(chair.position.x, chair.position.z, surface);
  chair.animate(open, t);
  if (!ghost.visible) return;
  const dx = target.x - h.x,
    dz = h.z - target.z,
    dist = Math.hypot(dx, dz);
  const reach = mix(0.19, Math.max(0, dist - 0.57), flight);
  const a = Math.atan2(dx, dz);
  // The head stays clear of the first-person camera. The dress trails behind it.
  const head = mix(y + 1.227, 0.59 + Math.max(0, target.y - WATER_LINE) * 0.62, flight);
  ghost.position.set(
    h.x + sin(a) * reach,
    head - 0.089 * sin(flight * Math.PI),
    -h.z + cos(a) * reach,
  );
  ghost.rotation.y = a;
  ghost.animate(t, flight);
}
