// The Unending Works: guns are world discoveries kept forever. Start with the sword only; switching
// modes and the custom order apply to owned guns only; zero- and one-gun states never crash or
// switch. Real input through ScriptInput (fire / next / prev / slotN / wheel / sword).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, col } from '../../support/works-kit.mjs';
import { arsenal, makeSim } from '../../support/harness.mjs';

const MODES = ['manual', 'assisted', 'sequence'];
const ids = s => s.world.arsenal.slots.map(w => w.id);
const cur = s => { const w = arsenal.currentWeapon(s.world); return w && w.id; };
function mash(s) {
  const presses = ['fire', 'next', 'prev', 'slot1', 'slot2', 'slot3', 'slot4', 'slot9', 'release'];
  for (const a of presses) { s.input.tap(a); s.step(1); }
  s.input.wheel = 1; s.step(1); s.input.wheel = -3; s.step(1);
  s.input.hold('fire'); s.step(30); s.input.release('fire'); s.step(1);
}

test('guns: a new run starts with the sword only', () => {
  const s = makeSim('flat');
  const run = works.startWorks(s.world, 'new', { skipScene: true });
  assert.equal(run.guns.size, 0);
  assert.deepEqual(ids(s), []);
  assert.equal(cur(s), null);
  assert.equal(arsenal.predictNext(s.world).kind, 'single');
  assert.ok(s.world.sword, 'the sword is its own action');
  s.step(30);
  s.aim(1, 0);
  s.input.tap('sword'); s.step(1);
  assert.ok(s.world.sword.slash, 'the sword works with no gun');
});

test('guns: pickups grant permanently (death, empty magazine and reload keep them)', () => {
  const s = worksSim('ZP');
  s.at(18); s.input.hold('right');
  s.until(x => x.run.guns.has('pistol'), 600);
  s.input.release('right');
  assert.deepEqual(ids(s), ['pistol']);
  assert.equal(s.run.banner && s.run.banner.title, 'PISTOL FOUND');
  // Empty the magazine in the air: still owned.
  s.step(30);
  s.input.hold('jump'); s.step(10); s.input.release('jump');
  s.aim(0, 1);
  for (let i = 0; i < 6; i++) { s.input.tap('fire'); s.step(15); }
  assert.ok(arsenal.isEmpty(s.p, s.world.arsenal.slots[0]) || s.p.grounded, 'fired the magazine');
  assert.deepEqual(ids(s), ['pistol']);
  // Death keeps it.
  s.run.hp = 1;
  const c = s.center();
  s.world.damagePlayer(1, c.x + 4, c.y, 'test');
  s.idle();
  assert.deepEqual(ids(s), ['pistol']);
  assert.ok(s.run.guns.has('pistol'));
});

test('guns: zero guns, every switching mode: presses never crash and never switch', () => {
  const s = worksSim('ZF');
  for (const m of MODES) {
    arsenal.setSwitchMode(s.world, m, { save: false });
    assert.doesNotThrow(() => mash(s));
    assert.deepEqual(ids(s), []);
    assert.equal(cur(s), null);
    assert.equal(arsenal.predictNext(s.world).kind, 'single');
    assert.equal(arsenal.waitState(s.world), null);
  }
  assert.equal(s.world.stats.manualSwitches || 0, 0);
  assert.equal(s.world.stats.autoSwitches || 0, 0);
});

test('guns: one gun, every switching mode: never switches, never crashes', () => {
  const s = worksSim('ZF', { grant: { guns: ['sniper'] } });
  for (const m of MODES) {
    arsenal.setSwitchMode(s.world, m, { save: false });
    s.step(200);
    assert.doesNotThrow(() => mash(s));
    // Empty it in the air (assisted would auto-switch, sequence would advance: neither may).
    s.input.hold('jump'); s.step(8); s.input.release('jump');
    for (let i = 0; i < 4; i++) { s.input.tap('fire'); s.step(40); }
    assert.deepEqual(ids(s), ['sniper']);
    assert.equal(cur(s), 'sniper');
    assert.equal(s.world.arsenal.index, 0);
    assert.equal(arsenal.predictNext(s.world).kind, 'single');
    s.until(x => x.p.grounded, 300);
  }
  assert.equal(s.world.stats.manualSwitches || 0, 0);
  assert.equal(s.world.stats.autoSwitches || 0, 0);
});

test('guns: manual / assisted / sequence and custom order act on owned guns only', () => {
  const s = worksSim('ZF', { grant: { guns: ['pistol', 'machinegun', 'sniper'] } });
  const owned = new Set(['pistol', 'machinegun', 'sniper']);
  assert.deepEqual(new Set(ids(s)), owned);
  // Manual: next / prev / slots cycle the three owned guns only.
  arsenal.setSwitchMode(s.world, 'manual', { save: false });
  const seen = new Set();
  for (let i = 0; i < 7; i++) { s.input.tap('next'); s.step(1); seen.add(cur(s)); }
  assert.deepEqual(seen, owned);
  s.input.tap('slot4'); s.step(1);
  assert.ok(owned.has(cur(s)), 'slot 4 (no gun) does nothing');
  s.input.tap('slot1'); s.step(1);
  assert.equal(cur(s), ids(s)[0]);
  // Custom order (the menu's swapSlots): the new order shows only owned guns.
  const before = ids(s);
  arsenal.swapSlots(s.world, 0, 2);
  assert.deepEqual(ids(s), [before[2], before[1], before[0]]);
  assert.ok(!ids(s).includes('rpg') && !ids(s).includes('hook'));
  // Assisted: an emptied magazine selects the next owned, loaded gun.
  arsenal.setSwitchMode(s.world, 'assisted', { save: false });
  const pi = ids(s).indexOf('pistol');
  s.input.tap(`slot${pi + 1}`); s.step(1);
  assert.equal(cur(s), 'pistol');
  s.input.hold('jump'); s.step(8); s.input.release('jump');
  s.aim(0, 1);
  for (let i = 0; i < 5 && cur(s) === 'pistol'; i++) { s.input.tap('fire'); s.step(20); }
  assert.notEqual(cur(s), 'pistol', 'auto-switched when the pistol ran dry');
  assert.ok(owned.has(cur(s)));
  s.until(x => x.p.grounded, 300); s.step(30);
  // Sequence: a shot hands over to the next owned slot.
  arsenal.setSwitchMode(s.world, 'sequence', { save: false });
  arsenal.resetArsenal(s.world);
  const order = ids(s);
  assert.equal(cur(s), order[0]);
  s.step(200);
  s.aim(1, 0);
  s.input.tap('fire'); s.step(2); // a tap (the machine gun hands over on release)
  assert.equal(cur(s), order[1], 'sequence advanced to the next owned gun');
  s.input.tap('next'); s.step(1);
  assert.equal(cur(s), order[2 % order.length], 'the player can still pick the next gun in sequence');
});

test('guns: an early discovery (sniper first) does not break later pickups or the save', () => {
  const s = worksSim('ZP', { grant: { guns: ['sniper'] } });
  arsenal.setSwitchMode(s.world, 'assisted', { save: false });
  s.at(18); s.input.hold('right');
  s.until(x => x.p.x > col(30), 600);
  s.input.release('right');
  assert.deepEqual(new Set(ids(s)), new Set(['pistol', 'sniper']));
  assert.equal(cur(s), 'pistol', 'a new gun is selected when found');
  const rec = JSON.parse(globalThis.localStorage.getItem('jump.works.v1'));
  assert.deepEqual(rec.guns.sort(), ['pistol', 'sniper']);
  assert.ok(!rec.guns.includes('hook'));
});
