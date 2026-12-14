// The Pall Worm (wk_pall, glyph W): a grave-worm under the floor, 26x24, 4 HP, placed in A2
// (Sorting Floor) at col 30, row 15.
//
//   watch    rests as a grave slab at home, harmless. Feels footsteps: you grounded on rock, your
//            centre within .sight of its home, for .notice s -> sink.
//   sink     0.40 s telegraph: the lid clamps shut and the slab drops into the floor. The spot is
//            LOCKED on entry (your centre x, clamped to its leash, and the floor under your feet)
//            and never retargets.
//   burrow   the crest cuts along under the floor at 155 px/s to the locked x. Untouchable, harmless.
//   mark     0.34 s: the floor cracks at the locked spot (the last warning). Untouchable, harmless.
//   rise     0.24 s: it erupts at the locked spot, mouth open. The ONLY state whose contact hurts.
//   open     0.95 s: stuck half out, the ember cooling: harmless and OPEN (pogo/melee window).
//   back     0.40 s: it sinks back, then burrows home to rest.
// It is rooted (anchored): knockback, blasts and the Hook never move it, and landed hits never stun
// it (4 HP: poise). Every hit while buried (burrow/mark) clangs off the floor.
//
// Everything runs through the real Works sim (worksSim): small flat halls made here for the rules,
// and the real room A2 for the placement and one whole attack. The tests read the foe's phase
// (e.state); timings are checked with a tolerance, never to the frame, and nothing loops without a
// bound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from './works-kit.mjs';
import { STEP } from './harness.mjs';
import { ROOMS } from '../js/works/rooms.js';
import { RECTS } from '../js/works/layout.js';
import { MAPS } from '../js/works/room-maps.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../js/works/foes.js';
import { damageEnemy, enemyKindDef } from '../js/entities/enemy.js';

const KIND = 'wk_pall';
const PH = { watch: 'watch', sink: 'sink', burrow: 'burrow', mark: 'mark', rise: 'rise', open: 'open', back: 'back' };
const TILE = 16;
const SIGHT = 155, LEASH = 150, SPEED = 155;

// The foe's animation clock starts at Math.random(); every sim starts from the same seed so runs repeat.
function reseed() { let seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
reseed();

// --- test rooms (ids start with Z: not in the room order, never saved) ----------------------------
// ZP1 an open hall (floor row 16): the worm rests at col 30, row 15. The player starts far at col 4.
// ZP2 the same hall with a one-tile-thick ledge (row 13, cols 27..33) running over the worm's grave,
//     so the player can stand on rock right above it.
const W = 60, H = 17;
function hall(extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P';
  extra(g);
  return g.map(r => r.join(''));
}
const rooms = {
  ZP1: hall(g => { g[15][30] = 'W'; }),
  ZP2: hall(g => { for (let c = 27; c <= 33; c++) g[13][c] = '#'; g[15][30] = 'W'; }),
};
let cell = 120;
for (const [id, map] of Object.entries(rooms)) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map };
  RECTS[id] = [[cell, 40, 2, 1]];
  cell += 3;
}
// The worm's grave at col 30, row 15: spawn x 475 (26 wide), floor y 256, centre x 488.
const HOME = { x: col(30), floor: FEET };
const LEDGE = 13 * TILE; // the top of ZP2's ledge, y 208

