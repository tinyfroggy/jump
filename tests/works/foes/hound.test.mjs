// The Bell Hound (wk_hound, glyph d): a grounded predator, 30x22, 4 HP, placed in A7 at col 27, row 29.
//
//   watch    stands near its home, harmless.                                              (harmless)
//   stalk    in sight and level with you it closes the distance on the floor. While you are
//            in the air it waits for your landing. Too close, it backs away.               (harmless)
//   crouch   0.55 s telegraph. Frozen, FACING LOCKED the way it was looking.                (harmless)
//   rush     a short grounded burst: about 90 px at about 235 px/s, straight ahead. It never
//            runs off a ledge and never into a wall. The ONLY state whose contact hurts.
//   recover  0.85 s, harmless and open; afterwards it stalks again.
//   The Hook (or a Hook-drop stun) interrupts it: a crouch is called off, a rush ends, and nothing
//   it does hurts while it is stunned or grabbed. Landed hits do NOT interrupt it (4 HP: poise,
//   js/entities/enemy.js): a shot or slash damages it but the crouch/rush runs on.
//
// Everything runs through the real Works sim (worksSim): small flat rooms made here for the rules,
// and the real room A7 (Freight Lift) for the placement, the ledges and one whole attack. The
// tests read the foe's phase (e.state) and its facing (e.dir); the phase names are listed in PH.
// Backing away is read from movement, not from a phase name: it happens inside stalk (or in a
// phase of its own called `reposition`, which is accepted too). Timings are checked with a
// tolerance, never to the frame, and nothing here loops without a bound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { PISTOL } from '../../../js/tuning.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { createEnemy, damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_hound';
const PH = { watch: 'watch', stalk: 'stalk', crouch: 'crouch', rush: 'rush', recover: 'recover' };
const TILE = 16;

// The foe's animation clock starts at Math.random(); every sim starts from the same seed so runs repeat.
function reseed() { let seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
reseed();

// --- test rooms (ids start with Z: not in the room order, never saved) ----------------------------
// ZD1 an open hall (floor row 16): the hound stands at col 30. The player starts far away at col 4.
// ZD2 the hall split by a full-height wall at col 21: the hound (col 23) is shut in on the right.
// ZD3 the hall closed on the right by a wall at col 36 (x 576..592); the hound at col 30.
// ZD4 a pit in the floor at cols 34..37 (x 544..608); the hound at col 28 on the near side.
// ZD5 a pit at cols 20..23 (x 320..384) just BEHIND the hound (col 26): backing away meets the ledge.
const W = 60, H = 17;
function hall(extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P';
  extra(g);
  return g.map(r => r.join(''));
}
const wall = c => g => { for (let r = 1; r <= 15; r++) g[r][c] = '#'; };
const pit = (a, b) => g => { for (let c = a; c <= b; c++) g[16][c] = '.'; };
const rooms = {
  ZD1: hall(g => { g[15][30] = 'd'; }),
  ZD2: hall(g => { wall(21)(g); g[15][23] = 'd'; }),
  ZD3: hall(g => { wall(36)(g); g[15][30] = 'd'; }),
  ZD4: hall(g => { pit(34, 37)(g); g[15][28] = 'd'; }),
  ZD5: hall(g => { pit(20, 23)(g); g[15][26] = 'd'; }),
  // ZD6 the old A7 shaft mouth rebuilt: rock floor, a 3-tile gap at cols 16-18 (x 256..304),
  // planks at the same level west of the gap (cols 11-15), the hound on the rock at col 22.
  ZD6: hall(g => { pit(16, 18)(g); for (let c = 11; c <= 15; c++) g[16][c] = '='; g[15][22] = 'd'; }),
};
let cell = 120;
for (const [id, map] of Object.entries(rooms)) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map };
  RECTS[id] = [[cell, 40, 2, 1]];
  cell += 3;
}
const PIT4_LEFT = 34 * TILE, PIT5_RIGHT = 24 * TILE, WALL3_LEFT = 36 * TILE;

