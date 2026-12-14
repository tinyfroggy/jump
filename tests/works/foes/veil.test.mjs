// The Veil Saint (wk_veil, glyph z): a tall aerial foe, 22x32, 5 HP, placed in A5.
//
//   watch  out of sight it only hangs near its home.        (harmless)
//   stalk  in sight it follows and hovers over the player.  (harmless)
//   mark   a 0.65 s telegraph. It FIXES targetX/targetY from the player's position and motion at that
//          moment and never retargets, so the player can step out of the way.   (harmless)
//   dive   a short straight flight through that fixed point, stopped by the first rock. The ONLY
//          phase whose contact hurts.
//   spent  hangs slack, harmless and open, about 0.9 s, then goes back to stalking.
//
// Everything runs through the real Works sim (worksSim) in small flat rooms made here, plus the real
// room A5. The tests read the foe's phase (e.state) and its fixed target (e.targetX, e.targetY): the
// names are the foe's own and are listed in PH below. Timings are checked with a tolerance, never to
// the frame, and nothing here loops without a bound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_veil';
const PH = { watch: 'watch', stalk: 'stalk', mark: 'mark', dive: 'dive', spent: 'spent' };

// The foe wanders a little by its animation clock (Math.random); fix it so runs repeat.
{ let seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// --- test rooms (ids start with Z: not in the room order, never saved) ----------------------------
// ZV1 an open hall (floor row 16): the Saint hangs at col 30, row 10; rest of the hall is open.
// ZV2 the same hall split by a full-height wall at col 21: the Saint (col 23) is shut in on the right.
// ZV3 the hall closed on the right by a wall at col 36 (x 576..592): a dive to the right meets it.
const W = 60, H = 17;
function hall(extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P';
  extra(g);
  return g.map(r => r.join(''));
}
const wall = (c) => (g) => { for (let r = 1; r <= 15; r++) g[r][c] = '#'; };
const rooms = {
  ZV1: hall(g => { g[10][30] = 'z'; }),
  ZV2: hall(g => { wall(21)(g); g[10][23] = 'z'; }),
  ZV3: hall(g => { wall(36)(g); g[10][32] = 'z'; }),
};
let cell = 80;
for (const [id, map] of Object.entries(rooms)) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map };
  RECTS[id] = [[cell, 40, 2, 1]];
  cell += 3;
}

// --- helpers -----------------------------------------------------------------------------------
const veilOf = s => s.world.enemies.find(e => e.kind === KIND);
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const secs = n => n * STEP;
// The sim in a room with the player standing on the floor at `playerCol`, unhurt and not protected.
function start(room, playerCol) {
  const s = worksSim(room);
  s.idle();
  const e = veilOf(s);
  assert.ok(e, `${room} has a Veil Saint`);
  s.at(playerCol);
  s.p.iframeT = 0; s.p.invulnT = 0;
  return { s, e };
}
// Steps until the pred holds (checked before each step, at most `max`); fails with `what` otherwise.
function reach(s, pred, max, what, each) {
  const n = s.until(pred, max, each);
  assert.ok(n >= 0, `never reached: ${what}`);
  return n;
}
const inPhase = (s, e, phase, max = 1500) => reach(s, () => e.state === phase, max, `phase ${phase} (state is ${e.state})`);
// Counts the steps the foe stays in `phase` from now on (call when it has just entered it).
function stayLength(s, e, phase, max = 400) {
  let n = 0;
  while (e.state === phase && n < max) { s.step(1); n++; }
  assert.ok(n < max, `${phase} never ended`);
  return n;
}
const safe = s => { s.p.invulnT = 999; };

// --- what it is and where it lives -----------------------------------------------------------------
test('veil: glyph z, 22x32, 5 HP, an air foe', () => {
  assert.equal(FOE_OF.z, KIND);
  assert.ok(AIR_FOES.has('z'), 'z is placed in the air, not on the floor');
  const def = enemyKindDef(KIND);
  assert.ok(def, 'registered enemy kind');
  assert.equal(def.w, 22);
  assert.equal(def.h, 32);
  assert.equal(def.hp, 5);
  const { e } = start('ZV2', 19);
  assert.equal(e.w, 22);
  assert.equal(e.h, 32);
  assert.equal(e.hp, 5);
  assert.equal(e.state, PH.watch, 'it starts out watching');
});

test('veil: A5 Proving Lane has a Veil Saint, hanging in open air', () => {
  assert.ok(ROOMS.A5.map.some(row => row.includes('z')), 'the A5 map has a z');
  const s = worksSim('A5');
  s.idle();
  const veils = s.world.enemies.filter(e => e.kind === KIND);
  assert.ok(veils.length >= 1, 'A5 spawns at least one Veil Saint');
  for (const e of veils) {
    assert.equal(e.hp, 5);
    assert.equal(e.dead, false);
    assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'it does not start inside rock');
  }
});

