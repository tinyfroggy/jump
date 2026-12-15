// M2.1 final designer approval: approved defaults, HUD C rendering, switching-mode persistence
// and migration, menu navigation, mode transitions, Camera D framing and unchanged systems.
// Menu tests with a gamepad drive the real Input class through tests/support/padenv.mjs: that is MOCKED
// input (software path only), not a physical controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { padInput } from '../support/padenv.mjs';
import { makeSim, settled, hover, TILE, STEP, game, arsenal, defineLevel } from '../support/helpers.mjs';
import { resetStorage } from '../support/harness.mjs';
import * as config from '../../js/config.js';
import { DEFAULTS, CAMERA, HUD, MOVE } from '../../js/config.js';
import { MACHINEGUN, ARSENAL, SWORD } from '../../js/tuning.js';
import { STICK_DEFAULTS, STICK_LEGACY } from '../../js/core/stick.js';
import { MOUSE_INTENT } from '../../js/core/input.js';
import { ART } from '../../js/core/art.js';
import { drawHud } from '../../js/ui/hud.js';
import { createMenu, openMenu, updateMenu } from '../../js/ui/menu.js';

const { setSwitchMode, switchMode, predictNext } = arsenal;
const cur = s => s.world.arsenal.slots[s.world.arsenal.index].id;

test.afterEach(() => {
  // Clear any session override and storage left by a test.
  setSwitchMode(makeSim('flat').world, DEFAULTS.switching);
  resetStorage();
  HUD.mode = DEFAULTS.hud;
});

// ---- Approved defaults ------------------------------------------------------------------------

test('approved defaults: camera D 480x270, HUD C, MG ground, Assisted, Sequence MG release', () => {
  assert.deepEqual({ ...DEFAULTS }, { camera: 'D', hud: 'C', mgAir: 'ground', switching: 'assisted', sequenceMg: 'release' });
  assert.equal(CAMERA.mode, 'D');
  assert.equal(HUD.mode, 'C');
  assert.equal(MACHINEGUN.airMode, 'ground');
  assert.equal(ARSENAL.sequenceMg, 'release');
  resetStorage();
  const s = makeSim('tutorial');
  assert.deepEqual([config.VIEW_W, config.VIEW_H], [480, 270]);
  assert.equal(switchMode(s.world), 'assisted', 'fresh profile');
  assert.equal(ARSENAL.cooldownMode, 'independent', 'independent cooldowns');
  assert.equal(SWORD.dashShared ?? true, true);
});

// Movement, sword, controller, mouse and the unchanged weapon numbers: identical to fbe298b (M2).
// Only MACHINEGUN.airMode and ARSENAL.sequenceMg (the approved defaults) are excluded.
test('movement, sword, controller and weapon constants are byte-identical to M2 (fbe298b)', () => {
  const h = v => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
  const mg = { ...MACHINEGUN };
  delete mg.airMode;
  const ar = { ...ARSENAL };
  delete ar.sequenceMg;
  assert.deepEqual({
    MOVE: h(MOVE), STEP: h(config.STEP), TILE: h(config.TILE), SWORD: h(SWORD), STICK_DEFAULTS: h(STICK_DEFAULTS),
    STICK_LEGACY: h(STICK_LEGACY), MOUSE_INTENT: h(MOUSE_INTENT), MACHINEGUN: h(mg), ARSENAL: h(ar),
  }, {
    MOVE: '6d0c11f360b72a61', STEP: 'c33ce8ac985041ab', TILE: 'b17ef6d19c7a5b1e', SWORD: 'cbfffa8d7b565ec5',
    STICK_DEFAULTS: '48e2f14c464e2997', STICK_LEGACY: '96e258896f1d2ca8', MOUSE_INTENT: '536e83ffaf4df3a5',
    MACHINEGUN: '88c217e0d66ae810', ARSENAL: 'c921f4d624556802',
  });
});

// ---- Switching-mode persistence and migration ------------------------------------------------

test('persistence: each of the three modes is saved and restored on the next launch', () => {
  for (const mode of ['manual', 'sequence', 'assisted', 'sequence', 'manual']) {
    setSwitchMode(makeSim('flat').world, mode);
    assert.equal(localStorage.getItem('jump.switchMode'), mode);
    assert.equal(switchMode(makeSim('tutorial').world), mode, `restored ${mode}`);
  }
});

