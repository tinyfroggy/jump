// R-PLAY-6: requestIdleCallback with a timeout can fire with didTimeout:true on a busy page. The
// old warmSheetSlice broke after a single job in that case (and pumpCastWarm stopped after one
// pass), so the all-cast warm crawled at one frame job per 2 s timeout. A forced pass must now
// bake within a real-time budget (several jobs), and the pump falls back to short timer slices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as actors from '../../../js/works/art/actors.js';
import * as warm from '../../../js/works/run/run-warm.js';
import * as idle from '../../../js/core/idle-warm.js';

const { SHEETS, initActors, sheet, warmSheetSlice, sheetWarmed } = actors;

function withFakeClock(step, fn) {
  const desc = Object.getOwnPropertyDescriptor(performance, 'now');
  let now = 0;
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true });
  const clock = { tick: () => { now += step; }, peek: () => now };
  try { return fn(clock); } finally {
    if (desc) Object.defineProperty(performance, 'now', desc);
    else delete performance.now;
  }
}

test('R-PLAY-6: a forced (timed-out) idle slice advances several frame jobs within its budget', () => {
  initActors();
  const id = '__warm_slice_forced';
  let jobs = 0;
  let clock = null;
  sheet(id, { group: 'foe', states: { walk: 12 }, frame: () => { jobs++; clock.tick(); return {}; } });
  try {
    withFakeClock(2, c => {
      clock = c;
      // Each job costs 2 ms of fake time; a 5 ms budget should bake 3 jobs, not stop after 1.
      const done = warmSheetSlice(id, { didTimeout: true, timeRemaining: () => 0 }, 5);
      assert.equal(done, false, 'the sheet is not finished in one slice');
      assert.ok(jobs >= 2 && jobs <= 4, `forced slice baked ${jobs} jobs within the 5 ms budget`);
      assert.ok(clock.peek() >= 5, 'the time budget was reached');
      // A forced pass without an explicit budget still uses the default 8 ms slice.
      const before = jobs;
      warmSheetSlice(id, { didTimeout: true, timeRemaining: () => 0 });
      assert.ok(jobs - before >= 2, `forced default-budget slice baked ${jobs - before} more jobs`);
    });
  } finally { delete SHEETS[id]; }
});

test('NEW-r4-anim-b: warmSliceBudget explicit budget wins for a zero-remaining normal idle deadline', () => {
  // The helper comment must describe the real behaviour (an explicit budget applies to every
  // deadline, so a normal (!didTimeout) idle callback whose timeRemaining() is already 0 still
  // bakes up to it), not the old "no fixed budget" claim.
  const src = readFileSync(new URL('../../../js/core/idle-warm.js', import.meta.url), 'utf8');
  const comment = src.slice(0, src.indexOf('export function warmSliceBudget'));
  assert.match(comment, /explicit budget always wins/i, 'comment documents that an explicit budget always wins');
  assert.match(comment, /normal idle callback.*timeRemaining\(\) === 0/i, 'comment documents the zero-remaining normal idle case');
  assert.doesNotMatch(comment, /a normal idle deadline has no fixed budget and stops when timeRemaining runs out/, 'stale contradictory comment is gone');
  assert.equal(idle.warmSliceBudget({ didTimeout: false, timeRemaining: () => 0 }, 8), 8);
  assert.equal(idle.warmSliceBudget({ didTimeout: false, timeRemaining: () => 0 }, 5), 5);
  assert.equal(idle.warmSliceBudget({ didTimeout: true, timeRemaining: () => 0 }, 5), 5);
  // Without an explicit budget the default paths differ as documented.
  assert.equal(idle.warmSliceBudget({ didTimeout: false, timeRemaining: () => 0 }), Infinity);
  assert.equal(idle.warmSliceBudget({ didTimeout: true, timeRemaining: () => 0 }), idle.FORCED_SLICE_MS);
  const now = performance.now();
  assert.equal(idle.warmSliceSpent({ didTimeout: false, timeRemaining: () => 0 }, now, 8), false, 'explicit budget ignores timeRemaining=0');
  assert.equal(idle.warmSliceSpent({ didTimeout: false, timeRemaining: () => 0 }, now - 9, 8), true, 'explicit budget is spent after 8 ms');
  assert.equal(idle.warmSliceSpent({ didTimeout: false, timeRemaining: () => 0 }, now, Infinity), true, 'no budget uses timeRemaining');
});

