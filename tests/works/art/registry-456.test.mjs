// District C registry rooms C4/C5/C6 (Hanging Rail, Ledger Stacks, Conduit
// Throat) animation timing: pure chain/swayA/swayB/click, page/finger/
// rustle/dust and swallow/uvula/breath/drip curves, bounds, C1 continuity,
// exact cycle increments, wrapping, negative/non-finite t and reduced motion.
// Appended at the end: room-level SCENES.C4/C5/C6 render tests and worksSim
// spawn regressions, mirroring vertebrae-78.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { railMotion, ledgerMotion, throatMotion } from '../../../js/works/art/astra/registry456.js';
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

// Restated from the spec, so the click/page/swallow windows below are pinned
// independently of the implementation's own pulse helper.
const pulseExpected = (ct, start, peakStart, peakEnd, end) => {
  if (ct <= start || ct >= end) return 0;
  if (ct < peakStart) return smooth01((ct - start) / (peakStart - start));
  if (ct <= peakEnd) return 1;
  return 1 - smooth01((ct - peakEnd) / (end - peakEnd));
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

test('each module returns exactly its pose fields, deterministically', () => {
  assert.deepEqual(Object.keys(railMotion(1.2)), ['chain', 'swayA', 'swayB', 'click']);
  assert.deepEqual(Object.keys(ledgerMotion(1.2)), ['page', 'finger', 'rustle', 'dust']);
  assert.deepEqual(Object.keys(throatMotion(1.2)), ['swallow', 'uvula', 'breath', 'drip']);
  // Pure functions: same input, same pose, and the second argument defaults
  // to not-reduced.
  assert.deepEqual(railMotion(2.3), railMotion(2.3));
  assert.deepEqual(ledgerMotion(2.3), ledgerMotion(2.3));
  assert.deepEqual(throatMotion(2.3), throatMotion(2.3));
  for (const fn of [railMotion, ledgerMotion, throatMotion]) {
    assert.deepEqual(fn(2.3), fn(2.3, false));
    assert.deepEqual(fn(2.3), fn(2.3, undefined));
    assert.deepEqual(fn(2.3), fn(2.3, 0));
  }
});

test('reduced motion is the settled pose for every module, at any t, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -Infinity, -4]) {
    assert.deepEqual(railMotion(t, true), { chain: 0, swayA: 0, swayB: 0, click: 0 });
    assert.deepEqual(ledgerMotion(t, true), { page: 0.2, finger: 0, rustle: 0, dust: -1 });
    assert.deepEqual(throatMotion(t, true), { swallow: 0, uvula: 0, breath: 0.35, drip: 0 });
  }
  for (const fn of [railMotion, ledgerMotion, throatMotion]) {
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
    assert.deepEqual(railMotion(t), railMotion(0), `rail t=${t}`);
    assert.deepEqual(ledgerMotion(t), ledgerMotion(0), `ledger t=${t}`);
    assert.deepEqual(throatMotion(t), throatMotion(0), `throat t=${t}`);
  }
  for (const pose of [railMotion(NaN), ledgerMotion(Infinity), throatMotion(-Infinity)]) {
    for (const v of Object.values(pose)) assert.ok(Number.isFinite(v), `finite value ${v}`);
  }
  // The t=0 poses themselves: rail parked, page at rest, no swallow yet.
  const r0 = railMotion(0);
  near(r0.chain, 0);
  near(r0.swayA, 0);
  near(r0.swayB, Math.sin((2 * Math.PI * 1.3) / 6.2));
  near(r0.click, 0);
  assert.deepEqual(ledgerMotion(0), { page: 0, finger: 0, rustle: 0.5, dust: -1 });
  assert.deepEqual(throatMotion(0), { swallow: 0, uvula: 0, breath: 0.5, drip: 0 });
});

// --- C4 Hanging Rail -----------------------------------------------------------

