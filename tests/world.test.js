import { EXIT_TIME, DOOR, doorOpen, exitFade } from '../public/exit.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn } from '../simulation.js';
import { LEVELS, STEP, DECK, pose, nearest, chaseTime, distance } from '../public/levels.js';
const steps = (w, n) => {
  for (let i = 0; i < n; i++) w.tick();
};
const command = (w, p, type, fields = {}) => w.command(p, { type, ...fields });
function poolTest(level = 1) {
  const log = [];
  const world = new World(
    () => {},
    (p, e) => log.push([p.id, e]),
  );
  const a = world.add({ name: '甲号', level }),
    b = world.add({ name: '乙号', level });
  steps(world, 20);
  return { world, a, b, pool: world.pools[level - 1], log };
}
function fall(p, x = 0, z = 1.37) {
  Object.assign(p, { x, z, y: -0.51, vy: -1, floor: null });
}
test('distance controls pursuit, landing ends pursuit including in swamp stages', () => {
  assert.equal(chaseTime(0, 55), 0.32);
  assert.equal(chaseTime(63, 55), 5.8);
  for (const { n: level } of LEVELS.filter((l) => l.original)) {
    const { world: w, a, pool } = poolTest(level);
    fall(a, 0, 3.02);
    w.tick();
    const h = pool.hunter;
    assert(a.wet);
    assert.equal(h.target, a.id);
    assert(h.arrival - w.t <= 6 && h.arrival - w.t >= 0.32);
    const original = distance(h, a);
    steps(w, 48);
    assert(distance(h, a) < original);
    command(w, a, 'input', { jump: true, x: 0, z: 0 });
    steps(w, 45);
    assert.equal(a.floor, 0);
    assert(!a.wet);
    assert.equal(h.mode, 'dive');
    assert.equal(a.slow > w.t, pool.l.swamp);
    const { x, z } = h;
    steps(w, 150);
    assert.equal(h.x, x);
    assert.equal(h.z, z);
    assert.equal(h.mode, 'deep');
    steps(w, 120);
    assert(w.t > a.slow);
  }
});
test('concurrent swimmers get independent interception times', () => {
  const { world: w, a, b, pool } = poolTest();
  fall(a, pool.hunter.x, pool.hunter.z);
  fall(b, 0, 1.65);
  w.tick();
  assert(a.pursuer.arrival < b.pursuer.arrival);
  steps(w, 19);
  assert(!a.down);
  steps(w, 3);
  assert(a.down);
  assert(!b.down);
  steps(w, 348);
  assert(b.down);
});
test('downed crawler cannot jump ashore, can send SOS, uninterrupted 3s rescue restores nearest board', () => {
  const { world: w, a, b, pool, log } = poolTest();
  fall(a, 0, 5);
  pool.hunter.x = 0;
  pool.hunter.z = 5;
  w.tick();
  steps(w, 123);
  assert(a.down);
  assert.equal(a.floor, null);
  command(w, a, 'help');
  assert.equal(log.filter(([, e]) => e.type === 'sos').length, 2);
  assert(w.snapshot(b).roster.find((q) => q.id === a.id).help);
  command(w, a, 'input', { z: -1, x: 0, jump: true });
  steps(w, 20);
  assert(a.z < 5 && a.z > 4.65);
  assert(a.y < 0);
  assert.equal(a.floor, null);
  spawn(b, 1, 0, { ...pose(pool.l.boards[0], w.t), id: 0 });
  steps(w, 120);
  assert(a.by === b.id);
  assert(a.progress > 1.9);
  w.reset(b);
  steps(w, 2);
  assert.equal(a.progress, 0);
  spawn(b, 1, 0, { ...pose(pool.l.boards[0], w.t), id: 0 });
  steps(w, 179);
  assert(a.down);
  assert(b.saving === a.id);
  const expected = nearest(pool, a, w.t, true);
  w.tick();
  assert(!a.down);
  assert.equal(a.floor, expected.id);
  assert(!a.help);
});
test('120s timeout and manual revive both reset to this level', () => {
  const { world: w, a, pool } = poolTest(8);
  fall(a, 2, 8);
  pool.hunter.x = 2;
  pool.hunter.z = 8;
  w.tick();
  steps(w, 123);
  assert(a.down);
  const death = a.down;
  steps(w, Math.floor((120 - (w.t - death)) / STEP) - 8);
  assert(a.down);
  assert(w.t - death < 120);
  steps(w, 30);
  assert(!a.down);
  assert.equal(a.n, 8);
  assert.equal(a.floor, -1);
  fall(a, 3, 9);
  steps(w, 960);
  assert(a.down);
  command(w, a, 'restart');
  assert(!a.down);
  assert.equal(a.n, 8);
  assert.equal(a.z, -1.38);
});
test('traps fracture after .84s and recover, rotation carries a stationary player', () => {
  const { world: w, a, b, pool } = poolTest(9);
  const trap = pool.l.boards.find((q) => q.trap),
    moving = pool.l.boards.find((q) => q.move && q.spin && !q.trap);
  spawn(a, 9, 0, { ...pose(trap, w.t), id: trap.id });
  spawn(b, 9, 0, { ...pose(moving, w.t), id: moving.id });
  steps(w, 45);
  assert.equal(a.floor, trap.id);
  steps(w, 36);
  assert(a.wet);
  assert(pool.cracks.has(trap.id));
  assert(distance(b, pose(moving, w.t)) < 1e-4);
  steps(w, 300);
  assert(!pool.cracks.has(trap.id));
  assert.equal(b.floor, moving.id);
});
test('only a player behind may be called, decline and expiry free, exactly 3 accepted in total', () => {
  const { world: w, a, b } = poolTest(2);
  command(w, a, 'invite', { id: b.id });
  assert(!b.invited);
  w.reset(a, 5);
  command(w, b, 'invite', { id: a.id });
  assert(!a.invited);
  command(w, a, 'invite', { id: b.id });
  command(w, b, 'answer', { yes: false });
  assert.equal(a.uses, 3);
  assert.equal(b.n, 2);
  command(w, a, 'invite', { id: b.id });
  steps(w, 1201);
  assert(!b.invited);
  assert.equal(a.uses, 3);
  for (let n = 5; n < 8; n++) {
    w.reset(a, n);
    command(w, a, 'invite', { id: b.id });
    command(w, b, 'answer', { yes: true });
    assert.equal(b.n, n);
    assert.equal(distance(a, b), 0);
    assert.equal(a.uses, 7 - n);
  }
  w.reset(a, 10);
  command(w, a, 'invite', { id: b.id });
  assert(!b.invited);
});
test('exit crosses all 16 checkpoints, final screen and replay', () => {
  const { world: w, a } = poolTest();
  for (let n = 1; n <= LEVELS.length; n++) {
    assert.equal(a.n, n);
    steps(w, 18);
    const end = w.pools[n - 1].l.end;
    Object.assign(a, { floor: -2, x: 0, z: end + 0.2, y: DECK });
    steps(w, 20);
    assert.equal(a.exit, null);
    Object.assign(a, { x: 4, z: end + DOOR - 0.9 });
    steps(w, 20);
    assert.equal(a.n, n);
    assert.equal(a.exit, null);
    Object.assign(a, { x: 0.8, z: end + DOOR - 2.2 });
    w.tick();
    assert(a.exit);
    assert.equal(doorOpen(0), 0);
    steps(w, 60);
    assert.equal(doorOpen(w.t - a.exit.start), 1);
    assert.equal(a.y, DECK);
    assert.equal(a.n, n);
    command(w, a, 'input', { x: 1, z: -1, jump: true });
    command(w, a, 'restart');
    steps(w, 130);
    assert(a.y < DECK && a.z > end + DOOR);
    assert.equal(a.n, n);
    assert.equal(exitFade(w.t - a.exit.start), 0);
    assert.equal(exitFade(EXIT_TIME - 0.1), 1);
    steps(w, Math.ceil(EXIT_TIME / STEP) - 190 + 1);
    assert(!a.exit);
  }
  assert(a.done);
  assert.equal(a.n, LEVELS.length);
  command(w, a, 'replay');
  assert.equal(a.n, 1);
  assert(!a.done);
});
test('a downed player can call a teammate from a lower level to the nearest safe board', () => {
  const { world: w, a, b } = poolTest(2);
  w.reset(a, 7);
  steps(w, 20);
  fall(a, 0, 5);
  const pool = w.pools[6];
  pool.hunter.x = 0;
  pool.hunter.z = 5;
  steps(w, 185);
  assert(a.down);
  command(w, a, 'invite', { id: b.id });
  assert(b.invited);
  const near = nearest(pool, a, w.t, true);
  command(w, b, 'answer', { yes: true });
  assert.equal(a.uses, 2);
  assert.equal(b.n, 7);
  assert.equal(b.floor, near.id);
  assert.equal(b.down, 0);
  assert(!b.wet);
});

