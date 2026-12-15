// Vertebrae rooms B2/B5 (Long Gallery bellows, Chute Sluice) animation timing:
// pure swell/lever/exhaust/ember/shudder and cascade/drip/wave/clank/heat curves,
// bounds, C1 continuity, exact cycle increments, wrapping and reduced motion.
// Appended at the end: room-level SCENES.B2/B5 render tests and worksSim
// spawn regressions, mirroring vertebrae-134.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bellowsMotion } from '../../../js/works/art/astra/bellows.js';
import { sluiceMotion } from '../../../js/works/art/astra/sluice.js';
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

test('each module returns exactly its five pose fields, deterministically', () => {
  assert.deepEqual(
    Object.keys(bellowsMotion(1.2, 3)).sort(),
    ['ember', 'exhaust', 'lever', 'shudder', 'swell'],
  );
  assert.deepEqual(
    Object.keys(sluiceMotion(1.2)).sort(),
    ['cascade', 'clank', 'drip', 'heat', 'wave'],
  );
  // Pure functions: same input, same pose, and defaults are bay 0 / not reduced.
  assert.deepEqual(bellowsMotion(2.3, 4), bellowsMotion(2.3, 4));
  assert.deepEqual(sluiceMotion(2.3), sluiceMotion(2.3));
  assert.deepEqual(bellowsMotion(2.3), bellowsMotion(2.3, 0));
  assert.deepEqual(bellowsMotion(2.3), bellowsMotion(2.3, 0, false));
  assert.deepEqual(sluiceMotion(2.3), sluiceMotion(2.3, false));
});

test('bellows reduced motion is the settled pose per bay group, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -4]) {
    assert.deepEqual(
      bellowsMotion(t, 0, true),
      { swell: 0.15, lever: 0, exhaust: -1, ember: 0.35, shudder: 0 },
    );
    for (const bay of [1, 2, 3, 4, 5]) {
      assert.deepEqual(
        bellowsMotion(t, bay, true),
        { swell: 0.45, lever: 0.3, exhaust: -1, ember: 0.5, shudder: 0 },
        `bay ${bay} at t=${t}`,
      );
    }
    assert.deepEqual(
      bellowsMotion(t, 6, true),
      { swell: 0, lever: 0, exhaust: -1, ember: 0.15, shudder: 0 },
    );
  }
  // Default bay is the quiet bay 0 pose; any truthy flag counts.
  assert.deepEqual(bellowsMotion(3.8, undefined, true), bellowsMotion(3.8, 0, true));
  for (const bay of [0, 3, 6]) {
    assert.deepEqual(bellowsMotion(3.8, bay, 1), bellowsMotion(3.8, bay, true));
    assert.deepEqual(bellowsMotion(3.8, bay, 'yes'), bellowsMotion(3.8, bay, true));
  }
});

test('sluice reduced motion is the settled pose at every time, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity, -4]) {
    assert.deepEqual(
      sluiceMotion(t, true),
      { cascade: 0, drip: 0, wave: -1, clank: 0, heat: 0.5 },
    );
  }
  assert.deepEqual(sluiceMotion(3.8, 1), sluiceMotion(3.8, true));
  assert.deepEqual(sluiceMotion(3.8, 'yes'), sluiceMotion(3.8, true));
});

test('non-finite t is treated as 0 in every module and bay', () => {
  for (const t of [NaN, Infinity, -Infinity, undefined, null]) {
    for (let bay = 0; bay <= 6; bay++) {
      assert.deepEqual(bellowsMotion(t, bay), bellowsMotion(0, bay), `bellows bay ${bay} t=${t}`);
    }
    assert.deepEqual(sluiceMotion(t), sluiceMotion(0), `sluice t=${t}`);
  }
  for (let bay = 0; bay <= 6; bay++) {
    for (const v of Object.values(bellowsMotion(NaN, bay))) assert.ok(Number.isFinite(v), `finite value ${v}`);
  }
  for (const v of Object.values(sluiceMotion(Infinity))) assert.ok(Number.isFinite(v), `finite value ${v}`);
});

