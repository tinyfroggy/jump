// Entry spots (js/works/run.js entrySpawn + devEnterRoom): an idle player at a door's entry
// spot must not be hit in the first second (the walk.mjs criterion), and ceiling-hanged foes
// must spawn flush under their ceiling, clear of solid rock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { TILE } from '../../support/harness.mjs';

test('entries: B8 from B7 idle at the entry plank loses no HP in 120 steps', () => {
  const s = worksSim('B8');
  works.devEnterRoom(s.world, 'B8', 'B7');
  s.run.dev = false;
  const hp0 = s.run.hp;
  s.step(120);
  assert.equal(s.run.roomId, 'B8', 'still in B8');
  assert.equal(s.run.hp, hp0, 'standing still at the entry does not hurt (walk.mjs criterion)');
  assert.ok(s.p.grounded, 'still grounded on the entry plank');
});
