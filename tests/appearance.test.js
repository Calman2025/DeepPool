import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nailong, NAILONG_SKIN } from '../public/entities.js';

test('head, body, and both arms use the requested #1e303d base color', () => {
  assert.equal(NAILONG_SKIN, 0x1e303d);
  const model = nailong();
  const meshes = [];
  model.traverse((node) => {
    if (!node.isMesh) return;
    const props = node.geometry.getAttribute('surface');
    let painted = 0;
    for (let i = 0; i < props.count; i++) {
      if (props.getX(i) !== 5 && props.getX(i) !== -2) continue;
      const rgb = [props.getY(i), props.getZ(i), props.getW(i)].map((v) => Math.round(v * 255));
      const code = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
      if (code === 0x0d1c24) continue; // palms
      assert.equal(code, NAILONG_SKIN);
      painted++;
    }
    if (painted) meshes.push(painted);
  });
  assert.equal(meshes.length, 3);
  assert(meshes.every((count) => count > 500));
});

test('late pool variants have visible, finite animated geometry in pursuit and at rest', async () => {
  const { hunter } = await import('../public/hunter.js');
  const { LEVELS } = await import('../public/levels.js');
  assert.deepEqual(
    LEVELS.filter((l) => l.original >= 6).map((l) => l.hunterKind),
    ['mouse', 'doubao', 'mouse', 'doubao', 'mouse'],
  );
  for (const kind of [
    'mouse',
    'doubao',
    'bride',
    'wardens',
    'alien',
    'goblin',
    'frost',
    'keeper',
  ]) {
    const rig = hunter(undefined, kind);
    for (const chase of [false, true]) {
      rig.animate(2, chase, 3.7, 0);
      rig.updateMatrixWorld(true);
      rig.traverse((node) => {
        assert(node.matrixWorld.toArray().every(Number.isFinite));
      });
    }
  }
});
