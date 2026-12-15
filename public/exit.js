import { clamp, DECK } from './levels.js';

// Depths measured from the far edge of the pool. The clock belongs to the server.
export const DOOR = 5.94,
  THRESHOLD = 6.38,
  STEPS = 10,
  TREAD = 0.42,
  DROP = 0.215;
export const EXIT_TIME = 5.15;
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
export const doorOpen = (age) => smooth(age / 0.88);
export const exitFade = (age) => smooth((age - EXIT_TIME + 1.08) / 0.87);
export const onDoorway = (p, l) =>
  p.floor === -2 && Math.abs(p.x) <= 1.42 && p.z >= l.end + DOOR - 2.65;

export function exitPose(exit, l, t) {
  const age = t - exit.start;
  const align = smooth(age / 1.14);
  const approach = smooth((age - 0.43) / 1.54);
  const step = STEPS * clamp((age - 1.97) / 2.72, 0, 1);
  const drop = Math.floor(step) + smooth((step % 1) * 2);
  return {
    x: exit.x * (1 - align),
    y: DECK - drop * DROP,
    z: exit.z + (l.end + THRESHOLD - exit.z) * approach + step * TREAD,
    yaw: exit.yaw * (1 - smooth(age / 0.85)),
  };
}