// --- helpers -----------------------------------------------------------------------------------
const houndOf = s => s.world.enemies.find(e => e.kind === KIND);
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const secs = n => n * STEP;
const safe = s => { s.p.invulnT = 999; };
const open = s => { s.p.invulnT = 0; s.p.iframeT = 0; };
// The sim in a room with the player standing on the floor at `playerCol`, unhurt and unprotected.
// Only the hound lives in a real room (`alone`): the other foes of A7 are put out of the way.
function start(room, playerCol, { alone = false, grant = null } = {}) {
  reseed();
  const s = worksSim(room, grant ? { grant } : {});
  s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = houndOf(s);
  assert.ok(e, `${room} has a Bell Hound`);
  s.at(playerCol);
  open(s);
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
const snap = (s, e) => ({ state: e.state, hurts: foeHurts(e), hp: s.run.hp, x: e.x, y: e.y, dir: e.dir, grounded: e.grounded, dead: e.dead, px: mid(s.p).x });
function trace(s, e, n, each) {
  const out = [];
  for (let i = 0; i < n; i++) { if (each) each(i); s.step(1); out.push(snap(s, e)); }
  return out;
}
const compress = list => list.filter((v, i) => i === 0 || v !== list[i - 1]);
const gapX = (s, e) => Math.abs(mid(e).x - mid(s.p).x);

// A whole attack from the first look to the end of the recovery. The player stands still and unprotected.
// `untilHit` stops at the first lost point of health: a hit sends the player back to the room's rest
// and the foe, out of range, stops updating, so nothing after it is a fair measurement.
function wholeAttack(s, e, { untilHit = false, guard = false } = {}) {
  const hp0 = s.run.hp, start = e.state, r = [];
  let sawRecover = false;
  for (let i = 0; i < 2000; i++) {
    if (guard) safe(s);
    s.step(1);
    r.push(snap(s, e));
    if (untilHit && s.run.hp < hp0) break;
    if (e.state === PH.recover) sawRecover = true;
    else if (sawRecover) break;
  }
  return { r, hp0, start };
}
function checkAttack({ r, hp0, start }, label, expectHit = true) {
  // It may already have noticed the player when the run starts, so a leading `watch` is optional.
  const states = compress([start, ...r.map(x => x.state)].filter(x => x !== 'reposition'));
  if (states[0] === PH.watch) states.shift();
  assert.deepEqual(states, ['stalk', 'crouch', 'rush', 'recover', 'stalk'], `${label}: the phases, in order (${states.join(' > ')})`);
  // Only the rush is dangerous.
  r.forEach((x, k) => assert.equal(x.hurts, x.state === PH.rush, `${label} step ${k}: ${x.state} hurts=${x.hurts}`));
  // The rush is entered from the crouch and only from the crouch; the recover from the rush.
  r.forEach((x, k) => {
    const prev = k ? r[k - 1].state : start;
    if (x.state === PH.rush && prev !== PH.rush) assert.equal(prev, PH.crouch, `${label}: the rush starts out of the crouch`);
    if (x.state === PH.recover && prev !== PH.recover) assert.equal(prev, PH.rush, `${label}: the recovery follows the rush`);
  });
  // Crouch: 0.55 s, frozen, facing locked.
  const crouch = r.filter(x => x.state === PH.crouch);
  assert.ok(Math.abs(secs(crouch.length) - 0.55) < 0.05, `${label}: crouch lasted ${secs(crouch.length).toFixed(3)} s`);
  assert.ok(crouch.every(x => x.dir === crouch[0].dir), `${label}: facing locked in the crouch`);
  assert.ok(Math.max(...crouch.map(x => x.x)) - Math.min(...crouch.map(x => x.x)) < 2.5, `${label}: frozen in the crouch`);
  // Rush: ~90 px at ~235 px/s, straight along the locked facing, on the floor.
  const iRush = r.findIndex(x => x.state === PH.rush), iRec = r.findIndex(x => x.state === PH.recover);
  const rush = r.slice(iRush, iRec + 1);
  const travel = r[iRec].x - r[iRush - 1].x;
  assert.equal(Math.sign(travel), crouch[0].dir, `${label}: the rush goes the way the hound faced`);
  assert.ok(Math.abs(Math.abs(travel) - 90) <= 10, `${label}: rush travelled ${Math.abs(travel).toFixed(1)} px`);
  const speeds = rush.map((x, k) => Math.abs(x.x - (k ? rush[k - 1].x : r[iRush - 1].x)) / STEP).sort((a, b) => a - b);
  assert.ok(speeds[speeds.length - 1] > 215 && speeds[speeds.length - 1] < 255, `${label}: top rush speed ${speeds[speeds.length - 1].toFixed(0)} px/s`);
  assert.ok(speeds[speeds.length >> 1] > 200, `${label}: median rush speed ${speeds[speeds.length >> 1].toFixed(0)} px/s`);
  assert.ok(rush.every(x => x.dir === crouch[0].dir && x.grounded && Math.abs(x.y - r[iRush - 1].y) < 0.5), `${label}: a grounded burst, facing held`);
  // Recover: 0.85 s, harmless.
  const rec = r.filter(x => x.state === PH.recover);
  assert.ok(Math.abs(secs(rec.length) - 0.85) < 0.06, `${label}: recovery lasted ${secs(rec.length).toFixed(3)} s`);
  assert.ok(rec.every(x => !x.hurts), `${label}: harmless in the recovery`);
  assert.notEqual(r[r.length - 1].state, PH.rush);
  // Damage: a player who stays put in front of the rush is hit, and only by the rush.
  const lost = r.map((x, k) => ({ k, x, was: k ? r[k - 1].hp : hp0, prev: k ? r[k - 1].state : start })).filter(q => q.x.hp < q.was);
  if (expectHit) assert.ok(lost.length >= 1, `${label}: a stationary player is hit by the rush`);
  for (const q of lost) assert.ok(q.x.state === PH.rush || q.prev === PH.rush, `${label}: damage only from the rush (state ${q.x.state}, before ${q.prev})`);
}

// --- what it is and where it lives -----------------------------------------------------------------
test('hound: glyph d, 30x22, 4 HP, a floor foe', () => {
  assert.equal(FOE_OF.d, KIND);
  assert.ok(!AIR_FOES.has('d'), 'd stands on the floor, it is not an air foe');
  const def = enemyKindDef(KIND);
  assert.ok(def, 'registered enemy kind');
  assert.equal(def.w, 30);
  assert.equal(def.h, 22);
  assert.equal(def.hp, 4);
  const { s, e } = start('ZD1', 4);
  assert.equal(e.w, 30);
  assert.equal(e.h, 22);
  assert.equal(e.hp, 4);
  // A fresh foe is created watching; in the sim the far player at col 4 is now inside its
  // whole-screen sight (feat/hunter-ai-salvager-hound), so by the time start() returns it has
  // already engaged — the frozen-at-its-post watch is gone when the player is visible.
  assert.equal(enemyKindDef(KIND) && createEnemy({ kind: KIND, x: 100, bottom: 200 }).state, PH.watch, 'a fresh hound starts out watching');
  s.step(30);
  assert.equal(e.y + e.h, FEET, 'it stands on the floor row of its glyph');
  assert.equal(e.grounded, true);
  assert.equal(foeHurts(e), false);
});

test('hound: A7 Freight Lift has one Bell Hound, on the row-30 ledge at col 27, row 29', () => {
  const hounds = ROOMS.A7.map.flatMap((row, r) => [...row].map((ch, c) => (ch === 'd' ? `${c},${r}` : null)).filter(Boolean));
  assert.deepEqual(hounds, ['27,29']);
  assert.equal(ROOMS.A7.map[30][27], '#', 'rock under it (the row-30 ledge, cols 19-29)');
  const { s, e } = start('A7', 3, { alone: true }); // player on the upper west floor, far above the ledge
  const all = s.world.enemies.filter(x => x.kind === KIND);
  assert.equal(all.length, 1);
  assert.equal(e.hp, 4);
  assert.equal(e.dead, false);
  assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'it does not start inside rock');
  assert.equal(e.y + e.h, 30 * TILE, 'its feet are on the ledge at y 480');
  assert.ok(Math.abs(e.x + e.w / 2 - (27 * TILE + TILE / 2)) < 1, 'centred on its glyph tile (within a frame of engagement)');
  // Contract change (feat/hunter-ai-salvager-hound): a visible player engages it at once. The
  // player now stands at the east end of the ledge (col 28, centre x 456, point-blank east of the
  // hound), too close for a rush, so it backs west for runway — the same westward engagement the
  // old upper-floor spot showed toward a distant player. The window is 120 steps (the east wall
  // is only ~90 px of rush away, reached at step ~174); what stays true, as before: the stalk
  // itself is harmless and nothing hurts the player in it.
  s.at(28, 30 * TILE); open(s); // onto the ledge, east end
  const home = e.x, hp = s.run.hp;
  let stalked = false;
  for (let i = 0; i < 120; i++) { s.step(1); if (e.state === PH.stalk) stalked = true; assert.equal(foeHurts(e), false); }
  assert.ok(stalked, 'a visible player on its ledge puts it in stalk');
  assert.ok(e.x < home - 40, `it backed west for runway (x ${home.toFixed(0)} -> ${e.x.toFixed(0)})`);
  assert.equal(e.dead, false);
  assert.equal(s.run.hp, hp);
});

