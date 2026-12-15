import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, settled, hover, fire, swordPress, projectiles, TILE, STEP, arsenal } from '../support/helpers.mjs';
import { SWORD } from '../../js/tuning.js';
import { MOVE, MAX_SPEED } from '../../js/config.js';
import { terrainPogo } from '../../js/abilities/sword.js';
import { endAbility } from '../../js/entities/player.js';

const ids = s => s.world.arsenal.slots.map(w => w.id);

test('sword is not a weapon slot', () => {
  assert.ok(!arsenal.WEAPONS.some(w => w.id === 'sword'));
  const s = settled();
  assert.ok(!ids(s).includes('sword'));
  assert.deepEqual(ids(s), ['rpg', 'hook', 'pistol', 'sniper', 'machinegun']);
});

test('sword is never an auto-swap target', () => {
  const s = settled();
  s.world.arsenal.autoSwap = true;
  // Empty every firearm, then empty the pistol by firing: auto-swap may only pick a real weapon.
  for (let i = 0; i < 6; i++) {
    hover(s);
    s.p.charges.pistol = 1;
    fire(s, 'pistol', 180);
    const now = s.world.arsenal.slots[s.world.arsenal.index].id;
    assert.notEqual(now, 'sword');
    assert.ok(arsenal.WEAPONS.some(w => w.id === now));
  }
});

test('sword uses its own input and fire does not trigger it', () => {
  const s = settled();
  s.select('rpg');
  fire(s, null, 0);
  assert.equal(s.world.sword.activations, 0);
  s.step(120);
  const rockets = projectiles(s);
  swordPress(s, 0);
  assert.equal(s.world.sword.activations, 1);
  assert.equal(projectiles(s), rockets, 'sword press fires no weapon');
});

test('P2-5: grounded dash projection is judged against the gravity side (flipped gravity)', () => {
  // Normal guard: aiming into the floor projects to a horizontal slide.
  const n = settled();
  n.place(20 * TILE, 36 * TILE); n.settle();
  const nx = n.p.x;
  n.aim(0.3, 0.95); n.input.tap('sword'); n.step(20); n.input.endStep?.();
  assert.ok(n.p.x - nx > 15 && Math.abs(n.p.y + n.p.h - 36 * TILE) < 1, `normal slide dx=${(n.p.x - nx).toFixed(1)}`);
  // Flipped: standing on the ceiling (head at y=16), aiming up-right into that ground
  // must project the same way, sliding along the ceiling instead of dashing into it.
  const f = makeSim('flat');
  f.p.gravSign = -1; f.p.x = 20 * TILE; f.p.y = 16; f.p.vx = 0; f.p.vy = 0; f.step(3);
  assert.ok(f.p.grounded, 'grounded on the ceiling');
  const fx = f.p.x;
  f.aim(0.3, -0.95); f.input.tap('sword'); f.step(20); f.input.endStep?.();
  assert.ok(f.p.x - fx > 15 && Math.abs(f.p.y - 16) < 1, `flipped slide dx=${(f.p.x - fx).toFixed(1)} y=${f.p.y.toFixed(1)}`);
  // Flipped, aiming away from the ceiling ground: a free directional dash, no slide.
  const a = makeSim('flat');
  a.p.gravSign = -1; a.p.x = 20 * TILE; a.p.y = 16; a.p.vx = 0; a.p.vy = 0; a.step(3);
  const ay = a.p.y;
  a.aim(0.3, 0.95); a.input.tap('sword'); a.step(20); a.input.endStep?.();
  assert.ok(a.p.y - ay > 8, `away dash leaves the ceiling, dy=${(a.p.y - ay).toFixed(1)}`);
});

test('P2-7: pogo never leaves the step above MAX_SPEED', () => {
  const s = makeSim('flat');
  s.aim(0.3, 0.95);
  s.input.tap('sword'); s.step(1);
  if (s.p.ability) endAbility(s.p);
  s.p.vx = 880; s.p.vy = 0; s.p.grounded = false;
  assert.equal(terrainPogo(s.world), true);
  const speed = Math.hypot(s.p.vx, s.p.vy);
  assert.ok(speed <= MAX_SPEED + 1e-9, `speed ${speed.toFixed(1)} after pogo vx=${s.p.vx.toFixed(1)} vy=${s.p.vy.toFixed(1)}`);
  assert.ok(s.p.vy < 0, 'still bounced up');
});

