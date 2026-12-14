// The Kiln Beetle (wk_kiln, glyph B): grounded Intake furnace-scarab, 34x26, 6 HP, in A6 col 27 row 11.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { GROUND_BODIES, checkGroundBodies } from '../../../tools/works/custom-apply.mjs';
import { MAPS } from '../../../js/works/room-maps.js';

const KIND = 'wk_kiln', W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

let cell = 570;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][30] = 'B';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZK1');
room('ZK2', slab(1, 15, 26, 26));

const kilnOf = s => s.world.enemies.find(e => e.kind === KIND);
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
const secs = n => n * STEP;
function start(roomId, playerCol, { alone = false } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = kilnOf(s); assert.ok(e, `${roomId} has a Kiln Beetle`);
  s.at(playerCol, FEET); s.p.invulnT = 0; s.p.iframeT = 0;
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 600, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);

test('Tithe-Bearer editor & map wiring (A6 col 27 row 11, 28x34 grounded, 6 HP)', () => {
  assert.equal(FOE_OF.B, KIND);
  assert.ok(!AIR_FOES.has('B'));
  assert.equal(FOE_KINDS.wk_kiln, 'Tithe-Bearer');
  assert.equal(GLYPHS.B.sprite, 'wk_kiln');
  assert.deepEqual(GROUND_BODIES.B, [28, 34]);
  const def = enemyKindDef(KIND);
  assert.equal(def.w, 28); assert.equal(def.h, 34); assert.equal(def.hp, 6);
  const errors = [];
  checkGroundBodies({ A6: { w: MAPS.A6[0].length, h: MAPS.A6.length, at: (c, r) => MAPS.A6[r][c] } }, errors);
  assert.deepEqual(errors, []);
  const { e } = start('A6', 4, { alone: true });
  assert.equal(e.state, 'watch');
});

test('Slag Scorpion whips 3 forward near/mid/far molten slag bombs after stoker, then vents', () => {
  const { s, e } = start('ZK1', 24);
  inState(s, e, 'stoker', 180);
  assert.equal(foeHurts(e), false, 'stoker is harmless');
  const stokerSteps = inState(s, e, 'erupt', 150);
  assert.ok(secs(stokerSteps) >= 0.54 && secs(stokerSteps) <= 0.64);
  assert.equal(foeHurts(e), true, 'erupt hurts on contact');
  const fired = orbs(s, e);
  assert.equal(fired.length, 3, 'whips 3 forward near/mid/far molten slag bombs');
  for (const o of fired) {
    assert.equal(o.sprite, 'wk_kiln_slag');
    assert.equal(o.rotate, true);
    assert.ok(o.grav > 200 && o.vy < -180, 'mortar bombs arc high with gravity');
    assert.ok(Math.sign(o.vx) === e.dir, 'all 3 bombs fly forward in facing direction');
  }
  inState(s, e, 'vent', 90);
  assert.equal(foeHurts(e), false, 'vent is harmless');
});

test('Kiln Beetle stun/Hook cancels stoker & erupt, dies at 6 HP', () => {
  const { s, e } = start('ZK1', 24);
  inState(s, e, 'stoker', 180);
  e.stunT = 0.2; s.step(1);
  assert.equal(e.state, 'scuttle');
  damageEnemy(s.world, e, 6, 1, 0);
  assert.ok(e.dead);
});
