import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, makePool } from '../simulation.js';
import { tickCompanions } from '../companions.js';
import {
  LEVELS,
  DECK,
  STEP,
  toLocal,
  toWorld,
  distance,
  pose,
  contains,
} from '../public/levels.js';
import { avatar, companion } from '../public/characters.js';
import { PALETTE } from '../public/looks.js';

test('ordinary walking nudges a mouse over the edge, both players see it recover, no hunt', () => {
  const w = new World(),
    left = w.add({ name: '小明' }),
    right = w.add({ name: '小红' });
  const pool = w.pools[0],
    a = pool.critters[0],
    b = pool.l.boards[a.board];
  const at = toWorld({ x: a.feet.x, z: -0.63 }, pose(b, w.t));
  w.reset(left, 1, { ...at, id: b.id });
  const seen = new Set(),
    stamps = {};
  for (let i = 0; i < 350; i++) {
    if (!(i % 5)) w.command(left, { type: 'input', z: i < 39 ? 0.75 : 0, x: 0, yaw: 0 });
    w.tick();
    seen.add(a.state);
    stamps[a.state] ??= w.t;
    assert.deepEqual(w.snapshot(left).critters, w.snapshot(right).critters);
    assert.equal(left.floor, 0);
    assert.equal(pool.hunter.mode, 'idle');
  }
  assert.deepEqual([...seen], ['idle', 'push', 'fall', 'splash', 'swim', 'climb']);
  assert(stamps.swim - stamps.splash >= 1.8);
  assert.equal(a.state, 'idle');
  assert.equal(a.y, DECK);
  assert(contains(b, toLocal(a, pose(b, w.t))));
});

test('all 90 companions stay put on their planks and return safely after falling, including moving and spinning boards', () => {
  let moving = 0,
    spinning = 0;
  for (const l of LEVELS.filter((l) => l.original)) {
    const pool = makePool(l);
    assert.equal(pool.critters.filter((a) => a.kind === 'mouse').length, 3);
    assert.equal(pool.critters.filter((a) => a.kind === 'baby').length, 3);
    assert.equal(pool.critters.filter((a) => a.kind === 'doubao').length, 3);
    assert.equal(new Set(pool.critters.map((a) => a.board)).size, 9);
    for (const a of pool.critters) {
      const b = l.boards[a.board],
        q = pose(b, 71.1);
      if (b.spin) spinning++;
      if (b.move) moving++;
      assert(!b.solo && !b.trap);
      assert(contains(b, a.feet));
      tickCompanions(pool, [], 71.1);
      const fixed = { ...a.feet };
      const inactive = { ...a, vx: 0, vz: 0, floor: b.id };
      const jumped = { ...inactive, floor: null, vz: 4 };
      tickCompanions(pool, [inactive, jumped], 71.1);
      assert.equal(a.state, 'idle');
      assert(distance(fixed, toLocal(a, q)) < 1e-6);
    }
    let t = 71.1;
    const seen = pool.critters.map(() => new Set());
    for (let i = 0; i < 430; i++) {
      t += STEP;
      const people = pool.critters.map((a) => {
        const q = pose(l.boards[a.board], t),
          at = toWorld(a.feet, q),
          v = { x: -Math.sin(q.a), z: Math.cos(q.a) };
        return {
          floor: a.board,
          x: at.x - 0.28 * v.x,
          z: at.z - 0.28 * v.z,
          vx: v.x * 5,
          vz: v.z * 5,
        };
      });
      tickCompanions(pool, i < 37 ? people : [], t);
      for (const a of pool.critters) seen[a.id].add(a.state);
    }
    for (const a of pool.critters) {
      assert.deepEqual([...seen[a.id]], ['push', 'fall', 'splash', 'swim', 'climb', 'idle']);
      const b = l.boards[a.board];
      assert(contains(b, toLocal(a, pose(b, t))));
      assert.equal(a.y, DECK);
      assert.equal(a.state, 'idle');
    }
    assert.equal(pool.seats.size, 0);
    assert.equal(pool.cracks.size, 0);
  }
  assert(moving && spinning);
});

