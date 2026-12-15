// Weapon switching modes (M2 phase 7) and HUD truthfulness (phase 6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, defineLevel, settled, hover, TILE, arsenal, game } from '../support/helpers.mjs';
import { resetStorage } from '../support/harness.mjs';
import { ARSENAL, PISTOL, RPG } from '../../js/tuning.js';
import { HUD, HUD_MODES } from '../../js/config.js';

const { setSwitchMode, switchMode, predictNext, waitState, sequenceRule } = arsenal;
const cur = s => s.world.arsenal.slots[s.world.arsenal.index].id;

function seqSim(level = 'flat') {
  resetStorage();
  const s = settled(level);
  setSwitchMode(s.world, 'sequence');
  return s;
}

function shoot(s, deg) {
  s.aimDeg(deg);
  s.input.tap('fire');
  s.step(1);
}

test.afterEach(() => {
  // Leave no sequence session behind for other tests in this file.
  const s = makeSim('flat');
  setSwitchMode(s.world, 'assisted');
  resetStorage();
});

// M2.1: all three modes are saved under jump.switchMode. The legacy boolean jump.autoSwap is
// migrated once ('0' manual, '1' assisted); after that the new key wins. Until M2.1 this test
// re-read the legacy key every time and sequence was never saved.
test('modes: fresh profile is assisted; legacy auto-swap migrates once; sequence is never migrated', () => {
  resetStorage();
  assert.equal(switchMode(makeSim('flat').world), 'assisted');
  for (const [legacy, mode] of [['0', 'manual'], ['1', 'assisted']]) {
    resetStorage();
    localStorage.setItem('jump.autoSwap', legacy);
    assert.equal(switchMode(makeSim('flat').world), mode);
    assert.equal(localStorage.getItem('jump.switchMode'), mode, 'migrated value saved');
  }
  for (const legacy of ['2', 'sequence', 'true', '']) {
    resetStorage();
    localStorage.setItem('jump.autoSwap', legacy);
    assert.equal(switchMode(makeSim('flat').world), 'assisted', `legacy ${JSON.stringify(legacy)}`);
  }
});

test('legacy settings: entering and leaving sequence never rewrites the saved preference or the loadout', () => {
  for (const saved of ['0', '1']) {
    resetStorage();
    localStorage.setItem('jump.autoSwap', saved);
    localStorage.setItem('jump.loadout', JSON.stringify(['pistol', 'sniper', 'rpg', 'hook', 'machinegun']));
    const s = makeSim('flat');
    s.settle();
    const before = localStorage.getItem('jump.loadout');
    setSwitchMode(s.world, 'sequence');
    assert.equal(localStorage.getItem('jump.autoSwap'), saved);
    // Play a full cycle in sequence mode.
    for (let i = 0; i < 6; i++) { hover(s); game.refillAll(s.world); shoot(s, 90); s.step(100); }
    assert.equal(localStorage.getItem('jump.loadout'), before, 'loadout order untouched');
    assert.equal(localStorage.getItem('jump.autoSwap'), saved, 'still the saved preference');
    // The session survives a level load, and leaving restores the saved mode.
    game.loadLevel(s.world, 'flat');
    assert.equal(switchMode(s.world), 'sequence');
    setSwitchMode(s.world, saved === '1' ? 'assisted' : 'manual');
    assert.equal(localStorage.getItem('jump.autoSwap'), saved);
  }
});

// Play-test (Dec 2026): in sequence mode the player can still pick a weapon; the sequence goes on
// from the picked one.
test('sequence: the player can still pick a weapon (keys, Q/E and wheel); the sequence goes on from it', () => {
  const s = seqSim();
  const slots = () => s.world.arsenal.slots.map(w => w.id);
  s.input.tap('slot3'); s.step(1);
  assert.equal(cur(s), slots()[2]);
  s.input.tap('next'); s.step(1);
  assert.equal(cur(s), slots()[3]);
  s.input.tap('prev'); s.step(1);
  assert.equal(cur(s), slots()[2]);
  s.input.wheel = 1; s.step(1);
  assert.equal(cur(s), slots()[3]);
  assert.equal(s.world.stats.manualSwitches, 4);
  assert.equal(s.world.stats.blockedSwitches || 0, 0);
});

