// Wave 2 art-anim editor regression tests (ART-9..ART-13, BEG-9): pure helpers behind the Art
// editor's fps field, tag-overlap note, delete collateral, field-preserving copies and simple mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../editor/art/art-logic.js';
import { ANIM_STATES as RUNTIME_STATES } from '../../js/works/custom/art-anim.js';

const artJs = readFileSync(new URL('../../editor/art/art.js', import.meta.url), 'utf8');
const indexHtml = readFileSync(new URL('../../editor/art/index.html', import.meta.url), 'utf8');

test('ART-13: the editor and the game share one ANIM_STATES list', () => {
  assert.deepEqual([...L.ANIM_STATES], [...RUNTIME_STATES]);
  assert.equal(L.ANIM_STATES, RUNTIME_STATES, 'same list, not a copy that can drift');
  assert.ok(L.ANIM_STATES.includes('death') && L.ANIM_STATES.includes('spawn') && L.ANIM_STATES.includes('special'));
});

test('ART-13: copyForEditing keeps every sprite field, and a dropped flash frame fixes its tags', () => {
  const src = {
    palette: { '.': null, a: '#111111', b: '#ffffff' },
    frames: [['aa'], ['aa'], ['bb']],
    fps: 9, facesLeft: true, kind: 'enemy',
    tags: { idle: [0, 1], attack: [2, 2] }, durations: [100, null, 200],
  };
  const { sprite, flash } = L.copyForEditing(src, { allowGameFlash: true });
  assert.equal(flash, true, 'the all-white last frame is the game flash');
  assert.equal(sprite.frames.length, 2);
  assert.equal(sprite.facesLeft, true);
  assert.equal(sprite.kind, 'enemy');
  assert.equal(sprite.fps, 9);
  assert.deepEqual(sprite.durations, [100, null], 'the dropped frame time goes with it');
  assert.deepEqual(sprite.tags, { idle: [0, 1] }, 'a run that was only the flash frame is dropped, never out of range');
  const kept = L.copyForEditing({ ...src, frames: [['aa'], ['ab']] });
  assert.deepEqual(kept.sprite.tags, { idle: [0, 1], attack: [2, 2] }, 'no drop: every run preserved');
});

test('ART-13: durationsAfterSwap leaves no sparse holes (in-memory shape == saved shape)', () => {
  const d = [];
  d[2] = 300; // holes at 0 and 1, as frame edits could leave
  const out = L.durationsAfterSwap(d, 0, 2, 3);
  assert.deepEqual(out, [300, null, null]);
  assert.ok(JSON.stringify(out) === JSON.stringify([...out].map(v => v ?? null)), 'round-trips exactly');
});

test('ART-10: overlapping tag runs are reported in plain words (overlap stays legal)', () => {
  assert.deepEqual(L.overlappingTags({ idle: [0, 2], move: [2, 3] }), [{ frame: 2, states: ['idle', 'move'] }]);
  assert.deepEqual(L.overlappingTags({ idle: [0, 1], move: [2, 3] }), []);
  assert.deepEqual(L.overlappingTags(undefined), []);
  assert.match(artJs, /overlappingTags/, 'the Art editor shows the overlap note');
});

test('ART-9: an empty or wild fps box restores/clamps with a say-so, never a silent 1', () => {
  assert.deepEqual(L.fpsFromInput('', 8), { fps: 8, note: 'kept' });
  assert.deepEqual(L.fpsFromInput('  ', 8), { fps: 8, note: 'kept' });
  assert.equal(L.fpsFromInput('0', 8).fps, 1);
  assert.equal(L.fpsFromInput('0', 8).note, 'clamped');
  assert.equal(L.fpsFromInput('99', 8).fps, 30);
  assert.equal(L.fpsFromInput('12', 8).note, '');
  assert.match(artJs, /fpsFromInput/, 'the fps box uses it');
});

test('ART-12: deleting a drawing names every collateral removal before it happens', () => {
  const data = {
    sprites: { mine: { palette: {}, frames: [['a']] } },
    blocks: { mine: { art: 'mine', base: '#' }, other: { art: 'mine', base: '=' }, plain: { art: 'nope', base: '#' } },
    reskins: { wk_eye: 'mine', player_idle: 'nope' },
    foes: {},
  };
  const c = L.drawingDeleteCollateral(data, 'mine');
  assert.deepEqual(c.blocks, ['other'], 'blocks using the drawing under another name');
  assert.deepEqual(c.reskins, ['wk_eye']);
  assert.equal(c.sameNameBlock, true);
  assert.match(artJs, /drawingDeleteCollateral/, 'the confirm lists the collateral');
});

test('ART-2/6: the Animation preview is the game\'s frame answer, replayable, per-foe', () => {
  assert.match(artJs, /previewFrame\(/, 'preview asks the shared previewFrame');
  assert.doesNotMatch(artJs, /t % loop|len \+ 0\.6/, 'no loop-after-rest wrap in the preview');
  assert.match(artJs, /animReplay|Replay run/, 'a labelled replay restarts a one-shot run');
  assert.match(artJs, /animFoe|Preview as/, 'a drawing used by several foes previews as the chosen one');
});

test('ART-11: PNG import is a dialog (no prompt) and warns animated GIFs give one picture', () => {
  assert.match(artJs, /askPngPlan/, 'frame count + name asked in a dialog');
  assert.doesNotMatch(artJs, /prompt\(`How many frames/, 'no native prompt for the frame count');
  assert.match(artJs, /image\/gif/, 'GIF imports are warned about');
});

test('BEG-9: the Art editor opens simple, advanced tools behind More', () => {
  assert.match(indexHtml, /id="moreToggle"/, 'a More tools switch');
  assert.match(indexHtml, /class="[^"]*\badv\b/, 'advanced controls carry the adv class');
  assert.match(artJs, /moreToggle/, 'the switch is wired');
  // Named colours: a swatch title carries a colour name, not only its letter key.
  assert.match(artJs, /colourName|L\.COLOUR_NAMES|namedColour/, 'palette swatches have names');
});

test('ART-5: game sprites load with the hero set merged (dash pose present)', () => {
  const common = readFileSync(new URL('../../editor/shared/common.js', import.meta.url), 'utf8');
  assert.match(common, /heroSource/, 'loadGameSprites merges SPRITES_HERO the way the game does');
});