// --- helpers -----------------------------------------------------------------------------------
const pallOf = s => s.world.enemies.find(e => e.kind === KIND);
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const secs = n => n * STEP;
const safe = s => { s.p.invulnT = 999; };
const open = s => { s.p.invulnT = 0; s.p.iframeT = 0; };
// The sim in a room, the player on the floor at `at` (or at centre x `x`, bottom `bottom`), unhurt,
// and protected unless `guard: false` (the hit tests want a real hit).
function start(room, { at = 4, x = null, bottom = FEET, alone = false, guard = true } = {}) {
  reseed();
  const s = worksSim(room);
  s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = pallOf(s);
  assert.ok(e, `${room} has a Pall Worm`);
  if (x !== null) { s.place(x, bottom); s.p.grounded = false; s.step(2); }
  else s.at(at, bottom);
  if (guard) safe(s); else open(s);
  return { s, e };
}
// Steps until the pred holds (checked before each step, at most `max`); fails with `what` otherwise.
function reach(s, pred, max, what, each) {
  const n = s.until(pred, max, each);
  assert.ok(n >= 0, `never reached: ${what}`);
  return n;
}
const inPhase = (s, e, phase, max = 1500, each) => reach(s, () => e.state === phase, max, `phase ${phase} (state is ${e.state})`, each);
// Counts the steps the foe stays in `phase` from now on (call when it has just entered it).
function stayLength(s, e, phase, max = 400, each) {
  let n = 0;
  while (e.state === phase && n < max) { s.step(1, each); n++; }
  assert.ok(n < max, `${phase} never ended`);
  return n;
}
const snap = (s, e) => ({ state: e.state, hurts: foeHurts(e), hp: s.run.hp, x: e.x, y: e.y, floorY: e.floorY, dir: e.dir, dead: e.dead, px: mid(s.p).x });
function trace(s, e, n, each) {
  const out = [];
  for (let i = 0; i < n; i++) { if (each) each(i); s.step(1); out.push(snap(s, e)); }
  return out;
}
const compress = list => list.filter((v, i) => i === 0 || v !== list[i - 1]);
const near = (n, want, label) => assert.ok(Math.abs(secs(n) - want) < 0.06, `${label} lasted ${secs(n).toFixed(3)} s, wanted ~${want} s`);

// --- what it is and where it lives -----------------------------------------------------------------
test('pall: glyph W, 26x24, 4 HP, a rooted floor foe', () => {
  assert.equal(FOE_OF.W, KIND);
  assert.ok(!AIR_FOES.has('W'), 'W rests on the floor, it is not an air foe');
  const def = enemyKindDef(KIND);
  assert.ok(def, 'registered enemy kind');
  assert.equal(def.w, 26);
  assert.equal(def.h, 24);
  assert.equal(def.hp, 4);
  assert.equal(def.anchored, true, 'rooted to its grave');
  assert.equal(def.respawn, 6);
  const { s, e } = start('ZP1', { at: 4 });
  assert.equal(e.w, 26);
  assert.equal(e.h, 24);
  assert.equal(e.hp, 4);
  assert.equal(e.state, PH.watch, 'it starts out resting');
  s.step(30);
  assert.equal(e.y + e.h, FEET, 'it rests on the floor row of its glyph');
  assert.equal(e.x + e.w / 2, HOME.x, 'centred on its glyph tile');
  assert.equal(e.grounded, true);
  assert.equal(foeHurts(e), false);
});

test('pall: A2 Sorting Floor has one Pall Worm, on the rock floor at col 30, row 15', () => {
  const placed = Object.entries(MAPS).flatMap(([id, rows]) =>
    rows.flatMap((l, r) => [...l].map((ch, c) => (ch === 'W' ? `${id}:${c},${r}` : null)).filter(Boolean)));
  assert.deepEqual(placed, ['A2:30,15'], 'exactly one in the shipped rooms');
  const cells = ROOMS.A2.map.flatMap((row, r) => [...row].map((ch, c) => (ch === 'W' ? `${c},${r}` : null)).filter(Boolean));
  assert.deepEqual(cells, ['30,15']);
  assert.equal(ROOMS.A2.map[16][30], '#', 'rock under it');
  const { s, e } = start('A2', { at: 6, alone: true });
  const all = s.world.enemies.filter(x => x.kind === KIND);
  assert.equal(all.length, 1);
  assert.equal(e.hp, 4);
  assert.equal(e.dead, false);
  assert.equal(e.state, PH.watch);
  assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'it does not start inside rock');
  assert.equal(e.y + e.h, FEET, 'its feet are on the floor at y 256');
  assert.equal(e.x + e.w / 2, col(30), 'centred on its glyph tile');
  // Far away from it, for three seconds: it only rests, harmlessly, and stays put.
  const hp = s.run.hp;
  for (let i = 0; i < 360; i++) { s.step(1); assert.equal(e.state, PH.watch); assert.equal(foeHurts(e), false); }
  assert.equal(e.x, e.spawnX);
  assert.equal(s.run.hp, hp);
});

// --- watch: footsteps through rock ---------------------------------------------------------------
test('pall: far from its grave it rests as a slab for three seconds', () => {
  const { s, e } = start('ZP1', { at: 4 });
  const hp = s.run.hp;
  for (let i = 0; i < 360; i++) { s.step(1); assert.equal(e.state, PH.watch); assert.equal(foeHurts(e), false); }
  assert.equal(e.x, e.spawnX);
  assert.equal(e.dead, false);
  assert.equal(s.run.hp, hp);
});

