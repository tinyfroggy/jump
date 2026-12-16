// District C registry rooms C7/C8/C9 (Archive Gate, Registrar Hall, Clerk's
// Office) animation timing: pure thump/creak/drip/warmth, ribbon/breath/dust
// and secondAngle/tick/gearAngle/lamp curves, bounds, continuity, exact cycle
// increments, wrapping, negative/non-finite t and reduced motion.
// Appended at the end: room-level SCENES.C7/C8/C9 render tests and worksSim
// spawn regressions, mirroring vertebrae-78.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateMotion, registrarMotion, officeMotion } from '../../../js/works/art/astra/registry789.js';
import { worksSim } from '../../support/works-kit.mjs';
import { SCENES } from '../../../js/works/view/look.js';
import { richGrid } from '../../../js/works/art/grid.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

// Sample one channel over a time span at a fixed step.
const scan = (fn, from, to, step) => {
  const out = [];
  for (let t = from; t <= to + 1e-12; t += step) out.push(fn(t));
  return out;
};

const smooth01 = (u) => {
  u = Math.min(1, Math.max(0, u));
  return u * u * (3 - 2 * u);
};

// Restated from the spec, so the thump/tick windows below are pinned
// independently of the implementation's own pulse helper.
const pulseExpected = (ct, start, peakStart, peakEnd, end, peak = 1) => {
  if (ct <= start || ct >= end) return 0;
  if (ct < peakStart) return peak * smooth01((ct - start) / (peakStart - start));
  if (ct <= peakEnd) return peak;
  return peak * (1 - smooth01((ct - peakEnd) / (end - peakEnd)));
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Cycle time restated from the spec formula.
const cycleTime = (t, cycle) => t - Math.floor(t / cycle) * cycle;

// C7 thump restated from the spec: full first pulse, softer second pulse.
const thumpExpected = (ct) => clamp01(Math.max(
  pulseExpected(ct, 1.2, 1.38, 1.48, 1.72),
  0.78 * pulseExpected(ct, 1.82, 1.98, 2.08, 2.45),
));

// C9 step restated from the spec: tick index, time inside the tick, and the
// smooth advance fraction (smoothstep over [0, 0.12], held locked after).
const officeStepExpected = (t) => {
  const k = Math.floor(t / 0.5);
  const st = ((t % 0.5) + 0.5) % 0.5;
  return { k, st, frac: smooth01(st / 0.12) };
};
const secondAngleExpected = (t) => {
  const { k, frac } = officeStepExpected(t);
  return (-11 + k + frac) * (Math.PI / 30);
};
const tickExpected = (t) => pulseExpected(officeStepExpected(t).st, 0.06, 0.11, 0.14, 0.24);

test('each module returns exactly its pose fields, deterministically', () => {
  assert.deepEqual(Object.keys(gateMotion(1.2)), ['thump', 'creak', 'drip', 'warmth']);
  assert.deepEqual(Object.keys(registrarMotion(1.2)), ['ribbon', 'breath', 'dust']);
  assert.deepEqual(Object.keys(officeMotion(1.2)), ['secondAngle', 'tick', 'gearAngle', 'lamp']);
  // Pure functions: same input, same pose, and the second argument defaults
  // to not-reduced.
  assert.deepEqual(gateMotion(2.3), gateMotion(2.3));
  assert.deepEqual(registrarMotion(2.3), registrarMotion(2.3));
  assert.deepEqual(officeMotion(2.3), officeMotion(2.3));
  for (const fn of [gateMotion, registrarMotion, officeMotion]) {
    assert.deepEqual(fn(2.3), fn(2.3, false));
    assert.deepEqual(fn(2.3), fn(2.3, undefined));
    assert.deepEqual(fn(2.3), fn(2.3, 0));
  }
});

test('reduced motion is the settled pose for every module, at any t, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -Infinity, -4]) {
    assert.deepEqual(gateMotion(t, true), { thump: 0, creak: 0, drip: 0, warmth: 0.5 });
    assert.deepEqual(registrarMotion(t, true), { ribbon: 0, breath: 0.3, dust: 0 });
    assert.deepEqual(officeMotion(t, true), { secondAngle: -11 * Math.PI / 30, tick: 0, gearAngle: 0, lamp: 0.5 });
  }
  for (const fn of [gateMotion, registrarMotion, officeMotion]) {
    for (const flag of [1, 'yes', {}, []]) {
      assert.deepEqual(fn(3.8, flag), fn(3.8, true), `${fn.name} flag ${String(flag)}`);
    }
    for (const flag of [0, '', null]) {
      assert.deepEqual(fn(3.8, flag), fn(3.8, false), `${fn.name} flag ${String(flag)}`);
    }
  }
});

test('non-finite t is treated as 0 in every module', () => {
  for (const t of [NaN, Infinity, -Infinity, undefined, null]) {
    assert.deepEqual(gateMotion(t), gateMotion(0), `gate t=${t}`);
    assert.deepEqual(registrarMotion(t), registrarMotion(0), `registrar t=${t}`);
    assert.deepEqual(officeMotion(t), officeMotion(0), `office t=${t}`);
  }
  for (const pose of [gateMotion(NaN), registrarMotion(Infinity), officeMotion(-Infinity)]) {
    for (const v of Object.values(pose)) assert.ok(Number.isFinite(v), `finite value ${v}`);
  }
  // The t=0 poses themselves: gate still, hall still, second hand at its start.
  assert.deepEqual(gateMotion(0), { thump: 0, creak: 0, drip: 0, warmth: 0.5 });
  assert.deepEqual(registrarMotion(0), { ribbon: 0, breath: 0.5, dust: 0 });
  assert.deepEqual(officeMotion(0), { secondAngle: -11 * (Math.PI / 30), tick: 0, gearAngle: 0, lamp: 0.5 });
  near(officeMotion(0).secondAngle, -11 * Math.PI / 30);
});

// --- C7 Archive Gate -----------------------------------------------------------

