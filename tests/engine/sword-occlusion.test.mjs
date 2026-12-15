// Sword occlusion: a slash must not cut through terrain. Standing under a solid
// floor, over one, or behind a solid wall, the blade used to reach an enemy on the
// other side whenever its centre was within reach (a one-tile floor is only 16 px).
// Now every slash interaction probes pivot -> target in the level's own solid grid:
// solid tiles block enemy hits and point targets (projectiles, spikes, bells, cracked
// walls), and a one-way plank (`=`) additionally blocks enemy hits when it separates
// the player from the enemy. Open-air hits, edge peeks around a corner, and breaking
// an adjacent cracked `X` wall keep working.
//
// Geometry is built by writing tiles into the flat ZF test room's level (kind + solid
// grids, exactly what collision reads) and aiming real sword presses at anchored
// target dummies (hp Infinity, pinned: e.hits counts the slashes that landed).
// Reach is SWORD.reach (22) + target width/2 (9) = 31 px to the centre, and every
// blocked case below is placed inside that reach, so reach alone cannot explain a miss.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../support/works-kit.mjs';
import { TILE } from '../support/harness.mjs';
import { createEnemy, registerEnemyKind } from '../../js/entities/enemy.js';
import { inSlashArc } from '../../js/abilities/sword.js';
import { T } from '../../js/chapter/room-level.js';
import { center } from '../../js/core/math.js';

registerEnemyKind('t_occl', { w: 18, h: 10, hp: Infinity, anchored: true, target: true });
registerEnemyKind('t_occl_tall', { w: 18, h: 30, hp: Infinity, anchored: true, target: true });

function setup() {
  const s = worksSim('ZF');
  s.idle();
  s.world.enemies = []; // ZF spawns none; make the target the only foe either way
  s.world.stats.swordHits = 0;
  return s;
}

// Write one tile kind into the live level (solid grid is what collision reads).
function putTile(s, c, r, kind) {
  const lv = s.world.level, i = r * lv.cols + c;
  lv.kind[i] = kind;
  lv.solid[i] = kind === T.SOLID || kind === T.CRACKED || kind === T.CRUMBLE || kind === T.GATE || kind === T.ANCHOR ? 1 : 0;
  return i;
}
function row(s, r, c0, c1, kind) { for (let c = c0; c <= c1; c++) putTile(s, c, r, kind); }

// An anchored target centred at x with its bottom at `bottom`.
function target(s, x, bottom, kind = 't_occl') {
  const e = createEnemy({ kind, x, bottom });
  s.world.enemies.push(e);
  return e;
}

// One real sword press at a held-in-place player (no dash charge, so the press only
// slashes), aimed at the target's centre. Returns the activations delta.
function slashHeld(s, px, pBottom, goal) {
  const p = s.p;
  p.charges.sword = 0; p.chargeT.sword = -100;
  const hold = () => { s.place(px, pBottom); p.grounded = false; p.vx = p.vy = 0; p.invulnT = 999; };
  hold(); s.step(2); hold();
  const pc = center(p), gc = goal.x !== undefined ? goal : center(goal);
  s.aim(gc.x - pc.x, gc.y - pc.y);
  p.facing = gc.x >= pc.x ? 1 : -1;
  const before = s.world.sword.activations;
  s.input.tap('sword');
  for (let i = 0; i < 24; i++) { hold(); s.step(1); }
  return s.world.sword.activations - before;
}

test('sword occlusion: no hit through a solid ceiling from underneath', () => {
  const s = setup();
  row(s, 8, 24, 32, T.SOLID); // floor slab y128..144, cols 24..32
  const e = target(s, 28 * TILE + 8, 8 * TILE); // standing on the slab: bottom 128, centre y123
  // Player hugging the slab underside: top at 144, centre y151, pivot (457,150);
  // centre distance ~27 < 31 reach, aimed straight up.
  const n = slashHeld(s, 28 * TILE + 8, 9 * TILE + 14, e);
  assert.equal(n, 1, 'the slash happened');
  assert.equal(e.hits, 0, 'the slash did not reach through the slab');
  assert.equal(s.world.stats.swordHits, 0);
});

test('sword occlusion: no hit through a solid floor from above', () => {
  const s = setup();
  row(s, 8, 24, 32, T.SOLID);
  const e = target(s, 28 * TILE + 8, 9 * TILE + 10); // top at slab bottom 144, centre y149
  // Player standing on the slab: bottom 128, pivot (457,120); centre distance ~29 < 31.
  const n = slashHeld(s, 28 * TILE + 8, 8 * TILE, e);
  assert.equal(n, 1, 'the slash happened');
  assert.equal(e.hits, 0, 'the slash did not reach through the floor');
});

test('sword occlusion: no hit through a solid wall', () => {
  const s = setup();
  for (let r = 5; r <= 12; r++) putTile(s, 28, r, T.SOLID); // wall x448..464
  const e = target(s, 464 + 9, 176); // left edge against the wall's right face, centre (473,171)
  // Player's right edge at the wall face x448: centre 444, pivot (445,168); distance ~28 < 31.
  const n = slashHeld(s, 444, 176, e);
  assert.equal(n, 1, 'the slash happened');
  assert.equal(e.hits, 0, 'the slash did not reach through the wall');
});

