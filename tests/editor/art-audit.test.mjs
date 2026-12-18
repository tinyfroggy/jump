// Art editor audit findings (ART-1..ART-18, SPRITE-7): pure logic and the editor/game wiring that
// the art logic suite can pin without a browser. Browser-only behaviour is grouped here too where
// a source-level regression check is the only deterministic guard (the DOM handlers in art.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../../editor/art/art-logic.js';
import { rgba } from '../../editor/shared/common.js';
import { validateShareData } from '../../editor/shared/share.js';
import { pruneSnapshots } from '../../editor/shared/history-logic.js';
import { CUSTOM } from '../../js/works/custom/custom.js';
import { checkArt } from '../../tools/works/custom-apply.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');
const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const sprite = (palette, frames, extra = {}) => ({ palette, frames, fps: 6, ...extra });

// --- ART-2: one drawing-key rule at every trust boundary ------------------------------------
test('ART-2: the import gate, share gate and save gate refuse coloured dot, long keys, uncoloured pixels and >62 colours', () => {
  const cases = [
    ['coloured dot', sprite({ '.': '#ff0000', a: '#00ff00' }, [['a.']]), /see-through/],
    ['multi-character palette key', sprite({ '.': null, ab: '#00ff00' }, [['ab']]), /single character/],
    ['pixel without a palette entry', sprite({ '.': null, a: '#00ff00' }, [['az']]), /not in its palette/],
    ['more than 62 colours', sprite({ '.': null, ...Object.fromEntries([...L.CHARS].map(c => [c, '#000000'])), '!': '#ffffff' }, [['a']]), /at most 62/],
  ];
  for (const [label, drawing, reason] of cases) {
    const imp = L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { sprites: { mine: drawing } });
    assert.equal(imp.imported, 0, `import leaves out ${label}`);
    assert.ok(imp.notes.some(n => /mine/.test(n) && reason.test(n)), `import note names ${label}: ${JSON.stringify(imp.notes)}`);

    const shareErrors = validateShareData({ ...empty(), sprites: { mine: structuredClone(drawing) } }, {});
    assert.ok(shareErrors.some(e => /mine|Drawing/.test(e) && reason.test(e)), `share gate refuses ${label}: ${JSON.stringify(shareErrors)}`);

    const old = CUSTOM.sprites;
    try {
      CUSTOM.sprites = { mine: structuredClone(drawing) };
      const errors = [];
      checkArt({}, errors);
      assert.ok(errors.some(e => /mine/.test(e) && reason.test(e)), `save gate refuses ${label}: ${JSON.stringify(errors)}`);
    } finally { CUSTOM.sprites = old; }
  }
  // A valid drawing still passes all three gates.
  const good = sprite({ '.': null, a: '#ff0000' }, [['aa.']], { kind: 'hero', tags: { idle: [0, 0] } });
  assert.equal(L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { sprites: { good } }).imported, 1);
  assert.deepEqual(validateShareData({ ...empty(), sprites: { good } }, {}), []);
  const old = CUSTOM.sprites;
  try {
    CUSTOM.sprites = { good };
    const errors = [];
    checkArt({}, errors);
    assert.deepEqual(errors.filter(e => /good/.test(e)), [], `the valid drawing passes the save gate: ${JSON.stringify(errors)}`);
  } finally { CUSTOM.sprites = old; }
});