// --- watch and stalk ---------------------------------------------------------------------------
test('hound: out of sight it only watches; in sight it stalks; when you leave it watches again', () => {
  const { s, e } = start('ZD2', 19); // player left of the wall, hound right of it
  const home = e.x, hp = s.run.hp;
  assert.ok(gapX(s, e) < 80, 'close enough to see you, were it not for the wall');
  for (let i = 0; i < 360; i++) { // three seconds
    s.step(1);
    assert.equal(e.state, PH.watch, `still watching at step ${i}`);
    assert.equal(foeHurts(e), false);
  }
  assert.equal(s.run.hp, hp);
  assert.ok(Math.abs(e.x - home) < 12, 'it stays near its home');

  s.place(col(28), FEET); s.p.grounded = false; // into its half of the hall
  reach(s, () => e.state !== PH.watch, 60, 'it notices you');
  assert.equal(e.state, PH.stalk, 'seeing you it stalks first');

  s.place(col(19), FEET); s.p.grounded = false; // back behind the wall
  reach(s, () => e.state === PH.watch, 600, 'it loses you and goes back to watching', () => safe(s));
  assert.equal(s.run.hp, hp);
});

test('hound: stalking closes the distance toward you, then it crouches facing you, in reach of the rush', () => {
  const { s, e } = start('ZD1', 41); // 176 px away on the same floor
  const home = e.x;
  inPhase(s, e, PH.stalk, 120);
  const d0 = gapX(s, e), hp = s.run.hp;
  inPhase(s, e, PH.crouch, 1500, () => assert.equal(foeHurts(e), false, 'stalking is harmless'));
  const d1 = gapX(s, e);
  assert.ok(d1 < d0 - 20, `it closed the distance (${d0.toFixed(0)} px -> ${d1.toFixed(0)} px)`);
  assert.ok(e.x > home + 20, 'it walked toward the player');
  assert.ok(d1 > 40 && d1 < 130, `it crouches at striking range, not point blank, not far (${d1.toFixed(0)} px)`);
  assert.equal(e.dir, Math.sign(mid(s.p).x - mid(e).x), 'it faces the player as it crouches');
  assert.equal(s.run.hp, hp, 'nothing hurt before the rush');
});