test('sword occlusion: a one-way plank blocks an enemy hit from underneath (and from on top)', () => {
  // From underneath: enemy standing on the plank, player strictly below it.
  let s = setup();
  row(s, 8, 24, 32, T.ONEWAY);
  let e = target(s, 28 * TILE + 8, 8 * TILE); // on the plank: bottom 128
  let n = slashHeld(s, 28 * TILE + 8, 9 * TILE + 14, e); // top at plank bottom 144
  assert.equal(n, 1, 'the slash happened');
  assert.equal(e.hits, 0, 'no killing the plank rider from underneath');

  // From on top: player standing on the plank, enemy directly below it.
  s = setup();
  row(s, 8, 24, 32, T.ONEWAY);
  e = target(s, 28 * TILE + 8, 9 * TILE + 10); // top at plank bottom 144
  n = slashHeld(s, 28 * TILE + 8, 8 * TILE, e);
  assert.equal(n, 1, 'the slash happened');
  assert.equal(e.hits, 0, 'no cutting down through the plank either');
});

test('sword occlusion: player and enemy on the same plank still trade hits', () => {
  const s = setup();
  row(s, 8, 24, 32, T.ONEWAY);
  const e = target(s, 28 * TILE + 8, 8 * TILE); // on the plank
  // Player also standing on the plank, 20 px left of the enemy centre.
  const n = slashHeld(s, 28 * TILE + 8 - 20, 8 * TILE, e);
  assert.equal(n, 1, 'the slash happened');
  assert.ok(e.hits > 0, 'same-tier hits are unaffected by the plank below');
});

test('sword occlusion: open air hits still land (same floor, and jumping above)', () => {
  // Same level, no terrain between.
  let s = setup();
  let e = target(s, 466, 200);
  let n = slashHeld(s, 440, 200, e);
  assert.equal(n, 1);
  assert.ok(e.hits > 0, 'a plain open-air slash hits');

  // Player above the enemy in open air, slashing down.
  s = setup();
  e = target(s, 456, 200); // centre y195
  n = slashHeld(s, 456, 180, e); // pivot y172, centre distance ~23 < 31
  assert.equal(n, 1);
  assert.ok(e.hits > 0, 'a downward open-air slash hits');
});

test('sword occlusion: an enemy whose edge peeks around a corner still takes the hit', () => {
  const s = setup();
  putTile(s, 20, 10, T.SOLID); // single block x320..336, y160..176
  // Tall enemy right of the block, its lower body exposed below the block's bottom
  // edge: rect x336..354, y158..188, centre (345,173). The probe to its centre clips
  // the block, but the probe to its near edge (336,182) passes underneath it.
  const e = target(s, 345, 188, 't_occl_tall');
  // Player under the block's left corner: centre (318,183), pivot (319,182);
  // centre distance ~27.5 < 31.
  const n = slashHeld(s, 318, 190, e);
  assert.equal(n, 1, 'the slash happened');
  assert.ok(e.hits > 0, 'the exposed lower edge takes the slash around the corner');
});

test('sword occlusion: point targets (deflect/bell/spike probes) are blocked by solid terrain', () => {
  const s = setup();
  const p = s.p;
  p.charges.sword = 0; p.chargeT.sword = -100;
  s.place(444, 176); p.grounded = false; p.facing = 1; // pivot (445,168)
  s.world.sword.slash = { t: 0, ang: 0, flip: false, dir: { x: 1, y: 0 }, hit: new Set(), rewarded: false, deflects: 0, dashed: false };
  assert.equal(inSlashArc(s.world, 460, 168), true, 'open-air point in reach and arc');
  putTile(s, 28, 10, T.SOLID); // wall x448..464 at the probe's height
  assert.equal(inSlashArc(s.world, 460, 168), false, 'the same point behind the wall is unreachable');
});

test('sword occlusion: an adjacent cracked X wall still breaks', () => {
  const s = setup();
  const i = putTile(s, 28, 10, T.CRACKED); // x448..464, y160..176
  const w = { c: 28, r: 10, broken: false, reinforced: false };
  s.world.level.cracked.push(w);
  // Player 8 px left of the wall, slashing right at it: centre x436, pivot (437,168).
  const n = slashHeld(s, 436, 176, { x: 456, y: 168 });
  assert.equal(n, 1, 'the slash happened');
  assert.equal(w.broken, true, 'the cracked wall broke');
  assert.equal(s.world.level.solid[i], 0, 'and is no longer solid');
});

test('sword occlusion: a cracked X wall behind solid stone does not break', () => {
  const s = setup();
  putTile(s, 28, 10, T.SOLID); // x448..464
  putTile(s, 29, 10, T.CRACKED); // x464..480, directly behind it
  const w = { c: 29, r: 10, broken: false, reinforced: false };
  s.world.level.cracked.push(w);
  // Player's right edge at the stone face: centre 444, pivot (445,168). The clamped
  // point on the X tile is 19 px away (inside reach+pad), but stone is between.
  const n = slashHeld(s, 444, 176, { x: 472, y: 168 });
  assert.equal(n, 1, 'the slash happened');
  assert.equal(w.broken, false, 'the blade cannot break stone to reach the cracked wall');
});
