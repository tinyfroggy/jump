// District C registry rooms C1/C2/C3 (Rail Window, Technician's Post, Hook
// Cradle) animation timing: pure glide/flutter/sway/breath, quiver/resonate/
// steam/warmth and sway/ring/pulse/motes curves, bounds, C1 continuity,
// exact cycle increments, wrapping, negative/non-finite t and reduced motion.
// Appended at the end: room-level SCENES.C1/C2/C3 render tests and worksSim
// spawn regressions, mirroring vertebrae-78.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windowMotion, postMotion, hookCradleMotion } from '../../../js/works/art/astra/registry123.js';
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

// Restated from the spec, so the flutter window/period below are pinned
// independently of the implementation's own pulse helper.
const pulseExpected = (ct, start, peakStart, peakEnd, end) => {
  if (ct <= start || ct >= end) return 0;
  if (ct < peakStart) return smooth01((ct - start) / (peakStart - start));
  if (ct <= peakEnd) return 1;
  return 1 - smooth01((ct - peakEnd) / (end - peakEnd));
};

test('each module returns exactly its pose fields, deterministically', () => {
  assert.deepEqual(Object.keys(windowMotion(1.2)), ['glide', 'flutter', 'sway', 'breath']);
  assert.deepEqual(Object.keys(postMotion(1.2)), ['quiver', 'resonate', 'steam', 'warmth']);
  assert.deepEqual(Object.keys(hookCradleMotion(1.2)), ['sway', 'ring', 'pulse', 'motes']);
  // Pure functions: same input, same pose, and the second argument defaults
  // to not-reduced.
  assert.deepEqual(windowMotion(2.3), windowMotion(2.3));
  assert.deepEqual(postMotion(2.3), postMotion(2.3));
  assert.deepEqual(hookCradleMotion(2.3), hookCradleMotion(2.3));
  for (const fn of [windowMotion, postMotion, hookCradleMotion]) {
    assert.deepEqual(fn(2.3), fn(2.3, false));
    assert.deepEqual(fn(2.3), fn(2.3, undefined));
    assert.deepEqual(fn(2.3), fn(2.3, 0));
  }
});

test('reduced motion is the settled pose for every module, at any t, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -Infinity, -4]) {
    assert.deepEqual(windowMotion(t, true), { glide: 0, flutter: 0.25, sway: 0, breath: 0.4 });
    assert.deepEqual(postMotion(t, true), { quiver: 0.2, resonate: 0, steam: 0, warmth: 0.5 });
    assert.deepEqual(hookCradleMotion(t, true), { sway: 0, ring: 0.25, pulse: 0.3, motes: 0 });
  }
  for (const fn of [windowMotion, postMotion, hookCradleMotion]) {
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
    assert.deepEqual(windowMotion(t), windowMotion(0), `window t=${t}`);
    assert.deepEqual(postMotion(t), postMotion(0), `post t=${t}`);
    assert.deepEqual(hookCradleMotion(t), hookCradleMotion(0), `hook t=${t}`);
  }
  for (const pose of [windowMotion(NaN), postMotion(Infinity), hookCradleMotion(-Infinity)]) {
    for (const v of Object.values(pose)) assert.ok(Number.isFinite(v), `finite value ${v}`);
  }
  // The t=0 poses themselves: rail/post/cradle at rest, sine channels at phase 0.
  assert.deepEqual(windowMotion(0), { glide: 0, flutter: 0.2, sway: 0, breath: 0.5 });
  assert.deepEqual(postMotion(0), { quiver: 0.5, resonate: 0, steam: 0, warmth: 0.5 });
  assert.deepEqual(hookCradleMotion(0), { sway: 0, ring: 0, pulse: 0.5, motes: 0 });
});

// --- C1 Rail Window ---------------------------------------------------------------

