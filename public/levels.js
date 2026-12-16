import { makeChannel, windingBoards, section } from './channel.js';
// Metres. Positive z points toward the far shore. The renderer maps z to -Z.
export const STEP = 1 / 60,
  DECK = 0.31,
  RUN = 5.6,
  JUMP = 7.55,
  GRAVITY = 20;
export const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const pad = (x) => String(x).padStart(2, '0');
export function random(seed) {
  let x = seed | 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) | 0;
    return (x >>> 0) / 4294967296;
  };
}
const styles = [
  // Name, water, lights, wood tint, fog, visibility, clue
  [
    '废弃泳馆',
    0x0a535b,
    0x9df5fc,
    0xffdfbf,
    0x204047,
    66,
    '推方向起跳，早松方向跳得近，落地松手停步。',
  ],
  ['排水暗渠', 0x143e68, 0x97beff, 0xe9ebff, 0x1b324c, 59, '木板的间距变大了，留意起跳的位置。'],
  [
    '锈蚀泵房',
    0x4e281a,
    0xffb56f,
    0xf6b483,
    0x45271e,
    52,
    '有些木板会横移，落地后会带着你一起移动。',
  ],
  ['冷凝井', 0x154453, 0xb8edff, 0xb8d6ed, 0x1f3947, 46, '长木板会转动，尽量落在靠近中心的位置。'],
  [
    '沉船仓',
    0x203f37,
    0xffd99b,
    0xd9bc8c,
    0x233831,
    39,
    '有红色裂纹的木板会断裂，踩上后迅速跳开。',
  ],
  ['泥沼池', 0x37451a, 0xd4e586, 0xc6d486, 0x30381b, 35, '泥沼会拖慢脚步，上板后等淤泥消退再跳。'],
  [
    '毒雾温室',
    0x0a3724,
    0x8ae6bf,
    0xb4caa6,
    0x0c291f,
    29,
    '在雾里找稳固的落脚点，避开沼泽和裂板。',
  ],
  ['血色蓄水厅', 0x500e17, 0xff8870, 0xe7aca4, 0x2c1016, 23, '看准木板旋转的节奏，避开裂纹。'],
  [
    '断电深井',
    0x10182e,
    0x9fb4ff,
    0xc3bcda,
    0x060a14,
    15,
    '只能看见近处的木板，用上方的方位标寻找出口。',
  ],
  [
    '无光之渊',
    0x061921,
    0x89e3ed,
    0xc2cfd2,
    0x010407,
    10.8,
    '最后一段水路。听清脚步声，保持朝向。',
  ],

  ['丛林水池', 0x243c22, 0xffdd92, 0xd3c598, 0x35452d, 43, '藤蔓后有动静。小心藏在水里的哥布林。'],
  [
    '外星世界',
    0x112652,
    0x98cfff,
    0xc8bcff,
    0x29204e,
    58,
    '沿蓝光闸门前进，别让水下的触须追上你。',
  ],
  ['地府水池', 0x460e12, 0xff9c75, 0xe7b69e, 0x471620, 47, '锁链响起时，黑白无常正向你索命。'],
  [
    '竹林深处',
    0x0b3031,
    0x8bc4ca,
    0xd4b899,
    0x14333a,
    38,
    '落水惊红轿，唢呐催人归。趁轿帘未开，跳回木板或岸上。',
  ],
  ['极夜冰窟', 0x104860, 0x95f6ff, 0xd6f2ff, 0x15384b, 37, '冰柱倒影下有暗流，当心转动的板。'],
  [
    '沉没教堂',
    0x282037,
    0xf3ac8a,
    0xffdbb9,
    0x291b30,
    34,
    '循钟声穿过拱廊，别在开裂的木板上停留。',
  ],
];
const names = [
  'pool',
  'drain',
  'pump',
  'well',
  'wreck',
  'marsh',
  'glass',
  'blood',
  'outage',
  'abyss',
  'jungle',
  'orbit',
  'hades',
  'bamboo',
  'ice',
  'nave',
];
const courses = {
  // Length, half-width at the shores, bend offsets, pinch, lane count, difficulty, hunter, vista.
  drain: [51, 8.65, [4.5, -3.6], 1.05, 2, 2, 'dragon'],
  wreck: [58, 9.1, [-4.5, 4.2], 1.2, 2, 5, 'dragon'],
  glass: [63, 8.8, [5.5, -4.6], 1.25, 2, 7, 'doubao'],
  jungle: [49, 6.8, [-6.6, 4.8], 2.2, 1, 3, 'goblin', 0],
  orbit: [56, 8.7, [4.5, -4], 0.8, 2, 4, 'alien', 1],
  hades: [55, 7.5, [-4.2, 6.7], 2.9, 1, 5, 'wardens', 2],
  bamboo: [52, 6.0, [5.3, -6.2], 2, 1, 3, 'bride', 3],
  ice: [61, 6.6, [5.8, -4.4, 4.6], 2.5, 1, 6, 'frost'],
  nave: [60, 9.6, [-3.8, 3.8], 0.65, 2, 7, 'keeper'],
};
// Outlines are in local x and forward z. Rendering, collision and nail placement
// all read the same polygon, including the missing corners of the L and T.
const profiles = {
  deck: [
    [-0.95, -1],
    [0.9, -1],
    [1, -0.91],
    [1, 0.87],
    [0.89, 1],
    [-0.95, 1],
    [-1, 0.93],
    [-1, -0.9],
  ],
  beam: [
    [-1, -1],
    [0.99, -0.97],
    [0.955, -0.29],
    [1, 0.06],
    [0.97, 1],
    [-1, 1],
  ],
  chip: [
    [-1, -0.89],
    [-0.3, -1],
    [0.97, -0.95],
    [1, 0.91],
    [-0.84, 1],
    [-1, 0.77],
  ],
  wedge: [
    [-1, -0.92],
    [1, -0.86],
    [0.36, 0.97],
    [-0.41, 1],
  ],
  elbow: [
    [-1, -1],
    [1, -1],
    [1, 0.27],
    [0.24, 0.27],
    [0.24, 1],
    [-1, 1],
  ],
  tee: [
    [-1, -1],
    [1, -1],
    [1, 0.03],
    [0.37, 0.03],
    [0.37, 1],
    [-0.37, 1],
    [-0.37, 0.03],
    [-1, 0.03],
  ],
  slant: [
    [-1, -1],
    [0.52, -1],
    [1, 1],
    [-0.58, 1],
  ],
  broken: [
    [-1, -0.89],
    [1, -1],
    [0.67, -0.49],
    [0.91, -0.36],
    [0.48, 0.05],
    [0.71, 0.14],
    [0.45, 0.73],
    [0.48, 0.97],
    [-1, 1],
  ],
  hex: [
    [-1, -0.24],
    [-0.44, -1],
    [0.59, -0.89],
    [1, 0.26],
    [0.31, 0.98],
    [-0.77, 0.8],
  ],
};
const sizes = {
  deck: [2.0, 2.9, 1.45, 2.08],
  beam: [3.4, 4.9, 0.74, 1.08],
  chip: [0.73, 0.92, 0.74, 0.92],
  wedge: [1.8, 2.6, 1.46, 2.1],
  elbow: [2.06, 2.7, 1.85, 2.5],
  tee: [2.12, 2.9, 1.81, 2.26],
  slant: [1.55, 2.6, 1.04, 1.75],
  broken: [1.4, 2.3, 0.87, 1.54],
  hex: [1.19, 1.88, 1.05, 1.82],
};

