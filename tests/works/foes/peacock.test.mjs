// The Vesper Peacock (wk_peacock, glyph V): a ground-anchored reliquary bird, 28x42, 6 HP, placed in
// B2 (Long Gallery) at col 160, row 15. Never hurts on touch.
//   watch    folded and harmless. The player within ~215 px and in line of sight for 0.45 s (seen
//            continuously, with a free attack token) -> spread.
//   spread   0.72 s locked telegraph: the fan opens, e.aim and e.muzzleX/Y are fixed on the player's
//            position then and never retarget. Losing sight, a stun or the Hook cancels -> watch
//            with a short cooldown, no quills.
//   release  0.26 s: fires five slow, deflectable quills across +-0.34 rad around e.aim from the
//            muzzle; each expires after 3.2 s.
//   spent    1.25 s wilted and harmless -> watch with a cooldown.
// Everything runs through the real Works sim: small flat rooms for the rules, the real B2 for placement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';
import { EXTRA } from '../../../js/works/foes/extra.js';
import {
  PEACOCK_SPREAD, PEACOCK_RELEASE, PEACOCK_SPENT, PEACOCK_MUZZLE, PEACOCK_FAN,
} from '../../../js/works/art/actors/peacock.js';

const KIND = 'wk_peacock', TILE = 16, W = 60, H = 17;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

// Rooms with ids starting with Z (never in the room order, never saved). The Peacock stands at col 30 on the floor.
const rooms = {};
let cell = 230;
function room(id, extra = () => {}, peacockCol = 30) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][peacockCol] = 'V';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'B', zone: 'Test', zoneId: 'wk_vertebrae', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZV1');                            // open hall
room('ZV2', slab(1, 15, 22, 22));       // a wall at col 22 between the player's side and the Peacock
room('ZV3', slab(1, 15, 34, 34));       // a wall just right of the Peacock

const peacockOf = s => s.world.enemies.find(e => e.kind === KIND);
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const secs = n => n * STEP;
const safe = s => { s.p.invulnT = 999; };
const open = s => { s.p.invulnT = 0; s.p.iframeT = 0; };
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
function start(roomId, playerCol, { alone = false, bottom = FEET } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = peacockOf(s); assert.ok(e, `${roomId} has a Vesper Peacock`);
  s.at(playerCol, bottom); open(s);
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 900, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);
const lasts = (s, e, st, each) => { let n = 0; while (e.state === st && n < 600) { s.step(1, each); n++; } assert.ok(n < 600, `${st} never ended`); return n; };

// --- what it is, and where ---------------------------------------------------------------------------
test('peacock: glyph V, anchored 28x42, 6 HP, a floor foe that never hurts on touch', () => {
  assert.equal(FOE_OF.V, KIND);
  assert.ok(!AIR_FOES.has('V'));
  const def = enemyKindDef(KIND);
  assert.deepEqual([def.w, def.h, def.hp, def.anchored], [28, 42, 6, true]);
  // The art's frame-timing and muzzle constants match the behaviour tuning in extra.js.
  assert.equal(EXTRA.peacock.spread, PEACOCK_SPREAD);
  assert.equal(EXTRA.peacock.release, PEACOCK_RELEASE);
  assert.equal(EXTRA.peacock.spent, PEACOCK_SPENT);
  assert.equal(EXTRA.peacock.muzzleForward, PEACOCK_MUZZLE.forward);
  assert.equal(EXTRA.peacock.muzzleUp, PEACOCK_MUZZLE.up);
  assert.deepEqual(PEACOCK_FAN, [-0.34, -0.17, 0, 0.17, 0.34]);
  const { s, e } = start('ZV1', 4);
  s.step(30);
  assert.deepEqual([e.w, e.h, e.hp, e.state], [28, 42, 6, 'watch']);
  assert.equal(e.y + e.h, FEET, 'standing on the floor row of its glyph');
  assert.equal(e.x + e.w / 2, col(30));
  assert.equal(foeHurts(e), false);
});