test('pogo under flipped gravity: an upward hit (local down) bounces away from the ground', () => {
  const s = makeSim('t_dummy');
  const d = s.world.enemies[0];
  s.p.gravSign = -1;
  hover(s, d.x + d.w / 2, d.y + d.h + 20); // feet 20px below the dummy's underside
  s.p.vy = -150;
  swordPress(s, -90);
  s.step(6);
  assert.equal(s.world.stats.pogos, 1);
  assert.ok(s.p.vy > SWORD.pogoV * 0.8, `vy after flipped pogo ${s.p.vy.toFixed(1)} (world down, away from ceiling)`);
});

test('sword activation keeps the selected weapon', () => {
  const s = settled();
  s.select('sniper');
  const before = s.world.arsenal.index;
  swordPress(s, -45);
  assert.equal(s.world.arsenal.index, before);
  assert.equal(s.world.arsenal.slots[s.world.arsenal.index].id, 'sniper');
});

test('ground directional dash: horizontal and up-diagonal', () => {
  const s = settled();
  const x0 = s.center().x;
  swordPress(s, 0);
  assert.equal(s.p.ability?.kind, 'swordDash');
  s.step(Math.round(SWORD.dashTime / STEP) + 2);
  assert.ok(s.center().x - x0 > 50, `ground dash moved ${s.center().x - x0}`);

  const u = settled();
  const y0 = u.center().y;
  swordPress(u, -45);
  u.step(Math.round(SWORD.dashTime / STEP));
  assert.ok(!u.p.grounded);
  assert.ok(y0 - u.center().y > 30, 'up-diagonal dash leaves the ground');
});

test('ground dash with a straight-down aim only slashes', () => {
  const s = settled();
  swordPress(s, 90);
  assert.ok(s.world.sword.slash);
  assert.notEqual(s.p.ability?.kind, 'swordDash');
});

test('air directional dash follows the aim', () => {
  const s = makeSim('tall');
  hover(s, 30 * TILE, 100 * TILE);
  const c0 = s.center();
  swordPress(s, -135); // up-left
  const v = { x: s.p.vx, y: s.p.vy };
  assert.ok(Math.abs(Math.hypot(v.x, v.y) - SWORD.dashSpeed) < 1);
  s.step(10);
  const c1 = s.center();
  assert.ok(c1.x < c0.x - 20 && c1.y < c0.y - 20);
});

test('empty dash charge still allows a slash (no dash)', () => {
  const s = makeSim('tall');
  hover(s, 30 * TILE, 100 * TILE);
  s.p.charges.sword = 0;
  swordPress(s, 0);
  assert.ok(s.world.sword.slash, 'slash is active');
  assert.notEqual(s.p.ability?.kind, 'swordDash');
  assert.ok(Math.abs(s.p.vx) < 1);
});

test('sword dash needs no prior weapon momentum', () => {
  const s = settled();
  assert.equal(s.p.vx, 0);
  swordPress(s, 0);
  assert.ok(Math.abs(s.p.vx - SWORD.dashSpeed) < 1);
});

test('jump cancels a dash into a jump', () => {
  const s = makeSim('tall');
  hover(s, 30 * TILE, 100 * TILE);
  swordPress(s, 0);
  s.step(3);
  assert.equal(s.p.ability?.kind, 'swordDash');
  s.input.hold('jump');
  s.step(2);
  assert.equal(s.p.ability, null);
  assert.ok(s.p.vy < -200, `double jump after cancel vy=${s.p.vy}`);
  assert.equal(s.p.invulnT, 0, 'cancelling a dash ends its invulnerability');
});

test('dash stops at walls and never enters them', () => {
  const s = makeSim('wall');
  hover(s, 38 * TILE, 30 * TILE);
  swordPress(s, 0);
  s.step(Math.round(SWORD.dashTime / STEP) + 2);
  assert.ok(s.p.x + s.p.w <= 40 * TILE + 1e-6, `player right edge ${s.p.x + s.p.w}`);
  assert.equal(s.p.ability, null);
});

test('airborne hit restores dash charge and double jump', () => {
  const s = makeSim('t_dummy');
  const d = s.world.enemies[0];
  // Directly left of the dummy, in the air, with nothing left.
  hover(s, d.x - 14, d.y + d.h);
  s.p.airJumps = 0;
  s.p.charges.sword = 0;
  swordPress(s, 0);
  s.step(3);
  assert.equal(s.world.stats.swordHits, 1);
  assert.equal(s.p.charges.sword, 1);
  assert.equal(s.p.airJumps, MOVE.airJumps);
  assert.ok(s.world.sword.cooldown <= SWORD.rewardCooldown + 1e-9, 'air hit shortens the cooldown');
});