test('rail chain hits the exact join distances and segment distances', () => {
  const c = (t) => railMotion(t).chain;
  near(c(0), 0);
  near(c(2.0), 30); // cruise 15px/s for 2.0s
  near(c(2.5), 35.5); // decel averages (15+7)/2 = 11px/s over 0.5s
  near(c(3.5), 42.5); // snag 7px/s for 1.0s
  near(c(4.0), 49.5); // accel averages (7+21)/2 = 14px/s over 0.5s
  near(c(5.5), 81); // catch-up 21px/s for 1.5s
  near(c(6.0), 90); // decel averages (21+15)/2 = 18px/s over 0.5s
  near(c(8.0), 120); // exactly one cycle's distance
  near(c(16), 240);
  near(c(24), 360);
  // Segment distances individually (which sum to the exact 120px cycle):
  near(c(2.0) - c(0), 30);
  near(c(2.5) - c(2.0), 5.5);
  near(c(3.5) - c(2.5), 7);
  near(c(4.0) - c(3.5), 7);
  near(c(5.5) - c(4.0), 31.5);
  near(c(6.0) - c(5.5), 9);
  near(c(8.0) - c(6.0), 30);
  // Mid-segment cruise/snag/catch-up points:
  near(c(1), 15);
  near(c(3.0), 39); // 35.5 + 7 * 0.5
  near(c(4.75), 65.25); // 49.5 + 21 * 0.75
  near(c(7), 105); // 90 + 15 * 1.0
  // Ramp midpoints from the smoothstep speed integral (SI(0.5) = 0.09375):
  near(c(2.25), 33.375); // 30 + 15*0.25 - 8*0.5*0.09375
  near(c(3.75), 44.90625); // 42.5 + 7*0.25 + 14*0.5*0.09375
  near(c(5.75), 85.96875); // 81 + 21*0.25 - 6*0.5*0.09375
});