test('gate thump is a muffled double heartbeat on (1.2, 2.45), exact 0 outside', () => {
  const th = (t) => gateMotion(t).thump;
  // Exact 0 outside the double-thump window, at both edges and in later cycles.
  for (const t of [0, 1.2, 2.45, 3, 5.59, 5.6, 6.8, 8.05, 11.2, 16.8, 18]) near(th(t), 0);
  // First thump: full plateau [1.38, 1.48].
  near(th(1.38), 1);
  near(th(1.43), 1);
  near(th(1.48), 1);
  // Second, softer thump: 0.78 plateau [1.98, 2.08].
  near(th(1.98), 0.78);
  near(th(2.03), 0.78);
  near(th(2.08), 0.78);
  // Rise/fall midpoints of both pulses.
  near(th(1.29), 0.5); // first rise: (1.2 + 1.38) / 2
  near(th(1.6), 0.5); // first fall: (1.48 + 1.72) / 2
  near(th(1.9), 0.39); // second rise: 0.78 * 0.5 at (1.82 + 1.98) / 2
  near(th(2.265), 0.39); // second fall: 0.78 * 0.5 at (2.08 + 2.45) / 2
  // The quiet gap between the two beats, edges included, is exact 0.
  near(th(1.72), 0);
  near(th(1.77), 0);
  near(th(1.82), 0);
  assert.ok(th(1.3) > 0 && th(1.3) < 1);
  assert.ok(th(1.85) > 0 && th(1.85) < 0.78);
  assert.ok(th(2.3) > 0 && th(2.3) < 0.78);
  // Exact formula spot checks across both pulses and in later cycles.
  for (const ct of [0, 1.2, 1.29, 1.43, 1.6, 1.72, 1.9, 2.03, 2.265, 2.45, 4]) {
    near(th(ct), thumpExpected(ct));
    near(th(ct + 5.6), thumpExpected(ct));
    near(th(ct + 16.8), thumpExpected(ct));
  }
  // The thump repeats every cycle and wraps from negative t.
  near(th(1.43 + 5.6), 1);
  near(th(2.03 + 11.2), 0.78);
  near(th(-4.17), 1); // ct=1.43, first plateau
  near(th(-3.57), 0.78); // ct=2.03, second plateau
  near(th(-4.31), 0.5); // ct=1.29, first rise midpoint
  near(th(-4.4), 0); // ct=1.2, window edge
  near(th(-3.15), 0); // ct=2.45, window edge
  const samples = scan(th, 0, 16.8, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  near(Math.max(...scan(th, 1.82, 2.45, 0.001)), 0.78, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `thump ${v} out of [0, 1]`);
  for (const v of scan(th, 1.72, 1.82, 0.001)) near(v, 0); // silent between beats
  for (const v of scan(th, 2.45, 6.8, 0.01)) near(v, 0); // silent until the next cycle
});

test('gate creak is the slow wax-seal and clasp sway on the 5.6s cycle', () => {
  const c = (t) => gateMotion(t).creak;
  near(c(0), 0);
  near(c(1.4), 1); // quarter of the 5.6s cycle
  near(c(2.8), 0);
  near(c(4.2), -1);
  near(c(5.6), 0);
  near(c(7.0), 1); // second cycle, same phase
  for (const t of [0.4, 2.2, 5.0, -1.3]) {
    near(c(t), Math.sin((2 * Math.PI * cycleTime(t, 5.6)) / 5.6));
    near(c(t + 5.6), c(t));
    near(c(t + 16.8), c(t));
  }
  near(c(-1), Math.sin((2 * Math.PI * 4.6) / 5.6)); // ct=4.6
  near(c(-4.2), 1); // ct=1.4
  near(c(-1.4), Math.sin((2 * Math.PI * 4.2) / 5.6)); // ct=4.2, trough phase
  for (const v of scan(c, 0, 16.8, 0.005)) assert.ok(v >= -1 && v <= 1, `creak ${v} out of [-1, 1]`);
});

test('gate warmth follows its own 3.2s sine, not the 5.6s cycle', () => {
  const w = (t) => gateMotion(t).warmth;
  near(w(0), 0.5);
  near(w(0.8), 1); // quarter period
  near(w(1.6), 0.5);
  near(w(2.4), 0);
  near(w(3.2), 0.5);
  for (const t of [0.7, 2.9, -1.6]) near(w(t + 3.2), w(t));
  // One 5.6s cycle later the warmth has not repeated (5.6 is not a multiple of 3.2).
  assert.ok(Math.abs(w(5.6) - w(0)) > 0.1);
  near(w(5.6), 0.5 + 0.5 * Math.sin((2 * Math.PI * 5.6) / 3.2));
  near(w(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.2));
  for (const v of scan(w, 0, 16.8, 0.005)) assert.ok(v >= 0 && v <= 1, `warmth ${v} out of [0, 1]`);
});

test('gate drip is exact linear unwrapped travel, +89.6px per 5.6s cycle and strictly monotonic', () => {
  const d = (t) => gateMotion(t).drip;
  near(d(0), 0);
  near(d(1), 16);
  near(d(5.6), 89.6);
  near(d(11.2), 179.2);
  near(d(560), 8960);
  near(d(-1), -16);
  near(d(-5.6), -89.6);
  for (const t of [0, 2.3, -3.1, 20]) {
    near(d(t + 5.6) - d(t), 89.6);
    near(d(t + 16.8) - d(t), 268.8);
    near(d(t), t * 16);
  }
  const samples = scan(d, 0, 16.8, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `drip not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], 16 * 0.002, 1e-9);
  }
  const negSamples = scan(d, -16.8, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('gate cyclic channels repeat every 5.6s while drip keeps unwrapping', () => {
  for (const t of [0.4, 1.43, 2.03, 2.265, 5.0]) {
    const a = gateMotion(t);
    const b = gateMotion(t + 5.6);
    near(b.thump, a.thump);
    near(b.creak, a.creak);
    near(b.drip - a.drip, 89.6);
    const c = gateMotion(t + 16.8);
    near(c.thump, a.thump);
    near(c.creak, a.creak);
    near(c.drip - a.drip, 268.8);
    // warmth runs on its own 3.2s period, so it follows raw t, not ct.
    near(b.warmth, 0.5 + 0.5 * Math.sin((2 * Math.PI * (t + 5.6)) / 3.2));
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=4.6, one drip cycle lower.
  const neg = gateMotion(-1);
  const pos = gateMotion(4.6);
  near(neg.thump, pos.thump);
  near(neg.creak, pos.creak);
  near(neg.drip - pos.drip, -89.6);
  near(neg.warmth, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.2));
  near(gateMotion(-5.6).drip, -89.6);
  near(gateMotion(-5.6).thump, 0);
  near(gateMotion(-5.6).creak, 0);
});

test('gate channels stay in bounds and continuous over three cycles', () => {
  let prev = gateMotion(0);
  for (let t = 0.002; t <= 16.8; t += 0.002) {
    const m = gateMotion(t);
    assert.ok(Number.isFinite(m.drip), `drip not finite at ${t}`);
    assert.ok(m.thump >= 0 && m.thump <= 1, `thump ${m.thump} at ${t}`);
    assert.ok(m.creak >= -1 && m.creak <= 1, `creak ${m.creak} at ${t}`);
    assert.ok(m.warmth >= 0 && m.warmth <= 1, `warmth ${m.warmth} at ${t}`);
    assert.ok(Math.abs(m.thump - prev.thump) <= 0.03, `thump jump at ${t}`);
    assert.ok(Math.abs(m.creak - prev.creak) <= 0.01, `creak jump at ${t}`);
    assert.ok(Math.abs(m.warmth - prev.warmth) <= 0.01, `warmth jump at ${t}`);
    assert.ok(m.drip > prev.drip, `drip not increasing at ${t}`);
    assert.ok(m.drip - prev.drip <= 0.04, `drip jump at ${t}`); // 16px/s * step
    prev = m;
  }
});

// --- C8 Registrar Hall -----------------------------------------------------------

test('registrar ribbon is the slow solemn drift on the 9.0s cycle', () => {
  const r = (t) => registrarMotion(t).ribbon;
  near(r(0), 0);
  near(r(2.25), 1); // quarter of the 9.0s cycle
  near(r(4.5), 0);
  near(r(6.75), -1);
  near(r(9.0), 0);
  near(r(11.25), 1); // second cycle, same phase
  for (const t of [0.6, 3.1, 8.2, -1.7]) {
    near(r(t), Math.sin((2 * Math.PI * cycleTime(t, 9.0)) / 9.0));
    near(r(t + 9.0), r(t));
    near(r(t + 27.0), r(t));
  }
  near(r(-1), Math.sin((2 * Math.PI * 8.0) / 9.0)); // ct=8.0
  near(r(-6.75), 1); // ct=2.25
  near(r(-2.25), -1); // ct=6.75
  for (const v of scan(r, 0, 27, 0.005)) assert.ok(v >= -1 && v <= 1, `ribbon ${v} out of [-1, 1]`);
});

test('registrar breath is the slow solemn 6.0s spine glow and half-flips over one 9s cycle', () => {
  const b = (t) => registrarMotion(t).breath;
  near(b(0), 0.5);
  near(b(1.5), 1); // quarter period
  near(b(3.0), 0.5);
  near(b(4.5), 0);
  near(b(6.0), 0.5);
  for (const t of [0.3, 1.7, 5.1, -2.2]) near(b(t + 6.0), b(t));
  // 9.0s is 1.5 breath periods, so one cycle later the breath is inverted.
  for (const t of [0.3, 1.5, 2.9, -1.0]) near(b(t + 9.0), 1 - b(t));
  near(b(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 6.0));
  for (const v of scan(b, 0, 27, 0.005)) assert.ok(v >= 0 && v <= 1, `breath ${v} out of [0, 1]`);
});

test('registrar dust is exact linear unwrapped travel, +54px per 9s cycle and strictly monotonic', () => {
  const d = (t) => registrarMotion(t).dust;
  near(d(0), 0);
  near(d(1), 6);
  near(d(9), 54);
  near(d(18), 108);
  near(d(900), 5400);
  near(d(-1), -6);
  near(d(-9), -54);
  for (const t of [0, 2.3, -3.1, 20]) {
    near(d(t + 9) - d(t), 54);
    near(d(t + 27) - d(t), 162);
    near(d(t), t * 6);
  }
  const samples = scan(d, 0, 27, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `dust not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], 6 * 0.002, 1e-9);
  }
  const negSamples = scan(d, -27, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('registrar cyclic channels repeat every 9s while dust keeps unwrapping', () => {
  for (const t of [0.4, 2.25, 4.5, 8.2]) {
    const a = registrarMotion(t);
    const b = registrarMotion(t + 9);
    near(b.ribbon, a.ribbon);
    near(b.dust - a.dust, 54);
    const c = registrarMotion(t + 27);
    near(c.ribbon, a.ribbon);
    near(c.dust - a.dust, 162);
    // breath runs on its own 6.0s period: 9s later it is inverted, not repeated.
    near(b.breath, 1 - a.breath);
    near(c.breath, 0.5 + 0.5 * Math.sin((2 * Math.PI * (t + 27)) / 6.0));
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=8, one dust cycle lower.
  const neg = registrarMotion(-1);
  const pos = registrarMotion(8);
  near(neg.ribbon, pos.ribbon);
  near(neg.dust - pos.dust, -54);
  near(neg.breath, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 6.0));
  near(registrarMotion(-9).dust, -54);
  near(registrarMotion(-9).ribbon, 0);
});

test('registrar channels stay in bounds and continuous over three cycles', () => {
  let prev = registrarMotion(0);
  for (let t = 0.002; t <= 27; t += 0.002) {
    const m = registrarMotion(t);
    assert.ok(Number.isFinite(m.dust), `dust not finite at ${t}`);
    assert.ok(m.ribbon >= -1 && m.ribbon <= 1, `ribbon ${m.ribbon} at ${t}`);
    assert.ok(m.breath >= 0 && m.breath <= 1, `breath ${m.breath} at ${t}`);
    assert.ok(Math.abs(m.ribbon - prev.ribbon) <= 0.01, `ribbon jump at ${t}`);
    assert.ok(Math.abs(m.breath - prev.breath) <= 0.01, `breath jump at ${t}`);
    assert.ok(m.dust > prev.dust, `dust not increasing at ${t}`);
    prev = m;
  }
});

// --- C9 Clerk's Office -----------------------------------------------------------

test('office secondAngle starts exactly at -11*PI/30 and advances smoothly then holds locked', () => {
  const sa = (t) => officeMotion(t).secondAngle;
  const step = Math.PI / 30;
  near(sa(0), -11 * step);
  near(sa(0), -11 * Math.PI / 30);
  // Smooth advance over [0, 0.12]: midpoint and quarter points of the step.
  near(sa(0.03), (-11 + 0.15625) * step); // smooth(0.25) = 0.15625
  near(sa(0.06), (-11 + 0.5) * step); // smooth(0.5) = 0.5
  near(sa(0.09), (-11 + 0.84375) * step); // smooth(0.75) = 0.84375
  assert.ok(sa(0.03) > sa(0), 'second hand advances during the step');
  assert.ok(sa(0.06) > sa(0.03), 'second hand keeps advancing mid-step');
  assert.ok(sa(0.12) > sa(0.06), 'second hand finishes advancing at 0.12');
  // Advance complete at 0.12, then locked on the detent for the rest of the tick.
  near(sa(0.12), -10 * step);
  for (const t of [0.12, 0.2, 0.35, 0.499, 0.5]) near(sa(t), -10 * step);
  // Next tick: boundary matches the held detent, advance lands on -9 steps.
  near(sa(0.56), (-10 + 0.5) * step); // st=0.06, mid-advance of the second tick
  near(sa(0.62), -9 * step);
  for (const t of [0.62, 0.8, 0.999, 1.0]) near(sa(t), -9 * step);
  // The detent really holds still: no drift at all across the hold.
  assert.equal(sa(0.2), sa(0.499));
  assert.equal(sa(0.75), sa(0.99));
  // Exact spec-formula spot checks, across signed time.
  for (const t of [0, 0.03, 0.06, 0.12, 0.3, 0.5, 1.7, 5.125, 29.9, -0.25, -0.44, -1.7, -30]) {
    near(sa(t), secondAngleExpected(t));
  }
});

test('office secondAngle advances exact +PI/30 per 0.5s tick and +2PI per 30s revolution', () => {
  const sa = (t) => officeMotion(t).secondAngle;
  const step = Math.PI / 30;
  for (const t of [0, 0.03, 0.06, 0.12, 0.3, 0.49, 0.5, 1.7, 5.25, 29.9, -0.4, -2.3, -30]) {
    near(sa(t + 0.5) - sa(t), step);
    near(sa(t + 1.0) - sa(t), 2 * step);
    near(sa(t + 30) - sa(t), 2 * Math.PI);
  }
  // Sixty ticks from the start land exactly one full revolution on.
  near(sa(30) - sa(0), 2 * Math.PI);
  near(sa(30), 49 * step); // -11 + 60 ticks
  near(sa(15) - sa(0), Math.PI); // thirty ticks = half a revolution
  near(sa(60), 109 * step); // -11 + 120 ticks, two full revolutions on
  // Signed time: back a full revolution sits exactly one revolution lower.
  near(sa(-30) - sa(0), -2 * Math.PI);
  near(sa(-30), -71 * step); // -11 - 60 ticks
  near(sa(-0.5), -12 * step);
  near(sa(-1), -13 * step);
});

test('office secondAngle holds its detent for negative t too, and stays monotonic across signed time', () => {
  const sa = (t) => officeMotion(t).secondAngle;
  const step = Math.PI / 30;
  // The tick starting at t=-0.5 advances over [-0.5, -0.38] from -12 to -11
  // steps, then holds at -11 steps through t=0.
  near(sa(-0.5), -12 * step);
  near(sa(-0.44), (-11.5) * step); // st=0.06, mid-advance
  near(sa(-0.38), -11 * step);
  for (const t of [-0.38, -0.25, -0.1, -0.001, 0]) near(sa(t), -11 * step);
  assert.equal(sa(-0.25), sa(-0.001));
  assert.ok(sa(-0.44) > sa(-0.5), 'second hand advances in negative time too');
  assert.ok(sa(-0.38) > sa(-0.44), 'second hand finishes its negative-time advance');
  // Monotonic non-decreasing and continuous everywhere across signed time,
  // including every tick boundary (no jumps at the detent changes).
  let prev = sa(-5);
  for (let t = -5 + 0.002; t <= 5; t += 0.002) {
    const v = sa(t);
    assert.ok(Number.isFinite(v), `secondAngle not finite at ${t}`);
    assert.ok(v >= prev - 1e-12, `secondAngle went backwards at ${t}`);
    assert.ok(v - prev <= 0.0035, `secondAngle jumped at ${t}`); // <= ~1.31rad/s * step
    prev = v;
  }
  // The same holds over a full revolution in each direction.
  const rev = scan(sa, -30, 30, 0.01);
  for (let i = 1; i < rev.length; i++) {
    assert.ok(rev[i] >= rev[i - 1] - 1e-12, `secondAngle went backwards across revolutions at step ${i}`);
    assert.ok(rev[i] - rev[i - 1] <= 0.02, `secondAngle jumped across revolutions at step ${i}`);
  }
});

test('office tick pulses only on (0.06, 0.24) inside each 0.5s tick, exact 0 outside', () => {
  const tk = (t) => officeMotion(t).tick;
  // Exact 0 outside the window within a tick, at both edges, every tick.
  for (const t of [0, 0.06, 0.24, 0.4, 0.5, 0.56, 0.74, 1.0, 1.06, 5.24, 29.9]) near(tk(t), 0);
  // Plateau [0.11, 0.14] inside the tick: first, later and negative ticks.
  near(tk(0.11), 1);
  near(tk(0.125), 1);
  near(tk(0.14), 1);
  near(tk(0.61), 1); // second tick
  near(tk(5.125), 1); // eleventh tick
  near(tk(-0.39), 1); // st=0.11 in the tick starting at -0.5
  // Rise/fall midpoints.
  near(tk(0.085), 0.5); // (0.06 + 0.11) / 2
  near(tk(0.19), 0.5); // (0.14 + 0.24) / 2
  near(tk(1.085), 0.5);
  near(tk(-0.415), 0.5); // st=0.085
  assert.ok(tk(0.07) > 0 && tk(0.07) < 1);
  assert.ok(tk(0.23) > 0 && tk(0.23) < 1);
  // Exact spec-formula spot checks across signed time.
  for (const t of [0, 0.07, 0.085, 0.125, 0.19, 0.23, 0.4, 1.7, 5.125, -0.39, -0.415, -2.3]) {
    near(tk(t), tickExpected(t));
  }
  // Every tick fires: the plateau is reached in each of the first sixty ticks.
  for (let k = 0; k < 60; k++) near(tk(k * 0.5 + 0.125), 1);
  // The tick repeats every 0.5s and every 30s revolution, in both directions.
  for (const t of [0.07, 0.125, 0.19, 0.4, -0.415]) {
    near(tk(t + 0.5), tk(t));
    near(tk(t + 30), tk(t));
    near(tk(t - 0.5), tk(t));
  }
  const samples = scan(tk, 0, 30, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `tick ${v} out of [0, 1]`);
  for (const v of scan(tk, 0.24, 0.56, 0.005)) near(v, 0); // silent between ticks
  for (const v of scan(tk, 0.74, 1.06, 0.005)) near(v, 0); // silent after the next tick too
  near(tk(-0.5), 0); // st=0 at the tick start
  near(tk(-0.25), 0); // st=0.25, just past the window
});

test('office gearAngle is exact linear unwrapped rotation, +PI/8 per tick and strictly monotonic', () => {
  const g = (t) => officeMotion(t).gearAngle;
  near(g(0), 0);
  near(g(0.5), Math.PI / 8);
  near(g(1), Math.PI / 4);
  near(g(30), 15 * Math.PI / 2); // one full second-hand revolution of ticks
  near(g(300), 75 * Math.PI);
  near(g(-0.5), -Math.PI / 8);
  near(g(-1), -Math.PI / 4);
  near(g(-30), -15 * Math.PI / 2);
  for (const t of [0, 0.3, -2.7, 20]) {
    near(g(t + 0.5) - g(t), Math.PI / 8);
    near(g(t + 30) - g(t), 15 * Math.PI / 2);
    near(g(t), t * (Math.PI / 4));
  }
  const samples = scan(g, 0, 30, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `gearAngle not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], (Math.PI / 4) * 0.002, 1e-9);
  }
  const negSamples = scan(g, -30, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('office lamp follows its own 4.2s sine, not the 0.5s tick', () => {
  const l = (t) => officeMotion(t).lamp;
  near(l(0), 0.5);
  near(l(1.05), 1); // quarter period
  near(l(2.1), 0.5);
  near(l(3.15), 0);
  near(l(4.2), 0.5);
  for (const t of [0.3, 1.9, -1.4]) near(l(t + 4.2), l(t));
  // One 30s revolution later the lamp has not repeated (30 is not a multiple of 4.2).
  near(l(30), 0.5 + 0.5 * Math.sin((2 * Math.PI * 30) / 4.2));
  assert.ok(Math.abs(l(30) - l(0)) > 0.05);
  near(l(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 4.2));
  for (const v of scan(l, 0, 30, 0.005)) assert.ok(v >= 0 && v <= 1, `lamp ${v} out of [0, 1]`);
});

test('office tick repeats every 0.5s while secondAngle and gearAngle keep unwrapping', () => {
  for (const t of [0.07, 0.125, 0.19, 0.4, 1.7]) {
    const a = officeMotion(t);
    const b = officeMotion(t + 0.5);
    near(b.tick, a.tick);
    near(b.secondAngle - a.secondAngle, Math.PI / 30);
    near(b.gearAngle - a.gearAngle, Math.PI / 8);
    // lamp runs on its own 4.2s period, so it follows raw t, not the tick.
    near(b.lamp, 0.5 + 0.5 * Math.sin((2 * Math.PI * (t + 0.5)) / 4.2));
    const c = officeMotion(t + 30);
    near(c.tick, a.tick);
    near(c.secondAngle - a.secondAngle, 2 * Math.PI);
    near(c.gearAngle - a.gearAngle, 15 * Math.PI / 2);
  }
  // Negative t is one tick lower in the same step phase.
  const neg = officeMotion(-0.375);
  const pos = officeMotion(0.125);
  near(neg.tick, pos.tick);
  near(neg.secondAngle - pos.secondAngle, -Math.PI / 30);
  near(neg.gearAngle - pos.gearAngle, -Math.PI / 8);
  near(officeMotion(-30).secondAngle - officeMotion(0).secondAngle, -2 * Math.PI);
  near(officeMotion(-30).tick, officeMotion(0).tick);
});

test('office channels stay in bounds and continuous over one 30s revolution', () => {
  let prev = officeMotion(0);
  for (let t = 0.002; t <= 30; t += 0.002) {
    const m = officeMotion(t);
    assert.ok(Number.isFinite(m.secondAngle), `secondAngle not finite at ${t}`);
    assert.ok(Number.isFinite(m.gearAngle), `gearAngle not finite at ${t}`);
    assert.ok(m.tick >= 0 && m.tick <= 1, `tick ${m.tick} at ${t}`);
    assert.ok(m.lamp >= 0 && m.lamp <= 1, `lamp ${m.lamp} at ${t}`);
    assert.ok(Math.abs(m.tick - prev.tick) <= 0.07, `tick jump at ${t}`);
    assert.ok(Math.abs(m.lamp - prev.lamp) <= 0.01, `lamp jump at ${t}`);
    assert.ok(m.secondAngle >= prev.secondAngle - 1e-12, `secondAngle went backwards at ${t}`);
    assert.ok(m.secondAngle - prev.secondAngle <= 0.0035, `secondAngle jump at ${t}`);
    assert.ok(m.gearAngle > prev.gearAngle, `gearAngle not increasing at ${t}`);
    prev = m;
  }
});

// --- cross-module negative-time safety -------------------------------------------------

test('negative t is finite, in bounds and unwrapped consistently in every module', () => {
  let prevOffice = null;
  for (let t = -30; t <= 0; t += 0.05) {
    const g = gateMotion(t);
    const r = registrarMotion(t);
    const o = officeMotion(t);
    for (const v of [...Object.values(g), ...Object.values(r), ...Object.values(o)]) {
      assert.ok(Number.isFinite(v), `finite value ${v} at ${t}`);
    }
    assert.ok(g.thump >= 0 && g.thump <= 1, `thump ${g.thump} at ${t}`);
    assert.ok(g.creak >= -1 && g.creak <= 1, `creak ${g.creak} at ${t}`);
    assert.ok(g.warmth >= 0 && g.warmth <= 1, `warmth ${g.warmth} at ${t}`);
    assert.ok(r.ribbon >= -1 && r.ribbon <= 1, `ribbon ${r.ribbon} at ${t}`);
    assert.ok(r.breath >= 0 && r.breath <= 1, `breath ${r.breath} at ${t}`);
    assert.ok(o.tick >= 0 && o.tick <= 1, `tick ${o.tick} at ${t}`);
    assert.ok(o.lamp >= 0 && o.lamp <= 1, `lamp ${o.lamp} at ${t}`);
    // Unwrapped travels sit on their exact lines below zero too.
    near(g.drip, t * 16);
    near(r.dust, t * 6);
    near(o.gearAngle, t * (Math.PI / 4));
    near(o.secondAngle, secondAngleExpected(t));
    assert.ok(o.secondAngle <= -11 * Math.PI / 30 + 1e-12, `secondAngle ${o.secondAngle} past its start at ${t}`);
    if (prevOffice !== null) {
      assert.ok(o.secondAngle >= prevOffice - 1e-12, `secondAngle went backwards at ${t}`);
    }
    prevOffice = o.secondAngle;
  }
  // Shifting negative t by whole cycles lands on the same cyclic pose.
  for (const t of [-1.43, -6.2]) {
    near(gateMotion(t + 16.8).thump, gateMotion(t).thump);
    near(gateMotion(t + 16.8).creak, gateMotion(t).creak);
    near(gateMotion(t + 16.8).drip - gateMotion(t).drip, 268.8);
  }
  for (const t of [-2.25, -11.3]) {
    near(registrarMotion(t + 27).ribbon, registrarMotion(t).ribbon);
    near(registrarMotion(t + 27).dust - registrarMotion(t).dust, 162);
  }
  for (const t of [-0.375, -7.3]) {
    near(officeMotion(t + 30).tick, officeMotion(t).tick);
    near(officeMotion(t + 30).secondAngle - officeMotion(t).secondAngle, 2 * Math.PI);
    near(officeMotion(t + 30).gearAngle - officeMotion(t).gearAngle, 15 * Math.PI / 2);
  }
});

// --- room level: SCENES.C7/C8/C9 bake/render under every presentation setting ----------------
// Mirrors vertebrae-78.test.mjs: fake canvas/context counting fillRect and
// drawImage calls proves a variant really drew something, without a real canvas.
function makeCtx(stats = null) {
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, resetTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fillText() {}, strokeText() {},
    clearRect() {}, setLineDash() {},
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {},
    fillRect() { if (stats) stats.fills++; },
    drawImage() { if (stats) stats.draws++; },
  };
  return ctx;
}
function fakeCanvas() {
  const c = {
    width: 0, height: 0, __ctx: null,
    getContext() { return (c.__ctx ??= makeCtx()); },
  };
  return c;
}
globalThis.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : { style: {}, getContext: () => makeCtx() };

test('C7/C8/C9 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
  const baseOpts = {
    parallax: 'full', reduceMotion: false, reduceFlashes: false,
    highContrast: false, detail: 'high', particles: 'full',
  };
  const variants = [
    ['normal', {}],
    ['reduceMotion', { reduceMotion: true }],
    ['reduceFlashes', { reduceFlashes: true }],
    ['particles off', { particles: 'off' }],
    ['detail low', { detail: 'low' }],
    ['highContrast', { highContrast: true }],
  ];
  // C7/C9: top and bottom halves (480x544). C8: left, right and the boss
  // arena's lower-right quadrant (960x544, core around x 471, y 316).
  const viewsById = {
    C7: [{ x: 0, y: 0 }, { x: 0, y: 272 }],
    C8: [{ x: 0, y: 0 }, { x: 480, y: 0 }, { x: 480, y: 272 }],
    C9: [{ x: 0, y: 0 }, { x: 0, y: 272 }],
  };
  for (const id of ['C7', 'C8', 'C9']) {
    const scene = SCENES[id];
    assert.ok(scene, `${id} has a scene module: the drawn run really draws the ${id} art path`);
    for (const hook of ['bake', 'terrain', 'back', 'front']) assert.equal(typeof scene[hook], 'function', `SCENES.${id}.${hook} is a function`);

    const s = worksSim(id);
    s.idle();
    assert.equal(s.run.roomId, id);
    const level = s.world.level;
    // Primitive gameplay state only: player, run hp/clock/flags, foes, every
    // prop kind these rooms spawn, gates/cracked walls, signs and (for the
    // boss rooms) the boss name and primitive fight state.
    const snapshot = () => JSON.stringify({
      t: s.world.t,
      roomT: s.world.works.roomT,
      hp: s.world.works.hp,
      flags: [...s.world.works.flags].sort(),
      boss: s.world.works.boss ? {
        name: s.world.works.boss.name,
        active: s.world.works.boss.st.active,
        phase: s.world.works.boss.st.phase,
        hp: s.world.works.boss.st.hp,
        max: s.world.works.boss.st.max,
        defeated: s.world.works.boss.st.defeated,
      } : null,
      p: { x: s.p.x, y: s.p.y, vx: s.p.vx, vy: s.p.vy, grounded: s.p.grounded, charges: { ...s.p.charges } },
      foes: s.world.enemies.map(e => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, dead: e.dead })),
      pickups: s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
      rests: s.world.works.props.rests.map(r => ({ id: r.id, x: r.x, bottom: r.bottom })),
      npcs: s.world.works.props.npcs.map(n => ({ npc: n.npc, x: n.x, bottom: n.bottom })),
      lifts: s.world.works.props.lifts.map(l => ({ to: l.to, x: l.x, bottom: l.bottom })),
      hatches: s.world.works.props.hatches.map(h => ({ to: h.to, x: h.x, bottom: h.bottom })),
      lore: s.world.works.props.lore.map(l => ({ lore: l.lore, x: l.x, bottom: l.bottom })),
      levers: s.world.works.props.levers.map(l => ({ x: l.x, bottom: l.bottom, on: l.on })),
      gates: s.world.level.gates.map(g => ({ c: g.c, r: g.r })),
      gatesOpen: s.world.level.gatesOpen,
      cracked: s.world.level.cracked.map(w => ({ c: w.c, r: w.r, broken: w.broken })),
      signs: s.world.props.signs.map(sg => ({ x: sg.x, bottom: sg.bottom, keys: sg.text.keys })),
    });
    const before = snapshot();
    const frame = (opts, cam) => ({
      id, world: s.world, level, cam, t: 3.8,
      grid: richGrid(level), opts, view: { w: 480, h: 270 },
    });
    for (const [label, over] of variants) {
      const opts = { ...baseOpts, ...over };
      for (const cam of viewsById[id]) {
        const where = `${id} ${label} cam=${cam.x},${cam.y}`;
        const state = scene.bake(frame(opts, cam));
        assert.ok(state && state.far && state.wall, `${where}: bake returns far sky and back wall plates`);
        const terrain = scene.terrain(frame(opts, cam));
        assert.equal(terrain.width, level.width, `${where}: terrain canvas width`);
        assert.equal(terrain.height, level.height, `${where}: terrain canvas height`);
        const stats = { fills: 0, draws: 0 }, f = frame(opts, cam), g = makeCtx(stats);
        scene.back(g, f, state);
        if (scene.front) scene.front(g, f, state);
        assert.ok(stats.draws > 0, `${where}: back/front actually draw (drawImage calls)`);
        assert.equal(snapshot(), before, `${where}: drawing mutated no gameplay state`);
      }
    }
  }
});

// --- room level: pickups, doors, props and foes spawn cleanly in C7/C8/C9 ---------------------

function assertFoesSpawnCleanly(s, id, expectedByKind) {
  const byKind = {};
  for (const e of s.world.enemies) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  assert.deepEqual(byKind, expectedByKind, `${id} spawns its expected foes`);
  for (const e of s.world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${id} ${e.kind} spawns at a finite position`);
    assert.equal(e.dead, false, `${id} ${e.kind} spawns alive`);
    assert.ok(e.hp > 0, `${id} ${e.kind} spawns at positive HP`);
    if (e.kind === 'wk_hanged') {
      // Shipped exception, pinned exactly: the hanged spawn formula (run.js
      // AIR_FOES: bottom = glyph-tile centre + 5) puts its 16px body 3px into
      // the tile above its glyph tile. Where that tile is a solid ceiling
      // (C7's one hanged), a whole-rect rock test trips on that 3px anchor
      // strip alone. The body below the strip, and the glyph tile at its
      // centre, must be clear.
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y + 3, e.w, e.h - 3), false,
        `${id} wk_hanged does not spawn inside rock below its 3px ceiling anchor`);
      assert.equal(s.world.level.isSolidTile(Math.floor((e.x + e.w / 2) / 16), Math.floor((e.y + e.h / 2) / 16)), false,
        `${id} wk_hanged centre tile is not rock`);
    } else {
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${id} ${e.kind} does not spawn inside rock`);
    }
  }
}

test('C7 Archive Gate sim: rest lamp, A7 lift, lift/shutter levers, shutter door and foes spawn cleanly', () => {
  const s = worksSim('C7');
  s.idle();
  assert.equal(s.run.roomId, 'C7');
  assert.deepEqual(s.world.works.props.pickups, [], 'C7 has no pickups');
  assert.deepEqual(
    s.world.works.props.lifts.map(l => ({ to: l.to, x: l.x, bottom: l.bottom })),
    [{ to: 'A7', x: 72, bottom: 208 }],
    'C7 spawns its lift to A7');
  assert.deepEqual(
    s.world.works.props.rests.map(r => ({ id: r.id, x: r.x, bottom: r.bottom })),
    [{ id: 'rest:C7', x: 360, bottom: 528 }],
    'C7 spawns its rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C7 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C7 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'C7 has no lore');
  // The lift:C7 lever beside the lift platform and the shutter:C2 lever below.
  assert.deepEqual(
    s.world.works.props.levers.map(l => ({ x: l.x, bottom: l.bottom, on: l.on, flag: l.flag, id: l.id })),
    [
      { x: 136, bottom: 208, on: false, flag: 'lift:C7', id: 'C7:8,12' },
      { x: 88, bottom: 400, on: false, flag: 'shutter:C2', id: 'C7:5,24' },
    ],
    'C7 spawns its lift:C7 and shutter:C2 levers, both off');
  assert.deepEqual(s.world.props.signs, [], 'C7 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'C7 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C7 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'C7 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'C5', shutter: false },
      { to: 'C8', shutter: false },
      { to: 'C6', shutter: false },
      { to: 'C2', shutter: true },
    ],
    'C7 doors lead to C5, C8, C6 and C2 (shuttered)');
  // The C2 shutter tiles (authored 'H' at col 0, rows 29-32; rooms.js cond
  // H: 'shutter:C2', set by the shutter:C2 lever above) spawn as rock.
  assert.equal(s.world.works.flags.has('shutter:C2'), false, 'C7 spawns with shutter:C2 unset');
  const grid = richGrid(s.world.level);
  for (let r = 29; r <= 32; r++) {
    assert.equal(grid.authored(0, r), 'H', `C7 shutter tile 0,${r} authored 'H'`);
    assert.equal(grid.kind(0, r), 'solid', `C7 shutter tile 0,${r} spawns solid rock`);
    assert.equal(grid.solid(0, r), true, `C7 shutter tile 0,${r} is solid while shut`);
  }
  // Foes: 1 flayer, 1 hanged.
  assertFoesSpawnCleanly(s, 'C7', { wk_flayer: 1, wk_hanged: 1 });
});

test('C8 Registrar Hall sim: dormant registrar boss, sealed gates spawn open, door and core spawn cleanly', () => {
  const s = worksSim('C8');
  s.idle();
  assert.equal(s.run.roomId, 'C8');
  assert.deepEqual(s.world.works.props.pickups, [], 'C8 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'C8 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C8 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C8 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C8 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'C8 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C8 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'C8 has no signs');
  // Boss gates at col 2, rows 12-15: open while the registrar sleeps (they
  // shut when the fight wakes, per bosses.test.mjs).
  assert.deepEqual(
    s.world.level.gates.map(g => ({ c: g.c, r: g.r })),
    [
      { c: 2, r: 12 }, { c: 2, r: 13 }, { c: 2, r: 14 }, { c: 2, r: 15 },
    ],
    'C8 spawns its four boss-gate tiles at col 2, rows 12-15');
  assert.equal(s.world.level.gatesOpen, true, 'C8 gatesOpen spawns true (boss dormant)');
  assert.deepEqual(s.world.level.cracked, [], 'C8 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [{ to: 'C7', shutter: false }],
    'C8 door leads back to C7, not shuttered');
  // The registrar boss: dormant phase 1 at full HP, flag unset.
  assert.equal(s.world.works.boss.name, 'registrar', 'C8 boss is the registrar');
  assert.equal(s.world.works.boss.st.active, false, 'C8 registrar spawns dormant');
  assert.equal(s.world.works.boss.st.phase, 1, 'C8 registrar spawns at phase 1');
  assert.equal(s.world.works.boss.st.defeated, false, 'C8 registrar spawns undefeated');
  assert.equal(s.world.works.boss.st.hp, 28, 'C8 registrar spawns at 28 HP');
  assert.equal(s.world.works.boss.st.max, 28, 'C8 registrar max HP is 28');
  assert.equal(s.world.works.flags.has('boss:registrar'), false, 'C8 spawns with boss:registrar unset');
  assert.deepEqual(
    s.world.enemies.map(e => ({ kind: e.kind, x: e.x, y: e.y })),
    [{ kind: 'reg_core', x: 551, y: 316 }],
    'C8 spawns its dormant registrar core off-stage at x 551, y 316 (PLAY-6: clears the drawn 80px wings)');
  assertFoesSpawnCleanly(s, 'C8', { reg_core: 1 });
});

test('C9 Clerk\'s Office sim: clerk lore, dormant clerk boss, boss gates spawn open, door and core spawn cleanly', () => {
  const s = worksSim('C9');
  s.idle();
  assert.equal(s.run.roomId, 'C9');
  assert.deepEqual(s.world.works.props.pickups, [], 'C9 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'C9 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C9 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C9 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C9 has no hatch');
  assert.deepEqual(
    s.world.works.props.lore.map(l => ({ lore: l.lore, x: l.x, bottom: l.bottom })),
    [{ lore: 'clerk', x: 24, bottom: 384 }],
    'C9 spawns its clerk lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C9 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'C9 has no signs');
  // Boss gates at col 3, rows 20-23: open while the clerk sleeps.
  assert.deepEqual(
    s.world.level.gates.map(g => ({ c: g.c, r: g.r })),
    [
      { c: 3, r: 20 }, { c: 3, r: 21 }, { c: 3, r: 22 }, { c: 3, r: 23 },
    ],
    'C9 spawns its four boss-gate tiles at col 3, rows 20-23');
  assert.equal(s.world.level.gatesOpen, true, 'C9 gatesOpen spawns true (boss dormant)');
  assert.deepEqual(s.world.level.cracked, [], 'C9 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [{ to: 'C6', shutter: false }],
    'C9 door leads back to C6, not shuttered');
  // The clerk mini-boss: dormant phase 1 at full HP, flag unset.
  assert.equal(s.world.works.boss.name, 'clerk', 'C9 boss is the clerk');
  assert.equal(s.world.works.boss.st.active, false, 'C9 clerk spawns dormant');
  assert.equal(s.world.works.boss.st.phase, 1, 'C9 clerk spawns at phase 1');
  assert.equal(s.world.works.boss.st.defeated, false, 'C9 clerk spawns undefeated');
  assert.equal(s.world.works.boss.st.hp, 16, 'C9 clerk spawns at 16 HP');
  assert.equal(s.world.works.boss.st.max, 16, 'C9 clerk max HP is 16');
  assert.equal(s.world.works.flags.has('boss:clerk'), false, 'C9 spawns with boss:clerk unset');
  assert.deepEqual(
    s.world.enemies.map(e => ({ kind: e.kind, x: e.x, y: e.y })),
    [{ kind: 'reg_core', x: 247, y: 268 }],
    'C9 spawns its clerk core at x 247, y 268');
  assertFoesSpawnCleanly(s, 'C9', { reg_core: 1 });
});
