import {
  STEP,
  DECK,
  GRAVITY,
  JUMP,
  SPRINT,
  RUN,
  pose,
  toLocal,
  toWorld,
  broken,
  contains,
  surface,
  clamp,
} from './levels.js';

export const WATER_JUMP = 8.46;
export const WATER_LINE = -0.94;
export const FOOT = 0.15;

// Hysteresis keeps small finger tremors from alternating between walking and stopping.
// Only direction leaves the stick. The same unit vector is used by the keyboard.
export function stickDirection(x, z, radius, prevX = 0, prevZ = 0) {
  const r = Math.hypot(x, z);
  const moving = !!(prevX || prevZ);
  if (r <= radius * (moving ? 0.16 : 0.26)) return { x: 0, z: 0 };
  if (Math.abs(x) < 0.13 * r) x = 0;
  if (Math.abs(z) < 0.13 * r) z = 0;
  const len = Math.hypot(x, z);
  if (moving && (x * prevX + z * prevZ) / len > 0.9994) return { x: prevX, z: prevZ };
  return { x: x / len, z: z / len };
}

// Same semi-implicit Euler integration as the authority, including the takeoff tick.
function flightTime(vy, y) {
  const v = vy - 0.5 * GRAVITY * STEP;
  const time = (v + Math.sqrt(Math.max(0, v * v + 2 * GRAVITY * (y - DECK)))) / GRAVITY;
  return Math.ceil(time / STEP) * STEP;
}

// Shared by the preview and server. Never accept a client-provided target.
export function planJump(pool, p, input, t) {
  const wet = p.wet,
    speed = wet ? 4.75 : RUN * (p.slow > t ? 0.45 : 1);
  const duration = flightTime(wet ? WATER_JUMP : JUMP, p.y);
  const reach = duration * (wet || p.slow > t ? speed : SPRINT);
  const then = t + duration - STEP;
  const len = Math.hypot(input.x, input.z);
  const u = len ? input.x / len : 0,
    v = len ? input.z / len : 0;
  const free = { vx: u * speed, vz: v * speed, target: null };
  if (!len && !wet) return free;
  let best = Infinity,
    target = null;
  for (const b of pool.l.boards) {
    if (
      b.id === p.floor ||
      Math.abs(p.z - b.z) > reach + b.sweep ||
      broken(pool, b, t) ||
      broken(pool, b, then) ||
      pool.seats.has(b.id)
    )
      continue;
    const q = pose(b, then),
      dx = q.x - p.x,
      dz = q.z - p.z;
    const d = Math.hypot(dx, dz);
    // A swimmer may already be under the plank. Continuing to hold forward
    // should lift them onto it, even after the centre has passed overhead.
    if (wet && d <= reach && contains(b, toLocal(p, pose(b, t)), FOOT)) {
      target = { id: b.id, x: q.x, z: q.z };
      best = 0;
      break;
    }
    if (!len) {
      if (d <= 2.82 && d < best) {
        best = d;
        target = { id: b.id, x: q.x, z: q.z };
      }
      continue;
    }
    const ahead = dx * u + dz * v,
      side = Math.abs(dx * v - dz * u);
    if (ahead < 0.15 || ahead > reach + b.radius) continue;
    // Centre hits have priority. Aim at a safe interior point on the near end
    // when only part of a long or oblique board is in range.
    const direct = side <= Math.min(1.22, ahead * (wet ? 0.45 : 0.29) + 0.08);
    let point;
    if (direct && d <= reach) point = q;
    else {
      const close = Math.min(ahead, reach);
      if (side > b.radius + 0.12) continue;
      for (let i = 0; i <= Math.ceil(b.radius / 0.1); i++) {
        for (const sign of i ? [-1, 1] : [1]) {
          const r = close + sign * i * 0.1;
          if (r < 0.25 || r > reach) continue;
          const at = { x: p.x + u * r, z: p.z + v * r };
          const feet = toLocal(at, q);
          if (!contains(b, feet)) continue;
          const safe = toWorld({ x: feet.x * 0.79, z: feet.z * 0.79 }, q);
          point =
            Math.hypot(safe.x - p.x, safe.z - p.z) <= reach && contains(b, toLocal(safe, q))
              ? safe
              : at;
          break;
        }
        if (point) break;
      }
    }
    const score = d + side * 1.8;
    if (point && score < best) {
      best = score;
      target = { id: b.id, x: point.x, z: point.z };
    }
  }
  // A nearby shore is also a valid destination. Never select the bank we left.
  const sign = len ? Math.sign(v) : p.z < pool.l.end / 2 ? -1 : 1;
  const id = sign < 0 ? -1 : -2;
  const gap = sign < 0 ? p.z : pool.l.end - p.z;
  const forward = len ? Math.abs(v) : 1;
  if (
    forward > 0.1 &&
    id !== p.floor &&
    gap >= 0 &&
    gap <= reach * forward &&
    (len ? gap / forward < best : !target && gap < 1.7)
  ) {
    const r = Math.min(reach, (gap + 0.58) / forward);
    target = {
      id,
      x: clamp(p.x + u * r, 0.27 - pool.l.half, pool.l.half - 0.27),
      z: p.z + sign * forward * r,
    };
  }
  if (!target) return free;
  if (target.id >= 0) target.at = then;
  return { vx: (target.x - p.x) / duration, vz: (target.z - p.z) / duration, target };
}

// Intersect the descending foot sweep with the deck at the fractional time
// of impact. Carry that contact through the rest of the moving board's step.
export function touchdown(pool, from, p, t) {
  if (p.vy > 0 || p.y > DECK || from.y < DECK - 0.001) return null;
  const f = clamp((from.y - DECK) / Math.max(1e-8, from.y - p.y), 0, 1);
  const hit = { x: from.x + (p.x - from.x) * f, z: from.z + (p.z - from.z) * f };
  const at = t - (1 - f) * STEP;
  const id = surface(pool, hit, at, FOOT);
  if (id === null) return null;
  if (id < 0) return { id, ...hit };
  const b = pool.l.boards[id];
  if (broken(pool, b, t)) return null;
  return { id, ...toWorld(toLocal(hit, pose(b, at)), pose(b, t)) };
}
