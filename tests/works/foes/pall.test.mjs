// The Pall Worm (wk_pall, glyph W): a grave-worm under the floor, 26x24, 6 HP, placed in A2
// (Sorting Floor) at col 30, row 15.
//
//   watch    rests as a grave slab at home, breathing, harmless. Feels footsteps: you grounded on
//            rock, your centre within .leash of its home, for .notice s -> sink.
//   sink     .25 s: the lid clamps shut and the slab drops into the floor -> hunt.
//   hunt     it SWIMS AFTER YOU under the floor at .speed, always riding the rock under your feet
//            (so it follows you up a ledge). Untouchable. When it is under you it aims the eruption
//            at your centre led by .lead s of your velocity -> mark. Out of reach it settles home.
//   mark     .40 s: the floor cracks at the aimed spot (the last warning). Untouchable.
//   rise     .24 s: it erupts there, mouth open. The ONLY state whose contact hurts.
//   open     .62 s: stuck half out, the ember cooling: harmless and OPEN (pogo/melee window).
//   spit     .50 s: it rears back and spits 2 deflectable embers at you (still out, still open), or
//            goes straight to back if you are farther than .spitAt.
//   back     .32 s: it sinks, then hunts you again at once if you are still in reach.
// It is rooted (anchored): knockback, blasts and the Hook never move it, and landed hits never stun
// it (6 HP: poise). Every hit while buried (hunt/mark) clangs off the floor.
//
// Everything runs through the real Works sim (worksSim): small flat halls made here for the rules,
// and the real room A2 for the placement and one whole attack. The tests read the foe's phase
// (e.state); timings are checked with a tolerance, never to the frame, and nothing loops without a
// bound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_pall';
const PH = {
  watch: 'watch', sink: 'sink', hunt: 'hunt', mark: 'mark', rise: 'rise', open: 'open',
  spit: 'spit', back: 'back',
};
const TILE = 16;
const LEASH = 420, SPEED = 175;

