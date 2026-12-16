import { STEP, DECK, pose, toLocal, toWorld, broken, surface, clamp } from './levels.js';

export const WATER_JUMP = 8.46;
export const WATER_LINE = -0.94;
export const FOOT = 0.15;

// Hysteresis keeps small finger tremors from alternating between walking and stopping.
// Only direction leaves the stick. The same unit vector is used by the keyboard.
export function stickDirection(x, z, radius, prevX = 0, prevZ = 0) {
  const r = Math.hypot(x, z);
  const moving = !!(prevX || prevZ);
  if (!r || r <= radius * (moving ? 0.11 : 0.18)) return { x: 0, z: 0 };
  // Keep small course corrections, including those just off a cardinal axis.
  if (moving && (x * prevX + z * prevZ) / r > 0.99998) return { x: prevX, z: prevZ };
  return { x: x / r, z: z / r };
}

// Only the direction at takeoff and the player's current input affect velocity.
// Stick travel never contributes to speed. No world or platform data enters here.
export function launch(input, swimming, slow) {
  const length = Math.hypot(input.x, input.z) || 1;
  const scale = slow && !swimming ? 0.55 : 1;
  const impulse = ((swimming ? 1.65 : 5.25) * scale) / length;
  return { x: input.x * impulse, z: input.z * impulse, steering: (swimming ? 2.5 : 2.12) * scale };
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