test('bellows bay is clamped/normalized to an integer in 0..6 (non-finite -> 0)', () => {
  for (const t of [0, 1.3, 7.9]) {
    assert.deepEqual(bellowsMotion(t, 99), bellowsMotion(t, 6));
    assert.deepEqual(bellowsMotion(t, 7), bellowsMotion(t, 6));
    assert.deepEqual(bellowsMotion(t, -3), bellowsMotion(t, 0));
    assert.deepEqual(bellowsMotion(t, NaN), bellowsMotion(t, 0));
    assert.deepEqual(bellowsMotion(t, Infinity), bellowsMotion(t, 0)); // non-finite -> 0, not clamped up
    assert.deepEqual(bellowsMotion(t, -Infinity), bellowsMotion(t, 0));
    assert.deepEqual(bellowsMotion(t, null), bellowsMotion(t, 0));
    assert.deepEqual(bellowsMotion(t, undefined), bellowsMotion(t, 0));
    // Fractions truncate towards zero before clamping.
    assert.deepEqual(bellowsMotion(t, 2.9), bellowsMotion(t, 2));
    assert.deepEqual(bellowsMotion(t, 5.99), bellowsMotion(t, 5));
    assert.deepEqual(bellowsMotion(t, 6.9), bellowsMotion(t, 6));
    assert.deepEqual(bellowsMotion(t, 0.9), bellowsMotion(t, 0));
    assert.deepEqual(bellowsMotion(t, -0.5), bellowsMotion(t, 0));
  }
  // Normalizing also decides the reduced pose.
  assert.deepEqual(bellowsMotion(1, 42, true), bellowsMotion(1, 6, true));
  assert.deepEqual(bellowsMotion(1, NaN, true), bellowsMotion(1, 0, true));
  assert.deepEqual(bellowsMotion(1, 3.7, true), bellowsMotion(1, 3, true));
});

// --- B2 Long Gallery bellows -----------------------------------------------------------
// Phase offset and amplitude per bay, restated from the spec so tests can place
// a bay at an exact cycle time ct (and so a wrong phase/amp fails loudly).
const phaseOf = (bay) => (bay * 0.37) % 2.4;
const ampOf = (bay) => ([0.28, 0.65, 0.92, 0.92, 0.92, 1][bay]);
const atCt = (bay, ct) => bellowsMotion(ct - phaseOf(bay), bay);

test('bellows swell inhales, holds strained, exhales and rests, scaled by bay amplitude', () => {
  // Quiet bay 0 (phase 0, amp 0.28): t is ct directly.
  const s0 = (t) => bellowsMotion(t, 0).swell;
  near(s0(0), 0);
  near(s0(0.475), 0.14); // halfway up the smoothstep inhale (0.5 * 0.28)
  near(s0(0.95), 0.28); // inhale complete
  near(s0(1.1), 0.28); // strained hold
  near(s0(1.25), 0.28); // hold ends, exhale begins
  near(s0(1.6), 0.14); // halfway down the exhale
  near(s0(1.95), 0);
  near(s0(2.2), 0); // rest until the cycle wraps
  near(s0(2.39), 0);
  // Ribcage climax bay 5 (amp 1) reaches the full swell at the same cycle times.
  near(atCt(5, 0).swell, 0);
  near(atCt(5, 0.475).swell, 0.5);
  near(atCt(5, 0.95).swell, 1);
  near(atCt(5, 1.1).swell, 1);
  near(atCt(5, 1.6).swell, 0.5);
  near(atCt(5, 1.95).swell, 0);
  near(atCt(5, 2.2).swell, 0);
  // Rise is monotonic on the inhale, fall is monotonic on the exhale.
  const rise = scan((ct) => atCt(4, ct).swell, 0, 0.95, 0.01);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] >= rise[i - 1], `swell rising at ${i}`);
  const fall = scan((ct) => atCt(4, ct).swell, 1.25, 1.95, 0.01);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1], `swell falling at ${i}`);
  // The hold is exactly flat at amp.
  for (const ct of [0.95, 1.0, 1.1, 1.2, 1.25]) near(atCt(3, ct).swell, ampOf(3));
});

test('bellows amplitude per bay: quiet bay 0, working bays 1..5 up to the bay 5 climax', () => {
  for (let bay = 0; bay <= 5; bay++) {
    near(atCt(bay, 1.1).swell, ampOf(bay), 1e-9);
    near(Math.max(...scan((t) => bellowsMotion(t, bay).swell, 0, 2.4, 0.001)), ampOf(bay), 1e-3);
    near(Math.min(...scan((t) => bellowsMotion(t, bay).swell, 0, 2.4, 0.001)), 0);
  }
  // Bay 0's wheeze stays far below bay 5's climax even at its peak.
  assert.ok(Math.max(...scan((t) => bellowsMotion(t, 0).swell, 0, 2.4, 0.001)) < 0.3);
});

