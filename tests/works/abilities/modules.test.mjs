// The Unending Works: modules (js/works/abilities/modules.js + run.js equip rules and effects).
// Capacity 3, no duplicates, change only at a rest (real input through the rest menu), rejection
// reasons, and one observable effect per module.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, modules, col } from '../../support/works-kit.mjs';
import { orbFromRight, gap, swordPress } from '../../support/helpers.mjs';

const { MODULES, MODULE_IDS, MODULE_TUNING, CAPACITY, canEquip, loadoutCost, unexploredExits } = modules;
const ALL = [...MODULE_IDS];

// A sim standing at the rest of the room (col 6) with every module owned and the rest menu open.
function atRest(room = 'ZF', owned = ALL) {
  const s = worksSim(room);
  for (const m of owned) s.run.modules.add(m);
  s.at(6); s.step(5);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  s.step(20);
  return s;
}
// Rest menu by real input: move the cursor to `id` and confirm.
function toggle(s, id) {
  const opts = works.restOptions(s.world), want = opts.findIndex(o => o.id === id);
  while (s.run.ui.sel !== want) { s.input.tap('down'); s.step(1); }
  s.input.tap('jump'); s.step(1);
  return s.run.ui.msg;
}
const leaveRest = s => { s.input.tap('back'); s.step(1); assert.equal(s.run.ui, null); };

test('modules: six optional finds, capacity 3, costs as designed', () => {
  assert.equal(CAPACITY, 3);
  assert.deepEqual(ALL, ['ring', 'sense', 'gunjam', 'edge', 'plate', 'haste']);
  assert.deepEqual(ALL.map(m => MODULES[m].cost), [1, 1, 2, 2, 3, 2]);
  for (const m of ALL) assert.ok(MODULES[m].text && MODULES[m].name, m);
});

test('modules: capacity and duplicates, with the exact rejection reasons', () => {
  assert.deepEqual(canEquip([], 'nope', ALL), { ok: false, reason: 'Unknown module' });
  assert.deepEqual(canEquip([], 'ring', ['sense']), { ok: false, reason: 'Not found yet' });
  assert.deepEqual(canEquip(['ring'], 'ring', ALL), { ok: false, reason: 'Already fitted' });
  assert.deepEqual(canEquip(['ring', 'gunjam'], 'sense', ALL), { ok: false, reason: 'Needs 1 capacity, 0 free' });
  assert.deepEqual(canEquip(['edge'], 'haste', ALL), { ok: false, reason: 'Needs 2 capacity, 1 free' });
  assert.equal(canEquip(['ring', 'sense'], 'sense', ALL).reason, 'Already fitted');
  // Every loadout reachable by canEquip fits the capacity and has no duplicates.
  const grow = (eq) => {
    assert.ok(loadoutCost(eq) <= CAPACITY && new Set(eq).size === eq.length, eq.join());
    for (const m of ALL) if (canEquip(eq, m, ALL).ok) grow([...eq, m]);
  };
  grow([]);
});

test('modules: equip and unequip only at a rest (real input through the rest menu)', () => {
  const s = atRest();
  assert.equal(toggle(s, 'ring'), '');
  assert.equal(toggle(s, 'gunjam'), '');
  assert.deepEqual(s.run.equipped, ['ring', 'gunjam']);
  assert.equal(toggle(s, 'plate'), 'Needs 3 capacity, 0 free', 'rejected over capacity');
  assert.equal(toggle(s, 'sense'), 'Needs 1 capacity, 0 free');
  assert.deepEqual(s.run.equipped, ['ring', 'gunjam']);
  assert.equal(works.moduleState(s.world).used, 3);
  assert.equal(toggle(s, 'gunjam'), '', 'selecting a fitted module removes it');
  assert.deepEqual(s.run.equipped, ['ring']);
  assert.equal(works.equipModule(s.world, 'ring').reason, 'Already fitted');
  leaveRest(s);
  // Away from the rest menu: no changes at all.
  assert.deepEqual(works.equipModule(s.world, 'sense'), { ok: false, reason: 'Modules change only at a rest' });
  assert.deepEqual(works.unequipModule(s.world, 'ring'), { ok: false, reason: 'Modules change only at a rest' });
  works.openUi(s.world, { kind: 'map' });
  assert.equal(works.equipModule(s.world, 'sense').ok, false, 'not from the map either');
  works.closeUi(s.world);
  assert.deepEqual(s.run.equipped, ['ring']);
  // The loadout is saved.
  assert.deepEqual(JSON.parse(globalThis.localStorage.getItem('jump.works.v1')).equipped, ['ring']);
  // A module never found cannot be fitted.
  const t = atRest('ZF', ['ring']);
  assert.equal(works.equipModule(t.world, 'plate').reason, 'Not found yet');
  assert.equal(works.unequipModule(t.world, 'plate').reason, 'Not fitted');
});

