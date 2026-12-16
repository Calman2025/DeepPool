import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Greetings, expression, envelope, LINE, RANGE } from '../public/greeting.js';
import { sliceWave } from '../public/recording.js';
import { validWave } from '../voice.js';
import { World } from '../simulation.js';
import { doubao } from '../public/doubao.js';
import { Vector3 } from '../public/assets/three.js';

function listener(voice = true) {
  const calls = [];
  const audio = {
    on: true,
    samples: voice ? { doubao: { duration: 2.4 } } : {},
    ctx: { currentTime: 1 },
    play(...args) {
      calls.push(args);
      return {
        s: {
          stop() {
            calls.push(['stop']);
          },
        },
        side: { pan: { setTargetAtTime() {} } },
      };
    },
  };
  return {
    calls,
    audio,
    gate: new Greetings(audio),
    lines: () => calls.filter((a) => a[0] === 'doubao'),
  };
}

test('all 30 Doubao greetings trigger at close range and never replace the original animals', () => {
  const w = new World(),
    p = w.add({ name: '玩家' });
  assert.equal(LINE, '你的胆子真是肥嘟嘟的');
  for (const {
    l: { n },
  } of w.pools.filter((pool) => pool.l.original)) {
    w.reset(p, n);
    const f = w.snapshot(p),
      speakers = f.critters.filter((a) => a.kind === 'doubao');
    assert.equal(speakers.length, 3);
    const g = listener();
    assert.equal(g.gate.update(f, p, 0.5, 0), null);
    for (const a of speakers) {
      const { gate, lines } = listener();
      const near = { ...p, x: a.x, z: a.z - 0.8 };
      assert.equal(gate.update(f, near, 1, 0).id, a.id);
      assert.equal(lines().length, 1);
      assert.deepEqual(lines()[0].slice(2, 5), [1, false, true]);
    }
  }
});

test('approach, cooldown, departure and return are local to each player', () => {
  const npc = { id: 6, kind: 'doubao', x: 0, y: 0.31, z: 0, state: 'idle' };
  const f = { critters: [npc], revision: 1 },
    p = { x: 0, y: 0.31, z: -RANGE - 0.1 };
  const a = listener(),
    b = listener();
  assert.equal(a.gate.update(f, p, 1, 0), null);
  p.z = -RANGE + 0.01;
  assert.equal(a.gate.update(f, p, 1.2, 0).id, 6);
  assert.equal(b.lines().length, 0);
  assert.equal(b.gate.update(f, p, 1.4, 0).id, 6);
  for (let i = 0; i < 60 * 19; i++) a.gate.update(f, p, 1.4 + i / 60, 0);
  assert.equal(a.lines().length, 1);
  assert.equal(b.lines().length, 1);
  p.z = -4.6;
  a.gate.update(f, p, 21, 0);
  p.z = -0.5;
  a.gate.update(f, p, 22, 0);
  assert.equal(a.lines().length, 2);
  p.z = -5;
  a.gate.update(f, p, 24, 0);
  p.z = -1;
  a.gate.update(f, p, 25, 0);
  assert.equal(a.lines().length, 2);
  assert.equal(a.gate.update(f, { ...p, down: 1 }, 35, 0), null);
  assert.equal(a.gate.update(f, p, 36, 0).id, 6);
  assert.equal(a.lines().length, 3);
  a.gate.update({ ...f, revision: 2, critters: [] }, p, 36.1, 0);
  assert.equal(a.gate.active, null);
  assert.equal(a.calls.at(-1)[0], 'stop');
});

