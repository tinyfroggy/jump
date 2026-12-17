// Sorting Floor (A2) animation timing: belt travel/stall/catch-up, jam jolt and
// bite, blink placement, gaze aiming, bounds, continuity and reduced motion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortingMotion, crossedSortingJam } from '../../../js/works/art/astra/sorting.js';
import { worksSim } from '../../support/works-kit.mjs';
import { TILE } from '../../support/harness.mjs';
import { setPlayRouter } from '../../../js/core/audio.js';

const EYE_X = 737;
const EYE_Y = 96;
const at = (t, x = EYE_X, y = EYE_Y, reduced) => sortingMotion(t, x, y, reduced);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

// Sample one channel over a time span at a fixed step.
const scan = (fn, from, to, step) => {
  const out = [];
  for (let t = from; t <= to + 1e-12; t += step) out.push(fn(t));
  return out;
};

test('returns exactly the six pose fields', () => {
  assert.deepEqual(Object.keys(at(1.2)).sort(), ['bite', 'blink', 'gazeX', 'gazeY', 'jolt', 'travel']);
});

test('reduced motion is the settled still pose at every time and player position', () => {
  for (const t of [0, 1, 2.5, 2.7, 5.8, 7, 20.3]) {
    for (const [x, y] of [[EYE_X, EYE_Y], [0, 0], [2000, -500]]) {
      assert.deepEqual(at(t, x, y, true), { travel: 0, jolt: 0, bite: 0, blink: 0, gazeX: 0, gazeY: 0 });
    }
  }
});

test('travel runs at 15px/s before the jam and is back on schedule after catch-up', () => {
  near(at(0).travel, 0);
  near(at(1).travel, 15);
  near(at(2).travel, 30);
  near(at(2.25).travel, 33.75);
  near(at(4).travel, 60); // stall deficit fully caught up by 4s...
  near(at(5).travel, 75);
  near(at(7).travel, 105); // ...and exactly one cycle's distance per cycle
  near(at(11).travel, 165);
  near(at(70).travel, 1050);
});

test('travel stalls flat at 2.5s, slows into it, and speeds up to catch up', () => {
  near(at(2.5).travel, at(3.0).travel); // no distance covered while stalled
  near(at(2.9).travel, at(2.5).travel);
  // Slowing into the stall covers less than running would have.
  assert.ok(at(2.5).travel - at(2.25).travel < 15 * 0.25);
  assert.ok(at(2.5).travel > at(2.25).travel);
  // Catch-up: 30px/s between 3.25s and 3.75s, faster than the 15px/s run.
  near(at(3.75).travel - at(3.25).travel, 15);
  // The stall repeats in the next cycle.
  near(at(9.5).travel, at(10).travel);
});

