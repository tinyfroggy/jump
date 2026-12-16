// The Unending Works: the Hook as an independent ability (js/works/abilities/hook.js).
// Real input through ScriptInput ('release' = RMB / pad B); flat test rooms from works-kit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, hookMod, col } from '../../support/works-kit.mjs';
import { arsenal } from '../../support/harness.mjs';
import { bindingOf, rebind, resetBindings, REMAPPABLE, DEFAULT_BINDINGS } from '../../../js/core/input.js';

const { hookPulling, WORKS_HOOK } = hookMod;

// ZH: block at cols 12..14 (rows 12..15), pillar at col 52 (rows 3..15). ZF: empty, walls 0 / 59.
function hookSim(room = 'ZH', at = 47) {
  const s = worksSim(room, { grant: { hook: true } });
  s.at(at);
  s.step(20);
  s.H = s.run.hook;
  return s;
}
const jump = (s, n = 10) => { s.input.hold('jump'); s.step(n); s.input.release('jump'); };
const fire = s => { s.input.tap('release'); s.step(1); };
const latchState = s => s.H.st.hook && s.H.st.hook.state;
// Airborne latch to the pillar (col 52) from col 47.
function airLatch(s) {
  jump(s);
  s.aim(1, -0.6);
  fire(s);
  const n = s.until(x => latchState(x) === 'latched', 120);
  assert.ok(n >= 0, 'the hook latched to the pillar');
  s.step(1);
}

test('hook: not owned, the action does nothing', () => {
  const s = worksSim('ZH');
  const H = s.run.hook;
  assert.equal(H.owned, false);
  s.at(47);
  jump(s);
  s.aim(1, -0.6);
  for (let i = 0; i < 5; i++) { fire(s); s.step(10); }
  assert.equal(H.st.hook, null);
  assert.equal(H.stats.fired, 0);
  assert.equal(H.spent, 0);
  assert.equal(s.p.ability, null);
});

test('hook: a latch spends the charge; a second press in the same airborne chain does not fire', () => {
  const s = hookSim();
  airLatch(s);
  assert.equal(s.H.spent, 1);
  assert.ok(hookPulling(s.world, s.H), 'pulling toward the anchor');
  s.until(x => !x.H.st.pull, 400);
  // Spent: presses in the air (past the fire cooldown) fire nothing.
  const fired = s.H.stats.fired;
  s.aim(1, -0.2);
  for (let i = 0; i < 4; i++) { assert.equal(s.p.grounded, false, 'still airborne'); fire(s); s.step(2); }
  assert.equal(s.H.stats.fired, fired, 'no fire while spent');
  assert.equal(s.H.st.hook, null);
  assert.equal(s.H.spent, 1);
});

test('hook: a miss and a cancel cost nothing', () => {
  // ZF: the wall at col 0 is far out of range from col 40: aiming left misses.
  const s = hookSim('ZF', 40);
  jump(s);
  s.aim(-1, 0);
  fire(s);
  assert.equal(latchState(s), 'fly');
  s.until(x => !x.H.st.hook, 300);
  assert.equal(s.H.stats.missed, 1);
  assert.equal(s.H.spent, 0, 'a miss is free');
  // Cancel: fire, then press again while the hook flies.
  s.step(30);
  s.aim(-1, 0);
  fire(s);
  assert.equal(latchState(s), 'fly');
  s.step(3);
  fire(s);
  assert.notEqual(latchState(s), 'fly');
  assert.equal(s.H.stats.cancelled, 1);
  assert.equal(s.H.spent, 0, 'a cancel before the latch is free');
  s.until(x => !x.H.st.hook, 300);
  assert.equal(s.H.spent, 0);
});

test('hook: release lets go of the pull (the latch stays spent)', () => {
  const s = hookSim();
  airLatch(s);
  s.step(4);
  assert.ok(hookPulling(s.world, s.H));
  s.step(15); // past the fire cooldown
  fire(s);
  assert.equal(hookPulling(s.world, s.H), false, 'released');
  assert.equal(s.p.ability, null);
  assert.equal(s.H.spent, 1, 'releasing never refunds the latch');
  // Falls and lands on the floor: the landing refreshes.
  s.until(x => x.p.grounded, 400);
  s.step(2);
  assert.equal(s.H.spent, 0, 'a stable landing refreshes');
});

