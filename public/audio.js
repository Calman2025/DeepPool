import { envelope } from './greeting.js';
// Local audio bank. A stereo impulse supplies early wall reflections and a damp tail.
export class Soundscape {
  constructor() {
    this.samples = {};
    this.levels = {};
    this.volume = Number(localStorage.poolVolume ?? 64);
    this.on = false;
    this.last = 0;
  }
  async init() {
    if (!window.AudioContext && !window.webkitAudioContext) return;
    if (this.ctx) {
      this.ctx.resume().catch(() => {});
      return;
    }
    const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    c.resume().catch(() => {});
    const master = (this.master = c.createGain());
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 5;
    master.connect(limit);
    limit.connect(c.destination);
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * 3.6), c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const a = ir.getChannelData(k);
      let prev = 0;
      for (let i = 0; i < a.length; i++) {
        prev = 0.48 * prev + 0.52 * (Math.random() * 2 - 1);
        a[i] = prev * Math.exp((-7 * i) / a.length) * Math.min(i / 1500, 1);
      }
      for (const t of [0.047, 0.083, 0.107, 0.184, 0.21])
        a[Math.floor(c.sampleRate * (t + Math.random() * 0.007))] += 6;
    }
    this.room = c.createConvolver();
    this.room.buffer = ir;
    const wet = c.createGain();
    wet.gain.value = 0.48;
    this.room.connect(wet).connect(master);
    this.setVolume(this.volume);
    this.reloadVoice();
    await Promise.all(
      [
        'mouse',
        'baby',
        'cistern',
        'water',
        'wood0',
        'wood1',
        'wood2',
        'wood3',
        'breath',
        'impact',
        'snap',
      ].map(async (file) => {
        try {
          const b = await (await fetch('./sound/' + file + '.mp3')).arrayBuffer();
          this.samples[file] = await c.decodeAudioData(b);
          if (file === 'mouse' || file === 'baby') this.levels[file] = envelope(this.samples[file]);
          if (file === 'cistern') this.play(file, 0.25, 1, true);
        } catch {
          /* The game also works without audio output. */
        }
      }),
    );
  }
  async reloadVoice() {
    if (!this.ctx) return;
    const token = (this.voiceToken = Symbol());
    try {
      const res = await fetch('/doubao-voice', { cache: 'no-store' });
      if (!res.ok || res.status === 204) throw Error('Empty recording');
      const decoded = await this.ctx.decodeAudioData(await res.arrayBuffer());
      if (token !== this.voiceToken) return;
      if (decoded.duration < 0.4 || decoded.duration > 10.01) throw Error('Use a short recording');
      this.samples.doubao = decoded;
      this.levels.doubao = envelope(decoded);
    } catch {
      if (token === this.voiceToken) {
        delete this.samples.doubao;
        this.levels.doubao = null;
      }
    }
  }
  setVolume(v) {
    this.volume = +v;
    localStorage.poolVolume = v;
    if (this.master)
      this.master.gain.setTargetAtTime(this.on ? this.volume * 0.012 : 0, this.ctx.currentTime, 0.025);
  }
  enable(on) {
    this.on = on;
    this.init();
    this.setVolume(this.volume);
  }
  play(file, amp = 0.5, rate = 1, loop = false, dry = false, pan = 0) {
    if (!this.samples[file]) return;
    const c = this.ctx,
      s = c.createBufferSource(),
      gain = c.createGain();
    s.buffer = this.samples[file];
    s.playbackRate.value = rate;
    s.loop = loop;
    gain.gain.value = amp;
    s.connect(gain);
    const side = c.createStereoPanner();
    side.pan.value = pan;
    gain.connect(side);
    side.connect(this.master);
    if (!dry) side.connect(this.room);
    s.start();
    return { s, gain, side };
  }
  bell(f, power, duration, end = f) {
    if (!this.ctx) return;
    const c = this.ctx,
      o = c.createOscillator(),
      v = c.createGain(),
      t = c.currentTime;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(end, t + duration);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(power, t + 0.024);
    v.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(v);
    v.connect(this.master);
    v.connect(this.room);
    o.start();
    o.stop(t + duration);
  }
  fx(key) {
    switch (key) {
      case 'splash':
        this.play('water', 0.9, 0.88 + Math.random() * 0.18);
        break;
      case 'wash':
        this.play('water', 0.48, 1.42);
        break;
      case 'land':
        this.play('wood' + ((Math.random() * 4) | 0), 0.88, 0.8 + Math.random() * 0.15);
        this.last = performance.now();
        break;
      case 'jump':
        this.play('wood2', 0.34, 1.3);
        break;
      case 'crack':
        this.play('snap', 0.76);
        break;
      case 'caught':
        this.play('impact', 0.96);
        this.bell(83, 0.48, 1.5, 28);
        break;
      case 'door':
        this.play('impact', 0.22, 0.67);
        this.bell(84, 0.14, 1.05, 56);
        break;
      case 'next':
      case 'win':
      case 'saved':
        this.bell(292, 0.13, 2.8);
        this.bell(439, 0.08, 2);
        this.bell(587, 0.042, 3.4);
        break;
      case 'help':
        this.bell(671, 0.1, 1.1, 492);
        break;
      case 'tap':
        this.play('wood3', 0.16, 2.2);
        break;
    }
  }
  companions(current, previous, me, yaw) {
    if (!this.ctx || !this.on) return;
    for (const a of current || []) {
      const old = previous[a.id]?.state;
      if (!old || old === a.state) continue;
      const dx = a.x - me.x,
        dz = a.z - me.z,
        range = Math.hypot(dx, dz);
      if (range >= 8) continue;
      const vol = 1 - range / 8,
        pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, range);
      if (a.state === 'splash') this.play('water', vol * 0.34, 1.64, false, false, pan);
      if (a.state === 'climb') this.play('water', vol * 0.13, 1.85, false, false, pan);
      if (old === 'climb' && a.state === 'idle')
        this.play('wood2', vol * 0.16, 1.62, false, false, pan);
    }
  }
  silence() {
    if (this.pant) {
      this.pant.s.stop();
      this.pant = null;
    }
  }
  update(me, h, now, yaw) {
    if (!this.ctx) return;
    const dx = h.x - me.x,
      dz = h.z - me.z,
      d = Math.hypot(dx, dz);
    if (me.wet && !me.down && h.mode === 'chase' && d < 13) {
      const v = 1 - d / 13;
      if (!this.pant) this.pant = this.play('breath', 0.015, 1, true, true);
      if (this.pant) {
        this.pant.gain.gain.setTargetAtTime(0.045 + v * v * 0.94, this.ctx.currentTime, 0.09);
        this.pant.s.playbackRate.value = 0.8 + v * 0.62;
        this.pant.side.pan.value = Math.max(
          -1,
          Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, d)),
        );
      }
      if (now - (this.beat || 0) > 850 - 505 * v) {
        this.bell(83, 0.22, 0.22, 39);
        this.beat = now;
      }
    } else this.silence();
    if (me.exit && me.pace > 0.3 && now - this.last > 260) {
      this.play('wood1', 0.34, 0.78);
      this.last = now;
    } else if (
      !me.exit &&
      me.pace > 0.8 &&
      me.floor !== null &&
      now - this.last > Math.max(245, 1950 / me.pace)
    ) {
      this.play(
        'wood' + ((Math.random() * 4) | 0),
        me.floor < 0 ? 0.23 : 0.42,
        0.94 + Math.random() * 0.18,
        false,
        false,
        this.left ? -0.13 : 0.13,
      );
      this.left = !this.left;
      this.last = now;
    }
    if (me.wet && me.pace > 0.45 && now - this.last > 840) {
      this.play('water', 0.15, 0.92 + Math.random() * 0.3);
      this.last = now;
    }
  }
}