// --- ART-1: hero poses share colours; palette union and history ------------------------------
test('ART-1/ART-6: the hero palette union is one palette, preserves pixels, reports lost colours and never mutates input', () => {
  const A = sprite({ '.': null, a: '#ff0000' }, [['aa.']]);
  const B = sprite({ '.': null, b: '#00ff00' }, [['.bb']]);
  const input = { A, B };
  const before = JSON.stringify(input);
  const r = L.sharedPalette(input);
  assert.equal(JSON.stringify(input), before, 'inputs untouched');
  assert.equal(Object.keys(r.palette).length - 1, 2);
  assert.deepEqual(r.lost, []);
  for (const n of ['A', 'B']) {
    assert.deepEqual(r.sprites[n].palette, r.palette);
    assert.equal(r.sprites[n].frames[0][0].length, 3);
  }
  const keyA = r.sprites.A.frames[0][0][0], keyB = r.sprites.B.frames[0][0][1];
  assert.equal(r.palette[keyA], '#ff0000');
  assert.equal(r.palette[keyB], '#00ff00');
  assert.equal(r.sprites.A.frames[0][0][2], '.');
  assert.equal(r.sprites.B.frames[0][0][0], '.');

  // 40 + 40 different colours: only 62 fit, and the caller is told which ones changed.
  const keys = [...L.CHARS].slice(0, 40);
  const many = (offset) => sprite(
    { '.': null, ...Object.fromEntries(keys.map((k, i) => [k, '#' + (offset + i).toString(16).padStart(6, '0')])) },
    [[keys.join('')]]);
  const full = L.sharedPalette({ one: many(0), two: many(100) });
  assert.ok(full.lost.length > 0, 'overflow colours are reported');
  assert.ok(Object.keys(full.palette).length - 1 <= L.MAX_COLOURS);
  for (const n of ['one', 'two']) {
    assert.deepEqual(full.sprites[n].palette, full.palette);
    for (const ch of full.sprites[n].frames.join('')) assert.ok(ch === '.' || ch in full.palette, `pixel ${ch} maps to a colour`);
  }
  // adoptPiece itself reports lost colours.
  const pal62 = { '.': null, ...Object.fromEntries([...L.CHARS].map((c, i) => [c, '#' + (i * 1000).toString(16).padStart(6, '0').slice(-6)])) };
  assert.equal(Object.keys(pal62).length - 1, 62);
  const got = L.adoptPiece(['a'], { a: '#123456' }, pal62);
  assert.equal(got.full, true);
  assert.ok(Array.isArray(got.lost) && got.lost.includes('#123456'), `lost: ${JSON.stringify(got.lost)}`);
  // Source contract: colour change snapshots the affected poses; sharePalette records one multi-drawing step.
  const art = srcOf('editor/art/art.js');
  assert.match(art, /function changeColour\(e\)[\s\S]{0,700}snapshot\(others\)/, 'colour change snapshots the other poses it rewrites');
  assert.match(art, /function sharePalette\(\)[\s\S]{0,1100}hist\.begin\(main, names\)/, 'sharePalette is one undoable step across the poses');
  assert.match(art, /r\.lost\.length && !await confirmDialog\(/, 'sharePalette asks (in a dialog, wave 3 ART-11) before overflowing colours are replaced');
});

// --- R-ART-4: 4-digit #rgba colours pass every gate and count as white when opaque ---------
test('R-ART-4: 4-digit #rgba passes the import, share and save gates and copyForEditing recognises white', () => {
  for (const hex of ['#f808', '#0000', '#ABCD', '#12345678']) {
    const drawing = sprite({ '.': null, a: hex }, [['aa']]);
    const imp = L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { sprites: { s4b: drawing } });
    assert.equal(imp.imported, 1, `import accepts ${hex}: ${JSON.stringify(imp.notes)}`);
    assert.deepEqual(validateShareData({ ...empty(), sprites: { s4b: structuredClone(drawing) } }, {}), [], `share accepts ${hex}`);
    const old = CUSTOM.sprites;
    try {
      CUSTOM.sprites = { s4b: structuredClone(drawing) };
      const errors = [];
      checkArt({}, errors);
      assert.deepEqual(errors.filter(e => /s4b/.test(e)), [], `save accepts ${hex}: ${JSON.stringify(errors)}`);
    } finally { CUSTOM.sprites = old; }
  }
  for (const bad of ['#f8', '#12345', '#123456789', '#gggg', '#12345678a']) {
    const drawing = sprite({ '.': null, a: bad }, [['aa']]);
    assert.equal(L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { sprites: { s4b: drawing } }).imported, 0, `import still refuses ${bad}`);
    assert.ok(validateShareData({ ...empty(), sprites: { s4b: drawing } }, {}).length, `share still refuses ${bad}`);
  }
  // copyForEditing's white-flash check: #ffff and #ffffffff are white, #fff0 is transparent.
  const pal = { '.': null, a: '#ffff', b: '#ff0000' };
  assert.equal(L.copyForEditing({ palette: pal, frames: [['bb'], ['aa']], fps: 6 }).flash, true, '#ffff is opaque white');
  assert.equal(L.copyForEditing({ palette: { ...pal, a: '#FFFFFFFF' }, frames: [['bb'], ['aa']], fps: 6 }).flash, true, '#ffffffff is opaque white');
  assert.equal(L.copyForEditing({ palette: { ...pal, a: '#fff0' }, frames: [['bb'], ['aa']], fps: 6 }).flash, false, '#fff0 is transparent, not a white flash');
});

