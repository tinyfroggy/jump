// M4 (visual identity, menus, settings): settings persistence and validation, key / button
// remapping, title and pause menus (Continue, New Run confirmation, options pages, back stack,
// controller-style navigation), room composition, presentation isolation (no gameplay RNG, no
// simulation change from effect toggles), environment drawing in Node, the HUD overlays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { makeSim, resetStorage, arsenal, STEP } from '../support/harness.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
globalThis.devicePixelRatio ??= 1;

const settings = await import('../../js/core/settings.js');
const input = await import('../../js/core/input.js');
const { FX } = await import('../../js/core/fx.js');
const { ENV_OPTS } = await import('../../js/env/env.js');
const menuMod = await import('../../js/ui/menu.js');
const ch = await import('../../js/chapter/chapter.js');
const { ROOMS } = await import('../../js/chapter/rooms.js');
const { SAVE_KEY } = await import('../../js/chapter/save.js');
const { ANALYTICS_KEY } = await import('../../js/chapter/analytics.js');

// A scripted menu input: the abstract actions the menu reads (keys, D-pad and stick all map to
// these in js/core/input.js), plus raw codes for the rebind prompt.
const press = (names, codes = []) => ({ pressed: a => names.includes(a), mouseMoved: false, mouseX: -1, mouseY: -1, justPressed: new Set(codes) });
const NONE = press([]);

function titleActions(over = {}) {
  const calls = [];
  const rec = name => () => calls.push(name);
  return {
    calls,
    stationList: () => [], trialSaved: () => false, trialPlayed: () => false,
    trialContinue: rec('continue'), trialNew: rec('new'), test: rec('training'), tutorial: rec('tutorial'),
    exportAnalytics: rec('export'), title: rec('title'), resetGameplay: rec('resetGameplay'),
    switchLabel: () => 'ASSISTED', isFullscreen: () => false, fullscreen: rec('fullscreen'),
    deadzone: () => 0.15, setDeadzone: rec('deadzone'), resetStick: rec('resetStick'),
    rebind: (a, d, s, c) => { const r = input.rebind(a, d, s, c); return { ...r, swappedWithLabel: r.swappedWith ? input.ACTION_LABELS[r.swappedWith] : '' }; },
    ...over,
  };
}
const labels = (menu, world, actions) => menuMod.menuLabels(menu, world, actions);

// --- settings ---------------------------------------------------------------------------------
test('settings: missing, corrupt or partly invalid records fall back field by field', () => {
  resetStorage();
  let s = settings.loadSettings();
  for (const [k, d] of Object.entries(settings.SCHEMA)) assert.equal(s[k], d.def, `default ${k}`);
  localStorage.setItem(settings.SETTINGS_KEY, '{"v":1,"values":');
  assert.doesNotThrow(() => settings.loadSettings());
  assert.equal(settings.SETTINGS.parallax, 'full');
  localStorage.setItem(settings.SETTINGS_KEY, JSON.stringify({ v: 1, values: { parallax: 'off', shake: 99, music: 3, vignette: 'yes', particles: 'reduced', bogus: 1 } }));
  s = settings.loadSettings();
  assert.equal(s.parallax, 'off');
  assert.equal(s.music, 3);
  assert.equal(s.particles, 'reduced');
  assert.equal(s.shake, settings.SCHEMA.shake.def, 'out-of-range level falls back');
  assert.equal(s.vignette, true, 'wrong type falls back');
  assert.ok(!('bogus' in s));
  resetStorage();
  settings.loadSettings();
});

