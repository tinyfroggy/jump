// BEG-8: the "Make a level" checklist must not silently pre-tick a brand-new room. A new room
// starts with a floor and (when placed next to a neighbour) a door, both made for the user:
// those steps are "already fine" (auto), counted as done but labelled, and the next real step
// is what the checklist points at. Pure logic in editor/rooms/level-checklist.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelChecklist, checklistProgress } from '../../editor/rooms/level-checklist.js';

// A starter room exactly as createRoom draws it: rock border + two floor rows, air inside.
const starterMap = () => Array.from({ length: 17 }, (_, r) =>
  Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 15) ? '#' : '.').join(''));
const emptyMap = () => Array.from({ length: 17 }, () => '.'.repeat(30));

test('BEG-8: on a starter room the door and floor steps are marked already-fine, not pre-ticked', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 1, starter: true });
  const byId = Object.fromEntries(steps.map(s => [s.id, s]));
  assert.equal(byId.door.done, true);
  assert.equal(byId.door.auto, true, 'the placed-by-the-map door is labelled done-for-you');
  assert.match(byId.door.hint, /Already fine/);
  assert.equal(byId.floor.done, true);
  assert.equal(byId.floor.auto, true, 'the starter floor is labelled done-for-you');
  assert.match(byId.floor.hint, /Already fine/);
  // Nothing else is auto: the user still has real first steps to do.
  for (const s of steps.filter(x => !['door', 'floor'].includes(x.id))) assert.equal(s.auto, undefined, `${s.id} is never auto`);
  const p = checklistProgress(steps);
  assert.equal(p.next.id, 'enemy', 'next points at the first thing the user must actually do');
});

test('BEG-8: without the starter flag nothing is auto (existing behaviour preserved)', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 1 });
  assert.ok(steps.every(s => s.auto === undefined));
  assert.equal(steps.find(s => s.id === 'door').done, true);
});

test('BEG-8: a starter room whose floor was erased is not "already fine" anywhere', () => {
  const steps = levelChecklist({ map: emptyMap(), doors: 0, starter: true });
  assert.equal(steps.find(s => s.id === 'floor').done, false);
  assert.equal(steps.find(s => s.id === 'floor').auto, undefined);
  assert.equal(steps.find(s => s.id === 'door').auto, undefined);
  assert.equal(checklistProgress(steps).next.id, 'door');
});

// V6-beginner-4/5: "Leave a reward" counts every reward the game actually gives — a placed
// mini-boss whose heart-piece reward is set in the Bosses editor counts, and a sign counts only
// when it has words (the game leaves out a sign with none).
test('reward step counts a mini-boss heart piece and a sign with words, not an empty sign (V6-beginner-4/5)', () => {
  const place = ch => {
    const rows = starterMap().map(r => [...r]);
    rows[14][5] = ch;
    return rows.map(r => r.join(''));
  };
  // A mini-boss glyph whose reward is set (rewardFoes from foeReward) counts with no o/g/m/k/S tile.
  assert.equal(levelChecklist({ map: place('1'), doors: 1, rewardFoes: ['1'] }).find(s => s.id === 'reward').done, true);
  // The same glyph with no reward set does not count.
  assert.equal(levelChecklist({ map: place('1'), doors: 1, rewardFoes: [] }).find(s => s.id === 'reward').done, false);
  // A sign with words counts; an empty (or spaces-only) sign does not — the game leaves it out.
  assert.equal(levelChecklist({ map: place('S'), doors: 1, signTexts: ['hello'] }).find(s => s.id === 'reward').done, true);
  assert.equal(levelChecklist({ map: place('S'), doors: 1, signTexts: [''] }).find(s => s.id === 'reward').done, false);
  assert.equal(levelChecklist({ map: place('S'), doors: 1, signTexts: ['   '] }).find(s => s.id === 'reward').done, false);
  // The tiles still count as before.
  assert.equal(levelChecklist({ map: place('o'), doors: 1, signTexts: [] }).find(s => s.id === 'reward').done, true);
});

test('BEG-8: auto steps still count as done (they are fine, just labelled)', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 2, starter: true, saved: true });
  const p = checklistProgress(steps);
  assert.ok(p.done >= 3, `door+floor+saved counted (${p.done} of ${p.total})`);
});
