// BEG-13: the Progress page offered gun/module tick-boxes that changed nothing. Only the
// sword and the hook gate doors in the model (js/works/world/progress.js DOOR_NEEDS /
// PICKUP_NEEDS), so only they are offered now (editor/progress/progress-logic.js). The second
// test proves the removed toggles really were no-ops against the real world model: adding
// every gun and module to the carried set changes no reachable room or pickup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doorItemChoices, DOOR_ITEMS } from '../../editor/progress/progress-logic.js';
import { worldFromGame, analyze, GUN_LABELS } from '../../js/works/world/progress.js';
import { MODULE_IDS } from '../../js/works/abilities/modules.js';

test('BEG-13: the tick-boxes are exactly sword (locked) and hook', () => {
  const choices = doorItemChoices({ label: id => `label:${id}`, homeOf: id => `home:${id}` });
  assert.deepEqual(choices.map(c => c.id), ['sword', 'hook']);
  assert.deepEqual(DOOR_ITEMS, ['sword', 'hook']);
  assert.equal(choices[0].locked, true, 'the sword is always carried');
  assert.equal(choices[1].where, 'home:hook', 'the hook row still says where it is found');
  for (const gun of Object.keys(GUN_LABELS)) assert.ok(!choices.some(c => c.id === gun), `no ${gun} tick-box`);
  for (const m of MODULE_IDS) assert.ok(!choices.some(c => c.id === m), `no ${m} tick-box`);
});

test('BEG-13: guns and modules changed nothing in the real model (they were no-op toggles)', () => {
  const world = worldFromGame();
  const swordOnly = analyze(world, { items: ['sword'], collect: false });
  const everything = analyze(world, { items: ['sword', 'hook', ...Object.keys(GUN_LABELS), ...MODULE_IDS], collect: false });
  const swordPlusHook = analyze(world, { items: ['sword', 'hook'], collect: false });
  // Everything-but-the-hook equals sword-only; sword+hook is the only change that matters.
  const noHookAll = analyze(world, { items: ['sword', ...Object.keys(GUN_LABELS), ...MODULE_IDS], collect: false });
  assert.deepEqual([...noHookAll.rooms].sort(), [...swordOnly.rooms].sort(), 'guns+modules without the hook reach nothing extra');
  assert.deepEqual([...noHookAll.pickups].sort(), [...swordOnly.pickups].sort());
  assert.deepEqual([...everything.rooms].sort(), [...swordPlusHook.rooms].sort(), 'with the hook, guns+modules still add nothing');
});
