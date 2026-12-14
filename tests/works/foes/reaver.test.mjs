// The Ink Reaver (wk_reaver, glyph R): a grounded Registry duelist, 26x38, 6 HP, placed in C5 col 42 row 11.
// Contact hurts ONLY during cleave; its lunging cleave + staggered twin Ink-Crescent waves are its attack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_reaver', W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

let cell = 510;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][30] = 'R';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'C', zone: 'Test', zoneId: 'wk_registry', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZR1');                      // open hall
room('ZR2', slab(1, 15, 26, 26)); // wall blocking sight

const reaverOf = s => s.world.enemies.find(e => e.kind === KIND);
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
const secs = n => n * STEP;
function start(roomId, playerCol, { alone = false } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = reaverOf(s); assert.ok(e, `${roomId} has an Ink Reaver`);
  s.at(playerCol, FEET); s.p.invulnT = 0; s.p.iframeT = 0;
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 600, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);

test('glyph R spawns a grounded 26x38 6-HP Ink Reaver in C5', () => {
  assert.equal(FOE_OF.R, KIND);
  assert.ok(!AIR_FOES.has('R'));
  const def = enemyKindDef(KIND);
  assert.equal(def.w, 26);
  assert.equal(def.h, 38);
  assert.equal(def.hp, 6);
  const { e } = start('C5', 4, { alone: true });
  assert.equal(e.state, 'watch');
});

test('stays in watch behind a wall, stalks when seen', () => {
  const { s, e } = start('ZR2', 22);
  s.step(90);
  assert.equal(e.state, 'watch');

  const open = start('ZR1', 25);
  inState(open.s, open.e, 'stalk', 30);
});

test('locks facing during poise, lunges and fires 2 staggered Ink-Crescent waves in cleave, then recovers', () => {
  const { s, e } = start('ZR1', 24);
  inState(s, e, 'poise', 180);
  const lockedDir = e.dir;
  assert.equal(lockedDir, -1, 'faces player on the left');
  assert.equal(foeHurts(e), false, 'poise is harmless');

  // Jump behind the Reaver mid-poise: facing must NEVER retarget!
  s.step(12);
  s.at(36, FEET);
  let poiseSteps = 12;
  while (e.state === 'poise' && poiseSteps < 150) { s.step(1); poiseSteps++; }
  assert.equal(e.state, 'cleave');
  assert.ok(secs(poiseSteps) >= 0.51 && secs(poiseSteps) <= 0.61, `poise lasted ${secs(poiseSteps).toFixed(2)}s`);
  assert.equal(e.dir, lockedDir, 'facing never retargets during poise');
  assert.equal(foeHurts(e), true, 'cleave hurts on contact');

  const seen = new Set(orbs(s, e));
  assert.equal(seen.size, 1, '1st low Ink-Crescent fires on cleave entry');
  inState(s, e, 'recover', 90, () => { for (const o of orbs(s, e)) seen.add(o); });
  const fired = [...seen];
  assert.equal(fired.length, 2, 'fires both low and rising Ink-Crescent waves');
  for (const o of fired) {
    assert.equal(o.sprite, 'wk_reaver_crescent');
    assert.equal(o.rotate, true);
    assert.ok(o.trail, 'each crescent carries an ink trail');
  }
  assert.ok(fired.some(o => !o.high && Math.abs(o.vy) < 1), '1st crescent skims horizontally');
  assert.ok(fired.some(o => o.high && o.vy < -20), '2nd crescent rises diagonally');
  assert.equal(foeHurts(e), false, 'recover is harmless');
});

test('stun and Hook cancel poise to stalk and cleave to recover', () => {
  const { s, e } = start('ZR1', 24);
  inState(s, e, 'poise', 180);
  e.stunT = 0.2;
  s.step(1);
  assert.equal(e.state, 'stalk', 'stun cancels poise');

  const b = start('ZR1', 24);
  inState(b.s, b.e, 'cleave', 240);
  b.e.grabbed = true;
  b.s.step(1);
  assert.equal(b.e.state, 'recover', 'Hook cancels cleave to recover');
});

test('takes damage normally and dies at 6 HP', () => {
  const { s, e } = start('ZR1', 24);
  damageEnemy(s.world, e, 2, 1, 0);
  assert.equal(e.hp, 4);
  damageEnemy(s.world, e, 4, 1, 0);
  assert.ok(e.dead);
});