test('window glide hits the exact join distances and segment distances', () => {
  const g = (t) => windowMotion(t).glide;
  near(g(0), 0);
  near(g(3.0), 48); // cruise 16px/s for 3.0s
  near(g(3.5), 54); // decel averages (16+8)/2 = 12px/s over 0.5s
  near(g(5.5), 70); // slow pass 8px/s for 2.0s
  near(g(6.0), 78); // accel averages (8+24)/2 = 16px/s over 0.5s
  near(g(8.0), 126); // catch-up 24px/s for 2.0s
  near(g(8.5), 136); // decel averages (24+16)/2 = 20px/s over 0.5s
  near(g(10), 160); // exactly one cycle's distance
  near(g(20), 320);
  near(g(30), 480);
  // Segment distances individually (which sum to the exact 160px cycle):
  near(g(3.0) - g(0), 48);
  near(g(3.5) - g(3.0), 6);
  near(g(5.5) - g(3.5), 16);
  near(g(6.0) - g(5.5), 8);
  near(g(8.0) - g(6.0), 48);
  near(g(8.5) - g(8.0), 10);
  near(g(10) - g(8.5), 24);
  // Mid-segment cruise/slow/catch-up points:
  near(g(1.5), 24);
  near(g(4.5), 62); // 54 + 8 * 1.0
  near(g(7.0), 102); // 78 + 24 * 1.0
  near(g(9.25), 148); // 136 + 16 * 0.75
  // Ramp midpoints from the smoothstep speed integral (SI(0.5) = 0.09375):
  near(g(3.25), 51.625); // 48 + 16*0.25 - 8*0.5*0.09375
  near(g(5.75), 72.75); // 70 + 8*0.25 + 16*0.5*0.09375
  near(g(8.25), 131.625); // 126 + 24*0.25 - 8*0.5*0.09375
});