test('pall: it feels footsteps only through rock: held in the air above it, it never stirs', () => {
  const { s, e } = start('ZP1', { x: HOME.x, bottom: FEET - 40 });
  const hp = s.run.hp;
  for (let i = 0; i < 240; i++) {
    s.place(HOME.x, FEET - 40); s.p.grounded = false;
    s.step(1);
    assert.equal(s.p.grounded, false, 'the player is airborne');
    assert.equal(e.state, PH.watch, `no attack at an airborne player (step ${i})`);
    assert.equal(foeHurts(e), false);
  }
  assert.equal(s.run.hp, hp);
  // Let go: the player falls and lands on the floor. Only then does the worm feel it.
  reach(s, () => e.state === PH.sink, 240, 'it feels the landing and begins to sink', () => safe(s));
});

test('pall: past its leash it never notices you; right at the edge it does', () => {
  // The reach is the leash (150 px): .sight is wider, so a player just beyond the leash is safe.
  for (const d of [LEASH + 1, LEASH + 2, SIGHT + 1, 400]) {
    const far = start('ZP1', { x: HOME.x + d, bottom: FEET });
    for (let i = 0; i < 300; i++) { far.s.step(1); assert.equal(far.e.state, PH.watch, `no attack at ${d} px (step ${i})`); }
  }
  // Exactly at the reach it notices you and locks the spot where you stand.
  const { s, e } = start('ZP1', { x: HOME.x + LEASH, bottom: FEET });
  reach(s, () => e.state === PH.sink, 120, 'it notices you at exactly 150 px');
  assert.equal(e.targetX, HOME.x + LEASH, 'the locked spot is where you stand, at the edge of its reach');
});

// --- the whole attack ----------------------------------------------------------------------------
test('pall: the whole attack in order, only the rise hurts, and it never teleports', () => {
  const { s, e } = start('ZP1', { at: 33 });
  assert.ok(mid(s.p).x > e.spawnX + e.w / 2, 'the player stands in front of it');
  const seen = [], rec = [];
  let prevX = e.x;
  for (let i = 0; i < 1200; i++) {
    s.step(1);
    rec.push(snap(s, e));
    if (seen[seen.length - 1] !== e.state) seen.push(e.state);
    assert.ok(Math.abs(e.x - prevX) <= 3, `no jumps at step ${i} (${prevX} -> ${e.x})`);
    prevX = e.x;
    if (seen.length > 6 && e.state === PH.watch) break;
  }
  assert.deepEqual(seen, ['watch', 'sink', 'burrow', 'mark', 'rise', 'open', 'back', 'burrow', 'watch'], 'the phases, in order');
  for (const x of rec) assert.equal(x.hurts, x.state === PH.rise, `contact hurts only in the rise (was ${x.state})`);
  assert.equal(rec[rec.length - 1].dead, false);
  assert.equal(e.y + e.h, FEET, 'back on its floor');
  assert.equal(e.x, e.spawnX, 'back at its grave');
});

test('pall: the phase timings match the tuning', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.sink, 120, () => safe(s));
  const sink = stayLength(s, e, PH.sink, 200, () => safe(s));
  assert.equal(e.state, PH.burrow);
  const burrow = stayLength(s, e, PH.burrow, 300, () => safe(s));
  assert.equal(e.state, PH.mark);
  const mark = stayLength(s, e, PH.mark, 200, () => safe(s));
  assert.equal(e.state, PH.rise);
  const rise = stayLength(s, e, PH.rise, 200, () => safe(s));
  assert.equal(e.state, PH.open);
  const open = stayLength(s, e, PH.open, 300, () => safe(s));
  assert.equal(e.state, PH.back);
  const back = stayLength(s, e, PH.back, 200, () => safe(s));
  assert.equal(e.state, PH.burrow, 'it heads home');
  const travelled = Math.abs(mid(s.p).x - HOME.x);
  near(sink, 0.40, 'sink');
  near(burrow, travelled / SPEED, 'burrow');
  near(mark, 0.34, 'mark');
  near(rise, 0.24, 'rise');
  near(open, 0.95, 'open');
  near(back, 0.40, 'back');
});