// Pinned to the MG 'empty' variant (the M2 default). M2.1 made 'release' the default; it has its
// own test below.
test('sequence rules (MG "empty" variant): pistol/sniper/RPG after the shot, MG when empty, hook after it resolves', () => {
  const was = ARSENAL.sequenceMg;
  ARSENAL.sequenceMg = 'empty';
  try { sequenceRulesEmptyVariant(); } finally { ARSENAL.sequenceMg = was; }
});

function sequenceRulesEmptyVariant() {
  assert.deepEqual(['rpg', 'hook', 'pistol', 'sniper', 'machinegun'].map(id => sequenceRule(arsenal.WEAPONS.find(w => w.id === id))),
    ['shot', 'resolved', 'empty', 'shot', 'empty']);
  // RPG -> hook
  const s = seqSim('wall');
  assert.equal(cur(s), 'rpg');
  shoot(s, 180);
  assert.equal(cur(s), 'hook');
  // Hook fired at the wall: no advance while the hook is out (flying, latched, pulling).
  shoot(s, 0);
  let maxSteps = 0;
  while (s.world.arsenal.states.hook.hook && maxSteps++ < 300) {
    assert.equal(cur(s), 'hook', 'no advance while the hook is unresolved');
    s.step(1);
  }
  s.step(1);
  assert.equal(cur(s), 'pistol', 'advances once the hook interaction has resolved');
  assert.equal(s.world.arsenal.states.hook.hook, null);
  // Pistol (2 rounds, advances when empty) -> sniper (on the shot) -> MG.
  hover(s);
  shoot(s, 90);
  assert.equal(cur(s), 'pistol', 'pistol stays selected after first shot');
  s.step(Math.ceil(PISTOL.cooldown * 120));
  shoot(s, 90);
  assert.equal(cur(s), 'sniper', 'pistol advances after second shot empties it');
  shoot(s, 90);
  assert.equal(cur(s), 'machinegun');
  // MG: a partial burst does not advance; emptying the magazine does.
  hover(s, s.p.x + 4, 10 * TILE);
  s.aimDeg(90);
  s.input.hold('fire');
  s.step(20);
  s.input.release('fire');
  s.step(2);
  assert.equal(cur(s), 'machinegun', 'partial magazine: stays on the MG');
  s.input.hold('fire');
  s.until(t => cur(t) !== 'machinegun', 400);
  assert.equal(s.p.charges.machinegun, 0);
  assert.equal(cur(s), 'rpg', 'wraps around to the first slot');
}

test('sequence: a held trigger never fires the next weapon (MG -> RPG)', () => {
  const s = seqSim();
  s.select('machinegun');
  hover(s, s.p.x + 4, 10 * TILE);
  s.aimDeg(90);
  s.input.hold('fire');
  s.until(t => cur(t) === 'rpg', 400);
  const rockets = () => s.world.arsenal.states.rpg.rockets.length;
  s.step(60);
  assert.equal(rockets(), 0, 'the held MG trigger did not fire the RPG');
  s.input.release('fire');
  s.step(1);
  s.input.tap('fire');
  s.step(1);
  assert.equal(rockets() + (s.world.lastBlast ? 1 : 0) > 0, true, 'a fresh press fires it');
});

test('sequence MG variant "release" (approved default): each burst is one step (trap risk removed)', () => {
  assert.equal(ARSENAL.sequenceMg, 'release', 'M2.1 default');
  const was = ARSENAL.sequenceMg;
  ARSENAL.sequenceMg = 'release';
  try {
    const s = seqSim();
    s.select('machinegun');
    hover(s, s.p.x + 4, 10 * TILE);
    s.aimDeg(90);
    s.input.hold('fire');
    s.step(15);
    assert.equal(cur(s), 'machinegun');
    s.input.release('fire');
    s.step(1);
    assert.equal(cur(s), 'rpg');
    assert.ok(s.p.charges.machinegun > 0, 'magazine kept for the next cycle');
  } finally {
    ARSENAL.sequenceMg = was;
  }
});