test('rail chain is monotonic, continuous and C1 at every join over three cycles', () => {
  const step = 0.002;
  const samples = scan((t) => railMotion(t).chain, 0, 24, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `chain went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.045, `chain jumped at step ${i}`); // <= ~21px/s * step
  }
  // Joins in the first cycle, plus the wraps and the next cycles' joins.
  const joins = [
    [0, 15], [2.0, 15], [2.5, 7], [3.5, 7], [4.0, 21], [5.5, 21], [6.0, 15], [8.0, 15],
    [10.0, 15], [10.5, 7], [11.5, 7], [12.0, 21], [13.5, 21], [14.0, 15], [16, 15], [24, 15],
  ];
  for (const [join, speed] of joins) {
    // A 1ms half-width central difference reads the join speed to within
    // the smoothstep's second-order error over that window.
    near(railMotion(join + 0.001).chain - railMotion(join - 0.001).chain, speed * 0.002, 1e-4);
  }
});

test('rail chain advances by exactly +120px per 8s cycle, across signed time', () => {
  for (const t of [0, 0.7, 2.25, 3.75, 5.75, 7.9, -5, -7.2]) {
    near(railMotion(t + 8).chain - railMotion(t).chain, 120);
    near(railMotion(t + 16).chain - railMotion(t).chain, 240);
    near(railMotion(t + 24).chain - railMotion(t).chain, 360);
  }
  near(railMotion(24).chain, 360); // three full cycles
  near(railMotion(-8).chain, -120);
  near(railMotion(-16).chain, -240);
  // Negative t sits one cycle lower at the same cycle time.
  near(railMotion(-1).chain, -15); // ct=7: 105px into the cycle, minus 120
  near(railMotion(-7).chain, -105); // ct=1: 15px into the cycle, minus 120
  near(railMotion(-1).chain - railMotion(7).chain, -120);
  near(railMotion(-6).chain - railMotion(2).chain, -120);
});

test('rail click pulses only on (2.35, 2.95), exact 0 outside', () => {
  const k = (t) => railMotion(t).click;
  for (const t of [0, 1, 2.35, 2.95, 4, 7.99, 8, 10.35, 10.95, 16]) near(k(t), 0);
  near(k(2.5), 1); // plateau start
  near(k(2.55), 1);
  near(k(2.6), 1); // plateau end
  near(k(2.425), 0.5); // rise midpoint: (2.35 + 2.5) / 2
  near(k(2.775), 0.5); // fall midpoint: (2.6 + 2.95) / 2
  assert.ok(k(2.4) > 0 && k(2.4) < 1);
  assert.ok(k(2.9) > 0 && k(2.9) < 1);
  // The click repeats every cycle and wraps from negative t.
  near(k(2.55 + 8), 1);
  near(k(2.55 + 24), 1);
  near(k(-5.45), 1); // ct=2.55, on the plateau
  near(k(-5.575), 0.5); // ct=2.425, rise midpoint
  near(k(-5.65), 0); // ct=2.35, window edge
  near(k(-5.05), 0); // ct=2.95, window edge
  const samples = scan(k, 0, 24, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `click ${v} out of [0, 1]`);
  for (const v of scan(k, 2.95, 10.35, 0.01)) near(v, 0); // silent between clicks
});

test('rail swayA is a 4.6s sine and swayB a phase-shifted 6.2s sine, each on its own period', () => {
  const a = (t) => railMotion(t).swayA;
  near(a(0), 0);
  near(a(1.15), 1); // quarter of the 4.6s period
  near(a(2.3), 0);
  near(a(3.45), -1);
  near(a(4.6), 0);
  near(a(5.75), 1); // second creak, one period on
  for (const t of [0.4, 2.2, 7.9, -1.3]) {
    near(a(t), Math.sin((2 * Math.PI * t) / 4.6));
    near(a(t + 4.6), a(t));
    near(a(t + 9.2), a(t));
  }
  near(a(-1), Math.sin((2 * Math.PI * -1) / 4.6));
  // An 8s cycle later the sway has NOT repeated (8 is not a multiple of 4.6).
  assert.ok(Math.abs(a(8) - a(0)) > 0.1);
  near(a(8), Math.sin((2 * Math.PI * 8) / 4.6));

  const b = (t) => railMotion(t).swayB;
  near(b(0.25), 1); // (t + 1.3) = 1.55, quarter of the 6.2s period
  near(b(1.8), 0); // (t + 1.3) = 3.1, half period
  near(b(3.35), -1); // (t + 1.3) = 4.65, three-quarter period
  near(b(4.9), 0); // (t + 1.3) = 6.2, full period
  for (const t of [0, 0.7, 3.1, -2.0]) {
    near(b(t), Math.sin((2 * Math.PI * (t + 1.3)) / 6.2));
    near(b(t + 6.2), b(t));
    near(b(t + 12.4), b(t));
  }
  near(b(-1), Math.sin((2 * Math.PI * 0.3) / 6.2));
  // An 8s cycle later the second sway has NOT repeated (8 is not a multiple of 6.2).
  assert.ok(Math.abs(b(8) - b(0)) > 0.1);
  near(b(8), Math.sin((2 * Math.PI * (8 + 1.3)) / 6.2));

  for (const v of scan(a, 0, 24, 0.005)) assert.ok(v >= -1 && v <= 1, `swayA ${v} out of [-1, 1]`);
  for (const v of scan(b, 0, 24, 0.005)) assert.ok(v >= -1 && v <= 1, `swayB ${v} out of [-1, 1]`);
});

test('rail cyclic click repeats every 8s while chain keeps unwrapping', () => {
  for (const t of [0.4, 2.425, 2.55, 2.775, 7.5]) {
    const a = railMotion(t);
    const b = railMotion(t + 8);
    near(b.click, a.click);
    near(b.chain - a.chain, 120);
    const c = railMotion(t + 24);
    near(c.click, a.click);
    near(c.chain - a.chain, 360);
    // swayA/swayB run on their own periods, so they follow raw t, not ct.
    near(b.swayA, Math.sin((2 * Math.PI * (t + 8)) / 4.6));
    near(b.swayB, Math.sin((2 * Math.PI * (t + 8 + 1.3)) / 6.2));
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=7, one chain cycle lower.
  const neg = railMotion(-1);
  const pos = railMotion(7);
  near(neg.click, pos.click);
  near(neg.chain - pos.chain, -120);
  near(neg.swayA, Math.sin((2 * Math.PI * -1) / 4.6));
  near(neg.swayB, Math.sin((2 * Math.PI * (-1 + 1.3)) / 6.2));
  near(railMotion(-8).chain, -120);
  near(railMotion(-8).click, 0);
});

test('rail channels stay in bounds and continuous over three cycles', () => {
  let prev = railMotion(0);
  for (let t = 0.002; t <= 24; t += 0.002) {
    const m = railMotion(t);
    assert.ok(Number.isFinite(m.chain), `chain not finite at ${t}`);
    assert.ok(m.swayA >= -1 && m.swayA <= 1, `swayA ${m.swayA} at ${t}`);
    assert.ok(m.swayB >= -1 && m.swayB <= 1, `swayB ${m.swayB} at ${t}`);
    assert.ok(m.click >= 0 && m.click <= 1, `click ${m.click} at ${t}`);
    assert.ok(Math.abs(m.swayA - prev.swayA) <= 0.01, `swayA jump at ${t}`);
    assert.ok(Math.abs(m.swayB - prev.swayB) <= 0.01, `swayB jump at ${t}`);
    assert.ok(Math.abs(m.click - prev.click) <= 0.03, `click jump at ${t}`);
    assert.ok(m.chain >= prev.chain - 1e-9, `chain went backwards at ${t}`);
    assert.ok(m.chain - prev.chain <= 0.045, `chain jump at ${t}`);
    prev = m;
  }
});

// --- C5 Ledger Stacks ------------------------------------------------------------

test('ledger page is the slow heavy lift pulse on (1.8, 5.6)', () => {
  const p = (t) => ledgerMotion(t).page;
  for (const t of [0, 1, 1.8, 5.6, 6.9, 7, 8.8, 12.6, 14]) near(p(t), 0);
  near(p(3.3), 1); // plateau start
  near(p(3.7), 1);
  near(p(4.1), 1); // plateau end
  near(p(2.55), 0.5); // rise midpoint: (1.8 + 3.3) / 2
  near(p(4.85), 0.5); // fall midpoint: (4.1 + 5.6) / 2
  assert.ok(p(2.0) > 0 && p(2.0) < 1);
  assert.ok(p(5.0) > 0 && p(5.0) < 1);
  // The page repeats every cycle and wraps from negative t.
  near(p(3.7 + 7), 1);
  near(p(3.7 + 21), 1);
  near(p(-3.3), 1); // ct=3.7, on the plateau
  near(p(-4.45), 0.5); // ct=2.55, rise midpoint
  near(p(-5.2), 0); // ct=1.8, window edge
  near(p(-1.4), 0); // ct=5.6, window edge
  const samples = scan(p, 0, 21, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `page ${v} out of [0, 1]`);
  for (const v of scan(p, 5.6, 8.8, 0.01)) near(v, 0); // at rest between lifts
});

test('ledger finger strains with the cycle and boosts while the page lifts', () => {
  const f = (t) => ledgerMotion(t).finger;
  const expected = (ct) => clamp(
    Math.sin((2 * Math.PI * ct) / 7.0) * 0.65 + 0.35 * pulseExpected(ct, 1.8, 3.3, 4.1, 5.6),
    -1, 1,
  );
  near(f(0), 0);
  near(f(1.75), 0.65); // sine peak, page still down (before 1.8)
  near(f(3.5), 0.35); // sine crossing zero, page fully lifted
  near(f(5.25), expected(5.25)); // sine trough with the page falling back
  for (const ct of [0.5, 1.75, 2.55, 3.7, 4.85, 5.25, 6.8]) {
    near(f(ct), expected(ct));
    near(f(ct + 7), expected(ct));
    near(f(ct + 21), expected(ct));
  }
  // Negative t wraps within the cycle: t=-3.5 is ct=3.5, t=-5.25 is ct=1.75.
  near(f(-3.5), 0.35);
  near(f(-5.25), 0.65);
  near(f(-1), expected(6));
  const samples = scan(f, 0, 21, 0.001);
  assert.ok(Math.max(...samples) > 0.6, 'finger scan reaches toward the page');
  assert.ok(Math.min(...samples) < -0.5, 'finger scan strains back down');
  for (const v of samples) assert.ok(v >= -1 && v <= 1, `finger ${v} out of [-1, 1]`);
});

test('ledger rustle follows its own 3.6s sine, not the 7s cycle', () => {
  const r = (t) => ledgerMotion(t).rustle;
  near(r(0), 0.5);
  near(r(0.9), 1); // quarter period
  near(r(1.8), 0.5);
  near(r(2.7), 0);
  near(r(3.6), 0.5);
  for (const t of [0.7, 2.9, -1.6]) near(r(t + 3.6), r(t));
  // One 7s cycle later the rustle has not repeated (7 is not a multiple of 3.6).
  assert.ok(Math.abs(r(7) - r(0)) > 0.1);
  near(r(7), 0.5 + 0.5 * Math.sin((2 * Math.PI * 7) / 3.6));
  near(r(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.6));
  for (const v of scan(r, 0, 21, 0.005)) assert.ok(v >= 0 && v <= 1, `rustle ${v} out of [0, 1]`);
});

test('ledger dust ramps linearly on [4.0, 6.2] and is -1 outside', () => {
  const d = (t) => ledgerMotion(t).dust;
  for (const t of [0, 1, 3.9, 6.3, 6.99, 7, 10.9, 13.3]) assert.equal(d(t), -1, `dust ${t}`);
  near(d(4.0), 0);
  near(d(6.2), 1);
  near(d(5.1), 0.5); // ramp midpoint
  near(d(4.55), 0.25); // quarter point: 0.55 / 2.2
  near(d(5.65), 0.75); // three-quarter point: 1.65 / 2.2
  // Exact edges land on the ramp in later cycles despite float wrapping.
  near(d(7 + 4.0), 0);
  near(d(7 + 6.2), 1);
  near(d(14 + 4.0), 0);
  near(d(14 + 6.2), 1);
  near(d(21 + 5.1), 0.5);
  // Just inside the edge epsilon the ramp still reads (clamped to 0 at the foot).
  near(d(4.0 - 5e-10), 0);
  near(d(6.2 + 5e-10), 1);
  // Negative t wraps: t=-2 is ct=5 (mid-ramp), t=-3 is ct=4 (ramp foot).
  near(d(-2), 1 / 2.2);
  near(d(-3), 0);
  near(d(-1), 2 / 2.2); // ct=6, two seconds into the ramp
  assert.equal(d(-0.5), -1); // ct=6.5, past the ramp
  const samples = scan(d, 0, 21, 0.001);
  for (const v of samples) assert.ok(v === -1 || (v >= 0 && v <= 1), `dust ${v} out of range`);
  // Inside the window the ramp is strictly increasing.
  const inside = scan(d, 4.0, 6.2, 0.002);
  for (let i = 1; i < inside.length; i++) assert.ok(inside[i] > inside[i - 1], `dust not increasing at ${i}`);
});

test('ledger cyclic channels repeat every 7s', () => {
  for (const t of [0.4, 2.55, 3.7, 4.85, 6.5]) {
    const a = ledgerMotion(t);
    const b = ledgerMotion(t + 7);
    near(b.page, a.page);
    near(b.finger, a.finger);
    near(b.dust, a.dust);
    const c = ledgerMotion(t + 21);
    near(c.page, a.page);
    near(c.finger, a.finger);
    near(c.dust, a.dust);
    // rustle runs on its own 3.6s period, so it follows raw t, not ct.
    near(b.rustle, 0.5 + 0.5 * Math.sin((2 * Math.PI * (t + 7)) / 3.6));
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=6.
  const neg = ledgerMotion(-1);
  const pos = ledgerMotion(6);
  near(neg.page, pos.page);
  near(neg.finger, pos.finger);
  near(neg.dust, pos.dust);
  near(neg.rustle, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.6));
  near(ledgerMotion(-7).page, 0);
  near(ledgerMotion(-7).dust, -1);
});

test('ledger channels stay in bounds and continuous over three cycles (dust sentinel aside)', () => {
  let prev = ledgerMotion(0);
  for (let t = 0.002; t <= 21; t += 0.002) {
    const m = ledgerMotion(t);
    assert.ok(Number.isFinite(m.page), `page not finite at ${t}`);
    assert.ok(m.page >= 0 && m.page <= 1, `page ${m.page} at ${t}`);
    assert.ok(m.finger >= -1 && m.finger <= 1, `finger ${m.finger} at ${t}`);
    assert.ok(m.rustle >= 0 && m.rustle <= 1, `rustle ${m.rustle} at ${t}`);
    assert.ok(m.dust === -1 || (m.dust >= 0 && m.dust <= 1), `dust ${m.dust} at ${t}`);
    assert.ok(Math.abs(m.page - prev.page) <= 0.01, `page jump at ${t}`);
    assert.ok(Math.abs(m.finger - prev.finger) <= 0.01, `finger jump at ${t}`);
    assert.ok(Math.abs(m.rustle - prev.rustle) <= 0.01, `rustle jump at ${t}`);
    // Dust is a -1 sentinel outside its window, so only compare inside it.
    if (m.dust !== -1 && prev.dust !== -1) {
      assert.ok(Math.abs(m.dust - prev.dust) <= 0.01, `dust jump at ${t}`);
    }
    prev = m;
  }
});

// --- C6 Conduit Throat -----------------------------------------------------------

test('throat swallow pulses only on (4.2, 7.6), exact 0 outside', () => {
  const s = (t) => throatMotion(t).swallow;
  for (const t of [0, 2, 4.2, 7.6, 9, 10.99, 11, 15.2, 18.6, 22]) near(s(t), 0);
  near(s(5.1), 1); // plateau start
  near(s(5.5), 1);
  near(s(5.9), 1); // plateau end
  near(s(4.65), 0.5); // rise midpoint: (4.2 + 5.1) / 2
  near(s(6.75), 0.5); // fall midpoint: (5.9 + 7.6) / 2
  assert.ok(s(4.5) > 0 && s(4.5) < 1);
  assert.ok(s(7.0) > 0 && s(7.0) < 1);
  // The swallow repeats every cycle and wraps from negative t.
  near(s(5.5 + 11), 1);
  near(s(5.5 + 33), 1);
  near(s(-5.5), 1); // ct=5.5, on the plateau
  near(s(-6.35), 0.5); // ct=4.65, rise midpoint
  near(s(-6.8), 0); // ct=4.2, window edge
  near(s(-3.4), 0); // ct=7.6, window edge
  const samples = scan(s, 0, 33, 0.001);
  near(Math.max(...samples), 1, 1e-3);
  for (const v of samples) assert.ok(v >= 0 && v <= 1, `swallow ${v} out of [0, 1]`);
  for (const v of scan(s, 7.6, 15.2, 0.01)) near(v, 0); // quiet between swallows
});

test('throat uvula quivers on the 11s harmonics and repeats exactly every 11s', () => {
  const u = (t) => throatMotion(t).uvula;
  const expected = (ct) => {
    const sw = pulseExpected(ct, 4.2, 5.1, 5.9, 7.6);
    return clamp(
      Math.sin((6 * Math.PI * ct) / 11) * 0.65 + 0.35 * Math.sin((20 * Math.PI * ct) / 11) * sw,
      -1, 1,
    );
  };
  near(u(0), 0);
  near(u(11 / 12), 0.65); // first harmonic peak, throat not yet swallowing
  near(u(5.5), 0); // both harmonics cross zero mid-swallow
  for (const ct of [0.7, 2.9, 4.65, 5.5, 6.75, 9.3, 10.8]) {
    near(u(ct), expected(ct));
    // Strict 11.0s periodicity, however many cycles out, in either direction.
    near(u(ct + 11), u(ct));
    near(u(ct + 22), u(ct));
    near(u(ct + 110), u(ct));
    near(u(ct - 11), u(ct));
  }
  // Negative t wraps within the cycle: t=-1 is ct=10, t=-5.5 is ct=5.5.
  near(u(-1), expected(10));
  near(u(-5.5), 0);
  near(u(-1), u(10));
  const samples = scan(u, 0, 11, 0.001);
  assert.ok(Math.max(...samples) > 0.5, 'uvula scan reaches the sway peak');
  assert.ok(Math.min(...samples) < -0.5, 'uvula scan reaches the sway trough');
  for (const v of samples) assert.ok(v >= -1 && v <= 1, `uvula ${v} out of [-1, 1]`);
  // The quiver really moves: it is not a constant or a single sine.
  assert.ok(Math.abs(u(4.65) - u(5.5)) > 0.05, 'uvula quivers during the swallow');
});

test('throat breath follows its own 4.4s sine and half-flips over one 11s cycle', () => {
  const b = (t) => throatMotion(t).breath;
  near(b(0), 0.5);
  near(b(1.1), 1); // quarter period
  near(b(2.2), 0.5);
  near(b(3.3), 0);
  near(b(4.4), 0.5);
  for (const t of [0.3, 1.7, 5.1, -2.2]) near(b(t + 4.4), b(t));
  // 11.0s is 2.5 breath periods, so one cycle later the breath is inverted.
  for (const t of [0.3, 1.1, 2.9, -1.0]) near(b(t + 11), 1 - b(t));
  near(b(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 4.4));
  for (const v of scan(b, 0, 33, 0.005)) assert.ok(v >= 0 && v <= 1, `breath ${v} out of [0, 1]`);
});

test('throat drip is exact linear unwrapped travel, +396px per 11s cycle and strictly monotonic', () => {
  const d = (t) => throatMotion(t).drip;
  near(d(0), 0);
  near(d(1), 36);
  near(d(11), 396);
  near(d(22), 792);
  near(d(1100), 39600);
  near(d(-1), -36);
  near(d(-11), -396);
  for (const t of [0, 2.3, -3.1, 20]) {
    near(d(t + 11) - d(t), 396);
    near(d(t + 33) - d(t), 1188);
    near(d(t), t * 36);
  }
  const samples = scan(d, 0, 33, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `drip not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], 36 * 0.002, 1e-9);
  }
  const negSamples = scan(d, -33, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('throat cyclic channels repeat every 11s while drip keeps unwrapping', () => {
  for (const t of [0.4, 4.65, 5.5, 6.75, 10.5]) {
    const a = throatMotion(t);
    const b = throatMotion(t + 11);
    near(b.swallow, a.swallow);
    near(b.uvula, a.uvula);
    near(b.drip - a.drip, 396);
    const c = throatMotion(t + 33);
    near(c.swallow, a.swallow);
    near(c.uvula, a.uvula);
    near(c.drip - a.drip, 1188);
    // breath runs on its own 4.4s period: 11s later it is inverted, not repeated.
    near(b.breath, 1 - a.breath);
  }
  // Negative t wraps into the previous cycle: t=-1 is ct=10, one drip cycle lower.
  const neg = throatMotion(-1);
  const pos = throatMotion(10);
  near(neg.swallow, pos.swallow);
  near(neg.uvula, pos.uvula);
  near(neg.drip - pos.drip, -396);
  near(neg.breath, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 4.4));
  near(throatMotion(-11).drip, -396);
  near(throatMotion(-11).swallow, 0);
  near(throatMotion(-11).uvula, 0);
});

