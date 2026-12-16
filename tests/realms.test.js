import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { World } from '../simulation.js';
import { LEVELS, distance, pose, STEP, DECK } from '../public/levels.js';
import { processionPose, RISE, PART, FLIGHT, OPEN_RANGE, STRIKE_RANGE } from '../public/ambush.js';
import { sedan, bride, drawProcession } from '../public/wedding.js';
import { Vector3 } from '../public/assets/three.js';
import { waterGeometry } from '../public/scenery.js';
import { section } from '../public/channel.js';
function steps(w, n) {
  for (let i = 0; i < n; i++) w.tick();
}
const l = LEVELS.find((s) => s.id === 'bamboo');
function bamboo() {
  const events = [];
  const w = new World(
    () => {},
    (p, m) => events.push([p.id, m.fx, w.t]),
  );
  const p = w.add({ name: '过客', level: l.n });
  steps(w, 19);
  return { events, w, p, pool: w.pools[l.n - 1] };
}
function fall(p, at = l.rest) {
  Object.assign(p, { x: at.x, z: at.z, y: -0.54, vy: -1, floor: null });
}
function until(w, test, limit = 500) {
  for (let i = 0; i < limit; i++) {
    if (test()) return;
    w.tick();
  }
  assert.fail('Timed out waiting for encounter transition');
}
test('the entire bamboo route is safe on wood, including the old ambush radius and dry jumps', () => {
  const { events, w, p, pool } = bamboo();
  for (const b of l.boards) {
    w.reset(p, l.n, { ...pose(b, w.t), id: b.id });
    steps(w, 150);
    assert.equal(p.floor, b.id);
    assert(!p.wet && !p.pursuer && !p.down);
    assert.equal(pool.hunter.mode, 'deep');
  }
  w.reset(p, l.n, l.boards[5]);
  steps(w, 20);
  w.command(p, { type: 'input', jump: true });
  steps(w, 15);
  assert.equal(p.floor, null);
  assert(!p.wet);
  steps(w, 60);
  assert.equal(p.floor, 5);
  assert.deepEqual(
    events.map((e) => e[1]),
    ['jump', 'land'],
  );
});
test('splash starts the horn, the closed sedan travels first and the bride leaves only at close range', () => {
  const { events, w, p, pool } = bamboo();
  const seat = sedan(),
    ghost = bride(),
    wake = new Vector3();
  const draw = () => drawProcession(seat, ghost, pool.hunter, p, w.t, STEP, wake);
  draw();
  assert(!seat.visible && !ghost.visible && seat.position.y < -2.9);
  fall(p);
  w.tick();
  const start = w.t,
    from = { ...p.pursuer },
    h = p.pursuer;
  assert.equal(h.mode, 'rise');
  assert.equal(h.target, p.id);
  assert(distance(h, p) > 10);
  assert.deepEqual(events, [
    [p.id, 'splash', start],
    [p.id, 'suona', start],
  ]);
  steps(w, 18);
  draw();
  assert(seat.visible && seat.position.y < 0 && !ghost.visible);
  assert.equal(distance(h, from), 0);
  until(w, () => h.mode === 'chase');
  assert(w.t - start >= RISE);
  let slide = 0;
  while (h.mode === 'chase' && slide < 190) {
    draw();
    assert(!ghost.visible);
    assert.equal(processionPose(h, w.t).open, 0);
    assert(Math.abs(seat.position.y) < 0.1);
    assert.equal(wake.x, seat.position.x);
    assert.equal(wake.y, seat.position.z);
    const before = distance(h, p);
    w.tick();
    assert(distance(h, p) < before);
    slide++;
  }
  assert.equal(h.mode, 'open');
  assert(distance(h, p) <= OPEN_RANGE);
  assert(Math.hypot(seat.position.x - from.x, seat.position.z + from.z) > 7);
  const opening = h.since;
  const closed = seat.children.map((o) => o.position.x);
  until(w, () => h.mode === 'strike');
  draw();
  assert(ghost.visible);
  assert.notDeepEqual(
    seat.children.map((o) => o.position.x),
    closed,
  );
  assert(w.t - opening >= PART && distance(h, p) <= STRIKE_RANGE);
  const atLaunch = ghost.position.clone();
  assert(Math.hypot(atLaunch.x - h.x, atLaunch.z + h.z) < 0.24);
  assert.deepEqual(
    events.map((e) => e[1]),
    ['splash', 'suona', 'chimes', 'wail'],
  );
  const launch = w.t;
  steps(w, Math.ceil(FLIGHT / STEP) - 1);
  draw();
  assert(!p.down);
  assert(ghost.position.distanceTo(atLaunch) > 1.6);
  const cameraGap = Math.hypot(ghost.position.x - p.x, ghost.position.z + p.z);
  assert(cameraGap > 0.5 && cameraGap < 0.7);
  w.tick();
  draw();
  assert(p.down && !p.pursuer && !ghost.visible);
  assert(w.t - launch >= FLIGHT);
  assert.equal(h.mode, 'dive');
  steps(w, 90);
  draw();
  assert.equal(pool.hunter.mode, 'deep');
  assert(!seat.visible && !ghost.visible);
  assert.deepEqual(
    events.map((e) => e[1]),
    ['splash', 'suona', 'chimes', 'wail', 'caught'],
  );
  for (const obj of [seat, ghost]) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      assert(o.matrixWorld.toArray().every(Number.isFinite));
      if (o.isMesh)
        for (const attr of Object.values(o.geometry.attributes))
          assert(attr.array.every(Number.isFinite));
    });
  }
});
test('a swimming player can jump clear after launch, with no lingering damage or immediate retarget', () => {
  const { w, p, pool, events } = bamboo();
  fall(p, l.boards[4]);
  w.tick();
  until(w, () => p.pursuer.mode === 'strike');
  w.command(p, { type: 'input', jump: true });
  w.tick();
  assert(p.wet && p.pursuer && !p.down);
  until(w, () => p.floor === 4, 45);
  assert(!p.down && !p.wet && !p.pursuer);
  assert.equal(pool.hunter.mode, 'dive');
  steps(w, 240);
  assert(!p.down && !p.wet);
  assert.equal(pool.hunter.mode, 'deep');
  assert.deepEqual(
    events.map((e) => e[1]),
    ['splash', 'suona', 'chimes', 'wail', 'wash', 'land'],
  );
});
test('touchdown wins on the exact hit tick on a plank and either bank', () => {
  for (const at of [l.boards[4], { x: 0, z: 0, id: -1 }, { x: 0, z: l.end, id: -2 }]) {
    const { w, p, pool, events } = bamboo();
    fall(p, at);
    w.tick();
    until(w, () => p.pursuer.mode === 'strike');
    steps(w, Math.ceil(FLIGHT / STEP) - 1);
    assert(w.t - p.pursuer.since < FLIGHT && w.t + STEP - p.pursuer.since >= FLIGHT);
    Object.assign(p, { x: at.x, z: at.z, y: DECK + 0.014, vy: -4 });
    w.tick();
    assert.equal(p.floor, at.id);
    assert.equal(pool.hunter.target, 0);
    assert(!p.wet && !p.down && !p.pursuer);
    assert(!events.some((e) => e[1] === 'caught'));
  }
});
test('a dry teammate is never selected, concurrent swimmers and spectators survive disconnects', () => {
  const { w, p, pool, events } = bamboo();
  const q = w.add({ name: '同伴', level: l.n }),
    r = w.add({ name: '看客', level: l.n });
  w.reset(r, l.n, l.boards[5]);
  steps(w, 20);
  fall(p, l.boards[4]);
  w.tick();
  steps(w, 50);
  fall(q, l.boards[6]);
  w.tick();
  assert.notEqual(p.pursuer, q.pursuer);
  assert.equal(w.snapshot(q).hunter.target, q.id);
  assert.equal(w.snapshot(r).hunter.target, p.id);
  until(w, () => p.pursuer.mode === 'strike');
  assert(!r.wet && !r.pursuer);
  w.remove(p);
  w.tick();
  assert.equal(w.snapshot(r).hunter.target, q.id);
  until(w, () => q.down);
  assert.equal(r.floor, 5);
  assert(!r.down && !r.pursuer && !events.some((e) => e[0] === r.id));
  assert.equal(pool.hunter.target, 0);
  assert.deepEqual(
    events.filter((e) => e[1] === 'caught').map((e) => e[0]),
    [q.id],
  );
});
test('early escape sinks from the current height, a second splash starts fresh, reset cancels the pass', () => {
  const { w, p, pool, events } = bamboo();
  fall(p);
  w.tick();
  steps(w, 16);
  const h = p.pursuer;
  const before = processionPose(h, w.t).surface;
  w.command(p, { type: 'restart' });
  assert.equal(h.mode, 'dive');
  assert.equal(processionPose(h, w.t).surface, before);
  steps(w, 17);
  assert(processionPose(h, w.t).surface < before);
  fall(p);
  w.tick();
  assert.notEqual(p.pursuer, h);
  assert.equal(p.pursuer.mode, 'rise');
  until(w, () => p.pursuer.mode === 'strike');
  w.command(p, { type: 'restart' });
  steps(w, 180);
  assert.equal(pool.hunter.mode, 'deep');
  assert(!p.wet && !p.down && !p.pursuer);
  assert.deepEqual(
    events.map((e) => e[1]),
    ['splash', 'suona', 'splash', 'suona', 'chimes', 'wail'],
  );
});
test('leaving the close range cancels opening or a pending strike instead of a long-range catch', () => {
  for (const mode of ['open', 'strike']) {
    const { w, p, events } = bamboo();
    fall(p);
    w.tick();
    until(w, () => p.pursuer.mode === mode);
    const h = p.pursuer;
    Object.assign(p, { x: 0, z: 1.5 });
    steps(w, 60);
    assert(distance(h, p) > OPEN_RANGE);
    assert.equal(h.mode, 'chase');
    assert(!p.down && !events.some((e) => e[1] === 'caught'));
    assert.equal(processionPose(h, w.t).open, 0);
  }
});
test('on bends and near both shores the sedan stays inside the channel and reaches a moving swimmer', () => {
  for (const z of [0.3, 12, 23.2, 31, 47, 51.7]) {
    for (const side of [-1, 1]) {
      const { w, p } = bamboo();
      const r = section(l, z);
      fall(p, { z, x: r.x + side * (r.half - 0.28) });
      w.tick();
      for (let i = 0; i < 530 && !p.down; i++) {
        const h = p.pursuer;
        const row = section(l, h.z);
        assert(Math.abs(row.x - h.x) < row.half - 1);
        assert(h.z >= 1 && h.z <= l.end - 1);
        if (h.mode === 'strike') assert(distance(h, p) <= STRIKE_RANGE + 0.001);
        const dir = z < 26 ? 1 : -1;
        w.command(p, { type: 'input', z: dir, x: side * 0.18 });
        w.tick();
      }
      assert(p.down);
    }
  }
});
test('water edges coincide with the physical channel along the full length', () => {
  const curved = LEVELS.filter((l) => l.channel);
  assert.equal(curved.length, 9);
  for (const l of curved) {
    const geo = waterGeometry(l),
      pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 65) {
      const row = section(l, pos.getY(i) + l.end * 0.5);
      assert(Math.abs(pos.getX(i) - (row.x - row.half - 0.06)) < 0.001);
      assert(Math.abs(pos.getX(i + 64) - (row.x + row.half + 0.06)) < 0.001);
    }
    geo.dispose();
  }
});
test('six new levels have their own hunters and no friendly vocal interruptions', () => {
  const w = new World();
  const extras = w.pools.filter((p) => !p.l.original);
  assert.equal(extras.length, 6);
  assert.equal(new Set(extras.map((p) => p.l.hunterKind)).size, 6);
  for (const pool of extras) assert.equal(pool.critters.length, 0);
});
test('all 16 music loops and 6 hunter cues are local, distinct audio files', () => {
  const sounds = [
    ...LEVELS.map((l) => 'score/' + l.id),
    'goblin',
    'alien',
    'wardens',
    'suona',
    'chimes',
    'wail',
  ];
  const hashes = new Set();
  for (const id of sounds) {
    const buffer = readFileSync(new URL('../public/sound/' + id + '.mp3', import.meta.url));
    assert(buffer.byteLength > (id.startsWith('score/') ? 250000 : 25000));
    assert.equal(buffer.slice(0, 3).toString(), 'ID3');
    hashes.add(createHash('sha256').update(buffer).digest('hex'));
  }
  assert.equal(hashes.size, sounds.length);
});
