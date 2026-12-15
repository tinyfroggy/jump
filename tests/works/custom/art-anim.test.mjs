// Animation states for Art editor drawings in the game (js/works/custom/art-anim.js): named runs of frames
// (tags), per-frame times, what a foe is doing, and the checks on saved data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stateFrames, pickFrame, frameIn, frameTime, foeAnimState, foeFrame, animErrors, hasTags, tagFrames } from '../../../js/works/custom/art-anim.js';

const frames = n => Array.from({ length: n }, () => ['.']);
const plain = { palette: {}, frames: frames(4), fps: 4 };
const tagged = { palette: {}, frames: frames(8), fps: 10, tags: { idle: [0, 1], move: [2, 4], windup: [5, 5], attack: [6, 6], hurt: [7, 7] } };

test('without tags, every state plays all frames at fps: exactly the old animation', () => {
  for (const t of [0, 0.1, 0.26, 0.5, 0.9, 3.3]) {
    const old = Math.floor(t * 4) % 4;
    assert.equal(pickFrame(plain, 'idle', t).i, old, `t=${t}`);
    assert.equal(pickFrame(plain, 'attack', t).i, old, `t=${t}`);
  }
  assert.equal(pickFrame(plain, 'hurt', 0).blink, true, 'a hit still blinks');
  assert.equal(hasTags(plain), false);
});

test('a tagged drawing plays the run for the state', () => {
  assert.deepEqual(stateFrames(tagged, 'move'), [2, 3, 4]);
  assert.equal(pickFrame(tagged, 'idle', 0).i, 0);
  assert.equal(pickFrame(tagged, 'idle', 0.1).i, 1);
  assert.equal(pickFrame(tagged, 'idle', 0.2).i, 0, 'idle loops');
  assert.equal(pickFrame(tagged, 'move', 0.15).i, 3);
  assert.equal(pickFrame(tagged, 'hurt', 0).i, 7);
  assert.equal(pickFrame(tagged, 'hurt', 0).blink, false);
});

test('wind-up, attack and hurt play once and hold their last frame', () => {
  const s = { ...tagged, tags: { attack: [2, 4] } };
  assert.equal(pickFrame(s, 'attack', 0).i, 2);
  assert.equal(pickFrame(s, 'attack', 0.25).i, 4);
  assert.equal(pickFrame(s, 'attack', 9).i, 4);
});

test('a missing run falls back to a near one', () => {
  const s = { palette: {}, frames: frames(4), fps: 6, tags: { move: [1, 2], attack: [3, 3] } };
  assert.deepEqual(stateFrames(s, 'idle'), [1, 2]);
  assert.deepEqual(stateFrames(s, 'windup'), [3]);
  assert.equal(stateFrames(s, 'hurt'), null, 'no hurt run: the game blinks it');
  assert.deepEqual(stateFrames({ ...s, tags: { attack: [3, 3] } }, 'idle'), [3], 'only one run: it is used everywhere');
});

test('frame times: each frame its own, the rest by fps', () => {
  const s = { palette: {}, frames: frames(3), fps: 10, durations: [500, null, 50] };
  assert.equal(frameTime(s, 0), 0.5);
  assert.equal(frameTime(s, 1), 0.1);
  assert.equal(frameIn(s, [0, 1, 2], 0.4), 0);
  assert.equal(frameIn(s, [0, 1, 2], 0.55), 1);
  assert.equal(frameIn(s, [0, 1, 2], 0.62), 2);
  assert.equal(frameIn(s, [0, 1, 2], 0.66), 0, 'loops after 650 ms');
  assert.equal(frameIn(s, [0, 1, 2], 9, true), 2, 'once: holds the last');
  assert.equal(frameTime({ frames: [], durations: [999999] }, 0), 5, 'capped');
});

test('tags outside the frames are clamped, backwards ones ignored', () => {
  assert.deepEqual(tagFrames({ frames: frames(3), tags: { idle: [1, 9] } }, 'idle'), [1, 2]);
  assert.equal(tagFrames({ frames: frames(3), tags: { idle: [2, 1] } }, 'idle'), null);
  assert.equal(tagFrames({ frames: frames(3), tags: { idle: 'x' } }, 'idle'), null);
});

test('what a foe is doing, from the state the game keeps', () => {
  assert.equal(foeAnimState({ vx: 0, vy: 0 }), 'idle');
  assert.equal(foeAnimState({ vx: 30 }), 'move');
  assert.equal(foeAnimState({ hurtT: 0.2, vx: 30 }), 'hurt');
  assert.equal(foeAnimState({ state: 'windup' }), 'windup');
  assert.equal(foeAnimState({ state: 'charge', vx: 200 }), 'attack');
  assert.equal(foeAnimState({ state: 'stunned' }), 'hurt');
  assert.equal(foeAnimState({ kind: 'sentry', fireT: 0.3 }), 'windup');
  assert.equal(foeAnimState({ kind: 'sentry', fireT: 0.3, stunT: 1 }), 'idle');
  const phases = { phases: [{ moves: [{ move: 'shoot' }, { move: 'hunt' }] }] };
  assert.equal(foeAnimState({ fightPhases: phases, fightSt: { mode: 'move', sub: 'tele', phase: 0, move: 0 } }), 'windup');
  assert.equal(foeAnimState({ fightPhases: phases, fightSt: { mode: 'move', sub: 'go', phase: 0, move: 0 } }), 'attack');
  assert.equal(foeAnimState({ fightPhases: phases, fightSt: { mode: 'move', sub: 'go', phase: 0, move: 1 }, vx: 50 }), 'move', 'hunting is moving');
  assert.equal(foeAnimState({ fightPhases: phases, fightSt: { mode: 'pause', sub: 'rest', phase: 0, move: 0 } }), 'idle');
});

test('a foe\'s run starts from its first frame when its state changes', () => {
  const e = { animT: 10, vx: 0 };
  assert.equal(foeFrame(tagged, e).i, 0);
  e.animT = 10.15; assert.equal(foeFrame(tagged, e).i, 1);
  e.vx = 50; e.animT = 10.12; assert.equal(foeFrame(tagged, e).i, 2, 'move starts at its first frame');
  e.animT = 10.25; assert.equal(foeFrame(tagged, e).i, 3);
  e.hurtT = 0.1; assert.deepEqual(foeFrame(tagged, e), { i: 7, blink: false });
  const p = { animT: 1, hurtT: 0.1 };
  assert.deepEqual(foeFrame(plain, p), { i: 0, blink: true }, 'untagged: old frame, and it blinks');
});

test('the checks name bad tags and times in plain words', () => {
  assert.deepEqual(animErrors('x', tagged), []);
  assert.deepEqual(animErrors('x', plain), []);
  const bad = animErrors('crab', { frames: frames(2), tags: { dance: [0, 0], idle: [1, 5], move: [1, 0] }, durations: [10, 'x', 100] });
  assert.ok(bad.some(e => /unknown animation 'dance'/.test(e)));
  assert.ok(bad.some(e => /'idle' must be two frame numbers from 0 to 1/.test(e)));
  assert.ok(bad.some(e => /'move'/.test(e)));
  assert.ok(bad.some(e => /durations must be a list, at most one per frame/.test(e)));
  assert.ok(animErrors('a', { frames: frames(2), durations: [10] }).some(e => /frame 1 time must be 20 to 5000 ms/.test(e)));
  assert.ok(animErrors('a', { frames: frames(2), tags: [] }).some(e => /tags must be an object/.test(e)));
});
