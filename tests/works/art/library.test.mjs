import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { effectCanvas } from '../../../js/works/art/astra/library.js';
import { drawItem, forgetArt, paintBlocks } from '../../../js/works/custom/art.js';
import { ENV_OPTS } from '../../../js/env/env.js';
import { checkArt } from '../../../tools/works/custom-apply.mjs';
import { mergeWork } from '../../../editor/shared/merge.js';

function canvasDocument() {
  const canvases = [];
  globalThis.document = {
    createElement(name) {
      assert.equal(name, 'canvas');
      const calls = [];
      const ctx = new Proxy({
        calls,
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
        drawImage(...args) { calls.push(['drawImage', ...args]); },
      }, { get(target, key) { return key in target ? target[key] : () => {}; }, set(target, key, value) { target[key] = value; return true; } });
      const c = { width: 0, height: 0, getContext: () => ctx };
      canvases.push(c);
      return c;
    },
  };
  return canvases;
}

const drawing = { palette: { '.': null, a: '#ffffff' }, frames: [['aa', 'aa']] };

test('Astra effect canvases cache by effect and tint, and reject unknown effects', () => {
  const previousDocument = globalThis.document;
  canvasDocument();
  try {
    const plain = effectCanvas({ effect: 'dawn' });
    assert.ok(plain);
    assert.equal(effectCanvas({ effect: 'dawn' }), plain, 'same effect and tint reuse the canvas');
    const tinted = effectCanvas({ effect: 'dawn', tint: '#ffaacc' });
    assert.ok(tinted);
    assert.notEqual(tinted, plain, 'a tint gets its own cached canvas');
    assert.equal(effectCanvas({ effect: 'dawn', tint: '#ffaacc' }), tinted);
    assert.equal(effectCanvas({ effect: 'unknown' }), null);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('effect art transforms to the requested position; accessibility hides lights but keeps props', () => {
  const previousDocument = globalThis.document;
  const canvases = canvasDocument();
  const old = { ...ENV_OPTS };
  const oldSprites = CUSTOM.sprites;
  try {
    CUSTOM.sprites = { prop: drawing };
    forgetArt();
    ENV_OPTS.highContrast = false;
    ENV_OPTS.detail = 'high';
    const g = { globalAlpha: 1, calls: [], save() {}, restore() {}, drawImage(...args) { this.calls.push(args); }, translate() {}, scale() {} };
    drawItem(g, { effect: 'dawn', layer: 'back', x: 41, y: 23 }, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    assert.deepEqual(g.calls.at(-1).slice(1), [41, 23, 144, 164]);

    const light = { effect: 'wakeWash', x: 2, y: 3 };
    const prop = { effect: 'mouth', x: 4, y: 5 };
    const drawingProp = { art: 'prop', x: 4, y: 5 };
    ENV_OPTS.highContrast = true;
    drawItem(g, light, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    drawItem(g, prop, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    drawItem(g, drawingProp, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    assert.equal(g.calls.length, 3, 'high contrast suppresses the library light and keeps both props');
    assert.deepEqual(g.calls.at(-2).slice(1), [4, 5, 37, 58], 'the library prop uses its real dimensions');
    assert.deepEqual(g.calls.at(-1).slice(1), [4, 5, 2, 2], 'the drawing prop is still rendered');

    ENV_OPTS.highContrast = false;
    ENV_OPTS.detail = 'low';
    drawItem(g, light, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    drawItem(g, prop, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    drawItem(g, drawingProp, { x: 0, y: 0 }, { x: 0, y: 0 }, 0);
    assert.equal(g.calls.length, 5, 'low detail suppresses the library light and keeps both props');
    assert.deepEqual(g.calls.at(-2).slice(1), [4, 5, 37, 58], 'the library prop uses its real dimensions');
    assert.deepEqual(g.calls.at(-1).slice(1), [4, 5, 2, 2], 'the drawing prop is still rendered');
    assert.ok(canvases.length > 0);
  } finally {
    Object.assign(ENV_OPTS, old);
    CUSTOM.sprites = oldSprites;
    forgetArt();
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('effect scenery validates without a drawing, while unknown effects and malformed tints fail', () => {
  const old = CUSTOM.scenery;
  try {
    const R = { A2: { w: 60, h: 17 } };
    const errors = [];
    CUSTOM.scenery = { A2: { items: [{ effect: 'dawn', tint: '#ffaacc', layer: 'back', x: 1, y: 2 }] } };
    checkArt(R, errors);
    assert.deepEqual(errors, []);

    CUSTOM.scenery = { A2: { items: [{ effect: 'nope', layer: 'back', x: 1, y: 2 }] } };
    const unknown = [];
    checkArt(R, unknown);
    assert.match(unknown.join('\n'), /unknown effect 'nope'/);

    CUSTOM.scenery = { A2: { items: [{ effect: 'dawn', tint: 'red', layer: 'back', x: 1, y: 2 }] } };
    const tint = [];
    checkArt(R, tint);
    assert.match(tint.join('\n'), /tint must be a six digit hex colour/);
  } finally { CUSTOM.scenery = old; }
});

test('editor merge preserves effect items and their tint and placement', () => {
  const item = { effect: 'dawn', tint: '#ffaacc', layer: 'back', x: 1, y: 2 };
  const { data } = mergeWork({ version: 1 }, { scenery: { A2: { items: [item] } } });
  assert.deepEqual(data.scenery.A2.items[0], item);
});

test('painted X/Y blocks are skipped when the live grid marks them as air', () => {
  const previousDocument = globalThis.document;
  canvasDocument();
  const old = { sprites: CUSTOM.sprites, blocks: CUSTOM.blocks, scenery: CUSTOM.scenery };
  try {
    CUSTOM.sprites = { block: drawing };
    CUSTOM.blocks = { cracked: { art: 'block', base: 'X' }, reinforced: { art: 'block', base: 'Y' }, prop: { art: 'block', base: '.' } };
    CUSTOM.scenery = { A2: { tiles: { '1,2': 'cracked', '3,4': 'reinforced', '5,6': 'prop' } } };
    forgetArt();
    const calls = [];
    const ctx = { imageSmoothingEnabled: true, save() {}, restore() {}, clearRect() {}, drawImage(...args) { calls.push(args); } };
    const canvas = { getContext: () => ctx };
    const grid = {
      glyph(c, r) { return ({ '1,2': 'X', '3,4': 'Y', '5,6': '.' })[`${c},${r}`]; },
      kind(c, r) { return c === 5 && r === 6 ? 'prop' : 'air'; },
    };
    assert.equal(paintBlocks(canvas, 'A2', grid), canvas);
    assert.equal(calls.length, 1, 'the decorative prop paints while X and Y in air do not');
    assert.deepEqual(calls[0].slice(1), [80, 96, 16, 16]);
  } finally {
    Object.assign(CUSTOM, old);
    forgetArt();
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