test('sequence: no skipping. An empty next weapon is waited for (feedback) until it reloads', () => {
  const s = seqSim();
  s.select('pistol');
  hover(s, s.p.x, 20 * TILE);
  s.p.charges.pistol = 1;
  shoot(s, 180); // pistol -> sniper
  shoot(s, 180); // sniper -> MG
  s.p.charges.machinegun = 1;
  shoot(s, 90); // MG empty -> RPG
  assert.equal(cur(s), 'rpg');
  s.step(Math.ceil(RPG.cooldown * 120)); // RPG cooldown
  shoot(s, 0); // rocket into open air: RPG -> hook
  assert.equal(cur(s), 'hook');
  shoot(s, -90); // hook flies up, misses, retracts -> resolves
  s.p.charges.pistol = 0;
  s.p.chargeT.pistol = -PISTOL.reloadDelay;
  s.until(t => cur(t) !== 'hook', 400);
  assert.equal(cur(s), 'pistol', 'the empty pistol is next: not skipped');
  assert.equal(waitState(s.world).kind, 'reload');
  // Pressing fire while waiting: a dry click, counted as an unavailable attempt, no switch.
  shoot(s, 90);
  assert.equal(cur(s), 'pistol');
  assert.equal(s.world.stats.unavailable, 1);
  s.until(t => !waitState(t.world), 400);
  assert.ok(s.p.charges.pistol >= 1, 'deterministic recovery: pistol reloads');
  assert.ok(s.world.stats.waitTime > 0);
});

test('sequence: no loops, no duplication, no cooldown circumvention', () => {
  const s = seqSim();
  const ch0 = { ...s.p.charges };
  // Switching itself never changes ammunition.
  setSwitchMode(s.world, 'sequence');
  assert.deepEqual(s.p.charges, ch0);
  // Hammering fire for 3 s: every advance needs a real shot (or a hook resolution).
  let shots = 0, advances = 0, last = cur(s);
  const cd = { ...s.world.arsenal.cd };
  for (let i = 0; i < 360; i++) {
    const before = s.world.arsenal.cd[cur(s)];
    s.aimDeg(i % 2 ? 90 : 180);
    s.input.tap('fire');
    s.step(1);
    if (s.world.arsenal.cd[last] > before) shots++;
    if (cur(s) !== last) { advances++; last = cur(s); }
  }
  assert.ok(advances <= shots + 1, `advances ${advances} vs shots ${shots}`);
  assert.ok(cd);
  // A weapon cannot fire again before its own cooldown, however fast the sequence comes back
  // to it: a two-weapon loadout RPG -> pistol -> RPG returns within two steps.
  resetStorage();
  defineLevel('seq_two', { cols: 60, rows: 40, weapons: ['rpg', 'pistol'],
    solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39]], spawn: { x: 20 * TILE, bottom: 36 * TILE } });
  const s2 = makeSim('seq_two');
  s2.settle();
  setSwitchMode(s2.world, 'sequence');
  const blasts = () => s2.world.stats.fired?.rpg || 0;
  shoot(s2, 180); // RPG
  assert.equal(cur(s2), 'pistol');
  s2.p.charges.pistol = 1;
  shoot(s2, 180); // pistol (empties)
  assert.equal(cur(s2), 'rpg', 'back to the RPG two steps later');
  const n = blasts();
  shoot(s2, 180);
  assert.equal(blasts(), n, 'RPG still on its own cooldown: no shot');
  assert.equal(cur(s2), 'rpg', 'and no advance without a shot');
  s2.step(Math.ceil(RPG.cooldown * 120));
  shoot(s2, 180);
  assert.equal(blasts(), n + 1, 'fires once its cooldown is over');
});