test('settings persist across a reload, restore defaults per group, and touch no other keys', () => {
  resetStorage();
  localStorage.setItem('jump.loadout', '["rpg"]');
  localStorage.setItem('jump.switchMode', 'manual');
  localStorage.setItem(SAVE_KEY, '{"keep":1}');
  settings.loadSettings();
  assert.ok(settings.setSetting('parallax', 'reduced'));
  assert.ok(settings.setSetting('reduceFlashes', true));
  assert.ok(settings.stepSetting('master', -1));
  assert.equal(settings.setSetting('parallax', 'sideways'), false, 'invalid values are refused');
  settings.SETTINGS.parallax = 'full'; settings.SETTINGS.master = 0; // forget in memory
  settings.loadSettings();
  assert.equal(settings.SETTINGS.parallax, 'reduced');
  assert.equal(settings.SETTINGS.reduceFlashes, true);
  assert.equal(settings.SETTINGS.master, settings.SCHEMA.master.def - 1);
  settings.resetSettings(['parallax']);
  assert.equal(settings.SETTINGS.parallax, 'full');
  assert.equal(settings.SETTINGS.reduceFlashes, true, 'other groups untouched by a group restore');
  assert.equal(localStorage.getItem('jump.loadout'), '["rpg"]');
  assert.equal(localStorage.getItem('jump.switchMode'), 'manual');
  assert.equal(localStorage.getItem(SAVE_KEY), '{"keep":1}');
  settings.resetSettings();
  resetStorage();
});

test('settings drive presentation only: FX and ENV_OPTS follow, reduce motion caps parallax', () => {
  resetStorage();
  settings.loadSettings();
  settings.setSetting('shake', 0);
  settings.setSetting('particles', 'off');
  settings.setSetting('reduceMotion', true);
  settings.setSetting('largeText', true);
  assert.equal(FX.shake, 0);
  assert.equal(FX.particles, 0);
  assert.equal(ENV_OPTS.parallax, 'reduced', 'full parallax becomes reduced under reduce motion');
  assert.equal(FX.textScale, 1.25);
  settings.resetSettings();
  assert.equal(FX.shake, 1);
  assert.equal(ENV_OPTS.parallax, 'full');
  resetStorage();
});

// --- remapping --------------------------------------------------------------------------------
test('remap: conflicts swap, reserved keys are refused, saved bindings round-trip and reset', () => {
  resetStorage();
  settings.loadSettings();
  const jump0 = input.bindingOf('jump').keys[0];
  let r = input.rebind('fire', 'keys', 0, jump0);
  assert.ok(r.ok);
  assert.equal(r.swappedWith, 'jump', 'a key used elsewhere is swapped, never duplicated');
  assert.equal(input.bindingOf('fire').keys[0], jump0);
  assert.ok(!input.bindingOf('jump').keys.includes(jump0));
  for (const code of ['Escape', 'Enter', 'Digit1', 'Tab']) assert.equal(input.rebind('jump', 'keys', 0, code).ok, false, code);
  assert.equal(input.rebind('jump', 'pad', 0, 'PadStart').ok, false);
  assert.equal(input.rebind('jump', 'keys', 0, 'PadA').ok, false, 'pad codes only on the pad row');
  settings.controlsChanged();
  const saved = JSON.parse(localStorage.getItem(settings.SETTINGS_KEY)).controls;
  assert.ok(saved.fire && saved.jump);
  input.resetBindings();
  settings.loadSettings();
  assert.equal(input.bindingOf('fire').keys[0], jump0, 'remap survives a reload');
  settings.resetControls();
  assert.deepEqual(input.exportBindings(), {});
  assert.equal(input.bindingOf('jump').keys[0], jump0);
  resetStorage();
});

test('remap: invalid saved bindings are ignored without breaking the defaults', () => {
  resetStorage();
  localStorage.setItem(settings.SETTINGS_KEY, JSON.stringify({ v: 1, values: {}, controls: { jump: { keys: ['Escape', 42], pad: ['KeyA'] }, nonsense: { keys: ['KeyQ'], pad: [] }, fire: 'x' } }));
  settings.loadSettings();
  assert.deepEqual(input.exportBindings(), {});
  for (const a of input.REMAPPABLE) assert.deepEqual([...input.bindingOf(a).keys.filter(Boolean)].sort(), input.DEFAULT_BINDINGS[a].filter(c => !c.startsWith('Pad') && !c.startsWith('Mouse')).sort(), a);
  resetStorage();
  settings.loadSettings();
});