// --- watch and stalk ---------------------------------------------------------------------------
test('veil: out of sight it only watches; in sight it stalks; when you leave it watches again', () => {
  const { s, e } = start('ZV2', 19); // player left of the wall, Saint right of it
  const home = mid(e), p0 = mid(s.p);
  assert.ok(Math.hypot(home.x - p0.x, home.y - p0.y) < 150, 'close enough to see you, were it not for the wall');
  const hp = s.run.hp;
  for (let i = 0; i < 360; i++) { // three seconds
    s.step(1);
    assert.equal(e.state, PH.watch, `still watching at step ${i}`);
    assert.equal(foeHurts(e), false);
  }
  assert.equal(s.run.hp, hp);
  const c = mid(e);
  assert.ok(Math.hypot(c.x - home.x, c.y - home.y) < 30, 'it stays near its home');
  assert.ok(e.y + e.h < FEET - 20, 'it hangs in the air, not on the floor');

  s.place(col(26), FEET); s.p.grounded = false; // into its half of the hall
  reach(s, () => e.state !== PH.watch, 60, 'it notices you');
  assert.equal(e.state, PH.stalk, 'seeing you it stalks first');

  s.place(col(19), FEET); s.p.grounded = false; // back behind the wall
  reach(s, () => e.state === PH.watch, 600, 'it loses you and goes back to watching', safe.bind(null, s));
  assert.equal(s.run.hp, hp);
});

// --- the whole attack, and what hurts ------------------------------------------------------------
test('veil: stalk, then a 0.65 s mark, then a dive that hurts, then a harmless spent hang', () => {
  const { s, e } = start('ZV1', 28);
  const hp0 = s.run.hp, rec = [];
  let sawSpent = false;
  for (let i = 0; i < 1200; i++) {
    s.step(1);
    rec.push({ state: e.state, hurts: foeHurts(e), hp: s.run.hp });
    if (e.state === PH.spent) sawSpent = true;
    else if (sawSpent) break;
  }
  const first = ph => rec.findIndex(r => r.state === ph);
  const i = { stalk: first(PH.stalk), mark: first(PH.mark), dive: first(PH.dive), spent: first(PH.spent) };
  for (const [k, v] of Object.entries(i)) assert.ok(v >= 0, `${k} happened`);
  assert.ok(i.stalk < i.mark && i.mark < i.dive && i.dive < i.spent, `phases in order: ${JSON.stringify(i)}`);
  assert.ok(!rec.slice(0, i.stalk).some(r => r.state !== PH.watch), 'only watching before it stalks');

  // Only the dive is dangerous.
  rec.forEach((r, k) => assert.equal(r.hurts, r.state === PH.dive, `step ${k}: ${r.state} hurts=${r.hurts}`));
  // The player standing still in its path IS hit, and only while it dives (the hit shows within a
  // step of the dive, depending on where in the frame contact is read).
  const lost = rec.map((r, k) => ({ k, r, was: k ? rec[k - 1].hp : hp0 })).filter(x => x.r.hp < x.was);
  assert.ok(lost.length >= 1, 'a stationary player is hit by the dive');
  for (const x of lost) {
    const prev = x.k ? rec[x.k - 1].state : null;
    assert.ok(x.r.state === PH.dive || prev === PH.dive, `damage only from the dive (state ${x.r.state}, before ${prev})`);
  }
  const diveSteps = rec.filter(r => r.state === PH.dive).length;
  assert.ok(secs(diveSteps) > 0 && secs(diveSteps) < 1, `the dive is short (${secs(diveSteps).toFixed(2)} s)`);
});

test('veil: the mark lasts about 0.65 s and fixes a target that the stationary player stands on', () => {
  const { s, e } = start('ZV1', 28);
  safe(s);
  inPhase(s, e, PH.mark);
  const pc = mid(s.p), t0 = { x: e.targetX, y: e.targetY };
  assert.ok(Number.isFinite(t0.x) && Number.isFinite(t0.y), 'a fixed target');
  assert.ok(Math.abs(t0.x - pc.x) < 14 && Math.abs(t0.y - pc.y) < 14, `target ${t0.x},${t0.y} is on the player ${pc.x},${pc.y}`);
  assert.equal(foeHurts(e), false, 'the mark is a warning, not a hit');
  const n = stayLength(s, e, PH.mark, 400);
  assert.ok(Math.abs(secs(n) - 0.65) < 0.05, `mark lasted ${secs(n).toFixed(3)} s`);
  assert.equal(e.state, PH.dive);
});