test('pall: the spot is locked when it sinks and never retargets', () => {
  const { s, e } = start('ZP1', { at: 33 });
  const lockedAt = mid(s.p).x;
  inPhase(s, e, PH.sink, 120, () => safe(s));
  const locked = e.targetX;
  assert.ok(Math.abs(locked - lockedAt) <= 1, `it locked the spot under the player (${locked} vs ${lockedAt})`);
  assert.equal(e.targetY, FEET, 'the floor under the player');
  // The player leaves after it dives: the eruption still comes at the locked spot.
  s.place(col(8), FEET); s.p.grounded = false;
  safe(s);
  let sawMark = false, sawRise = false;
  const hp = s.run.hp;
  for (let i = 0; i < 420; i++) {
    s.step(1);
    if (e.state !== PH.watch && !e.homeward) assert.equal(e.targetX, locked, `the spot stays locked (step ${i}, state ${e.state})`);
    if (e.state === PH.mark) sawMark = true;
    if (e.state === PH.rise || e.state === PH.open) {
      if (e.state === PH.rise) sawRise = true;
      assert.ok(Math.abs(e.x + e.w / 2 - locked) <= 0.5, 'it surfaces at the locked spot, not at the player');
      assert.equal(e.floorY, FEET);
    }
    if (sawRise && e.state === PH.watch) break;
  }
  assert.ok(sawMark, 'the floor cracked at the locked spot');
  assert.ok(sawRise, 'it erupted at the locked spot');
  assert.equal(s.run.hp, hp, 'the player who walked away was not hit');
  assert.equal(e.state, PH.watch);
});

test('pall: standing still is hit by the rise; stepping off the locked spot is not', () => {
  // Standing still and unprotected: the rise lands one point of damage.
  const still = start('ZP1', { at: 33, guard: false });
  const hp0 = still.s.run.hp;
  let hitAt = -1, hitState = '';
  for (let i = 0; i < 700 && hitAt < 0; i++) {
    const before = still.e.state;
    still.s.step(1);
    if (still.s.run.hp < hp0) { hitAt = i; hitState = before; break; }
  }
  assert.ok(hitAt >= 0, 'the stationary player is hit');
  assert.ok(hitState === PH.rise || still.e.state === PH.rise, `the hit came during the rise (was ${hitState})`);
  assert.equal(hp0 - still.s.run.hp, 1, 'one point of health');

  // Stepping off the locked spot after it dives: every phase passes harmlessly.
  const gone = start('ZP1', { at: 33, guard: false });
  const hp1 = gone.s.run.hp;
  inPhase(gone.s, gone.e, PH.sink, 120);
  const locked = gone.e.targetX;
  gone.s.input.hold('right');
  let n = 0;
  while (gone.s.center().x < locked + 48 && n++ < 300) gone.s.step(1);
  gone.s.input.release('right');
  assert.ok(gone.s.center().x >= locked + 48, 'the player stepped well off the locked spot');
  const r = trace(gone.s, gone.e, 240);
  assert.ok(r.some(x => x.state === PH.rise), 'the eruption happened while the player was away');
  for (const x of r) assert.equal(x.hp, hp1, `never hit after stepping away (state ${x.state})`);
});

// --- what can and cannot hurt it -----------------------------------------------------------------
test('pall: buried, every hit clangs off the floor; erupted, it takes the damage and keeps its poise', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.burrow, 200, () => safe(s));
  damageEnemy(s.world, e, 2, 'pistol');
  assert.equal(e.hp, 4, 'burrowing: the shot clangs off the floor');
  assert.equal(e.state, PH.burrow, 'and does not interrupt it');
  inPhase(s, e, PH.mark, 300, () => safe(s));
  damageEnemy(s.world, e, 2, 'sword');
  assert.equal(e.hp, 4, 'marking: the floor still shields it');
  assert.equal(e.state, PH.mark);
  inPhase(s, e, PH.rise, 200, () => safe(s));
  damageEnemy(s.world, e, 1, 'pistol');
  assert.equal(e.hp, 3, 'struck as it erupts');
  assert.ok(!(e.stunT > 0), '4 HP has poise: no hit-stun');
  s.step(1);
  assert.equal(e.state, PH.rise, 'the rise runs on after the hit');
  inPhase(s, e, PH.open, 100, () => safe(s));
  damageEnemy(s.world, e, 1, 'sword');
  assert.equal(e.hp, 2, 'open: it takes the hit');
  assert.ok(!(e.stunT > 0), 'still no hit-stun');
});