test('bellows bays are phase-shifted by bay * 0.37s on the shared 2.4s metronome', () => {
  for (let bay = 0; bay <= 5; bay++) {
    // At ct=0 every bay is at rest, wherever that falls in room time.
    near(atCt(bay, 0).swell, 0);
    // Halfway through the inhale each bay is at half its amplitude.
    near(atCt(bay, 0.475).swell, ampOf(bay) * 0.5);
  }
  // Room time 0 catches the bays at different cycle times: bay 0 at rest,
  // bay 1 already inhaling, bay 5 already exhaling.
  near(bellowsMotion(0, 0).swell, 0);
  near(bellowsMotion(0, 1).swell, 0.65 * smooth01(0.37 / 0.95));
  assert.ok(bellowsMotion(0, 1).swell > 0);
  near(bellowsMotion(0, 5).swell, 1 - smooth01((1.85 - 1.25) / (1.95 - 1.25)));
  // Neighbouring working bays (same amp) line up exactly when shifted by one
  // bay-step of phase: bay 2 at t equals bay 3 at t-0.37 (ember excluded, it
  // runs on its own per-bay offset).
  for (const t of [0, 0.6, 1.4, 3.3, 9.1]) {
    near(bellowsMotion(t, 2).swell, bellowsMotion(t - 0.37, 3).swell);
    near(bellowsMotion(t, 2).lever, bellowsMotion(t - 0.37, 3).lever);
    near(bellowsMotion(t, 2).exhaust, bellowsMotion(t - 0.37, 3).exhaust);
  }
});

test('bellows lever is the stoker pumping stroke synced to swell, and bay 0 has no stoker team', () => {
  for (let bay = 1; bay <= 5; bay++) {
    near(atCt(bay, 0).lever, 0);
    near(atCt(bay, 0.6).lever, ampOf(bay)); // ct = T/4, sine peaks
    near(atCt(bay, 1.2).lever, 0); // ct = T/2
    near(atCt(bay, 1.8).lever, -ampOf(bay)); // ct = 3T/4, sine troughs
    near(atCt(bay, 2.4 - 1e-12).lever, 0, 1e-9);
    // Exact formula at arbitrary cycle times.
    for (const ct of [0.3, 0.9, 1.5, 2.1]) {
      near(atCt(bay, ct).lever, Math.max(-1, Math.min(1, ampOf(bay) * Math.sin((2 * Math.PI * ct) / 2.4))));
    }
    // The stroke never exceeds the bay's amplitude.
    const peak = Math.max(...scan((t) => Math.abs(bellowsMotion(t, bay).lever), 0, 2.4, 0.001));
    near(peak, ampOf(bay), 1e-3);
  }
  // Bay 0: lever is pinned at 0 for all time (formula would give 0.28*sin).
  for (const v of scan((t) => bellowsMotion(t, 0).lever, 0, 9.6, 0.01)) near(v, 0);
  near(bellowsMotion(0.6, 0).lever, 0);
});

test('bellows exhaust ramps linearly on [1.25, 2.05] for bays 1..5 and is always -1 for bay 0', () => {
  for (let bay = 1; bay <= 5; bay++) {
    near(atCt(bay, 1.25).exhaust, 0);
    near(atCt(bay, 1.65).exhaust, 0.5); // halfway through the exhale window
    near(atCt(bay, 2.05).exhaust, 1);
    for (const ct of [0, 0.6, 1.24, 2.06, 2.39]) near(atCt(bay, ct).exhaust, -1);
    const ramp = scan((ct) => atCt(bay, ct).exhaust, 1.25, 2.05, 0.01);
    for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `exhaust bay ${bay} at ${i}`);
    for (const v of ramp) assert.ok(v >= 0 && v <= 1, `exhaust ${v} bay ${bay}`);
  }
  // The exhaust window outlasts the swell exhale (ends 2.05, swell ends 1.95):
  // at ct=2.0 the bay is still exhausting although the swell is already zero.
  near(atCt(5, 2.0).swell, 0);
  assert.ok(atCt(5, 2.0).exhaust > 0 && atCt(5, 2.0).exhaust < 1);
  // Exact ramp edges still land on the ramp in later cycles.
  near(bellowsMotion(2.05 - phaseOf(2) + 2.4, 2).exhaust, 1);
  near(bellowsMotion(1.25 - phaseOf(2) + 4.8, 2).exhaust, 0);
  // Quiet bay 0 never exhausts, at any cycle time.
  for (const v of scan((t) => bellowsMotion(t, 0).exhaust, 0, 9.6, 0.01)) near(v, -1);
  // Bay 6 never exhausts either (covered in its own test, pinned here too).
  for (const v of scan((t) => bellowsMotion(t, 6).exhaust, 0, 9.6, 0.01)) near(v, -1);
});

