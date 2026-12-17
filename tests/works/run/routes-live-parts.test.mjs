// Row 189 / R-ART-ACTORS-2: live-drawn ceiling chains, cables and threads now belong to the
// visible hurt body. The route bot's aim point must stay on a substantial body rect, not jump to
// the midpoint of a long 3 px suspension part whose rectangle has the larger area.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';
import { hurtBoxes, liveBoxesFor, pointInBoxes } from '../../../js/entities/hitboxes.js';
import { foeAimPoint } from '../../../tools/works/routes.mjs';

test('foeAimPoint aims at the visible body, not the long thin live ceiling part (row 189)', () => {
  const s = worksSim('ZF');
  for (const kind of ['wk_hanged', 'wk_carrier']) {
    const e = createEnemy({ kind, x: 400, bottom: FEET, dir: -1 });
    const live = liveBoxesFor(e, s.world, 'hurt');
    assert.ok(live.length > 0, `${kind}: live suspension part is a hurt shape`);
    const bigLive = live.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
    assert.ok(bigLive.h > 100 && bigLive.w <= 3, `${kind}: the ceiling part is long and thin (${bigLive.w}x${bigLive.h})`);
    const pt = foeAimPoint(e, s.world);
    assert.equal(pointInBoxes(hurtBoxes(e, s.world), pt.x, pt.y, 0), true, `${kind}: aim point lies inside the visible hurt body`);
    const body = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
    assert.ok(Math.hypot(pt.x - body.x, pt.y - body.y) < 24,
      `${kind}: aim point (${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) stays on the body near (${body.x}, ${body.y}), not the cable midpoint y=${(bigLive.y + bigLive.h / 2).toFixed(1)}`);
  }
});
