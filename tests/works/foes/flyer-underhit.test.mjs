// Regression: standing under a multi-HP flying foe and attacking it upward with the
// sword must never cost the player a heart from that same exchange. The upward sword
// dash used to carry the player into the foe after the hit landed: the dash's own
// invulnerability (0.125 s) expires before the dash (0.15 s) and its exit momentum do,
// a hit from below does not cancel the upward dash (only a downward pogo does), and
// the Works contact grace applied to small fodder only -- so an Eye (4 HP, anchored)
// or a Flayer (3 HP, mobile) hurt the player a few steps after being hit from below
// (owner play-test in A2). The fix gives that foe the grace and bounces the player
// down/away; side hits on big ground foes still get no grace (enemy-combat.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

const W = 60, H = 17;
let cell = 700;
function room(id, glyph, grow) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[grow][30] = glyph;
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
room('ZFE', 'e', 11); // the Eye (wk_eye, 4 HP, anchored sentry)
room('ZFF', 'f', 10); // the Flayer (wk_flayer, 3 HP, mobile flyer)

// Stand on the floor under the foe, aim straight up and tap the sword once, exactly
// as a player swipes at a flyer overhead. Runs until the player is grounded again
// after the hit (the exchange is over when the dash/bounce has brought them back
// down), plus a few steps so a contact check on the landing steps still counts.
function underHit(roomId, kind) {
  const s = worksSim(roomId); s.idle();
  const foe = s.world.enemies.find(e => e.kind === kind);
  assert.ok(foe, `${roomId} has a ${kind}`);
  if (foe.fireT !== undefined) foe.fireT = 99; // the Eye's orb is not under test; its touch is
  s.at(30, FEET); // centred under the foe, on the floor
  s.step(5);
  assert.ok(s.p.grounded, 'the player is standing under the foe');
  s.p.invulnT = 0; s.p.iframeT = 0; // no entry/dash invulnerability to mask the exchange
  const hp0 = s.run.hp, foeHp0 = foe.hp, hits0 = s.world.stats.swordHits || 0;
  s.aim(0, -1);
  s.input.tap('sword');
  let hitAt = -1, landedAt = -1;
  for (let i = 0; i < 300; i++) {
    s.step(1);
    if (hitAt < 0 && (s.world.stats.swordHits || 0) > hits0) hitAt = i;
    if (hitAt >= 0 && landedAt < 0 && s.p.grounded && !s.world.sword.dash) landedAt = i;
    if (landedAt >= 0 && i >= landedAt + 12) break;
  }
  return { s, foe, hp0, foeHp0, hitAt, landedAt };
}

for (const [roomId, kind, name] of [['ZFE', 'wk_eye', 'Eye'], ['ZFF', 'wk_flayer', 'Flayer']]) {
  test(`under-hit: an upward sword hit on the multi-HP ${name} from below costs no heart`, () => {
    const { s, foe, hp0, foeHp0, hitAt, landedAt } = underHit(roomId, kind);
    assert.ok(hitAt >= 0, 'the upward slash reached the foe');
    assert.equal(foe.dead, false, `${kind} survived the slash (multi-HP is intended)`);
    assert.equal(foe.hp, foeHp0 - 1, `${kind} took exactly 1 sword damage`);
    assert.ok(landedAt >= 0, 'the player came back down after the exchange');
    assert.equal(s.run.hp, hp0, 'no contact damage from the foe struck from below');
  });
}
