import * as T from './assets/three.js';
import { Batch, V } from './geometry.js';
import { clamp } from './levels.js';

// The silhouette is a single smooth loft, with the chin running straight into
// the shoulders. Local +Z faces the swimmer and y=0 is the idle waterline.
const rings = [
  [-2.36, 0.08, 0.09],
  [-2.2, 0.93, 0.88],
  [-1.43, 1.72, 1.42],
  [-0.52, 1.95, 1.69],
  [0.14, 1.88, 1.64],
  [0.85, 1.74, 1.31],
  [1.18, 1.62, 1.13],
  [1.43, 1.36, 1.014],
  [1.74, 1.028, 0.984],
  [2.12, 1.002, 0.977],
  [2.39, 0.988, 0.958],
  [2.64, 0.962, 0.917],
  [2.87, 0.881, 0.823],
  [3.09, 0.725, 0.68],
  [3.24, 0.497, 0.487],
  [3.319, 0.267, 0.255],
  [3.35, 0.002, 0.002],
];
const sections = new T.CatmullRomCurve3(rings.map((p) => V(...p))).getPoints(95);
// sRGB #1e303d. The shader adds the cold wet highlights separately.
export const NAILONG_SKIN = 0x1e303d;
const palm = 0x0d1c24;
function shell() {
  const points = [],
    uv = [],
    idx = [],
    cols = 80;
  sections.forEach((p, j) => {
    for (let i = 0; i < cols; i++) {
      const theta = (i * Math.PI * 2) / cols,
        x = p.y * Math.sin(theta),
        z = p.z * Math.cos(theta);
      points.push(x, p.x, z);
      uv.push(z > 0 ? x : x + 7, p.x);
      if (!j) continue;
      const a = (j - 1) * cols + i,
        b = (j - 1) * cols + ((i + 1) % cols);
      idx.push(a, b, a + cols, b, b + cols, a + cols);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// A curved mouth that stays flush with the face while opening during pursuit.
function faceDepth(x, y) {
  const k = sections.findIndex((p) => p.x >= y),
    a = sections[k - 1],
    b = sections[k];
  const t = (y - a.x) / (b.x - a.x),
    w = a.y + (b.y - a.y) * t,
    r = a.z + (b.z - a.z) * t;
  return r * Math.sqrt(Math.max(0.001, 1 - (x / w) ** 2));
}
function smile(mat) {
  const columns = 36,
    rows = 7,
    verts = (columns + 1) * (rows + 1);
  const pos = new T.BufferAttribute(new Float32Array(verts * 3), 3);
  const g = new T.BufferGeometry(),
    idx = [],
    data = [],
    uv = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const k = j * (columns + 1) + i;
      if (i && j) idx.push(k - columns - 2, k - columns - 1, k, k - columns - 2, k, k - 1);
      data.push(-7, 0.056, 0.015, 0.013);
      uv.push(i / columns, j / rows);
    }
  g.setAttribute('position', pos);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(verts * 3), 3));
  g.setAttribute('surface', new T.Float32BufferAttribute(data, 4));
  g.setIndex(idx);
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.open = (amount) => {
    for (let i = 0; i <= columns; i++) {
      const u = (2 * i) / columns - 1,
        edge = Math.max(0.0001, 1 - u * u);
      const top = 2.135 + 0.073 * u * u + 0.091 * amount;
      const gap = 0.093 * edge + 0.009 + 0.725 * amount * Math.pow(edge, 0.58);
      for (let j = 0; j <= rows; j++) {
        const x = u * (0.43 + amount * 0.036),
          y = top - (j / rows) * gap;
        pos.setXYZ(j * (columns + 1) + i, x, y, faceDepth(x, y) + 0.015);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
  mesh.open(0);
  return mesh;
}
function arm(mat, side) {
  const group = new T.Group(),
    batch = new Batch();
  const curve = new T.CatmullRomCurve3([
    V(-side * 0.73, 0.032, 0),
    V(-side * 0.19, -0.014, 0),
    V(side * 0.36, -0.182, 0.055),
    V(side * 0.77, -0.44, 0.227),
    V(side * 0.958, -0.879, 0.63),
    V(side * 0.941, -1.076, 1.02),
    V(side * 0.816, -1.23, 1.46),
  ]);
  const g = new T.TubeGeometry(curve, 36, 1, 22, false);
  const radii = new T.SplineCurve(
    [0.451, 0.492, 0.487, 0.464, 0.417, 0.343, 0.268].map((r, i) => new T.Vector2(i, r)),
  );
  const pos = g.attributes.position;
  for (let i = 0; i <= 36; i++) {
    const ctr = curve.getPointAt(i / 36),
      size = radii.getPoint(i / 36).y;
    for (let j = 0; j <= 22; j++) {
      const k = i * 23 + j;
      const v = V().fromBufferAttribute(pos, k).sub(ctr).multiplyScalar(size).add(ctr);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  batch.add(g, -2, NAILONG_SKIN);
  batch.ball(side * 0.819, -1.22, 1.46, 0.283, 0.282, 0.223, -2, NAILONG_SKIN, 0, 26);
  batch.ball(side * 0.79, -1.321, 1.67, 0.31, 0.226, 0.312, -2, palm, side * 0.2, 24);
  for (let i = 0; i < 4; i++) {
    const x = side * (0.791 + (i - 1.5) * 0.148);
    batch.ball(
      x,
      -1.45 + (i - 2) * 0.022,
      1.922 - Math.abs(1.5 - i) * 0.048,
      0.093,
      0.154,
      0.203,
      -2,
      palm,
      side * 0.17,
      14,
    );
  }
  batch.ball(side * 0.525, -1.338, 1.71, 0.122, 0.135, 0.232, -2, palm, -side * 0.56, 18);
  group.add(batch.mesh(mat));
  group.position.set(side * 1.26, 1.279, -0.105);
  return group;
}
export function nailong(mat) {
  const root = new T.Group(),
    skin = new Batch(),
    eyes = [],
    arms = [];
  skin.add(shell(), 5, NAILONG_SKIN);
  for (const sign of [-1, 1]) {
    const eye = new Batch();
    eye.ball(0, 0, 0, 0.245, 0.255, 0.184, -3, 0x68ac45, 0, 34);
    eye.ball(-0.016 * sign, -0.013, 0.12, 0.161, 0.168, 0.106, -4, 0x020607, 0, 30);
    eye.ball(-0.067, 0.062, 0.211, 0.017, 0.017, 0.011, -5, 0x8bb5ba, 0, 10);
    const mesh = eye.mesh(mat);
    mesh.position.set(0.578 * sign, 2.569, faceDepth(0.578, 2.569) + 0.037);
    mesh.rotation.y = sign * 0.195;
    root.add(mesh);
    eyes.push(mesh);
    const limb = arm(mat, sign);
    root.add(limb);
    arms.push(limb);
  }
  root.add(skin.mesh(mat));
  const mouth = smile(mat);
  root.add(mouth);
  root.animate = (time, chase, dist, shock) => {
    const near = chase ? clamp((7 - dist) / 5, 0, 1) : 0;
    const breath = Math.sin(time * (chase ? 7.8 : 1.82));
    const blink = chase ? 0 : Math.pow(Math.max(0, Math.cos(time * 1.19 + 2.32)), 450);
    eyes.forEach((e) => (e.scale.y = 1 - blink * 0.939));
    mouth.open(clamp(0.016 + 0.016 * breath + near * (0.56 + 0.27 * breath) + shock * 0.82, 0, 1));
    arms.forEach((a, i) => {
      const phase = time * (chase ? 9.9 : 1.7) + Math.PI * i,
        s = i * 2 - 1;
      a.rotation.x = (chase ? -0.17 : -0.01) + Math.sin(phase) * (chase ? 0.28 : 0.036);
      a.rotation.y = s * Math.cos(phase) * (chase ? 0.49 : 0.046);
      a.rotation.z = s * (Math.sin(phase) * (chase ? 0.18 : 0.028) + shock * 0.24);
    });
    root.rotation.x = (chase ? 0.125 + 0.13 * near : 0.011) + breath * 0.009;
  };
  return root;
}

export function diver(mat, id, tint) {
  const body = new T.Group(),
    mesh = new Batch();
  const suit = tint ?? [0x50727b, 0x886e4d, 0x486469, 0x6f4c3e][id % 4];
  mesh.ball(0, 1.17, 0, 0.32, 0.41, 0.215, 1, suit, 0, 20);
  mesh.ball(0, 1.63, 0, 0.206, 0.239, 0.204, 3, 0x79888c);
  mesh.ball(0, 1.61, 0.125, 0.187, 0.14, 0.139, -1, 0x1e3336);
  mesh.box(0, 1.64, 0.245, 0.257, 0.043, 0.04, 4, 0x8af0ed);
  mesh.pipe([0, 1.35, 0], [0, 1.38, 0], 0.263, -1, 0xee9432);
  mesh.box(0, 1.2, -0.218, 0.432, 0.61, 0.24, 3, 0x857965);
  mesh.box(0, 1.41, -0.345, 0.316, 0.046, 0.032, 4, 0xffcd66);
  body.add(mesh.mesh(mat));
  body.limbs = [];
  for (const s of [-1, 1]) {
    for (const arm of [false, true]) {
      const a = new Batch();
      a.pipe([0, 0, 0], [0, -0.35, 0.033], 0.116, 1, suit, 0.094);
      a.pipe([0, -0.34, 0.033], [0, -0.65, arm ? 0.24 : -0.05], 0.098, 1, suit, 0.077);
      a.ball(0, -0.68, arm ? 0.25 : 0.043, 0.098, 0.108, arm ? 0.103 : 0.184, 3, 0x727060);
      const m = a.mesh(mat);
      m.position.set(s * (arm ? 0.324 : 0.152), arm ? 1.38 : 0.785, 0);
      body.limbs.push(m);
      body.add(m);
    }
  }
  return body;
}
