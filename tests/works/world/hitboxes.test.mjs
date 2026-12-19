// Shared hitboxes (js/entities/hitboxes.js): the spirit of ANIM-4 from the owner's brief.
// Movement boxes are untouched; combat reads hurtboxes fitted to the visible art, attack boxes
// that only cover the visible threat on contact, and the hero's visible-body hurtbox.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET, col } from '../../support/works-kit.mjs';
import { createEnemy, enemyAt } from '../../../js/entities/enemy.js';
import { updateHostiles } from '../../../js/entities/hostile.js';
import {
  hurtBoxes, attackBoxes, playerHurtBoxes, sheetHurtBoxes, sheetAttackBoxes,
  boxesOverlap, pointInBoxes, boxesNearPoint, boxesNearSegment,
} from '../../../js/entities/hitboxes.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { registerCustomFoe } from '../../../js/works/foes/roles.js';

// Flat test room with a crier? Use the salvager (glyph c) for the contact and shot checks.
const W = 60, H = 17;
{
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][30] = 'c';
  ROOMS.ZHB = { name: 'Test ZHB', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS.ZHB = [[600, 40, 2, 1]];
}

const union = boxes => {
  const x0 = Math.min(...boxes.map(b => b.x)), y0 = Math.min(...boxes.map(b => b.y));
  const x1 = Math.max(...boxes.map(b => b.x + b.w)), y1 = Math.max(...boxes.map(b => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

test('hitboxes: enemyAt and shots use the visible hurtbox, not the movement box', () => {
  const e = createEnemy({ kind: 'wk_hound', x: 100, bottom: 200 });
  e.state = 'idle'; e.animT = 0.4; e.dir = 1;
  const world = { enemies: [e], player: null };
  const boxes = hurtBoxes(e, world);
  assert.ok(boxes.length > 1, 'the hound hurtbox is several rectangles');
  const move = { x: e.x, y: e.y, w: e.w, h: e.h };
  const wing = boxes.find(b => b.x + b.w <= move.x || b.x >= move.x + move.w || b.y + b.h <= move.y || b.y >= move.y + move.h);
  assert.ok(wing, 'a visible part of the hound lies outside its movement box');
  const px = wing.x + wing.w / 2, py = wing.y + wing.h / 2;
  assert.ok(!pointInBoxes([move], px, py), 'test point is outside the old movement box');
  assert.equal(enemyAt(world, px, py), e, 'a shot / Hook point on the visible wing hits the hound');
  assert.equal(enemyAt(world, 250, 50), undefined, 'empty air still misses');
});

test('hitboxes: contact damage follows the visible attack shape, not the movement box', () => {
  const s = worksSim('ZHB'); s.idle();
  const e = s.world.enemies.find(x => x.kind === 'wk_salvager');
  assert.ok(e, 'room has the salvager');
  assert.equal(e.state, 'patrol');
  // Pick a point of the salvager's visible attack shape that lies outside its movement box,
  // put the hero's feet there on the floor, and step: the old movement boxes are clear, the
  // visible body overlaps the hero's hurtbox and hurts.
  const atk = attackBoxes(e, s.world);
  assert.ok(atk.length > 0, 'salvager has contact attack shapes');
  const move = { x: e.x, y: e.y, w: e.w, h: e.h };
  let spot = null;
  for (const b of atk) for (const [fx, fy] of [[0.5, 0.9], [0.2, 0.9], [0.8, 0.9]]) {
    const px = b.x + b.w * fx, py = b.y + b.h * fy;
    if (!pointInBoxes([move], px, py)) { spot = { px, py }; break; }
    if (spot) break;
  }
  assert.ok(spot, 'a visible salvager part lies outside its movement box');
  s.p.x = spot.px - s.p.w / 2; s.p.y = e.y + e.h - s.p.h; s.p.vx = 0; s.p.vy = 0;
  s.p.iframeT = 0; s.p.invulnT = 0;
  const hp = s.run.hp;
  assert.equal(boxesOverlap([{ x: s.p.x, y: s.p.y, w: s.p.w, h: s.p.h }], [move], 1), false,
    'the old movement boxes are clear');
  assert.ok(boxesOverlap(playerHurtBoxes(s.p, s.world), atk), 'visible attack shape overlaps the hero hurtbox');
  s.step(1);
  assert.ok(s.run.hp < hp, 'the visible salvager body hurt the hero on contact');
});

test('hitboxes: harmless parts do not hurt (Veil canopy) and attack shapes sit inside hurtboxes', () => {
  const hurtV = sheetHurtBoxes('wk_veil', 'dive', 0);
  const atkV = sheetAttackBoxes('wk_veil', 'dive', 0);
  assert.ok(hurtV.length && atkV.length, 'veil has hurt and attack shapes while diving');
  assert.ok(union(atkV).w < union(hurtV).w * 0.72, 'only the illuminated centre attacks, not the torn wing canopy');
  assert.equal(sheetAttackBoxes('wk_veil', 'watch', 0).length, 0, 'watching is harmless');
  assert.equal(sheetAttackBoxes('wk_moth', 'burst', 0).length, 0, 'the Ink Nautilus never hurts by contact');
  // Every attack rectangle is contained in a hurt rectangle on every sheet frame.
  const allAttack = [
    ['wk_salvager', 'crawl'], ['wk_tracker', 'chase'], ['wk_choir', 'advance'], ['wk_piston', 'charge'], ['wk_eye', 'pose'],
    ['wk_hanged', 'idle'], ['wk_flayer', 'lunge'], ['wk_crier', 'call'], ['wk_veil', 'dive'], ['wk_hound', 'gallop'],
    ['wk_censer', 'swing'], ['wk_reaver', 'cleave'], ['wk_kiln', 'erupt'],
  ];
  for (const [id, state] of allAttack) {
    const hurt = sheetHurtBoxes(id, state, 0), atk = sheetAttackBoxes(id, state, 0);
    assert.ok(atk.length > 0, `${id}.${state} has attack shapes`);
    for (const a of atk) assert.ok(hurt.some(h => a.x >= h.x && a.y >= h.y && a.x + a.w <= h.x + h.w && a.y + a.h <= h.y + h.h),
      `${id}.${state}: attack rect inside a hurt rect`);
  }
  // Hound trailing procession cloth behind the gallop is clipped out of the attack shape.
  const hurtH = sheetHurtBoxes('wk_hound', 'gallop', 0), atkH = sheetAttackBoxes('wk_hound', 'gallop', 0);
  assert.ok(union(atkH).x > union(hurtH).x + 10, 'the trailing tail is not an attack box');
  assert.equal(sheetAttackBoxes('wk_hound', 'walk', 0).length, 0, 'walking contact is harmless');
});

test('hitboxes: the hero hurtbox matches the visible stalker, not its movement box', () => {
  const hero = sheetHurtBoxes('hero', 'idle', 0);
  assert.ok(hero.length > 1, 'hero hurtbox uses body-sized rectangles');
  const u = union(hero);
  assert.ok(u.w >= 10 && u.w <= 24, `hero hurtbox width ${u.w} canvas px is body-sized`);
  assert.ok(u.h >= 12 && u.h <= 24, `hero hurtbox height ${u.h} canvas px is body-sized`);
  const s = worksSim('ZF');
  s.p.animT = 0; s.p.grounded = true; s.p.vx = 0; s.p.vy = 0;
  const boxes = playerHurtBoxes(s.p, s.world);
  assert.ok(boxes.length > 0, 'the Works hero has hurtboxes');
  const b = union(boxes);
  // The 0.5-scale stalker body is about 10-13 world px wide, not the 8x14 movement rect.
  assert.ok(b.w >= 9 && b.w <= 16, `hero hurtbox world width ${b.w}`);
  assert.ok(b.h >= 14 && b.h <= 22, `hero hurtbox world height ${b.h}`);
  assert.equal(b.x === s.p.x && b.y === s.p.y && b.w === s.p.w && b.h === s.p.h, false, 'hurtbox is not just the movement box');
  // A hostile orb in the visible hero body above the movement box hurts; through the movement
  // box there is no change to the movement box itself.
  s.p.iframeT = 0; s.p.invulnT = 0;
  const hb = boxes.find(q => q.y + q.h <= s.p.y) || boxes.find(q => q.x < s.p.x || q.y < s.p.y);
  assert.ok(hb, 'a visible hero part extends beyond the movement box');
  const px = Math.min(s.p.x + s.p.w - 0.5, Math.max(s.p.x + 0.5, hb.x + hb.w / 2));
  const py = hb.y + Math.min(hb.h - 0.5, Math.max(0.5, Math.min(hb.y + hb.h, s.p.y) - hb.y + 0.5));
  const hp = s.run.hp;
  s.world.hostiles.push({ x: px, y: py, vx: 0, vy: 0, life: 1, owner: 'enemy', source: null, dead: false, ignoredPlayer: false, deflectable: true, r: 0, animT: 0 });
  updateHostiles(s.world, 1 / 120);
  assert.ok(s.run.hp < hp, 'an orb touching the visible hero body hurts');
});

test('hitboxes: boss bodies, parts and editor-made foes all have fitted hurtboxes', () => {
  const base = () => ({ floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 });
  const bosses = [
    ['ab_body', { A: base(), bx: 100, face: 1, phase: 1, state: 'hover', t: 0 }],
    ['mt_body', { A: base(), bx: 100, face: 1, phase: 1, state: 'idle', t: 0 }],
    ['wm_body', { A: base(), bx: 100, face: 1, phase: 1, state: 'idle', t: 0 }],
    ['sc_body', { A: base(), bx: 100, face: 1, phase: 1, state: 'read', t: 0 }],
    ['sc_head', { A: base(), bx: 100, face: 1, phase: 1, state: 'read', t: 0 }],
    ['reg_core', { A: base(), cx: 100, cy: 80, name: 'registrar', phase: 1, state: 'rest', active: true, t: 0, open: false, levels: [] }],
    ['cw_body', { A: base(), bx: 100, by: 100, hot: false, phase: 1, state: 'rest', t: 0 }],
    ['cw_weight', { A: base(), bx: 100, by: 100, hot: false, phase: 1, state: 'rest', t: 0 }],
  ];
  for (const [kind, boss] of bosses) {
    if (kind === 'sc_head' || kind === 'sc_body') boss.head = { x: 79, y: 30, w: 30, h: 28 };
    const e = createEnemy({ kind, x: 90, bottom: 160 });
    e.boss = boss;
    if (kind === 'sc_body') { e.x = 70; e.y = 73; }       // centre (102, 90) = floorY - 70
    else if (kind === 'sc_head') { e.x = 79; e.y = 30; }  // centre (94, 44) = floorY - 116
    else if (kind === 'reg_core') { e.x = 100 - e.w / 2; e.y = 80 - e.h / 2; }
    else { e.x = 100 - e.w / 2; e.y = 100 - e.h / 2; }
    const boxes = hurtBoxes(e, { player: null, t: 0 });
    assert.ok(boxes.length > 0, `${kind}: has fitted hurtboxes`);
    const u = union(boxes);
    assert.ok(u.w > 0 && u.h > 0, `${kind}: non-empty hurtbox union`);
  }
  const clerk = createEnemy({ kind: 'reg_core', x: 90, bottom: 160 });
  clerk.boss = { A: base(), cx: 100, cy: 80, name: 'clerk', phase: 1, state: 'rest', active: true, t: 0, open: false };
  const cb = hurtBoxes(clerk, { player: null, t: 0 });
  assert.ok(cb.length > 0 && union(cb).h > 40, 'the Clerk composite uses its own sheet');
  // An editor-made foe with a custom drawing gets shapes sized to that drawing and its size factor.
  const prev = CUSTOM.sprites.test_big_foe;
  CUSTOM.sprites.test_big_foe = {
    palette: { a: '#ffca42', '.': null },
    frames: [['aaaaa', 'a...a', 'aaaaa'], ['aaaaa', 'a...a', 'aaaaa']],
  };
  try {
    registerCustomFoe('9', { name: 'Big sprite', base: 'crawler', hp: 3, sprite: 'test_big_foe', size: 3, air: false });
    const ce = createEnemy({ kind: 'wk_custom9', x: 100, bottom: 200 });
    ce.animT = 0;
    const cboxes = hurtBoxes(ce, { player: null, t: 0 });
    assert.ok(cboxes.length > 0, 'custom foe has fitted hurtboxes');
    const cu = union(cboxes);
    assert.ok(Math.abs(cu.w - 15) <= 0.01, `custom 5px drawing at size 3 is 15px wide (got ${cu.w})`);
    assert.ok(Math.abs(cu.h - 9) <= 0.01, `custom 3px drawing at size 3 is 9px tall (got ${cu.h})`);
    assert.notEqual(cu.w, ce.w, 'hurtbox follows the drawing, not the movement box width');
    assert.ok(attackBoxes(ce, { player: null, t: 0 }).length > 0, 'a crawler-based custom foe has contact shapes');
  } finally {
    if (prev === undefined) delete CUSTOM.sprites.test_big_foe; else CUSTOM.sprites.test_big_foe = prev;
  }
  // A custom foe keeps the borrowed behaviour's contact rule: a floating pod is harmless, and a
  // stunned charger is not a contact threat, so their attack shapes are empty in those states.
  const sprite = { palette: { a: '#ffca42', '.': null }, frames: [['aaaaa', 'a...a', 'aaaaa']] };
  CUSTOM.sprites.test_float_foe = sprite;
  CUSTOM.sprites.test_ram_foe = sprite;
  try {
    registerCustomFoe('8', { name: 'Float sprite', base: 'pod', hp: 1, sprite: 'test_float_foe', size: 2, air: true });
    const float = createEnemy({ kind: 'wk_custom8', x: 100, bottom: 200 });
    assert.ok(hurtBoxes(float, { player: null, t: 0 }).length > 0, 'floating custom foe still has hurtboxes');
    assert.equal(attackBoxes(float, { player: null, t: 0 }).length, 0, 'floating custom foe has no contact attack boxes');
    registerCustomFoe('7', { name: 'Ram sprite', base: 'charger', hp: 2, sprite: 'test_ram_foe', size: 1, air: false });
    const ram = createEnemy({ kind: 'wk_custom7', x: 100, bottom: 200 });
    ram.state = 'charge';
    assert.ok(attackBoxes(ram, { player: null, t: 0 }).length > 0, 'charging custom foe has contact shapes');
    ram.state = 'stunned';
    assert.equal(attackBoxes(ram, { player: null, t: 0 }).length, 0, 'stunned custom foe has no contact shapes');
  } finally {
    delete CUSTOM.sprites.test_float_foe;
    delete CUSTOM.sprites.test_ram_foe;
  }
});

test('hitboxes: ranged enemy attacks test the hero visible body, not its movement box', () => {
  const s = worksSim('ZF');
  s.step(1);
  const p = s.p;
  p.animT = 0; p.grounded = true; p.vx = 0; p.vy = 0;
  const hero = playerHurtBoxes(p, s.world), move = [{ x: p.x, y: p.y, w: p.w, h: p.h }];
  // A point just above the movement box, inside the drawn head/hood hurtbox.
  const hb = hero.find(b => b.y < p.y);
  assert.ok(hb, 'visible hero hurtbox extends above the 8x14 movement box');
  const px = hb.x + hb.w / 2, py = hb.y + 0.01;
  assert.equal(boxesNearPoint(move, px, py, 3), false, 'old movement box + radius misses it');
  assert.equal(boxesNearPoint(hero, px, py, 3), true, 'hero visible hurtbox catches the beam/pulse');
  assert.equal(boxesNearSegment(move, px - 40, py, px + 40, py, 3), false, 'old movement segment misses it');
  assert.equal(boxesNearSegment(hero, px - 40, py, px + 40, py, 3), true, 'beam segment hits the visible body');
});