function deflectOnce(s, before) {
  s.p.charges.sword = 0;
  s.p.chargeT.sword = -100;
  s.aimDeg(0);
  const { orb } = orbFromRight(s, 40);
  s.until(() => gap(s, orb) < 12, 240);
  const d = s.world.stats.deflects;
  if (before) before();
  swordPress(s);
  s.step(1);
  assert.equal(s.world.stats.deflects, d + 1, 'deflected');
}
function fitted(list, opts = {}) {
  const s = atRest(opts.room || 'ZF');
  for (const m of list) toggle(s, m);
  assert.deepEqual(s.run.equipped, list);
  leaveRest(s);
  s.at(opts.at || 20); s.step(10);
  return s;
}

test('module ring: a deflection flashes (observable ringFlash), none without it', () => {
  const off = fitted([]);
  deflectOnce(off);
  assert.ok(!off.run.ringFlash);
  const on = fitted(['ring']);
  deflectOnce(on);
  assert.ok(on.run.ringFlash > 0, 'the parry flash');
  on.step(60);
  assert.equal(on.run.ringFlash, 0, 'and it fades');
});

test('module haste: a deflection makes the guns ready sooner', () => {
  const left = list => {
    const s = fitted(list);
    deflectOnce(s, () => { s.world.arsenal.cd.pistol = 2; s.world.arsenal.cd.sniper = 2; });
    return [s.world.arsenal.cd.pistol, s.world.arsenal.cd.sniper];
  };
  const [p0, s0] = left([]), [p1, s1] = left(['haste']);
  assert.ok(Math.abs(p0 - p1 - MODULE_TUNING.hasteCut) < 1e-9, `pistol ${p0} vs ${p1}`);
  assert.ok(Math.abs(s0 - s1 - MODULE_TUNING.hasteCut) < 1e-9, `sniper ${s0} vs ${s1}`);
});

test('module gunjam: gun hits stagger; edge: sword hits stagger longer', () => {
  // Gun: pistol at a salvager (ZE col 30).
  for (const [list, min] of [[[], 0], [['gunjam'], MODULE_TUNING.gunStagger - 0.05]]) {
    const s = worksSim('ZE', { grant: { guns: ['pistol'] } });
    for (const m of list) s.run.modules.add(m);
    s.run.equipped = [...list];
    s.at(24); s.step(5);
    const e = s.world.enemies[0];
    e.x = s.p.x + 60; e.vx = 0;
    s.aim(1, 0.05);
    s.input.tap('fire');
    s.until(x => e.hurtT > 0, 120);
    assert.ok(e.hurtT > 0, 'the bullet hit');
    if (min) assert.ok(e.stunT >= min, `gunjam stun ${e.stunT}`);
    else assert.ok((e.stunT || 0) < MODULE_TUNING.gunStagger - 0.05, `plain stun ${e.stunT}`);
  }
  // Sword: dash into the salvager.
  for (const [list, min] of [[[], 0], [['edge'], MODULE_TUNING.swordStagger - 0.05]]) {
    const s = worksSim('ZE');
    s.run.equipped = [...list];
    s.at(26); s.step(5);
    const e = s.world.enemies[0];
    e.x = s.p.x + 22; e.vx = 0;
    s.aim(1, 0);
    s.input.tap('sword');
    s.until(x => e.hurtT > 0, 60);
    assert.ok(e.hurtT > 0, 'the sword hit');
    if (min) assert.ok(e.stunT >= min, `edge stun ${e.stunT}`);
    else assert.ok(e.stunT < MODULE_TUNING.swordStagger - 0.05, `plain stun ${e.stunT}`);
  }
});

test('module plate: absorbs the first combat hit after a rest, never a hazard', () => {
  const s = fitted(['plate'], { room: 'ZH', at: 17 });
  // A hazard is not absorbed (and costs a heart): the spikes bite through the plate.
  s.input.hold('right'); s.until(x => x.run.hp < 3, 600); s.input.release('right');
  assert.equal(s.run.hp, 2, 'the spike hit costs one heart');
  assert.equal(s.run.fade, null, 'no hazard return');
  assert.equal(s.run.shieldUsed, false, 'the plate stays charged for combat');
  const hit = () => { s.p.iframeT = 0; s.p.invulnT = 0; const c = s.center(); return s.world.damagePlayer(1, c.x + 5, c.y, 'test'); };
  hit();
  assert.equal(s.run.hp, 2, 'first combat hit absorbed');
  assert.equal(s.run.shieldUsed, true);
  hit();
  assert.equal(s.run.hp, 1, 'second hit lands');
  // A rest recharges it.
  s.step(30); // past the hit's hitstop
  s.at(6); s.step(5); s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  assert.equal(s.run.shieldUsed, false);
});

test('module sense: the map lists seen but unexplored exits', () => {
  const s = atRest('ZF');
  s.run.seenExits.add('A1>A2'); s.run.seenExits.add('A2>A1');
  s.run.visited.add('A1');
  assert.deepEqual(unexploredExits(s.run), [], 'nothing without the module');
  toggle(s, 'sense');
  assert.deepEqual(unexploredExits(s.run), ['A1>A2']);
  s.run.visited.add('A2');
  assert.deepEqual(unexploredExits(s.run), []);
  assert.equal(col(0), 8);
});
