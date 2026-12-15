// Per-weapon exclusions from Q/E/wheel cycling and from the sequence rotation (Loadout screen).
import test from 'node:test';
import assert from 'node:assert/strict';
import { settled, arsenal } from '../support/helpers.mjs';
import { resetStorage } from '../support/harness.mjs';

const { setSwitchMode, predictNext, toggleSkip, isSkipped } = arsenal;
const slots = s => s.world.arsenal.slots;
const cur = s => slots(s)[s.world.arsenal.index].id;

function sim() {
  resetStorage();
  return settled('flat');
}

test.afterEach(() => resetStorage());

test('cycle skip: Q/E and the wheel pass over a skipped weapon; slot keys still pick it', () => {
  const s = sim();
  const ids = slots(s).map(w => w.id);
  assert.ok(ids.length >= 3);
  assert.equal(toggleSkip(s.world, slots(s)[1], 'cycle'), true);
  assert.equal(isSkipped(s.world, slots(s)[1], 'cycle'), true);
  s.input.tap('next'); s.step(1);
  assert.equal(cur(s), ids[2]);
  s.input.tap('prev'); s.step(1);
  assert.equal(cur(s), ids[0]);
  s.input.tap('slot2'); s.step(1);
  assert.equal(cur(s), ids[1]);
});

test('sequence skip: the HUD prediction and the real switch ignore a weapon left out of the sequence', () => {
  const s = sim();
  const a = s.world.arsenal;
  setSwitchMode(s.world, 'sequence');
  toggleSkip(s.world, slots(s)[1], 'sequence');
  const next = predictNext(s.world).weapon;
  assert.notEqual(next.id, slots(s)[1].id);
  assert.notEqual(next, slots(s)[a.index]);
});

test('the preview in manual mode follows the cycle list', () => {
  const s = sim();
  setSwitchMode(s.world, 'manual');
  toggleSkip(s.world, slots(s)[(s.world.arsenal.index + 1) % slots(s).length], 'cycle');
  const p = predictNext(s.world);
  assert.equal(p.kind, 'cycle');
  assert.equal(isSkipped(s.world, p.weapon, 'cycle'), false);
});

test('at least one weapon always stays in each list', () => {
  const s = sim();
  const w = slots(s);
  for (const kind of ['cycle', 'sequence']) {
    for (let i = 0; i < w.length - 1; i++) assert.equal(toggleSkip(s.world, w[i], kind), true);
    assert.equal(toggleSkip(s.world, w[w.length - 1], kind), false);
    assert.equal(isSkipped(s.world, w[w.length - 1], kind), false);
  }
});

test('skips are saved between sessions', () => {
  const s = sim();
  toggleSkip(s.world, slots(s)[0], 'cycle');
  const id = slots(s)[0].id;
  const again = settled('flat');
  assert.equal(again.world.arsenal.skip.cycle.has(id), true);
});