test('avatars default to peach, keep selection through checkpoint and reject invalid edits', () => {
  const w = new World(),
    a = w.add({ name: '旧账号' }),
    b = w.add({ name: '新玩家', avatar: 'diver', color: 4 });
  assert.deepEqual([a.avatar, a.color], ['peach', 0]);
  assert.equal(b.avatar, 'diver');
  for (const avatar of ['peach', 'diver'])
    for (let color = 0; color < 6; color++) {
      w.command(a, { type: 'appearance', avatar, color });
      w.reset(a, 1);
      w.command(a, { type: 'appearance', avatar: 'other', color: 3 });
      w.command(a, { type: 'appearance', avatar: 'peach', color: 6 });
      const mate = w.snapshot(b).roster.find((v) => v.id === a.id);
      assert.deepEqual([mate.avatar, mate.color], [avatar, color]);
    }
  assert.equal(new Set(PALETTE.map((p) => p[1])).size, 6);
});
test('chat attributes sender on server, reaches other levels, caps code points, sanitizes control text and throttles', () => {
  const log = [],
    w = new World(
      () => {},
      (q, m) => log.push([q, m]),
    );
  const a = w.add({ name: '发送人' }),
    b = w.add({ name: '接收人', level: 7 });
  for (const text of [null, 55, '  ', '\u202e\u0000', '\u200d'])
    w.command(a, { type: 'chat', text });
  assert.equal(log.length, 0);
  w.command(a, { type: 'chat', name: '假名', n: 9, id: b.id, text: '你好\n' + '👋'.repeat(83) });
  w.command(a, { type: 'chat', text: '重复' });
  assert.equal(log.length, 2);
  assert.equal(log[1][0], b);
  const m = log[1][1];
  assert.equal(m.name, a.name);
  assert.equal(m.n, 1);
  assert.equal(m.id, a.id);
  assert.equal(m.text, '你好 ' + '👋'.repeat(77));
  assert(a.wave);
  for (let i = 0; i < 38; i++) w.tick();
  w.command(a, { type: 'chat', text: '再见' });
  assert.equal(log.length, 4);
});
test('animated geometry for two avatars and both tiny companions is finite across all poses', () => {
  const poses = [
    { pace: 0 },
    { pace: 5 },
    { floor: null, vy: 6 },
    { landing: 1 },
    { wet: true },
    { wet: true, down: 1 },
    { wave: 1 },
  ];
  for (const model of [
    avatar(undefined, {}),
    avatar(undefined, { avatar: 'diver', color: 0 }),
    companion(undefined, 'doubao'),
    companion(undefined, 'mouse'),
    companion(undefined, 'baby'),
  ]) {
    const meshes = [];
    model.traverse((m) => {
      if (m.isMesh) meshes.push(m);
    });
    const keys = new Set();
    for (const [i, state] of [
      'idle',
      'push',
      'fall',
      'splash',
      'swim',
      'climb',
      'idle',
    ].entries()) {
      model.animate(1.2, { ...poses[i], state, since: 1 });
      model.updateMatrixWorld(true);
      const matrices = meshes.flatMap((m) => m.matrixWorld.toArray());
      assert(matrices.every(Number.isFinite));
      keys.add(JSON.stringify(matrices));
    }
    assert(keys.size >= 3);
    for (const m of meshes) {
      for (const attr of Object.values(m.geometry.attributes))
        assert(attr.array.every(Number.isFinite));
      m.geometry.dispose();
    }
  }
});

test('all 90 figures crawl short distances, stand again and never leave a board without player contact', () => {
  for (const l of LEVELS.filter((l) => l.original)) {
    const pool = makePool(l),
      idle = { floor: -1, x: 0, z: -1, vx: 0, vz: 0 };
    const origins = pool.critters.map((a) => a.feet);
    const moved = new Set(),
      stood = new Set();
    for (let i = 0; i < 60 * 32; i++) {
      const t = 1 + i * STEP;
      tickCompanions(pool, [idle], t);
      for (const a of pool.critters) {
        const b = l.boards[a.board];
        assert(['crawl', 'idle'].includes(a.state));
        assert.equal(a.y, DECK);
        assert(contains(b, toLocal(a, pose(b, t))));
        if (a.state === 'crawl') {
          assert(distance(a.path.start, a.feet) <= 0.701);
          if (distance(origins[a.id], a.feet) > 0.12) moved.add(a.id);
        } else if (moved.has(a.id)) stood.add(a.id);
      }
    }
    assert.equal(stood.size, 9, 'level ' + l.n);
  }
});

test('a moving player can kick a crawling figure and interrupt its route', () => {
  const pool = makePool(LEVELS[0]),
    a = pool.critters[0],
    b = pool.l.boards[a.board];
  a.nextMove = 0;
  const player = { x: 0, z: -2, floor: -1, vx: 0, vz: 0 };
  tickCompanions(pool, [player], 1);
  assert.equal(a.state, 'crawl');
  for (let i = 1; i < 90 && a.state !== 'fall'; i++) {
    const t = 1 + i * STEP,
      q = pose(b, t);
    const at = toWorld({ x: a.feet.x, z: a.feet.z - 0.25 }, q);
    Object.assign(player, at, { floor: b.id, vx: -Math.sin(q.a) * 3, vz: Math.cos(q.a) * 3 });
    tickCompanions(pool, [player], t);
  }
  assert.equal(a.state, 'fall');
  assert(player.kick > 1);
});

test('crawling rigs keep their supporting limbs at plank height while moving and rising', async () => {
  const { Box3 } = await import('../public/assets/three.js');
  for (const kind of ['mouse', 'baby', 'doubao']) {
    const model = companion(undefined, kind);
    const box = new Box3();
    for (let i = 0; i < 110; i += 2) {
      model.animate(i * STEP, { state: 'crawl', since: 0 });
      model.updateMatrixWorld(true);
      box.setFromObject(model, true);
      assert(box.min.y >= -0.012 && box.min.y < 0.026, kind + ' feet at ' + box.min.y);
    }
  }
});
