import test from 'node:test';
import assert from 'node:assert/strict';
import { makePool, physics, spawn, startJump, World } from '../simulation.js';
import { LEVELS, STEP, DECK, pose, toLocal, toWorld, surface, distance } from '../public/levels.js';
import { FOOT, planJump, stickDirection, WATER_LINE } from '../public/jump.js';

test('direction only: dead zone, hysteresis, axis stability and continuous diagonal aim', () => {
  assert.deepEqual(stickDirection(2, 9, 60), { x: 0, z: 0 });
  assert.deepEqual(stickDirection(1, 13, 60, 0, 1), { x: 0, z: 1 });
  assert.deepEqual(stickDirection(0, 7, 60, 0, 1), { x: 0, z: 0 });
  for (const radius of [18, 25, 53, 60, 120]) {
    assert.deepEqual(stickDirection(2, radius, 60), { x: 0, z: 1 });
    const a = stickDirection(radius * 0.6, radius * 0.8, 60);
    assert(Math.abs(a.x - 0.6) < 1e-7 && Math.abs(a.z - 0.8) < 1e-7);
  }
});

test('a release in the takeoff tick and turning the camera mid-air preserve the selected landing', () => {
  const w = new World(),
    p = w.add({ name: '方向' });
  for (let i = 0; i < 20; i++) w.tick();
  w.command(p, { type: 'input', x: 0, z: 0.3, jump: true });
  w.command(p, { type: 'input', x: 0, z: 0 });
  w.tick();
  assert.equal(w.snapshot(p).roster[0].target.id, 0);
  for (let i = 1; i < 45; i++) {
    w.command(p, { type: 'input', x: 1, z: 0, yaw: Math.PI / 2 });
    w.tick();
  }
  assert.equal(p.floor, 0);
  assert(distance(p, w.pools[0].l.boards[0]) < 1e-7);
});

test('slightly off-axis directions still select moving neighbours at all ten stages', () => {
  for (const l of LEVELS) {
    const pool = makePool(l);
    for (const t of [1, 3.2, 8.13, 19.13, 23.1, 32, 43.3, 50.4]) {
      for (const b of l.boards)
        for (const id of b.links) {
          const p = { ...pose(b, t), floor: b.id, y: DECK };
          const q = pose(l.boards[id], t);
          for (const sign of [-1, 1]) {
            const yaw = Math.atan2(q.x - p.x, q.z - p.z) + (sign * Math.PI) / 20;
            const plan = planJump(pool, p, { x: Math.sin(yaw), z: Math.cos(yaw) }, t);
            assert.equal(plan.target?.id, id, 'level ' + l.n + ' board ' + id);
          }
        }
    }
  }
});

test('held direction stays on a one-person board, even across a stale heartbeat, then releases to walk', () => {
  const l = LEVELS[3],
    pool = makePool(l),
    chip = l.boards[2],
    from = l.boards[1];
  const t = 8,
    source = pose(from, t),
    goal = pose(chip, t + 44 * STEP);
  const p = { id: 1 };
  spawn(p, l.n, 0, { ...pose(from, t - STEP), id: from.id });
  const input = { x: goal.x - source.x, z: goal.z - source.z };
  p.input = input;
  p.inputAt = t;
  startJump(p, t);
  for (let i = 0; i < 120; i++) {
    if (i >= 50) p.inputAt = t + i * STEP;
    physics(p, pool, t + i * STEP);
  }
  assert.equal(p.floor, chip.id);
  assert(distance(p, pose(chip, t + 119 * STEP)) < 1e-6);
  p.input = { x: 0, z: 0 };
  physics(p, pool, t + 120 * STEP);
  p.input = input;
  physics(p, pool, t + 121 * STEP);
  assert(Math.hypot(p.vx, p.vz) > 0);
});

test('the swept foot catches a moving, spinning rim even if the final sample clears it', () => {
  const l = LEVELS[8],
    pool = makePool(l);
  const b = l.boards.find((b) => b.spin && b.move && !b.trap);
  const t = 19,
    prev = pose(b, t - STEP),
    q = pose(b, t);
  let edge = b.w / 2 + FOOT;
  while (surface(pool, toWorld({ x: edge, z: 0 }, prev), t - STEP, FOOT) !== b.id) edge -= 0.005;
  const p = { id: 1 };
  spawn(p, l.n, 0);
  Object.assign(p, toWorld({ x: edge - 0.045, z: 0 }, prev), {
    floor: null,
    y: DECK + 0.011,
    vy: -7.4,
    vx: 8.5 * Math.cos(q.a),
    vz: 8.5 * Math.sin(q.a),
  });
  const final = { x: p.x + p.vx * STEP, z: p.z + p.vz * STEP };
  assert.equal(surface(pool, final, t, FOOT), null);
  physics(p, pool, t);
  assert.equal(p.floor, b.id);
  assert.equal(p.y, DECK);
  assert.equal(p.wet, false);
  assert.equal(surface(pool, p, t, FOOT), b.id);
  const local = toLocal(p, q);
  physics(p, pool, t + STEP);
  assert(distance(local, toLocal(p, pose(b, t + STEP))) < 1e-7);
});

