// The Spine Lantern (wk_lantern, glyph L): floating Vertebrae catacomb lantern, 26x34, 5 HP, in B4 col 25 row 11.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { AIR_BODIES, checkAirBodies } from '../../../tools/works/custom-apply.mjs';
import { MAPS } from '../../../js/works/room-maps.js';

const KIND = 'wk_lantern', W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

let cell = 600;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[8][30] = 'L';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'B', zone: 'Test', zoneId: 'wk_vertebrae', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZL1');
room('ZL2', slab(1, 15, 26, 26));

const lanternOf = s => s.world.enemies.find(e => e.kind === KIND);
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
const secs = n => n * STEP;
function start(roomId, playerCol, { alone = false } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = lanternOf(s); assert.ok(e, `${roomId} has a Spine Lantern`);
  s.at(playerCol, FEET); s.p.invulnT = 0; s.p.iframeT = 0;
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 600, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);

test('Spine Lantern editor & map wiring (B4 col 25 row 11, 26x34 aerial, 5 HP)', () => {
  assert.equal(FOE_OF.L, KIND);
  assert.ok(AIR_FOES.has('L'));
  assert.equal(AIR_CENTRED.L, 17);
  assert.equal(FOE_KINDS.wk_lantern, 'Spine Lantern');
  assert.equal(GLYPHS.L.sprite, 'wk_lantern');
  assert.deepEqual(AIR_BODIES.L, [26, 34]);
  const def = enemyKindDef(KIND);
  assert.equal(def.w, 26); assert.equal(def.h, 34); assert.equal(def.hp, 5);
  assert.equal(MAPS.B4[11][25], 'L', 'Spine Lantern sits at B4 col 25 row 11');
  assert.equal(MAPS.B4[11][22], '.', 'old B4 col 22 row 11 spot is empty');
  const errors = [];
  checkAirBodies({ B4: { w: MAPS.B4[0].length, h: MAPS.B4.length, at: (c, r) => MAPS.B4[r][c] } }, errors);
  assert.deepEqual(errors, []);
  const { e } = start('B4', 4, { alone: true });
  assert.equal(e.state, 'watch');
});

test('Spine Lantern tolls, fires Twin-Phase + and x Pinwheel Nova (8 bolts), then dims', () => {
  const { s, e } = start('ZL1', 25);
  inState(s, e, 'toll', 180);
  assert.equal(foeHurts(e), false, 'never hurts on contact');
  const tollSteps = inState(s, e, 'flare', 150);
  assert.ok(secs(tollSteps) >= 0.54 && secs(tollSteps) <= 0.64);
  const seen = new Set(orbs(s, e));
  assert.equal(seen.size, 4, 'Pulse 1 fires 4 cardinal (+) Ember-Spindle Bolts');
  inState(s, e, 'dim', 120, () => { for (const o of orbs(s, e)) seen.add(o); });
  const fired = [...seen];
  assert.equal(fired.length, 8, 'both pulses fire all 8 Pinwheel Nova bolts');
  assert.equal(fired.filter(o => !o.diag).length, 4, '4 cardinal bolts');
  assert.equal(fired.filter(o => o.diag).length, 4, '4 diagonal bolts');
  for (const o of fired) {
    assert.equal(o.sprite, 'wk_lantern_bolt');
    assert.equal(o.rotate, true);
    assert.ok(o.trail);
  }
  assert.equal(foeHurts(e), false, 'dim is harmless');
});

test('Spine Lantern stun/Hook cancels toll & flare, dies at 5 HP', () => {
  const { s, e } = start('ZL1', 25);
  inState(s, e, 'toll', 180);
  e.stunT = 0.2; s.step(1);
  assert.equal(e.state, 'drift');
  damageEnemy(s.world, e, 5, 1, 0);
  assert.ok(e.dead);
});