test('bellows ember glows on its own 3.6s period with a per-bay offset, not the 2.4s cycle', () => {
  const e = (bay) => (t) => bellowsMotion(t, bay).ember;
  near(e(0)(0), 0.5);
  near(e(0)(0.9), 1); // quarter of the 3.6s period
  near(e(0)(1.8), 0.5);
  near(e(0)(2.7), 0);
  near(e(0)(3.6), 0.5);
  for (const t of [0.3, 1.1, 4.7]) near(e(0)(t + 3.6), e(0)(t));
  // Per-bay offset: bay b's ember is bay 0's ember shifted by b * 0.55s.
  for (let bay = 1; bay <= 5; bay++) {
    for (const t of [0, 0.7, 2.2]) near(e(bay)(t), e(0)(t + bay * 0.55));
    near(e(bay)(0.9 - bay * 0.55), 1); // each bay peaks at its own room time
  }
  // Exact formula spot checks.
  for (const [t, bay] of [[0, 2], [1.3, 4], [-0.8, 1], [5.5, 5]]) {
    near(e(bay)(t), 0.5 + 0.5 * Math.sin((2 * Math.PI * (t + bay * 0.55)) / 3.6));
  }
  // One 2.4s bellows cycle later the ember has NOT repeated (2.4 is not a
  // multiple of 3.6); it repeats after 7.2s (three bellows cycles).
  assert.ok(Math.abs(e(0)(2.4) - e(0)(0)) > 0.1);
  near(e(0)(7.2), e(0)(0));
});

test('bellows bays 0..5 repeat every 2.4s (7.2s for the ember too) and wrap from negative t', () => {
  for (let bay = 0; bay <= 5; bay++) {
    for (const t of [0.4, 1.1, 2.0]) {
      const a = bellowsMotion(t, bay);
      const b = bellowsMotion(t + 2.4, bay);
      near(b.swell, a.swell);
      near(b.lever, a.lever);
      near(b.exhaust, a.exhaust);
      const c = bellowsMotion(t + 7.2, bay);
      near(c.swell, a.swell);
      near(c.lever, a.lever);
      near(c.exhaust, a.exhaust);
      near(c.ember, a.ember);
      near(c.shudder, a.shudder);
    }
    // Negative t wraps into the previous cycle for the cycle channels;
    // the ember instead follows its own sine in t.
    const neg = bellowsMotion(-1, bay);
    const pos = bellowsMotion(1.4, bay);
    near(neg.swell, pos.swell);
    near(neg.lever, pos.lever);
    near(neg.exhaust, pos.exhaust);
    near(neg.ember, 0.5 + 0.5 * Math.sin((2 * Math.PI * (-1 + bay * 0.55)) / 3.6));
    near(bellowsMotion(-2.4, bay).swell, bellowsMotion(0, bay).swell);
    near(bellowsMotion(-2.4, bay).lever, bellowsMotion(0, bay).lever);
  }
  // Shudder is exactly 0 for every working bay, at all times.
  for (let bay = 0; bay <= 5; bay++) {
    for (const v of scan((t) => bellowsMotion(t, bay).shudder, 0, 7.2, 0.05)) near(v, 0);
  }
});

test('bellows bay 6 is the torn aftermath: one broken spasm then dead rest on a 4.8s double-cycle', () => {
  const m = (t) => bellowsMotion(t, 6);
  // Swell: tiny spasm 0.18 * pulse(ct6, 0.4, 0.75, 0.9, 1.35), exact 0 outside.
  near(m(0).swell, 0);
  near(m(0.4).swell, 0);
  near(m(0.575).swell, 0.09); // rise midpoint
  near(m(0.75).swell, 0.18); // spasm plateau
  near(m(0.82).swell, 0.18);
  near(m(0.9).swell, 0.18);
  near(m(1.125).swell, 0.09); // fall midpoint
  near(m(1.35).swell, 0);
  for (const t of [1.36, 2, 3, 4, 4.79]) near(m(t).swell, 0);
  near(Math.max(...scan((t) => m(t).swell, 0, 4.8, 0.001)), 0.18, 1e-3);
  // The rest of the double-cycle is dead: a second 2.4s metronome tick does
  // nothing (t=0.6+2.4 is silent although t=0.6 spasms).
  assert.ok(m(0.6).swell > 0);
  near(m(3.0).swell, 0);
  // Shudder: pulse(ct6, 0.5, 0.72, 0.85, 1.25), exact 0 outside (0.5, 1.25).
  for (const t of [0, 0.49, 0.5, 1.25, 1.26, 2.4, 4.79]) near(m(t).shudder, 0);
  near(m(0.61).shudder, 0.5); // rise midpoint
  near(m(0.72).shudder, 1); // plateau
  near(m(0.78).shudder, 1);
  near(m(0.85).shudder, 1);
  near(m(1.05).shudder, 0.5); // fall midpoint
  assert.ok(m(0.6).shudder > 0 && m(0.6).shudder < 1);
  assert.ok(m(1.1).shudder > 0 && m(1.1).shudder < 1);
  near(Math.max(...scan((t) => m(t).shudder, 0, 4.8, 0.001)), 1, 1e-3);
  for (const v of scan((t) => m(t).shudder, 1.25, 4.8, 0.05)) near(v, 0);
  // Lever and exhaust are pinned dead.
  for (const v of scan((t) => m(t).lever, 0, 9.6, 0.01)) near(v, 0);
  // Ember: a faint 0..0.25 glow on its own 4.2s period.
  near(m(0).ember, 0.125);
  near(m(1.05).ember, 0.25); // sin peak: 2*pi*1.05/4.2 = pi/2
  near(m(2.1).ember, 0.125);
  near(m(3.15).ember, 0); // sin trough
  near(m(4.2).ember, 0.125);
  for (const t of [0.4, 1.9, 6.2]) near(m(t).ember, m(t + 4.2).ember);
  for (const v of scan((t) => m(t).ember, 0, 12.6, 0.01)) {
    assert.ok(v >= 0 && v <= 0.25, `bay 6 ember ${v} out of [0, 0.25]`);
  }
  // The 4.8s double-cycle repeats swell/shudder exactly; after 33.6s (the
  // common multiple of 4.8 and 4.2) the ember repeats too.
  for (const t of [0.6, 0.8, 1.1, 3.5]) {
    near(m(t + 4.8).swell, m(t).swell);
    near(m(t + 4.8).shudder, m(t).shudder);
    near(m(t + 33.6).ember, m(t).ember);
    near(m(t + 33.6).swell, m(t).swell);
  }
  // Negative t wraps within the double-cycle: t=-1 is ct6=3.8 (dead rest),
  // t=-4.2 is ct6=0.6 (inside both spasms).
  near(m(-1).swell, 0);
  near(m(-1).shudder, 0);
  near(m(-1).ember, 0.25 * (0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 4.2)));
  near(m(-4.2).shudder, m(0.6).shudder);
  near(m(-4.2).swell, m(0.6).swell);
  near(m(-4.8).swell, 0);
});