test('hound: while you are in the air it waits; it crouches only after you land', () => {
  const { s, e } = start('ZD1', 36);
  inPhase(s, e, PH.stalk, 120);
  // Held just above the floor, level with it and in range, for three seconds: no attack at all.
  const hp = s.run.hp;
  let sawStalk = false;
  for (let i = 0; i < 360; i++) {
    s.place(col(36), FEET - 20); s.p.grounded = false;
    s.step(1);
    assert.equal(s.p.grounded, false, 'the player is airborne');
    assert.ok(e.state !== PH.crouch && e.state !== PH.rush, `no attack at an airborne player (step ${i}: ${e.state})`);
    assert.equal(foeHurts(e), false);
    if (e.state === PH.stalk) sawStalk = true;
  }
  assert.ok(sawStalk, 'it kept stalking while it waited');
  assert.equal(s.run.hp, hp);
  assert.equal(e.dead, false);
  // Let go: the player falls and lands. The crouch comes after the landing, never before it.
  let landedAt = -1, crouchAt = -1;
  for (let i = 0; i < 480 && crouchAt < 0; i++) {
    s.step(1);
    if (landedAt < 0 && s.p.grounded) landedAt = i;
    if (e.state === PH.crouch) { crouchAt = i; assert.equal(s.p.grounded, true, 'it crouches at a player on the ground'); }
    else assert.notEqual(e.state, PH.rush);
  }
  assert.ok(landedAt >= 0, 'the player landed');
  assert.ok(crouchAt >= landedAt, 'the crouch did not begin before the landing');
  assert.ok(secs(crouchAt - landedAt) < 1.5, `it crouched soon after the landing (${secs(crouchAt - landedAt).toFixed(2)} s)`);
});

// --- the whole attack, and what hurts ------------------------------------------------------------
test('hound: stalk, crouch 0.55 s, rush ~90 px at ~235 px/s, recover 0.85 s; only the rush hurts', () => {
  const { s, e } = start('ZD1', 36);
  checkAttack(wholeAttack(s, e), 'ZD1');
});

test('hound: the same attack in the real A7, on the rock ledge', () => {
  const { s, e } = start('A7', 22, { alone: true });
  s.at(22, 30 * TILE); open(s); // west of the hound on its row-30 ledge (centre x 360, 80 px away)
  assert.ok(gapX(s, e) < 104, 'the player stands in front of it');
  checkAttack(wholeAttack(s, e, { guard: true }), 'A7', false);
  assert.equal(e.dead, false);
  assert.equal(e.y + e.h, 30 * TILE, 'still on its ledge');
});

test('hound: in A7 the rush hurts a player who stands in its way, and nothing before it does', () => {
  const { s, e } = start('A7', 22, { alone: true });
  s.at(22, 30 * TILE); open(s); // west of the hound on its row-30 ledge, in the rush's way
  const a = wholeAttack(s, e, { untilHit: true });
  const last = a.r[a.r.length - 1];
  assert.ok(last.hp < a.hp0, 'the player was hit');
  assert.equal(last.state, PH.rush, 'the hit came during the rush');
  assert.ok(a.r.slice(0, -1).every(x => x.hp === a.hp0 && !(x.hurts && x.state !== PH.rush)), 'nothing before the rush hurt');
  assert.equal(a.hp0 - last.hp, 1, 'one point of health');
});

test('hound: it runs the same attack both ways (a player on its left side)', () => {
  const { s, e } = start('ZD1', 24); // left of the hound at col 30
  const a = wholeAttack(s, e);
  checkAttack(a, 'left');
  assert.ok(a.r.find(x => x.state === PH.rush).dir === -1, 'it rushed to the left');
});

