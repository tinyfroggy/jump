// The route bot (tools/works/routes.mjs) must be repeatable: the simulation draws from
// Math.random (foe timers, effects), so runRoute seeds it per run. Without that, the same
// route took different step counts run to run, and run-routes.mjs compared each frame-rate
// run against a 120 Hz run that had played out differently ("DIFFER" on a correct engine).
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS } from '../../../tools/works/routes.mjs';

// C-first up to C5>C7 (~8-13k steps): far enough in that unseeded runs no longer matched.
const GOALS = ROUTE_PLANS['C-first'].goals.slice(0, ROUTE_PLANS['C-first'].goals.indexOf('C5>C7') + 1);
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
