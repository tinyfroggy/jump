// Vertebrae rooms B7/B8 (Gear Teeth, Shutter Works) animation timing:
// pure tooth-mesh/escapement/clunk/sparks/grind and louvre-open/blink/pull/
// whoosh/pupil curves, bounds, continuity, exact unwrapped increments,
// the 0.75s-per-bank rolling stagger, wrapping and reduced motion.
// Appended at the end: room-level SCENES.B7/B8 render tests and worksSim
// spawn regressions, mirroring vertebrae-25.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearMotion } from '../../../js/works/art/astra/gears.js';
import { shutterMotion } from '../../../js/works/art/astra/shutters.js';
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

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// --- shared: fields, determinism, defaults ---------------------------------------------

test('each module returns exactly its pose fields, deterministically, with documented defaults', () => {
  assert.deepEqual(
    Object.keys(gearMotion(1.2)).sort(),
    ['angle', 'clunk', 'grind', 'sparks', 'subAngle'],
  );
  assert.deepEqual(
    Object.keys(shutterMotion(1.2, 3)).sort(),
    ['blink', 'open', 'pull', 'pupil', 'whoosh'],
  );
  // Pure functions: same input, same pose.
  assert.deepEqual(gearMotion(2.3), gearMotion(2.3));
  assert.deepEqual(shutterMotion(2.3, 4), shutterMotion(2.3, 4));
  // Defaults: gearMotion(t) is not reduced; shutterMotion(t) is bank 0, not reduced.
  assert.deepEqual(gearMotion(2.3), gearMotion(2.3, false));
  assert.deepEqual(shutterMotion(2.3), shutterMotion(2.3, 0));
  assert.deepEqual(shutterMotion(2.3), shutterMotion(2.3, 0, false));
  assert.deepEqual(shutterMotion(2.3, undefined), shutterMotion(2.3, 0));
  assert.deepEqual(shutterMotion(2.3, undefined, undefined), shutterMotion(2.3, 0, false));
});

test('gear reduced motion is the settled pose at every time, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -Infinity, -4, undefined, null]) {
    assert.deepEqual(
      gearMotion(t, true),
      { angle: 0, subAngle: 0, clunk: 0, sparks: -1, grind: 0.35 },
      `t=${t}`,
    );
  }
  for (const flag of [1, 'yes', {}, [], 0.5]) {
    assert.deepEqual(gearMotion(3.8, flag), gearMotion(3.8, true));
  }
  // Falsy flags give the live pose.
  for (const flag of [0, '', null, undefined, NaN, false]) {
    assert.deepEqual(gearMotion(3.8, flag), gearMotion(3.8, false), `flag=${flag}`);
  }
});

test('shutter reduced motion is the settled pose for every bank and time, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -Infinity, -4, undefined, null]) {
    for (const bank of [0, 1, 2, 3, 4, 5]) {
      assert.deepEqual(
        shutterMotion(t, bank, true),
        { open: 0.45, blink: 0, pull: 0, whoosh: -1, pupil: 0 },
        `bank ${bank} at t=${t}`,
      );
    }
  }
  for (const flag of [1, 'yes', {}, []]) {
    assert.deepEqual(shutterMotion(3.8, 2, flag), shutterMotion(3.8, 2, true));
  }
  for (const flag of [0, '', null, undefined, NaN, false]) {
    assert.deepEqual(shutterMotion(3.8, 2, flag), shutterMotion(3.8, 2, false), `flag=${flag}`);
  }
  // Default bank is bank 0, so its reduced pose is bank 0's.
  assert.deepEqual(shutterMotion(3.8, undefined, true), shutterMotion(3.8, 0, true));
});

test('non-finite t is treated as 0 in every module and bank', () => {
  for (const t of [NaN, Infinity, -Infinity, undefined, null]) {
    assert.deepEqual(gearMotion(t), gearMotion(0), `gear t=${t}`);
    for (let bank = 0; bank <= 5; bank++) {
      assert.deepEqual(shutterMotion(t, bank), shutterMotion(0, bank), `shutter bank ${bank} t=${t}`);
    }
  }
  for (const v of Object.values(gearMotion(NaN))) assert.ok(Number.isFinite(v), `finite value ${v}`);
  for (const v of Object.values(gearMotion(Infinity))) assert.ok(Number.isFinite(v), `finite value ${v}`);
  for (let bank = 0; bank <= 5; bank++) {
    for (const v of Object.values(shutterMotion(-Infinity, bank))) assert.ok(Number.isFinite(v), `finite value ${v}`);
  }
  // The t=0 poses themselves, pinned exactly.
  const g0 = gearMotion(0);
  near(g0.angle, 0);
  near(g0.subAngle, 0);
  near(g0.clunk, 0);
  near(g0.sparks, -1);
  near(g0.grind, 0.5);
});