test('veil: the target leads a running player and never retargets, so the player can dodge it', () => {
  // The player paces between cols 26 and 34 under the Saint; at the moment of marking it is at full run.
  const { s, e } = start('ZV1', 22);
  s.input.hold('right');
  let marked = false;
  for (let i = 0; i < 1500 && !marked; i++) {
    const x = mid(s.p).x;
    if (x > col(34)) { s.input.release('right'); s.input.hold('left'); }
    if (x < col(26)) { s.input.release('left'); s.input.hold('right'); }
    safe(s);
    s.step(1);
    marked = e.state === PH.mark;
  }
  assert.ok(marked, 'it marked the pacing player');
  const pc = mid(s.p), vx = s.p.vx, dx = e.targetX - pc.x;
  assert.ok(Math.abs(vx) > 40, `the player was running (vx ${vx})`);
  assert.ok(Math.sign(dx) === Math.sign(vx) && Math.abs(dx) > 8, `target ${e.targetX} leads the runner at ${pc.x} (vx ${vx})`);
  assert.equal(s.world.level.isSolidAt(e.targetX, e.targetY), false, 'the target is not inside rock');
  const t0 = { x: e.targetX, y: e.targetY };
  // The player turns round: the fixed target stays where it was set.
  s.input.release('left'); s.input.release('right');
  s.input.hold(vx > 0 ? 'left' : 'right');
  for (let i = 0; i < 40 && e.state === PH.mark; i++) { safe(s); s.step(1); assert.deepEqual({ x: e.targetX, y: e.targetY }, t0, 'locked'); }
});

test('veil: a player who steps out of the marked spot is not hit, and the dive goes to the spot', () => {
  const { s, e } = start('ZV1', 28);
  safe(s);
  inPhase(s, e, PH.mark);
  const t0 = { x: e.targetX, y: e.targetY };
  // Dodge: out of the marked spot, to the far side of the Saint (an open hall, 14 tiles away).
  s.p.invulnT = 0; s.p.iframeT = 0;
  s.place(col(44), FEET); s.p.grounded = false;
  const hp = s.run.hp;
  while (e.state === PH.mark) { s.step(1); assert.deepEqual({ x: e.targetX, y: e.targetY }, t0, 'never retargets'); assert.ok(s.run.hp === hp); }
  assert.equal(e.state, PH.dive);
  const c0 = mid(e);
  s.step(8);
  const c1 = mid(e), d = { x: c1.x - c0.x, y: c1.y - c0.y }, g = { x: t0.x - c0.x, y: t0.y - c0.y };
  const cos = (d.x * g.x + d.y * g.y) / ((Math.hypot(d.x, d.y) * Math.hypot(g.x, g.y)) || 1);
  assert.ok(Math.hypot(d.x, d.y) > 1, 'it is diving');
  assert.ok(cos > 0.7, `it dives toward the marked spot, not toward the player (cos ${cos.toFixed(2)})`);
  inPhase(s, e, PH.spent, 300);
  const end = mid(e), pc = mid(s.p);
  assert.equal(s.run.hp, hp, 'the dodging player was not hurt');
  assert.ok(Math.hypot(end.x - t0.x, end.y - t0.y) < Math.hypot(end.x - pc.x, end.y - pc.y), 'it ended at the spot, not at the player');
});

// --- harmless phases ---------------------------------------------------------------------------
test('veil: touching it while it stalks, marks or hangs spent does not hurt', () => {
  for (const phase of [PH.stalk, PH.mark, PH.spent]) {
    const { s, e } = start('ZV1', 28);
    for (let i = 0; i < 1500 && e.state !== phase; i++) { safe(s); s.step(1); }
    assert.equal(e.state, phase, `reached ${phase}`);
    const hp = s.run.hp;
    s.p.invulnT = 0; s.p.iframeT = 0;
    const c = mid(e);
    for (let i = 0; i < 10; i++) {
      s.place(c.x, e.y + e.h - 2); s.p.grounded = false; // the player's body overlaps the foe's
      s.step(1);
    }
    assert.equal(e.state, phase, `still ${phase} after the contact`);
    assert.equal(foeHurts(e), false);
    assert.equal(s.run.hp, hp, `no damage from touching it while ${phase}`);
  }
});