test('no overlapping voices, no water greetings, mute and missing clip leave captions intact', () => {
  const critters = [
    { id: 6, kind: 'doubao', x: 0, y: 0.31, z: 1, state: 'splash' },
    { id: 7, kind: 'doubao', x: 0, y: 0.31, z: 2, state: 'idle' },
  ];
  const f = { revision: 1, critters },
    p = { x: 0, z: 0, y: 0.31 };
  const a = listener();
  assert.equal(a.gate.update(f, p, 0, 0).id, 7);
  critters[0].state = 'idle';
  assert.equal(a.gate.update(f, p, 0.5, 0).id, 7);
  assert.equal(a.lines().length, 1);
  for (const have of [true, false]) {
    const b = listener(have);
    b.audio.on = !have;
    assert.equal(b.gate.update(f, p, 0, 0).id, 6);
    assert(b.gate.update(f, p, 0.4, 0).mouth > 0.1);
    assert.equal(b.lines().length, 0);
  }
});

test('editor saves only the selection, rejects empty input, and speech movement follows the recording', () => {
  const data = new Float32Array(44100 * 2);
  data.fill(0.32, 44100 * 0.75, 44100);
  data.fill(-0.16, 44100 * 1.5);
  const src = {
    length: data.length,
    sampleRate: 44100,
    numberOfChannels: 1,
    duration: 2,
    getChannelData: () => data,
  };
  const wave = Buffer.from(sliceWave(src, 0.5, 1.5));
  assert(validWave(wave));
  assert.equal(wave.length, 88244);
  assert.equal(wave.readInt16LE(wave.length - 2), 0);
  assert.equal(wave.readInt16LE(44100), Math.round(0.32 * 32767));
  assert.throws(() => sliceWave(src, 0, 0.5), /没有可听到/);
  assert.throws(() => sliceWave(src, 1.2, 0.5), /选取/);
  const levels = envelope(src);
  assert(expression(0.9, 2, levels).mouth > 0.85);
  assert.equal(expression(1.24, 2, levels).mouth, 0);
  assert.equal(expression(2, 2, levels).speech, 0);
  wave.writeUInt32LE(56, 40);
  assert.equal(validWave(wave), false);
});

test('Doubao alternates planted feet, tilts toward the player and changes facial pose', () => {
  const rig = doubao(),
    body = rig.children[0];
  const [collar, head, left, right] = body.children;
  const pose = (t) => {
    rig.animate(t);
    rig.updateMatrixWorld(true);
    return [left, right].map((n) => n.children[0].children[0].getWorldPosition(new Vector3()).y);
  };
  const first = pose(0.25 / 1.46),
    next = pose(0.75 / 1.46);
  assert(first[1] - first[0] > 0.05);
  assert(next[0] - next[1] > 0.05);
  assert.equal(collar.position.z, 0);
  const before = head.rotation.x;
  rig.animate(0.75 / 1.46, { interest: 1, ...expression(0.38, 2.65) });
  assert(head.rotation.x < before - 0.21);
  assert.equal(rig.position.length(), 0);
});

test('three distinct nearby voices and captions follow the right face, also during a crawl', () => {
  const { gate, audio, calls } = listener();
  const p = { x: 0, z: 0, y: 0.31 };
  const expected = [
    ['mouse', '小老鼠', '小妹妹 一个人呀？'],
    ['baby', '小奶龙', '我才是奶龙'],
    ['doubao', '豆包', '你的胆子真是肥嘟嘟的'],
  ];
  const frame = {
    revision: 1,
    critters: expected.map(([kind], id) => ({
      id,
      kind,
      state: 'crawl',
      y: 0.31,
      x: 0,
      z: id * 5,
    })),
  };
  for (const [id, [kind, name, line]] of expected.entries()) {
    audio.samples[kind] = { duration: 1.9 };
    p.z = id * 5 - 1;
    const t = id * 3 + 1;
    const action = gate.update(frame, p, t, 0);
    assert.equal(action.id, id);
    assert.equal(action.line, line);
    assert.equal(action.name, name);
    assert.equal(calls.at(-1)[0], kind);
    assert(gate.update(frame, p, t + 0.3, 0).mouth > 0.1);
    const muted = listener(false);
    muted.audio.on = false;
    assert.equal(muted.gate.update(frame, p, t, 0).line, line);
    assert.equal(muted.calls.length, 0);
  }
});
