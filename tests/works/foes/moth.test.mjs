// The Ledger Moth (wk_moth, glyph M): a winged Registry seraph, 26x26, 5 HP, placed in C2 col 11 row 7.
// Contact never hurts; its 2-flap 4-wingtip Wax-Seal barrage is its entire attack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_moth', W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

let cell = 540;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[8][30] = 'M';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'C', zone: 'Test', zoneId: 'wk_registry', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZM1');                      // open hall
room('ZM2', slab(1, 15, 26, 26)); // wall blocking sight

const mothOf = s => s.world.enemies.find(e => e.kind === KIND);
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
const secs = n => n * STEP;
function start(roomId, playerCol, { alone = false } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = mothOf(s); assert.ok(e, `${roomId} has a Ledger Moth`);
  s.at(playerCol, FEET); s.p.invulnT = 0; s.p.iframeT = 0;
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 600, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);

test('glyph M spawns a winged 26x26 5-HP Ledger Moth in C2', () => {
  assert.equal(FOE_OF.M, KIND);
  assert.ok(AIR_FOES.has('M'));
  assert.equal(AIR_CENTRED.M, 13);
  const def = enemyKindDef(KIND);
  assert.equal(def.w, 26);
  assert.equal(def.h, 26);
  assert.equal(def.hp, 5);
  const { e } = start('C2', 24, { alone: true }); // far east player: out of its sight, so it stays watching
  assert.equal(e.state, 'watch');
});

test('stays in watch behind a wall, flutters when seen', () => {
  const { s, e } = start('ZM2', 22);
  s.step(90);
  assert.equal(e.state, 'watch');

  const open = start('ZM1', 25);
  inState(open.s, open.e, 'flutter', 30);
});

test('locks parabolic Ink-Torrent on seal entry, sprays 5 gravity-arcing Ink-Globules in burst, then hangs spent', () => {
  const { s, e } = start('ZM1', 25);
  inState(s, e, 'seal', 180);
  const lockedX = e.aimX, lockedY = e.aimY;
  assert.equal(e.jets.length, 5, 'plans 5 sweeping parabolic Ink-Globule arcs');
  assert.equal(foeHurts(e), false, 'never hurts on contact');

  // Move player mid-seal: locked parabolic sweep must NEVER retarget!
  s.step(12);
  s.at(36, FEET);
  let sealSteps = 12;
  while (e.state === 'seal' && sealSteps < 150) { s.step(1); sealSteps++; }
  assert.equal(e.state, 'burst');
  assert.ok(secs(sealSteps) >= 0.56 && secs(sealSteps) <= 0.66, `seal lasted ${secs(sealSteps).toFixed(2)}s`);
  assert.equal(e.aimX, lockedX, 'target X never retargets');
  assert.equal(e.aimY, lockedY, 'target Y never retargets');

  const seen = new Set(orbs(s, e));
  assert.equal(seen.size, 1, '1st Ink-Globule fires on burst entry');
  inState(s, e, 'spent', 120, () => { for (const o of orbs(s, e)) seen.add(o); });
  const fired = [...seen];
  assert.equal(fired.length, 5, 'sprays all 5 pressurized Ink-Globules');
  for (const o of fired) {
    assert.equal(o.sprite, 'wk_nautilus_glob');
    assert.equal(o.rotate, true);
    assert.ok(o.grav > 0, 'globules arc with real gravity');
    assert.ok(o.trail, 'each globule carries an ink trail');
  }
  assert.equal(foeHurts(e), false, 'spent is harmless');
});

test('stun and Hook cancel seal to flutter and burst to spent', () => {
  const { s, e } = start('ZM1', 25);
  inState(s, e, 'seal', 180);
  e.stunT = 0.2;
  s.step(1);
  assert.equal(e.state, 'flutter', 'stun cancels seal');

  const b = start('ZM1', 25);
  inState(b.s, b.e, 'burst', 240);
  b.e.grabbed = true;
  b.s.step(1);
  assert.equal(b.e.state, 'spent', 'Hook cancels burst to spent');
});

test('takes damage normally and dies at 5 HP', () => {
  const { s, e } = start('ZM1', 25);
  damageEnemy(s.world, e, 2, 1, 0);
  assert.equal(e.hp, 3);
  damageEnemy(s.world, e, 3, 1, 0);
  assert.ok(e.dead);
});