test('throat channels stay in bounds and continuous over three cycles', () => {
  let prev = throatMotion(0);
  for (let t = 0.002; t <= 33; t += 0.002) {
    const m = throatMotion(t);
    assert.ok(Number.isFinite(m.drip), `drip not finite at ${t}`);
    assert.ok(m.swallow >= 0 && m.swallow <= 1, `swallow ${m.swallow} at ${t}`);
    assert.ok(m.uvula >= -1 && m.uvula <= 1, `uvula ${m.uvula} at ${t}`);
    assert.ok(m.breath >= 0 && m.breath <= 1, `breath ${m.breath} at ${t}`);
    assert.ok(Math.abs(m.swallow - prev.swallow) <= 0.02, `swallow jump at ${t}`);
    assert.ok(Math.abs(m.uvula - prev.uvula) <= 0.02, `uvula jump at ${t}`);
    assert.ok(Math.abs(m.breath - prev.breath) <= 0.01, `breath jump at ${t}`);
    assert.ok(m.drip > prev.drip, `drip not increasing at ${t}`);
    prev = m;
  }
});

// --- cross-module negative-time safety -------------------------------------------------

test('negative t is finite, in bounds and unwrapped consistently in every module', () => {
  for (let t = -33; t <= 0; t += 0.05) {
    const r = railMotion(t);
    const l = ledgerMotion(t);
    const th = throatMotion(t);
    for (const v of [...Object.values(r), ...Object.values(l), ...Object.values(th)]) {
      assert.ok(Number.isFinite(v), `finite value ${v} at ${t}`);
    }
    assert.ok(r.swayA >= -1 && r.swayA <= 1, `swayA ${r.swayA} at ${t}`);
    assert.ok(r.swayB >= -1 && r.swayB <= 1, `swayB ${r.swayB} at ${t}`);
    assert.ok(r.click >= 0 && r.click <= 1, `click ${r.click} at ${t}`);
    assert.ok(l.page >= 0 && l.page <= 1, `page ${l.page} at ${t}`);
    assert.ok(l.finger >= -1 && l.finger <= 1, `finger ${l.finger} at ${t}`);
    assert.ok(l.rustle >= 0 && l.rustle <= 1, `rustle ${l.rustle} at ${t}`);
    assert.ok(l.dust === -1 || (l.dust >= 0 && l.dust <= 1), `dust ${l.dust} at ${t}`);
    assert.ok(th.swallow >= 0 && th.swallow <= 1, `swallow ${th.swallow} at ${t}`);
    assert.ok(th.uvula >= -1 && th.uvula <= 1, `uvula ${th.uvula} at ${t}`);
    assert.ok(th.breath >= 0 && th.breath <= 1, `breath ${th.breath} at ${t}`);
    // Unwrapped travels sit on their exact lines below zero too.
    near(th.drip, t * 36);
    assert.ok(r.chain <= 0, `chain ${r.chain} should not be positive at ${t}`); // t<=0, chain(0)=0
  }
  // Shifting negative t by whole cycles lands on the same cyclic pose.
  for (const t of [-2.425, -10.3]) {
    near(railMotion(t + 24).click, railMotion(t).click);
    near(railMotion(t + 24).chain - railMotion(t).chain, 360);
  }
  for (const t of [-3.7, -9.1]) {
    near(ledgerMotion(t + 21).page, ledgerMotion(t).page);
    near(ledgerMotion(t + 21).finger, ledgerMotion(t).finger);
    near(ledgerMotion(t + 21).dust, ledgerMotion(t).dust);
  }
  for (const t of [-5.5, -14.2]) {
    near(throatMotion(t + 33).swallow, throatMotion(t).swallow);
    near(throatMotion(t + 33).uvula, throatMotion(t).uvula);
    near(throatMotion(t + 33).drip - throatMotion(t).drip, 1188);
  }
});