test('hook: a hit interrupts the pull and does not refund the latch', () => {
  const s = hookSim();
  airLatch(s);
  s.step(3);
  assert.ok(hookPulling(s.world, s.H));
  const c = s.center();
  assert.equal(s.world.damagePlayer(1, c.x + 10, c.y, 'test'), true);
  assert.equal(s.run.hp, 2);
  assert.equal(hookPulling(s.world, s.H), false, 'the hit ended the pull');
  assert.equal(s.H.st.hook, null);
  assert.equal(s.p.ability, null);
  assert.equal(s.H.spent, 1, 'the latch was made: no refund');
  s.step(30);
  const fired = s.H.stats.fired;
  fire(s);
  assert.equal(s.H.stats.fired, fired, 'still spent in the air');
});

test('P4-1: a flipped-gravity landing on a stone ceiling refreshes the spent Hook', () => {
  const s = worksSim('ZF', { grant: { hook: true } });
  s.at(4); s.step(2);
  const H = s.run.hook, p = s.p, lvl = s.world.level;
  H.spent = 1; H.spentSeq = H.landSeq; H.wasGrounded = false;
  p.gravSign = -1; p.grounded = false;
  p.x = col(10) - p.w / 2; p.y = 16 + 4; p.vx = 0; p.vy = 0; // just below the stone ceiling (row 0 underside y=16)
  assert.equal(lvl.standingFirm({ ...p, grounded: true, y: 16 }), true, 'standingFirm recognises the stone ceiling when flipped');
  const n = s.until(x => x.p.grounded, 240);
  assert.ok(n >= 0, 'landed on the ceiling');
  s.step(2);
  assert.equal(p.y, 16, 'head flush with the ceiling underside');
  assert.equal(H.spent, 0, 'the flipped ceiling landing refreshes the Hook');
});

test('hook: a stable landing refreshes; a grounded latch does not refresh on the same contact', () => {
  const s = hookSim('ZH', 5);
  // Grounded latch along the floor into the block at col 12.
  s.aim(1, 0.06);
  fire(s);
  let pulling = 0, groundedPulling = 0;
  for (let i = 0; i < 200 && (s.H.st.hook || !pulling); i++) {
    s.step(1);
    if (hookPulling(s.world, s.H)) {
      pulling++;
      if (s.p.grounded) groundedPulling++;
      assert.equal(s.H.spent, 1, 'never refreshed while pulling');
    }
  }
  assert.ok(pulling > 5 && groundedPulling > 5, `pulled along the floor (${pulling} steps, ${groundedPulling} grounded)`);
  s.step(30);
  assert.ok(s.p.grounded);
  assert.equal(s.H.spent, 1, 'the same contact never refreshes');
  // A new landing does.
  jump(s, 8);
  s.until(x => x.p.grounded, 400);
  s.step(2);
  assert.equal(s.H.spent, 0);
  assert.ok(s.H.stats.refreshed >= 1);
});

test('hook: a point-blank latch is counted (no free repeat latches against a wall)', () => {
  const s = hookSim('ZH', 51); // right next to the pillar
  jump(s, 12);
  s.aim(1, 0);
  fire(s);
  assert.equal(s.H.stats.latched, 1);
  assert.equal(s.H.spent, 1);
  s.step(Math.ceil(WORKS_HOOK.cooldown / (1 / 120)) + 1);
  assert.equal(s.p.grounded, false, 'still airborne');
  fire(s);
  assert.equal(s.H.stats.latched, 1, 'no second latch in the same airborne chain');
});

test('hook: a rest, a respawn and a pit return refresh (doors: works-doors)', () => {
  const s = hookSim('ZH', 47);
  airLatch(s);
  assert.equal(s.H.spent, 1);
  // Rest (real input: walk to the rest at col 6 is far: place next to it, press interact).
  s.until(x => !x.H.st.pull, 400);
  s.until(x => x.p.grounded, 400);
  s.H.spent = 1; s.H.spentSeq = s.H.landSeq; // spent on the ground (same contact)
  s.at(6); s.step(5);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  assert.equal(s.H.spent, 0, 'rest refreshes');
  works.closeUi(s.world);
  // Respawn after a combat death.
  s.H.spent = 1; s.H.spentSeq = s.H.landSeq;
  s.run.hp = 1;
  const c = s.center();
  s.world.damagePlayer(1, c.x + 5, c.y, 'test');
  s.idle();
  assert.equal(s.H.spent, 0, 'respawn refreshes');
  // Hazard return (a pit fall at cols 42..45; spikes no longer return you anywhere):
  // grounded and spent on the same contact before it.
  const hpBefore = s.run.hp;
  s.at(39); s.step(20);
  s.H.spent = 1; s.H.spentSeq = s.H.landSeq;
  s.input.hold('right');
  s.until(x => x.run.fade, 400);
  s.input.release('right');
  assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
  assert.equal(s.run.hp, hpBefore - 1, 'the pit fall cost a heart');
  s.idle();
  s.step(1);
  assert.equal(s.H.spent, 0, 'a hazard return refreshes');
});