test('peacock: B2 has exactly one, at col 160, row 15, standing on the gallery floor', () => {
  const at = ROOMS.B2.map.flatMap((row, r) => [...row].map((ch, c) => (ch === 'V' ? `${c},${r}` : null)).filter(Boolean));
  assert.deepEqual(at, ['160,15']);
  const { s, e } = start('B2', 163, { alone: true });
  assert.equal(e.hp, 6);
  assert.equal(e.state, 'watch');
  assert.equal(e.y + e.h, 16 * TILE, 'its feet are on the gallery floor at y 256');
  assert.equal(e.x + e.w / 2, 160 * TILE + TILE / 2);
  assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'not inside rock');
});

// --- watch -------------------------------------------------------------------------------------------
test('peacock: out of range or out of sight it only watches; in sight it watches 0.45 s before it spreads', () => {
  let { s, e } = start('ZV1', 5); // 392 px away
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'watch'); assert.equal(orbs(s, e).length, 0); }
  ({ s, e } = start('ZV2', 20)); // 160 px away: in range, behind a wall
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'watch'); }
  ({ s, e } = start('ZV1', 26)); // 64 px away, in the open
  const n = lasts(s, e, 'watch');
  assert.ok(Math.abs(secs(n) - 0.45) < 0.06, `watched ${secs(n).toFixed(3)} s`);
  assert.equal(e.state, 'spread');
  ({ s, e } = start('ZV1', 30 - 13)); // 208 px: still seen
  inState(s, e, 'spread', 180);
  ({ s, e } = start('ZV1', 30 - 14)); // 224 px: too far
  s.step(180); assert.equal(e.state, 'watch');
});

test('peacock: sight must be unbroken: stepping out of range during the 0.45 s starts the count over', () => {
  const { s, e } = start('ZV1', 26);
  s.step(Math.round(0.35 / STEP));
  s.place(col(5), FEET); s.p.grounded = false; s.step(2);
  s.place(col(26), FEET); s.p.grounded = false;
  const n = lasts(s, e, 'watch');
  assert.ok(secs(n) > 0.40, `a fresh notice (${secs(n).toFixed(2)} s)`);
  assert.equal(e.state, 'spread');
});

// --- spread: locked telegraph ------------------------------------------------------------------------
test('peacock: spread locks its aim, facing and muzzle on the player and never retargets; it lasts 0.72 s', () => {
  const { s, e } = start('ZV1', 24); safe(s);
  inState(s, e, 'spread');
  const pc = mid(s.p);
  const aim = e.aim, muzzle = { x: e.muzzleX, y: e.muzzleY }, dir = e.dir;
  assert.equal(dir, -1, 'it faces the player on its left');
  assert.ok(Math.abs(muzzle.x - (e.x + e.w / 2 - PEACOCK_MUZZLE.forward)) < 1, 'muzzle sits at the beak on the facing side');
  assert.ok(Math.abs(muzzle.y - (e.y + e.h - PEACOCK_MUZZLE.up)) < 1, 'muzzle sits at beak height');
  assert.ok(Math.abs(aim - Math.atan2(pc.y - muzzle.y, pc.x - muzzle.x)) < 1e-9, 'locked on the player');
  let n = 0;
  // The player crosses to the other side; the lock does not move.
  while (e.state === 'spread' && n < 200) {
    if (n === 4) { s.place(col(36), FEET); s.p.grounded = false; }
    s.step(1);
    if (e.state === 'spread') {
      assert.equal(e.aim, aim, 'aim never retargets');
      assert.deepEqual({ x: e.muzzleX, y: e.muzzleY }, muzzle, 'muzzle never moves');
      assert.equal(e.dir, dir, 'facing stays locked');
    }
    n++;
  }
  assert.ok(Math.abs(secs(n) - 0.72) < 0.07, `spread lasted ${secs(n).toFixed(3)} s`);
  assert.equal(e.state, 'release');
});

