import { crawlPose } from './motion.js';
import { doubao } from './doubao.js';
import * as T from './assets/three.js';
import { Batch } from './geometry.js';
import { diver } from './entities.js';
import { clamp } from './levels.js';
import { PALETTE, lookOf } from './looks.js';

const { sin, cos, PI, abs, max, min } = Math;
const skin = -10,
  ink = -11,
  gloss = -12;
function attach(root, part, x = 0, y = 0, z = 0) {
  root.add(part);
  part.position.set(x, y, z);
  return part;
}
function group(root, ...xyz) {
  return attach(root, new T.Group(), ...xyz);
}
function stroke(batch, path, r, color, kind = ink) {
  batch.rope(path, r, kind, color);
  for (const p of [path[0], path[path.length - 1]]) batch.ball(...p, r, r, r, kind, color, 0, 10);
}
// Smooth, continuous pear silhouettes with a flatter front-to-back profile.
function lathe(batch, profile, z, color, segments = 32, kind = skin) {
  const spline = new T.SplineCurve(profile.map(([x, y]) => new T.Vector2(x, y)));
  const points = spline.getPoints(profile.length * 3);
  batch.add(new T.LatheGeometry(points, segments).scale(1, 1, z), kind, color);
}
function blink(t) {
  const f = (t + 1.13) % 4.62;
  return 1 - 0.955 * max(Math.exp(-((f - 1.7) ** 2) * 430), Math.exp(-((f - 4.15) ** 2) * 290));
}
function kickAt(q, t) {
  return q.kick ? sin(PI * clamp((t - q.kick) / 0.29, 0, 1)) : 0;
}
function waveAt(q, t) {
  const d = q.wave ? t - q.wave : 2;
  return d < 0 ? 0 : clamp(min(7 * d, (1.55 - d) * 4), 0, 1);
}

