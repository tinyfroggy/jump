// Wave 3 art-anim verifier regressions (V1-ARTANIM-2..5) + ART-3 block animation + ART-6 reskin
// timing: explicit-vs-game timing in frameOf/reskinFrames, foe draw hide after death, blocks animate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ART, frameOf } from '../../../js/core/art.js';
import { foeDrawFrame, foeDeathFrame, pickFrame } from '../../../js/works/custom/art-anim.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import {
  reskinFrames, isFoeReskinKey, blockFrameIndex, drawAnimatedBlocks, forgetArt,
} from '../../../js/works/custom/art.js';
import { richGrid } from '../../../js/works/art/grid.js';

const frames = n => Array.from({ length: n }, () => ['aa', 'aa']);

test('V1-ARTANIM-2: frameOf falls back to the caller fps when a drawing names no fps of its own', () => {
  // Durations only (frames 2.. have no time of their own): the caller's speed-derived fps must
  // pace them (hero run), not a silent 6. t=0.55: frame0 500ms, frame1 at caller 10fps = 100ms -> f1;
  // at a hardcoded 6 it would still be f0.
  const timed = ['f0', 'f1', 'f2'];
  timed.timing = { durations: [500, null, null] };
  ART.__w3 = timed;
  try {
    assert.equal(frameOf('__w3', 0.55, 10), 'f1', 'caller fps paces the timeless frames');
    assert.equal(frameOf('__w3', 0.4, 10), 'f0', 'explicit 500ms frame still honoured');
  } finally { delete ART.__w3; }
  // No explicit timing at all beside the frames: caller rules (shipped sprites).
  ART.__w3b = ['f0', 'f1'];
  try { assert.equal(frameOf('__w3b', 0.6, 2), 'f1'); } finally { delete ART.__w3b; }
});

test('V1-ARTANIM-3: reskin exclusion covers letter-glyph custom kinds', () => {
  for (const k of ['wk_custom1', 'wk_custom9', 'wk_customC', 'wk_customZ', 'wk_customD', 'wk_salvager', 'wk_eye', 'wk_crier']) {
    assert.equal(isFoeReskinKey(k), true, k);
  }
  for (const k of ['player_idle', 'weapon_pistol', 'proj_orb', 'wk_goal', 'custom1']) {
    assert.equal(isFoeReskinKey(k), false, k);
  }
});

test('V1-ARTANIM-5: foeDrawFrame hides a corpse whose death run has finished', () => {
  const spr = { palette: {}, frames: frames(3), fps: 10, tags: { idle: [0, 0], death: [1, 2] } };
  const e = { animT: 5, dead: true, vx: 0, vy: 0 };
  const early = foeDrawFrame(spr, e);
  assert.equal(early.hide, false, 'death run playing is drawn');
  e.animT = 5.05;
  assert.equal(foeDrawFrame(spr, e).hide, false);
  e.animT = 6; // 1 s later: the 0.2 s death run is over
  assert.deepEqual(foeDrawFrame(spr, e), { i: 2, hide: true }, 'finished corpse is hidden, like foeDeathFrame says');
  assert.equal(foeDeathFrame(spr, e).hide, true);
  const noRun = { ...spr, tags: { idle: [0, 0] } };
  assert.equal(foeDrawFrame(noRun, { animT: 5, dead: true }).hide, true, 'no death run: hidden');
});

test('ART-3: blockFrameIndex animates with the drawing timing and a per-tile phase', () => {
  const spr = { frames: frames(3), fps: 10 };
  assert.equal(blockFrameIndex(spr, 0), 0);
  assert.equal(blockFrameIndex(spr, 0.15), 1, 'second frame at 10 fps');
  assert.equal(blockFrameIndex(spr, 0.25), 2);
  assert.equal(blockFrameIndex(spr, 0.35), 0, 'loops');
  const one = { frames: frames(1), fps: 10 };
  assert.equal(blockFrameIndex(one, 5), 0, 'single frame never leaves 0');
  const timed = { frames: frames(2), fps: 6, durations: [500, 50] };
  assert.equal(blockFrameIndex(timed, 0.4), 0, 'its own 500ms first frame');
  assert.equal(blockFrameIndex(timed, 0.52), 1, 'then its 50ms second frame');
  // Phase offsets neighbouring tiles so a wall of blocks does not pulse in lockstep.
  const a = blockFrameIndex(spr, 0, 0);
  const b = blockFrameIndex(spr, 0, 0.15);
  assert.notEqual(a, b, 'phase shifts the frame at the same t');
  // Tagged idle run wins over all-frames looping, as in scenery.
  const tagged = { frames: frames(4), fps: 10, tags: { idle: [2, 3] } };
  assert.equal(blockFrameIndex(tagged, 0), 2);
});

