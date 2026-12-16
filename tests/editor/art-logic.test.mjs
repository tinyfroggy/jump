// The Art editor's drawing logic (editor/art/art-logic.js): tools, outline, selection, colour ramps,
// PNG colour merging, animation-run bookkeeping and the undo budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../editor/art/art-logic.js';

test('a new drawing starts with the game\'s colours, ink first', () => {
  const pal = L.b3Palette();
  assert.equal(pal['.'], null);
  assert.equal(pal.a, L.INK);
  for (const c of ['#fffbd5', '#ffca42', '#ff4c26', '#88fffa']) assert.ok(Object.values(pal).includes(c), c);
  assert.ok(Object.keys(pal).length - 1 <= L.MAX_COLOURS);
});

test('paint, flood and replace never change their input', () => {
  const f = ['..', '..'];
  assert.deepEqual(L.paint(f, [[0, 0], [5, 5]], 'a'), ['a.', '..']);
  assert.deepEqual(f, ['..', '..']);
  assert.deepEqual(L.flood(['a.a', 'aaa', '...'], 0, 2, 'b'), ['a.a', 'aaa', 'bbb']);
  assert.deepEqual(L.flood(['a.a'], 1, 0, '.'), ['a.a'], 'same colour: nothing');
  assert.deepEqual(L.flood(['a'], 4, 4, 'b'), ['a'], 'outside: nothing');
  assert.deepEqual(L.replaceColour(['ab', 'ba'], 'a', 'c'), ['cb', 'bc']);
});

test('pixel-perfect strokes drop the L-shaped corners and keep straight runs', () => {
  assert.deepEqual(L.pixelPerfect([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]]), [[0, 0], [1, 1], [2, 2]]);
  assert.deepEqual(L.pixelPerfect([[0, 0], [1, 0], [2, 0], [3, 0]]), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.deepEqual(L.pixelPerfect([[0, 0], [0, 0], [1, 1]]), [[0, 0], [1, 1]], 'repeats go');
});

test('outline: ink round the outside only, 4-way or with corners', () => {
  assert.deepEqual(L.outline(['...', '.a.', '...'], 'k'), ['.k.', 'kak', '.k.']);
  assert.deepEqual(L.outline(['...', '.a.', '...'], 'k', true), ['kkk', 'kak', 'kkk']);
  assert.deepEqual(L.outline(['ab'], 'k'), ['ab'], 'nothing transparent: nothing changes');
  // An outline does not grow again from itself.
  assert.deepEqual(L.outline(L.outline(['.....', '..a..', '.....'], 'k'), 'k'), ['..k..', '.kak.', '..k..']);
});

test('flip, shift and resize', () => {
  assert.deepEqual(L.flipH(['ab.']), ['.ba']);
  assert.deepEqual(L.flipV(['a', 'b']), ['b', 'a']);
  assert.deepEqual(L.shift(['ab.', '...'], 1, 0), ['.ab', '...']);
  assert.deepEqual(L.shift(['ab.', '...'], -1, 1), ['...', 'b.a']);
  assert.deepEqual(L.resizeRows(['ab'], 4, 2, 'bottom'), ['....', '.ab.']);
  assert.deepEqual(L.resizeRows(['ab'], 3, 2, 'topleft'), ['ab.', '...']);
  assert.deepEqual(L.resizeRows(['abc', 'def'], 1, 1, 'center'), ['e']);
});

test('selection: a rectangle inside the frame, lifted, moved and put down', () => {
  assert.deepEqual(L.rectOf([3, 2], [1, 0], 4, 4), { x: 1, y: 0, w: 3, h: 3 });
  assert.deepEqual(L.rectOf([-5, -5], [10, 1], 4, 4), { x: 0, y: 0, w: 4, h: 2 });
  assert.equal(L.rectOf([5, 5], [9, 9], 4, 4), null);
  const f = ['ab..', 'cd..', '....'];
  const r = { x: 0, y: 0, w: 2, h: 2 };
  assert.deepEqual(L.extract(f, r), ['ab', 'cd']);
  assert.deepEqual(L.clearRect(f, r), ['....', '....', '....']);
  assert.deepEqual(L.stamp(L.clearRect(f, r), L.extract(f, r), 2, 1), ['....', '..ab', '..cd']);
  assert.deepEqual(L.stamp(['xx'], ['.a'], 0, 0), ['xa'], 'transparent pixels of a piece let the frame show');
  assert.deepEqual(L.stamp(['..'], ['ab'], 1, 0), ['.a'], 'cut at the edge');
});

