// GAMEPLAY-5: anchored boss hitboxes that deliberately straddle the floor carry an explicit
// flag, so a generic "no foe inside solid" soak check can exempt exactly them and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { enemyKindDef } from '../../../js/entities/enemy.js';

test('GAMEPLAY-5: the Weighmaster and Matron body kinds are explicitly floor-straddling', () => {
  for (const kind of ['wm_body', 'mt_body']) {
    const def = enemyKindDef(kind);
    assert.equal(def.anchored, true, `${kind} is anchored`);
    assert.equal(def.straddlesFloor, true, `${kind} declares straddlesFloor`);
  }
  assert.ok(!enemyKindDef('reg_core').straddlesFloor, 'an anchored airborne core is not floor-straddling');
});

test('GAMEPLAY-5: only the flagged bodies overlap solid floor, and the flag is on the entity', () => {
  for (const [room, kind] of [['A13', 'wm_body'], ['B13', 'mt_body']]) {
    const s = worksSim(room), lv = s.world.level, st = s.run.boss.st;
    const body = s.world.enemies.find(e => e.kind === kind);
    assert.ok(body, `${room} has a ${kind}`);
    assert.equal(body.anchored, true);
    assert.equal(body.straddlesFloor, true, 'the entity carries the documented flag');
    // The body rests on the floor line; leaning open during its opening sinks 6 px into the
    // floor tiles by design (its rect then straddles solid) and it is never moveBody'd.
    s.place(st.A.kx - 40, st.A.floorY);
    s.step(2);
    const floor = st.A.floorY;
    for (let i = 0; i < 1200 && !st.open; i++) s.step(1);
    assert.equal(st.open, true, `${kind} opened`);
    assert.equal(lv.rectHitsSolid(body.x, body.y, body.w, body.h), true,
      `${kind} deliberately straddles the floor line while open`);
    assert.ok(body.y < floor && body.y + body.h > floor, `${kind} crosses floorY ${floor}`);
    const unflagged = s.world.enemies.filter(e => e.anchored && !e.straddlesFloor && lv.rectHitsSolid(e.x, e.y, e.w, e.h));
    assert.deepEqual(unflagged.map(e => e.kind), [], `${room}: every other anchored part is clear of solid`);
  }
});
