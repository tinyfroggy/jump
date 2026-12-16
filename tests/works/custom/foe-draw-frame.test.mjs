// ART-7: one shared timing answer for the game and every editor preview (js/works/custom/art-anim.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { foeDrawFrame, frameIn, frameTime } from '../../../js/works/custom/art-anim.js';

const frames = n => Array.from({ length: n }, () => ['.']);
const plain = { palette: {}, frames: frames(4), fps: 6 };
const tagged = { palette: {}, frames: frames(8), fps: 10, tags: { idle: [0, 1], move: [2, 4], hurt: [7, 7] } };

test('ART-7: foeDrawFrame returns the frame the game draws and hides only odd hurt blinks', () => {
  assert.deepEqual(foeDrawFrame(plain, { animT: 0.5, hurtT: 0 }), { i: 3, hide: false });
  // No hurt run: a hit blinks (hidden on odd 30 Hz ticks, drawn on even ones).
  assert.deepEqual(foeDrawFrame(plain, { animT: 0.5, hurtT: 0 }), { i: 3, hide: false });
  assert.equal(foeDrawFrame(plain, { animT: 0.5, hurtT: 0.02 }).hide, false, 'hit tick 0 is drawn');
  assert.equal(foeDrawFrame(plain, { animT: 0.5, hurtT: 0.05 }).hide, true, 'hit tick 1 is hidden');
  assert.equal(foeDrawFrame(plain, { animT: 0.5, hurtT: 0.07 }).hide, false, 'hit tick 2 is drawn again');

  // With a hurt run the hurt frame is drawn, never blinked away.
  const hurt = foeDrawFrame(tagged, { animT: 10, hurtT: 0.05, vx: 0 });
  assert.deepEqual(hurt, { i: 7, hide: false });

  // Tagged idle and move runs follow their pictures (the same entity object keeps its state clock).
  const idle = { animT: 10, vx: 0 };
  assert.equal(foeDrawFrame(tagged, idle).i, 0);
  idle.animT = 10.15; assert.equal(foeDrawFrame(tagged, idle).i, 1);
  idle.animT = 10.25; assert.equal(foeDrawFrame(tagged, idle).i, 0, 'idle loops');
  const moving = { animT: 10, vx: 50 };
  assert.equal(foeDrawFrame(tagged, moving).i, 2, 'move starts at its first frame');
  moving.animT = 10.15; assert.equal(foeDrawFrame(tagged, moving).i, 3);
});

test('ART-7: frame speed is clamped to 1..30 in the shared timing, as the game plays it', () => {
  const fast = { palette: {}, frames: frames(4), fps: 120 };
  // 0.02 s at 120 fps would be frame 2 if unclamped; the game clamps to 30 fps -> frame 0.
  assert.equal(foeDrawFrame(fast, { animT: 0.02, hurtT: 0 }).i, 0);
  assert.equal(frameIn(fast, [0, 1, 2, 3], 0.02), 0, 'the Art editor all-frames preview uses the same clamped timing');
  assert.equal(foeDrawFrame(fast, { animT: 0.04, hurtT: 0 }).i, 1);
  assert.equal(frameTime(fast, 0), 1 / 30);
  // Per-frame durations are honoured by the shared function too.
  const timed = { palette: {}, frames: frames(3), fps: 10, durations: [500, null, 50] };
  assert.equal(frameIn(timed, [0, 1, 2], 0.4), 0);
  assert.equal(frameIn(timed, [0, 1, 2], 0.55), 1);
  assert.equal(frameIn(timed, [0, 1, 2], 0.62), 2);
});