test('a piece from another drawing takes this palette\'s keys, adding missing colours', () => {
  const got = L.adoptPiece(['ab'], { a: '#ff0000', b: '#00ff00' }, { '.': null, x: '#00FF00' });
  assert.equal(got.piece[0].length, 2);
  assert.equal(got.piece[0][1], 'x', 'same colour, existing key');
  assert.equal(got.palette[got.piece[0][0]], '#ff0000');
  assert.equal(got.full, false);
  const full = Object.fromEntries([['.', null], ...[...L.CHARS].map((c, i) => [c, `#${(i * 4).toString(16).padStart(2, '0')}0000`])]);
  const tight = L.adoptPiece(['a'], { a: '#00ff00' }, full);
  assert.equal(tight.full, true);
  assert.ok(tight.piece[0] !== '.');
});

test('colour ramps run dark to light around the colour, with hue shifts', () => {
  const r = L.ramp('#3cb6c4', 5);
  assert.equal(r.length, 5);
  assert.equal(r[2], '#3cb6c4');
  const light = h => { const [a, b, c] = L.hexToRgb(h); return a * .3 + b * .59 + c * .11; };
  for (let i = 1; i < r.length; i++) assert.ok(light(r[i]) > light(r[i - 1]), `${r[i - 1]} < ${r[i]}`);
  assert.match(L.shadeHex('#ff4c26', -1), /^#[0-9a-f]{6}$/);
});

test('the shade brush steps along the palette, and stops at the ends', () => {
  const pal = { '.': null, a: '#202020', b: '#808080', c: '#e0e0e0' };
  assert.equal(L.shadeKey(pal, 'b', 1), 'c');
  assert.equal(L.shadeKey(pal, 'b', -1), 'a');
  assert.equal(L.shadeKey(pal, 'c', 1), null);
  assert.equal(L.shadeKey(pal, '.', 1), null);
  // A different hue is not on the same ramp.
  const mixed = { a: '#401010', b: '#c03030', c: '#30c030' };
  assert.equal(L.shadeKey(mixed, 'b', 1), null);
});

test('PNG import merges near colours and keeps at most 62', () => {
  const q = L.quantize(['#ff0000', '#ff0000', '#fe0101', '#0000ff', null]);
  assert.equal(Object.keys(q.palette).length - 1, 2);
  assert.equal(q.keyOf['#fe0101'], q.keyOf['#ff0000']);
  assert.equal(q.merged, 1);
  const many = Array.from({ length: 200 }, (_, i) => L.rgbToHex((i * 37) % 256, (i * 91) % 256, (i * 53) % 256));
  const m = L.quantize(many, { merge: 0 });
  assert.ok(Object.keys(m.palette).length - 1 <= 62);
  for (const c of many) assert.ok(m.palette[m.keyOf[c]], `${c} has a colour`);
  assert.deepEqual(L.quantize([null, null]).palette, { '.': null });
});

test('animation runs follow their frames when frames are added, removed or moved', () => {
  const tags = { idle: [0, 1], move: [2, 4], hurt: [5, 5] };
  assert.deepEqual(L.tagsAfterInsert(tags, 2), { idle: [0, 1], move: [3, 5], hurt: [6, 6] });
  assert.deepEqual(L.tagsAfterInsert(tags, 1), { idle: [0, 2], move: [3, 5], hurt: [6, 6] });
  assert.deepEqual(L.tagsAfterDelete(tags, 5), { idle: [0, 1], move: [2, 4] });
  assert.deepEqual(L.tagsAfterDelete(tags, 3), { idle: [0, 1], move: [2, 3], hurt: [4, 4] });
  assert.equal(L.tagsAfterDelete({ hurt: [0, 0] }, 0), undefined);
  // Swapping frames 5 and 4 crosses move's right end: move shrinks to [2, 3] instead of keeping
  // [2, 4] (which tagged the hurt picture now at 4 as move). The old expectation here encoded
  // exactly that mis-tagging bug (E8), so it is corrected, not removed.
  assert.deepEqual(L.tagsAfterSwap(tags, 5, 4), { idle: [0, 1], move: [2, 3], hurt: [4, 4] });
  assert.equal(L.tagsAfterInsert(undefined, 0), undefined);
  assert.deepEqual(L.tagsOfFrame(tags, 1), ['idle']);
  assert.deepEqual(L.durationsAfterDelete([100, null], 0), undefined);
  assert.deepEqual(L.durationsAfterInsert([100], 0), [null, 100]);
  assert.deepEqual(L.durationsAfterSwap([100], 0, 1), [null, 100]);
});

test('swapping across a multi-frame run boundary never mis-tags a frame (E8)', () => {
  // move [2,4] swapped at its right end (4<->5): the move picture now at 5 cannot stay in a
  // single contiguous run with 2,3, so the run shrinks instead of tagging the hurt picture at 4.
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 4], hurt: [5, 5] }, 4, 5), { move: [2, 3], hurt: [4, 4] });
  assert.deepEqual(L.tagsOfFrame({ move: [2, 3], hurt: [4, 4] }, 4), ['hurt'], 'frame 4 keeps only its own run');
  assert.deepEqual(L.tagsOfFrame({ move: [2, 3], hurt: [4, 4] }, 5), [], 'the moved move picture is untagged, not mis-tagged');
  // Left end of a run, and two multi-frame runs swapping across their shared boundary:
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 4] }, 1, 2), { move: [3, 4] });
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 4], hurt: [5, 7] }, 4, 5), { move: [2, 3], hurt: [6, 7] });
  // Both frames in the same run, or neither: the run is unchanged. A single frame still follows.
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 4] }, 2, 3), { move: [2, 4] });
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 4] }, 0, 6), { move: [2, 4] });
  assert.deepEqual(L.tagsAfterSwap({ hurt: [5, 5] }, 4, 5), { hurt: [4, 4] });
  // A non-adjacent swap out of the middle keeps the larger piece of the run (never the wrong frames):
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 6] }, 3, 9), { move: [4, 6] });
  // ...unless the moved frame lands beside the run, where the run's pictures are contiguous
  // again and the run follows them exactly:
  assert.deepEqual(L.tagsAfterSwap({ move: [0, 1] }, 0, 2), { move: [1, 2] });
  assert.deepEqual(L.tagsAfterSwap({ move: [2, 4] }, 2, 5), { move: [3, 5] });
});