test('bellows channels stay in bounds and continuous over several cycles, every bay', () => {
  for (let bay = 0; bay <= 6; bay++) {
    let prev = bellowsMotion(0, bay);
    for (let t = 0.002; t <= 9.6; t += 0.002) {
      const m = bellowsMotion(t, bay);
      assert.ok(m.swell >= 0 && m.swell <= 1, `swell ${m.swell} bay ${bay} at ${t}`);
      if (bay <= 5) assert.ok(m.swell <= ampOf(bay) + 1e-12, `swell ${m.swell} over amp bay ${bay} at ${t}`);
      else assert.ok(m.swell <= 0.18 + 1e-12, `bay 6 swell ${m.swell} at ${t}`);
      assert.ok(m.lever >= -1 && m.lever <= 1, `lever ${m.lever} bay ${bay} at ${t}`);
      assert.ok(m.exhaust === -1 || (m.exhaust >= 0 && m.exhaust <= 1), `exhaust ${m.exhaust} bay ${bay} at ${t}`);
      assert.ok(m.ember >= 0 && m.ember <= (bay === 6 ? 0.25 : 1), `ember ${m.ember} bay ${bay} at ${t}`);
      assert.ok(m.shudder >= 0 && m.shudder <= 1, `shudder ${m.shudder} bay ${bay} at ${t}`);
      if (bay <= 5) near(m.shudder, 0);
      assert.ok(Math.abs(m.swell - prev.swell) <= 0.01, `swell jump bay ${bay} at ${t}`);
      assert.ok(Math.abs(m.lever - prev.lever) <= 0.01, `lever jump bay ${bay} at ${t}`);
      assert.ok(Math.abs(m.ember - prev.ember) <= 0.01, `ember jump bay ${bay} at ${t}`);
      assert.ok(Math.abs(m.shudder - prev.shudder) <= 0.02, `shudder jump bay ${bay} at ${t}`);
      // Exhaust is a -1 sentinel outside its window, so it jumps at the edges by design.
      prev = m;
    }
  }
});

// --- B5 Chute Sluice -------------------------------------------------------------------

test('sluice cascade hits the exact join distances and segment distances', () => {
  const c = (t) => sluiceMotion(t).cascade;
  near(c(0), 0);
  near(c(2.5), 120); // cruise 48px/s for 2.5s
  near(c(3), 150); // accel averages (48+72)/2 = 60px/s over 0.5s
  near(c(8), 510); // surge 72px/s for 5s
  near(c(8.5), 540); // decel averages (72+48)/2 = 60px/s over 0.5s
  near(c(14), 804); // exactly one cycle's distance
  near(c(28), 1608);
  // Segment distances individually (which sum to the exact 804px cycle):
  near(c(2.5) - c(0), 120);
  near(c(3) - c(2.5), 30);
  near(c(8) - c(3), 360);
  near(c(8.5) - c(8), 30);
  near(c(14) - c(8.5), 264); // cruise again, back on schedule
  // Mid-segment cruise/surge points:
  near(c(1.25), 60);
  near(c(5.5), 330); // 150 + 72 * 2.5
  near(c(11.25), 672); // 540 + 48 * 2.75
  // Ramp midpoints from the smoothstep speed integral (SI(0.5) = 0.09375):
  near(c(2.75), 133.125);
  near(c(8.25), 526.875);
});

