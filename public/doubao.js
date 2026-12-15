import { crawlPose } from './motion.js';
import * as T from './assets/three.js';
import { Batch } from './geometry.js';
import { clamp } from './levels.js';

const { sin, cos, PI, max, min, abs, sqrt, exp } = Math;
const tau = 2 * PI;
const SKIN = -13,
  FACE = -14,
  HAIR = -15,
  WOOL = -16,
  IRIS = -17,
  INK = -11,
  SOFT = -10;
const skin = 0xffd4bf,
  hair = 0x33201a;
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const bell = (x) => exp(-x * x);
function add(parent, m, x = 0, y = 0, z = 0) {
  parent.add(m);
  m.position.set(x, y, z);
  return m;
}
// Loft closed cross sections and curved facial features into the shared material.
function patch(batch, nu, nv, fn, k, dye) {
  const p = [],
    uv = [],
    ids = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        pt = fn(u, v),
        offset = p.length / 3;
      p.push(pt[0], pt[1], pt[2]);
      uv.push(pt[3] ?? u, pt[4] ?? v);
      if (i && j)
        ids.push(offset - nu - 2, offset - nu - 1, offset, offset - nu - 2, offset, offset - 1);
    }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(ids);
  geom.computeVertexNormals();
  batch.add(geom, k, dye);
}
function loft(b, points, tint = skin, kind = SKIN, steps = 20) {
  const profile = new T.CatmullRomCurve3(
    points.map((a) => new T.Vector3(...a)),
    false,
    'catmullrom',
    0.4,
  );
  patch(
    b,
    steps,
    points.length * 2,
    (u, v) => {
      const { x: r, y, z } = profile.getPoint(v);
      return [sin(tau * u) * r, y, cos(tau * u) * r + z];
    },
    kind,
    tint,
  );
}
// A broad, round forehead with tapered jaw, flushed cheeks and a small nose.
function section(y) {
  const c = sqrt(max(0, 1 - ((y - 0.012) / 0.415) ** 2));
  return [0.349 * c * (1 - 0.09 * smooth((-y - 0.17) / 0.23)), 0.316 * c, 0.041 * smooth(-y / 0.37)];
}
function depth(x, y) {
  const [width, d, z] = section(y);
  return (
    z +
    d * sqrt(max(0, 1 - (x / max(0.00001, width)) ** 2)) +
    0.009 * bell((abs(x) - 0.172) / 0.081) * bell((y + 0.15) / 0.053) +
    0.025 * bell(x / 0.035) * bell((y + 0.169) / 0.024) +
    0.011 * bell(x / 0.029) * bell((y + 0.128) / 0.067)
  );
}
function face(batch) {
  patch(
    batch,
    76,
    54,
    (u, v) => {
      const a = (u - 0.5) * tau,
        y = 0.012 + 0.415 * sin((v - 0.5) * PI),
        [r, d, z] = section(y),
        x = sin(a) * r;
      return [x, y, cos(a) > 0.0 ? depth(x, y) : z + cos(a) * d, x, y];
    },
    FACE,
    skin,
  );
  for (const s of [-1, 1]) {
    batch.ball(s * 0.33, -0.116, -0.014, 0.068, 0.079, 0.044, SKIN, skin, -s * 0.54, 24);
    batch.ball(s * 0.354, -0.112, 0.016, 0.031, 0.051, 0.011, SKIN, 0xf2aa93, -s * 0.59, 16);
    batch.ball(s * 0.343, -0.132, 0.025, 0.022, 0.032, 0.011, SKIN, skin, -s * 0.29, 16);
  }
}
// Each row is a section from the swept fringe, over the side part, to the nape.
// Two different front contours leave one ear showing and the other covered.
function bob(batch, s) {
  const left = s < 0;
  const rows = [
    [
      [0.125, 0.245, 0.253],
      [0.14, 0.278, 0.239],
      [0.148, 0.361, 0.18],
      [0.152, 0.438, 0.044],
      [0.115, 0.443, -0.093],
      [0.047, 0.425, -0.172],
      [0, 0.406, -0.219],
    ],
    left
      ? [
          [0.014, 0.231, 0.26],
          [0.006, 0.28, 0.28],
          [0.004, 0.399, 0.217],
          [0.017, 0.493, 0.034],
          [0.034, 0.49, -0.102],
          [0.015, 0.448, -0.193],
          [0, 0.409, -0.23],
        ]
      : [
          [0.229, 0.161, 0.206],
          [0.273, 0.214, 0.204],
          [0.289, 0.301, 0.128],
          [0.253, 0.397, 0.027],
          [0.204, 0.386, -0.15],
          [0.105, 0.38, -0.227],
          [0, 0.379, -0.258],
        ],
    left
      ? [
          [-0.105, 0.173, 0.254],
          [-0.153, 0.222, 0.274],
          [-0.184, 0.338, 0.221],
          [-0.16, 0.449, 0.045],
          [-0.125, 0.428, -0.161],
          [-0.065, 0.368, -0.268],
          [0, 0.352, -0.292],
        ]
      : [
          [0.301, 0.074, 0.141],
          [0.341, 0.099, 0.148],
          [0.382, 0.169, 0.087],
          [0.352, 0.26, -0.054],
          [0.29, 0.26, -0.204],
          [0.14, 0.269, -0.317],
          [0, 0.265, -0.347],
        ],
    left
      ? [
          [-0.19, 0.078, 0.243],
          [-0.252, 0.119, 0.266],
          [-0.318, 0.215, 0.212],
          [-0.323, 0.308, 0.04],
          [-0.268, 0.292, -0.18],
          [-0.139, 0.267, -0.316],
          [0, 0.265, -0.347],
        ]
      : [
          [0.328, -0.003, 0.094],
          [0.361, 0.008, 0.108],
          [0.39, 0.047, 0.042],
          [0.399, 0.124, -0.04],
          [0.339, 0.134, -0.218],
          [0.188, 0.137, -0.345],
          [0, 0.13, -0.39],
        ],
    left
      ? [
          [-0.235, -0.047, 0.238],
          [-0.306, -0.032, 0.248],
          [-0.389, 0.05, 0.181],
          [-0.402, 0.129, 0.028],
          [-0.362, 0.127, -0.184],
          [-0.209, 0.134, -0.338],
          [0, 0.13, -0.39],
        ]
      : [
          [0.329, -0.108, 0.035],
          [0.346, -0.09, 0.036],
          [0.37, -0.083, -0.002],
          [0.382, -0.055, -0.081],
          [0.33, -0.04, -0.239],
          [0.183, -0.032, -0.35],
          [0, -0.029, -0.396],
        ],
    left
      ? [
          [-0.249, -0.184, 0.233],
          [-0.31, -0.178, 0.247],
          [-0.4, -0.132, 0.167],
          [-0.429, -0.087, 0.025],
          [-0.379, -0.046, -0.2],
          [-0.209, -0.043, -0.344],
          [0, -0.029, -0.396],
        ]
      : [
          [0.284, -0.234, -0.075],
          [0.312, -0.228, -0.089],
          [0.341, -0.215, -0.113],
          [0.348, -0.195, -0.148],
          [0.304, -0.196, -0.254],
          [0.166, -0.203, -0.345],
          [0, -0.197, -0.379],
        ],
    left
      ? [
          [-0.247, -0.309, 0.228],
          [-0.31, -0.31, 0.239],
          [-0.397, -0.298, 0.152],
          [-0.43, -0.277, 0.005],
          [-0.376, -0.246, -0.198],
          [-0.199, -0.211, -0.342],
          [0, -0.197, -0.379],
        ]
      : [
          [0.258, -0.334, -0.089],
          [0.295, -0.329, -0.091],
          [0.327, -0.323, -0.12],
          [0.338, -0.313, -0.158],
          [0.285, -0.316, -0.27],
          [0.15, -0.327, -0.345],
          [0, -0.32, -0.368],
        ],
    left
      ? [
          [-0.241, -0.382, 0.227],
          [-0.308, -0.387, 0.232],
          [-0.398, -0.387, 0.155],
          [-0.431, -0.38, 0.002],
          [-0.378, -0.383, -0.218],
          [-0.181, -0.399, -0.332],
          [0, -0.411, -0.362],
        ]
      : [
          [0.25, -0.407, -0.102],
          [0.29, -0.412, -0.097],
          [0.324, -0.407, -0.113],
          [0.335, -0.406, -0.166],
          [0.28, -0.4, -0.268],
          [0.15, -0.409, -0.338],
          [0, -0.411, -0.362],
        ],
  ];
  const spl = (points) => new T.CatmullRomCurve3(points, false, 'catmullrom', 0.49);
  const columns = rows[0].map((_, i) => spl(rows.map((row) => new T.Vector3(...row[i]))));
  const paths = new Map();
  const position = (u, v) => {
    if (!paths.has(v)) paths.set(v, spl(columns.map((path) => path.getPoint(v))));
    const p = paths.get(v).getPoint(u);
    return [p.x, p.y, p.z, u, v];
  };
  patch(batch, 36, 36, position, HAIR, hair);
  patch(
    batch,
    5,
    36,
    (u, v) => {
      const [x, y, z] = position(0, v);
      return [x - s * u * 0.015, y - u * 0.006, z - u * 0.091, -u * 0.05, v];
    },
    HAIR,
    0x291514,
  );
  patch(
    batch,
    36,
    5,
    (u, v) => {
      const [x, y, z] = position(u, 1);
      return [x * (1 - 0.16 * v), y + v * 0.015, z * (1 - 0.33 * v), u, 1 - v * 0.01];
    },
    HAIR,
    0x281713,
  );
  patch(
    batch,
    30,
    24,
    (u, v) => {
      const [x, y, z] = position(u, v);
      return [
        x * (0.99 - 0.15 * v),
        y - 0.003 + 0.013 * v,
        z * (0.989 - 0.319 * v) - (1 - u) * v * 0.023,
        u,
        v,
      ];
    },
    HAIR,
    0x211718,
  );
}
function eye(head, mat, s) {
  const holder = add(head, new T.Group(), s * 0.153, -0.066, 0),
    eyeball = new Batch();
  const curve = (u, v) => {
    const x = (u - 0.5) * 0.171,
      span = max(0, 1 - (u * 2 - 1) ** 2) ** 0.82;
    const y = x * 0.18 + span * (-0.061 + 0.119 * v);
    const z = depth(0.153 + x, y - 0.066) + 0.004 + 0.026 * span * (1 - 0.81 * (v * 2 - 1) ** 2);
    return [(0.153 + x) * s, y, z, x * s, y];
  };
  patch(eyeball, 26, 12, curve, IRIS, 0xffffff);
  patch(
    eyeball,
    29,
    4,
    (u, v) => {
      const f = u * 1.2,
        [x, y, z] = curve(min(1, f), 1);
      const w = 0.003 + 0.015 * sin(PI * u) ** 0.62 + 0.01 * u;
      return [
        x + s * max(0, f - 1) * 0.18,
        y + 0.115 * max(f - 1, 0) + (v - 0.14) * w * min(1, (1 - u) * 7),
        z + 0.004,
      ];
    },
    INK,
    0x1c0e0c,
  );
  patch(
    eyeball,
    24,
    2,
    (u, v) => {
      const [x, y, z] = curve(u, 0);
      return [x, y - 0.003 * (1 - v), z + 0.002];
    },
    INK,
    0x9a5750,
  );
  const eye = add(holder, eyeball.mesh(mat), -0.153 * s);
  const lash = new Batch();
  patch(
    lash,
    20,
    3,
    (u, v) => {
      const x = (0.058 + u * 0.192) * s,
        y = 0.024 * sin(u * PI);
      return [x, y + (v - 0.5) * 0.011 * sin(PI * u) ** 0.5, depth(x, y - 0.066) + 0.012];
    },
    INK,
    0x311413,
  );
  const shut = add(holder, lash.mesh(mat), -0.153 * s);
  const arch = new Batch();
  patch(
    arch,
    24,
    4,
    (u, v) => {
      const x = (0.073 + u * 0.19) * s,
        y = 0.051 + 0.032 * sin(0.94 * PI * u + 0.29) - 0.022 * u;
      const edge = 0.031 * sin(PI * u ** 0.6) ** 0.56;
      return [x, y + (v - 0.5) * edge, depth(x, y) + 0.013];
    },
    INK,
    0x4a241b,
  );
  const brow = add(head, arch.mesh(mat));
  return { eye, shut, brow, s };
}
function smile(head, mat) {
  const mouth = add(head, new T.Group(), 0, -0.25, depth(0, -0.25) + 0.006);
  mouth.rotation.x = 0.56;
  // The corners of the lips stay together as the jaw lowers.
  const width = 0.078;
  const shape = (u) => 0.004 * bell((abs(u - 0.5) - 0.13) / 0.1);
  const curve = (u) => max(0, sin(PI * u)) ** 0.78;
  const cavity = new Batch();
  patch(
    cavity,
    28,
    9,
    (u, v) => {
      const x = width * (2 * u - 1),
        r = curve(u);
      return [x, (-0.044 + 0.063 * v) * r, 0.005 - 1.82 * x * x];
    },
    INK,
    0x591822,
  );
  patch(
    cavity,
    18,
    5,
    (u, v) => {
      const x = 0.046 * (2 * u - 1);
      return [
        x,
        -0.035 + 0.006 * (x / 0.046) ** 2 + 0.007 * (v * 2 - 1) * curve(u),
        0.006 - 1.82 * x * x,
      ];
    },
    INK,
    0xcf514e,
  );
  const gap = add(mouth, cavity.mesh(mat));
  const lips = [-1, 1].map((s) => {
    const b = new Batch();
    patch(
      b,
      30,
      6,
      (u, v) => {
        const x = width * (2 * u - 1),
          f = curve(u);
        const h = s < 0 ? -0.015 - 0.011 * v : 0.004 + (0.013 + shape(u)) * v;
        return [x, f * h, 0.006 + 0.007 * f * sin(v * PI) - 1.82 * x * x];
      },
      SOFT,
      s < 0 ? 0xff8789 : 0xc84350,
    );
    return add(mouth, b.mesh(mat));
  });
  return (amount, happy) => {
    gap.scale.y = 0.081 + 0.93 * amount;
    lips[0].scale.y = 0.96 + 1.82 * amount;
    lips[0].position.y = 0.011 * (1 - amount);
    lips[1].position.y = 0.012 * amount - 0.002;
    lips[1].scale.y = 1 + 0.47 * amount;
    mouth.scale.x = 1 + happy * 0.09 - amount * 0.23;
    mouth.rotation.x = 0.56 + 0.057 * amount;
  };
}
function knit() {
  const b = new Batch();
  b.ball(0, 0.054, 0, 0.216, 0.106, 0.196, SOFT, 0x8c0c1b, 0, 28);
  b.ball(0, 0.135, 0, 0.143, 0.087, 0.138, SKIN, 0xd9997d, 0, 16);
  for (let i = 0; i < 3; i++)
    patch(
      b,
      56,
      12,
      (u, v) => {
        const t = (u - 0.5) * tau,
          a = tau * v,
          x = sin(t),
          z = cos(t);
        const r = 0.229 - 0.012 * i + 0.031 * cos(a);
        const fold =
          -0.075 * max(0, z) * (1 - (sqrt(x * x + 0.019) - 0.138)) - 0.021 * x * (i % 2 ? 1 : -1);
        return [
          r * x,
          0.057 * i + 0.065 * sin(a) + fold - (i === 2 ? 0.004 : 0),
          z * r * 0.93,
          u * 9,
          v * 2,
        ];
      },
      WOOL,
      [0xc21420, 0xa90814, 0xb61518][i],
    );
  return b;
}
function leg(root, mat, s) {
  const thigh = new Batch(),
    calf = new Batch(),
    foot = new Batch();
  loft(thigh, [
    [0.014, -0.297, 0],
    [0.061, -0.282, 0],
    [0.077, -0.245, 0.004],
    [0.078, -0.17, 0.002],
    [0.094, -0.063, 0],
    [0.096, 0.012, 0],
    [0.067, 0.053, 0],
    [0.001, 0.066, 0],
  ]);
  loft(calf, [
    [0.032, -0.238, 0],
    [0.057, -0.209, 0.003],
    [0.061, -0.159, -0.006],
    [0.072, -0.08, -0.002],
    [0.069, -0.032, 0],
    [0.068, 0.014, 0],
    [0.039, 0.049, 0],
    [0.001, 0.058, 0],
  ]);
  foot.ball(0, 0.0, 0.006, 0.071, 0.059, 0.079, SKIN, skin, 0, 20);
  foot.ball(0, -0.015, 0.065, 0.088, 0.041, 0.082, SKIN, skin, 0, 22);
  for (let i = 0; i < 5; i++) {
    const r = 0.026 - i * 0.0022;
    foot.ball(
      s * (-0.061 + i * 0.033),
      -0.027,
      0.164 - 0.009 * i,
      r,
      r,
      0.039 - 0.003 * i,
      SKIN,
      skin,
      0,
      14,
    );
  }
  const hip = add(root, thigh.mesh(mat), 0.114 * s, 0.51, 0);
  const knee = add(hip, calf.mesh(mat), 0, -0.24, 0);
  const ankle = add(knee, foot.mesh(mat), 0, -0.21, 0);
  return { hip, knee, ankle, s };
}
export function doubao(mat) {
  const root = new T.Group(),
    rig = add(root, new T.Group());
  rig.scale.setScalar(0.52);
  const collar = add(rig, knit().mesh(mat), 0, 0.553, 0);
  const head = add(rig, new T.Group(), 0, 1.09, 0);
  const b = new Batch();
  face(b);
  bob(b, -1);
  bob(b, 1);
  head.add(b.mesh(mat));
  const eyes = [eye(head, mat, -1), eye(head, mat, 1)],
    lips = smile(head, mat);
  const legs = [leg(rig, mat, -1), leg(rig, mat, 1)];
  // Forearms unfold from beneath the scarf when the figure drops to all fours.
  const hands = [-1, 1].map((s) => {
    const arm = new Batch();
    arm.pipe([0, 0, 0], [0, -0.34, 0], 0.066, WOOL, 0xa51018, 0.052);
    arm.ball(0, -0.366, 0.016, 0.073, 0.051, 0.089, SKIN, skin);
    return add(rig, arm.mesh(mat), 0.175 * s, 0.44, 0.12);
  });
  root.head = head;
  root.animate = (t, a = {}) => {
    const { blend: low, stride, lift: up } = crawlPose(t, a);
    const mix = (stand, crawl) => stand + (crawl - stand) * low;
    const phase = t * tau * 1.46,
      beat = sin(phase),
      step = abs(beat);
    const push = a.state === 'push',
      wet = a.state === 'splash' || a.state === 'swim';
    const fall = a.state === 'fall',
      climb = a.state === 'climb' ? smooth((t - (a.since || 0)) / 0.82) : 0;
    const say = a.speech || 0,
      near = a.interest || 0,
      open = a.mouth || 0,
      surprise = a.surprise || 0;
    const drop = 0.027 * bell((step - 0.11) / 0.25);
    const bobY = 0.021 * step - drop + 0.024 * say * sin(16 * t);
    const shift = (wet ? 0.07 : 0.038) * beat;
    collar.position.x = -shift * 0.54;
    collar.position.y = 0.566 + bobY * 0.56;
    collar.rotation.z = -0.064 * beat;
    head.position.set(-shift, 1.09 + bobY, 0.018);
    head.rotation.set(
      -0.066 -
        0.248 * near -
        0.077 * surprise +
        (wet ? -0.18 : 0) +
        (fall ? 0.35 : 0) +
        0.44 * sin(PI * climb),
      0.1 * sin(3.2 * t) * (1 - near),
      -0.071 * beat + 0.079 * sin(2.5 * t) + 0.108 * surprise + (push || wet ? 0.18 * sin(t * 19) : 0),
      'YXZ',
    );
    head.position.y = mix(head.position.y, 0.77 + 0.02 * abs(stride));
    head.position.z = mix(head.position.z, 0.21);
    collar.position.y = mix(collar.position.y, 0.39);
    collar.position.z = low * 0.065;
    collar.rotation.x = low * 0.7;
    for (const { s, hip, knee, ankle } of legs) {
      const lift = max(0, s * beat),
        kick = lift ** 1.7;
      const bend =
        wet || fall
          ? 0.72 + 0.48 * sin(t * 18 + s)
          : push
            ? 0.59 + 0.55 * sin(t * 18 + s)
            : sin(climb * PI) * 0.61;
      hip.rotation.x = -0.785 * kick - 0.45 * bend;
      hip.rotation.z = 0.026 * s + 0.033 * beat + 0.18 * s * bend;
      knee.rotation.x = 1.52 * kick + 1.46 * bend;
      const legHeight = () =>
        0.24 * cos(hip.rotation.x) + 0.21 * cos(hip.rotation.x + knee.rotation.x) + 0.06;
      const standingLift = 0.51 + 0.022 * kick - legHeight();
      ankle.rotation.y = s * 0.195;
      hip.position.z = -0.132 * low;
      hip.rotation.x = mix(hip.rotation.x, -0.51 + 0.25 * s * stride);
      knee.rotation.x = mix(knee.rotation.x, 1.77 - 0.26 * s * stride);
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x - (1 - low) * 0.12 * lift;
      // The bent knee changes the hip height required to plant the ankle.
      hip.position.y = legHeight() + mix(standingLift, 0.052 * max(0, -s * up));
      const hand = hands[s < 0 ? 0 : 1];
      hand.visible = low > 0.01;
      hand.rotation.x = -0.47 - s * stride * 0.23;
      hand.position.y = mix(0.58, 0.397);
      const reach = 0.331 - 0.016 * sin(hand.rotation.x) - 0.062 * max(0, s * up);
      hand.scale.set(low, (low * reach) / (0.366 * cos(hand.rotation.x)), low);
    }
    const blink =
      1 - max(bell((((t + 1.78) % 3.6) - 2.7) / 0.082), bell((((t + 0.18) % 5.2) - 2.36) / 0.075));
    for (const { eye, shut, brow, s } of eyes) {
      eye.scale.y = max(0.01, blink * (1 + 0.1 * surprise));
      eye.visible = blink > 0.47;
      shut.visible = !eye.visible;
      shut.scale.setScalar(shut.visible ? 1 : 0.0001);
      if (shut.visible) eye.scale.setScalar(0.0001);
      else eye.scale.x = eye.scale.z = 1;
      brow.position.y = 0.004 * sin(phase) + 0.016 * surprise + 0.007 * say + 0.009 * open;
      brow.rotation.z = -s * (0.08 * surprise + (wet || push ? 0.11 : 0)) + 0.025 * sin(4 * t);
    }
    lips(max(open, wet || fall ? 0.61 : push ? 0.31 : 0.043 + 0.03 * sin(phase)), near);
  };
  root.animate(0);
  return root;
}