test('empty and ragged frames do not throw or change row lengths (E11)', () => {
  assert.deepEqual(L.outline([], 'k'), []);
  assert.deepEqual(L.outline(['', ''], 'k'), ['', '']);
  assert.deepEqual(L.shift([], 1, 1), []);
  assert.deepEqual(L.shift(['', ''], 1, 1), ['', '']);
  assert.deepEqual(L.flood([], 0, 0, 'a'), []);
  assert.deepEqual(L.paint([], [[0, 0]], 'a'), []);
  // A cell outside its own (short) row is ignored, and a cell inside a long row paints,
  // whatever the first row's length is:
  assert.deepEqual(L.paint(['ab', 'a'], [[1, 1]], 'x'), ['ab', 'a']);
  assert.deepEqual(L.paint(['a', 'abcd'], [[3, 1]], 'x'), ['a', 'abcx']);
  assert.deepEqual(L.stamp(['ab', 'a'], ['xy'], 1, 1), ['ab', 'a'], 'stamp does not extend a short row');
  // Outline and flood see every row at its own width:
  assert.deepEqual(L.outline(['a', '.b.'], 'k'), ['a', 'kbk']);
  assert.deepEqual(L.flood(['a', 'aaa'], 2, 1, 'b'), ['b', 'bbb']);
  // Shift rotates each row by its own width (a one-pixel row shifted by one stays itself):
  assert.deepEqual(L.shift(['ab', 'a'], 1, 0), ['ba', 'a']);
  assert.deepEqual(L.shift(['a', 'abcd'], 1, 0), ['a', 'dabc']);
});