// --- high ground ---------------------------------------------------------------------------------
test('pall: the eruption comes up through the floor under your feet, on a raised ledge too', () => {
  const { s, e } = start('ZP2', { at: 30, bottom: LEDGE, guard: false });
  assert.ok(s.p.grounded, 'the player stands on the ledge');
  assert.equal(s.p.y + s.p.h, LEDGE, 'feet on the ledge top, 48 px above the worm\'s floor');
  const hp0 = s.run.hp;
  inPhase(s, e, PH.sink, 120, () => open(s));
  assert.equal(e.targetY, LEDGE, 'it locked the ledge top, not the floor below it');
  assert.equal(e.targetX, HOME.x);
  const r = trace(s, e, 300);
  const rise = r.filter(x => x.state === PH.rise);
  assert.ok(rise.length > 0, 'it rose');
  for (const x of r) {
    if (x.state === PH.rise || x.state === PH.open || x.state === PH.back) assert.equal(x.floorY, LEDGE, `standing on the ledge top (state ${x.state})`);
  }
  // One whole eruption happened on the ledge, and the player standing there lost a point of health.
  const lost = r.map((x, k) => ({ x, was: k ? r[k - 1].hp : hp0 })).filter(q => q.x.hp < q.was);
  assert.ok(lost.length >= 1, 'the eruption hit the player on the ledge');
  assert.equal(lost[0].x.state, PH.rise, 'the hit came during the rise');
  assert.equal(hp0 - lost[0].x.hp, 1);
});

// --- home and rest -------------------------------------------------------------------------------
test('pall: after the eruption it burrows home, rests a second, then feels you again', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.back, 1200, () => safe(s));
  reach(s, () => e.state === PH.watch, 600, 'it goes back to watching', () => safe(s));
  assert.ok(Math.abs(e.x - e.spawnX) < 0.5, `back at its grave (x ${e.x})`);
  assert.equal(e.floorY, FEET);
  const hp = s.run.hp;
  for (let i = 0; i < 100; i++) { s.step(1); assert.equal(e.state, PH.watch, `resting (step ${i})`); }
  assert.equal(s.run.hp, hp);
  reach(s, () => e.state === PH.sink, 120 + 90, 'it feels you again after the rest', () => safe(s));
});

test('pall: four hits kill it, and the Works records the kill (it stays dead)', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.open, 400, () => safe(s));
  damageEnemy(s.world, e, 4, 'sword');
  assert.equal(e.dead, true);
  assert.equal(e.hp, 0);
  s.step(2);
  assert.equal(e.respawnT, Infinity, 'a dead foe in the Works never comes back (js/works/run.js noteKills)');
  assert.ok([...s.run.flags].some(f => f.startsWith('kill:ZP1:')), 'the kill is recorded in the run flags');
  s.step(120 * 8);
  assert.equal(e.dead, true, 'still dead eight seconds later');
});

// --- the real room -------------------------------------------------------------------------------
test('pall: the same attack in the real A2, on the Sorting Floor', () => {
  const { s, e } = start('A2', { at: 32, alone: true });
  assert.ok(mid(s.p).x > e.spawnX + e.w / 2, 'the player stands next to it on the floor');
  assert.ok(s.p.grounded, 'on rock');
  const seen = [];
  let hit = false;
  for (let i = 0; i < 1500; i++) {
    s.step(1);
    if (seen[seen.length - 1] !== e.state) seen.push(e.state);
    assert.equal(foeHurts(e), e.state === PH.rise, `contact hurts only in the rise (step ${i}: ${e.state})`);
    if (seen.length > 6 && e.state === PH.watch) { hit = true; break; }
  }
  assert.ok(hit, 'the full cycle finished');
  assert.deepEqual(seen, ['watch', 'sink', 'burrow', 'mark', 'rise', 'open', 'back', 'burrow', 'watch']);
  assert.equal(e.dead, false);
  assert.equal(e.x, e.spawnX);
  assert.equal(e.y + e.h, FEET, 'still on its floor');
});