test('hound: the crouch locks its facing; a player who steps behind it is not chased', () => {
  const { s, e } = start('ZD1', 36);
  inPhase(s, e, PH.crouch);
  const dir = e.dir, x0 = e.x;
  assert.equal(dir, 1, 'it faces the player on its right');
  const hp = s.run.hp;
  // The player slips round to its other side while it crouches.
  s.place(col(22), FEET); s.p.grounded = false;
  const n = stayLength(s, e, PH.crouch, 400, () => {
    assert.equal(e.dir, dir, 'facing stays locked');
    assert.equal(foeHurts(e), e.state === PH.rush, 'the crouch is a warning, not a hit');
  });
  assert.ok(Math.abs(secs(n) - 0.55) < 0.06, `the crouch lasted ${secs(n).toFixed(3)} s`);
  assert.ok(Math.abs(e.x - x0) < 2.5, 'it did not move in the crouch');
  assert.equal(e.state, PH.rush);
  const rush = trace(s, e, 60).filter(x => x.state === PH.rush || x.state === PH.recover);
  assert.ok(rush.every(x => x.dir === dir), 'it rushed the way it was facing');
  assert.ok(e.x > x0 + 60, `it rushed away from the dodging player (moved ${(e.x - x0).toFixed(0)} px)`);
  assert.equal(s.run.hp, hp, 'the dodging player was not hurt');
});

// --- harmless phases ---------------------------------------------------------------------------
test('hound: touching it while it stalks, crouches or recovers does not hurt', () => {
  for (const phase of [PH.stalk, PH.crouch, PH.recover]) {
    const { s, e } = start('ZD1', 36);
    for (let i = 0; i < 1500 && e.state !== phase; i++) { safe(s); s.step(1); }
    assert.equal(e.state, phase, `reached ${phase}`);
    const hp = s.run.hp;
    open(s);
    const c = mid(e);
    for (let i = 0; i < 20; i++) {
      s.place(c.x, e.y + e.h - 1); s.p.grounded = false; // the player's body overlaps the foe's
      const before = e.state;
      s.step(1);
      if (before === PH.rush || e.state === PH.rush) break; // it attacked after all: that is the one dangerous phase
      assert.equal(foeHurts(e), false);
      assert.equal(s.run.hp, hp, `no damage from touching it while ${before}`);
    }
  }
});

// --- walls and ledges --------------------------------------------------------------------------
test('hound: a rush stops flush at a wall and never goes into it', () => {
  const { s, e } = start('ZD3', 34);
  safe(s);
  inPhase(s, e, PH.crouch, 1500, () => safe(s));
  // Put it 30 px from the wall (it is frozen in the crouch), facing the wall.
  assert.equal(e.dir, 1);
  e.x = WALL3_LEFT - e.w - 30;
  let right = e.x + e.w, steps = 0, rec = [];
  while ((e.state === PH.crouch || e.state === PH.rush) && steps < 400) {
    safe(s); s.step(1); steps++;
    right = Math.max(right, e.x + e.w);
    rec.push(snap(s, e));
    assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'never inside the wall');
  }
  assert.equal(e.state, PH.recover, 'the wall ends the rush');
  assert.ok(right <= WALL3_LEFT + 0.5, `never into the wall (right edge ${right})`);
  assert.ok(right > WALL3_LEFT - 6, `it rushed until the wall (right edge ${right})`);
  const rush = rec.filter(x => x.state === PH.rush);
  assert.ok(rush.length > 0 && secs(rush.length) < 0.3, `a shorter rush than a free one (${secs(rush.length).toFixed(2)} s)`);
  assert.equal(foeHurts(e), false, 'harmless once it has stopped');
  assert.equal(stayLength(s, e, PH.recover, 400, () => safe(s)) * STEP > 0.8, true, 'a full recovery');
});

test('hound: a rush stops before a ledge and never runs off it', () => {
  const { s, e } = start('ZD4', 33);
  safe(s);
  inPhase(s, e, PH.crouch, 1500, () => safe(s));
  assert.equal(e.dir, 1);
  e.x = PIT4_LEFT - e.w - 30; // 30 px of floor left ahead of it
  const y0 = e.y;
  let steps = 0;
  while ((e.state === PH.crouch || e.state === PH.rush) && steps < 400) {
    safe(s); s.step(1); steps++;
    assert.ok(e.x + e.w <= PIT4_LEFT + 0.5, `still over the floor (right edge ${e.x + e.w})`);
    assert.ok(Math.abs(e.y - y0) < 0.5, 'never falling');
  }
  assert.equal(e.state, PH.recover, 'the ledge ends the rush');
  assert.ok(e.x + e.w > PIT4_LEFT - 8, `it ran up to the ledge (right edge ${e.x + e.w})`);
  assert.equal(e.dead, false);
  s.step(120);
  assert.ok(e.x + e.w <= PIT4_LEFT + 0.5 && Math.abs(e.y - y0) < 0.5, 'and it stays there');
});

