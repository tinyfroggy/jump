// Hero strike facing (ANIM-2): while a sword slash or sword dash runs, the drawn facing is locked
// to the attack's own direction (in both the Works hero state and the classic/B3 playerSprite),
// so pressing the opposite direction cannot mirror the hero and blade while the hitbox points the
// other way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { heroState } from '../../../js/works/view/look.js';
import { playerSprite } from '../../../js/entities/player.js';

test('hero keeps its strike facing when the player turns during a horizontal slash (ANIM-2)', () => {
  const s = worksSim('ZF');
  s.at(4);
  s.input.hold('right');
  s.step(2);
  s.aim(1, 0);
  s.input.tap('sword');
  s.step(1);
  const slash = s.world.sword.slash;
  assert.ok(slash, 'the sword slash activated');
  assert.equal(slash.dir.x, 1, 'the slash aims right');
  assert.equal(heroState(s.world).facing, 1);

  s.input.release('right');
  s.input.hold('left');
  s.step(3);
  assert.equal(s.p.facing, -1, 'the player now faces left');
  assert.equal(s.world.sword.slash, slash, 'the same slash is still running');
  assert.deepEqual(slash.dir, { x: 1, y: 0 }, 'the attack direction stayed right');

  const h = heroState(s.world);
  assert.equal(h.facing, 1, 'the drawn Works hero still faces right');
  assert.equal(h.flip, false);
  assert.equal(playerSprite(s.p, slash).flip, false, 'the classic/B3 hero sprite also still faces right');

  s.step(30);
  const after = heroState(s.world);
  assert.equal(after.facing, -1, 'once the slash ends the live facing draws again');
  assert.equal(playerSprite(s.p, s.world.sword.slash).flip, true);
});

test('hero keeps its strike facing through a straight up/down slash and dash (ANIM-2)', () => {
  const s = worksSim('ZF');
  s.at(4);
  s.input.hold('right');
  s.step(1);
  s.aim(0, -1); // straight up: the dash direction has no horizontal side
  s.input.tap('sword');
  s.step(1);
  const slash = s.world.sword.slash;
  assert.ok(slash && s.world.sword.dash, 'the upward slash and dash activated');
  const face = heroState(s.world).facing;
  assert.equal(face, 1, 'the upward strike locked the facing it began with');
  assert.equal(playerSprite(s.p, slash).flip, false);
  s.input.release('right');
  s.input.hold('left');
  s.step(2);
  assert.equal(s.p.facing, -1, 'the player turned left mid-dash');
  assert.equal(heroState(s.world).facing, 1, 'the drawn hero still faces the locked side');
  assert.equal(playerSprite(s.p, slash).flip, false, 'the classic/B3 sprite also keeps the locked side');
});
