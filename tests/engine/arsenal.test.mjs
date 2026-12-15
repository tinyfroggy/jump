import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, settled, hover, fire, STEP, TILE, arsenal, game } from '../support/helpers.mjs';
import { resetStorage } from '../support/harness.mjs';
import { ARSENAL, PISTOL } from '../../js/tuning.js';

const W = id => arsenal.WEAPONS.find(w => w.id === id);
const current = s => s.world.arsenal.slots[s.world.arsenal.index].id;
const tallAir = () => hover(makeSim('tall'), 30 * TILE, 100 * TILE);

test('manual switching is instant and a shot on the same step uses the new weapon', () => {
  const s = settled();
  arsenal.setAutoSwap(s.world, false);
  s.select('rpg');
  s.input.tap('slot3');
  s.input.tap('fire');
  s.aimDeg(180);
  s.step(1);
  assert.equal(current(s), 'pistol');
  assert.equal(s.p.charges.pistol, PISTOL.rounds - 1);
  resetStorage();
});

test('custom slot order is saved and reloaded', () => {
  resetStorage();
  const s = settled();
  arsenal.swapSlots(s.world, 0, 4);
  const order = s.world.arsenal.slots.map(w => w.id);
  const t = settled();
  assert.deepEqual(t.world.arsenal.slots.map(w => w.id), order);
  resetStorage();
});

test('legacy loadouts with the sword migrate cleanly', () => {
  resetStorage();
  localStorage.setItem('jump.loadout', JSON.stringify(['sword', 'pistol', 'machinegun', 'rpg', 'hook']));
  const s = settled();
  const ids = s.world.arsenal.slots.map(w => w.id);
  assert.deepEqual(ids, ['pistol', 'sniper', 'machinegun', 'rpg', 'hook']);
  assert.deepEqual(JSON.parse(localStorage.getItem('jump.loadout')), ids, 'migrated order is saved back');
  assert.deepEqual(arsenal.migrateOrder(['sword', 'sword', 'bogus']), arsenal.WEAPONS.map(w => w.id));
  assert.deepEqual(arsenal.migrateOrder(null), arsenal.WEAPONS.map(w => w.id));
  resetStorage();
});

test('auto-swap on: an emptied weapon hands over to the next loaded one; off: it stays', () => {
  for (const on of [true, false]) {
    const s = tallAir();
    arsenal.setAutoSwap(s.world, on);
    s.p.charges.pistol = 1;
    fire(s, 'pistol', 180);
    s.step(1);
    assert.equal(current(s), on ? 'sniper' : 'pistol');
  }
  resetStorage();
});

test('auto-swap skips empty weapons and never loops', () => {
  const s = makeSim('tall');
  for (const id of ['rpg', 'hook']) s.world.arsenal.owned.delete(id);
  arsenal.giveWeapon(s.world, 'pistol');
  hover(s, 30 * TILE, 100 * TILE);
  arsenal.setAutoSwap(s.world, true);
  s.p.charges.sniper = 0;
  s.p.chargeT.sniper = -100;
  s.p.charges.machinegun = 0;
  s.p.chargeT.machinegun = -100;
  fire(s, 'pistol', 180);
  s.input.hold('fire');
  s.step(240);
  assert.equal(current(s), 'pistol', 'nothing loaded: stays put');
  assert.equal(s.world.arsenal.pendingSwap, false);
  resetStorage();
});

test('manual selection overrides a pending auto-swap', () => {
  const s = tallAir();
  arsenal.setAutoSwap(s.world, true);
  s.select('pistol');
  s.aimDeg(180);
  s.input.tap('fire');
  s.input.tap('slot5');
  s.step(1);
  assert.equal(current(s), 'machinegun');
  assert.equal(s.world.arsenal.pendingSwap, false);
  resetStorage();
});

test('independent cooldowns: RPG then pistol immediately, and the RPG cooldown keeps running', () => {
  assert.equal(ARSENAL.cooldownMode, 'independent');
  const s = settled();
  fire(s, 'rpg', 0);
  fire(s, 'pistol', 180);
  assert.equal(s.p.charges.pistol, PISTOL.rounds - 1, 'pistol fired the step after the RPG');
  const left = arsenal.cooldownLeft(s.world.arsenal, W('rpg'));
  s.step(Math.round(0.3 / STEP));
  assert.ok(Math.abs(arsenal.cooldownLeft(s.world.arsenal, W('rpg')) - (left - 0.3)) < 0.02);
});

test('shared cooldown mode still works for comparison', () => {
  const prev = ARSENAL.cooldownMode;
  ARSENAL.cooldownMode = 'shared';
  try {
    const s = settled();
    fire(s, 'rpg', 0);
    fire(s, 'pistol', 180);
    assert.equal(s.p.charges.pistol, PISTOL.rounds, 'blocked by the shared cooldown');
  } finally {
    ARSENAL.cooldownMode = prev;
  }
});

test('switching never resets ammo or cooldowns', () => {
  const s = tallAir();
  arsenal.setAutoSwap(s.world, false);
  fire(s, 'pistol', 180);
  const cd = arsenal.cooldownLeft(s.world.arsenal, W('pistol'));
  s.select('rpg');
  s.select('pistol');
  assert.equal(s.p.charges.pistol, PISTOL.rounds - 1);
  assert.equal(arsenal.cooldownLeft(s.world.arsenal, W('pistol')), cd);
  resetStorage();
});

test('one trigger press never fires two weapons', () => {
  const s = tallAir();
  arsenal.setAutoSwap(s.world, true);
  s.select('pistol');
  s.p.charges.pistol = 1;
  s.aimDeg(180);
  s.input.hold('fire');
  s.step(60);
  assert.equal(current(s), 'sniper', 'auto-swapped');
  assert.equal(s.p.charges.pistol, 0);
  assert.equal(s.p.charges.sniper, 1, 'the held press does not fire the sniper');
  s.input.release('fire');
  s.step(1);
  s.input.hold('fire');
  s.step(1);
  assert.equal(s.p.charges.sniper, 0, 'a new press does');
  resetStorage();
});

test('an empty weapon dry-fires without spending its cooldown', () => {
  const s = tallAir();
  arsenal.setAutoSwap(s.world, false);
  fire(s, 'sniper', 180);
  s.step(Math.round(1 / STEP));
  assert.equal(arsenal.cooldownLeft(s.world.arsenal, W('sniper')), 0);
  fire(s, 'sniper', 180);
  assert.equal(arsenal.cooldownLeft(s.world.arsenal, W('sniper')), 0);
  resetStorage();
});

test('player reset and level change clear weapon, sword and hostile state', () => {
  const s = makeSim('test');
  s.p.charges.pistol = 0;
  s.world.sword.cooldown = 0.3;
  s.world.hostiles.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1, owner: 'enemy', dead: false });
  game.respawn(s.world);
  assert.equal(s.p.charges.pistol, PISTOL.rounds);
  assert.equal(s.world.sword.cooldown, 0);
  assert.equal(s.world.hostiles.length, 0);
  s.world.stats.hits = 3;
  game.loadLevel(s.world, 'tutorial');
  assert.equal(s.world.stats.hits, 0);
  assert.equal(s.p.ability, null);
  assert.equal(s.p.invulnT, 0);
  assert.equal(s.world.arsenal.slots.length, 0, 'tutorial starts with no weapons');
  assert.equal(s.p.charges.sword, 1, 'but the sword is always there');
});