test('migration: legacy auto-swap off -> manual, on -> assisted, written once; never into sequence', () => {
  for (const [legacy, mode] of [['0', 'manual'], ['1', 'assisted']]) {
    resetStorage();
    localStorage.setItem('jump.autoSwap', legacy);
    assert.equal(arsenal.loadSwitchMode(), mode);
    assert.equal(localStorage.getItem('jump.switchMode'), mode);
  }
  // Once migrated, the new key wins over a later legacy value.
  localStorage.setItem('jump.autoSwap', '0');
  assert.equal(arsenal.loadSwitchMode(), 'assisted');
  // Choosing sequence keeps the legacy key as the last manual/assisted choice for older builds.
  setSwitchMode(makeSim('flat').world, 'sequence');
  assert.equal(localStorage.getItem('jump.switchMode'), 'sequence');
  assert.ok(['0', '1'].includes(localStorage.getItem('jump.autoSwap')));
});

test('missing or corrupt saved values fall back to Assisted; unavailable storage never throws', () => {
  for (const bad of ['', 'SEQUENCE', 'auto', '{"mode":"manual"}', 'null', 'undefined', '1']) {
    resetStorage();
    localStorage.setItem('jump.switchMode', bad);
    assert.equal(arsenal.loadSwitchMode(), 'assisted', JSON.stringify(bad));
  }
  const real = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {}, clear() {} };
  try {
    assert.equal(arsenal.loadSwitchMode(), 'assisted');
    const s = makeSim('flat');
    assert.equal(switchMode(s.world), 'assisted');
    setSwitchMode(s.world, 'manual');
    assert.equal(switchMode(s.world), 'manual', 'still applied for the session');
  } finally {
    globalThis.localStorage = real;
  }
});

test('session overrides (?switch=, dev key O) are never saved and survive level loads', () => {
  setSwitchMode(makeSim('flat').world, 'manual');
  const s = makeSim('flat');
  setSwitchMode(s.world, 'sequence', { save: false });
  assert.equal(localStorage.getItem('jump.switchMode'), 'manual');
  game.loadLevel(s.world, 'tutorial');
  assert.equal(switchMode(s.world), 'sequence', 'session override kept across a level load');
  assert.equal(switchMode(makeSim('flat').world), 'sequence', 'and for new worlds in this session');
  // A choice in the settings menu replaces the override and is saved.
  setSwitchMode(s.world, 'assisted');
  assert.equal(localStorage.getItem('jump.switchMode'), 'assisted');
  assert.equal(switchMode(makeSim('flat').world), 'assisted');
});

// ---- Settings menu: keyboard, mouse-free and (mocked) gamepad navigation ----------------------

function menuDriver(kind) {
  globalThis.devicePixelRatio ??= 1; // browser global read by the menu's mouse hit test
  const env = padInput();
  const s = settled('flat');
  const menu = createMenu();
  const chosen = [];
  const actions = {
    stationList: () => [], resume() {}, restart() {}, tutorial() {}, test() {}, help() {},
    setSwitchMode: m => { chosen.push(m); setSwitchMode(s.world, m); },
  };
  openMenu(menu);
  const KEY = { up: 'ArrowUp', down: 'ArrowDown', confirm: 'Enter', back: 'Escape' };
  const PAD = { up: 12, down: 13, confirm: 0, back: 1 };
  const press = action => {
    if (kind === 'pad') {
      env.button(PAD[action], true);
      env.poll();
      updateMenu(menu, env.input, s.world, actions);
      env.input.endStep();
      env.button(PAD[action], false);
      env.poll();
      env.input.endStep();
    } else {
      env.input.press(KEY[action]);
      updateMenu(menu, env.input, s.world, actions);
      env.input.endStep();
      env.input.down.delete(KEY[action]);
    }
  };
  return { s, menu, press, chosen };
}

for (const kind of ['keyboard', 'pad']) {
  test(`menu: Weapon switching selector works with the ${kind === 'pad' ? 'gamepad (mocked)' : 'keyboard'}`, () => {
    resetStorage();
    const { s, menu, press, chosen } = menuDriver(kind);
    // Main menu: Resume, Loadout, Weapon switching (no stations in 'flat').
    press('down');
    press('down');
    press('confirm');
    assert.equal(menu.screen, 'switching');
    assert.equal(menu.cursor, 1, 'opens on the current mode (assisted)');
    press('down');
    press('confirm');
    assert.deepEqual(chosen, ['sequence']);
    assert.equal(switchMode(s.world), 'sequence');
    assert.equal(localStorage.getItem('jump.switchMode'), 'sequence');
    assert.equal(menu.screen, 'main', 'back on the main menu');
    assert.equal(menu.cursor, 2, 'cursor on Weapon switching');
    // Wraps around: sequence -> (down) manual.
    press('confirm');
    assert.equal(menu.cursor, 2);
    press('down');
    press('confirm');
    assert.equal(switchMode(s.world), 'manual');
    // Back leaves without changing anything.
    press('confirm');
    press('up');
    press('back');
    assert.equal(menu.screen, 'main');
    assert.equal(switchMode(s.world), 'manual');
    assert.equal(menu.open, true);
  });
}

