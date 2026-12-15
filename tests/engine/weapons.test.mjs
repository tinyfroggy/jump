import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, settled, hover, fire, projectiles, STEP, TILE, defineLevel } from '../support/helpers.mjs';
import { MACHINEGUN, PISTOL, SNIPER, RPG } from '../../js/tuning.js';
import { MOVE } from '../../js/config.js';

const tallAir = () => hover(makeSim('tall'), 30 * TILE, 100 * TILE);

// ---- Pistol and sniper ----------------------------------------------------------------------
for (const id of ['pistol', 'sniper']) {
  const T = id === 'pistol' ? PISTOL : SNIPER;

  test(`${id}: exact magazine size after a refill`, () => {
    const s = settled();
    assert.equal(s.p.chargeMax[id], T.rounds);
    assert.equal(s.p.charges[id], T.rounds);
  });

  test(`${id}: grounded and airborne shots both spend a round`, () => {
    const g = settled();
    fire(g, id, 180);
    assert.equal(g.p.charges[id], T.rounds - 1);
    const a = tallAir();
    fire(a, id, 180);
    assert.equal(a.p.charges[id], T.rounds - 1);
  });

  test(`${id}: an empty shot makes no projectile and no recoil`, () => {
    const s = tallAir();
    s.p.charges[id] = 0;
    s.p.chargeT[id] = -100;
    const ctl = tallAir();
    const before = projectiles(s);
    fire(s, id, 180);
    ctl.select(id);
    ctl.step(1);
    assert.equal(projectiles(s), before);
    assert.equal(s.p.vx, ctl.p.vx);
    assert.equal(s.p.vy, ctl.p.vy);
    assert.equal(s.p.ability, null);
  });

  test(`${id}: on the ground the magazine reloads back to full`, () => {
    const s = settled();
    fire(s, id, 180);
    s.settle();
    s.step(Math.round((T.reloadDelay + T.rounds * T.reload + 1) / STEP));
    assert.equal(s.p.charges[id], T.rounds);
  });

  test(`${id}: reloads while airborne too (no ground required)`, () => {
    const s = makeSim('tall');
    hover(s, 30 * TILE, 20 * TILE); // a long fall
    fire(s, id, 180);
    assert.equal(s.p.charges[id], T.rounds - 1);
    s.step(Math.round((T.reloadDelay + T.reload + 0.1) / STEP));
    assert.ok(!s.p.grounded);
    assert.equal(s.p.charges[id], T.rounds);
  });
}

test('weapon balance: pistol 2 rounds (1 dmg), sniper stronger than pistol, full MG mag = 7 dmg', () => {
  assert.equal(PISTOL.rounds, 2);
  assert.equal(PISTOL.damage, 1);
  assert.ok(SNIPER.damage > PISTOL.damage, 'sniper deals more damage than pistol');
  assert.ok(Math.abs(MACHINEGUN.rounds * MACHINEGUN.damage - 7) < 1e-9, 'full MG mag equals 7 damage');
  assert.ok(PISTOL.reload >= 1.4 && SNIPER.reload >= 2.0 && MACHINEGUN.reload >= 0.08 && RPG.cooldown >= 1.4, 'doubled recharge/cooldown');
});

function shot(id, deg) {
  const s = tallAir();
  const c0 = s.center();
  fire(s, id, deg);
  let rise = 0;
  s.step(Math.round(0.5 / STEP), t => { rise = Math.max(rise, c0.y - t.center().y); });
  return { dx: s.center().x - c0.x, rise };
}

test('sniper travels further sideways than the pistol', () => {
  const p = shot('pistol', 180), s = shot('sniper', 180);
  assert.ok(s.dx > p.dx * 1.5, `sniper ${s.dx} vs pistol ${p.dx}`);
});

test('sniper lifts less than the pistol', () => {
  const p = shot('pistol', 90), s = shot('sniper', 90);
  assert.ok(s.rise < p.rise * 0.5, `sniper ${s.rise} vs pistol ${p.rise}`);
});

test('sniper recoil is anisotropic at every measured angle', () => {
  for (const deg of [0, 15, 30, 45, 60, 75, 90]) {
    const s = tallAir();
    // aim below the horizon on the side away from travel: fire down-left -> pushed up-right
    fire(s, 'sniper', 180 - deg);
    const r = Math.PI * deg / 180;
    assert.ok(Math.abs(s.p.vx - Math.cos(r) * SNIPER.recoilX) < 30, `vx at ${deg}`);
    assert.ok(Math.abs(-s.p.vy - Math.sin(r) * SNIPER.recoilY) < 30, `vy at ${deg}`);
  }
});

// ---- RPG ------------------------------------------------------------------------------------
defineLevel('t_rpgwall', {
  cols: 60, rows: 40,
  solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39], [30, 5, 30, 35]],
  spawn: { x: 29 * TILE + 8, bottom: 36 * TILE },
});
defineLevel('t_rpgimp', {
  cols: 60, rows: 200,
  solids: [[0, 0, 59, 0], [0, 0, 0, 199], [59, 0, 59, 199], [0, 196, 59, 199]],
  spawn: { x: 30 * TILE, bottom: 196 * TILE },
  enemies: [{ x: 30 * TILE + 4, bottom: 90 * TILE, kind: 'dummy' }],
});

test('rpg: a floor blast launches the player', () => {
  const s = settled();
  const y0 = s.center().y;
  fire(s, 'rpg', 90);
  let rise = 0;
  s.step(90, t => { rise = Math.max(rise, y0 - t.center().y); });
  assert.ok(rise > 150, `rise ${rise}`);
  assert.equal(s.world.lastBlast.cause, 'surface');
});