test('shutter bank is clamped/normalized to an integer in 0..5 (non-finite -> 0)', () => {
  for (const t of [0, 1.3, 7.9, -2.2]) {
    assert.deepEqual(shutterMotion(t, 99), shutterMotion(t, 5));
    assert.deepEqual(shutterMotion(t, 6), shutterMotion(t, 5));
    assert.deepEqual(shutterMotion(t, -3), shutterMotion(t, 0));
    assert.deepEqual(shutterMotion(t, NaN), shutterMotion(t, 0));
    assert.deepEqual(shutterMotion(t, Infinity), shutterMotion(t, 0)); // non-finite -> 0, not clamped up
    assert.deepEqual(shutterMotion(t, -Infinity), shutterMotion(t, 0));
    assert.deepEqual(shutterMotion(t, null), shutterMotion(t, 0));
    assert.deepEqual(shutterMotion(t, undefined), shutterMotion(t, 0));
    // Fractions truncate towards zero before clamping.
    assert.deepEqual(shutterMotion(t, 2.9), shutterMotion(t, 2));
    assert.deepEqual(shutterMotion(t, 5.99), shutterMotion(t, 5));
    assert.deepEqual(shutterMotion(t, 0.9), shutterMotion(t, 0));
    assert.deepEqual(shutterMotion(t, -0.5), shutterMotion(t, 0));
    assert.deepEqual(shutterMotion(t, -1.9), shutterMotion(t, 0));
  }
});

// --- B7 Gear Teeth ---------------------------------------------------------------------

const TOOTH_STEP = Math.PI / 13; // exact main advance per 1.5s cycle
const SUB_STEP = Math.PI / 8; // exact escapement advance per 0.375s tick

test('gear angle advances smoothly on [0, 0.36], then holds locked on the tooth detent', () => {
  const a = (t) => gearMotion(t).angle;
  near(a(0), 0);
  near(a(0.18), 0.5 * TOOTH_STEP); // halfway up the smoothstep advance
  near(a(0.36), TOOTH_STEP); // advance complete
  // Detent hold: exactly flat at (k+1) steps throughout [0.36, 1.5] of cycle k.
  for (const k of [-2, -1, 0, 1, 2, 3]) {
    for (const ct of [0.36, 0.5, 0.9, 1.49]) {
      near(a(k * 1.5 + ct), (k + 1) * TOOTH_STEP, 1e-12);
    }
  }
  // Exact formula spot checks inside the advance window.
  for (const [k, ct] of [[0, 0.1], [1, 0.27], [-1, 0.2], [3, 0.33]]) {
    near(a(k * 1.5 + ct), (k + smooth01(ct / 0.36)) * TOOTH_STEP);
  }
  // Rise is monotonic on the advance, and truly moving there.
  const rise = scan(a, 0, 0.36, 0.005);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] > rise[i - 1], `angle rising at ${i}`);
  // ...and exactly still on the detent (no drift at all).
  const hold = scan((t) => a(t), 0.36, 1.5, 0.01);
  for (const v of hold) near(v, TOOTH_STEP, 1e-12);
});

test('gear angle advances by exactly +PI/13 per 1.5s cycle, across signed time', () => {
  const a = (t) => gearMotion(t).angle;
  for (const t of [0, 0.18, 0.36, 1.2, -0.7, -1.32, 4.4]) {
    near(a(t + 1.5) - a(t), TOOTH_STEP);
    near(a(t + 3) - a(t), 2 * TOOTH_STEP);
    near(a(t + 4.5) - a(t), 3 * TOOTH_STEP);
  }
  // 26 teeth = one full turn every 39s.
  near(a(39), 2 * Math.PI);
  near(a(39) - a(0), 2 * Math.PI);
  near(a(38.5), 2 * Math.PI); // last detent of the turn: cycle 25 held
  near(a(37.5 + 0.36), 26 * TOOTH_STEP, 1e-12);
  // Three full cycles from zero, and three cycles back into negative time.
  near(a(4.5), 3 * TOOTH_STEP);
  near(a(-1.5), -TOOTH_STEP);
  near(a(-4.5), -3 * TOOTH_STEP);
  near(a(-1.32), -0.5 * TOOTH_STEP); // ct=0.18 of cycle -1: halfway up
  near(a(-1.14), 0); // ct=0.36 of cycle -1: detent reached, back at zero
  near(a(-0.01), 0); // ct=1.49 of cycle -1: still held at zero
});

test('gear subAngle ticks 4x faster: +PI/8 per 0.375s, smooth on [0, 0.14], locked after', () => {
  const s = (t) => gearMotion(t).subAngle;
  near(s(0), 0);
  near(s(0.07), 0.5 * SUB_STEP); // halfway up the tick advance
  near(s(0.14), SUB_STEP); // tick complete
  // Locked hold: exactly flat at (m+1) steps throughout [0.14, 0.375] of tick m.
  for (const m of [-4, -1, 0, 1, 3, 8]) {
    for (const ct of [0.14, 0.2, 0.3, 0.374]) {
      near(s(m * 0.375 + ct), (m + 1) * SUB_STEP, 1e-12);
    }
  }
  // Exact formula spot checks inside the tick window.
  for (const [m, ct] of [[0, 0.05], [2, 0.1], [-1, 0.07], [5, 0.13]]) {
    near(s(m * 0.375 + ct), (m + smooth01(ct / 0.14)) * SUB_STEP);
  }
  // Exact unwrapped increments, including 4 ticks = PI/2 per 1.5s main cycle.
  for (const t of [0, 0.07, 0.5, -0.3, 2.9]) {
    near(s(t + 0.375) - s(t), SUB_STEP);
    near(s(t + 1.5) - s(t), Math.PI / 2);
    near(s(t + 1.125) - s(t), 3 * SUB_STEP);
  }
  near(s(39), 104 * SUB_STEP); // 39s = 104 exact ticks
  near(s(-0.375), -SUB_STEP);
  near(s(-0.375 + 0.07), -0.5 * SUB_STEP);
  near(s(-0.235), 0); // ct=0.14 of tick -1: detent reached, back at zero
  // The sub gear really does tick 4x faster than the main gear.
  near(s(1.5), 4 * SUB_STEP);
  near(gearMotion(1.5).angle, TOOTH_STEP);
});