// --- room level: SCENES.C4/C5/C6 bake/render under every presentation setting ----------------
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

test('C4/C5/C6 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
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
  // C4: top, middle and bottom of the tall hanging rail (480x1088).
  // C5: left, centre and right of the wide ledger stacks (1440x272).
  // C6: top and bottom of the conduit throat (480x544).
  const viewsById = {
    C4: [{ x: 0, y: 0 }, { x: 0, y: 544 }, { x: 0, y: 816 }],
    C5: [{ x: 0, y: 0 }, { x: 480, y: 0 }, { x: 960, y: 0 }],
    C6: [{ x: 0, y: 0 }, { x: 0, y: 272 }],
  };
  for (const id of ['C4', 'C5', 'C6']) {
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

// --- room level: pickups, doors, props and foes spawn cleanly in C4/C5/C6 ---------------------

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
      // (C4's two hanged), a whole-rect rock test trips on that 3px anchor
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

test('C4 Hanging Rail sim: plate + vessel pickups, ladder:C1 lever, cracked wall, doors and foes spawn cleanly', () => {
  const s = worksSim('C4');
  s.idle();
  assert.equal(s.run.roomId, 'C4');
  // The plate module up top (x 72, bottom 192) and the vessel at the foot
  // (x 56, bottom 1040), both untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [
      { item: 'module:plate', x: 72, bottom: 192, taken: false },
      { item: 'vessel', x: 56, bottom: 1040, taken: false },
    ],
    'C4 spawns its untaken plate module and vessel pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'C4 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C4 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C4 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C4 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'C4 has no lore');
  // The ladder:C1 lever near the foot, still off (it raises C1's ladder).
  assert.deepEqual(
    s.world.works.props.levers.map(l => ({ x: l.x, bottom: l.bottom, on: l.on, flag: l.flag, id: l.id })),
    [{ x: 408, bottom: 896, on: false, flag: 'ladder:C1', id: 'C4:25,55' }],
    'C4 spawns its ladder:C1 lever, off');
  assert.deepEqual(s.world.props.signs, [], 'C4 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'C4 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C4 gatesOpen spawns true');
  // The two-tile cracked X wall at col 4, rows 63-64, above the bottom floor.
  assert.deepEqual(
    s.world.level.cracked.map(w => ({ c: w.c, r: w.r, broken: w.broken })),
    [
      { c: 4, r: 63, broken: false },
      { c: 4, r: 64, broken: false },
    ],
    'C4 spawns its two-tile cracked wall, unbroken');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'C3', shutter: false },
      { to: 'C5', shutter: false },
      { to: 'C1', shutter: false },
    ],
    'C4 doors lead to C3, C5 and C1, none shuttered');
  // Foes: 3 eyes, 2 flayers, 2 hanged, 2 criers, 1 tracker, 1 carrier, 1 salvager.
  assertFoesSpawnCleanly(s, 'C4', {
    wk_eye: 3, wk_flayer: 2, wk_hanged: 2, wk_crier: 2,
    wk_tracker: 1, wk_carrier: 1, wk_salvager: 1,
  });
});

