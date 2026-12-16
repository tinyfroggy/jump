// Simulation-driven animation phase (ANIM-3, ANIM-11): pose clocks advance per simulation step,
// not per rendered frame, so the hero draws the same pose/frame at the same step at 30, 60 or
// 144 Hz; the brace before a slash cannot be skipped by a 30 fps draw; and the cut owns the body
// while a sword dash is also running (ANIM-6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, runFrames } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { heroState } from '../../../js/works/view/look.js';
import { choose } from '../../../js/works/art/actors/hero.js';
import { SWORD } from '../../../js/tuning.js';

const framesFor = (rateHz, seconds) => {
  const out = [];
  let t = 0;
  while (t < seconds) { out.push(1 / rateHz); t += 1 / rateHz; }
  return out;
};

function sampleAtStep(rateHz, targetStep) {
  const s = worksSim('ZF');
  s.at(4);
  let sample = null, jumpStep = -1, prevGrounded = true;
  const frames = framesFor(rateHz, targetStep * STEP + 0.25);
  runFrames(s, frames, step => {
    if (step === 0) s.input.hold('right');
    if (step === 30) s.input.hold('jump');
    if (step === 60) s.input.release('jump');
    if (step === 120) { s.aim(1, 0); s.input.tap('sword'); }
    if (jumpStep < 0 && prevGrounded && !s.p.grounded) jumpStep = step;
    prevGrounded = s.p.grounded;
  }, stepsDone => {
    if (sample || stepsDone < targetStep) return;
    const h = heroState(s.world);
    const [pose, i, kind] = choose(s.world, h);
    sample = { stepsDone, pose, i, kind, t: h.t, facing: h.facing, flip: h.flip, jumpStep };
  });
  return sample;
}

test('hero animation phase is identical at the same simulation step at 30/60/144 Hz (ANIM-3, ANIM-11)', () => {
  const ref = sampleAtStep(60, 160);
  assert.ok(ref, 'sampled the reference run');
  assert.ok(ref.pose === 'run' || ref.pose === 'idle' || ref.pose === 'jump' || ref.pose === 'fall', 'hero is moving');
  for (const hz of [30, 144]) {
    const r = sampleAtStep(hz, 160);
    assert.ok(r, `${hz} Hz sampled the same step`);
    assert.equal(r.pose, ref.pose, `${hz} Hz pose at step ${r.stepsDone}`);
    assert.equal(r.i, ref.i, `${hz} Hz frame at step ${r.stepsDone} (t ${r.t} vs ${ref.t})`);
    assert.equal(r.kind, ref.kind);
    assert.equal(r.facing, ref.facing);
    assert.equal(r.flip, ref.flip);
    assert.ok(Math.abs(r.t - ref.t) < 1e-9, `${hz} Hz pose clock ${r.t} vs ${ref.t}`);
  }
});

test('the hero pose clock is stamped by the sim step, not the first render after it (ANIM-3)', () => {
  const lagAt = (rateHz, jumpAt) => {
    const s = worksSim('ZF');
    s.at(4);
    let jumpStep = -1, firstSampleStep = -1, firstT = null;
    runFrames(s, framesFor(rateHz, 3), stepsDone => {
      // onStep gets the number of steps completed so far (state before the next step).
      if (jumpStep < 0 && !s.p.grounded) jumpStep = stepsDone; // the transition happened in the last step
      if (stepsDone === 0) s.input.hold('right');
      if (stepsDone === jumpAt) s.input.hold('jump');
      if (stepsDone === jumpAt + 30) s.input.release('jump');
    }, stepsDone => {
      if (firstSampleStep >= 0) return;
      const h = heroState(s.world);
      if (h.pose === 'jump' || h.pose === 'push') { firstSampleStep = stepsDone; firstT = h.t; }
    });
    return { jumpStep, firstSampleStep, firstT };
  };
  for (const [hz, jumpAt] of [[30, 101], [30, 104], [60, 101], [144, 101]]) {
    const { jumpStep, firstSampleStep, firstT } = lagAt(hz, jumpAt);
    assert.ok(jumpStep >= 0 && firstSampleStep >= 0, `${hz} Hz jump observed`);
    assert.ok(firstSampleStep - jumpStep <= 4, `${hz} Hz draw catches the jump within one 30 fps frame (${firstSampleStep - jumpStep} steps)`);
    const expectedT = (firstSampleStep - jumpStep) * STEP;
    assert.ok(Math.abs(firstT - expectedT) <= STEP + 1e-9, `${hz} Hz pose t ${firstT} matches sim time since jump ${expectedT}`);
  }
});

const dashH = t => ({
  pose: 'dash', t: 0.1, slash: { t, ang: 0, flip: false, dir: { x: 1, y: 0 }, face: 1 },
  hurt: 0, landT: Infinity, airT: 0, grounded: true, vy: 0, speed: 0, x: 10, bottom: 20,
  w: 12, h: 16, facing: 1, flip: false, launch: null, landing: null, dead: false,
});
const world = { works: { roomId: 'A1' }, t: 1, sword: {} };

test('a 30 fps draw can never skip the brace before a strike (ANIM-3)', () => {
  for (const offset of [0, 1, 2, 3, 4]) {
    const t = offset * STEP; // the first render after the press, up to one 30 fps frame later
    const [pose] = choose(world, dashH(t));
    assert.equal(pose, 'brace', `brace still drawn at slash.t=${t.toFixed(4)} (offset ${offset} steps)`);
  }
  // Every cut frame plays during the slash at 30 fps, whatever the frame phase.
  for (const offset of [0, 1, 2, 3]) {
    const seen = new Set();
    for (let k = 0; k < 8; k++) {
      const t = offset * STEP + k / 30;
      if (t >= SWORD.slashTime) break;
      const [pose, i] = choose(world, dashH(t));
      if (pose === 'cut') seen.add(i);
    }
    assert.deepEqual([...seen].sort(), [0, 1, 2], `offset ${offset}: all three cut frames are drawn`);
  }
});

test('the slash owns the body pose while the sword dash runs (ANIM-6)', () => {
  const [midPose] = choose(world, dashH(0.09));
  assert.equal(midPose, 'cut', 'mid-slash while dashing still draws the cut pose');
  const [latePose, lateI] = choose(world, dashH(SWORD.slashTime - 0.001));
  assert.equal(latePose, 'cut');
  assert.equal(lateI, 2, 'the last cut frame plays before the slash ends');
  const noSlash = { ...dashH(0), slash: null, t: 0.1 };
  const [dashPose] = choose(world, noSlash);
  assert.equal(dashPose, 'dash', 'a dash without a slash still draws the dash pose');
});