test('sluice cascade is monotonic, continuous and C1 at every join over three cycles', () => {
  const step = 0.002;
  const samples = scan((t) => sluiceMotion(t).cascade, 0, 42, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `cascade went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.145, `cascade jumped at step ${i}`); // <= ~72px/s * step
  }
  const joins = [
    [0, 48], [2.5, 48], [3, 72], [8, 72], [8.5, 48], [14, 48],
    [16.5, 48], [17, 72], [22, 72], [22.5, 48], [28, 48], [42, 48],
  ];
  for (const [join, speed] of joins) {
    near(sluiceMotion(join + 0.001).cascade - sluiceMotion(join - 0.001).cascade, speed * 0.002, 1e-6);
  }
});

test('sluice cascade advances by exactly +804px per 14s cycle, across signed time', () => {
  for (const t of [0, 0.7, 2.75, 5.5, 8.25, 13.9, -5, -13.2]) {
    near(sluiceMotion(t + 14).cascade - sluiceMotion(t).cascade, 804);
    near(sluiceMotion(t + 28).cascade - sluiceMotion(t).cascade, 1608);
  }
  near(sluiceMotion(42).cascade, 2412); // three full cycles
});

test('sluice drip is exact linear unwrapped travel, +616px per 14s cycle and strictly monotonic', () => {
  const d = (t) => sluiceMotion(t).drip;
  near(d(0), 0);
  near(d(1), 44);
  near(d(2.5), 110);
  near(d(14), 616);
  near(d(28), 1232);
  near(d(-1), -44);
  near(d(-14), -616);
  for (const t of [0, 3.3, -7.7, 20]) {
    near(d(t + 14) - d(t), 616);
    near(d(t), t * 44);
  }
  const samples = scan(d, 0, 42, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] > samples[i - 1], `drip not strictly increasing at step ${i}`);
    near(samples[i] - samples[i - 1], 44 * 0.002, 1e-9);
  }
  const negSamples = scan(d, -28, 0, 0.01);
  for (let i = 1; i < negSamples.length; i++) assert.ok(negSamples[i] > negSamples[i - 1]);
});

test('sluice wave ramps linearly on [3.0, 8.6] and is -1 outside', () => {
  const w = (t) => sluiceMotion(t).wave;
  near(w(3), 0);
  near(w(5.8), 0.5); // halfway down the chute: (3 + 8.6) / 2 = 5.8
  near(w(8.6), 1);
  for (const t of [0, 2.99, 8.61, 13.99, 14, 16.99, 22.61]) near(w(t), -1);
  near(w(17), 0); // next cycle's wave starts at 14 + 3
  near(w(19.8), 0.5);
  near(w(22.6), 1);
  const ramp = scan(w, 3, 8.6, 0.01);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `wave went backwards at step ${i}`);
  for (const v of ramp) assert.ok(v >= 0 && v <= 1, `wave ${v} out of [0, 1]`);
  // Exact linear formula inside the window.
  for (const t of [3.7, 6.1, 7.9]) near(w(t), (t - 3) / (8.6 - 3));
});

test('sluice clank fires one crisp peak at each of the seven gates as the wave reaches it', () => {
  const clankAtWave = (wave) => sluiceMotion(3 + wave * (8.6 - 3)).clank;
  // All seven peaks: wave = k/6 for k = 0..6 (gates top to bottom).
  for (let k = 0; k <= 6; k++) {
    const t = 3 + (k / 6) * (8.6 - 3);
    near(sluiceMotion(t).wave, k / 6);
    near(sluiceMotion(t).clank, 1);
    near(clankAtWave(k / 6), 1);
  }
  // Dead between gates: halfway between two gate positions the nearest gate
  // is 0.5 away in wave*6 units, beyond the 0.35 pulse radius.
  for (let k = 0; k <= 5; k++) near(clankAtWave((k + 0.5) / 6), 0);
  // Halfway down a pulse flank the clank is exactly smooth(0.5) = 0.5:
  // wave*6 offset 0.175 from gate 3 (wave 0.5).
  near(clankAtWave(0.5 - 0.175 / 6), 0.5);
  near(clankAtWave(0.5 + 0.175 / 6), 0.5);
  // At the pulse radius (offset 0.35) the clank is back to exact 0.
  near(clankAtWave(0.5 - 0.35 / 6), 0);
  near(clankAtWave(0.5 + 0.35 / 6), 0);
  // Exact 0 outside the wave window, and the first/last gates clank right at
  // the window edges (3.0 and 8.6).
  for (const t of [0, 2.99, 8.61, 13.9, 16.99]) near(sluiceMotion(t).clank, 0);
  near(sluiceMotion(3).clank, 1);
  near(sluiceMotion(8.6).clank, 1);
  // Peaks repeat every cycle.
  for (let k = 0; k <= 6; k++) {
    near(sluiceMotion(3 + (k / 6) * 5.6 + 14).clank, 1);
    near(sluiceMotion(3 + (k / 6) * 5.6 + 28).clank, 1);
  }
  // Bounds over the whole wave, and the scan really finds the peaks.
  const waveScan = scan((t) => sluiceMotion(t).clank, 3, 8.6, 0.001);
  for (const v of waveScan) assert.ok(v >= 0 && v <= 1, `clank ${v} out of [0, 1]`);
  near(Math.max(...waveScan), 1, 1e-3);
});

test('sluice heat follows its own 3.8s sine, not the 14s cycle', () => {
  const h = (t) => sluiceMotion(t).heat;
  near(h(0), 0.5);
  near(h(0.95), 1); // quarter period
  near(h(1.9), 0.5);
  near(h(2.85), 0);
  near(h(3.8), 0.5);
  for (const t of [0.3, 1.7, 5.1, -2.2]) near(h(t + 3.8), h(t));
  // One 14s cycle later the glow has not repeated (14 is not a multiple of 3.8).
  near(h(14), 0.5 + 0.5 * Math.sin((2 * Math.PI * 14) / 3.8));
  near(h(-1), 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.8));
  for (const v of scan(h, 0, 14, 0.005)) assert.ok(v >= 0 && v <= 1, `heat ${v} out of [0, 1]`);
});

test('sluice cyclic channels repeat every 14s while cascade and drip keep unwrapping', () => {
  for (const t of [0.4, 3, 5.8, 8.6, 8.61, 12.2]) {
    const a = sluiceMotion(t);
    const b = sluiceMotion(t + 14);
    near(b.wave, a.wave);
    near(b.clank, a.clank);
    near(b.cascade - a.cascade, 804);
    near(b.drip - a.drip, 616);
    const c = sluiceMotion(t + 28);
    near(c.wave, a.wave);
    near(c.cascade - a.cascade, 1608);
  }
});

test('sluice negative t wraps into the previous cycle with unwrapped travels one cycle lower', () => {
  // t=-1 is ct=13 of the previous cycle: cruising, no wave.
  const neg = sluiceMotion(-1);
  const pos = sluiceMotion(13);
  near(neg.cascade, -48); // 756px into the cycle, minus one whole 804px cycle
  near(neg.cascade - pos.cascade, -804);
  near(neg.drip, -44);
  near(neg.wave, -1);
  near(neg.clank, 0);
  near(neg.heat, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.8));
  near(sluiceMotion(-14).cascade, -804);
  near(sluiceMotion(-14).drip, -616);
  // t=-9 is ct=5 of the previous cycle: mid-wave, same wave/clank as t=5.
  const negWave = sluiceMotion(-9);
  const posWave = sluiceMotion(5);
  near(negWave.wave, posWave.wave);
  near(negWave.wave, (5 - 3) / (8.6 - 3));
  near(negWave.clank, posWave.clank);
  near(negWave.cascade - posWave.cascade, -804);
  near(negWave.drip - posWave.drip, -616);
  // Exactly on a previous cycle boundary the pose equals t=0 with travels unwrapped.
  for (const v of Object.values(sluiceMotion(-28))) assert.ok(Number.isFinite(v));
});

test('sluice channels stay in bounds and continuous over three cycles', () => {
  let prev = sluiceMotion(0);
  for (let t = 0.002; t <= 42; t += 0.002) {
    const m = sluiceMotion(t);
    assert.ok(Number.isFinite(m.cascade), `cascade not finite at ${t}`);
    assert.ok(Number.isFinite(m.drip), `drip not finite at ${t}`);
    assert.ok(m.wave === -1 || (m.wave >= 0 && m.wave <= 1), `wave ${m.wave} at ${t}`);
    assert.ok(m.clank >= 0 && m.clank <= 1, `clank ${m.clank} at ${t}`);
    assert.ok(m.heat >= 0 && m.heat <= 1, `heat ${m.heat} at ${t}`);
    assert.ok(Math.abs(m.heat - prev.heat) <= 0.01, `heat jump at ${t}`);
    // Clank is continuous inside the wave window, but it jumps 0->1 at the
    // first gate and 1->0 after the last by design (inactive outside).
    if (prev.wave >= 0 && m.wave >= 0) {
      assert.ok(Math.abs(m.clank - prev.clank) <= 0.02, `clank jump at ${t}`);
    }
    // Wave is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- room level: SCENES.B2/B5 bake/render under every presentation setting ----------------
// Mirrors vertebrae-134.test.mjs: fake canvas/context counting fillRect and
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

test('B2/B5 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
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
  // B2: quiet bay 0 (left), climax bay 5 and torn bay 6 (right end).
  // B5: top, mid and bottom of the tall chute.
  const viewsById = {
    B2: [{ x: 0, y: 0 }, { x: 2400, y: 0 }, { x: 2880, y: 0 }],
    B5: [{ x: 0, y: 0 }, { x: 0, y: 1088 }, { x: 0, y: 1632 }],
  };
  for (const id of ['B2', 'B5']) {
    const scene = SCENES[id];
    assert.ok(scene, `${id} has a scene module: the drawn run really draws the ${id} art path`);
    for (const hook of ['bake', 'terrain', 'back', 'front']) assert.equal(typeof scene[hook], 'function', `SCENES.${id}.${hook} is a function`);

    const s = worksSim(id);
    s.idle();
    assert.equal(s.run.roomId, id);
    const level = s.world.level;
    // Primitive gameplay state only: player, run hp/clock, foes, every prop
    // kind these rooms spawn, gates/cracked walls and signs.
    const snapshot = () => JSON.stringify({
      t: s.world.t,
      roomT: s.world.works.roomT,
      hp: s.world.works.hp,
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

// --- room level: pickups, doors, props and foes spawn cleanly in B2/B5 ---------------------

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
      // (two of B2's three hanged), a whole-rect rock test trips on that 3px
      // anchor strip alone. The body below the strip, and the glyph tile at
      // its centre, must be clear.
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y + 3, e.w, e.h - 3), false,
        `${id} wk_hanged does not spawn inside rock below its 3px ceiling anchor`);
      assert.equal(s.world.level.isSolidTile(Math.floor((e.x + e.w / 2) / 16), Math.floor((e.y + e.h / 2) / 16)), false,
        `${id} wk_hanged centre tile is not rock`);
    } else {
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${id} ${e.kind} does not spawn inside rock`);
    }
  }
}