test('window glide is monotonic, continuous and C1 at every join over three cycles', () => {
  const step = 0.002;
  const samples = scan((t) => windowMotion(t).glide, 0, 30, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `glide went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.05, `glide jumped at step ${i}`); // <= ~24px/s * step
  }
  // Joins in the first cycle, plus the wraps and the next cycles' joins.
  const joins = [
    [0, 16], [3.0, 16], [3.5, 8], [5.5, 8], [6.0, 24], [8.0, 24], [8.5, 16], [10, 16],
    [13.0, 16], [13.5, 8], [15.5, 8], [16.0, 24], [18.0, 24], [18.5, 16], [20, 16], [30, 16],
  ];
  for (const [join, speed] of joins) {
    // A 1ms half-width central difference reads the join speed to within
    // the smoothstep's second-order error over that window.
    near(windowMotion(join + 0.001).glide - windowMotion(join - 0.001).glide, speed * 0.002, 1e-4);
  }
});

test('window glide advances by exactly +160px per 10s cycle, across signed time', () => {
  for (const t of [0, 0.7, 3.25, 5.75, 9.9, -5, -9.2]) {
    near(windowMotion(t + 10).glide - windowMotion(t).glide, 160);
    near(windowMotion(t + 20).glide - windowMotion(t).glide, 320);
    near(windowMotion(t + 30).glide - windowMotion(t).glide, 480);
  }
  near(windowMotion(30).glide, 480); // three full cycles
  near(windowMotion(-10).glide, -160);
  near(windowMotion(-20).glide, -320);
  // Negative t sits one cycle lower at the same cycle time.
  near(windowMotion(-1).glide, -16); // ct=9: 144px into the cycle, minus 160
  near(windowMotion(-7).glide, -112); // ct=3: 48px into the cycle, minus 160
  near(windowMotion(-1).glide - windowMotion(9).glide, -160);
});

test('window flutter rests at 0.2 outside its window and peaks during the slow pass', () => {
  const f = (t) => windowMotion(t).flutter;
  // Exact rest level outside (3.2, 6.2), including both edges and later cycles.
  for (const t of [0, 1, 3.2, 6.2, 9.9, 10, 13.2, 16.2, 23.2, 26.2]) near(f(t), 0.2);
  // Rise/fall midpoints: pulse = smooth(0.5) = 0.5 and the 0.6s sine factor
  // is exactly 0.5 at ct=3.6 (6 whole sine cycles) and ct=5.7 (9.5 cycles).
  near(f(3.6), 0.4);
  near(f(5.7), 0.4);
  // Plateau peaks where the 0.6s sine tops out (ct = 0.15 + 0.6k):
  near(f(4.35), 1);
  near(f(4.95), 1);
  // Plateau trough where the sine bottoms out (ct = 0.45 + 0.6k): back at rest.
  near(f(4.65), 0.2);
  // Exact formula spot checks across the window and in later cycles.
  for (const ct of [0, 3.3, 3.9, 4.35, 4.8, 5.2, 5.9, 6.2, 8]) {
    const expected = Math.min(1, Math.max(0,
      0.2 + 0.8 * pulseExpected(ct, 3.2, 4.0, 5.2, 6.2) * (0.5 + 0.5 * Math.sin((2 * Math.PI * ct) / 0.6))));
    near(f(ct), expected);
    near(f(ct + 10), expected);
    near(f(ct + 30), expected);
  }
  // The scan really finds the peak, and flutter never leaves [0.2, 1].
  const samples = scan(f, 0, 10, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0.2 - 1e-12 && v <= 1, `flutter ${v} out of [0.2, 1]`);
});

test('window sway is a 5.0s sine in [-1, 1] and breath runs on its own 4.2s period', () => {
  const s = (t) => windowMotion(t).sway;
  near(s(0), 0);
  near(s(1.25), 1);
  near(s(2.5), 0);
  near(s(3.75), -1);
  near(s(5), 0);
  near(s(6.25), 1);
  near(s(7.5), 0);
  near(s(8.75), -1);
  for (const t of [0.4, 2.2, 7.9, -1.3]) {
    const ct = (((t % 10) + 10) % 10);
    near(s(t), Math.sin((2 * Math.PI * ct) / 5.0));
    near(s(t + 5), s(t)); // 5.0s period, also divides the 10s cycle
    near(s(t + 10), s(t));
  }
  const b = (t) => windowMotion(t).breath;
  near(b(0), 0.5);
  near(b(1.05), 1); // quarter of the 4.2s period
  near(b(2.1), 0.5);
  near(b(3.15), 0);
  near(b(4.2), 0.5);
  for (const t of [0.3, 1.7, 5.1, -2.2]) near(b(t + 4.2), b(t));
  near(b(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 4.2));
  // One 10s cycle later the breath has NOT repeated (10 is not a multiple of 4.2).
  assert.ok(Math.abs(b(10) - b(0)) > 0.1);
  near(b(10), 0.5 + 0.5 * Math.sin((2 * Math.PI * 10) / 4.2));
});

test('window cyclic channels repeat every 10s while glide keeps unwrapping', () => {
  for (const t of [0.4, 3.6, 4.35, 6.25, 9.9]) {
    const a = windowMotion(t);
    const b = windowMotion(t + 10);
    near(b.flutter, a.flutter);
    near(b.sway, a.sway);
    near(b.glide - a.glide, 160);
    const c = windowMotion(t + 30);
    near(c.flutter, a.flutter);
    near(c.sway, a.sway);
    near(c.glide - a.glide, 480);
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=9, one glide cycle lower.
  const neg = windowMotion(-1);
  const pos = windowMotion(9);
  near(neg.flutter, pos.flutter);
  near(neg.sway, pos.sway);
  near(neg.glide - pos.glide, -160);
  near(neg.breath, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 4.2));
});

test('window channels stay in bounds and continuous over three cycles', () => {
  let prev = windowMotion(0);
  for (let t = 0.002; t <= 30; t += 0.002) {
    const m = windowMotion(t);
    assert.ok(Number.isFinite(m.glide), `glide not finite at ${t}`);
    assert.ok(m.flutter >= 0 && m.flutter <= 1, `flutter ${m.flutter} at ${t}`);
    assert.ok(m.sway >= -1 && m.sway <= 1, `sway ${m.sway} at ${t}`);
    assert.ok(m.breath >= 0 && m.breath <= 1, `breath ${m.breath} at ${t}`);
    assert.ok(Math.abs(m.flutter - prev.flutter) <= 0.02, `flutter jump at ${t}`);
    assert.ok(Math.abs(m.sway - prev.sway) <= 0.01, `sway jump at ${t}`);
    assert.ok(Math.abs(m.breath - prev.breath) <= 0.01, `breath jump at ${t}`);
    assert.ok(m.glide >= prev.glide - 1e-9, `glide went backwards at ${t}`);
    prev = m;
  }
});

// --- C2 Technician's Post ----------------------------------------------------------

test("post quiver is the 1.5s vocal-cord hum, repeating 4x per 6s cycle", () => {
  const q = (t) => postMotion(t).quiver;
  near(q(0), 0.5);
  near(q(0.375), 1); // quarter of the 1.5s hum period
  near(q(0.75), 0.5);
  near(q(1.125), 0);
  near(q(1.5), 0.5);
  near(q(1.875), 1); // second hum of the cycle
  near(q(5.625), 0); // fourth hum, trough
  for (const t of [0.2, 1.1, 4.4, -0.7]) {
    near(q(t), 0.5 + 0.5 * Math.sin((2 * Math.PI * (((t % 6) + 6) % 6)) / 1.5));
    near(q(t + 1.5), q(t));
    near(q(t + 6), q(t));
  }
  const samples = scan(q, 0, 18, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  near(Math.min(...samples), 0);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `quiver ${v} out of [0, 1]`);
});

test('post resonate pulses only on (1.4, 3.2), exact 0 outside', () => {
  const r = (t) => postMotion(t).resonate;
  for (const t of [0, 1.4, 3.2, 4, 5.99, 6, 7.4, 9.2, 12]) near(r(t), 0);
  near(r(1.85), 1); // plateau start
  near(r(2.1), 1);
  near(r(2.35), 1); // plateau end
  near(r(1.625), 0.5); // rise midpoint: (1.4 + 1.85) / 2
  near(r(2.775), 0.5); // fall midpoint: (2.35 + 3.2) / 2
  assert.ok(r(1.5) > 0 && r(1.5) < 1);
  assert.ok(r(3.0) > 0 && r(3.0) < 1);
  // The pulse repeats every cycle and wraps from negative t.
  near(r(2.1 + 6), 1);
  near(r(2.1 + 12), 1);
  near(r(-4), 1); // ct=2, on the plateau
  near(r(-4.375), 0.5); // ct=1.625, rise midpoint
  near(r(-4.6), 0); // ct=1.4, window edge
  const samples = scan(r, 0, 18, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `resonate ${v} out of [0, 1]`);
  for (const v of scan(r, 3.2, 7.4, 0.01)) near(v, 0); // silent between pulses
});

test('post steam is exact linear unwrapped travel, +84px per 6s cycle and strictly monotonic', () => {
  const st = (t) => postMotion(t).steam;
  near(st(0), 0);
  near(st(1), 14);
  near(st(6), 84);
  near(st(12), 168);
  near(st(600), 8400);
  near(st(-1), -14);
  near(st(-6), -84);
  for (const t of [0, 2.3, -3.1, 20]) {
    near(st(t + 6) - st(t), 84);
    near(st(t + 12) - st(t), 168);
    near(st(t), t * 14);
  }
  const samples = scan(st, 0, 18, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `steam not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], 14 * 0.002, 1e-9);
  }
  const negSamples = scan(st, -18, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('post warmth follows its own 3.4s sine, not the 6s cycle', () => {
  const w = (t) => postMotion(t).warmth;
  near(w(0), 0.5);
  near(w(0.85), 1); // quarter period
  near(w(1.7), 0.5);
  near(w(2.55), 0);
  near(w(3.4), 0.5);
  for (const t of [0.7, 2.9, -1.6]) near(w(t + 3.4), w(t));
  // One 6s cycle later the warmth has not repeated (6 is not a multiple of 3.4).
  assert.ok(Math.abs(w(6) - w(0)) > 0.1);
  near(w(6), 0.5 + 0.5 * Math.sin((2 * Math.PI * 6) / 3.4));
  near(w(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.4));
  for (const v of scan(w, 0, 18, 0.005)) assert.ok(v >= 0 && v <= 1, `warmth ${v} out of [0, 1]`);
});

test('post cyclic channels repeat every 6s while steam keeps unwrapping', () => {
  for (const t of [0.4, 1.625, 2.1, 3.2, 5.5]) {
    const a = postMotion(t);
    const b = postMotion(t + 6);
    near(b.quiver, a.quiver);
    near(b.resonate, a.resonate);
    near(b.steam - a.steam, 84);
    const c = postMotion(t + 12);
    near(c.quiver, a.quiver);
    near(c.resonate, a.resonate);
    near(c.steam - a.steam, 168);
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=5, one steam cycle lower.
  const neg = postMotion(-1);
  const pos = postMotion(5);
  near(neg.quiver, pos.quiver);
  near(neg.resonate, pos.resonate);
  near(neg.steam - pos.steam, -84);
  near(neg.warmth, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.4));
  near(postMotion(-6).steam, -84);
  near(postMotion(-6).quiver, 0.5);
});

test('post channels stay in bounds and continuous over three cycles', () => {
  let prev = postMotion(0);
  for (let t = 0.002; t <= 18; t += 0.002) {
    const m = postMotion(t);
    assert.ok(Number.isFinite(m.steam), `steam not finite at ${t}`);
    assert.ok(m.quiver >= 0 && m.quiver <= 1, `quiver ${m.quiver} at ${t}`);
    assert.ok(m.resonate >= 0 && m.resonate <= 1, `resonate ${m.resonate} at ${t}`);
    assert.ok(m.warmth >= 0 && m.warmth <= 1, `warmth ${m.warmth} at ${t}`);
    assert.ok(Math.abs(m.quiver - prev.quiver) <= 0.01, `quiver jump at ${t}`);
    assert.ok(Math.abs(m.resonate - prev.resonate) <= 0.02, `resonate jump at ${t}`);
    assert.ok(Math.abs(m.warmth - prev.warmth) <= 0.01, `warmth jump at ${t}`);
    assert.ok(m.steam > prev.steam, `steam not increasing at ${t}`);
    prev = m;
  }
});

// --- C3 Hook Cradle ------------------------------------------------------------------

test('hook sway is the clamped swing plus second harmonic on the 8s cycle', () => {
  const s = (t) => hookCradleMotion(t).sway;
  const expected = (ct) => Math.min(1, Math.max(-1,
    Math.sin((2 * Math.PI * ct) / 8.0) * 0.85 + 0.15 * Math.sin((4 * Math.PI * ct) / 8.0)));
  near(s(0), 0);
  near(s(2), 0.85); // sine peak, harmonic crossing zero
  near(s(4), 0);
  near(s(6), -0.85);
  near(s(1), expected(1));
  near(s(3), expected(3));
  near(s(5), expected(5));
  near(s(7), expected(7));
  for (const t of [0.6, 2.8, 6.3]) {
    near(s(t + 8), s(t));
    near(s(t + 16), s(t));
  }
  // Negative t wraps within the cycle: t=-2 is ct=6, t=-6 is ct=2.
  near(s(-2), -0.85);
  near(s(-6), 0.85);
  near(s(-1), expected(7));
  const samples = scan(s, 0, 8, 0.001);
  assert.ok(Math.max(...samples) > 0.8, 'sway scan reaches the swing peak');
  assert.ok(Math.min(...samples) < -0.8, 'sway scan reaches the swing trough');
  for (const v of samples) assert.ok(v >= -1 && v <= 1, `sway ${v} out of [-1, 1]`);
});

test('hook ring pulses only on (0.2, 4.8), exact 0 outside', () => {
  const r = (t) => hookCradleMotion(t).ring;
  for (const t of [0, 0.2, 4.8, 5, 7.99, 8, 8.2, 12.8]) near(r(t), 0);
  near(r(0.7), 1); // plateau start
  near(r(1.0), 1);
  near(r(1.3), 1); // plateau end
  near(r(0.45), 0.5); // rise midpoint: (0.2 + 0.7) / 2
  near(r(3.05), 0.5); // fall midpoint: (1.3 + 4.8) / 2
  assert.ok(r(0.3) > 0 && r(0.3) < 1);
  assert.ok(r(4.0) > 0 && r(4.0) < 1);
  // The ring repeats every cycle and wraps from negative t.
  near(r(1.0 + 8), 1);
  near(r(1.0 + 24), 1);
  near(r(-7), 1); // ct=1, on the plateau
  near(r(-4.95), 0.5); // ct=3.05, fall midpoint
  near(r(-3.2), 0); // ct=4.8, window edge
  const samples = scan(r, 0, 24, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `ring ${v} out of [0, 1]`);
  for (const v of scan(r, 4.8, 8.2, 0.01)) near(v, 0); // silent between rings
});

test('hook pulse follows its own 5.2s sine, not the 8s cycle', () => {
  const p = (t) => hookCradleMotion(t).pulse;
  near(p(0), 0.5);
  near(p(1.3), 1); // quarter period
  near(p(2.6), 0.5);
  near(p(3.9), 0);
  near(p(5.2), 0.5);
  for (const t of [0.9, 3.3, -1.8]) near(p(t + 5.2), p(t));
  // One 8s cycle later the glow has not repeated (8 is not a multiple of 5.2).
  assert.ok(Math.abs(p(8) - p(0)) > 0.05);
  near(p(8), 0.5 + 0.5 * Math.sin((2 * Math.PI * 8) / 5.2));
  near(p(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 5.2));
  for (const v of scan(p, 0, 24, 0.005)) assert.ok(v >= 0 && v <= 1, `pulse ${v} out of [0, 1]`);
});

test('hook motes are exact linear unwrapped travel, +72px per 8s cycle and strictly monotonic', () => {
  const m = (t) => hookCradleMotion(t).motes;
  near(m(0), 0);
  near(m(1), 9);
  near(m(8), 72);
  near(m(16), 144);
  near(m(800), 7200);
  near(m(-1), -9);
  near(m(-8), -72);
  for (const t of [0, 3.7, -2.9, 20]) {
    near(m(t + 8) - m(t), 72);
    near(m(t + 24) - m(t), 216);
    near(m(t), t * 9);
  }
  const samples = scan(m, 0, 24, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `motes not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], 9 * 0.002, 1e-9);
  }
  const negSamples = scan(m, -24, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('hook cyclic channels repeat every 8s while motes keep unwrapping', () => {
  for (const t of [0.45, 1.0, 3.05, 6.0, 7.5]) {
    const a = hookCradleMotion(t);
    const b = hookCradleMotion(t + 8);
    near(b.sway, a.sway);
    near(b.ring, a.ring);
    near(b.motes - a.motes, 72);
    const c = hookCradleMotion(t + 24);
    near(c.sway, a.sway);
    near(c.ring, a.ring);
    near(c.motes - a.motes, 216);
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=7, one motes cycle lower.
  const neg = hookCradleMotion(-1);
  const pos = hookCradleMotion(7);
  near(neg.sway, pos.sway);
  near(neg.ring, pos.ring);
  near(neg.motes - pos.motes, -72);
  near(neg.pulse, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 5.2));
  near(hookCradleMotion(-8).motes, -72);
  near(hookCradleMotion(-8).sway, 0);
});

test('hook channels stay in bounds and continuous over three cycles', () => {
  let prev = hookCradleMotion(0);
  for (let t = 0.002; t <= 24; t += 0.002) {
    const m = hookCradleMotion(t);
    assert.ok(Number.isFinite(m.motes), `motes not finite at ${t}`);
    assert.ok(m.sway >= -1 && m.sway <= 1, `sway ${m.sway} at ${t}`);
    assert.ok(m.ring >= 0 && m.ring <= 1, `ring ${m.ring} at ${t}`);
    assert.ok(m.pulse >= 0 && m.pulse <= 1, `pulse ${m.pulse} at ${t}`);
    assert.ok(Math.abs(m.sway - prev.sway) <= 0.01, `sway jump at ${t}`);
    assert.ok(Math.abs(m.ring - prev.ring) <= 0.02, `ring jump at ${t}`);
    assert.ok(Math.abs(m.pulse - prev.pulse) <= 0.01, `pulse jump at ${t}`);
    assert.ok(m.motes > prev.motes, `motes not increasing at ${t}`);
    prev = m;
  }
});

// --- cross-module negative-time safety -------------------------------------------------

test('negative t is finite, in bounds and unwrapped consistently in every module', () => {
  for (let t = -30; t <= 0; t += 0.05) {
    const w = windowMotion(t);
    const p = postMotion(t);
    const h = hookCradleMotion(t);
    for (const v of [...Object.values(w), ...Object.values(p), ...Object.values(h)]) {
      assert.ok(Number.isFinite(v), `finite value ${v} at ${t}`);
    }
    assert.ok(w.flutter >= 0 && w.flutter <= 1, `flutter ${w.flutter} at ${t}`);
    assert.ok(w.sway >= -1 && w.sway <= 1, `window sway ${w.sway} at ${t}`);
    assert.ok(w.breath >= 0 && w.breath <= 1, `breath ${w.breath} at ${t}`);
    assert.ok(p.quiver >= 0 && p.quiver <= 1, `quiver ${p.quiver} at ${t}`);
    assert.ok(p.resonate >= 0 && p.resonate <= 1, `resonate ${p.resonate} at ${t}`);
    assert.ok(p.warmth >= 0 && p.warmth <= 1, `warmth ${p.warmth} at ${t}`);
    assert.ok(h.sway >= -1 && h.sway <= 1, `hook sway ${h.sway} at ${t}`);
    assert.ok(h.ring >= 0 && h.ring <= 1, `ring ${h.ring} at ${t}`);
    assert.ok(h.pulse >= 0 && h.pulse <= 1, `pulse ${h.pulse} at ${t}`);
    // Unwrapped travels sit on their exact lines below zero too.
    near(p.steam, t * 14);
    near(h.motes, t * 9);
    assert.ok(w.glide <= 0, `glide ${w.glide} should not be positive at ${t}`); // t<=0, glide(0)=0
  }
  // Shifting negative t by whole cycles lands on the same cyclic pose.
  for (const t of [-3.6, -9.2, -27.4]) {
    near(windowMotion(t + 30).flutter, windowMotion(t).flutter);
    near(windowMotion(t + 30).sway, windowMotion(t).sway);
    near(windowMotion(t + 30).glide - windowMotion(t).glide, 480);
  }
  for (const t of [-1.625, -8.3]) {
    near(postMotion(t + 18).quiver, postMotion(t).quiver);
    near(postMotion(t + 18).resonate, postMotion(t).resonate);
    near(postMotion(t + 18).steam - postMotion(t).steam, 252);
  }
  for (const t of [-3.05, -11.2]) {
    near(hookCradleMotion(t + 24).sway, hookCradleMotion(t).sway);
    near(hookCradleMotion(t + 24).ring, hookCradleMotion(t).ring);
    near(hookCradleMotion(t + 24).motes - hookCradleMotion(t).motes, 216);
  }
});

// --- room level: SCENES.C1/C2/C3 bake/render under every presentation setting ----------------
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

test('C1/C2/C3 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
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
  // C1/C3 are single-screen rooms (480x272); C2 is the tall technician's post
  // (480x544): top and bottom halves.
  const viewsById = {
    C1: [{ x: 0, y: 0 }],
    C2: [{ x: 0, y: 0 }, { x: 0, y: 272 }],
    C3: [{ x: 0, y: 0 }],
  };
  for (const id of ['C1', 'C2', 'C3']) {
    const scene = SCENES[id];
    assert.ok(scene, `${id} has a scene module: the drawn run really draws the ${id} art path`);
    for (const hook of ['bake', 'terrain', 'back', 'front']) assert.equal(typeof scene[hook], 'function', `SCENES.${id}.${hook} is a function`);

    const s = worksSim(id);
    s.idle();
    assert.equal(s.run.roomId, id);
    const level = s.world.level;
    // Primitive gameplay state only: player, run hp/clock/flags, foes, every
    // prop kind these rooms spawn, gates/cracked walls and signs.
    const snapshot = () => JSON.stringify({
      t: s.world.t,
      roomT: s.world.works.roomT,
      hp: s.world.works.hp,
      flags: [...s.world.works.flags].sort(),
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

// --- room level: pickups, doors, props and foes spawn cleanly in C1/C2/C3 ---------------------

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
      // the tile above its glyph tile. Where that tile is a solid ceiling, a
      // whole-rect rock test trips on that 3px anchor strip alone. The body
      // below the strip, and the glyph tile at its centre, must be clear.
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y + 3, e.w, e.h - 3), false,
        `${id} wk_hanged does not spawn inside rock below its 3px ceiling anchor`);
      assert.equal(s.world.level.isSolidTile(Math.floor((e.x + e.w / 2) / 16), Math.floor((e.y + e.h / 2) / 16)), false,
        `${id} wk_hanged centre tile is not rock`);
    } else {
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${id} ${e.kind} does not spawn inside rock`);
    }
  }
}