// --- title screen and menus -------------------------------------------------------------------
test('title: Continue only with a valid save; fresh profile starts with New Run (no Quit in a browser)', () => {
  resetStorage();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  let saved = false;
  const actions = titleActions({ trialSaved: () => saved });
  assert.deepEqual(labels(menu, sim.world, actions), ['New Run', 'Training Room', 'Tutorial', 'Settings', 'Credits']);
  saved = true;
  const l = labels(menu, sim.world, actions);
  assert.equal(l[0], 'Continue');
  assert.ok(l.includes('New Run') && !l.some(x => /quit|exit/i.test(x)));
  // The real save check: an invalid save is not offered as Continue.
  localStorage.setItem(SAVE_KEY, '{"v":1,"room":"r99",');
  assert.equal(ch.hasSave(), false);
  localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, room: 'nowhere' }));
  assert.equal(ch.hasSave(), false);
  resetStorage();
});

test('title: New Run with a save asks first, defaults to No, and cancel keeps the save', () => {
  resetStorage();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  const actions = titleActions({ trialSaved: () => true });
  menuMod.updateMenu(menu, press(['down']), sim.world, actions); // Continue -> New Run
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  assert.equal(menu.screen, 'confirm');
  assert.equal(menu.cursor, 1, 'No is preselected');
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions); // No
  assert.equal(menu.screen, 'title');
  assert.equal(menu.cursor, 1, 'back on New Run');
  assert.deepEqual(actions.calls, []);
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  menuMod.updateMenu(menu, press(['back']), sim.world, actions); // B / Escape also cancels
  assert.equal(menu.screen, 'title');
  assert.deepEqual(actions.calls, []);
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  menuMod.updateMenu(menu, press(['up']), sim.world, actions); // to Yes
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  assert.deepEqual(actions.calls, ['new']);
  assert.equal(menu.open, false);
});

test('title: the title cannot be dismissed with back / menu', () => {
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  const actions = titleActions();
  menuMod.updateMenu(menu, press(['back']), sim.world, actions);
  menuMod.updateMenu(menu, press(['menu']), sim.world, actions);
  assert.ok(menu.open && menu.screen === 'title');
});

test('settings pages: controller-style navigation, value changes, nested back stack, credits Back', () => {
  resetStorage();
  settings.loadSettings();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  const actions = titleActions();
  const go = label => { const l = labels(menu, sim.world, actions), i = l.indexOf(label); assert.ok(i >= 0, `${label} in ${l}`); while (menu.cursor !== i) menuMod.updateMenu(menu, press(['down']), sim.world, actions); };
  go('Settings'); menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  assert.equal(menu.screen, 'opts');
  assert.deepEqual(labels(menu, sim.world, actions).slice(0, 5), ['Video', 'Audio', 'Gameplay', 'Controls', 'Accessibility']);
  go('Video'); menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  go('Background parallax');
  menuMod.updateMenu(menu, press(['menuRight']), sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'reduced');
  menuMod.updateMenu(menu, press(['menuLeft']), sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'full');
  menuMod.updateMenu(menu, press(['back']), sim.world, actions);
  assert.equal(menu.page, 'settings');
  assert.equal(labels(menu, sim.world, actions)[menu.cursor], 'Video', 'back returns to the row it came from');
  menuMod.updateMenu(menu, press(['back']), sim.world, actions);
  assert.equal(menu.screen, 'title');
  go('Credits'); menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  assert.equal(menu.page, 'credits');
  menuMod.updateMenu(menu, press([]), sim.world, actions);
  assert.equal(labels(menu, sim.world, actions)[menu.cursor], 'Back', 'the cursor skips the header and credit lines');
  menuMod.updateMenu(menu, press(['down']), sim.world, actions);
  assert.equal(labels(menu, sim.world, actions)[menu.cursor], 'Back', 'down wraps past the inert lines back to Back');
  go('Back'); menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  assert.equal(menu.screen, 'title');
  settings.resetSettings();
  resetStorage();
});

