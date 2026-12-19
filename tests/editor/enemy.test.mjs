// The enemy editor (editor/enemies/): its pure page logic, the preview room, and the game
// side of custom-foe speed/damage (js/works/foes/roles.js registration, js/chapter/enemies.js movement,
// js/works/run.js contact damage). Validation of speed/damage lives with the other editor-data
// checks in tests/editor/custom.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs';
import { worksSim, col, FEET } from '../support/works-kit.mjs';
import { createEnemy } from '../../js/entities/enemy.js';
import { registerCustomFoe } from '../../js/works/foes/roles.js';
import { foeSpeed, foeDamage } from '../../js/works/custom/custom.js';
import {
  MOVEMENTS, clampSpeed, clampDamage, clampHealth, nextFreeDigit,
  normalizeFoe, foeToSave, allMaps, roomsUsingGlyph, makePreviewLevel, PREV_FLOOR,
} from '../../editor/enemies/enemies.js';

// Two custom crawlers registered the way the game registers editor foes: 1 is twice as fast
// (plain speed otherwise), 2 hits for 3 (plain speed otherwise).
registerCustomFoe('1', { name: 'Fast', base: 'crawler', hp: 3, speed: 2 });
registerCustomFoe('2', { name: 'Hard', base: 'crawler', hp: 3, damage: 3 });
registerCustomFoe('3', { name: 'Wild', base: 'crawler', hp: 3, speed: 9, damage: 9 });

test('enemy editor: a foe with speed 2 moves about twice as far as a plain foe', () => {
  const s = worksSim('ZF');
  s.idle();
  const fast = createEnemy({ kind: 'wk_custom1', x: col(34), bottom: FEET });
  const slow = createEnemy({ kind: 'wk_custom2', x: col(46), bottom: FEET });
  assert.equal(fast.speedMul, 2);
  assert.equal(slow.speedMul, 1, 'missing speed means the base behaviour');
  assert.equal(fast.damage, 1, 'missing damage means one heart of touch damage');
  assert.equal(slow.damage, 3);
  s.world.enemies.push(fast, slow);
  const fx = fast.x, sx = slow.x;
  s.step(240); // 2 seconds at the game's fixed step
  assert.ok(fast.grounded && slow.grounded, 'both stayed on the flat test floor');
  const fd = Math.abs(fast.x - fx), sd = Math.abs(slow.x - sx);
  assert.ok(sd > 40, `the plain foe walked ${sd.toFixed(1)}px in 2s`);
  const ratio = fd / sd;
  assert.ok(ratio > 1.6 && ratio < 2.4, `speed 2 travelled ${fd.toFixed(1)}px vs ${sd.toFixed(1)}px (ratio ${ratio.toFixed(2)})`);
});

test('enemy editor: a custom foe with damage 3 takes 3 health on touch', () => {
  const s = worksSim('ZF');
  s.idle();
  const e = createEnemy({ kind: 'wk_custom2', x: col(30), bottom: FEET });
  s.world.enemies.push(e);
  const hp0 = s.run.hp;
  for (let i = 0; i < 40 && s.run.hp === hp0; i++) {
    s.place(e.x + e.w / 2, e.y + e.h);
    s.step(2);
  }
  assert.equal(hp0 - s.run.hp, 3);
});

test('enemy editor: out-of-range speed/damage are clamped in the game, missing means plain', () => {
  assert.equal(foeSpeed({ speed: 9 }), 2);
  assert.equal(foeSpeed({ speed: 0.1 }), 0.5);
  assert.equal(foeSpeed({}), 1);
  assert.equal(foeDamage({ damage: 9 }), 3);
  assert.equal(foeDamage({ damage: 0 }), 1);
  assert.equal(foeDamage({}), 1);
  const wild = createEnemy({ kind: 'wk_custom3', x: col(20), bottom: FEET });
  assert.equal(wild.speedMul, 2);
  assert.equal(wild.damage, 3);
});

test('enemy editor: the six movement cards are the six real bases, in plain words', () => {
  assert.deepEqual(MOVEMENTS.map(m => [m.base, m.label]), [
    ['crawler', 'Walks back and forth'],
    ['sentry', 'Stands and shoots'],
    ['pod', 'Floats'],
    ['charger', 'Charges at you'],
    ['drifter', 'Flies after you'],
    ['bulwark', 'Shielded walker'],
  ]);
  for (const m of MOVEMENTS) assert.ok(m.svg.includes('<svg') && m.blurb, `${m.base} card has a picture and a blurb`);
});