test('C1 Rail Window sim: doors spawn cleanly, no pickups, props or foes', () => {
  const s = worksSim('C1');
  s.idle();
  assert.equal(s.run.roomId, 'C1');
  assert.deepEqual(s.world.works.props.pickups, [], 'C1 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'C1 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C1 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C1 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C1 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'C1 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C1 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'C1 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'C1 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C1 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'C1 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'A4', shutter: false },
      { to: 'C2', shutter: false },
      { to: 'C4', shutter: false },
    ],
    'C1 doors lead to A4, C2 and C4, none shuttered');
  assertFoesSpawnCleanly(s, 'C1', {});
});

test('C2 Technician\'s Post sim: rest lamp, technician NPC, shutter door and foes spawn cleanly', () => {
  const s = worksSim('C2');
  s.idle();
  assert.equal(s.run.roomId, 'C2');
  assert.deepEqual(s.world.works.props.pickups, [], 'C2 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'C2 has no lifts');
  assert.deepEqual(
    s.world.works.props.rests.map(r => ({ id: r.id, x: r.x, bottom: r.bottom })),
    [{ id: 'rest:C2', x: 168, bottom: 448 }],
    'C2 spawns its rest lamp');
  assert.deepEqual(
    s.world.works.props.npcs.map(n => ({ npc: n.npc, x: n.x, bottom: n.bottom })),
    [{ npc: 'technician', x: 104, bottom: 448 }],
    'C2 spawns the technician NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C2 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'C2 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C2 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'C2 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'C2 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C2 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'C2 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'C1', shutter: false },
      { to: 'C3', shutter: false },
      { to: 'C7', shutter: true },
    ],
    'C2 doors lead to C1, C3 and C7 (shuttered)');
  // The C7 shutter tiles (authored 'H' at col 29, rows 12-15; rooms.js cond
  // H: 'shutter:C2') spawn as rock until shutter:C2 is set by C7's lever.
  assert.equal(s.world.works.flags.has('shutter:C2'), false, 'C2 spawns with shutter:C2 unset');
  const grid = richGrid(s.world.level);
  for (let r = 12; r <= 15; r++) {
    assert.equal(grid.authored(29, r), 'H', `C2 shutter tile 29,${r} authored 'H'`);
    assert.equal(grid.kind(29, r), 'solid', `C2 shutter tile 29,${r} spawns solid rock`);
    assert.equal(grid.solid(29, r), true, `C2 shutter tile 29,${r} is solid while shut`);
  }
  // Foes: 3 trackers and 1 moth.
  assertFoesSpawnCleanly(s, 'C2', { wk_tracker: 3, wk_moth: 1 });
});