test('settings adjust: a sub-step tap (pressed but no longer held at the step) still steps once', () => {
  // A tap shorter than one 120 Hz step: keydown+keyup land between steps, so at the step the
  // key is in justPressed but no longer in down. Menu navigation uses press edges; adjusting
  // a value must too, or such a tap silently does nothing.
  resetStorage();
  settings.loadSettings();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  const actions = titleActions();
  Object.assign(menu, { screen: 'opts', page: 'video', cursor: 0, stack: [{ page: 'settings', cursor: 0 }], rootAction: 'settings' });
  menu.cursor = labels(menu, sim.world, actions).indexOf('Background parallax');
  assert.ok(menu.cursor >= 0);
  assert.equal(settings.SETTINGS.parallax, 'full');
  const tap = name => ({
    pressed: a => a === name,
    held: () => false, // released again before the step ran
    down: new Set(), mouseMoved: false, mouseX: -1, mouseY: -1, justPressed: new Set(),
  });
  const none = {
    pressed: () => false, held: () => false,
    down: new Set(), mouseMoved: false, mouseX: -1, mouseY: -1, justPressed: new Set(),
  };
  menuMod.updateMenu(menu, tap('menuRight'), sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'reduced', 'sub-step right tap steps the value once');
  menuMod.updateMenu(menu, none, sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'reduced', 'no repeat after the tap is gone');
  menuMod.updateMenu(menu, tap('menuLeft'), sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'full', 'sub-step left tap steps back once');
  // A genuinely held key still steps on its press step (and not again on the next step).
  const heldRight = {
    pressed: a => a === 'menuRight', held: a => a === 'menuRight',
    down: new Set(['ArrowRight']), mouseMoved: false, mouseX: -1, mouseY: -1, justPressed: new Set(),
  };
  menuMod.updateMenu(menu, heldRight, sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'reduced', 'held press steps once');
  menuMod.updateMenu(menu, { ...heldRight, pressed: () => false }, sim.world, actions);
  assert.equal(settings.SETTINGS.parallax, 'reduced', 'held key does not repeat before the repeat delay');
  settings.resetSettings();
  resetStorage();
});

test('settings > controls: rebind prompt binds a key, Escape cancels, reserved keys are refused', () => {
  resetStorage();
  settings.loadSettings();
  const sim = makeSim('flat');
  const menu = menuMod.createMenu();
  menuMod.openTitle(menu);
  const actions = titleActions();
  Object.assign(menu, { screen: 'opts', page: 'controls', cursor: 0, stack: [], rootAction: 'settings' });
  const rowsNow = labels(menu, sim.world, actions);
  assert.equal(rowsNow[0], 'Action', 'a column header row comes first');
  menu.cursor = rowsNow.indexOf('Sword dash');
  assert.ok(menu.cursor > 0);
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  assert.equal(menu.screen, 'rebind');
  menuMod.updateMenu(menu, press([], ['KeyQ']), sim.world, actions); // the opening press is ignored
  menuMod.updateMenu(menu, press([], ['KeyQ']), sim.world, actions);
  assert.equal(menu.screen, 'opts');
  assert.equal(input.bindingOf('sword').keys[0], 'KeyQ');
  assert.ok(/Swapped|Saved/.test(menu.note));
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  menuMod.updateMenu(menu, press([], ['Escape']), sim.world, actions);
  assert.equal(menu.screen, 'opts');
  assert.equal(menu.note, 'Cancelled');
  assert.equal(input.bindingOf('sword').keys[0], 'KeyQ');
  menuMod.updateMenu(menu, press(['confirm']), sim.world, actions);
  menuMod.updateMenu(menu, NONE, sim.world, actions);
  menuMod.updateMenu(menu, press([], ['Digit3']), sim.world, actions);
  assert.match(menu.note, /reserved/);
  settings.resetControls();
  resetStorage();
});

test('pause menu: Developer tools only in the Training Room, Training Room not offered inside it', () => {
  resetStorage();
  const sim = makeSim('test'); // the Training Room
  const menu = menuMod.createMenu();
  menuMod.openMenu(menu);
  const actions = titleActions({ stationList: () => [{ id: 'a', name: 'A' }] });
  let l = labels(menu, sim.world, actions);
  assert.ok(l.includes('Developer tools'), l.join(', '));
  assert.ok(!l.includes('Training room'));
  const chapter = makeSim('flat');
  arsenal.setSwitchMode(chapter.world, 'assisted', { save: false });
  ch.startChapter(chapter.world, 'new');
  l = labels(menu, chapter.world, actions);
  assert.ok(!l.includes('Developer tools'), 'no developer tools during the chapter');
  assert.ok(l.includes('Restart from checkpoint'));
  ch.leaveChapter(chapter.world);
  resetStorage();
});

