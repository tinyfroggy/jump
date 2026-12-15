// The Unending Works: frame-rate independence. The browser loop (js/main.js frame()) is replicated
// in Node by works-kit runFrames: real frame time, clamped at MAX_FRAME, into an accumulator drained
// in fixed STEP steps. The same Works input script runs at 30, 60 and 144 Hz and with jittered
// 4-49 ms frames. Input indexed by simulation step must give the identical trajectory; input applied
// at frame boundaries by wall time must agree within the one-frame quantisation of the slowest rate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET, runFrames, MAX_FRAME } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';

const RATES = { '30 Hz': () => 1 / 30, '60 Hz': () => 1 / 60, '144 Hz': () => 1 / 144 };
function jitter(seed = 7) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return 0.004 + (seed / 2 ** 32) * 0.045; };
}
function frames(gen, seconds) {
  const out = []; let t = 0;
  while (t < seconds) { const f = gen(); out.push(f); t += f; }
  return out;
}
const N = 480; // 4 s of simulation

// Run, jump, air jump, sword, a Hook shot and release, then stop: all real input.
function script(s) {
  const at = {
    0: () => s.input.hold('right'),
    30: () => s.input.hold('jump'),
    60: () => s.input.release('jump'),
    75: () => s.input.hold('jump'),
    95: () => s.input.release('jump'),
    110: () => { s.aim(1, -0.3); s.input.tap('sword'); },
    170: () => { s.aim(1, -1); s.input.tap('release'); },
    230: () => s.input.tap('release'),
    300: () => s.input.release('right'),
    320: () => s.input.hold('left'),
    400: () => s.input.release('left'),
  };
  return i => { if (at[i]) at[i](); };
}

function trace(s) {
  let hash = 0;
  const snaps = [];
  return {
    step(i) {
      const p = s.p;
      for (const v of [p.x, p.y, p.vx, p.vy]) hash = Math.imul(hash ^ Math.round(v * 1000), 16777619) >>> 0;
      if (i % 60 === 0) snaps.push([+p.x.toFixed(3), +p.y.toFixed(3)]);
    },
    get hash() { return hash; }, snaps,
  };
}

function runStepScripted(gen) {
  const s = worksSim('ZF', { grant: { hook: true } });
  s.at(4);
  const sc = script(s), tr = trace(s);
  const fs = frames(gen, N * STEP + 0.2);
  let done = false;
  runFrames(s, fs, i => { if (done) return; if (i < N) { sc(i); tr.step(i); } else done = true; });
  return { s, tr, used: s.run.hook.stats.fired };
}

test('frame rate: step-indexed Works input gives the identical trajectory at 30/60/144 Hz and jitter', () => {
  const ref = runStepScripted(RATES['60 Hz']);
  assert.ok(ref.used >= 1, 'the Hook was fired by the script');
  assert.ok(Math.abs(ref.s.p.x - col(4)) > 40, 'the player actually moved');
  for (const [name, gen] of [...Object.entries(RATES), ['jitter 4-49 ms', jitter()]]) {
    const r = runStepScripted(gen);
    assert.deepEqual(r.tr.snaps, ref.tr.snaps, `${name}: same positions every 60 steps`);
    assert.equal(r.tr.hash, ref.tr.hash, `${name}: same per-step trajectory`);
  }
});

test('frame rate: wall-time input lands within one slow frame of the 144 Hz result', () => {
  // Input is applied when the frame starts (like a key event read on the next frame).
  const T = { 0: ['hold', 'right'], 0.25: ['hold', 'jump'], 0.5: ['release', 'jump'], 1.4: ['release', 'right'] };
  const keys = Object.keys(T).map(Number).sort((a, b) => a - b);
  const run = gen => {
    const s = worksSim('ZF');
    s.at(4);
    const fs = frames(gen, 2.5);
    let t = 0, k = 0, fi = 0;
    const steps = runFrames(s, fs, null, () => {
      while (k < keys.length && keys[k] <= t + 1e-9) { const [op, a] = T[keys[k]]; s.input[op](a); k++; }
      t += fs[fi++];
    });
    return { x: s.p.x, y: s.p.y, steps, grounded: s.p.grounded };
  };
  const go = run;
  const fine = go(RATES['144 Hz']);
  for (const [name, gen] of [['30 Hz', RATES['30 Hz']], ['60 Hz', RATES['60 Hz']], ['jitter', jitter(11)]]) {
    const r = go(gen);
    // One 49 ms frame of late input at run speed is the bound (about 7 px); allow 2 frames.
    assert.ok(Math.abs(r.x - fine.x) < 16, `${name}: x ${r.x.toFixed(1)} vs ${fine.x.toFixed(1)}`);
    assert.ok(Math.abs(r.y - fine.y) < 1, `${name}: landed at the same height`);
    assert.equal(r.grounded, fine.grounded, `${name}: same resting state`);
  }
});

test('frame rate: simulated time tracks frame time, and a long hitch is clamped (no spiral)', () => {
  for (const [name, gen] of [...Object.entries(RATES), ['jitter', jitter(3)]]) {
    const s = worksSim('ZF');
    const fs = frames(gen, 2);
    const total = fs.reduce((a, b) => a + b, 0);
    const steps = runFrames(s, fs);
    assert.ok(Math.abs(steps * STEP - total) <= STEP + 1e-9, `${name}: ${steps} steps for ${total.toFixed(3)} s`);
  }
  // A 2 s hitch (tab switch) counts as MAX_FRAME only.
  const s = worksSim('ZF');
  s.at(10);
  s.input.hold('right');
  const steps = runFrames(s, [1 / 60, 2, 1 / 60]);
  s.input.release('right');
  assert.ok(steps <= Math.ceil((MAX_FRAME + 2 / 60) / STEP), `hitch clamped (${steps} steps)`);
  assert.ok(!s.world.level.rectHitsSolid(s.p.x, s.p.y, s.p.w, s.p.h));
  assert.equal(s.p.y + s.p.h, FEET, 'still on the floor');
});