test('rpg: a wall blast pushes the player off the wall', () => {
  const s = settled('t_rpgwall');
  const x0 = s.center().x;
  fire(s, 'rpg', 0);
  s.step(60);
  assert.ok(x0 - s.center().x > 100);
});

test('rpg: firing into empty air gives no movement', () => {
  for (const deg of [90, 0, -90]) {
    const s = tallAir();
    const c = tallAir();
    fire(s, 'rpg', deg);
    c.select('rpg');
    c.step(1);
    s.step(400);
    c.step(400);
    assert.equal(s.p.x, c.p.x, `x after firing at ${deg}`);
    assert.equal(s.p.y, c.p.y, `y after firing at ${deg}`);
  }
});

test('rpg: an expiring rocket gives no movement', () => {
  const s = tallAir(); // 1600 px of open air above: the rocket's 750 px range runs out first
  fire(s, 'rpg', -90);
  s.until(t => t.world.lastBlast, 600);
  assert.equal(s.world.lastBlast.cause, 'expire');
  assert.equal(s.world.lastBlast.moved, false);
});

test('rpg: hitting only an enemy in mid-air does not push the player', () => {
  const s = makeSim('t_rpgimp');
  const d = s.world.enemies[0];
  hover(s, d.x + d.w / 2, d.y - 8);
  const c = makeSim('t_rpgimp');
  hover(c, d.x + d.w / 2, d.y - 8);
  fire(s, 'rpg', 90);
  c.select('rpg');
  c.step(1);
  s.until(t => t.world.lastBlast, 60);
  c.step(s.steps - c.steps);
  assert.equal(s.world.lastBlast.cause, 'enemy');
  assert.equal(s.world.lastBlast.moved, false);
  assert.equal(s.p.vy, c.p.vy);
});

// ---- Machine gun ----------------------------------------------------------------------------
test('mg: exactly 50 rounds, one per shot', () => {
  const s = settled();
  assert.equal(s.p.chargeMax.machinegun, 50);
  assert.equal(s.p.charges.machinegun, 50);
  s.select('machinegun');
  s.aimDeg(0);
  s.input.hold('fire');
  s.step(1);
  assert.equal(s.p.charges.machinegun, 49);
  s.step(Math.round(0.5 / STEP) - 1);
  const shots = 50 - s.p.charges.machinegun;
  assert.ok(shots >= 14 && shots <= 17, `${shots} shots in 0.5 s`);
});

test('mg: magazine empties in 1.5-2 s of held fire', () => {
  const s = settled();
  s.select('machinegun');
  s.input.hold('fire');
  const n = s.until(t => t.p.charges.machinegun === 0, 600);
  const secs = n * STEP;
  assert.ok(secs >= 1.5 && secs <= 2.0, `${secs} s`);
});

// M1 baseline, pinned to the 'current' air mode. M2.1 made 'ground' the default: in open air it
// settles at the 'support' value (80 px/s), asserted separately.
for (const [mode, lo, hi] of [['current', 90, 140], ['ground', 75, 85]]) {
  test(`mg: firing down settles the fall into the slow-fall band (air mode ${mode})`, () => {
    const was = MACHINEGUN.airMode;
    MACHINEGUN.airMode = mode;
    try {
      for (const vy0 of [0, MOVE.maxFall]) {
        const s = tallAir();
        s.p.vy = vy0;
        s.select('machinegun');
        s.aimDeg(90);
        s.input.hold('fire');
        s.step(Math.round(1 / STEP));
        assert.ok(s.p.vy >= lo && s.p.vy <= hi, `vy ${s.p.vy} from ${vy0}`);
      }
    } finally {
      MACHINEGUN.airMode = was;
    }
  });
}

test('mg: no assistance once empty, no lift, no endless flight', () => {
  const s = tallAir();
  s.select('machinegun');
  s.aimDeg(90);
  s.input.hold('fire');
  let minVy = Infinity;
  s.until(t => { minVy = Math.min(minVy, t.p.vy); return t.p.charges.machinegun === 0; }, 400);
  s.step(Math.round(0.8 / STEP), t => { minVy = Math.min(minVy, t.p.vy); });
  assert.equal(s.p.charges.machinegun, 0);
  assert.ok(minVy >= 0, 'never pushes the player upward');
  assert.ok(s.p.vy > MOVE.maxFall - 1, `back to a normal fall (${s.p.vy})`);
});

test('mg: reloads fully on the ground', () => {
  const s = settled();
  s.select('machinegun');
  s.input.hold('fire');
  s.until(t => t.p.charges.machinegun === 0, 600);
  s.input.release('fire');
  s.step(Math.round((MACHINEGUN.reloadDelay + 50 * MACHINEGUN.reload + 0.2) / STEP));
  assert.equal(s.p.charges.machinegun, 50);
});

test('mg: switching away stops the slow fall and keeps the ammo count', () => {
  const s = tallAir();
  s.select('machinegun');
  s.aimDeg(90);
  s.input.hold('fire');
  s.step(30);
  const left = s.p.charges.machinegun;
  s.input.tap('slot1');
  s.input.release('fire');
  s.step(Math.round(0.6 / STEP));
  assert.equal(s.world.arsenal.states.machinegun.firingT, 0);
  assert.ok(s.p.vy > 300, 'falls normally again');
  assert.equal(s.p.charges.machinegun, left);
});
