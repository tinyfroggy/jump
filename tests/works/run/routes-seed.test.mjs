// The route bot (tools/works/routes.mjs) must be repeatable: the simulation draws from
// Math.random (foe timers, effects), so runRoute seeds it per run. Without that, the same
// route took different step counts run to run, and run-routes.mjs compared each frame-rate
// run against a 120 Hz run that had played out differently ("DIFFER" on a correct engine).
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS } from '../../../tools/works/routes.mjs';

// C-first up to C4>C5 (~6-9k steps, hook taken): long enough that unseeded runs did not match.
const GOALS = ROUTE_PLANS['C-first'].goals.slice(0, ROUTE_PLANS['C-first'].goals.indexOf('C4>C5') + 1);
const fingerprint = trace => JSON.stringify({ result: trace.result, final: trace.final, steps: trace.steps, damage: trace.analytics && trace.analytics.damage });

test('runRoute: the same route twice plays out identically, and Math.random is handed back', async () => {
  const before = Math.random;
  const a = await runRoute(GOALS, { fightBoss: null });
  Math.random(); Math.random(); // anything drawn between runs must not leak into the next one
  const b = await runRoute(GOALS, { fightBoss: null });
  assert.equal(Math.random, before, 'Math.random is restored after the run');
  assert.equal(a.trace.result, 'reached', `the route reaches its goal (${a.trace.result})`);
  assert.equal(fingerprint(b.trace), fingerprint(a.trace));
});

// The trajectories the bot plans with come from tools/works/reach-capture.mjs captureAll: a fresh
// capture on a cold cache, or the cached file. Both must be the same data, and capturing must not
// draw from the caller's (seeded) Math.random. A cold capture used to return unrounded trajectories
// and eat the route's seeded numbers, so the route above played differently whenever the cache was
// missing (inside npm test the first run captured: 12160 steps, then 11043; a warm cache gave 9859).
test('captureAll: a cold capture equals the cached copy and leaves Math.random alone', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { captureAll } = await import('../../../tools/works/reach-capture.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'jump-traj-'));
  try {
    let draws = 0;
    const real = Math.random;
    const counting = () => { draws++; return real(); };
    Math.random = counting;
    let cold;
    try { cold = captureAll({ cacheDir: dir }); } finally { Math.random = real; }
    assert.equal(draws, 0, 'capturing draws nothing from the caller\'s Math.random');
    const warm = captureAll({ cacheDir: dir, log: m => assert.match(m, /cache hit/) });
    assert.equal(warm.length, cold.length);
    const key = t => JSON.stringify({ ...t, xs: Array.from(t.xs), ys: Array.from(t.ys) });
    for (let i = 0; i < cold.length; i++) assert.equal(key(warm[i]), key(cold[i]), `trajectory ${i} (${cold[i].name || ''})`);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// A goal the bot could not get back to (its detour ran out of moves) used to count as done, so
// run-routes printed "reached" for runs that ended rooms away from where the route said. Seeded
// C-first through C5>C7 dies in C5 and its detour never gets back: that must not read 'reached'.
test('runRoute: a goal whose detour runs out of moves is reported as skipped, never as reached', async () => {
  const G = ROUTE_PLANS['C-first'].goals, goals = G.slice(0, G.indexOf('C5>C7') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null });
  const done = trace.goals.filter(g => !g.skipped).map(g => g.goal);
  if (trace.result === 'reached') assert.equal(trace.final.room, 'C7', 'reached C5>C7 means standing in C7');
  for (const g of trace.goals) if (g.skipped) assert.ok(trace.skipped.includes(g.goal));
  assert.ok(done.length + (trace.skipped || []).length === trace.goals.length);
  if (trace.goals.at(-1)?.skipped) assert.match(trace.result, /^did not reach C5>C7/);
});