test('hook: never in the arsenal, ordering, auto-switch or next-gun; uses no ammo', () => {
  // ZP: real pickups. Walk over the pistol (col 20) and the hook (col 38).
  const s = worksSim('ZP');
  s.at(18); s.input.hold('right');
  s.until(x => x.run.hook.owned, 600);
  s.input.release('right');
  assert.ok(s.run.hook.owned);
  assert.ok(s.run.guns.has('pistol') && s.run.guns.has('sniper'));
  const a = s.world.arsenal;
  const ids = () => a.slots.map(w => w.id);
  const guns = () => assert.deepEqual(ids().sort(), ['pistol', 'sniper']);
  assert.ok(!ids().includes('hook'), 'not a weapon slot');
  assert.ok(!a.owned.has('hook'), 'not an owned weapon');
  assert.ok(!s.run.guns.has('hook'));
  const nx = arsenal.predictNext(s.world);
  assert.ok(!nx.weapon || nx.weapon.id !== 'hook', 'not the next-gun preview');
  const t = arsenal.autoSwapTarget(s.world);
  assert.ok(t === -1 || a.slots[t].id !== 'hook', 'auto-switch picks owned guns only');
  for (const m of ['manual', 'assisted', 'sequence']) {
    arsenal.setSwitchMode(s.world, m, { save: false });
    for (let i = 0; i < 3; i++) { s.input.tap('next'); s.step(1); }
    guns();
    assert.notEqual(arsenal.currentWeapon(s.world).id, 'hook');
    const n = arsenal.predictNext(s.world);
    assert.ok(!n.weapon || n.weapon.id !== 'hook');
  }
  // Firing the Hook spends no gun charges.
  s.step(20);
  const charges = { ...s.p.charges };
  s.aim(1, -1);
  s.input.tap('release'); s.step(30);
  assert.ok(s.run.hook.stats.fired >= 1);
  assert.deepEqual({ ...s.p.charges }, charges);
  // The save never lists the Hook as a gun.
  const saved = JSON.parse(globalThis.localStorage.getItem('jump.works.v1'));
  assert.ok(!saved.guns.includes('hook'));
  assert.equal(saved.hook, true);
});

test('hook: input bindings never overlap with gun fire (or any other gameplay action)', () => {
  resetBindings();
  const codes = a => { const b = bindingOf(a); return [...b.keys, ...b.pad, ...b.mouse].filter(Boolean); };
  const fire = new Set(codes('fire')), hook = codes('release');
  assert.ok(hook.length >= 2, 'the hook has a mouse button and a pad button');
  assert.ok(hook.includes('Mouse2'));
  for (const c of hook) assert.ok(!fire.has(c), `${c} is bound to both hook and fire`);
  // No code is bound to two remappable gameplay actions.
  const seen = new Map();
  for (const a of REMAPPABLE) for (const c of codes(a)) {
    assert.ok(!seen.has(c), `${c} bound to ${seen.get(c)} and ${a}`);
    seen.set(c, a);
  }
  // Rebinding the hook onto a fire button swaps, never duplicates.
  const r = rebind('release', 'pad', 0, 'PadX');
  assert.equal(r.ok, true);
  assert.equal(r.swappedWith, 'fire');
  assert.ok(!codes('fire').includes('PadX'));
  assert.ok(codes('release').includes('PadX'));
  resetBindings();
  assert.deepEqual(codes('release').sort(), [...DEFAULT_BINDINGS.release].sort());
  assert.equal(WORKS_HOOK.latchesPerChain, 1);
});

test('hook: the action fires the Hook only, never the gun, and fire never fires the Hook', () => {
  const s = worksSim('ZP', { grant: { hook: true, guns: ['pistol'] } });
  s.at(10); s.step(20);
  s.aim(1, -1);
  const shots = () => s.world.arsenal.cd.pistol;
  s.input.tap('release'); s.step(1);
  assert.equal(s.run.hook.stats.fired, 1);
  assert.ok(shots() <= 0, 'the pistol did not fire');
  s.step(60);
  s.input.tap('fire'); s.step(1);
  assert.ok(shots() > 0, 'the pistol fired');
  assert.equal(s.run.hook.stats.fired, 1, 'fire never fires the Hook');
  assert.equal(col(0), 8);
});