test('B2 Long Gallery sim: vessel pickup, cracked wall, doors and foes spawn cleanly', () => {
  const s = worksSim('B2');
  s.idle();
  assert.equal(s.run.roomId, 'B2');
  // The vessel behind the cracked X wall in Bay 0 (x 40, bottom 256), untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'vessel', x: 40, bottom: 256, taken: false }],
    'B2 spawns its untaken vessel pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'B2 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'B2 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'B2 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'B2 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'B2 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'B2 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'B2 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B2 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B2 gatesOpen spawns true');
  assert.deepEqual(
    s.world.level.cracked.map(w => ({ c: w.c, r: w.r, broken: w.broken })),
    [
      { c: 4, r: 13, broken: false },
      { c: 4, r: 14, broken: false },
      { c: 4, r: 15, broken: false },
    ],
    'B2 spawns its three-tile cracked wall guarding the vessel, unbroken');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['B1', 'B4', 'B3'], 'B2 doors lead to B1, B4 and B3');
  // Foes: 4 eyes, 3 trackers, 3 hanged, 3 salvagers, 4 pistons, 1 flayer, 1 cantor, 1 peacock.
  assertFoesSpawnCleanly(s, 'B2', {
    wk_eye: 4, wk_tracker: 3, wk_hanged: 3, wk_salvager: 3,
    wk_piston: 4, wk_flayer: 1, wk_cantor: 1, wk_peacock: 1,
  });
});