test('enemy editor: settings are clamped the way the page offers them', () => {
  assert.equal(clampSpeed(undefined), 1);
  assert.equal(clampSpeed(0), 0.5);
  assert.equal(clampSpeed(3), 2);
  assert.equal(clampSpeed(1.26), 1.26, 'speed keeps its precision (the gate allows any finite 0.5 to 2)');
  assert.equal(clampDamage(0), 1);
  assert.equal(clampDamage(5), 3);
  assert.equal(clampDamage(2.4), 2);
  // ENT-1: one cap by tier in editor, gate and game (was: plain health kept up to 999 in the
  // editor while the game played 99).
  assert.equal(clampHealth(500), 99, 'a plain enemy caps at 99');
  assert.equal(clampHealth(500, 'mini'), 500, 'a mini-boss caps at 999');
  assert.equal(clampHealth(500, 'boss'), 500);
  assert.equal(clampHealth(5000, 'enemy'), 99);
  assert.equal(clampHealth(5000, 'boss'), 999);
  assert.equal(clampHealth('x', 'boss'), 3);
  assert.equal(nextFreeDigit({ 1: {}, 2: {}, 4: {} }), '3');
  // ENT-4: past 9 the pool continues with spare letters; null only when the whole pool is used.
  assert.equal(nextFreeDigit({ 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {}, 7: {}, 8: {}, 9: {} }), 'C');
  assert.equal(nextFreeDigit(Object.fromEntries('123456789CDEIJNOQTUVWZ'.split('').map(g => [g, {}]))), null);
});

test('enemy editor: saving a foe keeps defaults out and other fields intact', () => {
  const plain = foeToSave({}, normalizeFoe({ name: ' Biter ', base: 'crawler', hp: 3, sprite: 'biter' }));
  assert.deepEqual(plain, { name: 'Biter', base: 'crawler', hp: 3, sprite: 'biter', air: false, size: 1 });
  const tuned = foeToSave({ note: 'keep me' }, normalizeFoe({ name: 'Biter', base: 'charger', hp: 5, sprite: 'biter', speed: 1.5, damage: 2, size: 2 }));
  assert.equal(tuned.speed, 1.5);
  assert.equal(tuned.damage, 2);
  assert.equal(tuned.note, 'keep me');
  const reset = foeToSave(tuned, normalizeFoe({ name: 'Biter', base: 'charger', hp: 5, sprite: 'biter', speed: 1, damage: 1 }));
  assert.equal('speed' in reset, false, 'back to plain speed removes the field');
  assert.equal('damage' in reset, false, 'back to plain damage removes the field');
  assert.equal(normalizeFoe({ base: 'sentry' }).air, true, 'a shooter floats by default');
  assert.equal(normalizeFoe({ base: 'crawler' }).air, false, 'a walker stands on the floor by default');
  assert.equal(normalizeFoe({ base: 'nope' }).base, 'crawler');
});

test('enemy editor: rooms using a digit are found across new rooms, overrides and shipped maps', () => {
  const shipped = { A1: ['....', '.PP.'], A2: ['....', '####'] };
  const data = { rooms: { A9: { map: ['....', '.1..'] } }, overrides: { A2: { map: ['....', '.2..'] } } };
  const maps = allMaps(data, shipped);
  assert.deepEqual(roomsUsingGlyph(maps, '1'), ['A9']);
  assert.deepEqual(roomsUsingGlyph(maps, '2'), ['A2']);
  assert.deepEqual(roomsUsingGlyph(maps, '9'), []);
});

test('enemy editor: the preview floor is solid where the enemy stands and clear where it flies', () => {
  const level = makePreviewLevel();
  assert.equal(level.isSolidAt(100, PREV_FLOOR + 4), true, 'floor');
  assert.equal(level.isSolidAt(100, PREV_FLOOR - 20), false, 'air above the floor');
  assert.equal(level.rectHitsSolid(100, PREV_FLOOR - 9, 12, 10), true, 'a body standing on the floor touches it');
  assert.equal(level.rectHitsSolid(100, PREV_FLOOR - 60, 12, 10), false, 'a floating body touches nothing');
  assert.equal(level.raycast(40, 100, 440, 100), null, 'a clear shot across the room');
  assert.ok(level.raycast(240, 100, 240, PREV_FLOOR + 8), 'a shot into the floor is blocked');
});
