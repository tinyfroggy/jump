// Wave 2 art-anim regression tests (ART-1..ART-8, ART-13/14): animation state meaning for every foe
// kind, the new death/spawn/special runs, preview == game, and redraw timing in the shared frameOf.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIM_STATES, foeAnimState, foeDrawFrame, pickFrame, previewFrame, stateFrames,
  foeDeathFrame, runDuration, thumbFrameIndex, tagFrames,
} from '../../../js/works/custom/art-anim.js';
import { ART, frameOf, heroSource } from '../../../js/core/art.js';
import { sceneryFrameIndex } from '../../../js/works/custom/art.js';
import { createEnemy, damageEnemy } from '../../../js/entities/enemy.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { registerCustomFoe } from '../../../js/works/foes/roles.js';

const frames = n => Array.from({ length: n }, () => ['.']);
const tagged = {
  palette: {}, frames: frames(10), fps: 10,
  tags: { idle: [0, 1], move: [2, 3], windup: [4, 4], attack: [5, 6], hurt: [7, 7], death: [8, 9] },
};

test('ART-1: every foe behaviour state names a wind-up or attack run (no silent idle)', () => {
  const wind = ['windup', 'chant', 'stare', 'shiver', 'poise', 'aim', 'seal', 'stoker', 'toll', 'crouch', 'mark', 'rattle', 'warn', 'cleaveWind', 'volleyWind', 'slashWind'];
  for (const state of wind) assert.equal(foeAnimState({ kind: 'wk_cantor', state }), 'windup', state);
  const atk = ['charge', 'swing', 'release', 'dive', 'rush', 'lunge', 'cleave', 'erupt', 'burst', 'volley', 'flare', 'spit', 'yank'];
  for (const state of atk) {
    const got = foeAnimState({ kind: 'wk_cantor', state, vx: 0, vy: 0 });
    assert.ok(got === 'attack' || got === 'windup', `${state} -> attack (got ${got})`);
  }
  assert.equal(foeAnimState({ kind: 'wk_cantor', state: 'chant' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_cantor', state: 'release' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_flayer', state: 'stare' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_flayer', state: 'lunge', vx: 0 }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_hound', state: 'crouch' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_hound', state: 'rush', vx: 0 }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_moth', state: 'seal' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_moth', state: 'burst' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_reaver', state: 'poise' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_reaver', state: 'cleave' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_spindle', state: 'aim' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_spindle', state: 'volley' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_kiln', state: 'stoker' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_kiln', state: 'erupt' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_lantern', state: 'toll' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_lantern', state: 'flare' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_mimic', state: 'burst' }), 'attack');
  assert.equal(foeAnimState({ kind: 'wk_censer', state: 'windup' }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_censer', state: 'swing' }), 'attack');
});

test('ART-1: sentry telegraphs key off the kind/base, not only the chapter name', () => {
  assert.equal(foeAnimState({ kind: 'sentry', fireT: 0.3 }), 'windup');
  assert.equal(foeAnimState({ kind: 'wk_eye', fireT: 0.3 }), 'windup', 'the Works Eye telegraphs like the sentry');
  assert.equal(foeAnimState({ kind: 'wk_eye', fireT: 0.3, stunT: 1 }), 'idle');
  assert.equal(foeAnimState({ kind: 'wk_crier', fireT: 0.3 }), 'windup', 'the Crier telegraphs for its own 0.6 s');
  assert.equal(foeAnimState({ kind: 'wk_custom1', base: 'sentry', fireT: 0.3 }), 'windup', 'an editor sentry (base stamped at spawn)');
  assert.equal(foeAnimState({ kind: 'wk_custom1', base: 'sentry', fireT: 0.9 }), 'idle');
  assert.equal(foeAnimState({ kind: 'wk_crier', fireT: 0.9 }), 'idle');
});

test('ART-8: foeAnimState never throws on a malformed fight phase (tear counterexample)', () => {
  const e = { fightPhases: { phases: [{}] }, fightSt: { mode: 'move', sub: 'go', phase: 0, move: 0 } };
  assert.ok(ANIM_STATES.includes(foeAnimState(e)));
  const e2 = { fightPhases: { phases: [{ moves: [] }] }, fightSt: { mode: 'move', sub: 'go', phase: 9, move: 99 } };
  assert.ok(ANIM_STATES.includes(foeAnimState(e2)));
  const e3 = { fightPhases: null, fightSt: { mode: 'move', sub: 'go', phase: 0, move: 0 } };
  assert.ok(ANIM_STATES.includes(foeAnimState(e3)));
});

test('ART-4: death, spawn and special are real states with runs and fallbacks', () => {
  assert.ok(ANIM_STATES.includes('death') && ANIM_STATES.includes('spawn') && ANIM_STATES.includes('special'));
  assert.deepEqual(tagFrames(tagged, 'death'), [8, 9]);
  assert.equal(foeAnimState({ dead: true, hurtT: 0.2 }), 'death', 'dead beats hurt');
  assert.equal(foeAnimState({ animT: 10.2, spawnAt: 10, vx: 0 }), 'spawn', 'just spawned');
  assert.equal(foeAnimState({ animT: 12, spawnAt: 10, vx: 0 }), 'idle', 'spawn window passed');
  assert.equal(foeAnimState({ animT: 5.2, specialAt: 5, vx: 0 }), 'special', 'boss phase change');
  assert.equal(foeAnimState({ state: 'transition' }), 'special');
  // No death run: the caller must draw nothing (null frames), never an idle loop for a corpse.
  const noDeath = { ...tagged, tags: { idle: [0, 1] } };
  assert.equal(stateFrames(noDeath, 'death'), null);
  assert.equal(pickFrame(noDeath, 'death', 0).hide, true);
  // Death plays once and holds while its window lasts, then the foe is gone.
  assert.equal(pickFrame(tagged, 'death', 0).i, 8);
  assert.equal(pickFrame(tagged, 'death', 0.15).i, 9);
  assert.ok(runDuration(tagged, 'death') > 0);
  const e = { animT: 3, dead: true, deathAt: 3, vx: 0, vy: 0 };
  assert.deepEqual(foeDeathFrame(tagged, e), { i: 8, hide: false });
  e.animT = 3.15;
  assert.equal(foeDeathFrame(tagged, e).i, 9, 'second death frame');
  e.animT = 99;
  assert.equal(foeDeathFrame(tagged, e).hide, true, 'after the death run the foe is not drawn');
  assert.equal(foeDeathFrame(noDeath, { animT: 3, dead: true }).hide, true, 'no death run: nothing drawn');
});

test('ART-2: the editor preview holds one-shot runs like the game (no loop-after-rest)', () => {
  const atk = { ...tagged, frames: frames(8), fps: 10, tags: { attack: [6, 7] } };
  for (const t of [0, 0.85, 0.9, 1.7, 9]) {
    assert.equal(previewFrame(atk, 'attack', t).i, pickFrame(atk, 'attack', t).i, `t=${t} preview == game`);
  }
  assert.equal(previewFrame(atk, 'attack', 9).i, 7, 'held, not wrapped to frame 6');
  // Hurt blink phase in the preview is the game's blinkOn(t, 30).
  const hit = { palette: {}, frames: frames(4), fps: 6 };
  assert.equal(previewFrame(hit, 'hurt', 0.02).hide, false);
  assert.equal(previewFrame(hit, 'hurt', 0.05).hide, true);
  assert.equal(previewFrame(hit, 'hurt', 0.07).hide, false);
});

test('ART-14: a thumbnail frame is the first picture, not a blank first frame', () => {
  const spr = { frames: [['..', '..'], ['aa', '..'], ['bb', 'bb']], tags: { idle: [1, 2] } };
  assert.equal(thumbFrameIndex(spr), 1, 'idle run first frame wins');
  assert.equal(thumbFrameIndex({ frames: spr.frames }), 1, 'else first non-transparent frame');
  assert.equal(thumbFrameIndex({ frames: [['..']] }), 0);
  assert.equal(thumbFrameIndex(null), 0);
});

test('ART-3: frameOf honours a redrawn sprite\'s own timing beside its frames', () => {
  const mine = ['f0', 'f1', 'f2', 'f3'];
  mine.timing = { fps: 10 };
  ART.__wave2 = mine;
  try {
    assert.equal(frameOf('__wave2', 0.25, 999).valueOf(), 'f2', 'drawing fps 10, not the caller 999');
    assert.equal(frameOf('__wave2', 0.05, 999).valueOf(), 'f0');
  } finally { delete ART.__wave2; }
  const timed = ['f0', 'f1', 'f2'];
  timed.timing = { fps: 10, durations: [500, null, 50] };
  ART.__wave2t = timed;
  try {
    assert.equal(frameOf('__wave2t', 0.4, 999), 'f0', 'its 500 ms first frame');
    assert.equal(frameOf('__wave2t', 0.55, 999), 'f1');
    assert.equal(frameOf('__wave2t', 0.62, 999), 'f2', 'its 50 ms last frame');
    assert.equal(frameOf('__wave2t', 0.66, 999), 'f0', 'loops after 650 ms');
  } finally { delete ART.__wave2t; }
  // No timing beside the frames: the caller's fps still rules (shipped sprites unchanged).
  ART.__wave2p = ['f0', 'f1'];
  try { assert.equal(frameOf('__wave2p', 0.6, 2), 'f1'); } finally { delete ART.__wave2p; }
});

test('ART-3: scenery honours tags and frame times even with an item fps', () => {
  const spr = { frames: frames(4), fps: 10, tags: { idle: [2, 3] }, durations: [null, null, 500, 50] };
  assert.equal(sceneryFrameIndex(spr, 0, null), 2);
  assert.equal(sceneryFrameIndex(spr, 0.4, 3), 2, 'item fps does not drop the idle run or its times');
  assert.equal(sceneryFrameIndex(spr, 0.52, 3), 3);
  const plain = { frames: frames(4), fps: 10 };
  assert.equal(sceneryFrameIndex(plain, 0.35, 10), 3, 'no tags: the item fps loops all frames');
});

test('ART-5: the editor hero source is the game\'s (SPRITES_HERO merged over the base)', () => {
  const old = { HERO: globalThis.SPRITES_HERO, TITLE: globalThis.SPRITES_HERO_TITLE, win: globalThis.window };
  globalThis.window = {
    SPRITES_HERO: { player_idle: { frames: [['hero']] }, player_dash: { frames: [['dash']] } },
    SPRITES_HERO_TITLE: { player_title: { frames: [['title']] } },
  };
  try {
    const out = heroSource({ player_idle: { frames: [['base']] }, other: { frames: [['o']] } });
    assert.equal(out.player_dash.frames[0][0], 'dash', 'dash pose the base set lacks');
    assert.equal(out.player_idle.frames[0][0], 'hero', 'hero art replaces base art');
    assert.equal(out.player_title.frames[0][0], 'title');
    assert.equal(out.other.frames[0][0], 'o');
  } finally {
    globalThis.window = old.win; globalThis.SPRITES_HERO = old.HERO; globalThis.SPRITES_HERO_TITLE = old.TITLE;
  }
});

test('ART-1/4 runtime: an editor sentry telegraphs, then its death run plays in the sim', () => {
  const spr = {
    palette: { '.': null, a: '#ffca42', b: '#ff4c26', c: '#8888ff' },
    frames: [Array(6).fill('......'), Array(6).fill('aaaaaa'), Array(6).fill('bbbbbb'), Array(6).fill('cccccc')],
    fps: 10, tags: { idle: [0, 0], windup: [1, 1], death: [2, 3] },
  };
  CUSTOM.sprites.__wave2foe = spr;
  try {
    registerCustomFoe('5', { name: 'Wave2 sentry', base: 'sentry', hp: 1, sprite: '__wave2foe', size: 1, air: true });
    const e = createEnemy({ kind: 'wk_custom5', x: 100, bottom: 200 });
    assert.equal(e.base, 'sentry', 'base stamped at spawn');
    e.fireT = 0.2; e.stunT = 0; e.animT = 10;
    assert.equal(foeAnimState(e), 'windup', 'sentry telegraph shows the wind-up run');
    assert.equal(foeDrawFrame(spr, e).i, 1);
    e.fireT = 99;
    const world = { effects: { particle() {}, addShake() {} }, onEnemyHit: null };
    damageEnemy(world, e, 5, 'sword');
    assert.equal(e.dead, true);
    assert.equal(foeAnimState(e), 'death');
    e.animT += 0.05;
    const d = foeDeathFrame(spr, e);
    assert.equal(d.hide, false, 'death run is drawn');
    assert.ok(d.i === 2 || d.i === 3, `death frame of its run (got ${d.i})`);
  } finally { delete CUSTOM.sprites.__wave2foe; }
});