// Contract change (smart-enemy-ai): across a NARROW safe pit the hound now leaps it
// on a validated platform-nav arc and engages on the far side, instead of pacing the
// near ledge forever. A rush still stops at a ledge (test above), and wide or hazard
// gaps are still refused (tests/works-enemy-ai.test.mjs).
test('hound: stalking a player across a narrow pit it leaps it — never falling in — and engages', () => {
  const { s, e } = start('ZD4', 40); // the player stands on the far side, 192 px away
  safe(s);
  let sawStalk = false, sawAirborne = false, crossed = false, engaged = false;
  for (let i = 0; i < 1800; i++) { // fifteen seconds
    safe(s); s.step(1);
    if (e.state === PH.stalk) sawStalk = true;
    assert.equal(e.dead, false, `alive at step ${i}`);
    if (e.x + e.w > PIT4_LEFT && e.x < PIT4_LEFT + 64) {
      assert.ok(e.y + e.h <= FEET + 0.5, `never below floor level over the pit (step ${i}, feet ${e.y + e.h})`);
      if (e.y + e.h < FEET - 2) sawAirborne = true;
    }
    if (e.x >= PIT4_LEFT + 64 && e.y + e.h === FEET) crossed = true;
    if (e.state === PH.crouch || e.state === PH.rush) engaged = true;
  }
  assert.ok(sawStalk, 'it did notice the player');
  assert.ok(sawAirborne, 'it crossed the pit airborne (a leap, not a walk-over)');
  assert.ok(crossed, 'it landed standing on the far side');
  assert.ok(engaged, 'it engages on the far side');
});

// Contract change (smart-enemy-ai): the 3-tile shaft mouth at A7 is inside the hound's
// leap profile, so it leaps onto the planks (same top level y256) and hunts there.
// Rushes still stop at ledges — see the ZD4 rush test above.
// Since the owner-approved entry-fairness move the real A7 hound stands on the row-30
// ledge (feet y480), 224 px below that shaft mouth, with no same-level mouth-and-planks
// beside it (a player on the row-34 planks below the ledge only gets watched). The
// scenario is therefore kept in ZD6, which rebuilds the old mouth geometry exactly:
// rock, 3-tile gap, planks at the same level. Every assertion below is unchanged.
test('hound: across the shaft mouth onto the planks: it leaps the gap and hunts you there', () => {
  const { s, e } = start('ZD6', 15); // the player on the planks, across the gap
  safe(s);
  let sawStalk = false, onPlanks = false;
  for (let i = 0; i < 1800; i++) { // fifteen seconds
    safe(s); s.step(1);
    if (e.state === PH.stalk) sawStalk = true;
    assert.equal(e.dead, false, `alive at step ${i}`);
    assert.ok(e.y + e.h <= 16 * TILE + 0.5, `never below the plank/floor level at step ${i} (feet ${e.y + e.h})`);
    if (e.y + e.h === 16 * TILE && e.x + e.w <= 16 * TILE && e.x >= 11 * TILE) onPlanks = true;
  }
  assert.ok(sawStalk, 'it did notice the player');
  assert.ok(onPlanks, 'it leapt the shaft mouth and stood on the planks (cols11-15)');
});

// --- backing away -------------------------------------------------------------------------------
test('hound: with you too close it backs away, facing you, before it crouches', () => {
  const { s, e } = start('ZD1', 32); // 32 px from its centre
  const x0 = e.x, hp = s.run.hp;
  const r = [];
  let i = 0;
  for (; i < 600 && e.state !== PH.crouch; i++) { s.step(1); r.push(snap(s, e)); }
  assert.equal(e.state, PH.crouch, 'it crouched in the end');
  r.pop(); // the step in which the crouch began
  assert.ok(r.every(x => !x.hurts), 'backing away is harmless');
  assert.equal(s.run.hp, hp);
  assert.ok(r.every(x => x.state === PH.watch || x.state === PH.stalk || x.state === 'reposition'), 'nothing but watching, stalking or repositioning before the crouch');
  const minX = Math.min(...r.map(x => x.x));
  assert.ok(x0 - minX >= 12, `it backed away from the player (${(x0 - minX).toFixed(0)} px)`);
  r.forEach((x, k) => {
    const before = k ? r[k - 1].x : x0;
    if (x.x < before - 0.2) assert.equal(x.dir, 1, `backing away it still faces the player (step ${k})`);
  });
  const d = gapX(s, e);
  assert.ok(d >= 50, `it opened the distance before it crouched (${d.toFixed(0)} px)`);
});

test('hound: backing away it stops at a ledge behind it instead of going over', () => {
  const { s, e } = start('ZD5', 28); // 32 px from the hound, a pit just behind it
  safe(s);
  const y0 = e.y;
  for (let i = 0; i < 960; i++) { // eight seconds, whatever it decides to do
    safe(s); s.step(1);
    assert.equal(e.dead, false, `alive at step ${i}`);
    assert.ok(Math.abs(e.y - y0) < 0.5, `on the floor at step ${i}`);
    assert.ok(e.x >= PIT5_RIGHT - 0.5, `over the floor at step ${i} (left edge ${e.x})`);
  }
});

