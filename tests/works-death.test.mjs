// The Unending Works: combat death vs environmental return, boss-arena recovery, R retry.
// Real input (ScriptInput) for movement into foes and hazards; flat test rooms from works-kit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, bosses, col, FEET } from './works-kit.mjs';
import { TILE } from './harness.mjs';

const { HEALTH } = works;

// Walks in a direction until a fade (hazard / death) starts; returns the fade kind.
function walkUntilFade(s, dir = 'right', max = 900) {
  s.input.hold(dir);
  const n = s.until(x => x.run.fade, max);
  s.input.release(dir);
  assert.ok(n >= 0, `a fade started walking ${dir}`);
  return s.run.fade.kind;
}
const salvager = s => s.world.enemies.find(e => e.kind === 'wk_salvager');

// Activates the rest at col 6 with real input (interact), then closes the rest menu.
function restAt6(s) {
  s.at(6); s.step(5);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  s.step(20);
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui, null);
}

test('combat death: back to the last activated rest, HP restored, encounter reset, progress kept', () => {
  const s = worksSim('ZE', { grant: { guns: ['pistol'], hook: true } });
  restAt6(s);
  assert.equal(s.run.rest.room, 'ZE');
  assert.equal(s.run.rest.x, col(6));
  s.run.modules.add('ring'); s.run.flags.add('shutter:B1'); s.run.taken.add('gun:pistol');
  const foe = salvager(s);
  foe.hp = 1; // the encounter state before the death
  s.run.hp = 1;
  // Walk into the salvager (col 30): a contact hit kills.
  s.at(20);
  const kind = walkUntilFade(s, 'right');
  assert.equal(kind, 'death');
  assert.equal(s.run.deaths, 1);
  s.idle();
  s.step(1);
  assert.equal(s.run.roomId, 'ZE');
  assert.ok(Math.abs(s.center().x - col(6)) < 1, 'at the rest');
  assert.equal(s.run.hp, HEALTH.max, 'HP restored');
  const fresh = salvager(s);
  assert.notEqual(fresh, foe, 'the encounter was rebuilt');
  assert.ok(fresh.hp > 1, 'foe at full health');
  assert.ok(s.run.guns.has('pistol') && s.run.hook.owned && s.run.modules.has('ring'));
  assert.ok(s.run.flags.has('shutter:B1') && s.run.taken.has('gun:pistol'));
  assert.deepEqual(s.world.arsenal.slots.map(w => w.id), ['pistol']);
  // The rest is never at a foe: standing still there for 3 s does no harm.
  const hits = s.run.hits;
  s.step(120);
  assert.equal(s.run.hits, hits);
});

test('combat death with no activated rest falls back to the wake cradle in A1', () => {
  const s = worksSim('ZE');
  s.run.rest = null; // devEnterRoom stands in a rest: clear it (no rest activated)
  s.run.hp = 1;
  s.at(20);
  assert.equal(walkUntilFade(s, 'right'), 'death');
  s.idle();
  assert.equal(s.run.roomId, 'A1');
  const spawn = works.parseRoom('A1').spawn;
  assert.ok(Math.abs(s.center().x - spawn.x) < 1 && Math.abs(s.p.y + s.p.h - spawn.bottom) < 1);
  assert.equal(s.run.hp, HEALTH.max);
});

for (const [name, from, check] of [
  ['spikes', 17, s => s.run.safe.x + s.p.w / 2 + 8 <= 20 * TILE + 1],
  ['slag', 27, s => s.run.safe.x + s.p.w / 2 + 8 <= 30 * TILE],
  ['pit', 39, s => s.run.safe.x + s.p.w / 2 + 6 <= 42 * TILE],
]) {
  test(`hazard (${name}): back to a recent stable foothold, no HP lost, no room reset, no loop`, () => {
    const s = worksSim('ZH');
    s.run.hp = 2;
    const foes = [...s.world.enemies];
    s.at(from); s.step(20);
    s.input.hold('right');
    s.until(x => x.run.fade, 600);
    s.input.release('right');
    assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
    const safe = { ...s.run.safe };
    assert.ok(safe.x > col(from) - 1, 'a recent foothold (on the way), not the room entrance');
    assert.ok(check(s), `foothold ${safe.x} keeps clear of the ${name}`);
    s.idle(); s.step(1);
    assert.equal(s.run.hp, 2, 'no HP lost');
    assert.equal(s.run.deaths, 0);
    assert.equal(s.run.roomId, 'ZH');
    assert.deepEqual(s.world.enemies, foes, 'the room is not reset');
    assert.ok(Math.abs(s.center().x - safe.x) < 0.01 && Math.abs(s.p.y + s.p.h - safe.bottom) < 0.01);
    assert.ok(s.p.iframeT > 0, 'short invulnerability on return');
    // No loop: standing still there for 3 s triggers nothing.
    s.step(360);
    assert.equal(s.run.fade, null);
    assert.ok(s.p.grounded);
    assert.equal(s.run.hp, 2);
  });
}

