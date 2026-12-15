// The Spindle Weaver (wk_spindle, glyph s): an aerial skirmisher, 24x32, 5 HP, placed in B3 col 28 row 9.
// Contact never hurts; its 3-needle silk volley is the whole attack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_spindle', W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

let cell = 480;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[8][30] = 's';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'B', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZS1');                      // open hall
room('ZS2', slab(1, 15, 26, 26)); // wall blocking sight

const spindleOf = s => s.world.enemies.find(e => e.kind === KIND);
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
const secs = n => n * STEP;
function start(roomId, playerCol, { alone = false } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = spindleOf(s); assert.ok(e, `${roomId} has a Spindle Weaver`);
  s.at(playerCol, FEET); s.p.invulnT = 0; s.p.iframeT = 0;
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 600, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);

test('glyph s spawns an aerial 24x32 5-HP Spindle Weaver in B3', () => {
  assert.equal(FOE_OF.s, KIND);
  assert.ok(AIR_FOES.has('s'));
  assert.equal(AIR_CENTRED.s, 16);
  const def = enemyKindDef(KIND);
  assert.equal(def.w, 24);
  assert.equal(def.h, 32);
  assert.equal(def.hp, 5);
  const { e } = start('B3', 4, { alone: true });
  assert.equal(e.state, 'watch');
});

test('stays in watch behind a wall, weaves when seen', () => {
  const { s, e } = start('ZS2', 22);
  s.step(90);
  assert.equal(e.state, 'watch');

  const open = start('ZS1', 25);
  inState(open.s, open.e, 'weave', 30);
});

test('locks Silk Snare focal point on entry, fires 3 staggered converging Loom Needles, then hangs spent', () => {
  const { s, e } = start('ZS1', 25);
  inState(s, e, 'aim', 150);
  const lockedX = e.aimX, lockedY = e.aimY;
  assert.equal(e.needles.length, 3, 'poises 3 orbiting Loom Needles');
  assert.equal(foeHurts(e), false, 'never hurts on contact');

  // Move player to the opposite side mid-aim: locked snare must never retarget!
  s.step(12);
  s.at(36, FEET);
  let aimSteps = 12;
  while (e.state === 'aim' && aimSteps < 150) { s.step(1); aimSteps++; }
  assert.equal(e.state, 'volley');
  assert.ok(secs(aimSteps) >= 0.52 && secs(aimSteps) <= 0.62, `aim lasted ${secs(aimSteps).toFixed(2)}s`);
  assert.equal(e.aimX, lockedX, 'snare X never retargets');
  assert.equal(e.aimY, lockedY, 'snare Y never retargets');

  // First needle launches on entry; the 2nd and 3rd stagger at 0.09s and 0.18s.
  const seen = new Set(orbs(s, e));
  assert.equal(seen.size, 1, '1st flank needle fires on volley entry');
  inState(s, e, 'spent', 90, () => { for (const o of orbs(s, e)) seen.add(o); });
  const fired = [...seen];
  assert.equal(fired.length, 3, 'all 3 Loom Needles launch in staggered barrage');
  for (const o of fired) {
    assert.equal(o.sprite, 'wk_spindle_needle');
    assert.equal(o.rotate, true);
    assert.ok(o.trail, 'each needle carries a silk trail');
  }
  const crown = fired.find(o => o.crown);
  assert.ok(crown, '3rd overhead shot is the faster Crown Needle');
  const flank = fired.find(o => !o.crown);
  assert.ok(Math.hypot(crown.vx, crown.vy) > Math.hypot(flank.vx, flank.vy), 'Crown Needle flies faster');

  assert.equal(foeHurts(e), false, 'spent is harmless');
});

test('stun and Hook cancel aim back to weave and volley to spent', () => {
  const { s, e } = start('ZS1', 25);
  inState(s, e, 'aim', 150);
  e.stunT = 0.2;
  s.step(1);
  assert.equal(e.state, 'weave', 'stun cancels aim');

  const b = start('ZS1', 25);
  inState(b.s, b.e, 'volley', 240);
  b.e.grabbed = true;
  b.s.step(1);
  assert.equal(b.e.state, 'spent', 'Hook cancels volley to spent');
});

test('takes damage normally and dies at 5 HP', () => {
  const { s, e } = start('ZS1', 25);
  damageEnemy(s.world, e, 2, 1, 0);
  assert.equal(e.hp, 3);
  damageEnemy(s.world, e, 3, 1, 0);
  assert.ok(e.dead);
});
