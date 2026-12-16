import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { World } from '../simulation.js';
import { LEVELS, distance } from '../public/levels.js';
import { bridalFlight, VEIL, STRIKE, RETURN } from '../public/ambush.js';
import { sedan } from '../public/spirits.js';
import { waterGeometry } from '../public/scenery.js';
import { section } from '../public/channel.js';
function steps(w, n) {
  for (let i = 0; i < n; i++) w.tick();
}
const l = LEVELS.find((s) => s.id === 'bamboo');
function approach() {
  const events = [];
  const w = new World(
    () => {},
    (p, m) => events.push([p.id, m.fx]),
  );
  const p = w.add({ name: '过客', level: l.n });
  steps(w, 19);
  assert(!p.ambush);
  return { events, w, p };
}
test('a dry approach opens the curtains, then the bride launches, hits once and dislodges the player', () => {
  const { events, w, p } = approach();
  const chair = { ...l.rest };
  const board = l.boards[4];
  w.reset(p, l.n, board);
  w.tick();
  const flight = p.ambush;
  assert(flight);
  assert.equal(p.wet, false);
  assert.equal(distance(bridalFlight(l, flight, w.t), chair), 0);
  assert.equal(bridalFlight(l, flight, w.t + VEIL).reveal, 1);
  assert(distance(bridalFlight(l, flight, w.t + STRIKE), p) < 0.001);
  steps(w, 36);
  assert.deepEqual(
    events.map((e) => e[1]),
    ['chimes', 'wail'],
  );
  assert.equal(p.floor, board.id);
  for (let i = 0; i < 72 && !p.wet; i++) w.tick();
  assert(p.wet);
  assert(flight.hit && !p.ambush);
  assert(distance(p.pursuer, bridalFlight(l, flight, w.t)) < 0.25);
  assert.equal(events.filter((e) => e[1] === 'shove').length, 1);
  assert.deepEqual(l.rest, chair);
  w.command(p, { type: 'restart' });
  w.tick();
  assert(!p.ambush && !p.wet);
});
test('two players can dodge or be hit independently during the same pass', () => {
  const { events, w, p } = approach();
  const q = w.add({ name: '同伴', level: l.n });
  for (const a of [p, q]) w.reset(a, l.n, l.boards[4]);
  steps(w, 53);
  assert(q.ambush?.launched && p.ambush?.launched);
  w.command(q, { type: 'input', x: 0, z: 0, jump: true });
  steps(w, 58);
  assert.equal(q.floor, 4);
  assert(!q.wet && p.wet);
  steps(w, 120);
  assert(!q.ambush);
  assert.equal(events.filter(([id, fx]) => id === q.id && fx === 'chimes').length, 1);
  assert.deepEqual(
    events.filter(([, fx]) => fx === 'shove'),
    [[p.id, 'shove']],
  );
});
test('after a miss the bride returns to the hovering chair and both curtains close', () => {
  const a = { start: 2, ...l.boards[4] };
  const seat = sedan();
  const before = seat.children.map((o) => o.position.x);
  seat.animate(bridalFlight(l, a, a.start + VEIL).reveal, 3);
  assert.notDeepEqual(
    seat.children.map((o) => o.position.x),
    before,
  );
  const c = bridalFlight(l, a, a.start + RETURN);
  assert(distance(c, l.rest) < 1e-6);
  assert(c.reveal < 1e-6);
  seat.animate(c.reveal, 4);
  seat.traverse((o) => {
    if (o.isMesh) assert(o.geometry.attributes.position.array.every(Number.isFinite));
  });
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
test('all 16 music loops and 5 hunter cues are local, distinct audio files', () => {
  const sounds = [
    ...LEVELS.map((l) => 'score/' + l.id),
    'goblin',
    'alien',
    'wardens',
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