test('peacock: watch, spread, release, spent, watch; five slow deflectable quills in a fan from the muzzle', () => {
  const { s, e } = start('ZV1', 24); safe(s);
  inState(s, e, 'spread');
  const aim = e.aim, muzzle = { x: e.muzzleX, y: e.muzzleY };
  const seen = ['spread'];
  let fired = null, nSpread = 0, nRelease = 0, nSpent = 0;
  for (let i = 0; i < 900; i++) {
    const st = e.state;
    if (st === 'spread') nSpread++;
    else if (st === 'release') nRelease++;
    else if (st === 'spent') nSpent++;
    s.step(1);
    if (e.state !== st) seen.push(e.state);
    if (st === 'spread' && e.state === 'release') {
      fired = orbs(s, e).map(o => ({
        owner: o.owner, sprite: o.sprite, rotate: o.rotate, deflectable: o.deflectable,
        vx: o.vx, vy: o.vy, life: o.life, trail: o.trail, burstColors: o.burstColors, x: o.x, y: o.y,
      }));
    }
    assert.equal(foeHurts(e), false, 'never hurts on touch');
    if (seen.length >= 5) break;
  }
  assert.deepEqual(seen.slice(0, 5), ['spread', 'release', 'spent', 'watch', 'spread']);
  assert.ok(Math.abs(secs(nSpread) - 0.72) < 0.07, `spread ${secs(nSpread).toFixed(3)} s`);
  assert.ok(Math.abs(secs(nRelease) - 0.26) < 0.07, `release ${secs(nRelease).toFixed(3)} s`);
  assert.ok(Math.abs(secs(nSpent) - 1.25) < 0.08, `spent ${secs(nSpent).toFixed(3)} s`);
  assert.ok(fired && fired.length === 5, `five quills fired (got ${fired && fired.length})`);
  const angles = fired.map(o => Math.atan2(o.vy, o.vx) - aim).sort((a, b) => a - b);
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(angles[i] - PEACOCK_FAN[i]) < 1e-6, `quill ${i} in its fan lane`);
  for (const o of fired) {
    assert.equal(o.owner, 'enemy');
    assert.equal(o.sprite, 'wk_peacock_quill');
    assert.equal(o.rotate, true);
    assert.notEqual(o.deflectable, false, 'deflectable');
    const sp = Math.hypot(o.vx, o.vy);
    assert.ok(Math.abs(sp - EXTRA.peacock.quillSpeed) < 1, `speed ${sp.toFixed(1)}`);
    assert.ok(Math.abs(o.life - EXTRA.peacock.life) < 0.3, `life ${o.life.toFixed(2)} s`);
    assert.ok(o.trail && Array.isArray(o.burstColors));
    assert.ok(Math.abs(o.x - muzzle.x) < 2 && Math.abs(o.y - muzzle.y) < 2, 'starts at the muzzle');
  }
});

// --- cancel and cooldown -----------------------------------------------------------------------------
test('peacock: a lost line of sight, a stun or the Hook cancels the spread: no quills, short cooldown', () => {
  const cancels = [
    ['stun', 'ZV1', (s, e) => { e.stunT = 0.5; }, () => {}],
    ['hook', 'ZV1', (s, e) => { e.grabbed = true; }, () => {}],
    ['blocked', 'ZV2', s => { s.place(col(20), FEET); s.p.grounded = false; }, s => { s.place(col(26), FEET); s.p.grounded = false; }], // behind the wall of ZV2, then back
  ];
  for (const [name, roomId, act, restore] of cancels) {
    const { s, e } = start(roomId, 26);
    safe(s); inState(s, e, 'spread');
    s.step(10); act(s, e); s.step(2);
    assert.equal(e.state, 'watch', `${name}: called off`);
    // The cancel cooldown (0.7 s) outlasts the notice: still watching 0.5 s later.
    s.step(Math.round(0.5 / STEP));
    assert.equal(e.state, 'watch', `${name}: still cooling down`);
    assert.equal(orbs(s, e).length, 0, `${name}: nothing was fired`);
    assert.equal(e.hp, 6, `${name}: took no damage`);
    restore(s);
    inState(s, e, 'spread', 180); // once the cooldown ends, the next sighting opens the fan again
  }
});