// ---- Mode transitions during play -------------------------------------------------------------

function snapshot(s) {
  const a = s.world.arsenal;
  return JSON.stringify({
    charges: s.p.charges, cd: a.cd, index: a.index, order: a.order,
    hook: !!a.states.hook.hook, sword: s.world.sword && s.world.sword.cooldown, ability: s.p.ability && s.p.ability.kind,
    rockets: a.states.rpg.rockets.length, vx: s.p.vx, vy: s.p.vy,
  });
}

test('changing mode mid-play: no refill, no cooldown reset, no stale swap, no fire, hook intact', () => {
  resetStorage();
  const s = settled('wall');
  s.select('rpg');
  s.aimDeg(180);
  s.input.tap('fire');
  s.step(1); // RPG cooldown running, a rocket in flight
  s.select('pistol');
  s.input.tap('fire');
  s.step(1); // pistol empty (assisted swapped to the sniper)
  s.p.charges.machinegun = 17;
  s.select('hook');
  s.aimDeg(0);
  s.input.tap('fire');
  s.step(3); // hook out towards the wall
  assert.ok(s.world.arsenal.states.hook.hook, 'hook active');
  const before = snapshot(s);
  for (const m of ['manual', 'sequence', 'assisted', 'sequence', 'manual', 'assisted']) {
    setSwitchMode(s.world, m);
    assert.equal(snapshot(s), before, `-> ${m}`);
    assert.equal(s.world.arsenal.pendingSwap, false);
    assert.deepEqual(s.world.arsenal.seq, { armed: null, fired: false });
  }
  // The hook resolves normally afterwards; sequence armed before the change cannot advance it.
  setSwitchMode(s.world, 'sequence');
  s.until(t => !t.world.arsenal.states.hook.hook, 400);
  s.step(2);
  assert.equal(cur(s), 'hook', 'no advance from a hook fired before the mode change');
  assert.equal(s.p.ability, null);
});

test('mode change while the MG trigger is held: the held press never fires a different weapon', () => {
  resetStorage();
  const s = settled('flat');
  s.select('machinegun');
  hover(s, s.p.x + 4, 10 * TILE);
  s.aimDeg(90);
  s.input.hold('fire');
  s.step(20);
  const rockets = () => s.world.arsenal.states.rpg.rockets.length;
  setSwitchMode(s.world, 'sequence');
  s.step(5);
  // Sequence with the release rule: releasing the trigger hands over to the RPG...
  s.input.release('fire');
  s.step(1);
  assert.equal(cur(s), 'rpg');
  assert.equal(rockets(), 0);
  assert.ok(s.p.charges.machinegun > 0, 'rest of the magazine kept');
});

// ---- HUD C rendering --------------------------------------------------------------------------

const ICON_ID = new Map();
for (const w of arsenal.WEAPONS) ICON_ID.set(ART[w.icon][0], w.id);
ICON_ID.set(ART.icon_sword[0], 'sword');

function renderHud(world, S) {
  const draws = [], texts = [];
  const t = { font: 'bold 12px monospace', globalAlpha: 1, measureText: s => ({ width: s.length * 6 }) };
  const ctx = new Proxy(t, {
    get: (o, k) => {
      if (k === 'drawImage') return (img, x, y, w, h) => draws.push({ id: ICON_ID.get(img) || '?', x, y, w, h, alpha: o.globalAlpha });
      if (k === 'fillText') return str => texts.push(str);
      return k in o ? o[k] : () => {};
    },
    set: (o, k, v) => { o[k] = v; return true; },
  });
  drawHud({ ctx, scale: S, offX: 0, offY: 0 }, world, false);
  return { icons: draws.filter(d => d.id !== '?' && d.id !== 'sword'), sword: draws.filter(d => d.id === 'sword'), texts };
}

function hudCase(mode, setup) {
  resetStorage();
  const s = settled('flat');
  setSwitchMode(s.world, mode);
  setup(s);
  return s;
}

