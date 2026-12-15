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
