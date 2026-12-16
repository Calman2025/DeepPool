import { section, confine } from '../public/channel.js';
import { stickDirection } from '../public/jump.js';
import { EXIT_TIME } from '../public/exit.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePool, physics, spawn, startJump } from '../simulation.js';
import {
  LEVELS,
  STEP,
  pose,
  toWorld,
  toLocal,
  contains,
  surface,
  distance,
  DECK,
  campaign,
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
      for (let z = b.z - b.sweep; z < b.z + b.sweep; z += 0.06) {
        const row = section(l, z);
        assert(
          Math.abs(b.x - row.x) + Math.sqrt(Math.max(0, b.sweep ** 2 - (z - b.z) ** 2)) <
            row.half - 0.21,
        );
      }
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
    assert(new Set(bs.map((b) => b.shape)).size >= (l.channel ? 7 : 9));
    assert(bs.some((b) => b.w > 3.7));
    assert(bs.some((b) => b.solo));
    n += bs.length;
  }
  console.log('boards', n);
});
// This virtual player supplies only direction, release time and jump. The game
// has no such targeting function. It is intentionally possible to misjudge a jump.
function controller(start, end, stick = false) {
  const d = distance(start, end),
    x = (end.x - start.x) / d,
    z = (end.z - start.z) / d;
  const held = Math.max(1, Math.min(45, Math.round((d - 5.25 * 0.75) / (2.12 * STEP))));
  const m = stick ? stickDirection(x * 29, z * 29, 60) : { x, z };
  const reverse = Math.max(0, Math.round((5.25 * 0.75 + held * 2.12 * STEP - d) / (2.12 * STEP)));
  return (j) => (j < held ? m : j < held + reverse ? { x: -m.x, z: -m.z } : { x: 0, z: 0 });
}

test('each lane can be crossed in both directions at eight phases with keyboard and stick', () => {
  let count = 0;
  const bad = [];
  for (const l of LEVELS) {
    const pool = makePool(l);
    for (const time of times)
      for (const lane of l.paths)
        for (const sign of [1, -1])
          for (const stick of [false, true]) {
            for (let i = 0; i < lane.length - 1; i++) {
              const a = l.boards[lane[sign > 0 ? i : i + 1]],
                b = l.boards[lane[sign > 0 ? i + 1 : i]];
              const start = pose(a, time),
                end = pose(b, time + 44 * STEP),
                p = { id: 1 };
              const d = distance(start, end);
              // Step towards the edge before very long jumps.
              const walk = Math.min(0.43, Math.max(0, d - 5.48));
              const point = {
                x: start.x + ((end.x - start.x) * walk) / d,
                z: start.z + ((end.z - start.z) * walk) / d,
              };
              const at = toWorld(toLocal(point, start), pose(a, time - STEP));
              spawn(p, l.n, 0, { ...at, id: a.id });
              assert.equal(surface(pool, p, time - STEP, 0.15), a.id);
              pool.cracks.clear();
              const cmd = controller(point, end, stick);
              for (let j = 0; j < 45; j++) {
                p.input = cmd(j);
                p.inputAt = time + j * STEP;
                if (!j) startJump(p, time);
                physics(p, pool, p.inputAt);
              }
              if (p.floor !== b.id) bad.push([l.id, a.id, b.id, time, d.toFixed(2), p.floor]);
              count++;
            }
          }
  }
  console.log('manual jumps', count);
  assert.deepEqual(bad.slice(0, 6), []);
});
test('short and full stick deflections and W land on the same first plank', () => {
  for (const l of LEVELS) {
    const d = [];
    for (const power of [0.29, 0.75, 1]) {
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
      assert.equal(p.floor, 0);
    }
    assert(Math.max(...d) - Math.min(...d) < 1e-6);
  }
});

test('three continuous runs through all 16 stages, every main lane, stairway and final exit', async () => {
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
      const path = l.paths[lane % l.paths.length];
      const target = l.boards[path[0]].x,
        dir = Math.sign(target - p.x);
      for (let i = 0; dir * (target - p.x) > 0.09 && i < 250; i++) drive(dir * 0.75, 0);
      const route = path.map((id) => l.boards[id]);
      for (const b of [...route, null]) {
        const dest = b ? pose(b, w.t + 45 * STEP) : { x: p.x, z: l.end + 0.52 };
        const last = p.floor >= 0 ? l.boards[p.floor] : null;
        const start = last ? toWorld(toLocal(p, pose(last, w.t)), pose(last, w.t + STEP)) : p;
        const cmd = controller(start, dest, lane === 1);
        for (let j = 0; j < 45; j++) {
          const { x, z } = cmd(j);
          drive(x, z, j === 0);
        }
        assert(!p.wet && !p.down);
        if (b) assert.equal(p.floor, b.id, 'lane ' + lane + ' board ' + b.id + ' level ' + l.n);
        jumps++;
      }
      assert.equal(p.floor, -2);
      assert.equal(p.n, l.n);
      for (let i = 0; i < 240 && Math.abs(p.x) > 0.13; i++) drive(-Math.sign(p.x), 0);
      for (let i = 0; i < 70 && !p.exit; i++) drive(0, 1);
      assert(p.exit, 'door at ' + l.n);
      for (let i = 0; i < Math.ceil(EXIT_TIME / STEP) + 1; i++) w.tick();
    }
    assert(p.done);
  }
  console.log('continuous path jumps', jumps);
});

test('host-seeded interleaving keeps first, last and the original progression stable', () => {
  const orders = new Set();
  for (const seed of [1, 87, 148362, 17, 631419, 54398592, 403930]) {
    const levels = campaign(seed);
    const order = levels.map((l) => l.id);
    assert.equal(levels.length, 16);
    assert.equal(new Set(order).size, 16);
    assert.equal(order[0], 'pool');
    assert.equal(order.at(-1), 'abyss');
    assert.deepEqual(
      order,
      campaign(seed).map((l) => l.id),
    );
    assert.deepEqual(
      levels.filter((l) => l.original).map((l) => l.original),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    for (const id of ['bamboo', 'jungle', 'hades', 'orbit'])
      assert(order.indexOf(id) >= 1 && order.indexOf(id) < 11);
    orders.add(order.join('-'));
  }
  assert(orders.size >= 5);
});
test('channel constrains the swimmer and the camera at every bend, with at most two bank signs', () => {
  for (const l of LEVELS.filter((l) => l.channel)) {
    assert(l.signs.length >= 1 && l.signs.length <= 2);
    for (const q of l.channel)
      for (const s of [-1, 1]) {
        const x = confine(l, 100 * s, q.z);
        assert(Math.abs(x - q.x) < q.half);
        assert.equal(confine(l, q.x, q.z), q.x);
      }
    for (const sign of l.signs) {
      const row = section(l, sign.z);
      assert(Math.abs(sign.x - row.x) > row.half - 1);
    }
  }
});