test('selection rectangles are clamped to the frame, padded when lifted (E11)', () => {
  assert.deepEqual(L.clearRect(['abcd', 'efgh'], { x: -1, y: 0, w: 2, h: 1 }), ['.bcd', 'efgh'], 'negative x clears only the part inside');
  assert.deepEqual(L.clearRect(['ab', 'cd'], { x: 5, y: 0, w: 2, h: 1 }), ['ab', 'cd'], 'fully outside: nothing, and no longer rows');
  assert.deepEqual(L.clearRect(['ab', 'cd'], { x: 1, y: -1, w: 1, h: 2 }), ['a.', 'cd'], 'negative y clears only the part inside');
  assert.deepEqual(L.clearRect(['abcd', 'ef'], { x: 3, y: 0, w: 1, h: 2 }), ['abc.', 'ef'], 'a short row keeps its length');
  assert.deepEqual(L.extract(['ab'], { x: 5, y: 0, w: 2, h: 1 }), ['..'], 'outside the frame is transparent, at the rectangle\'s size');
  assert.deepEqual(L.extract(['ab', 'cd'], { x: -1, y: -1, w: 2, h: 2 }), ['..', '.a']);
  assert.deepEqual(L.extract(['abcd', 'ef'], { x: 2, y: 0, w: 2, h: 2 }), ['cd', '..'], 'missing pixels of a short row are transparent');
  const lifted = L.extract(['ab'], { x: 0, y: 1, w: 2, h: 2 });
  assert.deepEqual(lifted, ['..', '..'], 'rows below the frame are transparent too');
});

test('an enemy\'s body follows its behaviour and size', () => {
  assert.deepEqual(L.bodyBox('charger', 1), { w: 16, h: 12 });
  assert.deepEqual(L.bodyBox('crawler', 2), { w: 24, h: 18 });
  assert.equal(L.bodyBox('nothing'), null);
});

test('E2-9: a drawing may be named constructor; only a real drawing of that name blocks it', () => {
  assert.equal(L.uniqueSpriteName({}, 'constructor'), 'constructor');
  assert.equal(L.uniqueSpriteName({ constructor: {} }, 'constructor'), 'constructor_2');
  assert.equal(L.uniqueSpriteName({ tree: {}, tree_2: {} }, 'tree'), 'tree_3');
  assert.equal(L.uniqueSpriteName({}, 'tree'), 'tree');
});

test('E2-10: importing editor art follows a renamed drawing in foes, blocks and reskins', () => {
  const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']] });
  const current = {
    sprites: { bell_flayed: art('#110a17') },
    foes: {}, blocks: {}, reskins: {},
  };
  const incoming = {
    sprites: { bell_flayed: art('#ff0000'), newpine: art('#00ff00') },
    foes: { 2: { name: 'ImportedFoe', base: 'crawler', hp: 3, sprite: 'bell_flayed' } },
    blocks: {
      bell_flayed: { art: 'bell_flayed', base: '~' },
      stone: { art: 'newpine', base: '#' },
      broken: { art: 'no_such_drawing', base: '#' },
    },
    reskins: { wk_eye: 'bell_flayed' },
  };
  const r = L.importArtSections(current, incoming);
  assert.equal(r.imported, 2);
  assert.equal(r.sprites.bell_flayed.palette.a, '#110a17', 'mine kept');
  assert.equal(r.sprites.bell_flayed_2.palette.a, '#ff0000', 'theirs renamed');
  assert.equal(r.foes[2].sprite, 'bell_flayed_2', 'imported foe follows the rename');
  assert.deepEqual(r.blocks.bell_flayed, { art: 'bell_flayed_2', base: '~' }, 'imported block follows the rename');
  assert.deepEqual(r.blocks.stone, { art: 'newpine', base: '#' }, 'a block imports by its own art, whatever it is called');
  assert.equal(r.reskins.wk_eye, 'bell_flayed_2', 'imported reskin follows the rename');
  assert.equal(r.blocks.broken, undefined, 'a block whose drawing is not there is left out');
  assert.match(r.notes.join('\n'), /broken/);
  assert.match(r.notes.join('\n'), /no_such_drawing/);
  assert.equal(current.sprites.bell_flayed_2, undefined, 'the current sections are not mutated');
  assert.equal(incoming.foes[2].sprite, 'bell_flayed', 'nor is the incoming file');
});

test('undo keeps the newest steps within its budget, and always one', () => {
  assert.deepEqual(L.trimHistory(['aaaa', 'bbbb', 'cccc'], 8), ['bbbb', 'cccc']);
  assert.deepEqual(L.trimHistory(['aaaa', 'bbbbbbbbbbbb'], 8), ['bbbbbbbbbbbb']);
  assert.deepEqual(L.trimHistory(['a', 'b'], 100), ['a', 'b']);
  assert.deepEqual(L.trimHistory([], 8), []);
});
