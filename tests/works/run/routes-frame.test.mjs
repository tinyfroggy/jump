// NEW-gameplay-1: the route bot decides once per drawn frame in frame-decided route runs, so
// every wait loop that counts yields must count simulated steps, not frames. Before the fix a
// 30 Hz or jittered frame run spent 4x too long in attack/settle waits, took extra hits in C5
// and died out at the C5>C7 goal. A frame-decided bot now reaches C7 through C5 (the goal the
// run-routes 30 Hz/jitter frame runs used to die on).
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS } from '../../../tools/works/routes.mjs';

const G = ROUTE_PLANS['C-first'].goals;
const GOALS = G.slice(0, G.indexOf('C5>C7') + 1);

test('runRoute: frame-decided 30 Hz input reaches C7 through C5>C7', async () => {
  const { trace } = await runRoute(GOALS, { fightBoss: null, frame: () => 1 / 30, decide: 'frame' });
  assert.equal(trace.result, 'reached', `30 Hz frame run reached (${trace.result})`);
  assert.equal(trace.final.room, 'C7', 'standing in C7');
  assert.ok(trace.final.hp > 0, 'alive');
});

test('runRoute: jittered 4-49 ms frame-decided input reaches C7 through C5>C7', async () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const { trace } = await runRoute(GOALS, { fightBoss: null, frame: () => 0.004 + rnd() * 0.045, decide: 'frame' });
  assert.equal(trace.result, 'reached', `jitter frame run reached (${trace.result})`);
  assert.equal(trace.final.room, 'C7', 'standing in C7');
  assert.ok(trace.final.hp > 0, 'alive');
});
