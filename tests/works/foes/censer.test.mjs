// The Censer Warden (wk_censer, glyph x): a grounded penitent knight, 26x38, 5 HP, placed in B8 on row 15.
// Contact hurts ONLY during its committed swing (not watch, stalk, windup, recover, stunned, or hooked).
//   watch    stands near its home, harmless. Sees you within 185 px (band 56 px, line of sight) -> stalk.
//   stalk    paces on solid floor (never off a ledge) to hold mid-range (42..112 px). Too close -> backs off
//            (cornered 0.45 s -> windup anyway). After 0.5 s + cooldown -> windup, locking e.dir.
//   windup   0.65 s, frozen, facing locked (never retargets). Stun or Hook cancels -> stalk.
//   swing    0.30 s, forward sweep; on entry fires two deflectable ember orbs (low horizontal + high angled).
//   recover  1.0 s, slumped and harmless -> stalk with cooldown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_censer', W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

let cell = 420;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][30] = 'x';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'B', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZX1');                       // open hall
room('ZX2', slab(1, 15, 26, 26));  // wall between player and Warden
room('ZX3', g => { for (let c = 20; c <= 26; c++) g[16][c] = '.'; }); // pit left of the Warden

const censerOf = s => s.world.enemies.find(e => e.kind === KIND);
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
const secs = n => n * STEP;
function start(roomId, playerCol, { alone = false } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = censerOf(s); assert.ok(e, `${roomId} has a Censer Warden`);
  s.at(playerCol, FEET); s.p.invulnT = 0; s.p.iframeT = 0;
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 600, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);

test('glyph x spawns a grounded 26x38 5-HP Censer Warden in B8', () => {
  assert.equal(FOE_OF.x, KIND);
  assert.ok(!AIR_FOES.has('x'));
  const def = enemyKindDef(KIND);
  assert.equal(def.w, 26);
  assert.equal(def.h, 38);
  assert.equal(def.hp, 5);
  const { e } = start('B8', 4, { alone: true });
  assert.equal(e.state, 'watch');
  assert.equal(Math.round(e.y + e.h), 256);
});

test('stays in watch when out of sight behind a wall, wakes and stalks when seen', () => {
  const { s, e } = start('ZX2', 23);
  s.step(90);
  assert.equal(e.state, 'watch', 'wall blocks line of sight');

  const open = start('ZX1', 25);
  inState(open.s, open.e, 'stalk', 30);
  assert.equal(open.e.dir, -1);
});

test('locks facing on windup, fires two ember orbs on swing, and enters recover', () => {
  const { s, e } = start('ZX1', 25); // 80 px left of Warden (inside 42..112 atk band)
  inState(s, e, 'windup', 120);
  assert.equal(e.dir, -1);
  assert.equal(foeHurts(e), false, 'harmless during windup');

  // Cross behind the Warden mid-windup: facing must stay locked left!
  s.step(10);
  s.at(35, FEET);
  let windSteps = 10;
  while (e.state === 'windup' && windSteps < 120) { s.step(1); windSteps++; }
  assert.equal(e.state, 'swing');
  assert.ok(secs(windSteps) >= 0.62 && secs(windSteps) <= 0.72, `windup lasted ${secs(windSteps).toFixed(2)}s`);
  assert.equal(e.dir, -1, 'locked facing never retargets during windup');
  assert.equal(foeHurts(e), true, 'contact hurts during swing');

  const fired = orbs(s, e);
  assert.equal(fired.length, 2, 'fires low + high twin ember orbs');
  assert.ok(fired.every(o => o.vx < 0), 'both orbs fly in locked direction');
  assert.ok(fired.some(o => o.vy === 0) && fired.some(o => o.vy < 0), 'one horizontal low orb and one angled high orb');

  inState(s, e, 'recover', 60);
  assert.equal(foeHurts(e), false, 'harmless during recover');
});

test('contact only hurts during swing and never while stunned or hooked', () => {
  const { s, e } = start('ZX1', 25);
  assert.equal(foeHurts(e), false, 'watch harmless');
  inState(s, e, 'stalk', 30);
  assert.equal(foeHurts(e), false, 'stalk harmless');
  inState(s, e, 'windup', 120);
  assert.equal(foeHurts(e), false, 'windup harmless');
  inState(s, e, 'swing', 120);
  assert.equal(foeHurts(e), true, 'swing hurts');
  e.stunT = 0.2;
  assert.equal(foeHurts(e), false, 'stunned swing harmless');
  e.stunT = 0; e.grabbed = true;
  assert.equal(foeHurts(e), false, 'hooked swing harmless');
});

test('stun and Hook cancel windup back to stalk and swing to recover', () => {
  const { s, e } = start('ZX1', 25);
  inState(s, e, 'windup', 120);
  e.stunT = 0.15;
  s.step(1);
  assert.equal(e.state, 'stalk', 'stun cancels windup');

  const b = start('ZX1', 25);
  inState(b.s, b.e, 'swing', 180);
  b.e.grabbed = true;
  b.s.step(1);
  assert.equal(b.e.state, 'recover', 'Hook cancels swing to recover');
});

test('never walks off a ledge while stalking', () => {
  const { s, e } = start('ZX3', 28);
  // Put player across the pit so Warden wants to move left toward the ledge.
  // (AI upgrade: it now patrols its platform and swings across the gap instead of freezing at
  // home, so the old "stopped at x>=428" bound — which only held because it never moved — is
  // replaced by the real safety contract: it never enters the pit span (cols20-26, x320..432)
  // and never leaves its floor.)
  s.at(18, FEET);
  const x0 = e.x;
  let minX = e.x, maxX = e.x;
  for (let i = 0; i < 900; i++) {
    s.p.invulnT = 999;
    s.step(1);
    minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x);
    assert.ok(e.x + e.w <= 20 * 16 + 0.5 || e.x >= 27 * 16 - 0.5, `never over the pit (x=${e.x}, right edge ${e.x + e.w})`);
    assert.equal(e.y + e.h, FEET, 'always on its floor');
  }
  assert.ok(!e.dead, 'did not fall into pit');
  assert.ok(maxX - minX > 40, `it patrols its platform instead of freezing (span ${(maxX - minX).toFixed(0)} px)`);
  assert.ok(Math.abs(e.x - x0) > 1 || maxX - minX > 40, 'it moved');
});

test('takes damage normally and dies at 5 HP', () => {
  const { s, e } = start('ZX1', 25);
  damageEnemy(s.world, e, 2, 1, 0);
  assert.equal(e.hp, 3);
  assert.ok(!e.dead);
  damageEnemy(s.world, e, 3, 1, 0);
  assert.ok(e.dead);
});