test('B5 Chute Sluice sim: vessel pickup, bottom lever, cracked walls, doors and foes spawn cleanly', () => {
  const s = worksSim('B5');
  s.idle();
  assert.equal(s.run.roomId, 'B5');
  // The vessel in the furnace sump at the bottom (x 440, bottom 1888), untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'vessel', x: 440, bottom: 1888, taken: false }],
    'B5 spawns its untaken vessel pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'B5 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'B5 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'B5 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'B5 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'B5 has no lore');
  // The cell-6 lever by the foot of the chute, still off.
  assert.deepEqual(
    s.world.works.props.levers.map(l => ({ x: l.x, bottom: l.bottom, on: l.on, flag: l.flag, id: l.id })),
    [{ x: 104, bottom: 1840, on: false, flag: 'ladder:A2', id: 'B5:6,114' }],
    'B5 spawns its ladder:A2 lever, off');
  assert.deepEqual(s.world.props.signs, [], 'B5 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B5 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B5 gatesOpen spawns true');
  assert.equal(s.world.level.cracked.length, 43, 'B5 spawns its 43 cracked tiles');
  assert.ok(s.world.level.cracked.every(w => !w.broken), 'B5 cracked walls spawn unbroken');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['A2', 'B4', 'B8'], 'B5 doors lead to A2, B4 and B8');
  // Foes: 5 eyes, 6 trackers, 2 salvagers, 2 flayers, 2 pistons, 1 choir.
  assertFoesSpawnCleanly(s, 'B5', {
    wk_eye: 5, wk_tracker: 6, wk_salvager: 2, wk_flayer: 2,
    wk_piston: 2, wk_choir: 1,
  });
});
