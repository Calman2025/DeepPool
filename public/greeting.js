import { clamp } from './levels.js';

export const LINE = '天啊，你胆子也太大了吧';
export const RANGE = 2.85;
const dry = (a) => a.state === 'idle' || a.state === 'push';
const dist = (a, p) => Math.hypot(a.x - p.x, a.z - p.z);
const bell = (x) => Math.exp(-x * x);

// A mouth opening track sampled at 50 Hz from the imported recording.
export function envelope(buffer) {
  const data = buffer.getChannelData(0),
    step = Math.max(1, Math.round(buffer.sampleRate / 50));
  const out = new Float32Array(Math.ceil(data.length / step));
  let peak = 0.0001;
  for (let i = 0; i < out.length; i++) {
    let energy = 0;
    for (let k = i * step; k < Math.min(data.length, (i + 1) * step); k++) energy += data[k] * data[k];
    out[i] = Math.sqrt(energy / step);
    peak = Math.max(out[i], peak);
  }
  for (let i = 0; i < out.length; i++)
    out[i] = Math.min(1, Math.sqrt(Math.max(0, out[i] / peak - 0.018)) * 1.14);
  return out;
}
export function expression(age, duration, levels) {
  const p = age / duration;
  if (p < 0 || p >= 1) return { mouth: 0, speech: 0, surprise: 0 };
  const fade = clamp(Math.min(age * 12, (duration - age) * 8), 0, 1);
  let mouth = 0;
  if (levels) {
    const i = Math.min(levels.length - 1, Math.floor(age * 50));
    mouth = 0.24 * (levels[i - 1] ?? 0) + 0.5 * levels[i] + 0.26 * (levels[i + 1] ?? 0);
  } else {
    // These are silent visual beats. No synthesized audio is generated.
    for (const [t, weight] of [
      [0.047, 0.59],
      [0.154, 1],
      [0.345, 0.42],
      [0.425, 0.68],
      [0.499, 0.37],
      [0.58, 0.51],
      [0.68, 0.8],
      [0.762, 0.82],
      [0.832, 0.47],
      [0.93, 0.59],
    ])
      mouth += weight * bell((p - t) / (t === 0.154 ? 0.062 : 0.032));
  }
  return {
    speech: fade,
    mouth: fade * mouth,
    surprise: fade * (bell((p - 0.13) / 0.15) + 0.58 * bell((p - 0.684) / 0.089)),
  };
}

// One gate per listener, not a single global cooldown shared between teammates.
export class Greetings {
  constructor(audio) {
    this.audio = audio;
    this.reset();
  }
  reset() {
    this.stop();
    this.near = new Set();
    this.last = new Map();
    this.next = -1;
    this.steps = new Map();
    this.rev = undefined;
  }
  stop() {
    if (this.active?.voice) this.active.voice.s.stop();
    this.active = null;
  }
  update(frame, me, t, yaw) {
    if (frame.revision !== this.rev) {
      this.reset();
      this.rev = frame.revision;
    }
    if (me.down || me.done) {
      this.stop();
      return null;
    }
    let closest = null,
      d = RANGE,
      source;
    for (const a of frame.critters || []) {
      if (a.kind !== 'doubao') continue;
      const range = dist(a, me),
        id = a.id;
      if (range > 4.25) this.near.delete(id);
      if (id === this.active?.id) source = a;
      if (!dry(a)) continue;
      const pan = clamp(
        ((a.x - me.x) * Math.cos(yaw) - (a.z - me.z) * Math.sin(yaw)) / Math.max(0.65, range),
        -1,
        1,
      );
      const step = Math.floor((t + 0.04 * id) * 2.92);
      if (
        this.steps.has(id) &&
        this.steps.get(id) !== step &&
        range < 5.4 &&
        a.state === 'idle' &&
        this.audio.on
      )
        this.audio.play(
          step % 2 ? 'wood3' : 'wood2',
          0.105 * (1 - range / 5.4),
          step % 2 ? 1.66 : 1.58,
          false,
          false,
          pan,
        );
      this.steps.set(id, step);
      if (range > d || this.near.has(id) || Math.abs(me.y - a.y) > 1.58) continue;
      if (t - (this.last.get(id) ?? -100) < 12) continue;
      closest = { a, pan };
      d = range;
    }
    if (this.active && (!source || t >= this.active.until)) this.stop();
    if (closest && !this.active && t >= this.next) {
      const { a, pan } = closest;
      const clip = this.audio.samples.doubao,
        duration = clip?.duration || 2.65;
      const voice =
        clip && this.audio.on ? this.audio.play('doubao', 0.94, 1, false, true, pan * 0.64) : null;
      this.active = {
        id: a.id,
        start: t,
        until: t + Math.max(2.85, duration + 0.32),
        duration,
        voice,
        levels: clip ? this.audio.voiceLevels : null,
      };
      this.near.add(a.id);
      this.last.set(a.id, t);
      this.next = t + Math.max(4, duration + 0.5);
      source = a;
    }
    if (!this.active) return null;
    const { id, start, duration, levels, voice } = this.active;
    if (voice) {
      const dx = source.x - me.x,
        dz = source.z - me.z,
        pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, Math.hypot(dx, dz));
      voice.side.pan.setTargetAtTime(0.64 * pan, this.audio.ctx.currentTime, 0.084);
    }
    return { id, ...expression(t - start, duration, levels) };
  }
}
