// NEW-t2-1 / row 156: after the built-in hurt rects were tightened to the visible body, the route
// bot's targeting was still measured from the small movement box at each foe's feet (centre and
// extent), so B1>B2 sat exactly on the 4-death cap. It now aims at and measures reach from the
// visible hurt body (the largest fitted hurt rect) instead of the stale movement-box centre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS, MAX_GOAL_DEATHS, foeAimPoint } from '../../../tools/works/routes.mjs';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';
import { hurtBoxes, pointInBoxes } from '../../../js/entities/hitboxes.js';

test('foeAimPoint: the route bot targets the visible hurt body, not the movement-box centre (NEW-t2-1, row 156)', () => {
  const s = worksSim('ZF');
  for (const kind of ['wk_salvager', 'wk_piston', 'wk_hanged', 'wk_eye', 'wk_tracker']) {
    const e = createEnemy({ kind, x: 400, bottom: FEET, dir: -1 });
    s.world.enemies = [e];
    const boxes = hurtBoxes(e, s.world);
    const pt = foeAimPoint(e, s.world);
    assert.ok(boxes.length > 0, `${kind} has hurt boxes`);
    assert.equal(pointInBoxes(boxes, pt.x, pt.y, 0), true,
      `${kind}: aim point (${pt.x}, ${pt.y}) lies inside the visible hurt body`);
  }
  // Tall ground foes keep a small movement box near their feet (the stale centre): its centre
  // sits outside the tight hurt body, while the visible-body aim point is up inside it.
  for (const kind of ['wk_salvager', 'wk_piston']) {
    const e = createEnemy({ kind, x: 400, bottom: FEET, dir: -1 });
    s.world.enemies = [e];
    const boxes = hurtBoxes(e, s.world);
    const pt = foeAimPoint(e, s.world);
    const mc = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
    assert.ok(Math.hypot(pt.x - mc.x, pt.y - mc.y) > 5, `${kind}: aim point differs from the movement-box centre`);
    if (kind === 'wk_salvager') assert.equal(pointInBoxes(boxes, mc.x, mc.y, 0), false,
      `${kind}: movement-box centre is outside the visible hurt body`);
  }
});

test('runRoute: B1>B2 keeps a two-death margin on B-first and skip-guns (NEW-t2-1, row 156)', async () => {
  for (const name of ['B-first', 'skip-guns']) {
    const G = ROUTE_PLANS[name].goals;
    const goals = G.slice(0, G.indexOf('B1>B2') + 1);
    const { trace } = await runRoute(goals, { fightBoss: null });
    assert.equal(trace.result, 'reached', `${name}: reached B1>B2 (${trace.result})`);
    assert.equal(trace.final.room, 'B2', `${name}: standing in B2 after B1>B2`);
    const goal = trace.goals.find(g => g.goal === 'B1>B2');
    assert.ok(goal && goal.deaths <= 2,
      `${name}: B1>B2 dies at most twice (deaths ${goal && goal.deaths}, cap ${MAX_GOAL_DEATHS})`);
    for (const g of trace.goals) assert.ok((g.deaths || 0) <= MAX_GOAL_DEATHS,
      `${name}: ${g.goal} stays within the per-goal cap (${g.deaths} deaths)`);
  }
});
