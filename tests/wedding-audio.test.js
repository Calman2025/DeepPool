import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Soundscape } from '../public/audio.js';

// A lightweight Web Audio stand-in. Track source lifetimes instead of device volume.
function audio() {
  const plays = [],
    stops = [];
  const sound = Object.create(Soundscape.prototype);
  sound.stage = { hunterKind: 'bride' };
  sound.ctx = { currentTime: 3 };
  sound.play = (file, amp, rate, loop) => {
    plays.push({ file, loop });
    const param = {
      setTargetAtTime(v) {
        this.value = v;
      },
    };
    return {
      s: {
        stop() {
          stops.push(file);
        },
      },
      gain: { gain: { ...param } },
      side: { pan: { ...param } },
    };
  };
  return { sound, plays, stops };
}

test('a single horn follows the moving chair, wail is a one-shot at launch and landing fades all cues', () => {
  const { sound, plays, stops } = audio();
  const me = { id: 1, x: 0, z: 0, wet: true, down: 0, pace: 0 };
  const h = { mode: 'rise', x: -5, z: 7, target: 1 };
  sound.fx('splash');
  sound.fx('suona');
  sound.update(me, h, 3000, 0);
  assert(sound.procession.side.pan.value < 0);
  const far = sound.procession.gain.gain.value;
  Object.assign(h, { mode: 'chase', x: 3, z: 2 });
  sound.update(me, h, 3100, 0);
  assert(sound.procession.side.pan.value > 0 && sound.procession.gain.gain.value > far);
  assert.deepEqual(
    plays.map((p) => p.file),
    ['water', 'suona'],
  );
  sound.fx('chimes');
  sound.fx('wail');
  sound.update(me, { ...h, mode: 'strike' }, 3200, 0);
  assert.deepEqual(
    plays.filter((p) => p.loop).map((p) => p.file),
    ['suona'],
  );
  sound.fx('land');
  assert.deepEqual(stops, ['suona', 'chimes', 'wail']);
  sound.silence();
  assert.equal(stops.length, 3);
});

test('observers do not start the wedding music, including while a sound is still loading', () => {
  const { sound, plays } = audio();
  const me = { id: 1, x: 0, z: 0, wet: false, down: 0, pace: 0 };
  const h = { mode: 'chase', x: 0, z: 3, target: 2 };
  sound.update(me, h, 2000, 0);
  assert.equal(plays.length, 0);
  const play = sound.play;
  sound.play = () => undefined;
  me.wet = true;
  h.target = 1;
  sound.update(me, h, 2100, 0);
  sound.play = play;
  sound.update(me, h, 2200, 0);
  sound.update(me, h, 2300, 0);
  assert.deepEqual(plays, [{ file: 'suona', loop: true }]);
});