test('HUD C draws the current weapon and the next weapon in every switching mode (crisp, smaller)', () => {
  HUD.mode = 'C';
  for (const mode of ['manual', 'assisted', 'sequence']) {
    for (const id of ['rpg', 'hook', 'pistol', 'sniper', 'machinegun']) {
      for (const S of [1, 2, 3, 4, 5]) {
        const s = hudCase(mode, t => t.select(id));
        const pr = predictNext(s.world);
        const { icons, sword } = renderHud(s.world, S);
        assert.equal(icons.length, 2, `${mode} ${id} S${S}: current + next`);
        assert.equal(icons[0].id, id);
        assert.equal(icons[1].id, pr.weapon.id);
        assert.notEqual(icons[1].id, id, 'never the current weapon twice');
        assert.equal(sword.length, 1, 'sword indicator still separate');
        assert.ok(icons[1].w <= icons[0].w && (S < 3 || icons[1].w < icons[0].w), 'next is smaller (S>=3) or equal');
        assert.equal(icons[1].w % 12, 0, 'integer art scale');
        assert.ok(icons[1].w >= 12, 'readable');
        assert.ok(icons[1].x > icons[0].x && sword[0].x > icons[1].x, 'order: current > next > sword');
      }
    }
  }
});

test('HUD C semantics: manual cycle, assisted target, sequence next; no false auto promise', () => {
  HUD.mode = 'C';
  // Manual: forward cycle, wraps from the last slot.
  let s = hudCase('manual', t => t.select('machinegun'));
  let r = renderHud(s.world, 4);
  assert.equal(r.icons[1].id, 'rpg');
  assert.ok(!r.texts.some(x => /NEXT/.test(x)), 'manual makes no promise');
  // Assisted with a magazine weapon: the auto-swap target, promised only "if empty".
  s = hudCase('assisted', t => { t.select('pistol'); t.p.charges.sniper = 0; });
  r = renderHud(s.world, 4);
  assert.equal(r.icons[1].id, 'machinegun', 'skips the empty sniper like the auto-swap does');
  assert.ok(r.texts.includes('NEXT IF EMPTY'));
  // Assisted with the RPG (never auto-swaps): preview of the target, no promise text.
  s = hudCase('assisted', t => t.select('rpg'));
  r = renderHud(s.world, 4);
  assert.equal(r.icons[1].id, 'hook');
  assert.ok(!r.texts.some(x => /NEXT/.test(x)));
  // Sequence: the real next slot, even when it is empty (dimmed), with its rule.
  s = hudCase('sequence', t => { t.select('pistol'); t.p.charges.sniper = 0; });
  r = renderHud(s.world, 4);
  assert.equal(r.icons[1].id, 'sniper');
  assert.equal(r.icons[1].alpha, 0.5, 'unavailable next is dimmed, still visible');
  assert.ok(r.texts.includes('NEXT WHEN EMPTY'));
  assert.ok(r.texts.includes('NEXT RELOADS ON LANDING'), 'says how the empty next comes back');
  s = hudCase('sequence', t => t.select('machinegun'));
  assert.ok(renderHud(s.world, 4).texts.includes('NEXT ON RELEASE'));
});

test('HUD C: reordered loadout, nothing else loaded, one weapon, no weapons', () => {
  HUD.mode = 'C';
  resetStorage();
  localStorage.setItem('jump.loadout', JSON.stringify(['pistol', 'rpg', 'machinegun', 'hook', 'sniper']));
  let s = settled('flat');
  s.select('sniper');
  let r = renderHud(s.world, 4);
  assert.equal(r.icons[1].id, 'pistol', 'reordered: the last slot wraps to the first');
  // Assisted, every other weapon empty: next is shown as unavailable, never as a promise.
  resetStorage();
  defineLevel('appr_guns', { cols: 60, rows: 40, weapons: ['pistol', 'sniper'],
    solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39]], spawn: { x: 20 * TILE, bottom: 36 * TILE } });
  s = settled('appr_guns');
  s.select('pistol');
  s.p.charges.sniper = 0;
  assert.equal(predictNext(s.world).kind, 'none');
  r = renderHud(s.world, 4);
  assert.equal(r.icons[1].id, 'sniper');
  assert.equal(r.icons[1].alpha, 0.5);
  assert.ok(!r.texts.includes('NEXT IF EMPTY'));
  // One weapon: intentional empty state (no next box), sword still drawn.
  defineLevel('appr_one', { cols: 60, rows: 40, weapons: ['pistol'],
    solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39]], spawn: { x: 20 * TILE, bottom: 36 * TILE } });
  for (const mode of ['manual', 'assisted', 'sequence']) {
    s = settled('appr_one');
    setSwitchMode(s.world, mode);
    r = renderHud(s.world, 4);
    assert.equal(r.icons.length, 1);
    assert.equal(r.sword.length, 1);
  }
  // No weapons (tutorial start): no weapon boxes, no errors.
  s = makeSim('tutorial');
  r = renderHud(s.world, 4);
  assert.equal(r.icons.length, 0);
});