function withDoc(fn) {
  const prevDoc = globalThis.document;
  const prev = { sprites: CUSTOM.sprites, blocks: CUSTOM.blocks, scenery: CUSTOM.scenery, reskins: CUSTOM.reskins };
  globalThis.document = {
    createElement() {
      const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
        { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
  try { return fn(); } finally { Object.assign(CUSTOM, prev); forgetArt(); globalThis.document = prevDoc; }
}

const lvl = () => ({
  def: { id: 'B7' }, cols: 4, rows: 2,
  glyph: ['####', '#%%#'], kind: [1, 1, 1, 1, 1, 3, 3, 1],
  solid: new Uint8Array([1, 1, 1, 1, 1, 1, 1, 1]),
  cracked: [], crumbles: new Map(),
});

test('ART-3: drawAnimatedBlocks draws the live frame for animated blocks, skips still ones/off-view', () => {
  withDoc(() => {
    CUSTOM.sprites = {
      anim: { palette: { a: '#ff0000', b: '#00ff00' }, frames: [['aa'], ['bb']], fps: 10 },
      still: { palette: { a: '#ffffff' }, frames: [['aa']], fps: 10 },
    };
    CUSTOM.blocks = { anim: { art: 'anim', base: '%' }, still: { art: 'still', base: '%' } };
    CUSTOM.scenery = { B7: { tiles: { '1,1': 'anim', '2,1': 'still' } } };
    forgetArt();
    const calls = [];
    const ctx = { save() {}, restore() {}, clearRect(...a) { calls.push(['clear', ...a]); }, drawImage(...a) { calls.push(['draw', ...a]); } };
    const grid = richGrid(lvl());
    drawAnimatedBlocks(ctx, 'B7', grid, 0, { x: 0, y: 0 });
    assert.equal(calls.filter(c => c[0] === 'draw').length, 1, 'only the animated block is drawn live (the still one stays baked)');
    const at0 = calls.find(c => c[0] === 'draw');
    assert.deepEqual(at0.slice(2), [16, 16, 16, 16], 'stretched over its tile');
    calls.length = 0;
    drawAnimatedBlocks(ctx, 'B7', grid, 0.15, { x: 0, y: 0 });
    const at015 = calls.find(c => c[0] === 'draw');
    assert.ok(at015 && at015[1] !== at0[1], 'a later frame of the drawing at a later t');
    calls.length = 0;
    drawAnimatedBlocks(ctx, 'B7', grid, 0.15, { x: 1000, y: 1000 });
    assert.equal(calls.length, 0, 'off-view blocks are culled');
  });
});

test('V1-ARTANIM-2/ART-6: reskinFrames attaches timing only when the drawing explicitly names it', () => {
  withDoc(() => {
    CUSTOM.sprites = {
      plainpose: { palette: { a: '#ffffff' }, frames: [['aa']], fps: undefined },
      fpspose: { palette: { a: '#ffffff' }, frames: [['aa']], fps: 12 },
      durpose: { palette: { a: '#ffffff' }, frames: [['aa'], ['aa']], durations: [300, null] },
    };
    CUSTOM.reskins = { player_idle: 'plainpose', player_run: 'fpspose', player_jump: 'durpose', wk_customC: 'fpspose' };
    forgetArt();
    const out = reskinFrames();
    assert.equal(out.wk_customC, undefined, 'letter custom kinds stay out of the ART swap (V1-3)');
    assert.equal(out.player_idle.timing, undefined, 'no fps/durations named: no timing attached, game speed rules');
    assert.equal(out.player_run.timing.fps, 12, 'an explicit fps is attached');
    assert.deepEqual(out.player_jump.timing.durations, [300, null], 'explicit durations attached');
    assert.equal(out.player_jump.timing.fps, undefined, 'no fps invented for a durations-only drawing');
  });
});
