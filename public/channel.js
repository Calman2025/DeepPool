// Each cross-section is used by the water, retaining walls, camera and simulation.
// The course is stored in world metres. Openings at both ends align to the doors.
export function makeChannel(length, width, bends, pinch) {
  const nodes = [0, 0, ...bends, 0, 0];
  let s = 0;
  const rows = [];
  for (let i = 0; i <= Math.ceil(length * 2); i++) {
    const u = i / Math.ceil(length * 2),
      z = u * length;
    const v = u * (nodes.length - 3),
      k = Math.min(Math.floor(v), nodes.length - 4),
      t = v - k;
    const [a, b, c, d] = nodes.slice(k, k + 4);
    const x = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    const half = width - pinch * Math.pow(Math.sin(Math.PI * u * 2), 4);
    if (i) s += Math.hypot(x - rows[i - 1].x, z - rows[i - 1].z);
    rows.push({ x, z, half, s });
  }
  return rows;
}
function mix(a, b, t) {
  const lerp = (key) => a[key] + (b[key] - a[key]) * t;
  return { x: lerp('x'), z: lerp('z'), half: lerp('half'), s: lerp('s') };
}
export function section(l, z) {
  const rows = l.channel;
  if (!rows) return { x: 0, half: l.half, z, s: z };
  if (z <= 0) return rows[0];
  if (z >= l.end) return rows.at(-1);
  const index = (z / l.end) * (rows.length - 1);
  const i = Math.min(rows.length - 2, Math.floor(index));
  return mix(rows[i], rows[i + 1], index - i);
}
export function confine(l, x, z, inset = 0.27) {
  const q = section(l, z),
    r = q.half - inset;
  return Math.min(q.x + r, Math.max(x, q.x - r));
}
export function along(rows, s) {
  const index = rows.findIndex((r) => r.s >= s);
  if (index < 0) return rows.at(-1);
  if (!index) return rows[0];
  const a = rows[index - 1],
    b = rows[index];
  return mix(a, b, (s - a.s) / (b.s - a.s));
}
export function navigation(l, p, door) {
  if (!l.channel || p.z >= l.end)
    return { dx: -p.x, dz: l.end + door - p.z, left: Math.hypot(p.x, l.end + door - p.z) };
  const row = section(l, p.z),
    length = l.channel.at(-1).s;
  const next = along(l.channel, row.s + 9);
  return {
    dx: next.x - p.x,
    dz: next.z - p.z + Math.max(0, row.s + 9 - length),
    left: length - row.s + door + Math.max(0, -p.z),
  };
}
export function windingBoards(channel, lanes, rand) {
  const points = [],
    paths = [];
  const length = channel.at(-1).s;
  const steps = Math.round((length - 6.6) / 4.58);
  for (let lane = 0; lane < lanes; lane++) {
    const path = [];
    for (let i = 0; i <= steps; i++) {
      const s = 3.1 + (i * (length - 6.6)) / steps,
        row = along(channel, s);
      const offset = lanes === 1 ? 0 : lane ? 4.65 : -0.45;
      const first = i === 0,
        last = i === steps;
      const id = points.length;
      // Both lanes follow the same arc, staggered by a small lateral meander.
      const drift = offset + (first || last ? 0 : (rand() - 0.5) * 0.69);
      const x = first ? lane * 4.85 : row.x + drift;
      const z = first ? 3.02 : row.z;
      points.push({ id, x, z, first, last, side: lane });
      path.push(id);
    }
    paths.push(path);
  }
  return { points, paths };
}