test('gear angle and subAngle are monotonic and continuous across signed time and joins', () => {
  // Three cycles either side of zero: never backwards, never jumping.
  const angles = scan((t) => gearMotion(t).angle, -4.5, 4.5, 0.005);
  for (let i = 1; i < angles.length; i++) {
    assert.ok(angles[i] >= angles[i - 1] - 1e-12, `angle went backwards at step ${i}`);
    assert.ok(angles[i] - angles[i - 1] <= 0.01, `angle jumped at step ${i}`);
  }
  const subs = scan((t) => gearMotion(t).subAngle, -4.5, 4.5, 0.005);
  for (let i = 1; i < subs.length; i++) {
    assert.ok(subs[i] >= subs[i - 1] - 1e-12, `subAngle went backwards at step ${i}`);
    assert.ok(subs[i] - subs[i - 1] <= 0.03, `subAngle jumped at step ${i}`);
  }
  // Continuous across every detent join and cycle boundary, signed time included.
  for (const join of [-1.5, 0, 0.36, 1.5, 1.86, 3, 4.5]) {
    assert.ok(
      Math.abs(gearMotion(join + 0.001).angle - gearMotion(join - 0.001).angle) <= 0.004,
      `angle jump at join ${join}`,
    );
  }
  for (const join of [-0.375, 0, 0.14, 0.375, 0.515, 1.5, 3]) {
    assert.ok(
      Math.abs(gearMotion(join + 0.001).subAngle - gearMotion(join - 0.001).subAngle) <= 0.01,
      `subAngle jump at join ${join}`,
    );
  }
  // Exactly flat stretches really are flat in signed time too.
  for (const v of scan((t) => gearMotion(t).angle, -1.14, 0, 0.01)) near(v, 0, 1e-12);
  for (const v of scan((t) => gearMotion(t - 0.375).subAngle, 0.14, 0.375, 0.01)) near(v, 0, 1e-12);
});

test('gear clunk is one sharp pulse on (0.30, 0.68) peaking at 1.0 at 0.38, exact 0 outside', () => {
  const c = (t) => gearMotion(t).clunk;
  near(c(0), 0);
  near(c(0.30), 0);
  near(c(0.38), 1); // peak
  near(c(0.40), 1); // plateau to 0.42
  near(c(0.42), 1);
  near(c(0.68), 0);
  near(c(0.29), 0);
  near(c(0.69), 0);
  near(c(1.0), 0);
  near(c(1.49), 0);
  // Midpoints of the smooth rise and fall are exactly 0.5.
  near(c(0.34), 0.5); // (0.30 + 0.38) / 2
  near(c(0.55), 0.5); // (0.42 + 0.68) / 2
  // Exact pulse formula spot checks.
  near(c(0.32), smooth01((0.32 - 0.30) / (0.38 - 0.30)));
  near(c(0.6), 1 - smooth01((0.6 - 0.42) / (0.68 - 0.42)));
  // Rise monotonic, fall monotonic, and the pulse repeats each cycle,
  // including into negative time.
  const rise = scan(c, 0.30, 0.38, 0.002);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] >= rise[i - 1], `clunk rising at ${i}`);
  const fall = scan(c, 0.42, 0.68, 0.002);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1], `clunk falling at ${i}`);
  for (const k of [-3, -1, 0, 1, 2, 5]) {
    near(c(k * 1.5 + 0.38), 1);
    near(c(k * 1.5 + 0.30), 0);
    near(c(k * 1.5 + 0.68), 0);
    near(c(k * 1.5 + 0.1), 0);
  }
  near(Math.max(...scan(c, 0, 1.5, 0.001)), 1, 1e-3);
  for (const v of scan(c, 0, 4.5, 0.005)) assert.ok(v >= 0 && v <= 1, `clunk ${v} out of [0, 1]`);
});

test('gear sparks ramp linearly on [0.34, 0.94] and are -1 outside', () => {
  const s = (t) => gearMotion(t).sparks;
  near(s(0.34), 0);
  near(s(0.64), 0.5); // halfway: (0.34 + 0.94) / 2 = 0.64
  near(s(0.94), 1);
  for (const t of [0, 0.33, 0.95, 1.2, 1.49]) near(s(t), -1);
  // Exact linear formula inside the window.
  for (const t of [0.4, 0.5, 0.8, 0.9]) near(s(t), (t - 0.34) / (0.94 - 0.34));
  const ramp = scan(s, 0.34, 0.94, 0.005);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `sparks backwards at ${i}`);
  for (const v of ramp) assert.ok(v >= 0 && v <= 1, `sparks ${v} out of [0, 1]`);
  // Exact ramp edges still land on the ramp in later and earlier cycles.
  for (const base of [0, 1.5, 3, 15, -1.5, -3]) {
    near(s(base + 0.34), 0);
    near(s(base + 0.64), 0.5);
    near(s(base + 0.94), 1);
    near(s(base + 0.33), -1);
    near(s(base + 0.95), -1);
  }
});