// A winding path has independent step lengths and headings. Reject a whole
// candidate if it crowds a previous path or leaves too wide a final jump.
function trace(side, existing, end, n, rand) {
  for (let attempt = 0; attempt < 600; attempt++) {
    const trail = [{ x: side * (5.22 + rand() * 0.63), z: side ? 2.7 + rand() * 1.93 : 3.02 }];
    let prev = trail[0];
    const bias = side * (8.2 + 1.5 * rand());
    while (end - prev.z > 5.22) {
      let next;
      for (let tryStep = 0; tryStep < 38; tryStep++) {
        const dx = clamp((rand() - 0.5) * 6.6 + 0.48 * (bias - prev.x), -3.36, 3.36);
        const step = 4.11 + rand() * 0.99 + 0.047 * n;
        let dz = Math.sqrt(step * step - dx * dx);
        if (!side && trail.length === 1) dz = 4.23;
        if (end - prev.z - dz < 2.65) dz = end - prev.z - 2.65;
        const cand = {
          x: prev.x + (!side && trail.length === 1 ? (rand() - 0.5) * 1.48 : dx),
          z: prev.z + dz,
        };
        if (Math.abs(cand.x) > 13.76 || distance(prev, cand) < 3.8 || distance(prev, cand) > 5.55)
          continue;
        if (existing.some((b) => distance(b, cand) < 3.9)) continue;
        next = cand;
        break;
      }
      if (!next) break;
      trail.push(next);
      prev = next;
    }
    if (end - prev.z <= 5.22) return trail;
  }
  throw Error('Unreachable shore on stage ' + n);
}
function scatter(n, end, rand) {
  const points = [],
    paths = [];
  for (const side of [0, -1, 1]) {
    const trail = trace(side, points, end, n, rand);
    paths.push(
      trail.map((p, j) => {
        const id = points.length;
        points.push({ ...p, id, first: !j, last: j === trail.length - 1, side });
        return id;
      }),
    );
  }
  // Let both outside routes meet the middle again. Add a stepping stone only
  // when a gap has no direct crossing, leaving deliberate stretches of open water.
  for (const path of paths.slice(1)) {
    const center = paths[0].map((i) => points[i]);
    const outer = path.map((i) => points[i]);
    for (const target of [0.36, 0.76]) {
      const choice = [];
      for (const a of center)
        for (const b of outer) {
          const z = (a.z + b.z) / 2,
            gap = distance(a, b);
          if (Math.abs(z - end * target) > end * 0.16 || Math.abs(a.z - b.z) > 6.3) continue;
          choice.push({ x: (a.x + b.x) / 2, z, gap, a, b });
        }
      if (choice.some((c) => c.gap < 5.66)) continue;
      const candidates = choice.filter(
        (c) => c.gap >= 7.9 && c.gap <= 10.7 && points.every((q) => distance(c, q) > 3.86),
      );
      candidates.sort((a, b) => Math.abs(a.z - end * target) - Math.abs(b.z - end * target));
      const c = candidates[0];
      if (c) points.push({ id: points.length, x: c.x, z: c.z, bridge: true, side: Math.sign(c.x) });
    }
  }
  return { points, paths };
}
const templates = styles.map(([name, water, light, wood, fog, range, hint], i) => {
  const id = names[i],
    course = courses[id],
    original = i < 10 ? i + 1 : null;
  const n = course?.[5] ?? original,
    rand = random(13917 + (i + 1) * 3214),
    end = course?.[0] ?? 33.7 + 4.43 * i,
    half = course?.[1] ?? 17.525;
  const channel = course && makeChannel(end, half, course[2], course[3]);
  const { points, paths } = channel
    ? windingBoards(channel, course[4], rand)
    : scatter(n, end, rand);
  const bag = [
    'beam',
    'broken',
    'wedge',
    'chip',
    'tee',
    'deck',
    'slant',
    'beam',
    'hex',
    'elbow',
    'chip',
    'deck',
  ];
  const boards = [];
  const pick = (lo, hi) => lo + (hi - lo) * rand();
  const phase = (rand() * bag.length) | 0;
  for (const p of points) {
    const { id, first, last } = p;
    let shape = bag[(id + phase) % bag.length];
    if (id === 0) shape = 'deck';
    else if (id === 1) shape = 'beam';
    else if (id === 2) shape = n <= 2 ? 'hex' : 'chip';
    else if (first) shape = p.side < 0 ? 'elbow' : 'slant';
    else if (last) shape = shape === 'chip' ? 'hex' : shape;
    else if (p.bridge) shape = rand() < 0.5 ? 'chip' : 'broken';
    if (n > 5 && !first && !last && id % 9 === 0) shape = 'chip';
    const solo = shape === 'chip';
    const isBeam = shape === 'beam';
    const moving = n >= 3 && !first && !p.bridge && rand() < 0.2 + n * 0.028;
    const spinning =
      n >= 4 && !first && !solo && !p.bridge && rand() < (isBeam ? 0.72 : 0.12 + n * 0.019);
    const trap =
      n >= 5 &&
      !first &&
      !last &&
      !solo &&
      !p.bridge &&
      !boards[id - 1]?.trap &&
      rand() < 0.13 + n * 0.027;
    const size = sizes[shape],
      scale = solo || isBeam ? 1 : 1 - (n - 1) * 0.012;
    let w = pick(size[0], size[1]) * scale,
      d = pick(size[2], size[3]) * scale;
    if (id === 0) {
      w = 2.63;
      d = 2.32;
    }
    if (id === 1) {
      w = 3.95;
      d = 1.03;
    }
    const a = id === 0 ? -0.16 : id === 1 ? 1.26 : pick(-1.53, 1.53);
    const move = moving ? pick(0.23, 0.41) : 0;
    const spin = spinning ? (rand() > 0.5 ? 1 : -1) * pick(0.33, 0.73) : 0;
    const room = Math.min(
      p.z - 0.34,
      end - p.z - 0.34,
      ...(!channel
        ? [half - Math.abs(p.x) - 1.93]
        : channel.map(
            (q) => Math.hypot(Math.max(0, q.half - Math.abs(q.x - p.x)), q.z - p.z) - 0.36,
          )),
      ...points
        .filter((q) => q.id !== id)
        .map((q) => distance(q, p) - (boards[q.id]?.sweep ?? 1.6) - 0.23),
    );
    let radius = 0.5 * Math.hypot(w, d);
    const fit = Math.min(1, (room - move) / radius);
    w *= fit;
    d *= fit;
    radius *= fit;
    const outline = profiles[shape].map(([u, v]) => [u * w * 0.5, v * d * 0.5]);
    boards.push({
      ...p,
      w,
      d,
      a,
      shape,
      outline,
      solo,
      radius,
      sweep: radius + move,
      move,
      spin,
      speed: pick(0.71, 1.28),
      phase: rand() * Math.PI * 2,
      trap,
    });
  }
  for (const b of boards)
    b.links = boards.filter((q) => q !== b && distance(q, b) <= 5.95).map((q) => q.id);
  const hunterKind = course?.[6] ?? (n < 6 ? 'dragon' : n % 2 ? 'doubao' : 'mouse');
  const bride = hunterKind === 'bride';
  let rest,
    score = -Infinity;
  const focus = bride ? end * 0.47 : channel ? end * 0.32 : end - 5;
  for (let z = focus - 2.5; z <= focus + 2.5; z += 0.25) {
    const q = section({ channel, half, end }, z);
    for (let x = q.x - q.half + 1.8; x <= q.x + q.half - 1.8; x += 0.25) {
      const clearance = Math.min(
        ...boards.map((b) => distance({ x, z }, b) - b.sweep),
        q.half - Math.abs(q.x - x),
      );
      const value =
        Math.min(clearance, 3.2) -
        0.14 * Math.abs(x - q.x - (channel ? -3 : 4.8)) -
        0.1 * Math.abs(z - focus);
      if (value > score) {
        score = value;
        rest = { x, z };
      }
    }
  }
  const signs = channel
    ? course[2].slice(0, 2).map((turn, i) => {
        const z = (end * (i + 1)) / (course[2].length + 1);
        const q = section({ channel, half, end }, z);
        const side = Math.sign(turn);
        const next = section({ channel, half, end }, z + 7);
        return { x: q.x + side * (q.half - 0.78), z, angle: Math.atan2(next.x - q.x, 7) };
      })
    : [];
  return {
    id,
    original,
    stage: n,
    channel,
    signs,
    sky: course?.[7],
    name,
    hunterKind,
    hunterName: {
      dragon: '暗黑奶龙',
      mouse: '暗影鼠',
      doubao: '暗影豆包',
      goblin: '哥布林',
      alien: '异星潜伏者',
      wardens: '黑白无常',
      bride: '鬼新娘',
      frost: '裂冰幽灵',
      keeper: '守钟人',
    }[hunterKind],
    water,
    light,
    wood,
    fog,
    range,
    hint,
    half,
    boards,
    paths,
    end,
    rest,
    swamp: [6, 7, 10].includes(original),
  };
});

