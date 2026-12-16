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

// R4-3: richGrid/gridSignature hashed the whole map on every rendered frame (~0.28 ms in B1).
// The signature is cached per level and validated against cheap change signals (row refs,
// broken-wall set, live solid flags); glyph/kind cells are only re-read after a real change.
function countingLevel() {
  let reads = 0;
  const cols = 40, rows = 20;
  const border = (c, r) => r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
  const glyph = Array.from({ length: rows }, (_, r) => new Proxy(
    Array.from({ length: cols }, (_, c) => border(c, r) ? '#' : '.'),
    { get: (t, p, rec) => { if (typeof p === 'string' && /^\d+$/.test(p)) reads++; return Reflect.get(t, p, rec); } },
  ));
  const kind = new Proxy(
    Array.from({ length: cols * rows }, (_, i) => border(i % cols, (i / cols) | 0) ? 1 : 0),
    { get: (t, p, rec) => { if (typeof p === 'string' && /^\d+$/.test(p)) reads++; return Reflect.get(t, p, rec); } },
  );
  const level = {
    def: { id: 'B7' }, cols, rows, glyph, kind,
    solid: new Uint8Array(cols * rows).fill(1),
    cracked: [{ c: 2, r: 2, broken: false }], crumbles: new Map(),
  };
  return { level, reset: () => { reads = 0; }, reads: () => reads };
}

test('R4-3: repeated richGrid/gridSignature on an unchanged level does not rehash the map', () => {
  const { level, reset, reads } = countingLevel();
  const a = richGrid(level);
  assert.ok(reads() > 100, 'the first call hashes every glyph/kind cell');
  reset();
  const b = richGrid(level);
  assert.equal(b.sig, a.sig, 'unchanged level keeps its signature');
  assert.equal(reads(), 0, 'second richGrid reads no glyph/kind cells (cached signature)');
  reset();
  assert.equal(gridSignature(level), gridSignature(level), 'full signature is stable too');
  // One computation of the full signature may read its live cells; a repeat must not rehash.
  reset();
  gridSignature(level);
  assert.equal(reads(), 0, 'repeated full gridSignature reads no glyph/kind cells (cached)');
});

test('R4-3: cached signature still invalidates on wall break, glyph edit and painted-crumble flips (same level object)', () => {
  const { level } = countingLevel();
  const before = richGrid(level).sig;
  level.cracked[0].broken = true;
  level.kind[2 * level.cols + 2] = 0;
  assert.notEqual(richGrid(level).sig, before, 'a broken cracked wall changes the signature');
  const afterBreak = richGrid(level).sig;
  const row = Array.from({ length: level.cols }, (_, c) => c === 0 || c === level.cols - 1 || c === 10 ? '#' : '.');
  level.glyph[5] = row;
  assert.notEqual(richGrid(level).sig, afterBreak, 'replacing a glyph row changes the signature');

  withBlockRoom(() => {
    const lv = mkLevel(UP);
    const up = richGrid(lv).sig;
    lv.solid[5] = 0; // the painted %-block cell (1,1) goes down
    assert.notEqual(richGrid(lv).sig, up, 'painted crumble going down changes the signature on the same object');
    lv.solid[5] = 1;
    assert.equal(richGrid(lv).sig, up, 'crumble returning restores the signature');
  });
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
