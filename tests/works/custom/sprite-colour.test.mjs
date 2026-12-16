// SPRITE-7 (ANIM-7): the game's own palette colour parser accepts only 3/4/6/8 hex digits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spriteCanvas } from '../../../js/works/custom/custom.js';

function canvasPixels(drawing) {
  const prev = globalThis.document;
  let pixels = null;
  globalThis.document = {
    createElement() {
      return {
        width: 0, height: 0,
        getContext() {
          return {
            createImageData(w, h) { pixels = new Uint8ClampedArray(w * h * 4); return { data: pixels, width: w, height: h }; },
            putImageData() {},
          };
        },
      };
    },
  };
  try {
    assert.ok(spriteCanvas(drawing, 0, 1), 'canvas made');
    return [...pixels];
  } finally {
    if (prev === undefined) delete globalThis.document; else globalThis.document = prev;
  }
}

test('SPRITE-7: game drawings paint valid hex colours and ignore malformed 7/9-digit values', () => {
  for (const [hex, rgba] of [['#abc', [170, 187, 204, 255]], ['#abcd', [170, 187, 204, 221]], ['#aabbcc', [170, 187, 204, 255]], ['#aabbccdd', [170, 187, 204, 221]], ['#ABC', [170, 187, 204, 255]]]) {
    assert.deepEqual(canvasPixels({ palette: { '.': null, a: hex }, frames: [['a']] }).slice(0, 4), rgba, hex);
  }
  for (const bad of ['#aaaaaaa', '#aaaaaaaaa', '#gggggg', 'abc']) {
    assert.deepEqual(canvasPixels({ palette: { '.': null, a: bad }, frames: [['a']] }), [0, 0, 0, 0], `${bad} is not a colour`);
  }
});
