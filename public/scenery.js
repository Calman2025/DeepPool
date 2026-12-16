import * as T from './assets/three.js';
import { Batch } from './geometry.js';
import { section } from './channel.js';
import { rgb } from './materials.js';
const tau = Math.PI * 2;

// A distant sky only. The banks, trunks, mist, masonry and all actors have depth.
export function horizon(scene, l, atlas) {
  if (l.sky == null) return;
  const sky = new T.Mesh(
    new T.SphereGeometry(104, 48, 20),
    new T.ShaderMaterial({
      uniforms: {
        night: { value: atlas },
        offset: { value: new T.Vector2(l.sky % 2, l.sky > 1 ? 0 : 1) },
        haze: { value: rgb(l.fog) },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
      fragmentShader: `uniform sampler2D night;uniform vec2 offset;uniform vec3 haze;varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        float lon=atan(dir.x,-dir.z);
        float h=asin(dir.y);
        float a=lon/1.57+.54;
        float v=clamp(.42+h*1.11,.006,.994);
        float x=1.-abs(mod(a,2.)-1.);
        vec2 uv=(offset+vec2(.009+x*.982,v))*.5;
        vec3 c=texture2D(night,uv).rgb;
        c=mix(c,haze*.17,smoothstep(.49,.64,h));
        c=mix(c,haze*.4,smoothstep(.86,1.85,abs(lon)));
        c=mix(haze*.63,c,smoothstep(-.08,.09,h));
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -20;
  scene.add(sky);
}
export function waterGeometry(l) {
  const mesh = new T.PlaneGeometry(l.half * 2, l.end + 0.12, 64, Math.ceil(l.end * 2.5));
  if (l.channel) {
    const pos = mesh.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const row = section(l, pos.getY(i) + l.end * 0.5);
      pos.setX(i, row.x + (pos.getX(i) * (row.half + 0.06)) / l.half);
    }
  }
  return mesh;
}
function banks(b, l, side, r) {
  const vertices = [],
    uv = [],
    indices = [];
  const rows = [
    { ...l.channel[0], z: -6.4 },
    ...l.channel,
    { ...l.channel.at(-1), z: l.end + 6.4 },
  ];
  const wild = ['jungle', 'ice', 'bamboo', 'marsh', 'glass'].includes(l.id);
  const stone = wild ? 0x42534c : l.id === 'orbit' ? 0x525885 : 0x6c5956;
  for (const [i, q] of rows.entries()) {
    const x = q.x + side * q.half,
      y = wild ? 0.56 + r() * 0.25 : 1.1;
    for (const [j, [dx, dy]] of [
      [0, -0.55],
      [0, y],
      [0.32, y + 0.14],
      [5, y + 0.72],
      [13, y + 1.5],
    ].entries()) {
      vertices.push(x + side * dx, dy, -q.z);
      uv.push(j * 0.42, q.z * 0.21);
      if (i && j) {
        const k = i * 5 + j;
        indices.push(k - 6, k - 1, k, k, k - 5, k - 6);
      }
    }
    const prev = rows[i - 1];
    if (i && !wild) {
      const midX = x / 2 + (prev.x + prev.half * side) / 2;
      const dz = q.z - prev.z,
        dx = 2 * (x - midX),
        yaw = -Math.atan2(dx, dz);
      const length = Math.hypot(dx, dz) + 0.035;
      b.box(midX, 1.14, -q.z + dz / 2, 0.43, 0.21, length, 3, 0x6a655d, null, yaw);
      if (l.id === 'orbit' || l.id === 'drain')
        b.box(midX - side * 0.23, 0.47, -q.z + dz / 2, 0.05, 0.047, length, 4, l.light, null, yaw);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(g, wild ? -25 : l.id === 'orbit' ? -28 : -22, stone);
}
function crag(b, x, y, z, size, k, color, r) {
  const g = new T.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      v = p.getY(i),
      d = p.getZ(i);
    const n = 1 + 0.16 * Math.sin(a * 5 + v * 2) * Math.cos(v * 6 + d * 4);
    p.setXYZ(i, a * n, v * n, d * n);
  }
  g.computeVertexNormals();
  b.add(
    g
      .scale(size * 0.83, size * (0.43 + r() * 0.72), size)
      .rotateY(r() * 6)
      .translate(x, y, z),
    k,
    color,
  );
}
// A folded, tapered blade with a central rib. Both tree types use the same mesh.
function leaf(b, x, y, z, theta, len, width, r, color) {
  const v = [],
    uv = [],
    idx = [],
    c = Math.cos(theta),
    s = Math.sin(theta);
  const lift = len * (0.12 + r() * 0.66);
  for (let i = 0; i <= 5; i++) {
    const a = i / 5,
      d = a * len,
      h = lift * a + len * 0.24 * Math.sin(a * Math.PI) - len * 0.58 * a * a;
    const radius = width * Math.pow(Math.sin(Math.PI * a), 0.76);
    for (let j = -1; j <= 1; j++) {
      v.push(
        x + c * d - s * j * radius,
        y + h - Math.abs(j) * radius * (0.17 + r() * 0.35),
        z + s * d + c * j * radius,
      );
      uv.push(0.5 + j * 0.5, a);
      const k = v.length / 3 - 1;
      if (i && j > -1) idx.push(k - 4, k - 1, k, k - 4, k, k - 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, -21, color);
}
function grove(b, l, side, r) {
  const bamboo = l.id === 'bamboo';
  for (let z = -5; z < l.end + 5; z += bamboo ? 0.43 : 1.26) {
    const q = section(l, z);
    const x = q.x + side * (q.half + 0.86 + r() * 5),
      h = 7 + r() * 12;
    const radius = bamboo ? 0.063 + r() * 0.135 : 0.31 + r() * 0.72;
    const lean = (r() - 0.64) * side * 2.3;
    const k = bamboo ? 0x46634b : 0x4e3e31;
    b.pipe([x, 0, -z], [x + lean, h, -z + 0.6], radius, bamboo ? -22 : -26, k, radius * 0.54, 8);
    if (bamboo) {
      for (let y = 1.25; y < h; y += 1.13 + r() * 0.27) {
        const cx = x + (lean * y) / h,
          cz = -z + (0.6 * y) / h;
        const ring = radius * (1.12 - (0.48 * y) / h);
        b.pipe([cx, y, cz], [cx, y + 0.044, cz], ring, -21, 0x839775, ring * 0.96, 7);
        if (y > 3.7 && r() < 0.27) {
          const d = (0.72 + r() * 1.54) * side;
          b.pipe([cx, y, cz], [cx - d, y + 1.15, cz + 0.6], 0.028, -21, 0x627654, 0.006, 5);
          for (let j = 0; j < 9; j++) {
            const a = 0.39 + r() * 0.61;
            leaf(
              b,
              cx - d * a,
              y + 1.15 * a,
              cz + 0.6 * a,
              r() * tau,
              0.4 + r() * 0.65,
              0.056,
              r,
              0x436544,
            );
          }
        }
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const end = [x - side * (1.5 + r() * 3), h * 0.72, -z + r() * 5 - 2.5];
        b.pipe([x + lean * 0.32, h * 0.32, -z], end, radius * 0.58, -26, k, 0.11, 8);
        b.rope(
          [
            [x, 2.3, -z],
            [x - side * 0.65, 0.85, -z + i * 0.32],
            [x - side * 1.52, 0.25, -z + 2 - i],
          ],
          radius * 0.25,
          -26,
          0x584938,
        );
        if (i === 0)
          b.rope(
            [end, [end[0] - 1, 3 + r() * 2, -z + 1], [x + 1, 7, -z + 3]],
            0.048,
            -21,
            0x66823b,
          );
        for (let j = 0; j < 6; j++) leaf(b, ...end, r() * tau, 1.6 + 2.4 * r(), 0.49, r, 0x5f8939);
      }
    }
  }
  for (let z = -4; z < l.end + 3; z += 0.74 + r()) {
    const q = section(l, z),
      x = q.x + side * (q.half + 1.06);
    crag(b, x, 0.52, -z, 0.7 + r() * 0.8, -25, bamboo ? 0x385353 : 0x465632, r);
    for (let j = 0; j < 8; j++)
      leaf(
        b,
        x,
        1.05,
        -z,
        r() * tau,
        0.44 + r() * (bamboo ? 1.2 : 2.2),
        bamboo ? 0.08 : 0.29,
        r,
        j % 3 ? 0x526d34 : 0x91a451,
      );
  }
}
export function lantern(b, lamps, x, y, z, scale = 1, shade = 0xff4020) {
  const w = 0.31 * scale,
    h = 0.43 * scale;
  b.ball(x, y, z, w, h, w, -29, shade, 0, 14);
  for (const a of [-1, 1])
    b.pipe([x, y + h * a * 0.89, z], [x, y + h * a * 1.1, z], w * 0.62, 3, 0x9d652e, w * 0.56, 12);
  for (let i = 0; i < 8; i++) {
    const dx = w * Math.sin((i * tau) / 8),
      dz = w * Math.cos((i * tau) / 8);
    b.rope(
      [
        [x + dx * 0.55, y - h * 0.84, z + dz * 0.55],
        [x + dx, y, z + dz],
        [x + dx * 0.55, y + h * 0.84, z + dz * 0.55],
      ],
      w * 0.032,
      -24,
      0xa02113,
    );
  }
  b.pipe([x, y - h, z], [x, y - h * 2, z], w * 0.12, -24, 0xe32b12, w * 0.18);
  lamps.push([x, y, z, 3.4 * scale, shade]);
}
function roof(b, x, y, z, span, d) {
  for (let s of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const t = j / 8,
        a = x + s * t * span,
        up = 0.74 * t ** 4;
      b.box(a, y + up, z, span * 0.149, 0.26, d * (1 - 0.1 * t), -22, 0x27333d);
      b.pipe([a, y + up, z + d * 0.52], [a, y + up + 0.47, z], 0.116, -23, 0x545458);
      b.pipe([a, y + up + 0.47, z], [a, y + up, z - d * 0.52], 0.116, -23, 0x545458);
    }
    b.rope(
      [
        [x, y + 0.44, z],
        [x + s * span * 0.65, y + 0.55, z],
        [x + s * span, y + 1.32, z],
        [x + s * span * 1.16, y + 1.73, z],
      ],
      0.11,
      3,
      0xab8858,
    );
  }
  b.box(x, y - 0.25, z, span * 1.73, 0.31, d * 0.81, -24, 0x993b21);
}
function shrine(b, lamps, l, r) {
  const ghost = l.id === 'bamboo';
  for (const side of [-1, 1]) {
    for (let z = 3; z < l.end; z += ghost ? 11.5 : 6.6) {
      const q = section(l, z),
        x = q.x + side * (q.half + 0.45);
      b.pipe([x, 0.54, -z], [x, 4.36, -z], 0.18, -22, 0x8c2b19, 0.139, 10);
      b.box(x - side * 0.45, 4, -z, 1.97, 0.16, 0.21, -23, 0xada071);
      b.pipe([x - side * 1.24, 4, -z], [x - side * 1.24, 3.08, -z], 0.022, -24, 0x9a2811);
      lantern(b, lamps, x - side * 1.24, 2.88, -z, 0.99, ghost ? 0xfc2014 : 0xff7f40);
      if (!ghost) {
        const a = x + side * 2.9;
        b.box(a, 2.38, -z, 4.31, 4.8, 4.26, 1, 0x403740);
        for (let i = -2; i <= 2; i++)
          b.box(a - 2.17 * side, 3.56, -z + 0.68 * i, 0.056, 1.2, 0.19, 4, 0xff6621);
        roof(b, a, 4.9, -z, 3.02, 5.5);
        for (let i = 0; i < 7; i++) {
          const xx = x - side * r() * 0.31;
          b.box(xx, 1.27, -z - i * 0.86, 0.48, 0.63, 0.78, -22, 0x736959);
        }
      }
    }
  }
  const far = -l.end - 5.62;
  roof(b, 0, 5.36, far, 5.5, 2.88);
  for (const s of [-1, 1]) {
    b.pipe([s * 2.4, 0.31, far], [s * 2.4, 5.35, far], 0.28, -24, 0xbf2416);
    lantern(b, lamps, s * 3.36, 3.86, far + 0.71, 1.25);
  }
}
function orbit(b, l, lamps, r) {
  for (let z = 3; z < l.end; z += 12.5) {
    const q = section(l, z);
    for (const s of [-1, 1]) {
      const x = q.x + s * (q.half - 0.4);
      b.pipe([x, 1, -z], [x - s * 0.6, 6, -z], 0.71, -28, 0x8c86a4, 0.49, 6);
      b.pipe([x - s * 0.55, 5.93, -z], [q.x + s * 3.53, 9.5, -z], 0.48, -28, 0x6c6891, 0.53, 6);
      b.pipe([x - s * 0.88, 1.3, -z], [x - s * 1.38, 5.58, -z], 0.037, 4, 0x51eaff);
      for (let i = 0; i < 3; i++)
        b.box(
          x - s * 0.16,
          1.3 + i * 0.38,
          -z + 0.63,
          0.66,
          0.076,
          0.075,
          4,
          i === 1 ? 0xff5472 : 0x75caff,
        );
      lamps.push([x - s * 0.84, 2.4, -z + 0.24, 4.6, 0x65caff]);
      for (let j = 0; j < 6; j++) {
        const a = x + sideShift(s, r),
          height = r() * 6 + 1;
        b.pipe(
          [a, 0.6, -z - j * 2],
          [a + s * 1.76, height, -z - j * 2],
          0.75,
          -22,
          0x4a4263,
          0.084,
          5,
        );
      }
    }
  }
  function sideShift(s, r) {
    return s * (2 + r() * 6);
  }
  for (let i = 0; i < 3; i++) {
    b.add(
      new T.TorusGeometry(4 + i * 0.33, i === 1 ? 0.15 : 0.047, 8, 56).translate(0, 3, -l.end - 6),
      i === 1 ? -23 : 4,
      i === 1 ? 0x8380a9 : 0xc78cff,
    );
  }
}
function enclosure(b, l, lamps, r) {
  const chapel = l.id === 'nave',
    ice = l.id === 'ice',
    wreck = l.id === 'wreck';
  const color = ice ? 0x7ab9d6 : wreck ? 0x995939 : chapel ? 0x807373 : 0x5c6677;
  const high = chapel ? 14 : 10;
  for (let z = -5; z < l.end + 6; z += ice ? 2.36 : 5.68) {
    const q = section(l, z);
    b.box(q.x, high + 1, -z, 32, 1, 6, -22, 0x423d40);
    for (const s of [-1, 1]) {
      const x = q.x + s * q.half;
      b.box(x + s * 4, high * 0.5, -z, 3.7, high + 2, 6, 1, color);
      if (ice) {
        crag(b, x + s * 2.17, 1.1 + r() * 1.7, -z, 2.23 + r() * 0.67, -22, color, r);
        crag(b, x + s * 2.26, 6.7 + r(), -z, 3.1, -23, 0x7fa7be, r);
        for (let i = 0; i < 9; i++) {
          const a = q.x + r() * q.half * s;
          b.pipe(
            [a, 10.7, -z],
            [a + 0.33, 5 + r() * 4, -z - 0.3],
            r() * 0.63,
            -23,
            0x8bcde9,
            0.015,
            6,
          );
        }
        if (r() < 0.44) lamps.push([x - s * 0.75, 0.8, -z, 5.2, 0x4cbbff]);
        continue;
      }
      const h = chapel ? 6.2 : 3.4;
      b.pipe([x, 0.24, -z], [x, h, -z], chapel ? 0.54 : 0.35, -22, color, 0.4, chapel ? 14 : 7);
      for (const y of [1.56, h - 0.22, h]) b.box(x, y, -z, 1.11, 0.21, 1.11, 3, color);
      const arch = [
        [x, h, -z],
        [x - s * 1.56, h + 2.95, -z],
        [q.x + s * 3, h + 4.52, -z],
        [q.x, high - 0.62, -z],
      ];
      b.rope(arch, 0.41, -22, color);
      if (chapel) {
        b.rope(
          arch.map(([i, j, k]) => [i, j - 0.42, k + 0.32]),
          0.056,
          3,
          0xc09d50,
        );
        for (let i = -3; i <= 3; i++) {
          const col = [0xf58551, 0x655bcc, 0xd14161, 0xffdf97][Math.abs(i)];
          b.box(x + s * 1.76, 4.56, -z - 2.86 + i * 0.41, 0.14, 6 - 0.23 * i * i, 0.31, 4, col);
        }
        for (let j = 0; j < 5; j++) {
          const a = x - s * 0.22,
            y = 1.8 + r() * 0.4,
            k = -z + 0.42 + j * 0.17;
          b.pipe([a, 1.18, k], [a, y, k], 0.061, -24, 0xffddba);
          b.ball(a, y + 0.04, k, 0.048, 0.12, 0.048, 4, 0xffbc4d);
        }
        lamps.push([x - s * 0.54, 2, -z + 0.76, 3.4, 0xff8c38]);
      } else if (wreck) {
        for (let j = 0; j < 9; j++)
          b.box(x + s * 0.46, 1.27 + j * 0.68, -z, 1.25, 0.6, 5.8, 0, 0xa46c4b);
        b.add(
          new T.TorusGeometry(0.81, 0.13, 7, 20)
            .rotateY(Math.PI / 2)
            .translate(x - s * 0.48, 4.36, -z),
          3,
          0xab7741,
        );
        b.rope(
          [
            [x, 8, -z],
            [x - s * 3, 5, -z - 1.4],
            [x - s * 4, 9, -z - 4],
          ],
          0.065,
          0,
          0xd4b088,
        );
        lamps.push([x - s * 0.72, 4.36, -z, 3.6, 0xff9537]);
      } else {
        b.box(x - s * 0.48, h + 0.34, -z, 0.081, 0.81, 0.13, 4, l.light);
        lamps.push([x - s * 0.58, h + 0.28, -z, 3.7, l.light]);
        for (let i = 0; i < 3; i++)
          b.pipe(
            [x + s * i * 0.48, 3, -z],
            [x + s * (i * 0.48 + 0.72), 3, -z - 5.7],
            0.195,
            3,
            color,
          );
      }
    }
  }
}
function arrow(scene, p, mat) {
  const b = new Batch();
  for (const s of [-1, 1]) b.pipe([s * 0.46, 0, 0.06], [0, 0, -0.56], 0.084, 4, 0xffbc54, 0.084, 6);
  b.pipe([0, 0, -0.52], [0, 0, 0.67], 0.086, 4, 0xffbc54);
  const sign = b.mesh(mat);
  sign.position.set(p.x, 1.83, -p.z);
  sign.rotation.set(0.57, -p.angle, 0, 'YXZ');
  scene.add(sign);
  return sign;
}
export function landscape(scene, l, b, mat, lamps, r) {
  for (const s of [-1, 1]) {
    banks(b, l, s, r);
    // Break up the far shoreline behind the near silhouettes.
    if (l.sky != null)
      for (let z = -6; z < l.end + 11; z += 2.1) {
        const q = section(l, z);
        const x = q.x + s * (q.half + 5.3 + r() * 3.2);
        crag(b, x, 0.62, -z, 2.8 + r() * 2.7, -25, l.id === 'orbit' ? 0x594a7b : 0x434740, r);
      }
    if (['bamboo', 'jungle', 'glass'].includes(l.id)) grove(b, l, s, r);
  }
  if (l.id === 'hades' || l.id === 'bamboo') shrine(b, lamps, l, r);
  else if (l.id === 'orbit') orbit(b, l, lamps, r);
  else if (l.id === 'jungle') {
    for (let z = 6; z < l.end; z += 10) {
      const q = section(l, z);
      for (const s of [-1, 1]) {
        const x = q.x + s * q.half;
        for (let j = 0; j < 6; j++)
          b.box(x, 1 + j * 0.52, -z, 1.22 - j * 0.08, 0.51, 1.22 - j * 0.08, -25, 0x879164);
        for (const d of [-1, 1])
          b.ball(x + d * 0.17, 3.26, -z + 0.46, 0.081, 0.046, 0.068, 4, 0xffba50);
        lamps.push([x, 3.3, -z + 0.54, 2.6, 0xffb435]);
      }
    }
  } else enclosure(b, l, lamps, r);
  return l.signs.map((p) => arrow(scene, p, mat));
}

// Irregular, softly fading mist layers under the silhouette of each bend.
export function mist(scene, l, noise) {
  const clock = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { smoke: { value: noise }, tint: { value: rgb(l.light) }, clock },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 v;varying vec3 world;
      void main(){v=uv;world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader: `varying vec2 v;varying vec3 world;uniform vec3 tint;uniform sampler2D smoke;uniform float clock;
      void main(){
        vec2 p=world.xy*vec2(.042,.094)+world.z*.17;
        float f=texture2D(smoke,p+clock*.008).r*.66+texture2D(smoke,p*2.5-clock*.013).r*.34;
        float fade=sin(v.x*3.14159)*sin(v.y*3.14159);
        float alpha=fade*fade*smoothstep(.18,.76,f)*smoothstep(1.,9.,distance(world,cameraPosition));
        gl_FragColor=vec4(tint*.61,alpha*.42);
      }`,
  });
  const plane = new T.PlaneGeometry(27, 4.2);
  for (let z = 4; z < l.end; z += 6.4) {
    const haze = new T.Mesh(plane, material),
      q = section(l, z);
    haze.position.set(q.x, 1.32, -z);
    haze.rotation.y = Math.cos(z) * 0.38;
    scene.add(haze);
  }
  return clock;
}
