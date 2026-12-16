import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, settled, hover, fire, projectiles, STEP, TILE, defineLevel } from '../support/helpers.mjs';
import { MACHINEGUN, PISTOL, SNIPER, RPG } from '../../js/tuning.js';
import { MOVE, MAX_SPEED } from '../../js/config.js';
import { explode } from '../../js/weapons/rpg.js';
import { directionalRecoil } from '../../js/weapons/recoil.js';
import { createEnemy } from '../../js/entities/enemy.js';
import { fireHostile } from '../../js/entities/hostile.js';
import { RoomLevel } from '../../js/chapter/room-level.js';
import { createPlayer } from '../../js/entities/player.js';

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

test('weapon balance: pistol 2 rounds (3 dmg), sniper stronger than pistol, full MG mag = 7 dmg', () => {
  assert.equal(PISTOL.rounds, 2);
  assert.equal(PISTOL.damage, 3);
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

test('P3: recoil keeps a faster along-speed but never above MAX_SPEED', () => {
  const t = { perpKeep: 0.25, dashTime: 0.16, dashGravity: 0.12, wallLock: 0.08 };
  const fast = { x: 950, y: 0, w: 8, h: 14, vx: 950, vy: 0, ability: null };
  const along = directionalRecoil({ player: fast }, { x: 1, y: 0 }, 300, t);
  assert.ok(Math.hypot(fast.vx, fast.vy) <= MAX_SPEED + 1e-9, `speed ${Math.hypot(fast.vx, fast.vy)}`);
  assert.equal(fast.vx, MAX_SPEED, 'along-speed capped at MAX_SPEED');
  assert.ok(along <= MAX_SPEED + 1e-9, `returned along ${along}`);
  // A perpendicular part on top of the along-speed is capped too, direction kept.
  const side = { x: 0, y: 0, w: 8, h: 14, vx: 0, vy: 880, ability: null };
  directionalRecoil({ player: side }, { x: 1, y: 0 }, 300, { ...t, perpKeep: 1 });
  assert.ok(Math.hypot(side.vx, side.vy) <= MAX_SPEED + 1e-9, `speed ${Math.hypot(side.vx, side.vy)}`);
  assert.ok(Math.abs(side.vy / side.vx - 880 / 300) < 1e-9, 'direction preserved by the cap');
  // An ordinary shot from rest is unchanged.
  const rest = { x: 0, y: 0, w: 8, h: 14, vx: 0, vy: 0, ability: null };
  assert.equal(directionalRecoil({ player: rest }, { x: 1, y: 0 }, 300, t), 300);
  assert.equal(rest.vx, 300);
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

test('P3: an RPG blast aligned with fast flight never leaves speed above MAX_SPEED', () => {
  const s = settled();
  const p = s.p;
  p.vx = 750; p.vy = -450; p.grounded = false; // 874.6 px/s, under the cap
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  explode(s.world, cx - 12, cy + 7, 'surface');
  assert.equal(s.world.lastBlast.moved, true);
  const speed = Math.hypot(p.vx, p.vy);
  assert.ok(speed <= MAX_SPEED + 1e-9, `speed ${speed.toFixed(1)} after the blast`);
  assert.ok(Math.abs(speed - MAX_SPEED) < 1e-6, 'capped exactly at MAX_SPEED');
  assert.ok(Math.abs(p.vy / p.vx - -768.4 / 1157.6) < 0.01, 'blast direction preserved by the cap');
});

test('rpg blast under flipped gravity: the launch bias follows the gravity side (sibling of P2-4)', () => {
  // A blast beside the player launches with an "up" bias: world-up normally,
  // world-down (away from the ceiling ground) when gravity is flipped.
  for (const [gravSign, want] of [[1, -1], [-1, 1]]) {
    const s = settled();
    const p = s.p;
    p.gravSign = gravSign; p.vx = 0; p.vy = 0; p.grounded = false;
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    explode(s.world, cx - 12, cy, 'surface'); // blast due left of centre: the bias alone decides vy
    assert.equal(s.world.lastBlast.moved, true, `gravSign ${gravSign}: blast moved the player`);
    assert.ok(Math.sign(p.vy) === want, `gravSign ${gravSign}: vy=${p.vy.toFixed(1)} (bias toward local up)`);
  }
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

test('P2-4: hook slingshot launches away from the gravity ground under flipped gravity', () => {
  // Mirror of probe5: hook the ceiling, press jump while pulling. Normal gravity
  // slingshots up (vy<0); flipped, the same launcher must slingshot world-down
  // (vy>0, away from the ceiling that is now the ground), not into it.
  for (const [gravSign, want] of [[1, -1], [-1, 1]]) {
    const s = makeSim('flat');
    const p = s.p;
    p.gravSign = gravSign;
    p.x = 30 * TILE; p.y = 48; p.vx = 0; p.vy = 0;
    s.select('hook');
    s.aim(0, -1);
    s.input.hold('fire');
    let pulled = false;
    for (let i = 0; i < 120 && !pulled; i++) { s.step(1); pulled = !!(p.ability && p.ability.kind === 'hookPull'); }
    s.input.release('fire');
    assert.ok(pulled, `gravSign ${gravSign}: hook latched and pulling`);
    s.input.tap('jump'); s.input.hold('jump');
    s.step(1);
    s.input.release('jump');
    assert.ok(Math.sign(p.vy) === want && Math.abs(p.vy) > 150, `gravSign ${gravSign}: vy after slingshot ${p.vy.toFixed(1)}`);
    assert.equal(p.ability, null, `gravSign ${gravSign}: pull released`);
  }
});

test('hook climbLip under flipped gravity: arrival lands on the underside of a ceiling ledge', () => {
  // Flipped analogue of hooking onto a ledge lip: a block hangs from the ceiling
  // (col 40, rows 1-3, underside y=64). The player, hanging on the ceiling,
  // hooks its lower corner; the arrival lip-climb must step world-down onto
  // the underside (the local "top" of that ledge), not world-up.
  defineLevel('t_lipflip', {
    cols: 80, rows: 40,
    solids: [[0, 0, 79, 0], [0, 0, 0, 39], [79, 0, 79, 39], [0, 36, 79, 39], [40, 1, 40, 3]],
    spawn: { x: 26 * TILE, bottom: TILE },
  });
  const s = makeSim('t_lipflip');
  const p = s.p;
  p.gravSign = -1; p.x = 26 * TILE; p.y = 16; p.vx = 0; p.vy = 0; p.grounded = false;
  s.step(3);
  assert.ok(p.grounded, 'hanging on the ceiling');
  s.select('hook');
  const c = s.center();
  s.aim(40 * TILE + 2 - c.x, 64 - 2 - c.y);
  s.input.tap('fire');
  let pulled = false;
  for (let i = 0; i < 600 && !(pulled && !p.ability); i++) { s.step(1); if (p.ability?.kind === 'hookPull') pulled = true; }
  assert.ok(pulled, 'hook latched and pulled');
  s.step(120);
  assert.ok(Math.abs(p.y - 64) < 1, `hanging on the ledge underside y=${p.y.toFixed(1)} (expect 64)`);
  assert.ok(p.x + p.w / 2 >= 40 * TILE, `over the hanging block (centre col ${((p.x + p.w / 2) / TILE).toFixed(1)})`);
  assert.ok(p.grounded, 'standing (hanging) on the underside');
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

// ---- P3-1: an RPG blast must not reach through a solid wall -------------------------------
// t_rpgwall: wall at col 30 (x 480..496), floor row 36. Blast 6px left of the wall face.
test('P3-1: RPG blast damage and push stop at a solid wall (enemy and player)', () => {
  const s = settled('t_rpgwall');
  const p = s.p;
  const blastX = 30 * TILE - 6, blastY = 36 * TILE - 10;
  // Enemy on the far side of the wall, well inside the blast range.
  const e = createEnemy({ kind: 'imp', x: 496 + 12, bottom: 36 * TILE });
  s.world.enemies = [e];
  explode(s.world, blastX, blastY, 'surface');
  assert.equal(e.hp, 3, 'enemy behind the wall took blast damage');
  assert.equal(e.vx, 0, 'enemy behind the wall was pushed');
  // Player on the far side of the wall, centre 42px from the blast (radius 52).
  p.x = 496 + 16; p.y = blastY - p.h / 2; p.vx = 0; p.vy = 0;
  explode(s.world, blastX, blastY, 'surface');
  assert.equal(s.world.lastBlast.moved, false, 'blast moved the player through the wall');
  assert.equal(p.vx, 0);
  assert.equal(p.vy, 0);
  // Control: the same blast still hits an enemy on its own side of the wall.
  const e2 = createEnemy({ kind: 'imp', x: blastX - 40, bottom: 36 * TILE });
  s.world.enemies = [e2];
  explode(s.world, blastX, blastY, 'surface');
  assert.ok(e2.hp < 3, 'control: enemy on the blast side still takes damage');
});

// ---- P6-1: an RPG blast must not reach through a one-way plank -----------------------------
// The sword's pathBlocked already counts planks for enemy hits; the blast is an area
// effect and must be shadowed the same way (player push and enemy damage alike).
test('P6-1: RPG blast damage and push stop at a one-way plank (enemy and player)', () => {
  const plankLevel = () => {
    const rows = [];
    for (let r = 0; r < 10; r++) rows.push(r === 0 || r === 9 ? '#'.repeat(12) : `#${'.'.repeat(10)}#`);
    rows[5] = '#==========#'; // plank row y 80..96, cols 1..10
    return new RoomLevel({ id: 't', map: rows });
  };
  const fakeWorld = (level, p, enemies = []) => ({ level, player: p, enemies, effects: { spawn() {}, addShake() {}, particle() {} } });
  const mkPlayer = (x, y) => { const p = createPlayer(); p.x = x; p.y = y; p.vx = 0; p.vy = 0; return p; };
  // Blast just below the plank underside must not launch a player standing ON the plank.
  {
    const p = mkPlayer(80, 66); p.y = 80 - p.h;
    const w = fakeWorld(plankLevel(), p);
    explode(w, 88, 100, 'surface'); // 4px below the plank underside, under the player's centre
    assert.equal(w.lastBlast.moved, false, 'blast below a plank launched the player standing on it');
    assert.equal(p.vx, 0);
    assert.equal(p.vy, 0);
  }
  // Blast above the plank must not push a player below it down through it.
  {
    const p = mkPlayer(80, 98);
    const w = fakeWorld(plankLevel(), p);
    explode(w, 84, 76, 'surface');
    assert.equal(w.lastBlast.moved, false, 'blast above a plank pushed the player below it through the plank');
    assert.equal(p.vx, 0);
    assert.equal(p.vy, 0);
  }
  // An enemy standing on the plank takes no blast damage from underneath it.
  {
    const p = mkPlayer(160, 20);
    const e = { x: 80, y: 80 - 13, w: 10, h: 13, vx: 0, vy: 0, dead: false, hp: 9, kind: 'imp' };
    const w = fakeWorld(plankLevel(), p, [e]);
    explode(w, 85, 100, 'surface');
    assert.equal(e.hp, 9, 'enemy on a plank was damaged by a blast underneath it');
    assert.equal(e.vx, 0);
    assert.equal(e.vy, 0);
  }
  // Controls: a blast on the player's own side of the plank still pushes them.
  {
    const below = mkPlayer(80, 98); // centre (84,105), blast 30px left in open air below the plank
    const w1 = fakeWorld(plankLevel(), below);
    explode(w1, 54, 105, 'surface');
    assert.equal(w1.lastBlast.moved, true, 'control: blast below the plank no longer pushes a player below it');
    const onTop = mkPlayer(80, 66); onTop.y = 80 - onTop.h; // centre (84,73), blast 30px left above the plank
    const w2 = fakeWorld(plankLevel(), onTop);
    explode(w2, 54, 73, 'surface');
    assert.equal(w2.lastBlast.moved, true, 'control: blast above the plank no longer pushes a player standing on it');
  }
});

// ---- P3-2: shots aimed exactly at a convex tile corner must hit that corner --------------
defineLevel('t_cornerpillar', {
  cols: 60, rows: 24,
  solids: [[0, 0, 59, 0], [0, 0, 0, 23], [59, 0, 59, 23], [0, 23, 59, 23], [30, 12, 30, 22]],
  spawn: { x: 24 * TILE, bottom: 23 * TILE },
});
// Pillar top-left corner at (480, 192).
test('P3-2: hook aimed exactly at a pillar top corner latches and climbs on top', () => {
  const s = makeSim('t_cornerpillar');
  s.select('hook');
  s.place(24 * TILE, 23 * TILE); s.settle(300);
  s.aimDeg(-60.5); // from the settled pivot this is the corner (480,192)
  s.input.hold('fire'); s.step(1); s.input.release('fire');
  for (let i = 0; i < 720; i++) s.step(1);
  assert.ok(Math.abs(s.p.y + s.p.h - 192) < 0.01 && s.p.grounded,
    `hook latched the corner and climbed on top (bottom=${(s.p.y + s.p.h).toFixed(1)}, grounded=${s.p.grounded})`);
});

test('P3-2: sniper bullet aimed exactly at a pillar corner dies at the corner', () => {
  const s = makeSim('t_cornerpillar');
  s.select('sniper');
  s.place(24 * TILE, 23 * TILE); s.settle(300);
  const p = s.p;
  const pivot = { x: p.x + p.w / 2 + p.facing, y: p.y + 6 };
  const ang = Math.atan2(192 - pivot.y, 480 - pivot.x);
  p.aim = { x: Math.cos(ang), y: Math.sin(ang) };
  s.input.hold('fire'); s.step(1); s.input.release('fire');
  let passedCorner = false;
  for (let i = 0; i < 60; i++) {
    s.step(1);
    const b = s.world.arsenal.states.sniper.bullets[0];
    if (b && b.x > 480 && b.y < 192) passedCorner = true;
  }
  assert.equal(passedCorner, false, 'bullet sampled past the exact corner without dying');
  assert.equal(s.world.arsenal.states.sniper.bullets.length, 0, 'bullet died at the corner');
});

test('P3-2 sibling: hostile projectile aimed exactly at a corner dies at the corner', () => {
  const s = makeSim('t_cornerpillar');
  const p = s.p;
  p.x = 2 * TILE; p.y = 20 * TILE; p.vx = 0; p.vy = 0; // keep the orb path clear of the player
  const sx = 300, sy = 360, sp = 300;
  const d = Math.hypot(480 - sx, 192 - sy);
  const o = fireHostile(s.world, null, sx, sy, (480 - sx) / d * sp, (192 - sy) / d * sp);
  for (let i = 0; i < 120 && !o.dead; i++) s.step(1);
  assert.ok(o.dead, 'hostile projectile died');
  assert.ok(!(o.x > 480 && o.y < 192), `hostile passed the corner alive (x=${o.x.toFixed(1)}, y=${o.y.toFixed(1)})`);
});