test('menus never step the simulation: opening and navigating leaves the world untouched', () => {
  resetStorage();
  const sim = makeSim('flat');
  const w = sim.world, before = JSON.stringify({ p: [w.player.x, w.player.y, w.player.vx, w.player.vy], t: w.t, a: w.arsenal.index });
  const menu = menuMod.createMenu();
  menuMod.openMenu(menu);
  const actions = titleActions();
  for (const a of ['down', 'down', 'up', 'menuLeft', 'menuRight', 'back']) menuMod.updateMenu(menu, press([a]), w, actions);
  assert.equal(JSON.stringify({ p: [w.player.x, w.player.y, w.player.vx, w.player.vy], t: w.t, a: w.arsenal.index }), before);
});

// --- room composition -------------------------------------------------------------------------
const { composeRoom, GAMEPLAY, PROP_SIZE } = await import('../../js/env/compose.js');
const { DIRECTIONS } = await import('../../js/env/direction.js');
const { zoneOf } = await import('../../js/env/zones.js');

function gridFor(id) {
  const map = ROOMS[id].map, rows = map.length, cols = map[0].length;
  const isSolid = ch => ch === '#' || ch === 'X' || ch === 'Y' || ch === 'A' || ch === 'G' || ch === '%';
  return {
    id, cols, rows,
    solid: (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? true : isSolid(map[r][c]),
    glyph: (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? ' ' : map[r][c],
  };
}

test('composition: every chapter room composes, deterministically, in every direction', () => {
  for (const id of Object.keys(ROOMS)) for (const d of Object.values(DIRECTIONS)) {
    const a = composeRoom(gridFor(id), zoneOf(id), d), b = composeRoom(gridFor(id), zoneOf(id), d);
    assert.deepEqual(JSON.stringify(a.items), JSON.stringify(b.items), `${id}/${d.id} items`);
    assert.deepEqual(JSON.stringify(a.lights), JSON.stringify(b.lights), `${id}/${d.id} lights`);
    assert.ok(a.items.length + a.anim.length > 4, `${id}/${d.id} is decorated`);
  }
});

test('composition: front-plane decoration never covers a gameplay cell or a solid cell', () => {
  for (const id of Object.keys(ROOMS)) {
    const g = gridFor(id), comp = composeRoom(g, zoneOf(id), DIRECTIONS.A);
    for (const it of [...comp.items, ...comp.anim].filter(i => i.plane === 'front')) {
      const [w, h] = PROP_SIZE[it.key];
      for (let y = it.y; y < it.y + h; y += 4) for (let x = it.x; x < it.x + w; x += 4) {
        const c = Math.floor(x / 16), r = Math.floor(y / 16);
        assert.ok(!GAMEPLAY.has(g.glyph(c, r)), `${id}: ${it.key} over gameplay '${g.glyph(c, r)}' at ${c},${r}`);
        assert.ok(!g.solid(c, r), `${id}: ${it.key} over solid at ${c},${r}`);
      }
    }
  }
});

test('composition: no glowing or creature-like props at jump height in the winning direction', () => {
  for (const id of Object.keys(ROOMS)) {
    const comp = composeRoom(gridFor(id), zoneOf(id), DIRECTIONS.A);
    for (const it of [...comp.items, ...comp.anim]) {
      if (['pr_grate', 'pr_crate', 'pr_cart'].includes(it.key)) assert.fail(`${id}: ${it.key} reintroduced`);
      if (['pr_statue', 'pr_throne', 'pr_anvil', 'pr_eye', 'pr_gear_l', 'pr_gear_s'].includes(it.key)) assert.equal(it.plane, 'deep', `${id}: ${it.key} must sit in the deep plane`);
    }
  }
});

// --- presentation isolation -------------------------------------------------------------------
test('screen-shake strength never changes how many gameplay random numbers are drawn', async () => {
  const { cameraView } = await import('../../js/render/camera.js');
  const counts = [];
  for (const k of [1, 0.3, 0]) {
    FX.shake = k;
    const sim = makeSim('flat');
    sim.world.effects.shake = 3;
    let n = 0;
    const orig = Math.random;
    Math.random = () => { n++; return 0.5; };
    try { for (let i = 0; i < 20; i++) cameraView(sim.world); } finally { Math.random = orig; }
    counts.push(n);
  }
  FX.shake = 1;
  assert.ok(counts[0] > 0);
  assert.deepEqual(counts, [counts[0], counts[0], counts[0]]);
});

test('effect toggles do not change the simulation (same state after the same input)', () => {
  const runWith = fx => {
    Object.assign(FX, fx);
    const sim = makeSim('flat');
    let s = 7;
    const orig = Math.random;
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    try {
      sim.input.hold('right');
      for (let i = 0; i < 240; i++) { if (i % 40 === 0) sim.input.tap('jump'); if (i % 25 === 0) sim.input.tap('fire'); sim.step(1); }
    } finally { Math.random = orig; }
    const p = sim.world.player;
    return [p.x, p.y, p.vx, p.vy].map(v => v.toFixed(6)).join(',');
  };
  const base = runWith({ shake: 1, particles: 1, flashes: 1 });
  assert.equal(runWith({ shake: 0, particles: 0, flashes: 0.35 }), base);
  assert.equal(runWith({ shake: 0.5, particles: 0.4, flashes: 1 }), base);
  Object.assign(FX, { shake: 1, particles: 1, flashes: 1 });
});

// --- environment drawing in Node (real env sprites, a recording canvas) -------------------------
// Load the M4 sprite files the way index.html does, then make every canvas a deep no-op proxy so
// gradients and image data calls work.
const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
for (const f of ['env-terrain', 'env-layers', 'env-arch', 'env-story', 'ui']) {
  runInNewContext(readFileSync(`${ROOT}js/sprites/${f}.js`, 'utf8'), { window: globalThis });
}
const realCreate = globalThis.document.createElement;
globalThis.document.createElement = () => ({ width: 0, height: 0, getContext: () => deep() });

test('environment: every room bakes and draws all layers in Node with no gameplay random numbers', async () => {
  const env = await import('../../js/env/env.js');
  const { drawHome } = await import('../../js/ui/home.js');
  assert.ok(env.envActive(), 'env sprites loaded');
  const g = deep();
  let n = 0;
  const orig = Math.random;
  Math.random = () => { n++; return 0.5; };
  try {
    for (const id of [...Object.keys(ROOMS), 'tutorial', 'test']) {
      const level = { def: { id }, cols: 40, rows: 23, width: 640, height: 368, glyph: ROOMS[id] && ROOMS[id].map, solid: new Uint8Array(40 * 23) };
      if (level.glyph) { level.rows = level.glyph.length; level.cols = level.glyph[0].length; level.width = level.cols * 16; level.height = level.rows * 16; }
      const world = { level, t: 1.5, cam: { x: 10, y: 20 } };
      env.drawEnvBack(g, world, world.cam);
      env.drawEnvWorldBack(g, world, world.cam);
      env.drawEnvWorldFront(g, world, world.cam);
      env.drawVignette(g);
      assert.equal(env.bakeBase(level) !== undefined, true);
    }
    drawHome(g, 2);
  } finally { Math.random = orig; }
  assert.equal(n, 0, 'presentation code never draws from the gameplay RNG');
});

test('R4-5: roomEnv LRU promotes cache hits, so toggling options away and back reuses the base variant', async () => {
  const env = await import('../../js/env/env.js');
  const prev = { ...ENV_OPTS };
  try {
    Object.assign(ENV_OPTS, { detail: 'high', highContrast: false, parallax: 'full' });
    env.clearEnvCache();
    const id = 'r08';
    const level = { def: { id }, glyph: ROOMS[id].map, cols: ROOMS[id].map[0].length, rows: ROOMS[id].map.length, solid: new Uint8Array(ROOMS[id].map[0].length * ROOMS[id].map.length) };
    const base = env.roomEnv(level);
    ENV_OPTS.detail = 'low'; env.roomEnv(level);
    ENV_OPTS.detail = 'high';
    assert.equal(env.roomEnv(level), base, 'detail round-trip hits the base variant');
    ENV_OPTS.highContrast = true; env.roomEnv(level);
    ENV_OPTS.highContrast = false;
    assert.equal(env.roomEnv(level), base, 'highContrast round-trip hits the base variant');
    ENV_OPTS.parallax = 'off'; env.roomEnv(level);
    ENV_OPTS.parallax = 'full';
    assert.equal(env.roomEnv(level), base, 'parallax round-trip hits the base variant (a 4th variant must not evict it)');
  } finally { Object.assign(ENV_OPTS, prev); env.clearEnvCache(); }
});

test('environment: the room cache stays bounded and clears', async () => {
  const env = await import('../../js/env/env.js');
  for (const id of ['r01', 'r02', 'r03', 'r04', 'r05']) env.roomEnv({ def: { id }, glyph: ROOMS[id].map, cols: ROOMS[id].map[0].length, rows: ROOMS[id].map.length });
  assert.doesNotThrow(() => env.clearEnvCache());
});

test('HUD overlays: zone card, banners, death rim and results draw without errors', async () => {
  const { drawChapterHud } = await import('../../js/chapter/render.js');
  const sim = makeSim('flat');
  arsenal.setSwitchMode(sim.world, 'assisted', { save: false });
  ch.startChapter(sim.world, 'new');
  const screen = { ctx: deep(), scale: 3, offX: 0, offY: 0 };
  const run = sim.world.chapter;
  for (const b of [
    { title: 'OUTER GATE', sub: 'The Gatehouse', t: 2, max: 3 },
    { title: 'BELL RUNG', sub: 'Checkpoint · health restored', t: 1, max: 1.6 },
    { title: 'SECRET FOUND: THE UNDERCROFT', sub: 'Beneath the ramparts', t: 2, max: 4 },
  ]) { run.banner = b; assert.doesNotThrow(() => drawChapterHud(screen, sim.world)); }
  run.banner = null;
  run.fade = { kind: 'death', t: 0.1, mid: 0.35, end: 0.7 };
  assert.doesNotThrow(() => drawChapterHud(screen, sim.world));
  run.fade = null;
  run.finished = { t: 2, time: 61, deaths: 0, hits: 0, relics: 0, owned: 1 };
  assert.doesNotThrow(() => drawChapterHud(screen, sim.world));
  ch.leaveChapter(sim.world);
  resetStorage();
});

test('analytics stay untouched by menus, settings and rendering', () => {
  resetStorage();
  settings.loadSettings();
  settings.setSetting('music', 2);
  settings.resetSettings();
  assert.equal(localStorage.getItem(ANALYTICS_KEY), null);
  resetStorage();
});

test.after(() => { globalThis.document.createElement = realCreate; });
void STEP;

test('settings: writes are staged, so a torn record recovers the staged copy (S14)', () => {
  resetStorage();
  settings.loadSettings();
  assert.ok(settings.setSetting('music', 3));
  assert.equal(localStorage.getItem(`${settings.SETTINGS_KEY}~stage`), null, 'no stage copy left after a good write');
  localStorage.setItem(`${settings.SETTINGS_KEY}~stage`, JSON.stringify({ v: 1, values: { music: 4, parallax: 'off' }, controls: {} }));
  localStorage.setItem(settings.SETTINGS_KEY, '{"v":1,"values":{"music":');
  settings.loadSettings();
  assert.equal(settings.SETTINGS.music, 4, 'the staged settings survive a torn main record');
  assert.equal(settings.SETTINGS.parallax, 'off');
  // A legacy (unstaged, older-build) record still loads field by field.
  resetStorage();
  localStorage.setItem(settings.SETTINGS_KEY, JSON.stringify({ v: 1, values: { music: 2 }, controls: {} }));
  settings.loadSettings();
  assert.equal(settings.SETTINGS.music, 2);
  resetStorage();
  settings.loadSettings();
});
