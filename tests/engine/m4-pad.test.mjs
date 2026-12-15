// M4 menus driven by a MOCKED gamepad through the real Input class (tests/support/padenv.mjs). This
// validates the software path from pad buttons to menu actions, not physical hardware.
import test from 'node:test';
import assert from 'node:assert/strict';
import { padInput } from '../support/padenv.mjs';
import { makeSim, resetStorage } from '../support/harness.mjs';

globalThis.devicePixelRatio ??= 1;
const menuMod = await import('../../js/ui/menu.js');
const settings = await import('../../js/core/settings.js');

const actions = {
  stationList: () => [], trialSaved: () => false, trialPlayed: () => false,
  trialNew() {}, test() {}, tutorial() {}, title() {}, resetGameplay() {},
  switchLabel: () => 'ASSISTED', isFullscreen: () => false, fullscreen() {},
  deadzone: () => 0.15, setDeadzone() {}, resetStick() {},
};

function frame(env, menu, world, set) {
  set && set();
  env.poll();
  menuMod.updateMenu(menu, env.input, world, actions);
  env.input.endStep();
}

test('mocked pad: D-pad and left stick move the cursor, A opens, B goes back, Start does not close the title', () => {
  resetStorage();
  settings.loadSettings();
  const env = padInput();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  const labels = () => menuMod.menuLabels(menu, sim.world, actions);
  const tap = i => { frame(env, menu, sim.world, () => env.button(i, true)); frame(env, menu, sim.world, () => env.button(i, false)); };
  assert.equal(menu.cursor, 0);
  tap(13); // D-pad down
  assert.equal(labels()[menu.cursor], 'Training Room');
  tap(12); // D-pad up
  assert.equal(menu.cursor, 0);
  // Left stick down, then back to centre: one step.
  frame(env, menu, sim.world, () => env.left(0, 1));
  frame(env, menu, sim.world, () => env.left(0, 0));
  assert.equal(menu.cursor, 1);
  while (labels()[menu.cursor] !== 'Settings') tap(13);
  tap(0); // A
  assert.equal(menu.screen, 'opts');
  assert.equal(menu.page, 'settings');
  tap(0); // A on Video
  assert.equal(menu.page, 'video');
  tap(1); // B
  assert.equal(menu.page, 'settings');
  tap(1); // B
  assert.equal(menu.screen, 'title');
  tap(9); // Start (menu) on the title: stays open
  assert.ok(menu.open && menu.screen === 'title');
});

test('mocked pad: D-pad left / right change a setting value on an options page', () => {
  resetStorage();
  settings.loadSettings();
  const env = padInput();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  Object.assign(menu, { screen: 'opts', page: 'audio', cursor: 1, stack: [], rootAction: 'settings' }); // Music
  const before = settings.SETTINGS.music;
  frame(env, menu, sim.world, () => env.button(15, true));
  frame(env, menu, sim.world, () => env.button(15, false));
  assert.equal(settings.SETTINGS.music, before + 1);
  frame(env, menu, sim.world, () => env.button(14, true));
  frame(env, menu, sim.world, () => env.button(14, false));
  assert.equal(settings.SETTINGS.music, before);
  settings.resetSettings();
  resetStorage();
});