test('hazard after a combat knockback is still a local return (no HP lost to the hazard)', () => {
  const s = worksSim('ZH');
  s.at(19); s.step(20);
  const c = s.center();
  s.world.damagePlayer(1, c.x - 12, c.y, 'test'); // knocked right, into the spikes at col 20
  assert.equal(s.run.hp, 2);
  s.until(x => x.run.fade, 240);
  assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
  s.idle();
  assert.equal(s.run.hp, 2);
  assert.equal(s.run.deaths, 0);
});

test('a foothold is never taken next to a contact foe (no hit loop on return)', () => {
  const s = worksSim('ZH');
  const foe = s.world.enemies[0];
  foe.contact = true;
  s.at(50); s.step(10);
  // Stand right beside the foe (frozen), on firm ground.
  foe.x = s.p.x + 12; foe.y = s.p.y + s.p.h - foe.h; foe.vx = 0; foe.stunT = 99;
  const before = { ...s.run.safe };
  s.step(1);
  assert.deepEqual(s.run.safe, before, 'no foothold beside a contact foe');
});

// A fake boss for the arena rules: activates when the player passes col 12, never attacks.
bosses.registerBoss('zboss', {
  create: () => ({ active: false, hp: 5 }),
  update(world, st) { if (!st.active && world.player.x > 12 * TILE) st.active = true; },
  defeated: st => st.hp <= 0,
  render() {},
});

test('boss attempt: a hazard return stays inside the arena, never clears the fight or grants HP', () => {
  const s = worksSim('ZB');
  s.at(18); s.step(10);
  assert.ok(s.run.boss && s.run.boss.st.active, 'the fight started');
  assert.equal(s.world.level.gatesOpen, false, 'the gates closed');
  s.run.hp = 2;
  s.input.hold('right');
  s.until(x => x.run.fade, 600);
  s.input.release('right');
  assert.equal(s.run.fade.kind, 'hazard');
  s.idle(); s.step(1);
  assert.ok(s.p.x > 9 * TILE, 'inside the arena (right of the gate)');
  assert.ok(s.run.boss.st.active, 'the fight is still running');
  assert.equal(s.run.boss.st.hp, 5);
  assert.equal(s.run.hp, 2, 'no HP granted or lost');
});

test('boss attempt started mid-air from outside the arena: the foothold moves into the arena', () => {
  const s = worksSim('ZB');
  s.at(2); s.step(20);
  // Run, jump at col 6, double jump over the (open) gate line: the fight starts in the air.
  s.input.hold('right');
  s.until(x => x.p.x > 6 * TILE, 300);
  assert.ok(s.run.safe.x < 8 * TILE, 'the last foothold is outside the gate');
  s.input.hold('jump'); s.step(14); s.input.release('jump'); s.step(4);
  s.input.hold('jump');
  s.until(x => x.run.boss.st.active, 300);
  s.input.release('jump');
  assert.ok(s.run.safe.x > 9 * TILE, 'the foothold moved inside the closed arena (no landing yet)');
  assert.equal(s.world.level.hazardAt(s.run.safe.x - 12, s.run.safe.bottom - 18, 24, 18), null, 'and clear of the spikes');
  assert.ok(s.run.boss.st.active);
  assert.equal(s.p.grounded, false, 'airborne when the fight started');
  s.until(x => x.run.fade, 900);
  s.input.release('right');
  assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
  s.idle(); s.step(1);
  assert.ok(s.p.x > 9 * TILE, `returned inside the arena (x ${s.p.x.toFixed(0)})`);
  assert.equal(s.world.level.gatesOpen, false);
  assert.ok(s.run.boss.st.active);
});

test('R retry: back to the rest without healing, no death counted', () => {
  const s = worksSim('ZE');
  restAt6(s);
  s.at(25); s.step(5);
  s.run.hp = 2;
  s.input.tap('reset'); s.step(1);
  assert.equal(s.run.fade && s.run.fade.kind, 'retry');
  s.idle(); s.step(1);
  assert.ok(Math.abs(s.center().x - col(6)) < 1);
  assert.equal(s.run.hp, 2, 'retry never heals');
  assert.equal(s.run.deaths, 0);
});

test('FEET constant matches the test rooms', () => assert.equal(FEET, 256));