test('gear grind shimmers on its own independent 2.2s period, not the 1.5s mesh cycle', () => {
  const g = (t) => gearMotion(t).grind;
  near(g(0), 0.5);
  near(g(0.55), 1); // quarter of the 2.2s period
  near(g(1.1), 0.5);
  near(g(1.65), 0); // trough
  near(g(2.2), 0.5);
  near(g(2.75), 1);
  for (const t of [0.3, 1.7, 5.1, -2.2]) near(g(t + 2.2), g(t));
  // Exact formula, signed time included.
  for (const t of [0.4, 1.9, -1.3, 7.7]) {
    near(g(t), 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 2.2));
  }
  // One tooth cycle later the grind has NOT repeated (1.5 is no multiple of
  // 2.2); both repeat together after 33s (22 mesh cycles = 15 grind periods).
  assert.ok(Math.abs(g(1.5) - g(0)) > 0.1);
  near(g(1.5), 0.5 + 0.5 * Math.sin((2 * Math.PI * 1.5) / 2.2));
  near(g(33), g(0));
  for (const v of scan(g, -4.4, 4.4, 0.01)) assert.ok(v >= 0 && v <= 1, `grind ${v} out of [0, 1]`);
});

test('gear cyclic channels repeat every 1.5s while angle and subAngle keep unwrapping', () => {
  for (const t of [0.1, 0.38, 0.64, 1.2, -0.9]) {
    const a = gearMotion(t);
    const b = gearMotion(t + 1.5);
    near(b.clunk, a.clunk);
    near(b.sparks, a.sparks);
    near(b.angle - a.angle, TOOTH_STEP);
    near(b.subAngle - a.subAngle, Math.PI / 2);
    const c = gearMotion(t + 3);
    near(c.clunk, a.clunk);
    near(c.sparks, a.sparks);
    near(c.angle - a.angle, 2 * TOOTH_STEP);
  }
  // Negative t wraps into the previous cycle: t=-0.1 is ct=1.4 (detent held,
  // no clunk, no sparks) with both angles one cycle lower than t=1.4.
  const neg = gearMotion(-0.1);
  const pos = gearMotion(1.4);
  near(neg.angle - pos.angle, -TOOTH_STEP);
  near(neg.subAngle - pos.subAngle, -Math.PI / 2);
  near(neg.clunk, pos.clunk);
  near(neg.sparks, pos.sparks);
  near(neg.clunk, 0);
  near(neg.sparks, -1);
  // Mid-clunk in negative time: t=-1.12 is ct=0.38 of cycle -1.
  near(gearMotion(-1.12).clunk, 1);
  near(gearMotion(-1.12).angle, 0); // (-1 + 1) steps: detent of cycle -1 is zero
});

test('gear channels stay in bounds and continuous over signed cycles', () => {
  let prev = gearMotion(-4.5);
  for (let t = -4.498; t <= 4.5; t += 0.002) {
    const m = gearMotion(t);
    assert.ok(Number.isFinite(m.angle), `angle not finite at ${t}`);
    assert.ok(Number.isFinite(m.subAngle), `subAngle not finite at ${t}`);
    assert.ok(m.clunk >= 0 && m.clunk <= 1, `clunk ${m.clunk} at ${t}`);
    assert.ok(m.sparks === -1 || (m.sparks >= 0 && m.sparks <= 1), `sparks ${m.sparks} at ${t}`);
    assert.ok(m.grind >= 0 && m.grind <= 1, `grind ${m.grind} at ${t}`);
    assert.ok(m.angle >= prev.angle - 1e-12, `angle backwards at ${t}`);
    assert.ok(m.subAngle >= prev.subAngle - 1e-12, `subAngle backwards at ${t}`);
    assert.ok(Math.abs(m.angle - prev.angle) <= 0.01, `angle jump at ${t}`);
    assert.ok(Math.abs(m.subAngle - prev.subAngle) <= 0.02, `subAngle jump at ${t}`);
    assert.ok(Math.abs(m.clunk - prev.clunk) <= 0.05, `clunk jump at ${t}`);
    assert.ok(Math.abs(m.grind - prev.grind) <= 0.01, `grind jump at ${t}`);
    // Sparks is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- B8 Shutter Works ------------------------------------------------------------------

// Restated from the spec so tests can place a bank at an exact cycle time ct
// (and so a wrong phase or window fails loudly).
const ctOfBank = (t, bank) => (((t - bank * 0.75) % 6) + 6) % 6;
const atCt = (bank, ct) => shutterMotion(ct + bank * 0.75, bank);

test('shutter open is the louvre wave: smooth open, wide hold, slam shut, rest', () => {
  const o = (t) => shutterMotion(t, 0).open; // bank 0: t is ct directly
  near(o(0), 0);
  near(o(0.425), 0.5); // halfway up the smoothstep open (0.85 / 2)
  near(o(0.85), 1); // fully open
  near(o(1.6), 1); // held wide open
  near(o(2.35), 1); // hold ends, slam begins
  near(o(2.65), 0.5); // halfway down the slam: (2.35 + 2.95) / 2
  near(o(2.95), 0); // shut
  near(o(4), 0); // shut rest
  near(o(5.99), 0);
  // Exact formula spot checks in each segment.
  near(o(0.3), smooth01(0.3 / 0.85));
  near(o(0.7), smooth01(0.7 / 0.85));
  near(o(2.5), 1 - smooth01((2.5 - 2.35) / (2.95 - 2.35)));
  near(o(2.8), 1 - smooth01((2.8 - 2.35) / (2.95 - 2.35)));
  // Rise monotonic, hold exactly flat, fall monotonic, rest exactly zero.
  const rise = scan(o, 0, 0.85, 0.005);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] > rise[i - 1], `open rising at ${i}`);
  for (const v of scan(o, 0.85, 2.35, 0.01)) near(v, 1);
  const fall = scan(o, 2.35, 2.95, 0.005);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] < fall[i - 1], `open falling at ${i}`);
  for (const v of scan(o, 2.95, 6.0, 0.01)) near(v, 0);
  // The same wave at the same cycle times in every bank (via the stagger).
  for (let bank = 0; bank <= 5; bank++) {
    near(atCt(bank, 0.425).open, 0.5);
    near(atCt(bank, 1.6).open, 1);
    near(atCt(bank, 2.65).open, 0.5);
    near(atCt(bank, 4).open, 0);
  }
});

