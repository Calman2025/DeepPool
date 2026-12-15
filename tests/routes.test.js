import test from 'node:test';
import assert from 'node:assert/strict';
import { makePool, physics, spawn, startJump } from '../simulation.js';
import {
  LEVELS,
  STEP,
  RUN,
  SPRINT,
  pose,
  toWorld,
  toLocal,
  contains,
  surface,
  distance,
  DECK,
} from '../public/levels.js';

const times = [2, 3.65, 6.32, 10.1, 21.65, 31.76, 45, 72.23];
test('scattered paths have no isolated platforms, overlapping swept volumes, or dead ends', () => {
  let n = 0;
  for (const l of LEVELS) {
    const bs = l.boards;
    const reachable = new Set(bs.filter((b) => b.first).map((b) => b.id));
    const returns = new Set(bs.filter((b) => b.last).map((b) => b.id));
    for (const b of bs) {
      assert(contains(b, { x: 0, z: 0 }));
      const local = (x, z) => contains(b, { x: (x * b.w) / 2, z: (z * b.d) / 2 });
      if (b.shape === 'elbow') {
        assert(!local(0.8, 0.8));
        assert(local(-0.8, 0.8));
      }
      if (b.shape === 'tee') {
        assert(!local(-0.85, 0.87));
        assert(local(0.03, 0.8));
      }
      if (b.solo) assert(b.w < 1 && b.d < 1);
      for (const q of bs)
        if (q.id !== b.id) assert(distance(q, b) > q.sweep + b.sweep + 0.15, 'collision ' + l.n);
      assert(Math.abs(b.x) + b.sweep < l.half - 1.75);
      assert(b.z - b.sweep > 0.25 && b.z + b.sweep < l.end - 0.25);
      assert(b.links.length > 0);
    }
    // Follow all forward connections in both directions to prove that every
    // platform lies on a complete crossing, including optional stepping stones.
    for (const b of [...bs].sort((a, b) => a.z - b.z)) {
      if (reachable.has(b.id)) for (const k of b.links) if (bs[k].z >= b.z) reachable.add(k);
    }
    for (const b of [...bs].sort((a, b) => b.z - a.z)) {
      if (returns.has(b.id)) for (const k of b.links) if (bs[k].z <= b.z) returns.add(k);
    }
    for (const b of bs) {
      assert(reachable.has(b.id), 'no entry ' + l.n + ' / ' + b.id);
      assert(returns.has(b.id), 'no exit ' + l.n + ' / ' + b.id);
    }
    assert(new Set(bs.map((b) => b.shape)).size === 9);
    assert(bs.some((b) => b.w > 3.7));
    assert(bs.some((b) => b.solo));
    n += bs.length;
  }
  console.log('boards', n);
});
function keysFor(d) {
  // Choose one of the two keyboard speeds, then release W an integral number of ticks before touchdown.
  const running = d > RUN * 0.75,
    velocity = running ? SPRINT : RUN;
  let best = Infinity,
    hold = 45;
  for (let held = 1; held <= 45; held++) {
    let span = held * STEP * velocity;
    for (let j = 1; j <= 45 - held; j++) span += STEP * Math.max(0, velocity - 13 * j * STEP);
    if (Math.abs(span - d) < best) {
      best = Math.abs(span - d);
      hold = held;
    }
  }
  return { hold, power: running ? 1 : 0.75 };
}
test('all physical neighbours in both directions, plus entry and exit, with keyboard and stick', () => {
  let analog = 0,
    keyboard = 0,
    maxD = 0,
    miss = 0;
  for (const l of LEVELS) {
    const pool = makePool(l);
    for (const time of times)
      for (const b of l.boards) {
        const links = b.links.map((q) => l.boards[q]);
        if (b.first) links.push({ id: -1, x: b.x, z: -0.7 });
        if (b.last) links.push({ id: -2, x: b.x, z: l.end + 0.59 });
        for (const q of links) {
          const jumps =
            q.id < 0
              ? [
                  [b, q],
                  [q, b],
                ]
              : [[b, q]];
          for (const [from, to] of jumps) {
            const start = from.id < 0 ? from : pose(from, time),
              end = to.id < 0 ? to : pose(to, time + 44 * STEP);
            const d = distance(start, end),
              speed = d / 0.75;
            maxD = Math.max(maxD, d);
            assert(speed <= SPRINT);
            for (const kb of [true, false]) {
              pool.cracks.clear();
              const pos = from.id < 0 ? from : pose(from, time - STEP);
              const p = { id: 9 };
              spawn(p, l.n, 0, { ...pos, id: from.id });
              assert.equal(surface(pool, p, time - STEP, 0), from.id);
              const key = keysFor(d),
                hold = kb ? key.hold : 45;
              const power = kb
                ? key.power
                : speed <= RUN
                  ? (0.75 * speed) / RUN
                  : 0.75 + (0.25 * (speed - RUN)) / (SPRINT - RUN);
              p.input = { x: ((end.x - start.x) / d) * power, z: ((end.z - start.z) / d) * power };
              startJump(p, time);
              for (let j = 0; j < 45; j++) {
                if (j === hold) p.input = { x: 0, z: 0 };
                p.inputAt = time + j * STEP;
                physics(p, pool, p.inputAt);
              }
              assert.equal(
                p.floor,
                to.id,
                'stage ' +
                  l.n +
                  ' ' +
                  time +
                  ' ' +
                  from.id +
                  ' to ' +
                  to.id +
                  ' kb=' +
                  kb +
                  ' distance ' +
                  d,
              );
              assert.equal(p.y, DECK);
              miss = Math.max(miss, distance(p, end));
              if (kb) keyboard++;
              else analog++;
            }
          }
        }
      }
  }
  console.log({ analog, keyboard, maxD, miss });
});