test('a late rim contact catches the lip, but swimming below it and a broken trap do not', () => {
  const l = LEVELS[6],
    pool = makePool(l),
    b = l.boards.find((b) => b.trap),
    t = 5;
  for (const kind of ['late', 'under', 'broken']) {
    const p = { id: 4 };
    spawn(p, l.n, 0);
    Object.assign(p, pose(b, t), {
      floor: null,
      vy: -6,
      wet: true,
      y: kind === 'under' ? WATER_LINE : DECK - 0.05,
    });
    if (kind === 'broken') pool.cracks.set(b.id, 3);
    physics(p, pool, t);
    assert.equal(p.floor, kind === 'late' ? b.id : null);
    assert.equal(p.wet, kind !== 'late');
  }
});

test('directed water jumps stop on the board even at short range and respect occupancy', () => {
  for (const l of LEVELS) {
    const pool = makePool(l),
      chip = l.boards.find((b) => b.solo);
    const p = { id: 2 };
    spawn(p, l.n, 0);
    const q = pose(chip, 4 + 37 * STEP);
    Object.assign(p, {
      x: q.x,
      z: q.z - 1.1,
      y: WATER_LINE,
      wet: true,
      floor: null,
      input: { x: 0, z: 1 },
    });
    pool.seats.set(chip.id, 3);
    assert.notEqual(planJump(pool, p, p.input, 4).target?.id, chip.id);
    pool.seats.clear();
    startJump(p, 4);
    for (let i = 0; i < 66; i++) {
      p.inputAt = 4 + i * STEP;
      physics(p, pool, p.inputAt);
    }
    assert.equal(p.floor, chip.id);
    assert(!p.wet);
    assert(distance(p, pose(chip, p.inputAt)) < 1e-6);
  }
});

test('holding forward directly under a board climbs onto it instead of sailing past', () => {
  const l = LEVELS[0],
    pool = makePool(l),
    b = l.boards[0],
    p = { id: 4 };
  spawn(p, l.n, 0);
  Object.assign(p, {
    x: b.x,
    z: b.z + 0.22,
    y: WATER_LINE,
    wet: true,
    floor: null,
    input: { x: 0, z: 1 },
  });
  startJump(p, 1);
  for (let i = 0; i < 45; i++) physics(p, pool, 1 + i * STEP);
  assert.equal(p.floor, b.id);
  assert(!p.wet);
});

test('aiming from the edge gives time to press jump and a broken board still drops the player', () => {
  const l = LEVELS[0],
    pool = makePool(l),
    p = { id: 6 };
  spawn(p, l.n, 0);
  p.input = { x: 0, z: 1 };
  for (let i = 0; i < 60; i++) {
    p.inputAt = 1 + i * STEP;
    physics(p, pool, p.inputAt);
  }
  assert.equal(p.floor, -1);
  assert(p.hold);
  startJump(p, 2);
  for (let i = 0; i < 45; i++) physics(p, pool, 2 + i * STEP);
  assert.equal(p.floor, 0);
  pool.cracks.set(0, 2);
  for (let i = 0; i < 30; i++) physics(p, pool, 2.75 + i * STEP);
  assert(p.wet);
});

test('separate players can finish independently without teleporting spectators or spending a summon', () => {
  const w = new World(),
    a = w.add({ name: '甲', level: 2 }),
    b = w.add({ name: '乙', level: 2 });
  const c = w.add({ name: '丙', level: 1 });
  Object.assign(a, { floor: -2, z: LEVELS[1].end + 4 });
  for (let i = 0; i < 30; i++) w.tick();
  const other = w.snapshot(b).roster.find((q) => q.id === a.id);
  assert(other.exit);
  assert(!b.exit);
  w.command(a, { type: 'invite', id: c.id });
  assert(!c.invited);
  for (let i = 0; i < 330; i++) w.tick();
  assert.equal(a.n, 3);
  assert.equal(b.n, 2);
  assert.equal(a.uses, 3);
});