test('peacock: after spent it rests for a cooldown before it may spread again', () => {
  const { s, e } = start('ZV1', 24); safe(s);
  inState(s, e, 'spent');
  inState(s, e, 'watch'); // spent ends -> watch with cool 1.4
  s.step(Math.round(1.0 / STEP));
  assert.equal(e.state, 'watch', 'still cooling down after 1.0 s');
  inState(s, e, 'spread', 180);
});

// --- avoidance and real combat -----------------------------------------------------------------------
test('peacock: a quill hurts a player who stays in the lane, and misses one who steps out of the fan', () => {
  let { s, e } = start('ZV1', 24); const hp = s.run.hp;
  reach(s, () => s.run.hp < hp, 500, 'a quill lands');
  assert.equal(hp - s.run.hp, 1, 'one point of health');
  assert.ok(e.state === 'release' || e.state === 'spent', `from the release (${e.state})`);
  ({ s, e } = start('ZV1', 24));
  const hp2 = s.run.hp, x = mid(s.p).x;
  inState(s, e, 'spread');
  s.place(x, FEET - 120); s.p.grounded = false; // well above the fan (the aim does not retarget)
  s.step(Math.round(2 / STEP), () => { open(s); s.place(x, FEET - 120); });
  assert.equal(s.run.hp, hp2, 'unhurt');
  assert.equal(s.world.stats.hits, 0);
});

test('peacock: a real slash turns a quill back, and the quill hits the Peacock', () => {
  const { s, e } = start('ZV1', 24);
  s.p.charges.sword = 0; s.p.chargeT.sword = -100;
  let slashed = false;
  for (let i = 0; i < 700 && s.world.stats.reflectedHits === 0; i++) {
    const orb = orbs(s, e).find(o => o.owner === 'enemy'), pc = mid(s.p);
    if (orb && !slashed && Math.hypot(orb.x - pc.x, orb.y - pc.y) < 26) { s.aim(orb.x - pc.x, orb.y - pc.y); s.input.tap('sword'); slashed = true; }
    s.step(1);
  }
  assert.ok(slashed, 'a quill came within reach');
  assert.ok(s.world.stats.deflects >= 1, 'the quill was deflected');
  assert.ok(s.world.stats.reflectedHits >= 1, 'a returned quill struck the Peacock');
  assert.ok(e.hp < 6 || e.dead, `the Peacock took the hit (hp ${e.hp})`);
});

test('peacock: touching it in any state is harmless', () => {
  for (const st of ['watch', 'spread', 'release', 'spent']) {
    const { s, e } = start('ZV1', 24); safe(s);
    reach(s, () => e.state === st, 900, st);
    const hp = s.run.hp, c = mid(e);
    open(s); s.place(c.x, FEET); s.p.grounded = false; // standing inside its body
    s.step(20);
    assert.equal(s.run.hp, hp, `${st}: no damage`);
    assert.equal(foeHurts(e), false);
  }
});

test('peacock: 6 HP, dies to the last hit, and deterministic play repeats exactly', () => {
  const { s, e } = start('ZV1', 4);
  damageEnemy(s.world, e, 5, 1, 0);
  assert.equal(e.dead, false);
  assert.equal(e.hp, 1);
  damageEnemy(s.world, e, 1, 1, 0);
  assert.ok(e.dead);
  const run = () => {
    const { s: s2, e: e2 } = start('ZV1', 24); safe(s2);
    const t = [];
    for (let i = 0; i < 600; i++) { s2.step(1); t.push([e2.state, e2.aim.toFixed(3), orbs(s2, e2).map(o => o.x.toFixed(1)).join()]); }
    return JSON.stringify(t);
  };
  const a = run();
  assert.equal(a, run());
  assert.ok(a.includes('release'));
});