// The foe's animation clock starts at Math.random(); every sim starts from the same seed so runs repeat.
function reseed() { let seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
reseed();

// --- test rooms (ids start with Z: not in the room order, never saved) ----------------------------
// ZP1 an open hall (floor row 16): the worm rests at col 30, row 15. The player starts far at col 4.
// ZP2 the same hall with a one-tile-thick ledge (row 13, cols 27..33) running over the worm's grave,
//     so the player can stand on rock right above it.
// The hall is wide (90 cols) so a player can stand well outside the worm's 420 px leash on either side.
const W = 90, H = 17;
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
const near = (n, want, label) => assert.ok(Math.abs(secs(n) - want) < 0.07, `${label} lasted ${secs(n).toFixed(3)} s, wanted ~${want} s`);

// --- what it is and where it lives -----------------------------------------------------------------
test('pall: glyph W, 26x24, 6 HP, a rooted floor foe', () => {
  assert.equal(FOE_OF.W, KIND);
  assert.ok(!AIR_FOES.has('W'), 'W rests on the floor, it is not an air foe');
  const def = enemyKindDef(KIND);
  assert.ok(def, 'registered enemy kind');
  assert.equal(def.w, 26);
  assert.equal(def.h, 24);
  assert.equal(def.hp, 6);
  assert.equal(def.anchored, true, 'rooted to its grave');
  assert.equal(def.respawn, 6);
  const { s, e } = start('ZP1', { at: 4 });
  assert.equal(e.w, 26);
  assert.equal(e.h, 24);
  assert.equal(e.hp, 6);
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
  // The far left of the room is outside its leash: it never notices you from there.
  const { s, e } = start('A2', { at: 1, alone: true });
  const all = s.world.enemies.filter(x => x.kind === KIND);
  assert.equal(all.length, 1);
  assert.equal(e.hp, 6);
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
  const { s, e } = start('ZP1', { x: HOME.x + LEASH + 200, bottom: FEET });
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
  reach(s, () => e.state === PH.sink, 240, 'it feels the landing and comes', () => safe(s));
});

test('pall: past its leash it never notices you; inside its reach it does', () => {
  for (const d of [LEASH + 1, LEASH + 60, LEASH + 200]) {
    const far = start('ZP1', { x: HOME.x + d, bottom: FEET });
    for (let i = 0; i < 300; i++) { far.s.step(1); assert.equal(far.e.state, PH.watch, `no attack at ${d} px (step ${i})`); }
  }
  const { s, e } = start('ZP1', { x: HOME.x + LEASH, bottom: FEET });
  reach(s, () => e.state === PH.sink, 120, 'it notices you at exactly its leash');
});

// --- it hunts you ---------------------------------------------------------------------------------
test('pall: it follows you, swimming after your feet both ways', () => {
  const { s, e } = start('ZP1', { at: 20 }); // 160 px away, inside its leash
  inPhase(s, e, PH.hunt, 200, () => safe(s));
  const x0 = e.x + e.w / 2;
  assert.ok(Math.abs(x0 - HOME.x) < 4, 'it starts at its grave');
  // Walk left: the crest must come after the player, not stay put.
  s.input.hold('left');
  let prev = x0;
  for (let i = 0; i < 40; i++) {
    s.step(1);
    const x = e.x + e.w / 2;
    assert.ok(Math.abs(x - prev) <= SPEED * STEP + 1.5, `it swims, never teleports (step ${i})`);
    prev = x;
  }
  s.input.release('left');
  const xLeft = e.x + e.w / 2;
  assert.ok(xLeft < x0 - 20, `it swam after the player (${x0} -> ${xLeft})`);
  // Now the player is far to the RIGHT and standing still: the crest has to turn and swim there.
  s.place(HOME.x + 150, FEET);
  s.step(2);
  reach(s, () => Math.abs(e.x + e.w / 2 - mid(s.p).x) <= 20, 400, 'it swims to where you now are', () => safe(s));
  const xRight = e.x + e.w / 2;
  assert.ok(xRight > xLeft + 100, `it turned and followed the player right (${xLeft} -> ${xRight})`);
  assert.ok(Math.abs(xRight - mid(s.p).x) <= 20, 'and comes right up under you');
});

test('pall: it surfaces under your feet, aiming ahead of the way you are moving', () => {
  const { s, e } = start('ZP1', { at: 25 }); // 80 px away, walking right into its reach
  s.input.hold('right');
  let aim = null, atMark = null;
  reach(s, () => {
    if (e.state === PH.mark && !aim) { aim = { tx: e.targetX, pc: mid(s.p).x, vx: s.p.vx }; atMark = s.steps; }
    return !!aim;
  }, 400, 'it surfaces under the walking player', () => safe(s));
  s.input.release('right');
  assert.ok(atMark !== null);
  assert.ok(aim.vx > 60, `the player was moving (${aim.vx.toFixed(1)} px/s)`);
  assert.ok(aim.tx > aim.pc + 6, `the crack is aimed ahead of the player (aim ${aim.tx} vs ${aim.pc.toFixed(1)})`);
  assert.equal(e.targetY, FEET, 'on the rock under the player');
});

test('pall: out of reach it swims home and rests again', () => {
  const { s, e } = start('ZP1', { at: 20 });
  inPhase(s, e, PH.hunt, 200, () => safe(s));
  s.place(HOME.x + LEASH + 120, FEET); // far away: out of its reach
  reach(s, () => e.state === PH.watch, 900, 'it gives up and rests at its grave', () => safe(s));
  assert.ok(Math.abs(e.x - e.spawnX) < 0.5, 'back at its grave');
  assert.equal(e.y + e.h, FEET, 'on its floor');
});

// --- the whole attack ----------------------------------------------------------------------------
test('pall: the whole attack in order, only the rise hurts, and it never teleports', () => {
  const { s, e } = start('ZP1', { at: 33 });
  const seen = [], rec = [];
  let prevX = e.x;
  for (let i = 0; i < 1500; i++) {
    s.step(1);
    rec.push(snap(s, e));
    if (seen[seen.length - 1] !== e.state) seen.push(e.state);
    assert.ok(Math.abs(e.x - prevX) <= 3, `no jumps at step ${i} (${prevX} -> ${e.x})`);
    prevX = e.x;
    if (seen.length >= 9 && e.state === PH.mark) break;
  }
  assert.deepEqual(seen.slice(0, 8), ['watch', 'sink', 'hunt', 'mark', 'rise', 'open', 'spit', 'back'], 'the phases, in order');
  assert.ok(seen.includes(PH.hunt), 'it hunts you');
  for (const x of rec) assert.equal(x.hurts, x.state === PH.rise, `contact hurts only in the rise (was ${x.state})`);
  assert.equal(rec[rec.length - 1].dead, false);
  assert.equal(e.floorY, FEET, 'back on its floor');
});

test('pall: the phase timings match the tuning', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.sink, 120, () => safe(s));
  const sink = stayLength(s, e, PH.sink, 200, () => safe(s));
  assert.equal(e.state, PH.hunt);
  inPhase(s, e, PH.mark, 300, () => safe(s));
  const mark = stayLength(s, e, PH.mark, 200, () => safe(s));
  assert.equal(e.state, PH.rise);
  const rise = stayLength(s, e, PH.rise, 200, () => safe(s));
  assert.equal(e.state, PH.open);
  const openLen = stayLength(s, e, PH.open, 300, () => safe(s));
  assert.equal(e.state, PH.spit, 'you are close, so it spits');
  const spit = stayLength(s, e, PH.spit, 300, () => safe(s));
  assert.equal(e.state, PH.back);
  const back = stayLength(s, e, PH.back, 200, () => safe(s));
  assert.equal(e.state, PH.hunt, 'it comes straight back for you');
  near(sink, 0.25, 'sink');
  near(mark, 0.40, 'mark');
  near(rise, 0.24, 'rise');
  near(openLen, 0.62, 'open');
  near(spit, 0.50, 'spit');
  near(back, 0.32, 'back');
});