test('simultaneous touchdown allows one occupant, then releases the seat on takeoff', () => {
  const { world: w, a, b, pool, log } = poolTest(1);
  const chip = pool.l.boards.find((b) => b.solo),
    pt = pose(chip, w.t);
  for (const p of [a, b])
    Object.assign(p, { x: pt.x, z: pt.z, y: DECK + 0.015, floor: null, vy: -6 });
  w.tick();
  assert.equal(a.floor, chip.id);
  assert.equal(b.floor, null);
  assert(log.some(([id, m]) => id === b.id && m.type === 'note' && m.text.includes('单人板')));
  assert.equal(pool.seats.get(chip.id), a.id);
  steps(w, 12);
  assert(b.wet);
  command(w, a, 'input', { x: 1, z: 0, jump: true });
  w.tick();
  assert(!pool.seats.has(chip.id));
  command(w, b, 'input', { x: 0, z: 0, jump: true });
  steps(w, 40);
  assert.equal(b.floor, chip.id);
  assert(!b.wet);
});
test('rescue from a single plank takes 3s and leaves the rescuer in place', () => {
  const { world: w, a, b, pool } = poolTest(1);
  const chip = pool.l.boards.find((b) => b.solo);
  w.reset(a, 1, { ...pose(chip, w.t), id: chip.id });
  Object.assign(b, { x: chip.x + 0.87, z: chip.z, y: -1.05, floor: null, wet: true, down: w.t });
  const target = nearest(pool, b, w.t, true);
  steps(w, 179);
  assert(b.down);
  assert(a.saving === b.id);
  w.tick();
  assert(!b.down);
  assert.equal(b.floor, target.id);
  assert.notEqual(b.floor, chip.id);
  assert.equal(a.floor, chip.id);
  assert(!pool.l.boards[b.floor].trap);
});
test('summoning from an occupied single plank uses the nearest free stable platform', () => {
  const { world: w, a, b, pool } = poolTest(7);
  w.reset(b, 1);
  const chip = pool.l.boards.find((b) => b.solo);
  w.reset(a, 7, { ...pose(chip, w.t), id: chip.id });
  const target = nearest(pool, a, w.t, true);
  command(w, a, 'invite', { id: b.id });
  command(w, b, 'answer', { yes: true });
  assert.equal(a.uses, 2);
  assert.equal(a.floor, chip.id);
  assert.equal(b.n, 7);
  assert.notEqual(b.floor, a.floor);
  assert.equal(b.floor, target.id);
  assert(!pool.l.boards[b.floor].trap);
  w.remove(a);
  assert(!pool.seats.has(chip.id));
});

