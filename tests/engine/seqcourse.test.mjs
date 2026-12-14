// M2 phase 7.5: the standardized switching course (sandbox station L) stays fair and finishable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OBSTACLES, answers, runCourse } from '../support/seqcourse.mjs';
import { WEAPONS } from '../../js/weapons/arsenal.js';

test('course: no obstacle falls to movement alone, each has 2+ weapon answers, every weapon answers one', () => {
  const t = answers();
  for (const ob of OBSTACLES) {
    assert.equal(t[ob.id].none, null, `obstacle ${ob.id} needs a weapon`);
    const ok = WEAPONS.filter(w => t[ob.id][w.id]).length;
    assert.ok(ok >= 2, `obstacle ${ob.id} has ${ok} weapon answers`);
  }
  for (const w of WEAPONS) assert.ok(OBSTACLES.some(ob => t[ob.id][w.id]), `${w.id} clears at least one obstacle`);
});

test('course: finishable in every switching mode, with and without a mistake', () => {
  for (const mistake of [false, true]) {
    for (const [mode, mgRule] of [['manual'], ['assisted'], ['sequence', 'empty'], ['sequence', 'release']]) {
      const m = runCourse(mode, { mistake, mgRule });
      const tag = `${mode}${mgRule ? '/' + mgRule : ''}${mistake ? ' +mistake' : ''}`;
      assert.ok(m.finished, `${tag} finishes`);
      assert.equal(m.surprises, 0, `${tag}: every automatic switch was the predicted one`);
      if (mode === 'sequence') {
        assert.equal(m.switchInputs, 0, 'no manual switching in sequence mode');
        assert.equal(m.stats.manualSwitches || 0, 0);
      } else {
        assert.equal(m.burns, 0, 'no weapon is ever spent just to move on');
      }
      if (mode === 'manual') assert.equal(m.predictions, 0, 'manual mode never switches by itself');
    }
  }
});

test('course: the MG release rule removes the magazine dump the empty rule forces', () => {
  const order = ['sniper', 'machinegun', 'rpg', 'hook', 'pistol'];
  const empty = runCourse('sequence', { order, mgRule: 'empty' });
  const release = runCourse('sequence', { order, mgRule: 'release' });
  assert.ok(empty.burnTime > 1.5, `empty rule: ${empty.burnTime.toFixed(2)} s spent emptying weapons`);
  assert.ok(release.burnTime < 0.2, `release rule: ${release.burnTime.toFixed(2)} s`);
});