export function peach(mat, color = 0) {
  const [_, fur, inner, blush, edge] = PALETTE[color],
    cocoa = 0x5a2b13;
  const root = new T.Group(),
    body = group(root, 0, 0.724, 0);
  const face = new Batch();
  face.ball(0, 0, 0, 0.565, 0.53, 0.493, skin, fur, 0, 52);
  stroke(
    face,
    [
      [-0.064, -0.021, 0.492],
      [-0.044, -0.05, 0.495],
      [0, -0.065, 0.495],
      [0.044, -0.05, 0.495],
      [0.064, -0.021, 0.492],
    ],
    0.011,
    cocoa,
  );
  const limbs = [];
  for (const side of [-1, 1]) {
    const ear = new Batch();
    ear.ball(side * 0.197, 0.012, 0, 0.381, 0.39, 0.14, skin, fur, 0, 36);
    ear.ball(side * 0.197, 0.012, 0.099, 0.233, 0.239, 0.062, skin, inner, 0, 34);
    ear.ball(side * 0.197, 0.012, -0.112, 0.219, 0.219, 0.039, skin, inner, 0, 26);
    const flap = attach(body, ear.mesh(mat), side * 0.322, 0.094, -0.043);
    const eye = new Batch();
    eye.ball(0, 0, 0, 0.123, 0.13, 0.048, ink, edge, 0, 32);
    eye.ball(0, 0, 0.009, 0.114, 0.12, 0.05, ink, 0xfffdf3, 0, 32);
    eye.ball(-0.018 * side, -0.026, 0.048, 0.073, 0.077, 0.037, ink, 0x522707, 0, 32);
    eye.ball(-0.018 * side, -0.012, 0.056, 0.066, 0.059, 0.032, ink, 0x3d1d0c, 0, 24);
    eye.ball(-0.018 * side - 0.041, 0.023, 0.079, 0.023, 0.025, 0.012, gloss, 0xfffffc, 0, 16);
    eye.ball(-0.018 * side + 0.029, -0.051, 0.082, 0.009, 0.009, 0.005, gloss, 0xffe8c2, 0, 12);
    const lid = attach(body, eye.mesh(mat), side * 0.193, 0.137, 0.445);
    lid.rotation.y = side * 0.24;
    lid.rotation.x = -0.16;
    const lash = new Batch();
    stroke(
      lash,
      [
        [-0.084, 0.002, 0.019],
        [0, 0.025, 0.039],
        [0.084, 0.002, 0.019],
      ],
      0.009,
      cocoa,
    );
    const closed = attach(body, lash.mesh(mat), side * 0.193, 0.137, 0.445);
    closed.rotation.copy(lid.rotation);
    const cheek = new Batch().ball(0, 0, 0, 0.111, 0.107, 0.032, skin, blush, 0, 30);
    for (let i = -1; i <= 1; i++)
      cheek.ball(0.025 * i, 0.009, 0.031, 0.006, 0.018, 0.003, ink, 0xff967b, -0.41, 10);
    const pink = attach(body, cheek.mesh(mat), side * 0.351, -0.063, 0.379);
    pink.rotation.y = side * 0.628;
    pink.rotation.x = 0.13;
    const arm = new Batch();
    arm.ball(0.005 * side, -0.064, 0.008, 0.089, 0.144, 0.085, skin, fur, -side * 0.54, 26);
    arm.ball(-side * 0.055, -0.149, 0.026, 0.092, 0.086, 0.085, skin, fur, 0, 24);
    stroke(
      arm,
      [
        [-side * 0.054, -0.09, 0.102],
        [-side * 0.041, -0.084, 0.1],
        [-side * 0.031, -0.07, 0.094],
      ],
      0.006,
      edge,
    );
    const paw = attach(body, arm.mesh(mat), side * 0.395, -0.181, 0.251);
    const foot = new Batch();
    foot.ball(0, -0.064, 0, 0.112, 0.145, 0.116, skin, fur, 0, 22);
    foot.ball(0, -0.146, 0.03, 0.127, 0.092, 0.159, skin, fur, 0, 24);
    foot.ball(0, -0.223, 0.046, 0.075, 0.018, 0.1, skin, inner, 0, 18);
    const leg = attach(root, foot.mesh(mat), side * 0.172, 0.239, 0);
    limbs.push({ side, flap, lid, closed, pink, paw, leg });
  }
  // Small tuft on the back is visible in chase camera.
  face.ball(0, -0.226, -0.423, 0.087, 0.086, 0.089, skin, fur, 0, 22);
  body.add(face.mesh(mat));
  root.animate = (t, q = {}) => {
    const run = clamp((q.pace || 0) / 4.5, 0, 1),
      wet = q.wet || q.down;
    const airborne = q.floor === null && !wet;
    const phase = t * 11.1,
      beat = sin(phase) * run,
      bob = sin(t * 3.28);
    const dt = q.landing ? t - q.landing : 10;
    const impact = dt >= 0 && dt < 0.52 ? sin(dt * 18) * Math.exp(-dt * 6.7) : 0;
    const happy = waveAt(q, t),
      hop = happy * max(0, cos(t * 10));
    const stretch = wet
      ? 0.01 * sin(9 * t)
      : airborne
        ? 0.075 * clamp((q.vy || 0) / 6, -0.35, 1)
        : 0.018 * bob + 0.037 * abs(beat) - 0.24 * impact + hop * 0.04;
    const step = airborne ? 0 : abs(beat) * 0.058;
    body.scale.set(1 - stretch * 0.65, 1 + stretch, 1 - stretch * 0.62);
    body.position.y = 0.724 + stretch * 0.49 + step + hop * 0.107 + (wet ? 0.05 * sin(6 * t) : 0);
    body.rotation.set(
      wet ? 0.26 : airborne ? -0.14 : run * 0.14,
      0.065 * sin(t * 2.5) + happy * 0.2 * sin(9 * t),
      wet ? 0.16 * sin(t * 6) : -0.075 * beat + 0.039 * sin(t * 1.95) + happy * 0.13,
      'YXZ',
    );
    for (const { side: s, flap, lid, closed, pink, paw, leg } of limbs) {
      flap.rotation.z =
        s *
        (0.05 * sin(3.28 * t - 0.57) +
          0.15 * abs(sin(phase - 0.55)) * run +
          0.22 * impact +
          (airborne ? 0.18 : 0) +
          happy * 0.16 * sin(15 * t));
      flap.rotation.y =
        s * (-0.1 + 0.1 * cos(3 * t) + 0.16 * run * sin(phase - 0.61) + (wet ? 0.21 : 0));
      const open = blink(t);
      closed.visible = open < 0.5;
      lid.visible = !closed.visible;
      closed.scale.setScalar(closed.visible ? 1 : 0.0001);
      lid.scale.set(open < 0.5 ? 0.0001 : 1, open, open < 0.5 ? 0.0001 : 1);
      pink.scale.setScalar(1 + happy * 0.055);
      const waving = s > 0 ? happy : 0;
      paw.rotation.z =
        s *
        (0.13 +
          0.083 * bob +
          run * 0.48 +
          (airborne ? 1.38 : 0) +
          waving * (2.32 + 0.44 * sin(t * 19)) +
          (wet ? 1.68 + 0.45 * sin(t * 9 + s) : 0));
      paw.rotation.x = wet ? -1.1 + 0.94 * sin(9 * t + s) : s * beat * 0.93 - 0.24 - 0.4 * waving;
      paw.position.z = 0.251 - run * 0.105;
      paw.position.x = s * (0.395 + 0.057 * waving);
      paw.position.y = -0.181 + 0.084 * waving;
      paw.scale.y = 1 + 0.31 * waving;
      leg.rotation.x = wet ? 0.92 + 0.5 * sin(t * 10 + s) : airborne ? 0.2 + s * 0.63 : beat * s * 0.91;
      if (s === 1) leg.rotation.x -= 1.19 * kickAt(q, t);
      leg.rotation.z = s * (0.075 + (airborne ? 0.29 : 0) + 0.09 * happy);
      leg.position.y = 0.239 + max(0, beat * s) * 0.071 + hop * 0.112;
    }
  };
  root.animate(0);
  return root;
}

