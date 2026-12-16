import { CRAWL_TIME, CROUCH } from './public/motion.js';
import { STEP, DECK, pose, contains, toWorld, toLocal, clamp, distance } from './public/levels.js';

// Board-local anchors keep feet planted even on rotating platforms. Animals
// never claim a seat or affect player motion, traps, rescues or pursuit.
function roomToStand(b, feet) {
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    if (!contains(b, { x: feet.x + 0.215 * Math.sin(a), z: feet.z + 0.215 * Math.cos(a) }))
      return false;
  }
  return contains(b, feet);
}
export function populate(l) {
  if (!l.original) return [];
  const choices = l.boards.filter((b) => !b.solo && !b.trap);
  const places = [
    [0, 3],
    [0, 7],
    [-6, l.end * 0.38],
    [6, l.end * 0.52],
    [1, l.end * 0.69],
    [-2, l.end * 0.84],
    [0, 11.7],
    [l.n % 2 ? 5 : -5, 3.2],
    [l.n % 2 ? -6 : 6, l.end * 0.64],
  ];
  return places.map(([x, z], id) => {
    choices.sort((a, b) => distance(a, { x, z }) - distance(b, { x, z }));
    const b = choices.shift(),
      q = pose(b, 0);
    const feet = { x: b.w * (id % 2 ? 0.17 : -0.21), z: 0 };
    if (!roomToStand(b, feet)) feet.x = 0;
    return {
      id,
      kind: id >= 6 ? 'doubao' : id % 2 ? 'baby' : 'mouse',
      board: b.id,
      feet,
      ...toWorld(feet, q),
      y: DECK,
      yaw: Math.atan2(-q.x, q.z),
      state: 'idle',
      since: 0,
      vx: 0,
      vz: 0,
    };
  });
}
function change(a, state, t) {
  if (a.state !== state) {
    a.state = state;
    a.since = t;
  }
}
function steer(a, dir) {
  const angle = Math.atan2(dir.x, -dir.z);
  a.yaw += Math.atan2(Math.sin(angle - a.yaw), Math.cos(angle - a.yaw)) * 0.19;
}
// Plan and validate the full segment in board coordinates, including cutouts.
// A changing world pose cannot pull a crawling animal off a spinning plank.
function choosePath(a, b, t) {
  const start = a.feet;
  let best = 0,
    end;
  const angle = 2.4 * (a.id + t);
  for (let i = 0; i < 12; i++) {
    const theta = angle + (i * Math.PI) / 6;
    for (let k = 1; k <= 14; k++) {
      const at = {
        x: start.x + Math.sin(theta) * 0.05 * k,
        z: start.z + Math.cos(theta) * 0.05 * k,
      };
      if (!roomToStand(b, at)) break;
      if (k > best) {
        best = k;
        end = at;
      }
    }
    if (best === 14) break;
  }
  if (best >= 3) {
    a.path = { start, end };
    change(a, 'crawl', t);
  }
  a.nextMove = t + CRAWL_TIME + 4.2 + 2.9 * (1 + Math.sin(t + a.id));
}
function crawl(a, b, q, t) {
  const { start, end } = a.path;
  const age = t - a.since;
  const progress = clamp((age - CROUCH) / (CRAWL_TIME - 2 * CROUCH), 0, 1);
  const point = {
    x: start.x + (end.x - start.x) * progress,
    z: start.z + (end.z - start.z) * progress,
  };
  const goal = toWorld(end, q),
    origin = toWorld(start, q);
  steer(a, { x: goal.x - origin.x, z: goal.z - origin.z });
  if (contains(b, point)) {
    a.feet = point;
    Object.assign(a, toWorld(point, q));
  }
  if (age >= CRAWL_TIME) change(a, 'idle', t);
}
function onBoard(a, b, q, people, t) {
  Object.assign(a, toWorld(a.feet, q));
  let pushed = false;
  for (const p of people) {
    if (p.floor !== a.board || p.wet || p.down || p.done || Math.hypot(p.vx, p.vz) < 0.08) continue;
    const d = distance(a, p);
    const contact = p.avatar === 'peach' ? 0.54 : 0.44;
    if (d >= contact) continue;
    const dx = a.x - p.x,
      dz = a.z - p.z;
    const speed = Math.hypot(p.vx, p.vz),
      fx = p.vx / speed,
      fz = p.vz / speed;
    if (dx * fx + dz * fz < -0.015) continue;
    // Move with the shoulder at contact, with a little lateral slide for a glancing bump.
    const nx = dx / Math.max(d, 0.08),
      nz = dz / Math.max(d, 0.08);
    a.vx = (0.8 * fx + 0.23 * nx) * speed;
    a.vz = (0.8 * fz + 0.23 * nz) * speed;
    const step = Math.min(STEP, Math.max(0.003, (contact - d) / speed));
    a.x += a.vx * step;
    a.z += a.vz * step;
    steer(a, { x: -a.vx, z: -a.vz });
    if (a.state !== 'push') p.kick = t;
    a.touched = t;
    a.nextMove = t + 7.5;
    change(a, 'push', t);
    pushed = true;
    break;
  }
  // Only a player's contact can impart this brief slide, even mid-crawl.
  if (!pushed && a.state === 'push' && t - a.touched <= 0.26) {
    a.vx *= 0.96;
    a.vz *= 0.96;
    a.x += a.vx * STEP;
    a.z += a.vz * STEP;
    pushed = true;
  }
  if (!pushed) {
    if (a.state === 'push' && t - a.touched > 0.34) change(a, 'idle', t);
    if (a.state === 'push') return;
    if (!people.length && a.state === 'idle') {
      a.nextMove = undefined;
      return;
    }
    a.nextMove ??= t + 3.3 + ((a.id * 2.76 + b.id * 0.71) % 6);
    if (a.state === 'idle' && people.length && t >= a.nextMove) choosePath(a, b, t);
    if (a.state === 'crawl') {
      crawl(a, b, q, t);
      return;
    }
    let target = null,
      near = 4.2;
    for (const p of people) {
      const d = distance(p, a);
      if (!p.done && !p.down && d > 0.17 && d < near) {
        target = p;
        near = d;
      }
    }
    const heading = q.a - b.a + Math.atan2(-b.x, b.z);
    steer(
      a,
      target
        ? { x: target.x - a.x, z: target.z - a.z }
        : { x: Math.sin(heading), z: -Math.cos(heading) },
    );
    return;
  }
  a.feet = toLocal(a, q);
  if (!contains(b, a.feet)) {
    const k = 1.4 / Math.max(0.05, Math.hypot(a.vx, a.vz));
    a.vx *= k;
    a.vz *= k;
    change(a, 'fall', t);
  }
}
// Find the rail along the line back to the board. All chosen planks are
// permanent, and the central part of their outline is walkable.
function handhold(a, b, q) {
  const r = toLocal(a, q),
    len = Math.hypot(r.x, r.z) || 1;
  const unit = { x: r.x / len, z: r.z / len };
  if (len === 1 && !r.x && !r.z) unit.z = -1;
  const at = (d) => ({ x: unit.x * d, z: unit.z * d });
  let lo = 0,
    hi = b.sweep + 0.35;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (contains(b, at(mid))) lo = mid;
    else hi = mid;
  }
  let landing = Math.max(0, lo - 0.36);
  while (landing > 0 && !roomToStand(b, at(landing))) landing = Math.max(0, landing - 0.05);
  return { outside: at(lo + 0.15), inside: at(landing) };
}
function recover(a, b, q, t) {
  const age = t - a.since;
  if (a.state === 'fall') {
    a.z += a.vz * STEP;
    a.x += a.vx * STEP;
    a.y = DECK + age * 1.03 - 7.85 * age * age;
    if (a.y <= -0.21) {
      a.y = -0.21;
      change(a, 'splash', t);
    }
    return;
  }
  if (a.state === 'splash') {
    a.y = -0.21 + Math.sin(age * 16) * 0.045;
    if (age > 1.85) {
      a.grip = handhold(a, b, q);
      a.from = { x: a.x, z: a.z };
      a.travel = clamp(distance(a, toWorld(a.grip.outside, q)) / 1.1, 0.42, 1.65);
      change(a, 'swim', t);
    }
    return;
  }
  if (a.state === 'swim') {
    const to = toWorld(a.grip.outside, q),
      f = clamp(age / a.travel, 0, 1);
    a.x = a.from.x + (to.x - a.from.x) * f;
    a.z = a.from.z + (to.z - a.from.z) * f;
    a.y = -0.195 + 0.028 * Math.sin(age * 12);
    steer(a, { x: q.x - a.x, z: q.z - a.z });
    if (f >= 1) change(a, 'climb', t);
    return;
  }
  const f = clamp(age / 0.82, 0, 1),
    h = clamp((f - 0.24) / 0.76, 0, 1);
  const { outside, inside } = a.grip;
  const u = h * h * (3 - 2 * h);
  Object.assign(
    a,
    toWorld(
      { x: outside.x + (inside.x - outside.x) * u, z: outside.z + (inside.z - outside.z) * u },
      q,
    ),
  );
  a.y = -0.19 + (DECK + 0.19) * f + 0.23 * Math.sin(f * Math.PI);
  steer(a, { x: q.x - a.x, z: q.z - a.z });
  if (f >= 1) {
    a.feet = inside;
    a.y = DECK;
    a.vx = a.vz = 0;
    a.nextMove = t + 5;
    change(a, 'idle', t);
  }
}
export function tickCompanions(pool, people, t) {
  for (const a of pool.critters) {
    const b = pool.l.boards[a.board],
      q = pose(b, t);
    if (a.state === 'idle' || a.state === 'push' || a.state === 'crawl')
      onBoard(a, b, q, people, t);
    else recover(a, b, q, t);
  }
}
export function companionsFrame(pool) {
  const round = (x) => Math.round(x * 1000) / 1000;
  return pool.critters.map(({ id, kind, board, x, y, z, yaw, state, since }) => ({
    id,
    kind,
    board,
    x: round(x),
    y: round(y),
    z: round(z),
    yaw: round(yaw),
    state,
    since: round(since),
  }));
}
