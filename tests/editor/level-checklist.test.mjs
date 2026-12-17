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

test('BEG-8: auto steps still count as done (they are fine, just labelled)', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 2, starter: true, saved: true });
  const p = checklistProgress(steps);
  assert.ok(p.done >= 3, `door+floor+saved counted (${p.done} of ${p.total})`);
});