// --- R-ART-5: a null palette colour stays transparent when adopted --------------------------
test('R-ART-5: adoptPiece and sharedPalette keep a null palette colour transparent, never opaque black', () => {
  const pal = { '.': null, a: null, b: '#ff0000' };
  const adopted = L.adoptPiece(['ab', 'ba'], pal, { '.': null });
  assert.deepEqual(adopted.piece, ['.a', 'a.'], 'the null-colour pixels become transparent');
  assert.deepEqual(adopted.palette, { '.': null, a: '#ff0000' });
  assert.ok(!Object.values(adopted.palette).includes('#000000'), 'no black invented for the null colour');
  const shared = L.sharedPalette({ p: { palette: pal, frames: [['ab']] } });
  assert.deepEqual(shared.palette, { '.': null, a: '#ff0000' }, 'shared palette has no black entry');
  assert.deepEqual(shared.sprites.p.frames, [['.a']], 'the null-colour pixel stays transparent');
  // A null key that already exists in the target palette is not painted either.
  const keep = L.adoptPiece(['a'], { a: null }, { '.': null, a: '#ff0000' });
  assert.deepEqual(keep.piece, ['.']);
  assert.equal(keep.palette.a, '#ff0000');
});

// --- ART-3 / ART-10: lazy undo and undoable fps/facesLeft ------------------------------------
test('ART-3: lazy history is wired into the editor and no-op frame moves are noops in the pure logic', () => {
  const art = srcOf('editor/art/art.js');
  assert.match(art, /const begun = hist\.pending, did = hist\.commit\(\);/, 'changed() commits a step only when something changed');
  assert.match(art, /if \(r\.noop\) return;\s*snapshot\(\);/, 'frameOp skips snapshot for a no-op');
  assert.match(art, /\$\('#fps'\)\.onchange[\s\S]{0,400}snapshot\(\); spr\(\)\.fps = fps;/, 'fps edits are undoable (ART-10, via fpsFromInput ART-9)');
  assert.match(art, /\$\('#faces'\)\.onchange = e => \{ if \(!name\) return; snapshot\(\);/, 'facesLeft edits are undoable (ART-10)');
  const s = sprite({ '.': null, a: '#ff0000' }, [['aa'], ['aa']]);
  assert.equal(L.applyFrameOp(s, 0, 'left').noop, true);
  assert.equal(L.applyFrameOp(s, 1, 'right').noop, true);
  assert.equal(L.applyFrameOp(sprite({ '.': null, a: '#ff0000' }, [['aa']]), 0, 'del').noop, true);
});

// --- ART-4: a blank inserted frame never joins a tag run -------------------------------------
test('ART-4: new blank frame splits an enclosing run and is left untagged; duplicate still inherits it', () => {
  // Run [0,2], blank at 1: halves are [0,0] and [2,3]; the longer later half is kept.
  const r = L.tagsAfterInsertBlank({ move: [0, 2], idle: [3, 3] }, 1);
  assert.deepEqual(r.split, ['move']);
  assert.ok(!(r.tags.move[0] <= 1 && 1 <= r.tags.move[1]), `blank 1 is not in move: ${JSON.stringify(r.tags)}`);
  assert.deepEqual(r.tags.move, [2, 3], 'the run keeps its longer half, shifted past the new blank');
  assert.deepEqual(r.tags.idle, [4, 4], 'a later run moves with its picture');
  // A tie keeps the earlier half.
  assert.deepEqual(L.tagsAfterInsertBlank({ move: [0, 1] }, 1).tags.move, [0, 0]);
  const s = sprite({ '.': null, a: '#ff0000' }, [['aa'], ['aa'], ['aa']], { tags: { move: [0, 2] } });
  const added = L.applyFrameOp(s, 0, 'add');
  assert.equal(added.sprite.frames.length, 4);
  assert.equal(added.frame, 1);
  assert.deepEqual(added.split, ['move']);
  assert.ok(!(added.sprite.tags.move[0] <= 1 && 1 <= added.sprite.tags.move[1]), 'the new blank frame is not tagged move');
  const dup = L.applyFrameOp(s, 0, 'dup');
  assert.deepEqual(dup.sprite.tags.move, [0, 3], 'the duplicated picture inherits its run');
  assert.deepEqual(dup.split, []);
});

// --- ART-5: transparent/unknown last frames are real frames ---------------------------------
test('ART-5: copyForEditing drops only an all-white opaque last frame', () => {
  const pal = { '.': null, a: '#ffffff', b: '#ff0000' };
  const transparent = L.copyForEditing({ palette: pal, frames: [['bb'], ['..']], fps: 6 });
  assert.equal(transparent.flash, false);
  assert.equal(transparent.sprite.frames.length, 2, 'an all-transparent spacer frame is kept');
  const unknown = L.copyForEditing({ palette: pal, frames: [['bb'], ['az']], fps: 6 });
  assert.equal(unknown.flash, false);
  assert.equal(unknown.sprite.frames.length, 2, 'a pixel with no palette entry is not white');
  const partly = L.copyForEditing({ palette: pal, frames: [['bb'], ['a.']], fps: 6 });
  assert.equal(partly.flash, false, 'a transparent pixel is not white');
  assert.equal(partly.sprite.frames.length, 2, 'a partly transparent white frame is kept');
  const white = L.copyForEditing({ palette: pal, frames: [['bb'], ['aa']], fps: 6 });
  assert.equal(white.flash, true);
  assert.equal(white.sprite.frames.length, 1, 'an all-white opaque flash frame is dropped');
  // Game sprites' hit-flash frames are white silhouettes over transparency; the game-copy path
  // opts into dropping those, as before.
  const gameFlash = L.copyForEditing({ palette: pal, frames: [['bb'], ['a.']], fps: 6 }, { allowGameFlash: true });
  assert.equal(gameFlash.flash, true);
  assert.equal(gameFlash.sprite.frames.length, 1);
});

// --- ART-8: PNG frame plan --------------------------------------------------------------------
test('ART-8: PNG import cancels, refuses impossible counts, reports cut columns and suggests exact counts', () => {
  assert.deepEqual(L.pngFramePlan(100, 20, null), { cancel: true });
  assert.deepEqual(L.pngFramePlan(100, 20, undefined), { cancel: true });
  assert.deepEqual(L.pngFramePlan(100, 20, ''), { nf: 1, fw: 100, cut: 0 });
  assert.deepEqual(L.pngFramePlan(100, 20, '4'), { nf: 4, fw: 25, cut: 0 });
  assert.deepEqual(L.pngFramePlan(100, 20, '3'), { nf: 3, fw: 33, cut: 1 });
  assert.match(L.pngFramePlan(5, 20, '10').error, /cannot hold 10 frames/);
  assert.match(L.pngFramePlan(100, 20, '0').error, /whole number from 1 to 16/);
  assert.match(L.pngFramePlan(100, 20, 'two').error, /whole number from 1 to 16/);
  assert.match(L.pngFramePlan(600, 20, '1').error, /at most 512/);
  assert.match(L.pngFramePlan(0, 20, '1').error, /no pixels/);
  assert.deepEqual(L.frameCountsFor(100), [1, 2, 4, 5, 10]);
  const art = srcOf('editor/art/art.js');
  // Wave 2 (ART-11): the count and name are asked in one dialog now, not native prompts, so
  // Cancel resolves null and importPng returns without importing -- same promise, new surface.
  // Pinned to the PNG dialog's own site (the "Import a picture" dialog), not any
  // finish(null) in the file: another dialog also cancels with finish(null).
  const pngDialog = art.slice(art.indexOf("'Import a picture'"), art.indexOf("'Import a picture'") + 1600);
  assert.match(pngDialog, /finish\(null\)/, 'Cancel in the PNG dialog imports nothing');
  assert.match(art, /if \(!got\) return;/, 'a cancelled PNG dialog imports nothing');
});

// --- ART-11: export keeps the full game-sprite animation data --------------------------------
test('ART-11: sprite snippets keep fps, tags, durations, facesLeft and kind and round-trip through import', () => {
  const drawing = sprite(
    { '.': null, a: '#ff0000', b: '#00ff00' },
    [['aa.', '.aa'], ['bb.', '.bb']],
    { fps: 12, facesLeft: true, kind: 'enemy', tags: { idle: [0, 0], move: [1, 1] }, durations: [120, null] });
  const text = L.spriteSnippet('mine', drawing);
  assert.match(text, /Object\.assign\(window\.SPRITES, \{/);
  assert.deepEqual(L.parseSpriteSnippet(text), { mine: drawing });
  assert.equal(L.parseSpriteSnippet('window.SPRITES = {"x": 1}'), null);
  assert.equal(L.parseSpriteSnippet('not JavaScript'), null);
  const parsed = L.parseSpriteSnippet(text);
  const r = L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { sprites: parsed });
  assert.equal(r.imported, 1);
  assert.deepEqual(r.sprites.mine, drawing);
});

// --- R-ART-1: plain .json import is not treated as a .sprites.js file ------------------------
test('R-ART-1: the .json menu item imports plain JSON and only the .sprites.js item parses a snippet', () => {
  const art = srcOf('editor/art/art.js');
  assert.match(art, /importJson\(false\)/, 'the .json menu item selects plain JSON mode');
  assert.match(art, /importJson\(true\)/, 'the .sprites.js menu item selects sprite-file mode');
  assert.doesNotMatch(art, /accept\.startsWith\('\.js'\)/, 'the mode is never sniffed from the accept string');
  assert.match(art, /async function importJson\(spriteFile = false\)[\s\S]{0,420}const fromJs = spriteFile \? L\.parseSpriteSnippet\(text\) : null;/, 'only sprite mode parses a snippet');
  assert.match(art, /const text = await pickFile\(spriteFile \? '\.js,text\/javascript' : '\.json,application\/json'\)/, 'the file chooser still filters by the chosen kind');
});

// --- ART-12: even brushes centre on the pointer's quadrant -----------------------------------
test('ART-12: odd brushes centre on the pixel and even brushes grow towards the pointer side', () => {
  assert.deepEqual(L.brushCells(5, 5, 3).sort(), [[4, 4], [4, 5], [4, 6], [5, 4], [5, 5], [5, 6], [6, 4], [6, 5], [6, 6]].sort());
  const leftTop = L.brushCells(5, 5, 2, 0.2, 0.2).sort();
  assert.deepEqual(leftTop, [[4, 4], [4, 5], [5, 4], [5, 5]]);
  const rightBottom = L.brushCells(5, 5, 2, 0.8, 0.8).sort();
  assert.deepEqual(rightBottom, [[5, 5], [5, 6], [6, 5], [6, 6]]);
  assert.equal(new Set(L.brushCells(9, 9, 4, 0.2, 0.2).map(p => p.join(','))).size, 16);
});

// --- ART-13: malformed runs and out-of-range swaps never crash or overgrow --------------------
test('ART-13: malformed tag runs are preserved, and duration swaps clamp to the frame count without trimming', () => {
  assert.deepEqual(L.tagsAfterSwap({ idle: [5, 2] }, 0, 1), { idle: [5, 2] });
  assert.deepEqual(L.tagsAfterSwap({ idle: 'x' }, 0, 1), { idle: 'x' });
  assert.deepEqual(L.tagsAfterDelete({ idle: [5, 2] }, 0), { idle: [5, 2] });
  assert.deepEqual(L.tagsAfterInsert({ idle: [5, 2] }, 0), { idle: [5, 2] });
  assert.deepEqual(L.tagsOfFrame({ idle: [5, 2] }, 1), []);
  assert.deepEqual(L.durationsAfterSwap([100, 200, null], 0, 1, 3), [200, 100, null], 'in-range swap keeps length and trailing nulls');
  assert.deepEqual(L.durationsAfterSwap([100], 0, 5, 3), [100], 'a swap with a frame that does not exist changes nothing');
  assert.deepEqual(L.durationsAfterSwap([100], 0, 1, 2), [null, 100], 'in-range swap past a short list extends with null');
  const s = sprite({ '.': null, a: '#ff0000' }, [['aa'], ['aa'], ['aa']], { durations: [100, 200, 300] });
  const moved = L.applyFrameOp(s, 0, 'right', [0]);
  assert.equal(moved.sprite.durations.length, 3);
  assert.deepEqual(moved.sprite.durations, [200, 100, 300]);
});

// --- ART-14: quantize is case-insensitive and never yields unusable keys ---------------------
test('ART-14: quantize treats hex spellings as one colour and a zero colour limit still maps every pixel', () => {
  const same = L.quantize(['#FF0000', '#ff0000', '#Ff0000'], { merge: 0 });
  assert.equal(Object.keys(same.palette).length - 1, 1);
  assert.equal(same.keyOf['#FF0000'], same.keyOf['#ff0000']);
  assert.ok(same.palette[same.keyOf['#FF0000']]);
  const mixed = L.quantize(['#FF0000', '#00FF00', '#ff0000'], { merge: 0 });
  assert.equal(Object.keys(mixed.palette).length - 1, 2);
  for (const h of ['#FF0000', '#00FF00', '#ff0000']) assert.ok(mixed.palette[mixed.keyOf[h]], h);
  const zero = L.quantize(['#ff0000', '#00ff00'], { maxColours: 0, merge: 0 });
  assert.equal(Object.keys(zero.palette).length - 1, 1);
  assert.ok(zero.palette[zero.keyOf['#ff0000']]);
  assert.ok(zero.palette[zero.keyOf['#00ff00']]);
  const capped = L.quantize(Array.from({ length: 80 }, (_, i) => '#' + ((i + 1) * 0x030303 & 0xffffff).toString(16).padStart(6, '0')), { maxColours: 999, merge: 0 });
  assert.ok(Object.keys(capped.palette).length - 1 <= L.MAX_COLOURS);
});

// --- ART-15: a future clock snapshot never steals today's day keeper --------------------------
test('ART-15: pruneSnapshots skips future timestamps as per-day keepers', () => {
  const now = new Date(2026, 11, 16, 12, 0).getTime();
  const morning = new Date(2026, 11, 16, 9, 0).getTime();
  const futureToday = new Date(2026, 11, 16, 13, 0).getTime();
  const yesterday = new Date(2026, 11, 15, 12, 0).getTime();
  const snap = (time, id) => ({ id, time, editor: 'Art editor', summary: 'x', data: empty() });
  const kept = pruneSnapshots([snap(futureToday, 'future'), snap(morning, 'morning'), snap(yesterday, 'yesterday')], now, { keep: 1, days: 30 });
  assert.deepEqual(kept.map(s => s.id), ['future', 'morning', 'yesterday'], 'morning is today\'s keeper too');
  const keep0 = pruneSnapshots([snap(futureToday, 'future'), snap(morning, 'morning'), snap(yesterday, 'yesterday')], now, { keep: 0, days: 30 });
  assert.deepEqual(keep0.map(s => s.id), ['morning', 'yesterday'], 'the future copy is not a day keeper');
});

// --- ART-16 / ART-17 / ART-7 / ART-18: editor wiring -------------------------------------------
test('ART-16: Clear says when it clears every frame and asks first', () => {
  const art = srcOf('editor/art/art.js');
  assert.match(art, /op === 'clear' && allFrames && n > 1 && !await confirmDialog\(/, 'clearing all frames with all-frames ticked asks first (in a dialog, wave 3 ART-11)');
  assert.match(art, /Clear all frames/, 'the button label names the all-frames action');
  assert.match(art, /querySelector\('\.lbl'\)/, 'the label updates the icon button\'s text span');
  assert.match(art, /clearLabel\(\);/, 'the label is kept in sync with the checkbox');
});

test('ART-17: pointerdown records the press cell before a select/pick/shape can use it', () => {
  const art = srcOf('editor/art/art.js');
  const down = art.slice(art.indexOf("cv.addEventListener('pointerdown'"), art.indexOf("cv.addEventListener('pointermove'"));
  assert.ok(down.length > 0);
  assert.match(down, /const \[x, y\] = toPx\(mx, my\);[\s\S]{0,400}hover = \[x, y\];[\s\S]{0,200}if \(tool === 'select'\)/, 'pointerdown sets hover before its branches');
});

test('ART-7: editors and the game share one animation-timing implementation', () => {
  const art = srcOf('editor/art/art.js');
  assert.match(art, /import \{[^}]*frameIn[^}]*fpsOf[^}]*previewFrame[^}]*\} from '\.\.\/\.\.\/js\/works\/custom\/art-anim\.js'/, 'Art editor imports the shared timing (previewFrame is the game hold answer, wave 2 ART-2)');
  assert.doesNotMatch(art, /function fpsOf\(/, 'no local fpsOf copy');
  for (const [file, label] of [['editor/enemies/enemies.js', 'Enemies editor'], ['editor/bosses/bosses.js', 'Boss editor'], ['js/works/foes/roles.js', 'game']]) {
    const src = srcOf(file);
    assert.match(src, /import \{ foeDrawFrame \} from '[^']*art-anim\.js'/, `${label} imports foeDrawFrame`);
    assert.match(src, /foeDrawFrame\(/, `${label} uses foeDrawFrame`);
  }
});

test('ART-18: edge touching is detected per side and padding makes room for the full outline', () => {
  assert.deepEqual(L.edgesTouched([['aa', '..']]), { left: true, right: true, top: true, bottom: false });
  assert.deepEqual(L.edgesTouched([['..', '..']]), { left: false, right: false, top: false, bottom: false });
  assert.deepEqual(L.edgesTouched([['..', '.a']]), { left: false, right: true, top: false, bottom: true });
  const padded = L.padRows(['aa', '..'], L.edgesTouched([['aa', '..']]));
  assert.deepEqual(padded, ['....', '.aa.', '....']);
  assert.deepEqual(L.outline(padded, 'k'), ['.kk.', 'kaak', '.kk.']);
  const art = srcOf('editor/art/art.js');
  assert.match(art, /L\.edgesTouched\(targetFrames\(\)/, 'Outline asks which sides touch the edge');
  assert.match(art, /if \(grow\) spr\(\)\.frames = spr\(\)\.frames\.map\(f => L\.padRows\(f, touch\)\)/, 'Outline can grow the canvas in the same undo step');
});

// --- SPRITE-7 (ANIM-7): strict hex parsing -----------------------------------------------------
test('SPRITE-7: rgba accepts only 3/4/6/8 hex digits and returns null for 7/9 digits or bad hex', () => {
  assert.deepEqual(rgba('#abc'), [170, 187, 204, 255]);
  assert.deepEqual(rgba('#abcd'), [170, 187, 204, 221]);
  assert.deepEqual(rgba('#aabbcc'), [170, 187, 204, 255]);
  assert.deepEqual(rgba('#aabbccdd'), [170, 187, 204, 221]);
  assert.deepEqual(rgba('#ABC'), [170, 187, 204, 255]);
  for (const bad of ['#a', '#aa', '#aaaaa', '#aaaaaaa', '#aaaaaaaaa', '#gggggg', 'abcdef', '', null, 42]) {
    assert.equal(rgba(bad), null, `rgba(${JSON.stringify(bad)})`);
  }
});