test('shutter blink is a wet eyelid pulse just before closure, exact 0 outside (1.85, 2.30)', () => {
  const b = (t) => shutterMotion(t, 0).blink;
  near(b(0), 0);
  near(b(1.85), 0);
  near(b(2.02), 1); // plateau begins
  near(b(2.06), 1);
  near(b(2.10), 1); // plateau ends
  near(b(2.30), 0);
  near(b(2.31), 0);
  near(b(0.5), 0);
  // Midpoints of the smooth rise and fall are exactly 0.5.
  near(b(1.935), 0.5); // (1.85 + 2.02) / 2
  near(b(2.20), 0.5); // (2.10 + 2.30) / 2
  // Exact pulse formula spot checks.
  near(b(1.9), smooth01((1.9 - 1.85) / (2.02 - 1.85)));
  near(b(2.25), 1 - smooth01((2.25 - 2.10) / (2.30 - 2.10)));
  const rise = scan(b, 1.85, 2.02, 0.002);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] >= rise[i - 1], `blink rising at ${i}`);
  const fall = scan(b, 2.10, 2.30, 0.002);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1], `blink falling at ${i}`);
  for (const v of scan(b, 0, 6, 0.005)) assert.ok(v >= 0 && v <= 1, `blink ${v} out of [0, 1]`);
  near(Math.max(...scan(b, 0, 6, 0.001)), 1, 1e-3);
  // The blink sits inside the wide-open hold: whenever it moves, open is 1.
  for (let t = 0; t <= 6; t += 0.005) {
    const m = shutterMotion(t, 0);
    if (m.blink > 0) near(m.open, 1);
  }
  // Same pulse in every bank at its staggered cycle time.
  for (let bank = 0; bank <= 5; bank++) {
    near(atCt(bank, 2.06).blink, 1);
    near(atCt(bank, 1.85).blink, 0);
    near(atCt(bank, 2.30).blink, 0);
  }
});

test('shutter pull is the tendon counterweight swing synced to the wave, clamped to [-1, 1]', () => {
  const p = (t) => shutterMotion(t, 0).pull;
  near(p(0), 0);
  near(p(1.5), 0.85); // theta = PI/2: 0.85 * 1 + 0.15 * sin(PI)
  near(p(3), 0);
  near(p(4.5), -0.85); // theta = 3PI/2
  near(p(0.75), 0.85 * Math.SQRT1_2 + 0.15); // theta = PI/4, 2*theta = PI/2
  // Exact formula, every bank, at its own cycle times.
  for (let bank = 0; bank <= 5; bank++) {
    for (const ct of [0, 0.4, 1.5, 2.9, 4.4, 5.8]) {
      const theta = (2 * Math.PI * ct) / 6;
      near(
        atCt(bank, ct).pull,
        clamp(Math.sin(theta) * 0.85 + 0.15 * Math.sin(2 * theta), -1, 1),
      );
    }
  }
  // Bounds over several cycles in every bank (the clamp can never be exceeded).
  for (let bank = 0; bank <= 5; bank++) {
    for (const v of scan((t) => shutterMotion(t, bank).pull, -6, 12, 0.01)) {
      assert.ok(v >= -1 && v <= 1, `pull ${v} out of [-1, 1] bank ${bank}`);
    }
  }
  // Period is the 6s wave cycle, per bank.
  for (let bank = 0; bank <= 5; bank++) {
    for (const t of [0.3, 2.2, 5.5]) near(shutterMotion(t + 6, bank).pull, shutterMotion(t, bank).pull);
  }
});

