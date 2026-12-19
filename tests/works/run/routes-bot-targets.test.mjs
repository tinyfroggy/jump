// Row 211 / R-DEVX-25: the route bot aims at the visible body (substantial hurt rect, not a
// long thin tail/rod strip; Carrier cable ignored) and never attacks the harmless Carrier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foeAimPoint, pickAimBox, botAttackTarget } from '../../../tools/works/routes.mjs';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';
import { hurtBoxes, liveBoxesFor, pointInBoxes } from '../../../js/entities/hitboxes.js';
import { livePartsOf } from '../../../js/entities/live-parts.js';

test('foeAimPoint: prefers a substantial body rect over a larger-area long thin strip (R-DEVX-25)', () => {
  const thinStrip = { x: 0, y: 0, w: 2, h: 300 };   // area 600, but only 2 px wide
  const body = { x: 50, y: 50, w: 20, h: 20 };       // area 400, compact body
  assert.equal(pickAimBox([thinStrip, body]), body, 'thin strip is ignored even with larger area');
  assert.deepEqual(foeAimPoint({ x: 0, y: 0, w: 8, h: 14 }, null, [thinStrip, body]), { x: 60, y: 60 },
    'aim point is the centre of the compact body rect');
  // When the foe has no compact part at all, fall back to the largest strip.
  const thinA = { x: 0, y: 0, w: 2, h: 100 }, thinB = { x: 10, y: 10, w: 1, h: 250 };
  assert.equal(pickAimBox([thinA, thinB]), thinB);
  assert.deepEqual(foeAimPoint({ x: 0, y: 0, w: 8, h: 14 }, null, [thinA, thinB]), { x: 10.5, y: 135 });
  // No hurt boxes -> the movement-box centre fallback.
  assert.deepEqual(foeAimPoint({ x: 10, y: 20, w: 8, h: 14 }, null, []), { x: 14, y: 27 });
});

test('foeAimPoint on a real foe with a live thin part keeps aiming inside a substantial body rect (R-DEVX-25)', () => {
  const s = worksSim('ZF');
  const e = createEnemy({ kind: 'wk_flayer', x: 400, bottom: FEET, dir: 1 });
  Object.assign(e, { state: 'lunge', animT: 0.3, vx: 200, vy: 0 });
  s.world.enemies = [e];
  const boxes = hurtBoxes(e, s.world);
  const solids = boxes.filter(b => b.w >= 4 && b.h >= 4);
  const thin = boxes.filter(b => b.w < 4 || b.h < 4);
  assert.ok(solids.length > 0 && thin.length > 0, 'foe has both compact body rects and thin tail rects');
  const expected = pickAimBox(boxes);
  const pt = foeAimPoint(e, s.world);
  assert.deepEqual(pt, { x: expected.x + expected.w / 2, y: expected.y + expected.h / 2 });
  assert.ok(solids.includes(expected), 'aim rect is one of the substantial body rects');
  assert.equal(pointInBoxes(boxes, pt.x, pt.y, 0), true, 'aim point lies inside the hurt body');
});

test('Carrier: excluded from bot attack targets and its live cable is never part of the hurt body (R-DEVX-25)', () => {
  const s = worksSim('ZF');
  const carrier = createEnemy({ kind: 'wk_carrier', x: 400, bottom: FEET, dir: 1 });
  s.world.enemies = [carrier];
  assert.equal(botAttackTarget(carrier), false, 'the bot never targets the harmless Carrier');
  const other = createEnemy({ kind: 'wk_salvager', x: 300, bottom: FEET, dir: 1 });
  assert.equal(botAttackTarget(other), true, 'ordinary living foes are attack targets');
  assert.equal(botAttackTarget({ ...other, dead: true }), false);
  assert.equal(botAttackTarget({ ...other, hp: 0 }), false);
  assert.equal(botAttackTarget(other, () => true), false, 'a foe ignored as futile is skipped');
  // The Carrier's live ceiling cable is drawn from the live parts but adds no hurt/attack box,
  // and the bot's aim point comes from the compact sheet body, not the cable.
  const parts = livePartsOf('wk_carrier', carrier, s.world, {});
  assert.ok(parts && parts.length && parts.every(p => !p.hurt && !p.attack), 'Carrier cable is a non-hittable tether');
  assert.deepEqual(liveBoxesFor(carrier, s.world, 'hurt'), []);
  assert.deepEqual(liveBoxesFor(carrier, s.world, 'attack'), []);
  const boxes = hurtBoxes(carrier, s.world);
  assert.ok(boxes.length > 0, 'Carrier body stays hittable');
  const body = pickAimBox(boxes);
  assert.ok(body && body.w >= 4 && body.h >= 4, 'aim rect is a compact body rect');
  const pt = foeAimPoint(carrier, s.world);
  assert.deepEqual(pt, { x: body.x + body.w / 2, y: body.y + body.h / 2 });
});
