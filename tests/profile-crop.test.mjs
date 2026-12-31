import test from 'node:test';
import assert from 'node:assert/strict';
import { getPixelCropBounds, updateCropSelection } from '../src/utils/profileCrop.js';

test('normalized crop selection maps to bounded source image pixels', () => {
  assert.deepEqual(
    getPixelCropBounds({ x: 0.2, y: 0.1, width: 0.5, height: 0.6 }, 1000, 800),
    { sx: 200, sy: 80, sw: 500, sh: 480 }
  );
});

test('crop movement and corner resizing stay within the image', () => {
  const crop = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };

  assert.deepEqual(updateCropSelection(crop, 'move', 1, -1), {
    x: 0.5, y: 0, width: 0.5, height: 0.5
  });
  assert.deepEqual(updateCropSelection(crop, 'se', 1, 1), {
    x: 0.1, y: 0.1, width: 0.9, height: 0.9
  });
});

test('crop resizing preserves a usable minimum selection', () => {
  const crop = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
  const result = updateCropSelection(crop, 'nw', 1, 1);

  assert.ok(result.width >= 0.12);
  assert.ok(result.height >= 0.12);
  assert.ok(result.x + result.width <= 1);
  assert.ok(result.y + result.height <= 1);
});