// The host chooses once per save directory. Stable scene IDs survive reordering.
export function campaign(seed) {
  const rng = random(seed);
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const list = templates.slice(0, 10);
  const extras = [...shuffle(templates.slice(10, 14)), ...shuffle(templates.slice(14))];
  const slots = [
    [2, 3],
    [4, 5],
    [6, 8],
    [9, 11],
    [12, 13],
    [14, 15],
  ];
  for (const [i, [lo, hi]] of slots.entries())
    list.splice(lo - 1 + Math.floor(rng() * (hi - lo + 1)), 0, extras[i]);
  return list.map((l, i) => ({ ...l, n: i + 1 }));
}
export let LEVELS = campaign(13917);
export function loadCampaign(seed) {
  LEVELS = campaign(seed);
}

export function pose(b, t) {
  return {
    x: b.x + b.move * Math.sin(t * b.speed + b.phase),
    z: b.z + b.move * 0.32 * Math.cos(t * b.speed + b.phase),
    a: b.a + b.spin * t,
  };
}
export function toLocal(p, q) {
  const c = Math.cos(q.a),
    s = Math.sin(q.a),
    dx = p.x - q.x,
    dz = p.z - q.z;
  return { x: c * dx + s * dz, z: c * dz - s * dx };
}
export function toWorld(p, q) {
  const c = Math.cos(q.a),
    s = Math.sin(q.a);
  return { x: q.x + c * p.x - s * p.z, z: q.z + s * p.x + c * p.z };
}
export function contains(b, { x, z }, extra = 0) {
  if (Math.abs(x) > b.w * 0.5 + extra || Math.abs(z) > b.d * 0.5 + extra) return false;
  let odd = false;
  for (let i = 0, j = b.outline.length - 1; i < b.outline.length; j = i++) {
    const [ax, az] = b.outline[j],
      [bx, bz] = b.outline[i];
    const dx = bx - ax,
      dz = bz - az;
    if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) odd = !odd;
    const k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    if ((x - ax - k * dx) ** 2 + (z - az - k * dz) ** 2 <= extra * extra) return true;
  }
  return odd;
}
export function broken(pool, b, t) {
  const stamp = pool.cracks.get(b.id);
  return stamp !== undefined && t >= stamp + 0.84 && t < stamp + 6.1;
}
// A negative id identifies the starting (-1) or exit (-2) bank. null means water.
export function surface(pool, p, t, extra = 0.115) {
  if (p.z <= extra) return -1;
  if (p.z >= pool.l.end - extra) return -2;
  for (const b of pool.l.boards) {
    if (
      Math.abs(p.z - b.z) > b.sweep + extra ||
      Math.abs(p.x - b.x) > b.sweep + extra ||
      broken(pool, b, t)
    )
      continue;
    if (contains(b, toLocal(p, pose(b, t)), extra)) return b.id;
  }
  return null;
}
export function nearest(pool, p, t, stableOnly = false) {
  let best = null,
    d = Infinity;
  for (const b of pool.l.boards) {
    if (
      pool.seats?.has(b.id) ||
      broken(pool, b, t) ||
      (stableOnly && (pool.cracks.has(b.id) || b.trap))
    )
      continue;
    const q = pose(b, t),
      dd = distance(q, p);
    if (dd < d) {
      d = dd;
      best = { ...q, id: b.id, dist: d };
    }
  }
  return best;
}
// Fast close-range pounce, with time to swim back to a plank from far away.
export const chaseTime = (d, end) =>
  Math.min(5.8, 0.32 + Math.min(d, 8) * 0.135 + (Math.max(0, d - 8) * 4.4) / (end - 8));