test('shutter whoosh ramps linearly on [0.65, 2.15] and is -1 outside', () => {
  const w = (t) => shutterMotion(t, 0).whoosh;
  near(w(0.65), 0);
  near(w(1.4), 0.5); // halfway: (0.65 + 2.15) / 2 = 1.4
  near(w(2.15), 1);
  for (const t of [0, 0.64, 2.16, 3, 5.99]) near(w(t), -1);
  // Exact linear formula inside the window.
  for (const t of [0.9, 1.2, 1.8, 2.0]) near(w(t), (t - 0.65) / (2.15 - 0.65));
  const ramp = scan(w, 0.65, 2.15, 0.005);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `whoosh backwards at ${i}`);
  for (const v of ramp) assert.ok(v >= 0 && v <= 1, `whoosh ${v} out of [0, 1]`);
  // The window rolls with its bank, edges intact in later cycles too.
  for (let bank = 0; bank <= 5; bank++) {
    const start = bank * 0.75 + 0.65;
    near(shutterMotion(start, bank).whoosh, 0);
    near(shutterMotion(start + 0.75, bank).whoosh, 0.5);
    near(shutterMotion(start + 1.5, bank).whoosh, 1);
    near(shutterMotion(start - 0.01, bank).whoosh, -1);
    near(shutterMotion(start + 1.51, bank).whoosh, -1);
    near(shutterMotion(start + 6, bank).whoosh, 0);
    near(shutterMotion(start + 12, bank).whoosh, 0);
  }
  // Exact ramp edges still land on the ramp two cycles later (bank 0 and 3).
  near(shutterMotion(0.65 + 12, 0).whoosh, 0);
  near(shutterMotion(2.15 + 12, 0).whoosh, 1);
  near(shutterMotion(3 * 0.75 + 0.65 + 6, 3).whoosh, 0);
});

test('shutter pupil drifts uneasily on its own 4.4s period with a 1.1s-per-bank offset', () => {
  const p0 = (t) => shutterMotion(t, 0).pupil;
  near(p0(0), 0);
  near(p0(1.1), 1); // quarter period
  near(p0(2.2), 0);
  near(p0(3.3), -1); // trough
  near(p0(4.4), 0);
  for (const t of [0.3, 1.7, -0.8]) near(p0(t + 4.4), p0(t));
  // Exact formula, every bank, signed time included.
  for (let bank = 0; bank <= 5; bank++) {
    for (const t of [0, 0.6, 2.3, -1.4, 7.9]) {
      near(
        shutterMotion(t, bank).pupil,
        Math.sin((2 * Math.PI * (t + bank * 1.1)) / 4.4),
      );
    }
    // Bank b's pupil is bank 0's pupil shifted by b * 1.1s.
    for (const t of [0, 0.7, 2.2]) {
      near(shutterMotion(t, bank).pupil, shutterMotion(t + bank * 1.1, 0).pupil);
    }
    // ...which is NOT the 0.75s wave stagger: one sample per bank separates them.
    if (bank > 0) {
      assert.ok(
        Math.abs(shutterMotion(0, bank).pupil - shutterMotion(bank * 0.75, 0).pupil) > 0.1,
        `pupil bank ${bank} must not follow the 0.75s stagger`,
      );
    }
  }
  // Each bank peaks at its own room time t = 1.1 - bank*1.1 (mod 4.4).
  for (let bank = 0; bank <= 5; bank++) {
    near(shutterMotion(1.1 - bank * 1.1, bank).pupil, 1);
  }
  for (let bank = 0; bank <= 5; bank++) {
    for (const v of scan((t) => shutterMotion(t, bank).pupil, -4.4, 8.8, 0.01)) {
      assert.ok(v >= -1 && v <= 1, `pupil ${v} out of [-1, 1] bank ${bank}`);
    }
  }
});

test('shutter wave rolls left-to-right: open, blink and whoosh stagger by exactly 0.75s per bank', () => {
  // Core channels: bank b at room time t equals bank b+1 at t - 0.75 (the
  // wave arrives one bank-step later), for every core channel.
  for (let bank = 0; bank <= 4; bank++) {
    for (const t of [0.2, 0.9, 1.4, 2.02, 2.65, 3.3, 5.1, -0.6]) {
      near(shutterMotion(t, bank + 1).open, shutterMotion(t - 0.75, bank).open);
      near(shutterMotion(t, bank + 1).blink, shutterMotion(t - 0.75, bank).blink);
      near(shutterMotion(t, bank + 1).pull, shutterMotion(t - 0.75, bank).pull);
      near(shutterMotion(t, bank + 1).whoosh, shutterMotion(t - 0.75, bank).whoosh);
    }
  }
  // Conversely: bank b at t + b*0.75 shows bank 0's pose at t.
  for (let bank = 0; bank <= 5; bank++) {
    for (const t of [0, 0.5, 1.4, 2.06, 2.65, 4.2, 5.8]) {
      const rolled = shutterMotion(t + bank * 0.75, bank);
      const base = shutterMotion(t, 0);
      near(rolled.open, base.open);
      near(rolled.blink, base.blink);
      near(rolled.pull, base.pull);
      near(rolled.whoosh, base.whoosh);
    }
  }
  // Concrete left-to-right order: bank b first reaches fully open at
  // 0.85 + b*0.75, strictly after the bank to its left.
  const fullOpenAt = [0.85, 1.6, 2.35, 3.1, 3.85, 4.6];
  for (let bank = 0; bank <= 5; bank++) {
    near(shutterMotion(fullOpenAt[bank], bank).open, 1);
    assert.ok(shutterMotion(fullOpenAt[bank] - 0.01, bank).open < 1, `bank ${bank} open early`);
    if (bank > 0) assert.ok(fullOpenAt[bank] > fullOpenAt[bank - 1]);
  }
  // At t=0.85 bank 0 is fully open while bank 1 is still just opening and
  // banks 2..5 are shut (their wave has not arrived yet this cycle).
  near(shutterMotion(0.85, 0).open, 1);
  const b1Early = shutterMotion(0.85, 1).open;
  assert.ok(b1Early > 0 && b1Early < 1, `bank 1 still opening at t=0.85, got ${b1Early}`);
  near(b1Early, smooth01(0.1 / 0.85));
  for (const bank of [2, 3, 4, 5]) near(shutterMotion(0.85, bank).open, 0);
  // Blink peaks march left-to-right too: at bank 0's peak time no other
  // bank is blinking; each bank peaks 0.75s after its left neighbour.
  const blinkPeakAt = [2.02, 2.77, 3.52, 4.27, 5.02, 5.77];
  for (let bank = 0; bank <= 5; bank++) {
    near(shutterMotion(blinkPeakAt[bank], bank).blink, 1);
    near(shutterMotion(blinkPeakAt[bank], bank).open, 1);
    for (let other = 0; other <= 5; other++) {
      if (other !== bank) near(shutterMotion(blinkPeakAt[bank], other).blink, 0);
    }
  }
});

