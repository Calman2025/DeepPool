import { clamp } from './levels.js';
import { confine } from './channel.js';

export const VEIL = 0.56,
  STRIKE = 1.25,
  RETURN = 2.85;
export function bridalFlight(l, a, t) {
  const age = t - a.start;
  const out = clamp((age - VEIL) / (STRIKE - VEIL), 0, 1);
  const back = clamp((age - STRIKE - 0.16) / (RETURN - STRIKE - 0.16), 0, 1);
  const rise = clamp(age / VEIL, 0, 1);
  const progress = out * out * (2 - out) * (1 - back * back * (3 - 2 * back));
  const { x, z } = l.rest;
  const fz = z + (a.z - z) * progress;
  return {
    x: confine(l, x + (a.x - x) * progress, fz, 0.3),
    z: fz,
    y:
      (1 - back) * (0.44 + rise * 0.29 - out * 0.69 + 0.21 * Math.sin(Math.PI * out)) +
      Math.sin(back * Math.PI) * 0.91,
    reveal: Math.min(rise, 1 - back),
    tilt: 0.52 * Math.sin(Math.PI * out) - 0.32 * Math.sin(Math.PI * back),
  };
}