test('HUD C stays correct through rapid switching, mode changes, respawn and level changes', () => {
  HUD.mode = 'C';
  resetStorage();
  const s = settled('wall');
  const check = label => {
    const pr = predictNext(s.world), r = renderHud(s.world, 4);
    assert.equal(r.icons[0].id, cur(s), label);
    assert.equal(r.icons.length, pr.weapon ? 2 : 1, label);
    if (pr.weapon) assert.notEqual(r.icons[1].id, cur(s), label);
  };
  for (let i = 0; i < 40; i++) {
    s.input.tap(i % 3 ? 'next' : 'prev');
    s.step(1);
    check(`rapid ${i}`);
    if (i % 7 === 0) { setSwitchMode(s.world, ['manual', 'assisted', 'sequence'][i % 3]); check(`mode ${i}`); }
  }
  // Hook active (flying / latched): still current + next, in every mode.
  for (const m of ['manual', 'assisted', 'sequence']) {
    setSwitchMode(s.world, 'manual');
    s.select('hook');
    setSwitchMode(s.world, m);
    s.aimDeg(0);
    s.input.tap('fire');
    s.step(1);
    assert.ok(s.world.arsenal.states.hook.hook, `hook out (${m})`);
    check(`hook active (${m})`);
    s.input.tap('release');
    s.until(t => !t.world.arsenal.states.hook.hook, 300);
    s.step(60); // the hook's own cooldown (independent cooldowns)
  }
  game.respawn(s.world);
  check('respawn');
  game.loadLevel(s.world, 'test');
  check('level change');
  game.goToStation(s.world, 2);
  check('station');
});

// ---- Camera D framing ---------------------------------------------------------------------------

function inView(s) {
  const { cam, level, player: p } = s.world, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  assert.ok(cam.x >= -0.01 && cam.x <= level.width - config.VIEW_W + 0.01, `cam.x ${cam.x}`);
  assert.ok(cam.y >= -0.01 && cam.y <= level.height - config.VIEW_H + 0.01, `cam.y ${cam.y}`);
  assert.ok(cx >= cam.x && cx <= cam.x + config.VIEW_W && cy >= cam.y && cy <= cam.y + config.VIEW_H, 'player on screen');
}

test('Camera D: tutorial run stays inside the level bounds with the player on screen', () => {
  const s = makeSim('tutorial');
  assert.equal(config.VIEW_W, 480);
  s.input.hold('right');
  for (let i = 0; i < 2400; i++) {
    if (i % 50 === 0) s.input.tap('jump');
    s.step(1);
    inView(s);
  }
  game.respawn(s.world);
  s.step(30);
  inView(s);
  assert.equal(config.VIEW_W, 480, 'respawn keeps the wide view');
});

test('Camera D: every test-room station, aiming in all directions', () => {
  const s = makeSim('test');
  for (let i = 0; i < game.stations(s.world).length; i++) {
    game.goToStation(s.world, i);
    s.settle(300);
    for (const deg of [0, 90, 180, -90]) {
      s.aimDeg(deg);
      s.step(60);
      inView(s);
    }
    assert.deepEqual([config.VIEW_W, config.VIEW_H], [480, 270]);
  }
});

// ---- MG ground default ----------------------------------------------------------------------

test('MG ground is active by default: same trajectory as explicit ground, differs from current', () => {
  const run = mode => {
    const was = MACHINEGUN.airMode;
    if (mode) MACHINEGUN.airMode = mode;
    try {
      const s = makeSim('mg_lab');
      s.settle();
      s.select('machinegun');
      s.place(10 * TILE, 36 * TILE - 3 * TILE);
      s.p.grounded = false;
      s.aimDeg(90);
      s.input.hold('fire');
      const ys = [];
      let grounded = false;
      s.step(Math.round(1.2 / STEP), t => { ys.push(t.p.y.toFixed(4)); grounded ||= t.p.grounded; });
      return { ys: ys.join(), grounded, vx: s.p.vx };
    } finally {
      MACHINEGUN.airMode = was;
    }
  };
  const def = run(null), ground = run('ground'), current = run('current');
  assert.equal(def.ys, ground.ys);
  assert.notEqual(def.ys, current.ys);
  assert.equal(def.grounded, false, 'hovering never counts as grounded');
  assert.equal(def.vx, 0, 'no horizontal speed added');
});
