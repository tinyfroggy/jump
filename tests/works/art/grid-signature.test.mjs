// R2-6: the terrain plate signature must be sensitive to crumble state wherever a painter
// paints from it — custom blocks based on '%' are painted into the plate, so their plate key
// must change (and the block must disappear) while the crumble is gone. Shipped painters draw
// crumble cells as air either way, so crumbles with no custom block there must NOT change the
// signature (that would repaint identical plates on every crumble cycle).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridSignature, richGrid } from '../../../js/works/art/grid.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { paintBlocks, forgetArt } from '../../../js/works/custom/art.js';

const CRUMBLE = 3;
function mkLevel(solidArr, over = {}) {
  return {
    def: { id: 'B7' }, cols: 4, rows: 2,
    glyph: ['####', '#%%#'],
    kind: [1, 1, 1, 1, 1, CRUMBLE, CRUMBLE, 1],
    solid: new Uint8Array(solidArr),
    cracked: [], crumbles: new Map(),
    ...over,
  };
}
const UP = [1, 1, 1, 1, 1, 1, 1, 1];
const DOWN_LEFT = [1, 1, 1, 1, 1, 0, 1, 1];
const DOWN_RIGHT = [1, 1, 1, 1, 1, 1, 0, 1];

test('R2-6: gridSignature changes when a crumble solid flips', () => {
  assert.notEqual(gridSignature(mkLevel(UP)), gridSignature(mkLevel(DOWN_LEFT)),
    'direct signature is sensitive to crumble gone/returned');
  assert.notEqual(gridSignature(mkLevel(UP)), gridSignature(mkLevel(DOWN_RIGHT)));
});

function withBlockRoom(fn) {
  const old = { sprites: CUSTOM.sprites, blocks: CUSTOM.blocks, scenery: CUSTOM.scenery };
  try {
    CUSTOM.sprites = { blk: { palette: { a: '#ffffff' }, frames: [['aa', 'aa']] } };
    CUSTOM.blocks = { blk: { art: 'blk', base: '%' } };
    CUSTOM.scenery = { B7: { tiles: { '1,1': 'blk' } } };
    forgetArt();
    return fn();
  } finally { Object.assign(CUSTOM, old); forgetArt(); }
}

test('R2-6: richGrid signature tracks crumbles only where a custom %-block is painted', () => {
  withBlockRoom(() => {
    assert.notEqual(richGrid(mkLevel(UP)).sig, richGrid(mkLevel(DOWN_LEFT)).sig,
      'crumble under the custom block flips the plate signature');
    assert.equal(richGrid(mkLevel(UP)).sig, richGrid(mkLevel(DOWN_RIGHT)).sig,
      'crumble with no custom block there does not (shipped painters paint it as air either way)');
    assert.equal(richGrid(mkLevel(DOWN_LEFT)).crumbleDown(1, 1), true);
    assert.equal(richGrid(mkLevel(UP)).crumbleDown(1, 1), false);
    assert.equal(richGrid(mkLevel(DOWN_RIGHT)).crumbleDown(2, 1), true);
  });
});

test('R2-6 sibling: gate state tracks custom G-base blocks the same way', () => {
  const GATE = 8;
  const mkGate = (solidArr, open) => ({
    def: { id: 'B7' }, cols: 4, rows: 2, glyph: ['####', '#GG#'],
    kind: [1, 1, 1, 1, 1, GATE, GATE, 1], solid: new Uint8Array(solidArr), cracked: [], crumbles: new Map(), gatesOpen: open,
  });
  const old = { sprites: CUSTOM.sprites, blocks: CUSTOM.blocks, scenery: CUSTOM.scenery };
  try {
    CUSTOM.sprites = { blk: { palette: { a: '#ffffff' }, frames: [['aa', 'aa']] } };
    CUSTOM.blocks = { blk: { art: 'blk', base: 'G' } };
    CUSTOM.scenery = { B7: { tiles: { '1,1': 'blk' } } };
    forgetArt();
    const closed = mkGate(UP, false), open = mkGate(DOWN_LEFT, true);
    assert.notEqual(richGrid(closed).sig, richGrid(open).sig, 'gate opening flips the signature where a G-block sits');
    assert.equal(richGrid(open).gateOpen(1, 1), true);
    assert.equal(richGrid(closed).gateOpen(1, 1), false);
  } finally { Object.assign(CUSTOM, old); forgetArt(); }
});

test('R2-6: paintBlocks skips a %-base block while its crumble is gone, paints it when back', () => {
  const prevDoc = globalThis.document;
  const canvases = [];
  globalThis.document = {
    createElement() {
      const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
        { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
      const c = { width: 0, height: 0, getContext: () => ctx };
      canvases.push(c);
      return c;
    },
  };
  try {
    withBlockRoom(() => {
      const calls = [];
      const ctx = { save() {}, restore() {}, clearRect() {}, drawImage(...a) { calls.push(a); } };
      const canvas = { getContext: () => ctx };
      paintBlocks(canvas, 'B7', richGrid(mkLevel(DOWN_LEFT)));
      assert.equal(calls.length, 0, 'block hidden while the crumble is gone');
      paintBlocks(canvas, 'B7', richGrid(mkLevel(UP)));
      assert.equal(calls.length, 1, 'block painted when the crumble returns');
      assert.deepEqual(calls[0].slice(1), [16, 16, 16, 16]);
    });
  } finally {
    globalThis.document = prevDoc;
    assert.ok(canvases.length >= 0);
  }
});