test('W from spawn lands on the first platform and double W travels farther', () => {
  for (const l of LEVELS) {
    const d = [];
    for (const power of [0.75, 1]) {
      const pool = makePool(l),
        p = {};
      spawn(p, l.n, 0);
      p.input = { x: 0, z: power };
      startJump(p, 1);
      for (let i = 0; i < 45; i++) {
        p.inputAt = 1 + i * STEP;
        physics(p, pool, p.inputAt);
      }
      d.push(p.z);
      if (power === 0.75) assert.equal(p.floor, 0);
    }
    assert(d[1] > d[0] + 1.8);
  }
});

test('three winding paths from login through stage 10 without resets', async () => {
  const { World } = await import('../simulation.js');
  let jumps = 0;
  for (let lane = 0; lane < 3; lane++) {
    const w = new World(),
      p = w.add({ name: 'runner' });
    for (const l of LEVELS) {
      assert.equal(p.n, l.n);
      const drive = (x, z, jump = false) => {
        w.command(p, { type: 'input', x, z, jump });
        w.tick();
      };
      for (let i = 0; i < 18; i++) drive(0, 0);
      const target = l.boards[l.paths[lane][0]].x,
        dir = Math.sign(target - p.x);
      for (let i = 0; dir * (target - p.x) > 0.09 && i < 250; i++) drive(dir * 0.75, 0);
      const route = l.paths[lane].map((id) => l.boards[id]);
      for (const b of [...route, null]) {
        const dest = b ? pose(b, w.t + 45 * STEP) : { x: p.x, z: l.end + 0.52 };
        const last = p.floor >= 0 ? l.boards[p.floor] : null;
        const start = last ? toWorld(toLocal(p, pose(last, w.t)), pose(last, w.t + STEP)) : p;
        const d = distance(start, dest),
          speed = d / 0.75;
        assert(speed <= SPRINT);
        const power =
          speed <= RUN ? (0.75 * speed) / RUN : 0.75 + (0.25 * (speed - RUN)) / (SPRINT - RUN);
        const dx = ((dest.x - start.x) / d) * power,
          dz = ((dest.z - start.z) / d) * power;
        for (let j = 0; j < 45; j++) drive(dx, dz, j === 0);
        assert(!p.wet && !p.down);
        if (b) assert.equal(p.floor, b.id, 'lane ' + lane + ' board ' + b.id + ' level ' + l.n);
        jumps++;
      }
    }
    assert(p.done);
  }
  console.log('continuous path jumps', jumps);
});
