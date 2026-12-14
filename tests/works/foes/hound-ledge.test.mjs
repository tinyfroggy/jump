// The Bell Hound's stalk branch near a ledge. In A7 the hound stands on the floor that ends at x 304.
// A grounded player at x 311 or 332 (just on the floor, or just off the edge side) leaves the hound too little
// floor toward them for a rush (safe = 70 px), so it must keep backing away for the runway, then telegraph.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { EXTRA } from '../../../js/works/foes/extra.js';

function houndAt(px) {
  const s = worksSim('A7');
  const h = s.world.enemies.find(e => e.kind === 'wk_hound');
  assert.ok(h, 'A7 has its hound');
  s.place(px, 256); s.step(30);
  return { s, h };
}

for (const px of [311, 332]) {
  test(`A7: a grounded player at x${px} by the ledge makes the hound back off for runway, then crouch`, () => {
    const { s, h } = houndAt(px);
    let crouched = -1;
    for (let i = 0; i < 400 && crouched < 0; i++) {
      s.place(px, 256); // hold the player still, grounded
      s.step(1);
      if (h.state === 'crouch') crouched = i;
    }
    assert.ok(crouched >= 0, `the hound never crouched; state=${h.state}, x=${h.x}`);
    assert.ok(h.x + h.w / 2 - px >= EXTRA.hound.atkMin, 'still in striking range, not on the player');
    // The telegraph runs out, the rush starts, and it ends before the ledge instead of going over it.
    let rushed = false;
    for (let i = 0; i < 600 && h.state !== 'recover'; i++) { s.place(px, 256); s.step(1); rushed ||= h.state === 'rush'; }
    assert.ok(rushed, 'it rushed after the telegraph');
    assert.equal(h.state, 'recover');
    assert.ok(h.x >= 300 && h.grounded, `the hound stayed on the floor (x=${h.x})`);
  });
}

test('A7: an airborne player at the ledge is only waited for: the hound does not back off or crouch', () => {
  const { s, h } = houndAt(311);
  const x0 = h.x;
  for (let i = 0; i < 90; i++) {
    s.world.player.x = 311 - s.world.player.w / 2; s.world.player.y = 150; s.world.player.vy = 0; s.world.player.grounded = false;
    s.step(1);
    assert.notEqual(h.state, 'crouch');
  }
  assert.ok(Math.abs(h.x - x0) < 60, 'no wild retargeting');
});