test('pall: it spits two embers at you when you are close', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.spit, 900, () => safe(s));
  const fired = [];
  for (let i = 0; i < 60; i++) {
    s.step(1);
    const c = mid(s.p);
    for (const o of s.world.hostiles) {
      if (o.owner !== 'enemy' || o.source !== e) continue;
      if (fired.some(f => f.o === o)) continue;
      const d = Math.hypot(o.vx, o.vy);
      const want = Math.hypot(c.x - o.x, c.y - o.y);
      fired.push({ o, d, aim: (o.vx * (c.x - o.x) + o.vy * (c.y - o.y)) / (d * want || 1), want });
    }
  }
  assert.equal(fired.length, 2, 'two embers, one after the other');
  for (const f of fired) {
    assert.equal(f.o.r, 3, 'a small, deflectable ember');
    assert.ok(Math.abs(f.d - 165) < 1, `it travels at its tuning speed (${f.d.toFixed(1)})`);
    assert.ok(f.want > 8, 'it is fired away from the mouth, not on top of you');
    assert.ok(f.aim > 0.85, `aimed at the player (cos ${f.aim.toFixed(2)})`);
  }
});

test('pall: an ember from the spit hurts a player who stands in it', () => {
  const { s, e } = start('ZP1', { at: 33, guard: false });
  const hp0 = s.run.hp;
  reach(s, () => s.run.hp < hp0, 1200, 'the spit lands a hit', () => { if (e.state !== PH.rise) open(s); });
  assert.equal(hp0 - s.run.hp, 1, 'one point of health');
});

test('pall: standing still is hit by the rise; stepping off the aimed spot is not', () => {
  const still = start('ZP1', { at: 33, guard: false });
  const hp0 = still.s.run.hp;
  let hitAt = -1, hitState = '';
  for (let i = 0; i < 700 && hitAt < 0; i++) {
    const before = still.e.state;
    still.s.step(1);
    if (still.s.run.hp < hp0) { hitAt = i; hitState = before; break; }
  }
  assert.ok(hitAt >= 0, 'the stationary player is hit');
  assert.ok(hitState === PH.rise || still.e.state === PH.rise, `a hit came during the rise (was ${hitState})`);

  const gone = start('ZP1', { at: 33, guard: false });
  const hp1 = gone.s.run.hp;
  inPhase(gone.s, gone.e, PH.mark, 300);
  const aimed = gone.e.targetX;
  gone.s.input.hold('right');
  let n = 0;
  while (gone.s.center().x < aimed + 48 && n++ < 300) gone.s.step(1);
  gone.s.input.release('right');
  assert.ok(gone.s.center().x >= aimed + 48, 'the player stepped well off the aimed spot');
  const r = trace(gone.s, gone.e, 80);
  assert.ok(r.some(x => x.state === PH.rise), 'the eruption happened while the player was away');
  for (const x of r) if (x.state === PH.rise) assert.equal(x.hp, hp1, 'never hit after stepping away');
});