test('sequence: hook state never leaks; respawn restarts the sequence at slot 1', () => {
  const s = seqSim('wall');
  s.select('hook');
  shoot(s, 0);
  assert.ok(s.world.arsenal.states.hook.hook);
  s.input.tap('slot3');
  s.step(1);
  assert.equal(cur(s), 'hook', 'cannot switch away from an unresolved hook');
  s.input.tap('release');
  s.step(1);
  s.until(t => !t.world.arsenal.states.hook.hook, 200);
  s.step(1);
  assert.equal(cur(s), 'pistol');
  assert.equal(s.p.ability, null);
  game.respawn(s.world);
  assert.equal(cur(s), 'rpg');
});

test('assisted mode is unchanged: emptying the pistol selects the next loaded weapon', () => {
  resetStorage();
  const s = settled();
  assert.equal(switchMode(s.world), 'assisted');
  s.select('pistol');
  hover(s);
  s.p.charges.pistol = 1;
  shoot(s, 180);
  assert.equal(cur(s), 'sniper');
  assert.equal(s.world.stats.autoSwitches, 1);
  // Manual: no switch.
  localStorage.setItem('jump.autoSwap', '0');
  const m = settled();
  m.select('pistol');
  hover(m);
  m.p.charges.pistol = 1;
  shoot(m, 180);
  assert.equal(cur(m), 'pistol');
});

// HUD truthfulness: whenever an automatic switch happens, the prediction shown on the frame
// before named exactly that weapon; when it predicted no switch, none happened.
test('HUD C prediction always matches the switch that actually happens (assisted and sequence)', () => {
  for (const mode of ['assisted', 'sequence', 'manual']) {
    resetStorage();
    const s = settled('wall');
    setSwitchMode(s.world, mode);
    let seed = 3, checked = 0;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 2400; i++) {
      const pr = predictNext(s.world), before = cur(s), autos = s.world.stats.autoSwitches;
      if (pr.weapon) assert.notEqual(pr.weapon.id, before, `${mode}: next is the current weapon`);
      const r = rnd();
      if (r < 0.05) s.input.tap('jump');
      if (r > 0.9) { s.aimDeg(Math.floor(rnd() * 360)); s.input.tap('fire'); }
      if (r > 0.6 && r < 0.62) s.input.hold('fire');
      if (r > 0.62 && r < 0.7) s.input.release('fire');
      if (mode !== 'sequence' && r > 0.85 && r < 0.86) s.input.tap(`slot${1 + Math.floor(rnd() * 5)}`);
      if (i % 600 === 0) game.refillAll(s.world);
      s.step(1);
      if (s.world.stats.autoSwitches > autos) {
        checked++;
        assert.ok(pr.weapon, `${mode}: a switch happened but none was predicted (${pr.kind})`);
        assert.equal(cur(s), pr.weapon.id, `${mode}: predicted ${pr.weapon.id}, got ${cur(s)} (from ${before})`);
      }
      // M2.1: a preview (auto false: manual cycle, assisted RPG/hook order, nothing loaded) never
      // switches by itself.
      if (!pr.auto) assert.equal(s.world.stats.autoSwitches, autos, `${mode}: ${pr.kind} (preview) but switched`);
    }
    if (mode !== 'manual') assert.ok(checked > 3, `${mode}: exercised ${checked} automatic switches`);
  }
});

test('HUD modes render without errors in every switching mode (A, B, C)', async () => {
  const { drawHud } = await import('../../js/ui/hud.js');
  const calls = [];
  const ctx = new Proxy({ font: 'bold 12px monospace', measureText: () => ({ width: 10 }) }, {
    get: (t, k) => (k in t ? t[k] : (...a) => { calls.push(k); }),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const screen = { ctx, scale: 3, offX: 0, offY: 0 };
  for (const mode of ['manual', 'assisted', 'sequence']) {
    const s = settled();
    setSwitchMode(s.world, mode);
    for (const h of HUD_MODES) {
      HUD.mode = h;
      for (const id of ['rpg', 'hook', 'pistol', 'sniper', 'machinegun']) {
        s.world.arsenal.index = s.world.arsenal.slots.findIndex(w => w.id === id);
        s.p.charges.pistol = 0;
        drawHud(screen, s.world, false);
      }
    }
  }
  HUD.mode = 'A';
  assert.ok(calls.includes('drawImage'));
});
