// The Bell Hound's stalk branch near a ledge. In A7 the hound stands on the row-30 ledge
// (cols 19-29, feet y 480) near its east end: the east wall face is at x 464, only ~9 px of
// floor ahead of the hound's front toes. A grounded player at x 456 or 460 (east of the hound,
// hard against that wall) leaves the hound too little floor toward them for a rush
// (safe = 70 px), so it must keep backing west away for the runway, then telegraph, and the
// rush east stops flush at the wall instead of going into it.
// (Before the owner-approved entry-fairness move the hound stood on the upper floor whose
// west end was x 304, and the same branch was exercised from that side with players at
// x 311/332; the ledge's west end is now too far from the hound to need the back-off.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { EXTRA } from '../../../js/works/foes/extra.js';

const LEDGE_TOP = 30 * 16; // 480
const WALL_FACE = 464; // east wall face at col 29 (x 464..480 is solid down the shaft side)

function houndAt(px) {
  const s = worksSim('A7');
  const h = s.world.enemies.find(e => e.kind === 'wk_hound');
  assert.ok(h, 'A7 has its hound');
  s.place(px, LEDGE_TOP); s.step(30);
  return { s, h };
}

for (const px of [456, 460]) {
  test(`A7: a grounded player at x${px} by the east wall makes the hound back off for runway, then crouch`, () => {
    const { s, h } = houndAt(px);
    let crouched = -1;
    for (let i = 0; i < 400 && crouched < 0; i++) {
      s.place(px, LEDGE_TOP); // hold the player still, grounded
      s.step(1);
      if (h.state === 'crouch') crouched = i;
    }
    assert.ok(crouched >= 0, `the hound never crouched; state=${h.state}, x=${h.x}`);
    assert.ok(px - (h.x + h.w / 2) >= EXTRA.hound.atkMin, 'still in striking range, not on the player');
    // The telegraph runs out, the rush starts, and it ends flush at the east wall instead of into it.
    let rushed = false;
    for (let i = 0; i < 600 && h.state !== 'recover'; i++) { s.place(px, LEDGE_TOP); s.step(1); rushed ||= h.state === 'rush'; }
    assert.ok(rushed, 'it rushed after the telegraph');
    assert.equal(h.state, 'recover');
    assert.ok(h.x + h.w > WALL_FACE - 4 && h.x + h.w <= WALL_FACE + 0.5 && h.grounded && h.y + h.h === LEDGE_TOP, `the hound stopped flush at the wall on its ledge (right=${h.x + h.w}, x=${h.x})`);
  });
}

test('A7: an airborne player at the ledge is only waited for: the hound does not back off or crouch', () => {
  const { s, h } = houndAt(456);
  const x0 = h.x;
  for (let i = 0; i < 90; i++) {
    s.world.player.x = 456 - s.world.player.w / 2; s.world.player.y = LEDGE_TOP - 80 - s.world.player.h; s.world.player.vy = 0; s.world.player.grounded = false;
    s.step(1);
    assert.notEqual(h.state, 'crouch');
  }
  assert.ok(Math.abs(h.x - x0) < 60, 'no wild retargeting');
});