// --- what can and cannot hurt it -----------------------------------------------------------------
test('pall: buried, every hit clangs off the floor; erupted, it takes the damage and keeps its poise', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.hunt, 200, () => safe(s));
  damageEnemy(s.world, e, 2, 'pistol');
  assert.equal(e.hp, 6, 'hunting under the floor: the shot clangs off');
  assert.equal(e.state, PH.hunt, 'and does not interrupt it');
  inPhase(s, e, PH.mark, 300, () => safe(s));
  damageEnemy(s.world, e, 2, 'sword');
  assert.equal(e.hp, 6, 'marking: the floor still shields it');
  assert.equal(e.state, PH.mark);
  inPhase(s, e, PH.rise, 200, () => safe(s));
  damageEnemy(s.world, e, 1, 'pistol');
  assert.equal(e.hp, 5, 'struck as it erupts');
  assert.ok(!(e.stunT > 0), '6 HP has poise: no hit-stun');
  s.step(1);
  assert.equal(e.state, PH.rise, 'the rise runs on after the hit');
  inPhase(s, e, PH.open, 100, () => safe(s));
  damageEnemy(s.world, e, 1, 'sword');
  assert.equal(e.hp, 4, 'open: it takes the hit');
  assert.ok(!(e.stunT > 0), 'still no hit-stun');
});

// --- high ground ---------------------------------------------------------------------------------
test('pall: it follows you onto a ledge and erupts up through it under your feet', () => {
  const { s, e } = start('ZP2', { at: 30, bottom: LEDGE, guard: false });
  assert.ok(s.p.grounded, 'the player stands on the ledge');
  assert.equal(s.p.y + s.p.h, LEDGE, 'feet on the ledge top, 48 px above the worm\'s floor');
  const hp0 = s.run.hp;
  inPhase(s, e, PH.mark, 300, () => open(s));
  assert.equal(e.targetY, LEDGE, 'it aimed the ledge top, not the floor below it');
  const r = trace(s, e, 200);
  const rise = r.filter(x => x.state === PH.rise);
  assert.ok(rise.length > 0, 'it rose through the ledge');
  for (const x of r) {
    if (x.state === PH.rise || x.state === PH.open || x.state === PH.back) assert.equal(x.floorY, LEDGE, `standing on the ledge top (state ${x.state})`);
  }
  const lost = r.map((x, k) => ({ x, was: k ? r[k - 1].hp : hp0 })).filter(q => q.x.hp < q.was);
  assert.ok(lost.length >= 1, 'the eruption hit the player on the ledge');
  assert.equal(lost[0].x.state, PH.rise, 'the hit came during the rise');
  assert.equal(hp0 - lost[0].x.hp, 1);
});

// --- it does not let you rest --------------------------------------------------------------------
test('pall: it never idles between attacks: back goes straight into another hunt', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.back, 900, () => safe(s));
  stayLength(s, e, PH.back, 200, () => safe(s));
  assert.equal(e.state, PH.hunt, 'straight back to hunting while you stand in its reach');
  reach(s, () => e.state === PH.mark, 200, 'and it surfaces again at once', () => safe(s));
});

test('pall: six hits kill it, and the Works records the kill (it stays dead)', () => {
  const { s, e } = start('ZP1', { at: 33 });
  inPhase(s, e, PH.open, 400, () => safe(s));
  damageEnemy(s.world, e, 6, 'sword');
  assert.equal(e.dead, true);
  assert.equal(e.hp, 0);
  s.step(2);
  assert.equal(e.respawnT, Infinity, 'a dead foe in the Works never comes back (js/works/run.js noteKills)');
  assert.ok([...s.run.flags].some(f => f.startsWith('kill:ZP1:')), 'the kill is recorded in the run flags');
  s.step(120 * 8);
  assert.equal(e.dead, true, 'still dead eight seconds later');
});

// --- the real room -------------------------------------------------------------------------------
test('pall: the same hunt in the real A2, on the Sorting Floor', () => {
  const { s, e } = start('A2', { at: 32, alone: true });
  assert.ok(mid(s.p).x > e.spawnX + e.w / 2, 'the player stands next to it on the floor');
  assert.ok(s.p.grounded, 'on rock');
  const seen = [];
  for (let i = 0; i < 1500; i++) {
    s.step(1);
    if (seen[seen.length - 1] !== e.state) seen.push(e.state);
    assert.equal(foeHurts(e), e.state === PH.rise, `contact hurts only in the rise (step ${i}: ${e.state})`);
    if (seen.length >= 7 && e.state === PH.hunt) break;
  }
  assert.deepEqual(seen.slice(0, 7), ['watch', 'sink', 'hunt', 'mark', 'rise', 'open', 'spit']);
  assert.equal(e.dead, false);
  assert.equal(e.floorY, FEET, 'still on its floor');
});