test('short pounce in every original pool, no early or duplicate hit', () => {
  for (const { n } of LEVELS.filter((l) => l.original)) {
    for (const d of [0, 2, 5, 8, 12]) {
      const { world: w, a, pool, log } = poolTest(n);
      const seconds = chaseTime(d, pool.l.end);
      fall(a);
      Object.assign(pool.hunter, { x: 0, z: 1.37 + d });
      w.tick();
      const start = w.t;
      assert(Math.abs(a.pursuer.arrival - start - seconds) < 1e-8);
      steps(w, Math.ceil(seconds / STEP - 1e-8) - 1);
      assert(!a.down);
      w.tick();
      assert(a.down);
      assert(Math.abs(a.down - start - seconds) < STEP);
      steps(w, 12);
      assert.equal(log.filter(([, msg]) => msg.fx === 'caught').length, 1);
    }
  }
});
test('a swimmer that closes in triggers a pounce sooner than the original deadline', () => {
  const { world: w, a, pool } = poolTest();
  fall(a);
  w.tick();
  const initial = a.pursuer.arrival;
  a.x = pool.hunter.x;
  a.z = pool.hunter.z;
  steps(w, 22);
  assert(a.down && a.down < initial);
});
test('a last-moment unassisted vertical jump onto the board stops the chase', () => {
  const { world: w, a, pool, log } = poolTest();
  fall(a, 0, 3.02);
  Object.assign(pool.hunter, { x: 0, z: 8.02 });
  w.tick();
  steps(w, 20);
  command(w, a, 'input', { jump: true, x: 0, z: 0 });
  steps(w, 39);
  assert.equal(a.floor, 0);
  assert.equal(pool.hunter.mode, 'dive');
  steps(w, 30);
  assert(!a.down && !a.wet);
  assert(!log.some(([, msg]) => msg.fx === 'caught'));
});