test('shutter core channels repeat every 6s per bank and wrap cleanly from negative t', () => {
  for (let bank = 0; bank <= 5; bank++) {
    for (const t of [0.3, 1.4, 2.06, 2.9, 5.5, -1.1]) {
      const a = shutterMotion(t, bank);
      const b = shutterMotion(t + 6, bank);
      near(b.open, a.open);
      near(b.blink, a.blink);
      near(b.pull, a.pull);
      near(b.whoosh, a.whoosh);
      const c = shutterMotion(t + 12, bank);
      near(c.open, a.open);
      near(c.blink, a.blink);
      near(c.pull, a.pull);
      near(c.whoosh, a.whoosh);
      // One cycle earlier is the same core pose (negative wrap included).
      const d = shutterMotion(t - 6, bank);
      near(d.open, a.open);
      near(d.blink, a.blink);
      near(d.pull, a.pull);
      near(d.whoosh, a.whoosh);
    }
    // The pupil is not on the 6s cycle: it follows its own sine in t.
    near(
      shutterMotion(-1, bank).pupil,
      Math.sin((2 * Math.PI * (-1 + bank * 1.1)) / 4.4),
    );
  }
  // Bank 0 at t=-1 is ct=5: shut, no blink, no whoosh, pull at ct=5.
  const neg0 = shutterMotion(-1, 0);
  near(neg0.open, 0);
  near(neg0.blink, 0);
  near(neg0.whoosh, -1);
  const theta5 = (2 * Math.PI * 5) / 6;
  near(neg0.pull, clamp(Math.sin(theta5) * 0.85 + 0.15 * Math.sin(2 * theta5), -1, 1));
  // Verify the ct the pose was computed at: one cycle later is t=5, same core.
  near(shutterMotion(5, 0).pull, neg0.pull);
  // Bank 3 at t=0 is ct = 6 - 2.25 = 3.75: shut rest, pupil at its trough.
  const b3 = shutterMotion(0, 3);
  near(b3.open, 0);
  near(b3.blink, 0);
  near(b3.whoosh, -1);
  near(b3.pupil, -1); // sin(2*PI*3.3/4.4) = sin(3*PI/2)
  near(ctOfBank(0, 3), 3.75);
  // Exactly on a cycle boundary (t = bank phase) the bank is at ct=0: shut.
  for (let bank = 0; bank <= 5; bank++) {
    const m = shutterMotion(bank * 0.75, bank);
    near(m.open, 0);
    near(m.blink, 0);
    near(m.whoosh, -1);
    near(m.pull, 0);
  }
});

test('shutter channels stay in bounds and continuous over two cycles, every bank', () => {
  for (let bank = 0; bank <= 5; bank++) {
    let prev = shutterMotion(-6, bank);
    for (let t = -5.998; t <= 12; t += 0.002) {
      const m = shutterMotion(t, bank);
      assert.ok(m.open >= 0 && m.open <= 1, `open ${m.open} bank ${bank} at ${t}`);
      assert.ok(m.blink >= 0 && m.blink <= 1, `blink ${m.blink} bank ${bank} at ${t}`);
      assert.ok(m.pull >= -1 && m.pull <= 1, `pull ${m.pull} bank ${bank} at ${t}`);
      assert.ok(m.whoosh === -1 || (m.whoosh >= 0 && m.whoosh <= 1), `whoosh ${m.whoosh} bank ${bank} at ${t}`);
      assert.ok(m.pupil >= -1 && m.pupil <= 1, `pupil ${m.pupil} bank ${bank} at ${t}`);
      assert.ok(Math.abs(m.open - prev.open) <= 0.01, `open jump bank ${bank} at ${t}`);
      assert.ok(Math.abs(m.blink - prev.blink) <= 0.03, `blink jump bank ${bank} at ${t}`);
      assert.ok(Math.abs(m.pull - prev.pull) <= 0.01, `pull jump bank ${bank} at ${t}`);
      assert.ok(Math.abs(m.pupil - prev.pupil) <= 0.01, `pupil jump bank ${bank} at ${t}`);
      // Whoosh is a -1 sentinel outside its window, so it jumps at the edges
      // by design; inside the window it is an exact linear ramp.
      if (prev.whoosh >= 0 && m.whoosh >= 0) {
        assert.ok(Math.abs(m.whoosh - prev.whoosh) <= 0.002, `whoosh jump bank ${bank} at ${t}`);
      }
      prev = m;
    }
  }
});

// --- room level: SCENES.B7/B8 bake/render under every presentation setting ----------------
// Mirrors vertebrae-25.test.mjs: fake canvas/context counting fillRect and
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