test('C5 Ledger Stacks sim: registry lore, doors and foes spawn cleanly, no pickups', () => {
  const s = worksSim('C5');
  s.idle();
  assert.equal(s.run.roomId, 'C5');
  assert.deepEqual(s.world.works.props.pickups, [], 'C5 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'C5 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C5 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'C5 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C5 has no hatch');
  assert.deepEqual(
    s.world.works.props.lore.map(l => ({ lore: l.lore, x: l.x, bottom: l.bottom })),
    [{ lore: 'registry', x: 328, bottom: 256 }],
    'C5 spawns its registry lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C5 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'C5 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'C5 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C5 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'C5 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'B8', shutter: false },
      { to: 'C4', shutter: false },
      { to: 'C7', shutter: false },
      { to: 'C6', shutter: false },
    ],
    'C5 doors lead to B8, C4, C7 and C6, none shuttered');
  // Foes: 1 tracker, 2 flayers, 2 eyes, 2 criers, 1 reaver, 1 choir, 1 salvager.
  assertFoesSpawnCleanly(s, 'C5', {
    wk_tracker: 1, wk_flayer: 2, wk_eye: 2, wk_crier: 2,
    wk_reaver: 1, wk_choir: 1, wk_salvager: 1,
  });
});

test('C6 Conduit Throat sim: haste pickup, conduit NPC, doors and foes spawn cleanly', () => {
  const s = worksSim('C6');
  s.idle();
  assert.equal(s.run.roomId, 'C6');
  // The haste module on the upper-left ledge (x 56, bottom 128), untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'module:haste', x: 56, bottom: 128, taken: false }],
    'C6 spawns its untaken haste module pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'C6 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'C6 has no rest lamp');
  assert.deepEqual(
    s.world.works.props.npcs.map(n => ({ npc: n.npc, x: n.x, bottom: n.bottom })),
    [{ npc: 'conduit', x: 408, bottom: 464 }],
    'C6 spawns the conduit NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'C6 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'C6 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'C6 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'C6 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'C6 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'C6 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'C6 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'C5', shutter: false },
      { to: 'C7', shutter: false },
      { to: 'C9', shutter: false },
    ],
    'C6 doors lead to C5, C7 and C9, none shuttered');
  // Foes: 1 eye, 3 trackers, 1 salvager, 1 carrier.
  assertFoesSpawnCleanly(s, 'C6', {
    wk_eye: 1, wk_tracker: 3, wk_salvager: 1, wk_carrier: 1,
  });
});
