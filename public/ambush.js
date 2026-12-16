import { clamp, distance, STEP } from './levels.js';
import { confine } from './channel.js';

// The networked position is always the sedan. Only the last, short pass leaves it.
export const RISE = 0.72,
  PART = 0.48,
  FLIGHT = 0.62,
  SINK = 0.86;
export const OPEN_RANGE = 3.6,
  STRIKE_RANGE = 2.9;
const APPROACH_GAP = 2.78,
  SPEED = 5.6,
  INSET = 1.35;
function ease(f) {
  const a = clamp(f, 0, 1);
  return a * a * (3 - 2 * a);
}

// Pick open water down the channel, favouring the player's view at the splash.
// Sampling the line of sight avoids surfacing behind the bamboo at a bend.
function risePoint(l, p) {
  let best = -Infinity,
    point;
  for (const radius of [13, 11, 9]) {
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36;
      const x = p.x + radius * Math.sin(a),
        z = p.z + radius * Math.cos(a);
      if (z < INSET || z > l.end - INSET || x !== confine(l, x, z, INSET)) continue;
      let score = radius + 4 * Math.cos(a - p.input.yaw);
      for (let step = 1; step < 7; step++) {
        const px = p.x + ((x - p.x) * step) / 7;
        const pz = p.z + ((z - p.z) * step) / 7;
        score -= 2 * Math.abs(px - confine(l, px, pz, 0.75));
      }
      const room = Math.min(...l.boards.map((b) => distance(b, { x, z }) - b.sweep));
      score += 0.6 * clamp(room, -1.5, 1.25);
      if (score > best) {
        best = score;
        point = { x, z };
      }
    }
    if (best >= 15) break;
  }
  return point ?? l.rest;
}

export function startProcession(l, p, t) {
  const { x, z } = risePoint(l, p);
  return { x, z, yaw: Math.atan2(p.x - x, z - p.z), target: p.id, mode: 'rise', since: t };
}

export function processionPose(h, t) {
  const age = Math.max(0, t - h.since);
  if (h.mode === 'deep') return { surface: 0, open: 0, flight: 0 };
  if (h.mode === 'dive')
    return {
      surface: h.height * (1 - ease(age / SINK)),
      open: h.gap * (1 - ease(age / 0.32)),
      flight: 0,
    };
  return {
    surface: h.mode === 'rise' ? ease(age / RISE) : 1,
    open: h.mode === 'strike' ? 1 : h.mode === 'open' ? ease(age / PART) : 0,
    flight: h.mode === 'strike' ? ease(age / FLIGHT) : 0,
  };
}

export function sinkProcession(h, t) {
  const { surface, open } = processionPose(h, t);
  Object.assign(h, { target: 0, mode: 'dive', since: t, height: surface, gap: open });
}

// Called after foot contact is resolved. Distance gates both opening and launch.
// Keep gliding if the swimmer backs away, never turn a timer into a ranged hit.
export function advanceProcession(l, h, p, t, notify) {
  const age = t - h.since;
  if (h.mode === 'rise') {
    h.yaw = Math.atan2(p.x - h.x, h.z - p.z);
    if (age + 1e-9 < RISE) return false;
    h.mode = 'chase';
    h.since = t;
  }
  const d = distance(h, p);
  const closing = h.mode === 'open' ? clamp(1 - age / PART, 0, 1) : 0;
  const gap = APPROACH_GAP + (OPEN_RANGE - APPROACH_GAP) * closing;
  const step = clamp(d - gap, -SPEED * STEP, SPEED * STEP) / Math.max(d, 0.001);
  h.z = clamp(h.z + (p.z - h.z) * step, INSET, l.end - INSET);
  h.x = confine(l, h.x + (p.x - h.x) * step, h.z, INSET);
  const range = distance(h, p);
  h.yaw = Math.atan2(p.x - h.x, h.z - p.z);
  if (range > OPEN_RANGE) {
    h.mode = 'chase';
  } else if (h.mode === 'chase') {
    h.mode = 'open';
    h.since = t;
    notify(p, 'chimes');
  } else if (h.mode === 'open' && age + 1e-9 >= PART && range <= STRIKE_RANGE) {
    h.mode = 'strike';
    h.since = t;
    notify(p, 'wail');
  } else if (h.mode === 'strike' && age + 1e-9 >= FLIGHT) {
    return range <= STRIKE_RANGE;
  }
  return false;
}