test('B7/B8 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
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
  // B7: left, centre and right of the gear-teeth hall.
  // B8: left, centre and right of the shutter hall (incl. the B1 shutter).
  const viewsById = {
    B7: [{ x: 0, y: 0 }, { x: 960, y: 0 }, { x: 1920, y: 0 }],
    B8: [{ x: 0, y: 0 }, { x: 1440, y: 0 }, { x: 1920, y: 0 }],
  };
  for (const id of ['B7', 'B8']) {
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

// --- room level: pickups, doors, props and foes spawn cleanly in B7/B8 ---------------------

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
      // (B7's two and B8's four hanged), a whole-rect rock test trips on that
      // 3px anchor strip alone. The body below the strip, and the glyph tile
      // at its centre, must be clear.
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y + 3, e.w, e.h - 3), false,
        `${id} wk_hanged does not spawn inside rock below its 3px ceiling anchor`);
      assert.equal(s.world.level.isSolidTile(Math.floor((e.x + e.w / 2) / 16), Math.floor((e.y + e.h / 2) / 16)), false,
        `${id} wk_hanged centre tile is not rock`);
    } else {
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${id} ${e.kind} does not spawn inside rock`);
    }
  }
}

test('B7 Gear Teeth sim: edge module pickup, doors and foes spawn cleanly', () => {
  const s = worksSim('B7');
  s.idle();
  assert.equal(s.run.roomId, 'B7');
  // The edge module on the far-right ledge (x 2328, bottom 208), untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'module:edge', x: 2328, bottom: 208, taken: false }],
    'B7 spawns its untaken edge module pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'B7 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'B7 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'B7 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'B7 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'B7 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'B7 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'B7 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B7 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B7 gatesOpen spawns true');
  assert.deepEqual(s.world.level.cracked, [], 'B7 has no cracked walls');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'B4', shutter: false },
      { to: 'B8', shutter: false },
    ],
    'B7 doors lead to B4 and B8, neither shuttered');
  // Foes: 2 salvagers, 2 hanged, 2 eyes, 2 flayers, 3 trackers, 2 carriers, 1 mimic.
  assertFoesSpawnCleanly(s, 'B7', {
    wk_salvager: 2, wk_hanged: 2, wk_eye: 2, wk_flayer: 2,
    wk_tracker: 3, wk_carrier: 2, wk_mimic: 1,
  });
});

test('B8 Shutter Works sim: vessel pickup, shutter:B1 lever, cracked wall, doors and foes spawn cleanly', () => {
  const s = worksSim('B8');
  s.idle();
  assert.equal(s.run.roomId, 'B8');
  // The vessel behind the cracked X wall in Cell 4 (x 2232, bottom 256), untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'vessel', x: 2232, bottom: 256, taken: false }],
    'B8 spawns its untaken vessel pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'B8 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'B8 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'B8 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'B8 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'B8 has no lore');
  // The shutter:B1 lever by the colossal hand, still off.
  assert.deepEqual(
    s.world.works.props.levers.map(l => ({ x: l.x, bottom: l.bottom, on: l.on, flag: l.flag, id: l.id })),
    [{ x: 2088, bottom: 176, on: false, flag: 'shutter:B1', id: 'B8:130,10' }],
    'B8 spawns its shutter:B1 lever, off');
  assert.deepEqual(s.world.props.signs, [], 'B8 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B8 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B8 gatesOpen spawns true');
  // The X wall at col 141, rows 13-15, guarding the vessel ('o' at 139,15).
  assert.deepEqual(
    s.world.level.cracked.map(w => ({ c: w.c, r: w.r, broken: w.broken })),
    [
      { c: 141, r: 13, broken: false },
      { c: 141, r: 14, broken: false },
      { c: 141, r: 15, broken: false },
    ],
    'B8 spawns its three-tile cracked wall guarding the vessel, unbroken');
  assert.deepEqual(
    s.world.works.info.doors.map(d => ({ to: d.to, shutter: d.shutter })),
    [
      { to: 'B7', shutter: false },
      { to: 'B5', shutter: false },
      { to: 'B1', shutter: true },
      { to: 'C5', shutter: false },
    ],
    'B8 doors lead to B7, B5, B1 (shuttered) and C5');
  // The B1 shutter tiles (authored 'H' at col 149, rows 12-15) spawn as rock
  // until shutter:B1 is set.
  assert.equal(s.world.works.flags.has('shutter:B1'), false, 'B8 spawns with shutter:B1 unset');
  const grid = richGrid(s.world.level);
  for (let r = 12; r <= 15; r++) {
    assert.equal(grid.authored(149, r), 'H', `B8 shutter tile 149,${r} authored 'H'`);
    assert.equal(grid.kind(149, r), 'solid', `B8 shutter tile 149,${r} spawns solid rock`);
    assert.equal(grid.solid(149, r), true, `B8 shutter tile 149,${r} is solid while shut`);
  }
  // Foes: 2 trackers, 1 flayer, 4 hanged, 2 pistons, 1 crier, 2 salvagers, 1 eye, 1 censer.
  assertFoesSpawnCleanly(s, 'B8', {
    wk_tracker: 2, wk_flayer: 1, wk_hanged: 4, wk_piston: 2,
    wk_crier: 1, wk_salvager: 2, wk_eye: 1, wk_censer: 1,
  });
});