test('pogo: a downward hit bounces the player up', () => {
  const s = makeSim('t_dummy');
  const d = s.world.enemies[0];
  hover(s, d.x + d.w / 2, d.y - 4);
  s.p.vy = 150;
  swordPress(s, 90);
  s.step(6);
  assert.equal(s.world.stats.pogos, 1);
  assert.ok(s.p.vy < -SWORD.pogoV * 0.8, `vy after pogo ${s.p.vy}`);
});

test('sword never spends firearm ammunition', () => {
  const s = makeSim('tall');
  hover(s, 30 * TILE, 100 * TILE);
  const before = { ...s.p.charges };
  swordPress(s, 0);
  s.step(60);
  for (const id of ['pistol', 'sniper', 'machinegun']) assert.equal(s.p.charges[id], before[id]);
});

test('sword is independent of firearm cooldowns (both ways)', () => {
  const s = settled();
  fire(s, 'rpg', 90);
  assert.ok(arsenal.cooldownLeft(s.world.arsenal, arsenal.WEAPONS.find(w => w.id === 'rpg')) > 0.5);
  swordPress(s, -90);
  assert.equal(s.world.sword.activations, 1, 'sword works during the RPG cooldown');
  const t = makeSim('tall');
  hover(t, 30 * TILE, 100 * TILE);
  swordPress(t, 0);
  const shots = t.p.charges.pistol;
  fire(t, 'pistol', 180);
  assert.equal(t.p.charges.pistol, shots - 1, 'pistol fires during the sword cooldown');
});

test('input buffer: a press shortly before the cooldown ends fires once it is ready, early presses do not', () => {
  const s = makeSim('tall');
  hover(s, 30 * TILE, 100 * TILE);
  s.p.charges.sword = 0;
  swordPress(s, 0);
  // Press well before the cooldown ends: it must not trigger later.
  s.step(Math.round((SWORD.cooldown - 0.2) / STEP));
  s.input.tap('sword');
  s.step(Math.round(0.25 / STEP));
  assert.equal(s.world.sword.activations, 1, 'early press is dropped');
  // Press inside the buffer: it triggers exactly once.
  const t = makeSim('tall');
  hover(t, 30 * TILE, 100 * TILE);
  t.p.charges.sword = 0;
  swordPress(t, 0);
  t.step(Math.round((SWORD.cooldown - SWORD.buffer * 0.6) / STEP));
  t.input.tap('sword');
  t.step(Math.round(0.2 / STEP));
  assert.equal(t.world.sword.activations, 2, 'buffered press fires');
  t.step(Math.round(1 / STEP));
  assert.equal(t.world.sword.activations, 2, 'no repeated attacks from one press');
});

test('momentum-aware dash keeps higher speed, fixed mode does not', () => {
  for (const mode of ['aware', 'fixed']) {
    const prev = SWORD.momentumMode;
    SWORD.momentumMode = mode;
    const s = makeSim('tall');
    hover(s, 30 * TILE, 100 * TILE);
    s.p.vx = 600;
    swordPress(s, 0);
    const v = s.p.vx;
    SWORD.momentumMode = prev;
    if (mode === 'aware') assert.ok(Math.abs(v - 600) < 1, `aware keeps ${v}`);
    else assert.ok(Math.abs(v - SWORD.dashSpeed) < 1, `fixed uses ${v}`);
  }
});

test('sword dash cancels a hook pull cleanly', () => {
  const s = makeSim('wall');
  s.settle();
  s.select('hook');
  const c = s.center();
  s.aim(40 * TILE - c.x, 20 * TILE - c.y);
  s.input.tap('fire');
  s.until(t => t.p.ability && t.p.ability.kind === 'hookPull', 240);
  assert.equal(s.p.ability?.kind, 'hookPull');
  swordPress(s, 180);
  assert.equal(s.p.ability?.kind, 'swordDash');
  assert.equal(s.world.arsenal.states.hook.pull, null);
  assert.equal(s.world.arsenal.states.hook.hook, null);
});

test('renderSword: a hero that holds its own sword (and draws its own trail) gets nothing drawn over it', async () => {
  const { renderSword } = await import('../../js/abilities/sword.js');
  const s = settled();
  swordPress(s);
  assert.ok(s.world.sword.slash);
  const count = own => {
    let n = 0;
    const g = { save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() { n++; } };
    renderSword(g, s.world, own);
    return n;
  };
  assert.equal(count(false), 2, 'blade and arc');
  assert.equal(count(true), 0, 'the hero draws both');
});
