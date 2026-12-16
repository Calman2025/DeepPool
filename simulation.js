import { confine } from './public/channel.js';
import { bridalFlight, VEIL, STRIKE, RETURN } from './public/ambush.js';
import { launch, touchdown, FOOT, WATER_JUMP, WATER_LINE } from './public/jump.js';
import { onDoorway, DOOR, EXIT_TIME, exitPose } from './public/exit.js';
import { populate, tickCompanions, companionsFrame } from './companions.js';
import { lookOf, validLook } from './public/looks.js';
import {
  LEVELS,
  STEP,
  DECK,
  JUMP,
  GRAVITY,
  RUN,
  clamp,
  pose,
  toLocal,
  toWorld,
  distance,
  nearest,
  surface,
  chaseTime,
} from './public/levels.js';

export function makePool(l) {
  return {
    l,
    cracks: new Map(),
    critters: populate(l),
    seats: new Map(),
    hunter: { ...l.rest, mode: 'idle', target: 0, since: 0 },
  };
}
export function spawn(p, n, t, point = null) {
  Object.assign(p, {
    n,
    x: point?.x ?? 0,
    z: point?.z ?? -1.38,
    y: DECK,
    vy: 0,
    vx: 0,
    vz: 0,
    floor: point?.id ?? -1,
    wet: false,
    down: 0,
    help: false,
    slow: 0,
    jump: 0,
    aim: null,
    flight: null,
    ambush: null,
    ambushReady: true,
    exit: null,
    grace: 0,
    landing: 0,
    kick: 0,
    step: 0,
    input: { x: 0, z: 0, yaw: 0 },
    inputAt: t,
    invited: null,
    saving: 0,
    by: 0,
    progress: 0,
    done: false,
    freeze: t + 0.25,
    revision: (p.revision || 0) + 1,
  });
}
export function startJump(p, t) {
  p.jump = Math.max(t, p.freeze) + 0.155;
  p.aim = { ...p.input };
}
function startFall(p, pool, t, notify) {
  p.wet = true;
  p.y = WATER_LINE;
  p.flight = null;
  p.vy = 0;
  p.grace = 0;
  notify(p, 'splash');
}
function moveTowards(a, b, d) {
  return a + clamp(b - a, -d, d);
}
export function physics(p, pool, t, notify = () => {}) {
  if (p.done || p.exit || t < p.freeze) return;
  const l = pool.l,
    dt = STEP;
  const stale = t - p.inputAt > 0.5;
  if (p.floor !== null) {
    if (p.floor >= 0) {
      const b = l.boards[p.floor];
      const xy = toWorld(toLocal(p, pose(b, t - dt)), pose(b, t));
      p.x = xy.x;
      p.z = xy.z;
    }
    if (surface(pool, p, t, FOOT) === null) {
      p.floor = null;
      p.grace = t + 0.095;
    }
  }
  const m = Math.hypot(p.input.x, p.input.z);
  const u = m ? p.input.x / m : 0,
    v = m ? p.input.z / m : 0;
  const swimming = p.wet && p.y <= WATER_LINE && p.vy === 0;
  const ground = p.floor !== null;
  const takeoff = !p.down && p.jump > t && (ground || swimming || p.grace > t);
  if (takeoff) {
    p.flight = launch(p.aim, swimming, p.slow > t);
    p.jump = p.grace = 0;
    p.aim = null;
    p.floor = null;
    p.vy = swimming ? WATER_JUMP : JUMP;

    notify(p, swimming ? 'wash' : 'jump');
  } else if (ground || swimming || p.down) {
    const speed =
      (p.down ? 0.69 : swimming ? 2.65 : p.floor >= 0 ? 2.6 : RUN) * (p.slow > t ? 0.45 : 1);
    const a = (ground ? 65 : 17) * dt;
    if (stale || (ground && !m)) p.vx = p.vz = 0;
    else {
      p.vx = moveTowards(p.vx, u * speed, a);
      p.vz = moveTowards(p.vz, v * speed, a);
    }
  }
  if (p.flight && !p.down) {
    const steer = stale ? 0 : p.flight.steering;
    p.vx = p.flight.x + u * steer;
    p.vz = p.flight.z + v * steer;
  }
  const from = { x: p.x, y: p.y, z: p.z };
  p.z = clamp(p.z + p.vz * dt, p.down ? 0.32 : -4.8, p.down ? l.end - 0.32 : l.end + DOOR - 0.67);
  p.x = confine(l, p.x + p.vx * dt, p.z);
  if (p.down) {
    p.y = -1.05;
    p.vy = 0;
    return;
  }
  let base = surface(pool, p, t, FOOT);
  const taken = (id) => pool.seats.has(id) && pool.seats.get(id) !== p.id;
  if (p.floor !== null && (base === null || taken(base))) {
    p.floor = null;
    p.grace = t + 0.09;
  }
  if (p.floor !== null) p.floor = base;
  else {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    const crosses = from.y >= DECK - 0.001 && p.y <= DECK && p.vy <= 0;
    // A foot entering the rim just after crossing may still catch the top lip.
    // Limit this to descending contact, never a swimmer underneath a plank.
    const lip = p.vy < -2 && from.y >= DECK - 0.1 && p.y < DECK;
    if (base === null && crosses && p.vy < -2) {
      const hit = touchdown(pool, from, p, t);
      if (hit && !taken(hit.id)) {
        base = hit.id;
        p.x = hit.x;
        p.z = hit.z;
      } else if (hit) notify(p, 'taken');
    }
    if (base !== null && taken(base)) {
      if (crosses) notify(p, 'taken');
      base = null;
    }
    if (base !== null && p.vy <= 0 && (crosses || lip || p.grace > t)) {
      if (p.wet && l.swamp) p.slow = t + 2.5;
      if (p.vy < -2) {
        notify(p, 'land');
        p.landing = t;
      }
      p.y = DECK;
      p.vx = p.vy = p.vz = 0;
      p.wet = false;
      p.flight = null;
      p.floor = base;
      p.grace = 0;
    } else if (!p.wet && p.y < -0.42) {
      startFall(p, pool, t, notify);
    } else if (p.wet && p.y < WATER_LINE) {
      p.y = WATER_LINE;
      p.vy = 0;
      p.flight = null;
    }
  }
  if (p.floor !== null && p.floor >= 0 && l.boards[p.floor].trap && !pool.cracks.has(p.floor)) {
    pool.cracks.set(p.floor, t);
    notify(p, 'crack');
  }
}
// The chair is stationary. Each player can independently dodge the pass.
function approachChair(p, pool, t, notify) {
  const l = pool.l;
  if (p.wet) return; // Hand the flight position to the water chase below.
  if (p.down || p.exit || p.done) {
    p.ambush = null;
    return;
  }
  const d = distance(l.rest, p);
  if (d > 10) p.ambushReady = true;
  if (!p.ambush && p.ambushReady && d < 8.5) {
    p.ambush = { start: t, x: p.x, z: p.z };
    p.ambushReady = false;
    notify(p, 'chimes');
  }
  const a = p.ambush;
  if (!a) return;
  const age = t - a.start;
  if (age < VEIL) {
    a.x = p.x;
    a.z = p.z;
  } else if (!a.launched) {
    a.launched = true;
    notify(p, 'wail');
  }
  if (
    !a.hit &&
    age >= STRIKE - 0.18 &&
    age <= STRIKE + 0.12 &&
    p.y < DECK + 0.92 &&
    distance(p, bridalFlight(l, a, t)) < 1.16
  ) {
    // A hit hurls the victim off the board. No instant death on dry land.
    const side = p.x > l.rest.x ? -1 : 1;
    if (pool.seats.get(p.floor) === p.id) pool.seats.delete(p.floor);
    p.floor = null;
    p.y = DECK + 0.08;
    p.vy = 3.7;
    p.vx = side * 6.3;
    p.vz = -3.4;
    p.jump = p.grace = 0;
    p.flight = null;
    a.hit = true;
    notify(p, 'shove');
  } else if (age > RETURN) p.ambush = null;
}
function targetHunter(h, p, t, pool) {
  h.submerged = h.mode === 'deep' || h.mode === 'dive';
  h.target = p.id;
  h.mode = 'chase';
  h.since = t;
  h.arrival = t + chaseTime(distance(h, p), pool.l.end);
}
function dive(h, t) {
  h.target = 0;
  h.mode = 'dive';
  h.since = t;
}
export function updateHunters(pool, people, t, notify) {
  // One shared predator at rest. Simultaneous swimmers have independent deadlines.
  const main = pool.hunter;
  const isBride = pool.l.hunterKind === 'bride';
  if (isBride) for (const p of people) approachChair(p, pool, t, notify);
  if (main.target && !people.some((p) => p.id === main.target && p.wet && !p.down)) dive(main, t);
  for (const p of people) {
    if (!p.wet || p.down) {
      if (p.pursuer) {
        if (p.pursuer.target === p.id) dive(p.pursuer, t);
        p.pursuer = null;
      }
      continue;
    }
    if (!p.pursuer) {
      p.pursuer = main.target ? { ...main } : main;
      if (isBride) {
        const from = p.ambush ? bridalFlight(pool.l, p.ambush, t) : pool.l.rest;
        p.pursuer.x = from.x;
        p.pursuer.z = from.z;
        p.ambush = null;
      }
      targetHunter(p.pursuer, p, t, pool);
    }
    const h = p.pursuer;
    // Swimming towards the hunter must shorten the pursuit too. Never extend it.
    if (distance(h, p) < 6)
      h.arrival = Math.min(h.arrival, t + chaseTime(distance(h, p), pool.l.end));
    const ratio = clamp(STEP / Math.max(STEP, h.arrival - t + STEP), 0, 1);
    h.x += (p.x - h.x) * ratio;
    h.z += (p.z - h.z) * ratio;
    h.x = confine(pool.l, h.x, h.z, 0.65);
    // Ignore sub-nanosecond accumulation at exact 60 Hz tick boundaries.
    if (t + 1e-9 >= h.arrival) {
      p.down = t;
      p.y = -1.05;
      p.vy = 0;
      p.jump = 0;
      p.help = false;
      notify(p, 'caught');
      dive(h, t);
      p.pursuer = null;
    }
  }
  if (main.mode === 'dive' && t - main.since > 2.35) {
    main.mode = isBride ? 'idle' : 'deep';
    if (isBride) Object.assign(main, pool.l.rest);
    main.since = t;
  } else if (main.mode === 'deep' && t - main.since > 3) {
    const goal = {
      x: Math.sin(t * 0.155 + pool.l.n) * (pool.l.half - 3),
      z: pool.l.end * (0.55 + 0.34 * Math.sin(t * 0.09)),
    };
    goal.x = confine(pool.l, goal.x, goal.z, 1.25);
    const rate = Math.min(1, (0.87 * STEP) / Math.max(0.01, distance(main, goal)));
    main.x += (goal.x - main.x) * rate;
    main.z += (goal.z - main.z) * rate;
    main.x = confine(pool.l, main.x, main.z, 1.25);
  }
}
export class World {
  constructor(save = () => {}, send = () => {}, levels = LEVELS) {
    this.t = 1;
    this.players = new Map();
    this.pools = levels.map(makePool);
    this.save = save;
    this.send = send;
    this.uid = 0;
  }
  add(user) {
    const p = { id: ++this.uid, user, name: user.name, ...lookOf(user), uses: user.uses ?? 3 };
    spawn(p, user.level || 1, this.t);
    this.players.set(p.id, p);
    return p;
  }
  remove(p) {
    this.release(p);
    this.players.delete(p.id);
    for (const q of this.players.values()) if (q.invited?.id === p.id) q.invited = null;
  }
  release(p) {
    const seats = this.pools[p.n - 1].seats;
    if (seats.get(p.floor) === p.id) seats.delete(p.floor);
    if (p.pursuer?.target === p.id) dive(p.pursuer, this.t);
    p.pursuer = null;
  }
  message(p, type, extra = {}) {
    this.send(p, { type, ...extra });
  }
  note(p, text) {
    this.message(p, 'note', { text });
  }
  reset(p, n = p.n, point = null) {
    this.release(p);
    const pool = this.pools[n - 1];
    if (point && pool.seats.has(point.id)) point = nearest(pool, point, this.t, true);
    spawn(p, n, this.t, point);
    if (pool.l.boards[p.floor]?.solo) pool.seats.set(p.floor, p.id);
    this.save(p);
  }
  command(p, msg) {
    const t = this.t;
    if (p.exit && msg.type !== 'chat') return;
    switch (msg.type) {
      case 'input': {
        const real = (x) => (Number.isFinite(x) ? x : 0);
        p.inputAt = t;
        p.input = {
          x: clamp(real(msg.x), -1, 1),
          z: clamp(real(msg.z), -1, 1),
          yaw: real(msg.yaw) % 6.2831853,
        };
        if (msg.jump) startJump(p, t);
        break;
      }
      case 'appearance':
        if (!validLook(msg)) break;
        Object.assign(p, lookOf(msg));
        this.save(p);
        this.message(p, 'appearance', { ...lookOf(p), guest: !!p.user.guest });
        break;
      case 'chat': {
        if (typeof msg.text !== 'string' || t - (p.lastChat ?? -1) < 0.6) break;
        const text = Array.from(
          msg.text
            .normalize('NFC')
            .replace(/[\p{Cc}\u2028-\u202e\u2066-\u2069\u200b\ufeff]/gu, ' ')
            .trim(),
        )
          .slice(0, 80)
          .join('');
        if (!/[^\s\p{Cf}]/u.test(text)) break;
        p.lastChat = t;
        if (/\p{Extended_Pictographic}/u.test(text)) p.wave = t;
        for (const q of this.players.values())
          this.message(q, 'chat', { id: p.id, name: p.name, n: p.n, text, t });
        break;
      }
      case 'restart':
        if (!p.done) this.reset(p);
        break;
      case 'replay':
        if (p.done) this.reset(p, 1);
        break;
      case 'help':
        if (!p.down || p.help) break;
        p.help = true;
        for (const q of this.players.values()) this.message(q, 'sos', { name: p.name, n: p.n });
        break;
      case 'invite': {
        const q = this.players.get(msg.id);
        if (!q || q.exit || q.n >= p.n || p.uses < 1 || p.done) {
          this.note(p, '只能召唤关卡落后的队友，请检查剩余次数。');
          break;
        }
        if (q.invited) {
          this.note(p, '对方正在处理其他召唤。');
          break;
        }
        q.invited = { id: p.id, until: t + 20 };
        this.note(p, '已发出召唤，等待对方回应。');
        break;
      }
      case 'answer': {
        const inv = p.invited;
        p.invited = null;
        if (!inv || inv.until < t) break;
        const q = this.players.get(inv.id);
        if (!q) break;
        if (!msg.yes) {
          this.note(q, p.name + ' 拒绝了召唤，未消耗次数。');
          break;
        }
        if (q.n <= p.n || !q.uses || q.done || q.exit) {
          this.note(p, '召唤已失效。');
          this.note(q, '召唤已失效，没有消耗次数。');
          break;
        }
        let point = { id: q.floor, x: q.x, z: q.z };
        const pool = this.pools[q.n - 1];
        if (
          q.floor === null ||
          (q.floor >= 0 && (pool.cracks.has(q.floor) || pool.l.boards[q.floor].solo))
        )
          point = nearest(pool, q, t, true);
        q.uses--;
        this.save(q);
        this.reset(p, q.n, point);
        this.note(q, p.name + ' 接受了召唤。');
        this.note(p, '已到达 ' + q.name + ' 身边。');
        break;
      }
    }
  }
  tick() {
    const t = (this.t += STEP);
    const groups = this.pools.map(() => []);
    const sound = (p, fx) =>
      fx === 'taken'
        ? this.note(p, '这块单人板已有人，试试旁边的落点。')
        : this.message(p, 'fx', { fx });
    // Reserve single-person boards on the server before deciding any landings.
    for (const pool of this.pools) pool.seats.clear();
    for (const p of this.players.values()) {
      const pool = this.pools[p.n - 1];
      if (pool.l.boards[p.floor]?.solo) pool.seats.set(p.floor, p.id);
    }
    for (const p of this.players.values()) {
      p.saving = 0;
      p.by = 0;
      if (p.invited && p.invited.until < t) {
        const from = this.players.get(p.invited.id);
        if (from) this.note(from, '召唤超时，未消耗次数。');
        p.invited = null;
      }
      if (p.down && t - p.down >= 120) {
        this.reset(p);
        this.note(p, '等待救援超时，已回到本关起点。');
      }
      const pool = this.pools[p.n - 1];
      const previous = p.floor;
      physics(p, pool, t, sound);
      if (previous !== p.floor && pool.seats.get(previous) === p.id) pool.seats.delete(previous);
      if (pool.l.boards[p.floor]?.solo) pool.seats.set(p.floor, p.id);
      if (!p.done && !p.exit && onDoorway(p, pool.l)) {
        const yaw = Math.atan2(Math.sin(p.input.yaw), Math.cos(p.input.yaw));
        p.exit = { start: t, x: p.x, z: p.z, yaw };
        p.invited = null;
        p.jump = 0;
        sound(p, 'door');
      }
      if (p.exit) {
        const next = exitPose(p.exit, pool.l, t);
        p.vx = (next.x - p.x) / STEP;
        p.vz = (next.z - p.z) / STEP;
        p.input.yaw = next.yaw;
        Object.assign(p, { x: next.x, y: next.y, z: next.z });
        if (t - p.exit.start >= EXIT_TIME) {
          if (p.n < this.pools.length) {
            this.reset(p, p.n + 1);
            sound(p, 'next');
          } else {
            p.exit = null;
            p.done = true;
            p.vx = p.vz = 0;
            this.save(p);
            sound(p, 'win');
          }
        }
      }
      groups[p.n - 1].push(p);
    }
    for (let i = 0; i < this.pools.length; i++) {
      const pool = this.pools[i],
        group = groups[i];
      for (const [id, start] of pool.cracks) if (t - start >= 6.1) pool.cracks.delete(id);
      tickCompanions(pool, group, t);
      updateHunters(pool, group, t, sound);
      for (const p of group) {
        if (!p.down) continue;
        let best = 3.65;
        for (const q of group) {
          if (q.floor === null || q.floor < 0 || q.down || q.done || q.saving) continue;
          const d = distance(p, q);
          if (d < best) {
            best = d;
            p.by = q.id;
          }
        }
        if (!p.by) {
          p.progress = 0;
          continue;
        }
        const q = this.players.get(p.by);
        q.saving = p.id;
        if (p.lastRescuer !== q.id) p.progress = 0;
        p.lastRescuer = q.id;
        p.progress += STEP;
        if (p.progress >= 3 - 1e-7) {
          this.reset(p, p.n, nearest(pool, p, t, true));
          this.note(p, q.name + ' 救起了你。');
          this.note(q, '已救起 ' + p.name);
          sound(p, 'saved');
          sound(q, 'saved');
          q.saving = 0;
        }
      }
    }
  }
  snapshot(p) {
    const pool = this.pools[p.n - 1],
      h = p.pursuer || pool.hunter;
    const roster = Array.from(this.players.values(), (q) => {
      const info = { id: q.id, name: q.name, n: q.n, help: q.help, down: q.down, done: q.done };
      if (q.n === p.n)
        Object.assign(info, {
          x: q.x,
          y: q.y,
          z: q.z,
          ...lookOf(q),
          wave: q.wave || 0,
          landing: q.landing,
          kick: q.kick || undefined,
          exit: q.exit || undefined,
          ambush: q.ambush || undefined,
          yaw: q.input.yaw,
          wet: q.wet,
          floor: q.floor,
          by: q.by,
          progress: q.progress,
          saving: q.saving,
          vx: q.vx,
          vy: q.vy,
          vz: q.vz,
          pace: Math.hypot(q.vx, q.vz),
        });
      return info;
    });
    return {
      type: 'frame',
      t: this.t,
      id: p.id,
      revision: p.revision,
      uses: p.uses,
      slow: p.slow,
      roster,
      critters: companionsFrame(pool),
      cracks: [...pool.cracks],
      hunter: h,
      invite: p.invited,
    };
  }
}