test('hound: A7, a player right at its side: it backs toward the ledge and stops there', () => {
  const LEDGE = 19 * TILE; // west end of the row-30 ledge (x 304)
  const { s, e } = start('A7', 28, { alone: true });
  s.at(28, 30 * TILE); open(s); // right at its east side (centre x 456, 16 px from its centre), the ledge end 121 px behind it to the west
  safe(s);
  const x0 = e.x;
  let minX = x0;
  for (let i = 0; i < 960; i++) {
    safe(s); s.step(1);
    minX = Math.min(minX, e.x);
    assert.equal(e.dead, false, `alive at step ${i}`);
    assert.equal(e.y + e.h, 30 * TILE, `on its ledge at step ${i}`);
    assert.ok(e.x >= LEDGE - 0.5, `over the floor at step ${i} (left edge ${e.x})`);
  }
  assert.ok(x0 - minX >= 10, `it did back away (${(x0 - minX).toFixed(0)} px)`);
});

// --- stun and the hook ---------------------------------------------------------------------------
// Poise (see the header): a landed hit damages the hound but never stuns or calls off its
// attack, so the crouch runs on into the rush. (This used to assert the hit called it off:
// that interrupt was the sword-spam stun-lock worked around in enemy-combat.test.mjs.)
test('hound: a hit while it crouches does not call the attack off (poise)', () => {
  const { s, e } = start('ZD1', 36);
  inPhase(s, e, PH.crouch);
  damageEnemy(s.world, e, 1, 'pistol');
  assert.equal(e.hp, 3);
  assert.ok(!(e.stunT > 0), 'no hit-stun: the 4 HP hound has poise');
  s.step(1);
  assert.equal(e.state, PH.crouch, 'the crouch continues after the hit');
  assert.equal(foeHurts(e), false, 'still just telegraphing');
  safe(s);
  inPhase(s, e, PH.rush, 200, () => safe(s)); // the telegraph completes into the rush
});

// Poise: shooting a rushing hound does not stop it; dodge the rush instead.
test('hound: a hit during the rush does not stop it (poise)', () => {
  const { s, e } = start('ZD1', 36);
  inPhase(s, e, PH.rush);
  s.step(10);
  assert.equal(e.state, PH.rush, 'still rushing');
  const x0 = e.x;
  damageEnemy(s.world, e, 1, 'pistol');
  assert.ok(!(e.stunT > 0), 'no hit-stun: the 4 HP hound has poise');
  s.step(1);
  assert.equal(e.state, PH.rush, 'the rush continues after the hit');
  assert.equal(foeHurts(e), true, 'a hit rush still hurts');
  safe(s);
  inPhase(s, e, PH.recover, 200, () => safe(s));
  assert.ok(Math.abs(e.x - x0) > 10, `it rushed on after the hit (moved ${(e.x - x0).toFixed(0)} px)`);
});

test('hound: after a stun it attacks again, with a fresh crouch', () => {
  const { s, e } = start('ZD1', 36);
  inPhase(s, e, PH.crouch);
  e.stunT = 0.6; // a Hook-drop stun (landed hits no longer stun the poised hound)
  safe(s);
  let n = 0;
  while (e.stunT > 0 && n++ < 200) s.step(1);
  safe(s);
  inPhase(s, e, PH.crouch, 1500, () => safe(s));
  const len = stayLength(s, e, PH.crouch, 400, () => safe(s));
  assert.ok(Math.abs(secs(len) - 0.55) < 0.06, `the new crouch lasted ${secs(len).toFixed(3)} s`);
  assert.equal(e.state, PH.rush);
});

test('hound: the Hook reeling it calls the attack off and it never hurts while grabbed', () => {
  for (const phase of [PH.crouch, PH.rush]) {
    const { s, e } = start('ZD1', 36);
    inPhase(s, e, phase);
    const hp = s.run.hp, x0 = e.x;
    e.grabbed = true; // what js/weapons/hook.js does when the chain catches a foe
    for (let i = 0; i < 40; i++) {
      s.step(1);
      assert.equal(foeHurts(e), false, `a grabbed hound never hurts (${phase}, step ${i})`);
      assert.notEqual(e.state, PH.rush, `a grabbed hound does not rush (${phase}, step ${i})`);
      assert.notEqual(e.state, PH.crouch, `a grabbed hound does not crouch (${phase}, step ${i})`);
    }
    assert.equal(s.run.hp, hp, `no damage while it is grabbed (${phase})`);
    assert.ok(Math.abs(e.x - x0) < 40, `only the hook moves it (${phase})`);
    // The Hook lets go and leaves it stunned (js/weapons/hook.js reelEnemy).
    e.grabbed = false; e.stunT = 0.6;
    for (let i = 0; i < 72 + 60; i++) {
      s.step(1);
      assert.notEqual(e.state, PH.rush, `no rush right after the release (${phase}, step ${i})`);
      assert.equal(foeHurts(e), false);
    }
    assert.equal(s.run.hp, hp);
  }
});

