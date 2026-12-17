// NEW-u1-1 / row 172: with the 100%-visible built-in hurt cover, a traversal family's dash slash
// can catch a visible foe the old sparse hurtboxes missed; the hitstop/knockback invalidated the
// recorded inputs, so the bot kept the family running and the routes lost their two-death margin.
// A non-pogo family that lands a slash hit now stops and re-plans from the landing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS } from '../../../tools/works/routes.mjs';

test('runRoute: all three routes keep every goal at or below two deaths (NEW-u1-1, row 172)', async () => {
  for (const name of ['skip-guns', 'B-first', 'C-first']) {
    const { trace } = await runRoute(ROUTE_PLANS[name].goals, { fightBoss: null });
    assert.equal(trace.result, 'reached', `${name}: reached C8 (${trace.result})`);
    assert.equal(trace.final.room, 'C8', `${name}: standing in C8`);
    assert.deepEqual(trace.skipped || [], [], `${name}: no goal skipped`);
    for (const g of trace.goals) assert.ok((g.deaths || 0) <= 2,
      `${name} ${g.goal}: uses ${g.deaths} deaths (target at most 2)`);
  }
});
