import test from 'node:test';
import assert from 'node:assert/strict';
import { makePool, physics, spawn, startJump, World } from '../simulation.js';
import { LEVELS, STEP, DECK, pose, toLocal, toWorld, surface, distance } from '../public/levels.js';
import { FOOT, launch, stickDirection, WATER_LINE } from '../public/jump.js';

test('dead zone, hysteresis, small angular corrections and full speed from light push', () => {
  assert.deepEqual(stickDirection(2, 9, 60), { x: 0, z: 0 });
  assert.equal(stickDirection(0, 9, 60, 0, 1).z, 1);
  assert.equal(stickDirection(0, 5, 60, 0, 1).z, 0);
  assert(stickDirection(1, 18, 60, 0, 1).x > 0);
  for (const r of [11, 18, 45, 60, 120]) {
    const m = stickDirection(r * 0.6, r * 0.8, 60);
    assert(Math.abs(m.x - 0.6) < 1e-8 && Math.abs(m.z - 0.8) < 1e-8);
    assert(Math.abs(Math.hypot(m.x, m.z) - 1) < 1e-8);
  }
});

test('neither a landing coordinate nor a selected board is generated on input or jump', () => {
  const w = new World(),
    p = w.add({ name: '方向' });
  for (let i = 0; i < 20; i++) w.tick();
  w.command(p, { type: 'input', x: 0.2, z: 0.98, jump: true });
  w.command(p, { type: 'input', x: 0, z: 0 });
  for (let i = 0; i < 45; i++) {
    w.tick();
    assert(!('target' in w.snapshot(p).roster[0]));
  }
  assert.equal(p.floor, 0);
  assert(p.x > 0.76 && p.x < 0.8);
  assert(Math.abs(p.z - 3.02) > 0.4);
});
test('mid-air input changes direction, a miss falls in, the world cannot select a board', () => {
  const l = LEVELS[0],
    pool = makePool(l);
  for (const angle of [0, 0.43]) {
    const p = { id: 1 };
    spawn(p, l.n, 0);
    p.input = { x: Math.sin(angle), z: Math.cos(angle) };
    startJump(p, 1);
    for (let j = 0; j < 58; j++) {
      if (j === 14) p.input = { x: 1, z: 0 };
      if (j === 36) p.input = { x: 0, z: 0 };
      p.inputAt = 1 + j * STEP;
      physics(p, pool, p.inputAt);
    }
    assert(p.x > 0.74);
    assert.equal(p.wet, !!angle);
  }
  assert.deepEqual(launch({ x: 0, z: 0.15 }, false, false), launch({ x: 0, z: 1 }, false, false));
});
test('holding direction continues through landing and walking off a ledge is possible', () => {
  for (const jump of [true, false]) {
    const p = { id: 6 },
      pool = makePool(LEVELS[0]);
    spawn(p, 1, 0);
    p.input = { x: 0, z: 1 };
    if (jump) startJump(p, 1);
    for (let i = 0; i < 80; i++) {
      p.inputAt = 1 + i * STEP;
      physics(p, pool, p.inputAt);
      if (jump && i === 44) assert.equal(p.floor, 0);
    }
    assert(p.wet);
    assert.equal(p.floor, null);
  }
});
test('the swept foot catches a moving, spinning rim even if the final sample clears it', () => {
  const l = LEVELS.find((l) => l.original === 9),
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
  const l = LEVELS.find((l) => l.original === 7),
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

test('a neutral water jump only climbs a board directly overhead and checks occupancy', () => {
  for (const l of LEVELS) {
    const pool = makePool(l),
      chip = l.boards.find((b) => b.solo);
    for (const [dx, taken] of [
      [0, false],
      [1.6, false],
      [0, true],
    ]) {
      const p = { id: 8 };
      spawn(p, l.n, 0);
      const q = pose(chip, 4 + 37 * STEP);
      Object.assign(p, { x: q.x + dx, z: q.z, y: WATER_LINE, wet: true, floor: null });
      if (taken) pool.seats.set(chip.id, 12);
      startJump(p, 4);
      for (let i = 0; i < 39; i++) physics(p, pool, 4 + i * STEP);
      assert.equal(p.floor, dx || taken ? null : chip.id);
      assert.equal(p.wet, !!dx || taken);
    }
  }
});
test('direction release timing adjusts jump range continuously without changing stick power', () => {
  let previous = 0;
  for (const hold of [1, 10, 24, 42]) {
    const p = { id: 1 },
      pool = makePool(LEVELS[0]);
    spawn(p, 1, 0);
    p.input = { x: 0, z: 1 };
    startJump(p, 1);
    for (let j = 0; j < 45; j++) {
      if (j === hold) p.input = { x: 0, z: 0 };
      p.inputAt = 1 + j * STEP;
      physics(p, pool, p.inputAt);
    }
    assert.equal(p.floor, 0);
    assert(p.z > previous);
    previous = p.z;
  }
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