test('hound: a real Hook shot catches it mid-crouch and the crouch is called off', () => {
  const { s, e } = start('ZD1', 36, { grant: { hook: true } });
  inPhase(s, e, PH.crouch);
  const hp = s.run.hp;
  s.aim(mid(e).x - mid(s.p).x, mid(e).y - mid(s.p).y);
  s.input.tap('release');
  reach(s, () => e.grabbed, 60, 'the hook catches the hound');
  s.step(1);
  assert.notEqual(e.state, PH.crouch, 'the crouch is called off');
  assert.equal(foeHurts(e), false);
  reach(s, () => !e.grabbed, 600, 'the hook lets go', () => assert.equal(foeHurts(e), false));
  for (let i = 0; i < 600 && e.stunT > 0; i++) s.step(1);
  for (let i = 0; i < 60; i++) { s.step(1); assert.notEqual(e.state, PH.rush, 'a new rush needs a new crouch'); }
  assert.equal(s.run.hp, hp);
});

// --- combat ------------------------------------------------------------------------------------
test('hound: four gun hits kill it; a sword slash does 1 damage (4 HP); a dead one is harmless', () => {
  const g = start('ZD1', 4);
  for (let i = 0; i < 3; i++) damageEnemy(g.s.world, g.e, 1, 'pistol');
  assert.equal(g.e.dead, false);
  assert.equal(g.e.hp, 1);
  damageEnemy(g.s.world, g.e, 1, 'pistol');
  assert.equal(g.e.dead, true);
  assert.equal(foeHurts(g.e), false);

  const w = start('ZD1', 4);
  assert.equal(w.e.hp, 4);
  damageEnemy(w.s.world, w.e, 1, 'sword');
  assert.equal(w.e.dead, false, 'the Works sword rule: only fodder (<= 2 HP) dies in one slash');
  assert.equal(w.e.hp, 3, 'a sword slash does normal damage to the hound');

  // A hound killed in the middle of its rush leaves nothing behind that can hurt.
  const m = start('ZD1', 36);
  inPhase(m.s, m.e, PH.rush);
  const hp = m.s.run.hp;
  for (let i = 0; i < 4; i++) damageEnemy(m.s.world, m.e, 1, 'sword');
  assert.equal(m.e.dead, true);
  m.s.step(60);
  assert.equal(foeHurts(m.e), false);
  assert.equal(m.s.run.hp, hp);
});

// Poise: a real shot damages the crouching hound but does not interrupt the telegraph;
// the crouch completes (dodge the rush, or Hook it).
test('hound: a real pistol shot hurts it but does not interrupt its crouch (poise)', () => {
  const { s, e } = start('ZD1', 36, { grant: { guns: ['pistol'] } });
  inPhase(s, e, PH.crouch);
  assert.equal(e.hp, 4);
  s.aim(mid(e).x - mid(s.p).x, mid(e).y - mid(s.p).y);
  s.input.tap('fire');
  reach(s, () => e.hp < 4, 90, 'the bullet hits the hound');
  assert.equal(e.hp, 4 - PISTOL.damage, 'a gun does normal damage');
  assert.ok(!(e.stunT > 0), 'no hit-stun: the 4 HP hound has poise');
  s.step(1);
  assert.equal(e.state, PH.crouch, 'the crouch continues after the shot');
  assert.equal(foeHurts(e), false);
});

test('hound: a real sword slash on the hound in its recovery hurts it for 1 and does not kill it', () => {
  const { s, e } = start('ZD1', 36);
  for (let i = 0; i < 1500 && e.state !== PH.recover; i++) { safe(s); s.step(1); }
  assert.equal(e.state, PH.recover);
  safe(s);
  const c = mid(e);
  s.place(c.x - e.w / 2 - 12, FEET); s.p.grounded = false; s.step(2); // beside it on the floor, cutting toward it
  const pc = mid(s.p), c2 = mid(e);
  s.aim(c2.x - pc.x, c2.y - pc.y);
  s.input.tap('sword');
  for (let i = 0; i < 20 && e.hp === 4; i++) { safe(s); s.step(1); }
  assert.equal(e.dead, false, 'the slash did not kill the 4 HP hound');
  assert.equal(e.hp, 3, 'the slash did normal damage');
});

// --- repeatability -----------------------------------------------------------------------------
test('hound: deterministic. The same play gives the same phases and positions twice', () => {
  const run = () => {
    const { s, e } = start('ZD1', 36);
    const t = [];
    for (let i = 0; i < 900; i++) { s.step(1); t.push([e.state, e.x.toFixed(3), e.dir, s.run.hp]); }
    return JSON.stringify(t);
  };
  const a = run(), b = run();
  assert.equal(a, b);
  assert.ok(a.includes('"rush"'), 'the run did contain an attack');
});