export function avatar(mat, q) {
  const { avatar: kind, color } = lookOf(q);
  if (kind === 'peach') return peach(mat, color);
  const root = diver(mat, q.id ?? 0, color ? PALETTE[color][1] : 0x50727b);
  root.animate = (t, p = {}) => {
    root.rotation.x = p.down ? 1.36 : p.wet ? 0.41 : 0;
    const sway = Math.min(1, (p.pace || 0) * 0.28) * sin(t * (p.down ? 4 : 10)) * 0.62;
    root.limbs.forEach((part, i) => {
      part.rotation.x = (i === 0 || i === 3 ? 1 : -1) * sway + (p.wet && i % 2 ? -1.1 : 0);
      if (i === 0) part.rotation.x -= 1.19 * kickAt(p, t);
      if (i === 3) part.rotation.z = waveAt(p, t) * (2.55 + 0.32 * sin(14 * t));
    });
  };
  return root;
}

function mouseRig(mat, body) {
  // The tiny mouse and its larger pool counterpart share these landmarks.
  const coat = 0x87a8c6,
    dark = 0x100e1a,
    pink = 0xd0659d,
    fur = -18;
  const mesh = new Batch(),
    arms = [],
    feet = [],
    eyes = [];
  const profile = [
    [0, -0.421],
    [0.187, -0.417],
    [0.309, -0.383],
    [0.354, -0.306],
    [0.351, -0.155],
    [0.314, 0.058],
    [0.284, 0.233],
    [0.244, 0.353],
    [0.159, 0.399],
    [0, 0.413],
  ];
  lathe(mesh, profile, 0.7, coat, 40, fur);
  // Conform the slanted eyelids, crooked grin and cheek creases to the muzzle.
  const depth = (x, y) => {
    const i = profile.findIndex((p) => p[1] > y);
    const [r, a] = profile[i - 1],
      [s, b] = profile[i];
    const w = r + ((s - r) * (y - a)) / (b - a);
    return 0.7 * Math.sqrt(max(0, w * w - x * x)) + 0.009;
  };
  const face = (pts) => pts.map(([x, y]) => [x, y, depth(x, y)]);
  stroke(
    mesh,
    [
      [0.01, -0.365, -0.09],
      [0.21, -0.39, -0.28],
      [0.35, -0.35, -0.34],
      [0.398, -0.22, -0.31],
      [0.35, -0.215, -0.24],
    ],
    0.018,
    pink,
    fur,
  );
  for (const s of [-1, 1]) {
    mesh.ball(s * 0.196, 0.373 + s * 0.012, -0.005, 0.093, 0.093, 0.076, fur, coat, 0, 24);
    const eye = new Batch();
    const x = 0.135 * s,
      y = 0.267 + s * 0.005;
    eye.ball(0, 0, 0, 0.067, 0.026, 0.016, ink, dark, -s * 0.11, 22);
    stroke(
      eye,
      [
        [-0.059, -0.009, 0],
        [-0.033, 0.014, 0.005],
        [0, 0.02, 0.006],
        [0.036, 0.014, 0.005],
        [0.061, -0.01, 0],
      ],
      0.009,
      dark,
    );
    eye.ball(-0.02, 0.004, 0.016, s > 0 ? 0.025 : 0.016, 0.011, 0.004, gloss, 0xfffdf4, 0.12, 16);
    const lid = attach(body, eye.mesh(mat), x, y, depth(x, y));
    lid.rotation.set(-0.278, s * 0.39, -s * 0.06, 'YXZ');
    eyes.push(lid);
    stroke(
      mesh,
      face([
        [s * 0.092, 0.23],
        [s * 0.123, 0.212],
        [s * 0.173, 0.211],
      ]),
      0.008,
      dark,
    );
    for (const d of [-1, 1]) {
      stroke(
        mesh,
        [
          [0.251 * s, 0.166 + d * 0.019, 0.119],
          [0.306 * s, 0.163 + d * 0.026, 0.099],
          [0.373 * s, 0.166 + d * 0.034, 0.093],
        ],
        0.006,
        dark,
      );
    }
    const hand = new Batch();
    hand.ball(0, 0, 0, 0.087, 0.058, 0.052, fur, pink, -s * 0.13, 20);
    for (const [dx, dy] of [
      [-0.05, 0.073],
      [0.054, 0.067],
      [0.112, -0.033],
    ]) {
      const pt = [s * dx, dy, 0.014];
      hand.pipe([0, 0, 0], pt, 0.045, fur, pink, 0.032, 12);
      hand.ball(...pt, 0.035, 0.036, 0.037, fur, pink, 0, 14);
    }
    const sleeve = attach(body, new Batch().ball(0, 0, 0, 0.05, 0.05, 0.5, fur, coat, 0, 16).mesh(mat));
    const paw = attach(body, hand.mesh(mat));
    paw.sleeve = sleeve;
    paw.shoulder = new T.Vector3(0.237 * s, 0.006, 0.071);
    paw.direction = new T.Vector3();
    const f = new Batch().ball(0, 0, 0, 0.084, 0.043, 0.082, fur, pink);
    for (let i = -1; i <= 1; i++)
      f.ball(i * 0.049, 0.028, 0.048, 0.032, 0.048, 0.063, fur, pink, -i * 0.36, 14);
    feet.push(attach(body, f.mesh(mat), s * 0.231, -0.372, 0.131));
    arms.push(paw);
  }
  stroke(
    mesh,
    face([
      [-0.143, 0.19],
      [-0.138, 0.129],
      [-0.13, 0.095],
    ]),
    0.008,
    dark,
  );
  const grin = new Batch();
  grin.ball(0, -0.031, 0, 0.092, 0.052, 0.018, ink, dark, -0.18, 24);
  grin.ball(0, -0.037, 0.012, 0.077, 0.039, 0.013, ink, pink, -0.18, 22);
  stroke(
    grin,
    [
      [-0.089, 0.011, -0.008],
      [-0.04, 0.015, 0.01],
      [0.033, 0.002, 0.018],
      [0.083, -0.017, 0.008],
    ],
    0.008,
    dark,
  );
  stroke(
    grin,
    [
      [-0.091, 0.017, -0.006],
      [-0.08, -0.047, 0],
      [-0.022, -0.081, 0.008],
      [0.036, -0.071, 0.014],
      [0.098, -0.029, 0.008],
    ],
    0.008,
    dark,
  );
  for (const x of [-0.032, 0.018, 0.058])
    stroke(
      grin,
      [
        [x, -0.002 - x * 0.28, 0.022],
        [x + 0.004, -0.038, 0.026],
        [x - 0.004, x > 0.03 ? -0.052 : -0.07, 0.023],
      ],
      0.006,
      dark,
    );
  const mouth = attach(body, grin.mesh(mat), -0.048, 0.111, 0.218);
  const lick = new Batch();
  for (const [r, col] of [
    [0.023, dark],
    [0.013, pink],
  ]) {
    const z = col === dark ? 0 : 0.015;
    stroke(
      lick,
      [
        [0, 0, z],
        [0.04, 0.008, z],
        [0.073, 0.027, z - 0.005],
        [0.078, 0.052, z - 0.012],
        [0.061, 0.055, z - 0.012],
      ],
      r,
      col,
    );
    lick.ball(0.073, 0.038, z - 0.009, r + 0.011, r + 0.009, r, ink, col, 0, 14);
  }
  const tongue = attach(body, lick.mesh(mat), 0.044, 0.078, 0.229);
  body.add(mesh.mesh(mat));
  return { arms, feet, eyes, tongue, mouth };
}
function babyRig(mat, body) {
  const gold = 0xffc331,
    cocoa = 0x724329,
    arms = [],
    feet = [],
    eyes = [];
  const mesh = new Batch();
  lathe(
    mesh,
    [
      [0, -0.372],
      [0.174, -0.347],
      [0.276, -0.253],
      [0.305, -0.073],
      [0.269, 0.066],
      [0.214, 0.159],
      [0.205, 0.258],
      [0.181, 0.356],
      [0.112, 0.426],
      [0, 0.451],
    ],
    0.93,
    gold,
    38,
  );
  mesh.ball(0, -0.114, 0.199, 0.208, 0.216, 0.111, skin, 0xffe1a7, 0, 32);
  stroke(
    mesh,
    [
      [-0.067, 0.18, 0.188],
      [-0.035, 0.163, 0.196],
      [0, 0.16, 0.2],
      [0.038, 0.164, 0.195],
      [0.067, 0.183, 0.187],
    ],
    0.008,
    0x65331b,
  );
  for (const s of [-1, 1]) {
    const eye = new Batch();
    eye.ball(0, 0, 0, 0.052, 0.056, 0.027, ink, 0x685528, 0, 22);
    eye.ball(0, 0, 0.009, 0.046, 0.051, 0.025, ink, 0x9ec451, 0, 22);
    eye.ball(0, 0, 0.017, 0.038, 0.043, 0.024, ink, 0x172322, 0, 22);
    eye.ball(-0.016, 0.021, 0.04, 0.01, 0.011, 0.005, gloss, 0xffffff, 0, 12);
    const e = attach(body, eye.mesh(mat), s * 0.097, 0.28, 0.161);
    e.rotation.y = s * 0.39;
    eyes.push(e);
    const arm = new Batch();
    arm.ball(0.043 * s, -0.106, 0, 0.07, 0.16, 0.076, skin, gold, s * 0.36, 22);
    arm.ball(s * 0.094, -0.236, 0.016, 0.06, 0.057, 0.053, skin, gold, 0, 18);
    for (let i = -1; i <= 1; i++)
      arm.ball(s * 0.102 + 0.034 * i, -0.27, 0.018, 0.018, 0.027, 0.029, skin, cocoa, 0, 12);
    arms.push(attach(body, arm.mesh(mat), s * 0.206, 0.093, 0.014));
    const foot = new Batch().ball(0, 0, 0, 0.091, 0.123, 0.104, skin, gold, 0, 20);
    for (let i = -1; i <= 1; i++)
      foot.ball(i * 0.043, -0.083, 0.06, 0.021, 0.027, 0.032, skin, cocoa, 0, 12);
    feet.push(attach(body, foot.mesh(mat), s * 0.144, -0.323, 0));
  }
  body.add(mesh.mesh(mat));
  const lips = new Batch();
  lips.ball(0, 0, 0, 0.061, 0.044, 0.011, ink, 0x602923, 0, 20);
  lips.ball(0, -0.02, 0.009, 0.041, 0.016, 0.005, ink, 0xfa8e79, 0, 16);
  const mouth = attach(body, lips.mesh(mat), 0, 0.16, 0.201);
  return { arms, feet, eyes, mouth };
}
export function companion(mat, kind) {
  if (kind === 'doubao') return doubao(mat);
  const mouse = kind === 'mouse',
    root = new T.Group(),
    rig = group(root),
    body = group(rig);
  root.head = body;
  const size = mouse ? 0.64 : 0.61;
  rig.scale.setScalar(size);
  const { arms, feet, eyes, tongue, mouth } = mouse ? mouseRig(mat, body) : babyRig(mat, body);
  const forward = new T.Vector3(0, 0, 1);
  root.animate = (t, a = {}) => {
    const mode = a.state || 'idle',
      age = max(0, t - (a.since || 0));
    const push = mode === 'push',
      fall = mode === 'fall',
      wet = mode === 'splash' || mode === 'swim',
      climbing = mode === 'climb';
    const climb = climbing ? clamp(age / 0.82, 0, 1) : 0;
    const { blend: low, stride, lift } = crawlPose(t, a);
    const mix = (stand, crawl) => stand * (1 - low) + low * crawl;
    const idle = mode === 'idle' || mode === 'crawl',
      rate = push || fall || wet ? 22 : 8.3;
    const swing = sin(t * rate);
    // Eight poses, including the drawn-out tongue and the two extended paw frames.
    const cycle = ((t % 0.54) / 0.54) * 8;
    const key = (values) => {
      const i = Math.floor(cycle),
        f = cycle - i;
      return values[i] + (values[(i + 1) % 8] - values[i]) * f * f * (3 - 2 * f);
    };
    const reach = idle ? key([1, 1, 0.94, 0.9, 0.21, 0, 0.02, 0.31]) : 1;
    const stretch = climbing
      ? 0.1 * sin(climb * PI)
      : idle && !mouse
        ? 0.065 * sin(t * 16.6)
        : 0.02 * swing;
    body.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    body.position.y =
      (mouse ? 0.428 : 0.455) +
      stretch * 0.42 +
      (idle && !mouse ? 0.029 * abs(swing) : push ? 0.047 * abs(swing) : 0);
    body.position.x = idle && !mouse ? 0.061 * swing : 0;
    body.rotation.set(
      climbing
        ? -0.33 + 0.91 * sin(PI * climb)
        : wet
          ? -0.22 + 0.16 * swing
          : push
            ? 0.43
            : fall
              ? -0.48
              : mouse
                ? -0.06 * reach
                : -0.09 * cos(t * 8.3),
      idle ? (mouse ? 0.055 * swing : 0.27 * swing) : 0,
      wet
        ? 0.15 * swing
        : push
          ? 0.19 * swing
          : fall
            ? 0.34
            : idle
              ? mouse
                ? 0.037 * swing
                : 0.24 * swing
              : 0,
      'YXZ',
    );
    const open = a.mouth || 0;
    mouth.scale.y = mouse ? 0.94 + 0.42 * open : 0.04 + 1.05 * open;
    if (mouse && idle) body.rotation.x -= 0.31 * (a.interest || 0);
    body.rotation.x = mix(body.rotation.x, mouse ? 0.84 : 0.93);
    body.rotation.z = mix(body.rotation.z, 0.038 * stride);
    body.rotation.y = mix(body.rotation.y, 0.05 * stride);
    body.position.y =
      mix(body.position.y, (mouse ? 0.418 : 0.393) + 0.008 * abs(stride)) +
      (mouse ? 0.032 : 0.012) * sin(PI * low);
    body.scale.y = mix(body.scale.y, 1);
    if (tongue)
      tongue.scale.setScalar(
        idle ? key([0.78, 0.82, 0.88, 0.94, 1, 1.04, 1, 0.87]) + open * 0.14 : wet ? 0.77 : 0.08,
      );
    if (eyes) for (const eye of eyes) eye.scale.y = blink(t);
    for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1,
        foot = feet[i],
        arm = arms[i];
      if (mouse) {
        arm.scale.setScalar(0.65 + 0.45 * reach);
        arm.position.set(
          s * (0.307 + 0.029 * reach),
          0.005 + 0.014 * reach + (idle ? 0 : climbing ? 0.24 : 0.17 + 0.107 * sin(t * 22 + s)),
          0.045 + 0.214 * reach,
        );
        arm.rotation.z =
          s * (idle ? -0.14 - 0.21 * reach : wet ? 0.48 * swing : climbing ? 0 : 0.56 * swing);
        arm.position.x = mix(arm.position.x, s * 0.227);
        const dy = 0.057 + max(0, s * lift) * 0.067 - body.position.y;
        const dz = 0.277 + s * stride * 0.073,
          pitch = body.rotation.x;
        arm.position.y = mix(arm.position.y, cos(pitch) * dy + sin(pitch) * dz);
        arm.position.z = mix(arm.position.z, -sin(pitch) * dy + cos(pitch) * dz);
        arm.rotation.x = low * 0.66;
        arm.scale.multiplyScalar(mix(1, 0.77));
        const link = arm.sleeve,
          v = arm.direction.subVectors(arm.position, arm.shoulder);
        link.scale.z = v.length() + 0.044;
        link.position.copy(arm.shoulder).lerp(arm.position, 0.5);
        link.quaternion.setFromUnitVectors(forward, v.normalize());
      } else {
        arm.rotation.z =
          s *
          (idle
            ? 1.27 + s * 1.11 * swing
            : climbing
              ? 2.1 - climb * 1.59
              : 1.94 + 0.74 * s * sin(t * 22));
        arm.rotation.x = climbing
          ? -1.3
          : wet
            ? -1.2 + 0.71 * s * swing
            : idle
              ? -0.52 + 0.24 * cos(16.6 * t)
              : -0.31;
        arm.rotation.z = mix(arm.rotation.z, s * 0.02);
        arm.rotation.x = mix(arm.rotation.x, -1.56 - 0.16 * stride * s);
        const reach = 0.398 - 0.061 * max(0, s * lift);
        arm.scale.y = mix(1, reach / (0.27 * cos(0.63 + 0.16 * s * stride)));
      }
      foot.rotation.x = s * (mouse && idle ? 0 : wet ? 0.95 : push ? 0.85 : 0.38) * swing;
      const stepY = (mouse ? -0.372 : -0.323) + (idle && mouse ? 0 : 0.078 * max(0, s * swing));
      // Place opposite fore and hind feet together while the torso pitches forward.
      const dy = (mouse ? 0.046 : 0.124) + 0.065 * max(0, -s * lift) - body.position.y;
      const dz = -0.306 - s * stride * 0.067,
        pitch = body.rotation.x;
      foot.position.x = mix(s * (mouse ? 0.231 : 0.144), s * (mouse ? 0.257 : 0.194));
      foot.position.y = mix(stepY, cos(pitch) * dy + sin(pitch) * dz);
      foot.position.z = mix(mouse ? 0.131 : 0, -sin(pitch) * dy + cos(pitch) * dz);
      foot.rotation.x = mix(foot.rotation.x, -pitch);
    }
  };
  root.animate(0);
  return root;
}