test('C3 Hook Cradle sim: hook pickup, B3 hatch, sign and doors spawn cleanly, no foes', () => {
  const s = worksSim('C3');
  s.idle();
  assert.equal(s.run.roomId, 'C3');
  // The hook on the far-right ledge (x 408, bottom 240), untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'hook', x: 408, bottom: 240, taken: false }],
    'C3 spawns its untaken hook pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'C3 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C3 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C3 has no NPC');
  assert.deepEqual(
    s.world.works.props.hatches.map(h => ({ to: h.to, x: h.x, bottom: h.bottom })),
    [{ to: 'B3', x: 360, bottom: 256 }],
    'C3 hatch leads to B3');
  assert.deepEqual(s.world.works.props.lore, [], 'C3 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C3 has no levers');
  assert.deepEqual(
    s.world.props.signs.map(sg => ({ x: sg.x, bottom: sg.bottom, keys: sg.text.keys })),
    [{ x: 328, bottom: 224, keys: 'The way on is over the pit, to the left. Jump toward a stone ring, RIGHT CLICK to latch, let go at the top of the swing' }],
    'C3 spawns its hook lesson sign');
  assert.deepEqual(s.world.level.gates, [], 'C3 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C3 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'C3 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'C2', shutter: false },
      { to: 'C4', shutter: false },
    ],
    'C3 doors lead to C2 and C4, neither shuttered');
  assertFoesSpawnCleanly(s, 'C3', {});
});