// --- wall collision and the spent recovery ---------------------------------------------------------
test('veil: a dive stops flush at a wall, then it hangs spent about 0.9 s and goes back to stalking', () => {
  const { s, e } = start('ZV3', 30);
  const wallLeft = 36 * 16;
  safe(s);
  inPhase(s, e, PH.mark);
  // Fix a target far behind the wall (the player can not be marked there; the dive is the same code).
  e.targetX = wallLeft + 120; e.targetY = mid(e).y;
  inPhase(s, e, PH.dive, 200);
  let right = e.x + e.w, steps = 0;
  while (e.state === PH.dive && steps < 300) { safe(s); s.step(1); right = Math.max(right, e.x + e.w); steps++; }
  assert.equal(e.state, PH.spent, 'the wall ends the dive');
  assert.ok(steps > 0 && secs(steps) < 1, `short dive (${secs(steps).toFixed(2)} s)`);
  assert.ok(right <= wallLeft + 0.5, `never inside the wall (right edge ${right})`);
  assert.ok(right > wallLeft - 3, `it flew until the wall (right edge ${right})`);
  assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'it rests clear of rock');
  assert.equal(foeHurts(e), false);

  const n = stayLength(s, e, PH.spent);
  assert.ok(secs(n) > 0.8 && secs(n) < 1.1, `spent hang lasted ${secs(n).toFixed(2)} s`);
  assert.equal(e.state, PH.stalk, 'afterwards it stalks again');
  for (let i = 0; i < 60; i++) { // half a second: no instant second attack
    safe(s); s.step(1);
    assert.ok(e.state !== PH.mark && e.state !== PH.dive, `no second attack at once (${e.state})`);
  }
});

// --- stun and combat ---------------------------------------------------------------------------
// Poise (5 HP): a landed hit damages the Saint but never calls off its mark or dive, so the
// player must step out of the fixed dive line instead of shooting it out of the air. (This
// used to assert the hit called the attack off: that interrupt was the stun-lock worked
// around in tests/works/foes/enemy-combat.test.mjs.)
test('veil: hits do not call off its mark or its dive (poise)', () => {
  const a = start('ZV1', 28);
  inPhase(a.s, a.e, PH.mark);
  damageEnemy(a.s.world, a.e, 1, 'pistol');
  assert.equal(a.e.hp, 4);
  assert.ok(!(a.e.stunT > 0), 'no hit-stun: the 5 HP Saint has poise');
  inPhase(a.s, a.e, PH.dive, 200); // the mark completes into the dive anyway
  assert.equal(foeHurts(a.e), true, 'the dive still hurts');
  safe(a.s);

  const b = start('ZV1', 28);
  inPhase(b.s, b.e, PH.dive);
  damageEnemy(b.s.world, b.e, 1, 'pistol');
  assert.ok(!(b.e.stunT > 0), 'no hit-stun (poise)');
  b.s.step(1);
  assert.equal(b.e.state, PH.dive, 'still diving after the hit');
  assert.equal(foeHurts(b.e), true, 'a hit dive still hurts');
});

test('veil: five gun hits kill it; a sword slash does 1 damage (5 HP is no fodder); a dead one is harmless', () => {
  const g = start('ZV2', 19);
  for (let i = 0; i < 4; i++) damageEnemy(g.s.world, g.e, 1, 'pistol');
  assert.equal(g.e.dead, false);
  assert.equal(g.e.hp, 1);
  damageEnemy(g.s.world, g.e, 1, 'pistol');
  assert.equal(g.e.dead, true);
  assert.equal(foeHurts(g.e), false);

  const w = start('ZV2', 19);
  assert.equal(w.e.hp, 5);
  damageEnemy(w.s.world, w.e, 1, 'sword');
  assert.equal(w.e.dead, false, 'the Works sword rule: only fodder (<= 2 HP) dies in one slash');
  assert.equal(w.e.hp, 4, 'a sword slash does normal damage to the Veil Saint');
});

test('veil: a real sword slash on the spent Saint hurts it for 1 and does not kill it', () => {
  const { s, e } = start('ZV1', 28);
  for (let i = 0; i < 1500 && e.state !== PH.spent; i++) { safe(s); s.step(1); }
  assert.equal(e.state, PH.spent);
  safe(s);
  // Stand beside it on the floor and cut toward it.
  const c = mid(e);
  s.place(c.x - 18, FEET); s.p.grounded = false; s.step(2);
  const pc = mid(s.p), c2 = mid(e);
  s.aim(c2.x - pc.x, c2.y - pc.y);
  s.input.tap('sword');
  for (let i = 0; i < 20 && e.hp === 5; i++) { safe(s); s.step(1); }
  assert.equal(e.dead, false, 'the slash did not kill the 5 HP Saint');
  assert.equal(e.hp, 4, 'the slash did normal damage');
});