test('NEW-r4-anim-b: a zero-remaining normal idle callback bakes up to the explicit 8 ms budget (fake clock)', () => {
  initActors();
  const id = '__warm_slice_zero_idle';
  let jobs = 0;
  let clock = null;
  sheet(id, { group: 'foe', states: { walk: 12 }, frame: () => { jobs++; clock.tick(); return {}; } });
  try {
    withFakeClock(2, c => {
      clock = c;
      // Each job costs 2 ms of fake time: with an explicit 8 ms budget the zero-remaining normal
      // idle callback advances several jobs (not just one).
      const done = warmSheetSlice(id, { didTimeout: false, timeRemaining: () => 0 }, 8);
      assert.equal(done, false, 'the sheet is not finished in one slice');
      assert.ok(jobs >= 2 && jobs <= 6, `zero-remaining idle slice baked ${jobs} jobs within 8 ms`);
      // Without an explicit budget the same deadline stops after one job (the default path).
      const before = jobs;
      const done2 = warmSheetSlice(id, { didTimeout: false, timeRemaining: () => 0 });
      assert.equal(done2, false);
      assert.equal(jobs - before, 1, 'no-budget idle deadline stops when timeRemaining is 0');
    });
  } finally { delete SHEETS[id]; }
});

test('R-PLAY-6: pumpCastWarm forced pass bakes several jobs and keeps going on a 16 ms timer', () => {
  initActors();
  const id = '__warm_slice_pump';
  let jobs = 0;
  sheet(id, { group: 'foe', states: { walk: 8 }, frame: () => { jobs++; clock.tick(); return {}; } });
  let clock = null;
  const idle = [];
  const timers = [];
  const prevIdle = globalThis.requestIdleCallback;
  const prevTimeout = globalThis.setTimeout;
  globalThis.requestIdleCallback = (cb, opts) => { idle.push({ cb, opts }); return idle.length; };
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    withFakeClock(2, c => {
      clock = c;
      warm.scheduleCastWarm([id], 0);
      assert.equal(idle.length, 1, 'one idle pass was scheduled');
      assert.equal(idle[0].opts && idle[0].opts.timeout, 2000, 'idle callback keeps its 2 s timeout');
      // The browser times out the idle callback under load: didTimeout true, no idle time.
      idle.shift().cb({ didTimeout: true, timeRemaining: () => 0 });
      assert.ok(jobs >= 2, `one forced idle pass baked ${jobs} jobs (old code stopped at 1)`);
      assert.equal(timers.length, 1, 'a second pass is scheduled on a short timer instead of waiting 2 s');
      assert.equal(timers[0].ms, 16, 'timer fallback slice is 16 ms');
      // Run the timer pass: it is another forced slice with its own budget and drains the sheet.
      timers.shift().fn();
      assert.equal(sheetWarmed(id), true, `sheet finished after ${jobs} jobs (done=${sheetWarmed(id)})`);
      assert.ok(jobs >= 4, `forced passes baked ${jobs} jobs total before the sheet finished`);
      assert.equal(timers.length, 0, 'no more timers once the queue is empty');
    });
  } finally {
    globalThis.setTimeout = prevTimeout;
    if (prevIdle === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevIdle;
    delete SHEETS[id];
  }
});

test('R-ANIM-obs: warmSheetSlice uses the shared idle-warm budget helpers (no duplicated deadline logic)', () => {
  const src = readFileSync(new URL('../../../js/works/art/actors.js', import.meta.url), 'utf8');
  const start = src.indexOf('export function warmSheetSlice');
  assert.ok(start >= 0, 'warmSheetSlice exists');
  const end = src.indexOf('\n}', start);
  assert.ok(end > start, 'warmSheetSlice has a body');
  const body = src.slice(start, end);
  assert.match(body, /\bwarmSliceBudget\s*\(\s*deadline\s*,\s*budgetMs\s*\)/, 'warmSheetSlice asks warmSliceBudget for its budget');
  assert.match(body, /\bwarmSliceSpent\s*\(\s*deadline\s*,\s*t0\s*,\s*budget\s*\)/, 'warmSheetSlice asks warmSliceSpent when a slice is spent');
  assert.doesNotMatch(body, /didTimeout|Number\.isFinite\s*\(\s*budgetMs/, 'warmSheetSlice does not duplicate the deadline budget rule');
  assert.equal(actors.warmSliceBudget, idle.warmSliceBudget, 'warmSliceBudget is the shared helper');
  assert.equal(actors.warmSliceSpent, idle.warmSliceSpent, 'warmSliceSpent is the shared helper');
});
