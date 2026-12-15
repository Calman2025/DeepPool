import { clamp } from './levels.js';

export const CRAWL_TIME = 1.84,
  CROUCH = 0.32;
export function crawlPose(t, a) {
  if (a.state !== 'crawl') return { blend: 0, stride: 0, lift: 0 };
  const age = t - a.since;
  const f = clamp(Math.min(age, CRAWL_TIME - age) / CROUCH, 0, 1);
  const phase = Math.PI * 6 * clamp((age - CROUCH) / (CRAWL_TIME - 2 * CROUCH), 0, 1);
  return { blend: f * f * (3 - 2 * f), stride: Math.sin(phase), lift: Math.cos(phase) };
}