test('travel is monotonic and continuous within and across cycles', () => {
  const step = 0.002;
  const samples = scan((t) => at(t).travel, 0, 21, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `travel went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.07, `travel jumped at step ${i}`); // <= ~30px/s * step
  }
  near(at(7.001).travel - at(6.999).travel, 15 * 0.002, 1e-6); // no seam at the cycle boundary
});

test('jolt is a short damped recoil at the jam and zero elsewhere', () => {
  near(at(2.5).jolt, 0); // starts from rest at the stall
  assert.ok(at(2.6).jolt < -0.8, `first recoil ${at(2.6).jolt}`);
  // Damped: the swing back the other way is smaller than the first.
  const swings = scan((t) => at(t).jolt, 2.5, 3.4, 0.001);
  const first = Math.min(...swings);
  const back = Math.max(...swings.filter((_, i) => 2.5 + i * 0.001 > 2.7));
  assert.ok(first < -0.8);
  assert.ok(back > 0.1 && back < -first);
  for (const t of [0, 1, 2.25, 3.4, 4, 6.9, 7, 9.4, 10.4]) near(at(t).jolt, 0);
});

test('bite peaks through the jam with subtle secondary squeezes while conveying', () => {
  near(at(2.7).bite, 1);
  near(at(2.85).bite, 1);
  assert.ok(at(2.4).bite > 0 && at(2.4).bite < 1); // ramping into the jam bite
  assert.ok(at(3.2).bite > 0 && at(3.2).bite < 1); // easing off after it
  // Secondary contractions on the conveying stretches, well below jam level.
  assert.ok(at(0.95).bite >= 0.2 && at(0.95).bite < 0.5);
  assert.ok(at(5.45).bite >= 0.15 && at(5.45).bite < 0.5);
  near(at(0).bite, 0);
  near(at(6.5).bite, 0);
});

test('blink closes briefly once per cycle, away from the jam', () => {
  near(at(5.8).blink, 1, 1e-6);
  near(at(12.8).blink, 1, 1e-6); // same phase next cycle
  for (const t of scan((t) => t, 2.3, 3.2, 0.01)) near(at(t).blink, 0); // never during the jam
  // Exactly one blink window per cycle, and it is briefly open elsewhere.
  const inWindow = scan((t) => at(t).blink, 0, 7, 0.005).filter((v) => v > 0);
  assert.ok(inWindow.length > 0 && inWindow.length * 0.005 < 0.5);
  near(Math.max(...inWindow), 1, 1e-3);
});

test('cyclic channels repeat every 7s while travel keeps unwrapping', () => {
  for (const t of [0.4, 2.6, 2.9, 5.8, 6.4]) {
    const a = at(t);
    const b = at(t + 7);
    near(b.jolt, a.jolt);
    near(b.bite, a.bite);
    near(b.blink, a.blink);
    near(b.travel - a.travel, 105);
  }
});

test('gaze aims from the eye toward the player, limited near the centre', () => {
  assert.deepEqual([at(0, EYE_X, EYE_Y).gazeX, at(0, EYE_X, EYE_Y).gazeY], [0, 0]);
  near(at(0, EYE_X + 240, EYE_Y).gazeX, 1);
  near(at(0, EYE_X - 240, EYE_Y).gazeX, -1);
  near(at(0, EYE_X, EYE_Y + 240).gazeY, 1);
  near(at(0, EYE_X, EYE_Y - 240).gazeY, -1);
  near(at(0, EYE_X + 120, EYE_Y + 120).gazeX, 0.5);
  near(at(0, EYE_X + 120, EYE_Y + 120).gazeY, 0.5);
  // Near the eye the gaze moves only a little; far away it saturates at the limit.
  const slight = at(0, EYE_X + 20, EYE_Y - 20);
  assert.ok(slight.gazeX > 0 && slight.gazeX < 0.1);
  assert.ok(slight.gazeY < 0 && slight.gazeY > -0.1);
  const far = at(0, EYE_X + 5000, EYE_Y - 5000);
  assert.deepEqual([far.gazeX, far.gazeY], [1, -1]);
  assert.ok(at(0, 0, 500).gazeX < 0 && at(0, 0, 500).gazeY > 0); // signs follow the player
});

test('all channels stay in bounds and move continuously over three cycles', () => {
  const step = 0.002;
  let prev = at(0, 100, 300);
  for (let t = step; t <= 21; t += step) {
    const m = at(t, 100, 300);
    assert.ok(Math.abs(m.jolt) <= 1, `jolt ${m.jolt} at ${t}`);
    assert.ok(m.bite >= 0 && m.bite <= 1, `bite ${m.bite} at ${t}`);
    assert.ok(m.blink >= 0 && m.blink <= 1, `blink ${m.blink} at ${t}`);
    assert.ok(Math.abs(m.gazeX) <= 1 && Math.abs(m.gazeY) <= 1);
    assert.ok(Math.abs(m.jolt - prev.jolt) <= 0.06, `jolt jump at ${t}`);
    assert.ok(Math.abs(m.bite - prev.bite) <= 0.02, `bite jump at ${t}`);
    assert.ok(Math.abs(m.blink - prev.blink) <= 0.03, `blink jump at ${t}`);
    prev = m;
  }
});

test('jam crossing helper fires once at the stall in each cycle and nowhere else', () => {
  assert.equal(crossedSortingJam(2.4, 2.49), false);
  assert.equal(crossedSortingJam(2.49, 2.5), true, 'landing exactly on the jam counts');
  assert.equal(crossedSortingJam(2.5, 2.51), false, 'starting on the jam does not refire');
  assert.equal(crossedSortingJam(2.5, 2.5), false);
  assert.equal(crossedSortingJam(9.49, 9.5), true, 'second cycle, 7s later');
  assert.equal(crossedSortingJam(9.5, 16.49), false);
  assert.equal(crossedSortingJam(16.49, 16.5), true, 'third cycle');
  assert.equal(crossedSortingJam(3, 2), false, 'backwards steps never fire');
  assert.equal(crossedSortingJam(NaN, 3), false);
  assert.equal(crossedSortingJam(0, Infinity), false);
});

test('conveyor jam knock: A2 only, once per cycle at the stall, frozen by hitstop', () => {
  const seen = [];
  setPlayRouter((name, opts) => { seen.push([name, opts]); return true; });
  const knocks = () => seen.filter(([name, opts]) => name === 'dry' && opts && opts.ev === 'sorting-jam').length;
  try {
    const s = worksSim('A2');
    assert.equal(s.run.roomId, 'A2');
    // Stand on A2's bottom floor at the west end, clear of its salvager's platform. The
    // salvager's smart spit can now graze the hero's visible body from the platform across the
    // room; keep the hero invulnerable so this audio/clock test isolates the conveyor jam.
    s.place(2 * TILE + TILE / 2, 16 * TILE);
    s.p.invulnT = 999;
    s.step(240); // 2 s of active play: still short of the 2.5 s jam
    assert.equal(knocks(), 0, `silent before the jam (roomT ${s.run.roomT})`);
    const frozenT = s.run.roomT;
    s.world.hitstop = 1;
    s.step(60); // 0.5 s of hitstop: no active play, no clock, no knock
    assert.equal(s.run.roomT, frozenT, 'hitstop freezes the room clock');
    assert.equal(knocks(), 0);
    s.step(180); // the rest of the hitstop, then 1 s of active play past the jam
    assert.equal(s.run.roomId, 'A2');
    assert.equal(knocks(), 1, `one knock at the jam (roomT ${s.run.roomT})`);
    s.step(840); // one more full 7 s cycle: the second jam, not a third
    assert.equal(s.run.roomId, 'A2');
    assert.equal(knocks(), 2, `one knock per cycle (roomT ${s.run.roomT})`);

    const other = worksSim('ZF');
    other.step(1200); // 10 s in another room crosses the same roomT marks
    assert.equal(other.run.roomId, 'ZF');
    assert.equal(knocks(), 2, 'silent outside A2');
  } finally {
    setPlayRouter(null);
  }
});
