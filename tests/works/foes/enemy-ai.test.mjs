// Enemy AI upgrade (feat/smart-enemy-ai): foes must never feel "dumb" — freezing dead at a
// ledge staring at an unreachable player, ignoring an on-screen player until point-blank, or
// hanging motionless in midair. Ground foes now patrol/prowl their platform (turning at ledges,
// walls and floor hazards) while the player is visible but unreachable, ranged heavies fire
// their telegraphed attacks across gaps, and aerial foes sweep around home when idle and
// engage as soon as the player is in sight. Ambush identities (Mimic, Hanged, Carrier) are
// untouched elsewhere; here we pin the new movement/pressure contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { createEnemy, pushEnemy } from '../../../js/entities/enemy.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

const W = 60, H = 17, TILE = 16;
let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

function hall(glyph, colAt, rowAt, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P';
  g[rowAt][colAt] = glyph;
  extra(g);
  return g.map(r => r.join(''));
}
const pit = (a, b) => g => { for (let c = a; c <= b; c++) g[16][c] = '.'; };
const spikes = (a, b) => g => { for (let c = a; c <= b; c++) g[15][c] = '^'; };
// Two levels: an upper floor (row9, pit shaft cols24-33) and a lower floor (row16).
// The hound stands on the upper floor; the player starts below-right, seen across the shaft.
// The drop is 7 tiles — beyond the hound's nav profile (6) — so it patrols above here;
// the droppable case is pinned in its own room below (ZAI10).
function twoLevel() {
  const g = [];
  for (let r = 0; r < H; r++) {
    const row = Array(W).fill(r === 0 || r === H - 1 ? '#' : '.');
    if (r > 0 && r < H - 1) { row[0] = '#'; row[W - 1] = '#'; }
    g.push(row);
  }
  for (let c = 0; c < W; c++) if (c < 24 || c > 33) g[9][c] = '#'; // upper floor with the shaft
  g[8][23] = 'd'; // at the shaft lip, so the diagonal sightline to the player below clears the corner
  g[15][32] = 'P';
  return g.map(r => r.join(''));
}

const roomWall = (c, r0, r1) => g => { for (let r = r0; r <= r1; r++) g[r][c] = '#'; };
const rooms = {
  // Bell Hound on a floor ending at a WIDE pit (cols34-39, x544): too wide to leap
  // (nav profile gap 4 tiles), so it patrols. The leapable narrow pit is ZAI8 below.
  ZAI1: hall('d', 28, 15, pit(34, 39)),
  // Bell Hound on an upper floor (top y192): player on the lower floor, seen across the shaft.
  ZAI2: twoLevel(),
  // Ranged heavies on the near side of the same pit, player across it in gap range.
  ZAI3: hall('x', 28, 15, pit(34, 37)), // Censer Warden
  ZAI4: hall('R', 28, 15, pit(34, 37)), // Ink Reaver
  ZAI5: hall('B', 28, 15, pit(34, 37)), // Kiln Beetle
  // Aerial idles in an open hall.
  ZAI6T: hall('t', 24, 8), // Tracker (drifter)
  ZAI6F: hall('f', 24, 8), // Flayer
  ZAI6Z: hall('z', 24, 8), // Veil Saint
  // Floor spikes between foe and player: patrols must turn at the hazard, never enter it.
  ZAI7H: hall('d', 24, 15, spikes(30, 33)),
  ZAI7C: hall('x', 24, 15, spikes(30, 33)),
  // --- platform nav graph rooms (js/entities/ai.js) ---
  // Narrow safe pit (cols34-36): the hound leaps it and engages on the far side.
  ZAI8: hall('d', 28, 15, pit(34, 36)),
  // Raised block (cols30-36, rows13-15; top y208, 3 tiles up): the hound jumps up it.
  ZAI9: hall('d', 20, 15, g => { for (let c = 30; c <= 36; c++) for (let r = 13; r <= 15; r++) g[r][c] = '#'; }),
  // One-way plank platform (row13, cols8-27; top y208) over the lower floor (row16):
  // the hound drops 3 tiles off its east edge (sightlines pass the plank, not stone).
  ZAI10: hall('d', 20, 12, g => { for (let c = 8; c <= 27; c++) g[13][c] = '='; }),
  // Spikes col32-35 on the floor: the nav graph offers no leap over a hazard span.
  ZAI11: hall('d', 24, 15, spikes(32, 35)),
  // Three trackers left of a wall (col30, rows1-8) whose foot gap (rows9+) is open and
  // in sight under the wall: context steering must slide them around the wall end.
  ZAI12: hall('t', 24, 5, g => { roomWall(30, 1, 8)(g); g[7][24] = 't'; g[9][24] = 't'; }),
  // Three trackers stacked in one column: separation must spread them out, never stacked.
  ZAI13: hall('t', 24, 6, g => { g[8][24] = 't'; g[10][24] = 't'; }),
  // Tracker right of a full wall, player spawn left of it: alert-memory room.
  ZAI14: hall('t', 36, 8, roomWall(30, 1, 15)),
  // --- hunter rooms (feat/hunter-ai-salvager-hound) ---
  // Salvager on a flat floor: the player spawn (col 4) is out of its sight; tests place her in range.
  ZAI15: hall('c', 40, 15),
  // Salvager below a 2-tile stone block (cols32-38, rows14-15; top y224): it must step up after her.
  ZAI16: hall('c', 26, 15, g => { for (let c = 32; c <= 38; c++) for (let r = 14; r <= 15; r++) g[r][c] = '#'; }),
  // Salvager with floor spikes (cols30-33) between it and a far player: it must never enter them.
  ZAI17: hall('c', 24, 15, spikes(30, 33)),
  // Bell Hound far east on a flat floor: whole-screen sight tests (player spawn is beyond sight).
  ZAI18: hall('d', 44, 15),
  // Solid floor flowing into a one-way plank run at the same height (cols14-17): touching segments.
  ZAI19: hall('d', 8, 15, g => { for (let c = 14; c <= 17; c++) g[16][c] = '='; }),
  // Salvager standing on a one-way plank ledge (row 12, cols 18-34) above the floor (B5's lower foe).
  ZAI20: hall('c', 26, 11, g => { for (let c = 18; c <= 34; c++) g[12][c] = '='; }),
  // QA W2-2 (B5): a short plank (row 12, cols 21-30, west edge x336) over a bottomless pit
  // (row 16 open cols18-34). The player stands on a higher plank to the west (row 9,
  // cols 14-19): the salvager lunges west at her and the plank ends mid-lunge.
  ZAI21: hall('c', 26, 11, g => {
    for (let c = 21; c <= 30; c++) g[12][c] = '=';
    for (let c = 14; c <= 19; c++) g[9][c] = '=';
    for (let c = 18; c <= 34; c++) g[16][c] = '.';
  }),
  // Piston (charger) standing on a long one-way plank (row 12, cols 10-45).
  ZAI22: hall('p', 30, 11, g => { for (let c = 10; c <= 45; c++) g[12][c] = '='; }),
  // QA W4-1: a WIDE hazard strip in shipped form — slag row 15 over solid row 16 (as in A8/B14),
  // cols 25-40, and the same strip as floor spikes. Tests place ground foes INSIDE the strip.
  ZAI23: hall('c', 10, 15, g => { for (let c = 25; c <= 40; c++) g[15][c] = '~'; }),
  ZAI24: hall('c', 10, 15, g => { for (let c = 25; c <= 40; c++) g[15][c] = '^'; }),
};
let cell = 3000;
for (const [id, map] of Object.entries(rooms)) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
}
const PIT_LEFT = 34 * TILE; // 544
const SPIKE_LEFT = 30 * TILE; // 480

const foeOf = (s, kind) => { const e = s.world.enemies.find(x => x.kind === kind); assert.ok(e, `has a ${kind}`); return e; };
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const hostilesOf = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
// Holds the (invulnerable) player in place one sim step at a time; returns the per-step trace.
function trace(s, e, steps, hold) {
  const out = [];
  let minX = e.x, maxX = e.x, longestStill = 0, still = 0;
  for (let i = 0; i < steps; i++) {
    if (hold) hold(i);
    s.p.invulnT = 999;
    s.step(1);
    minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x);
    if (Math.abs(e.vx) <= 0.01 && (e.state === 'stalk' || e.state === 'watch' || e.state === 'scuttle' || e.state === 'drift')) {
      still++; longestStill = Math.max(longestStill, still);
    } else still = 0;
    out.push({ state: e.state, x: e.x, y: e.y, vx: e.vx });
  }
  return { out, minX, maxX, span: maxX - minX, longestStill };
}
// Direction reversals from samples taken every 15 steps (deadband 1 px).
function reversals(out) {
  let n = 0, prev = 0, lastX = out[0].x;
  for (let i = 15; i < out.length; i += 15) {
    const d = Math.sign(out[i].x - lastX);
    lastX = out[i].x;
    if (d !== 0) { if (prev !== 0 && d !== prev) n++; prev = d; }
  }
  return n;
}

test('hound: across a WIDE pit it patrols its platform and turns at the edge — never frozen at the ledge', () => {
  reseed();
  const s = worksSim('ZAI1'); s.idle();
  const e = foeOf(s, 'wk_hound');
  s.at(40); // far side of the wide pit (out of leap profile), same floor
  const { out, span, longestStill } = trace(s, e, 1500);
  assert.ok(out.some(t => t.state === 'stalk'), 'it noticed the player across the pit');
  assert.ok(!out.some(t => t.state === 'rush'), 'no suicidal rush across the gap');
  assert.ok(span > 80, `it actively patrols the platform (span ${span.toFixed(0)} px)`);
  assert.ok(reversals(out) >= 2, `it reverses at the edges (${reversals(out)} reversals)`);
  assert.ok(longestStill < 60, `never stuck frozen in stalk/watch (longest still ${longestStill} steps)`);
  for (const t of out) {
    assert.ok(t.x + e.w <= PIT_LEFT + 0.5, 'never over the pit');
    assert.equal(t.y + e.h, FEET, 'always on its floor');
  }
  assert.equal(e.dead, false);
  // The exact owner bug: once at the edge, it turns away instead of standing there staring.
  const edgeAt = out.findIndex(t => t.x + e.w > PIT_LEFT - 24);
  assert.ok(edgeAt >= 0, 'it came up to the ledge');
  const after = out.slice(edgeAt, edgeAt + 360);
  assert.ok(Math.min(...after.map(t => t.x)) < out[edgeAt].x - 30, 'within 3 s of the edge it walked away from it');
});

test('hound: player below on a lower floor — it patrols the upper floor, then snaps into a crouch when she steps up', () => {
  reseed();
  const s = worksSim('ZAI2'); s.idle();
  const e = foeOf(s, 'wk_hound');
  const UPPER_TOP = 9 * TILE; // 144
  assert.equal(e.y + e.h, UPPER_TOP, 'the hound starts on the upper floor');
  const { out, span, minX, maxX } = trace(s, e, 1200); // the player spawn (lower floor, across the shaft) stays put
  assert.ok(span > 80, `it patrols the upper floor while she is below (span ${span.toFixed(0)} px)`);
  assert.ok(maxX + e.w > 24 * TILE - 24, 'it comes up to the shaft edge (east bound)');
  assert.ok(minX < 250, 'it walks the long way west across its floor (west bound) — turning at the edges');
  assert.ok(!out.some(t => t.state === 'rush' || t.state === 'crouch'), 'no attack at the unreachable player below');
  for (const t of out) assert.equal(t.y + e.h, UPPER_TOP, 'never leaves the upper floor');
  assert.equal(e.dead, false);

  // She steps up onto the upper floor: reachable level now — it must engage promptly.
  s.place(col(16), UPPER_TOP); s.p.grounded = false;
  let engaged = false;
  for (let i = 0; i < 900 && !engaged; i++) {
    s.p.invulnT = 999;
    s.step(1);
    engaged = e.state === 'crouch' || e.state === 'rush';
  }
  assert.ok(engaged, `it crouches/rushes once she is on reachable elevation (state ${e.state})`);
});

for (const [roomId, kind, tele, atk, label] of [
  ['ZAI3', 'wk_censer', 'windup', 'swing', 'Censer Warden ember orbs'],
  ['ZAI4', 'wk_reaver', 'poise', 'cleave', 'Ink Reaver crescent waves'],
  ['ZAI5', 'wk_kiln', 'stoker', 'erupt', 'Kiln Beetle slag bombs'],
]) {
  test(`${kind}: across a gap it patrols and fires its telegraphed attack — never frozen at the ledge`, () => {
    reseed();
    const s = worksSim(roomId); s.idle();
    const e = foeOf(s, kind);
    s.at(38); // across the pit, in gap range but out of walk-to range
    const fired = new Set();
    const states = new Set();
    let minX = e.x, maxX = e.x;
    for (let i = 0; i < 1200; i++) {
      s.p.invulnT = 999;
      s.step(1);
      states.add(e.state);
      minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x);
      for (const o of hostilesOf(s, e)) fired.add(o);
      assert.ok(e.x + e.w <= PIT_LEFT + 0.5, `never over the pit (step ${i})`);
      assert.equal(e.dead, false);
    }
    assert.ok(states.has(tele), `telegraph ${tele} happened`);
    assert.ok(states.has(atk), `attack ${atk} happened across the gap`);
    const shots = [...fired].filter(o => o.vx > 0);
    assert.ok(shots.length >= 2, `${label} fired across the gap (${shots.length} hostiles toward the player)`);
    assert.ok(maxX - minX > 40, `it patrols between attacks instead of freezing (span ${(maxX - minX).toFixed(0)} px)`);
  });
}

test('tracker: idle it patrol-drifts around home; in sight it engages promptly', () => {
  reseed();
  const s = worksSim('ZAI6T'); s.idle();
  const e = foeOf(s, 'wk_tracker');
  const home = mid(e);
  let maxHome = 0, at120 = null, at360 = null;
  for (let i = 0; i < 600; i++) {
    s.p.invulnT = 999;
    s.step(1);
    maxHome = Math.max(maxHome, Math.hypot(mid(e).x - home.x, mid(e).y - home.y));
    if (i === 120) at120 = mid(e);
    if (i === 360) at360 = mid(e);
  }
  assert.ok(maxHome > 16, `idle patrol drift moves it well off home (max ${maxHome.toFixed(0)} px)`);
  assert.ok(Math.hypot(at360.x - at120.x, at360.y - at120.y) > 10, 'it keeps moving while idle, not hanging frozen');
  assert.ok(maxHome < 70, 'patrol stays around home (inside its leash)');
  // Engage: step into sight range and it closes in.
  s.place(col(28), FEET); s.p.grounded = false;
  const d0 = Math.hypot(mid(e).x - mid(s.p).x, mid(e).y - mid(s.p).y);
  let dMin = d0;
  for (let i = 0; i < 300; i++) { s.p.invulnT = 999; s.step(1); dMin = Math.min(dMin, Math.hypot(mid(e).x - mid(s.p).x, mid(e).y - mid(s.p).y)); }
  assert.ok(dMin < d0 - 30, `it promptly chases when sighted (${d0.toFixed(0)} -> ${dMin.toFixed(0)} px)`);
});

test('flayer: idle it patrol-sweeps around home; in sight it closes and stares', () => {
  reseed();
  const s = worksSim('ZAI6F'); s.idle();
  const e = foeOf(s, 'wk_flayer');
  const home = mid(e);
  let maxHome = 0, at120 = null, at360 = null;
  for (let i = 0; i < 600; i++) {
    s.p.invulnT = 999;
    s.step(1);
    maxHome = Math.max(maxHome, Math.hypot(mid(e).x - home.x, mid(e).y - home.y));
    if (i === 120) at120 = mid(e);
    if (i === 360) at360 = mid(e);
  }
  assert.ok(maxHome > 16, `idle patrol sweep moves it well off home (max ${maxHome.toFixed(0)} px)`);
  assert.ok(Math.hypot(at360.x - at120.x, at360.y - at120.y) > 10, 'it keeps moving while idle');
  assert.ok(maxHome < 80, 'patrol stays around home');
  s.place(col(30), FEET); s.p.grounded = false;
  let stared = false;
  for (let i = 0; i < 900 && !stared; i++) { s.p.invulnT = 999; s.step(1); stared = e.state === 'stare'; }
  assert.ok(stared, 'in sight it closes in and starts its stare telegraph');
});

test('veil: idle it sweeps around home; in sight it stalks promptly', () => {
  reseed();
  const s = worksSim('ZAI6Z'); s.idle();
  const e = foeOf(s, 'wk_veil');
  const home = mid(e);
  let maxHome = 0, at120 = null, at360 = null;
  for (let i = 0; i < 600; i++) {
    s.p.invulnT = 999;
    s.step(1);
    maxHome = Math.max(maxHome, Math.hypot(mid(e).x - home.x, mid(e).y - home.y));
    if (i === 120) at120 = mid(e);
    if (i === 360) at360 = mid(e);
    assert.equal(e.state, 'watch', 'still only watching with the player far away');
  }
  assert.ok(maxHome > 10, `idle sweep moves it off home (max ${maxHome.toFixed(0)} px)`);
  assert.ok(Math.hypot(at360.x - at120.x, at360.y - at120.y) > 8, 'it keeps drifting while idle');
  assert.ok(maxHome < 30, 'sweep stays near home');
  s.place(col(27), FEET); s.p.grounded = false;
  let stalked = false;
  for (let i = 0; i < 120 && !stalked; i++) { s.p.invulnT = 999; s.step(1); stalked = e.state === 'stalk'; }
  assert.ok(stalked, 'in sight it stalks within a second');
});

test('hazards: the hound turns at floor spikes instead of walking into them', () => {
  reseed();
  const s = worksSim('ZAI7H'); s.idle();
  const e = foeOf(s, 'wk_hound');
  s.at(40); // across the spikes
  const { out, span } = trace(s, e, 1200);
  assert.ok(span > 40, `it patrols its side of the spikes (span ${span.toFixed(0)} px)`);
  assert.ok(reversals(out) >= 1, 'it turns at the hazard instead of freezing or charging in');
  for (const t of out) {
    assert.ok(t.x + e.w <= SPIKE_LEFT + 4, 'never enters the spike tiles');
    assert.equal(t.y + e.h, FEET, 'stays on the floor');
  }
  assert.equal(e.dead, false);
});

test('hazards: the Censer Warden turns at spikes and lobs ember orbs over them', () => {
  reseed();
  const s = worksSim('ZAI7C'); s.idle();
  const e = foeOf(s, 'wk_censer');
  s.at(34); // just past the spikes, in gap range
  const fired = new Set();
  let minX = e.x, maxX = e.x;
  for (let i = 0; i < 1200; i++) {
    s.p.invulnT = 999;
    s.step(1);
    minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x);
    for (const o of hostilesOf(s, e)) fired.add(o);
    assert.ok(e.x + e.w <= SPIKE_LEFT + 4, `never enters the spike tiles (right edge ${e.x + e.w})`);
    assert.equal(e.dead, false);
  }
  assert.ok(maxX - minX > 30, `it patrols its side of the spikes (span ${(maxX - minX).toFixed(0)} px)`);
  assert.ok([...fired].some(o => o.vx > 0), 'it fires ember orbs over the spikes instead of freezing');
});

// --- shared AI engine (js/entities/ai.js): platform nav, steering, utility, tokens ----------
import {
  getPlatformNav, nextNavStep, computeArcVelocity,
  steerAerial, claimAttackToken, releaseAttackToken, attackTokenCount, hasAttackToken,
  updatePerception, leadTarget, scoreAction, pickUtilityAction, recordUtilityAction, utilityContext,
} from '../../../js/entities/ai.js';

test('ai nav graph: segments break at hazards and spikes offer no leap edge', () => {
  reseed();
  const s = worksSim('ZAI11'); s.idle();
  const e = foeOf(s, 'wk_hound');
  const nav = getPlatformNav(s.world.level);
  assert.ok(nav.segments.length > 2, 'the room scanned into ledges');
  // No segment spans the spike columns (32..35) on this floor.
  const floorSegs = nav.segments.filter(sg => sg.topY === FEET);
  for (const sg of floorSegs) {
    assert.ok(sg.x1 <= 32 * TILE + 1 || sg.x0 >= 36 * TILE - 1, `no walkable segment over the spikes (${sg.x0}..${sg.x1})`);
  }
  // From the hound's ledge toward a player past the spikes: no route (hazard span).
  s.at(42);
  const step = nextNavStep(nav, e, col(42), FEET, { upTiles: 3, gapTiles: 4, dropTiles: 6, homeX: e.homeX, territory: 300 });
  assert.equal(step, null, 'no nav route across spikes — patrol is the correct behaviour');
});

test('ai nav: the Bell Hound LEAPS a narrow safe pit and engages on the far side', () => {
  reseed();
  const s = worksSim('ZAI8'); s.idle();
  const e = foeOf(s, 'wk_hound');
  s.at(42); // far side of the 3-tile pit (cols34-36), grounded
  const { out } = trace(s, e, 1500);
  const overPit = out.filter(t => t.x + e.w > 34 * TILE && t.x < 37 * TILE);
  assert.ok(overPit.length > 0, 'it crossed over the pit span');
  assert.ok(overPit.some(t => t.y + e.h < FEET - 2), 'it crossed AIRBORNE (a real leap, not a walk)');
  for (const t of overPit) assert.ok(t.y + e.h <= FEET + 0.5, 'never below floor level over the pit (never falls in)');
  assert.ok(out.some(t => t.x >= 37 * TILE && t.y + e.h === FEET), 'it landed standing on the far side');
  assert.ok(out.some(t => t.state === 'crouch' || t.state === 'rush'), 'it engages on the far side (crouch/rush)');
  assert.equal(e.dead, false);
});

test('ai nav: the Bell Hound JUMPS UP onto a higher ledge to reach the player', () => {
  reseed();
  const s = worksSim('ZAI9'); s.idle();
  const e = foeOf(s, 'wk_hound');
  s.place(col(31), 13 * TILE); s.p.grounded = false; s.step(2); // on top of the block (top y208)
  const { out } = trace(s, e, 1500);
  assert.ok(out.some(t => t.y + e.h === 13 * TILE), 'it climbed onto the block top (feet y208)');
  assert.ok(out.some(t => t.y + e.h < FEET && t.y + e.h > 13 * TILE), 'it rose through the air between floor and ledge');
  assert.ok(out.some(t => t.state === 'crouch' || t.state === 'rush'), 'it engages from the ledge');
  assert.equal(e.dead, false);
});

test('ai nav: the Bell Hound DROPS DOWN off its ledge to pursue below', () => {
  reseed();
  const s = worksSim('ZAI10'); s.idle();
  const e = foeOf(s, 'wk_hound');
  assert.equal(e.y + e.h, 13 * TILE, 'starts on the raised platform');
  s.at(32); // lower floor, east of the platform edge
  const { out } = trace(s, e, 1500);
  assert.ok(out.some(t => t.y + e.h === FEET), 'it dropped to the lower floor and stands there');
  assert.ok(out.some(t => t.y + e.h > 13 * TILE && t.y + e.h < FEET), 'it fell through the space between the ledges');
  assert.ok(out.some(t => t.state === 'crouch' || t.state === 'rush'), 'it engages below');
  assert.equal(e.dead, false);
});

test('ai nav: never jumps onto spiked tiles — it patrols its side of the spikes instead', () => {
  reseed();
  const s = worksSim('ZAI11'); s.idle();
  const e = foeOf(s, 'wk_hound');
  s.at(40); // past the spikes (cols32-35), grounded, in sight across them
  const { out, span } = trace(s, e, 1200);
  assert.ok(span > 40, `it patrols its side (span ${span.toFixed(0)} px)`);
  for (const t of out) {
    assert.ok(t.x + e.w <= 32 * TILE + 4, 'never enters or leaps over the spike tiles');
    assert.equal(t.y + e.h, FEET, 'never leaves the floor (no leap onto/over spikes)');
  }
  assert.equal(e.dead, false);
});

test('ai arc solver: step-ups and gap-leaps land on their targets', () => {
  const up = computeArcVelocity(459, 256, 490, 208);
  const tUp = (-up.vy + Math.sqrt(up.vy * up.vy + 2 * 900 * (208 - 256))) / 900;
  assert.ok(Math.abs(459 + up.vx * tUp - 490) < 14, `step-up arc lands near x490 (vx ${up.vx.toFixed(0)})`);
  assert.ok(up.vy < -200, 'step-up arc rises first');
  const gap = computeArcVelocity(523, 256, 602, 256);
  const tGap = (-gap.vy + Math.sqrt(gap.vy * gap.vy)) / 900;
  assert.ok(Math.abs(523 + gap.vx * tGap - 602) < 10, `gap arc lands near x602 (vx ${gap.vx.toFixed(0)})`);
});

test('ai steering: three trackers chase without stacking on one pixel', () => {
  reseed();
  const s = worksSim('ZAI13'); s.idle();
  const foes = s.world.enemies.filter(x => x.kind === 'wk_tracker');
  assert.equal(foes.length, 3);
  s.at(30); // player below-right in sight of all three
  let minPair = Infinity, minPairAfter = Infinity;
  for (let i = 0; i < 900; i++) {
    s.p.invulnT = 999;
    s.step(1);
    let m = Infinity;
    for (let a = 0; a < foes.length; a++) for (let b = a + 1; b < foes.length; b++) {
      m = Math.min(m, Math.hypot(mid(foes[a]).x - mid(foes[b]).x, mid(foes[a]).y - mid(foes[b]).y));
    }
    minPair = Math.min(minPair, m);
    if (i > 240) minPairAfter = Math.min(minPairAfter, m);
  }
  assert.ok(minPairAfter > 20, `once settled they keep real separation (min pair ${minPairAfter.toFixed(0)} px)`);
  assert.ok(minPair > 8, `never exactly stacked even at spawn convergence (min pair ${minPair.toFixed(0)} px)`);
});

test('ai steering: trackers slide around a wall end toward the player', () => {
  reseed();
  const s = worksSim('ZAI12'); s.idle();
  const foes = s.world.enemies.filter(x => x.kind === 'wk_tracker');
  assert.equal(foes.length, 3);
  s.at(34); // east of the wall (col30), seen under its foot (rows9+) within alert range
  let crossed = false;
  for (let i = 0; i < 1800 && !crossed; i++) {
    s.p.invulnT = 999;
    s.step(1);
    crossed = foes.some(e => mid(e).x > 30 * TILE); // centre past the wall plane (col30)
  }
  assert.ok(crossed, 'at least one tracker context-steered around the wall end to the player side');
});

test('ai steering (unit): a sibling ahead-right bends the course away from it', () => {
  reseed();
  const s = worksSim('ZAI13'); s.idle();
  const foes = s.world.enemies.filter(x => x.kind === 'wk_tracker');
  const [a, b] = foes;
  for (const o of foes) if (o !== a && o !== b) o.dead = true;
  const w = s.world;
  b.dead = true; // park the whole sky empty: solo flight is straight at the goal
  const solo = steerAerial(w, a, mid(a).x + 80, mid(a).y, { speed: 60 });
  assert.ok(Math.abs(solo.vy) < 2, `solo course is straight (vy ${solo.vy.toFixed(1)})`);
  b.dead = false;
  b.x = a.x + 26; b.y = a.y + 16; // ahead-right and close: separation must bend a up-left
  const pried = steerAerial(w, a, mid(a).x + 120, mid(a).y, { speed: 60 });
  assert.ok(pried.vy < solo.vy - 4 && pried.vx < solo.vx, `separation bends the course (vx ${solo.vx.toFixed(1)}->${pried.vx.toFixed(1)}, vy ${solo.vy.toFixed(1)}->${pried.vy.toFixed(1)})`);
});

test('ai utility: scores adapt to band, airborne, gap and behind state; anti-repeat varies picks', () => {
  const e = { dir: 1, _lastAct: null, _actRepeat: 0 };
  const base = { dist: 90, adx: 90, heightDelta: 0, playerAirborne: false, approaching: false, behind: false, los: true, acrossGap: false, inBand: true, pinned: false, gapBand: false, atkMin: 44, atkMax: 150 };
  const cands = [
    { action: 'attack', minD: 44, maxD: 150 },
    { action: 'advance' },
    { action: 'backoff' },
    { action: 'flank' },
  ];
  // In band, level, seen: attack.
  assert.equal(pickUtilityAction(e, cands, base, { record: false }).action, 'attack');
  // Far away: advance, not attack.
  assert.equal(pickUtilityAction(e, cands, { ...base, dist: 400, adx: 400, inBand: false }, { record: false }).action, 'advance');
  // Point blank with pressure: backoff rises (attack still available when pinned).
  const close = { ...base, dist: 20, adx: 20, inBand: false, approaching: true };
  assert.ok(scoreAction(e, { action: 'backoff' }, close) > scoreAction(e, { action: 'advance' }, close), 'backoff beats advance at point blank');
  // Airborne player: a non-antiAir melee attack is heavily discounted.
  const air = { ...base, playerAirborne: true };
  assert.ok(scoreAction(e, { action: 'attack', minD: 44, maxD: 150 }, air) < scoreAction(e, { action: 'attack', minD: 44, maxD: 150, antiAir: true }, air) - 40, 'antiAir attacks are preferred vs airborne');
  // Across a gap: ranged pressure beats melee (which cannot cross).
  const gap = { ...base, acrossGap: true, gapBand: true };
  assert.ok(scoreAction(e, { action: 'attack', ranged: true, minD: 44, maxD: 190 }, gap) > scoreAction(e, { action: 'attack', minD: 44, maxD: 150 }, gap) + 60, 'ranged gap pressure beats melee across a gap');
  // Player behind: flank rises.
  const behind = { ...base, behind: true, dist: 60, adx: 60 };
  assert.equal(pickUtilityAction(e, cands, behind, { record: false }).action, 'flank');
  // Anti-repeat: after repeated attacks the same pick decays until another action wins.
  const f = { dir: 1, _lastAct: null, _actRepeat: 0 };
  assert.equal(pickUtilityAction(f, cands, base).action, 'attack');
  const s1 = scoreAction(f, { action: 'attack', minD: 44, maxD: 150 }, base);
  recordUtilityAction(f, 'attack'); recordUtilityAction(f, 'attack');
  const s3 = scoreAction(f, { action: 'attack', minD: 44, maxD: 150 }, base);
  assert.ok(s3 < s1 - 24, `repeat attacks decay (${s1.toFixed(0)} -> ${s3.toFixed(0)})`);
  let varied = null;
  for (let i = 0; i < 4 && !varied; i++) {
    const p = pickUtilityAction(f, cands, base);
    if (p.action !== 'attack') varied = p.action;
    else recordUtilityAction(f, 'attack');
  }
  assert.ok(varied, `anti-repeat eventually varies the move (got ${varied})`);
});

test('ai utility (integration): the Censer Warden records its attack choice and still swings on time', () => {
  reseed();
  const s = worksSim('ZAI3'); s.idle();
  const e = foeOf(s, 'wk_censer');
  s.at(38); // across the pit, gap range
  let wound = false;
  for (let i = 0; i < 900 && !wound; i++) { s.p.invulnT = 999; s.step(1); wound = e.state === 'windup'; }
  assert.ok(wound, 'it wound up across the gap');
  assert.equal(e._lastAct, 'attack', 'utility recorded the attack pick');
});

test('ai tokens: melee cap 2 / ranged cap 3, release and expiry hand off fairly', () => {
  const world = { t: 0, level: {}, levelId: 'fake', enemies: [], player: null };
  const mk = () => ({ dead: false, x: 0, y: 0, w: 10, h: 10 });
  const [a, b, c, d] = [mk(), mk(), mk(), mk()];
  assert.equal(claimAttackToken(world, a, 'melee', 5), true, 'first melee token');
  assert.equal(claimAttackToken(world, b, 'melee', 5), true, 'second melee token (lone pair always served)');
  assert.equal(claimAttackToken(world, c, 'melee', 5), false, 'third melee aggressor waits');
  assert.equal(attackTokenCount(world, 'melee'), 2);
  releaseAttackToken(world, a);
  assert.equal(claimAttackToken(world, c, 'melee', 5), true, 'release hands the token on');
  assert.equal(hasAttackToken(world, c), true);
  // Ranged tokens are a separate, larger pool.
  assert.equal(claimAttackToken(world, d, 'ranged', 5), true);
  assert.equal(attackTokenCount(world, 'ranged'), 1);
  assert.equal(attackTokenCount(world, 'melee'), 2, 'ranged claim did not spend a melee slot');
  // Expiry frees the slots without an explicit release.
  world.t += 100;
  assert.equal(attackTokenCount(world, 'melee'), 0, 'expired tokens are purged');
  assert.equal(claimAttackToken(world, d, 'melee', 5), true, 'after expiry anyone may claim again');
  // A dead holder's token is purged too.
  b.dead = true;
  assert.equal(attackTokenCount(world, 'melee'), 1);
});

test('ai tokens (integration): a lone Censer is never token-starved', () => {
  reseed();
  const s = worksSim('ZAI3'); s.idle();
  const e = foeOf(s, 'wk_censer');
  s.at(38);
  let wound = false;
  for (let i = 0; i < 600 && !wound; i++) { s.p.invulnT = 999; s.step(1); wound = e.state === 'windup'; }
  assert.ok(wound, 'lone warden winds up promptly (token granted immediately)');
});

test('ai perception: lastSeen is held after sight breaks, then drains', () => {
  reseed();
  const s = worksSim('ZAI14'); s.idle(); // tracker right of a full-height wall
  const e = foeOf(s, 'wk_tracker');
  const world = s.world;
  // Player hidden behind the wall: never seen, no memory.
  let perc = updatePerception(world, e, 1 / 120, 300);
  assert.equal(perc.seen, false);
  assert.equal(perc.alertT, 0);
  // Step into the open on its side: seen, memory set to the player's centre.
  s.place(col(40), FEET); s.p.grounded = false; s.step(2);
  perc = updatePerception(world, e, 1 / 120, 300);
  const pc = mid(s.p);
  assert.equal(perc.seen, true);
  assert.ok(Math.abs(perc.x - pc.x) < 1 && Math.abs(e.lastSeenX - pc.x) < 1, 'memory stores the seen centre');
  assert.equal(e.alertT, 2.5);
  // Duck behind the wall again: pursuit point stays at the remembered spot while alert drains.
  s.place(col(20), FEET); s.p.grounded = false; s.step(2);
  perc = updatePerception(world, e, 0.5, 300);
  assert.equal(perc.seen, false);
  assert.ok(perc.alertT > 1.9, `alert still draining (alertT ${perc.alertT.toFixed(2)})`);
  assert.ok(Math.abs(perc.x - pc.x) < 1, 'pursuit point is the remembered position, not the hidden player');
  perc = updatePerception(world, e, 3, 300);
  assert.equal(perc.alertT, 0, 'memory fully drains after ~2.5 s');
});

test('ai lead aim: leads a runner cleanly, ignores a standing (or grounded-falling) player', () => {
  const shooter = { x: 0, y: 0 };
  const runner = { x: 90, y: -8, w: 20, h: 16, vx: 100, vy: 0, grounded: true };
  const lt = leadTarget(shooter, runner, 200, 0.28);
  assert.ok(lt.x > 100 && lt.x <= 148, `runner led forward (x ${lt.x.toFixed(0)} vs centre 100)`);
  const still = { ...runner, vx: 0 };
  const ls = leadTarget(shooter, still, 200, 0.28);
  assert.ok(Math.abs(ls.x - 100) < 0.01 && Math.abs(ls.y - 0) < 0.01, 'standing player: aim is the centre');
  const lefty = { ...runner, x: 190, vx: -110 };
  const ll = leadTarget(shooter, lefty, 200, 0.28);
  assert.ok(ll.x < 200, 'lead follows the runner\'s direction');
  const far = leadTarget(shooter, { ...runner, x: 990, vx: 110 }, 200, 0.28);
  assert.ok(far.x - 1000 <= 48.01, 'lead is clamped (fair and dodgeable)');
});

test('ai context (unit): utilityContext reads distance, airborne and behind from the world', () => {
  reseed();
  const s = worksSim('ZAI6T'); s.idle();
  const e = foeOf(s, 'wk_tracker');
  const ctx = utilityContext(s.world, e, { atkMin: 44, atkMax: 150 });
  assert.ok(ctx.dist > 150, 'far player reads as out of band');
  assert.equal(ctx.inBand, false);
});

// --- hunter behaviour (feat/hunter-ai-salvager-hound) -------------------------------------------
test('salvager: out of sight it patrols WITH pauses; spotting you it alerts, chases and lunges', () => {
  reseed();
  const s = worksSim('ZAI15'); s.idle();
  const e = foeOf(s, 'wk_salvager');
  // Player at the far spawn (col 4, unseen): patrol moves it, but rest pauses break the ping-pong.
  const idleWalk = trace(s, e, 600);
  assert.ok(idleWalk.span > 40, `patrol covers ground (span ${idleWalk.span.toFixed(0)} px)`);
  const pauses = idleWalk.out.filter(t => t.state === 'patrol' && Math.abs(t.vx) <= 0.01).length;
  assert.ok(pauses >= 20, `patrol includes rest pauses, not robotic back-and-forth (${pauses} still steps)`);
  assert.ok(!idleWalk.out.some(t => t.state === 'chase'), 'no chase while the player is unseen');

  // Step into sight (same floor, 160 px): alert pause first, then pursuit toward her, then a lunge windup.
  s.at(30);
  const x0 = e.x;
  const seen = trace(s, e, 900);
  const states = seen.out.map(t => t.state);
  assert.ok(states.includes('alert'), 'it pauses in the alert pose when it first spots you');
  assert.ok(states.includes('chase'), 'then it pursues');
  assert.ok(seen.minX < x0 - 50, `it hunted toward the player (x ${x0.toFixed(0)} -> min ${seen.minX.toFixed(0)})`);
  assert.ok(states.includes('windup'), 'in lunge range it crouches into the telegraphed windup');
  assert.ok(states.includes('charge'), 'then lunges');
  assert.equal(e.dead, false);
});

test('salvager: it leaps UP a 2-tile step onto the ledge the player stands on', () => {
  reseed();
  const s = worksSim('ZAI16'); s.idle();
  const e = foeOf(s, 'wk_salvager');
  const TOP = 14 * TILE; // 224
  // Caught mid-jump over the block's west edge (in sight): it spots her, then nav-leaps up after her.
  s.place(col(33), TOP - 28); s.p.grounded = false; s.step(2);
  const { out } = trace(s, e, 1200);
  assert.ok(out.some(t => t.state === 'alert' || t.state === 'chase'), 'it spotted and pursued');
  assert.ok(out.some(t => t.y + e.h === TOP), 'it climbed onto the block top (feet y224)');
  assert.ok(out.some(t => t.y + e.h < FEET && t.y + e.h > TOP), 'it rose through the air between floor and ledge (a leap, not a walk)');
  assert.equal(e.dead, false);
});

test('salvager: it never walks into floor spikes — it paces its side and keeps hunting the sight of her', () => {
  reseed();
  const s = worksSim('ZAI17'); s.idle();
  const e = foeOf(s, 'wk_salvager');
  s.at(40); // across the spikes (cols30-33), in sight
  const { out, span } = trace(s, e, 1200);
  assert.ok(out.some(t => t.state === 'chase'), 'it is hunting (chase state), not ignoring her');
  assert.ok(span > 40, `it paces its side of the spikes (span ${span.toFixed(0)} px)`);
  for (const t of out) {
    assert.ok(t.x + e.w <= 30 * TILE + 4, 'never enters the spike tiles');
    assert.equal(t.y + e.h, FEET, 'never leaves the floor (no leap over/onto spikes)');
  }
  assert.equal(e.dead, false);
});

test('hound: a far but visible player (whole screen) — it stalks toward her within moments; beyond sight it stays at its post', () => {
  reseed();
  const s = worksSim('ZAI18'); s.idle();
  const e = foeOf(s, 'wk_hound');
  const home = e.x;
  // Spawn (col 4) is ~640 px away: beyond whole-screen sight, it genuinely stays watching at home.
  const far = trace(s, e, 240);
  assert.ok(!far.out.some(t => t.state === 'stalk'), 'beyond sight it does not stalk');
  assert.ok(Math.abs(e.x - home) < 12, 'and stays at its post');
  // Step to col 12 (~512 px, still across the room): seen at once, and closing within a second.
  s.at(12);
  const x0 = e.x;
  let stalkedAt = -1;
  for (let i = 0; i < 240 && stalkedAt < 0; i++) {
    s.p.invulnT = 999; s.step(1);
    if (e.state === 'stalk') stalkedAt = i;
  }
  assert.ok(stalkedAt >= 0 && stalkedAt < 60, `it engaged from across the room promptly (stalk at step ${stalkedAt})`);
  const closing = trace(s, e, 180);
  assert.ok(e.x < x0 - 30, `it is stalking toward the distant player (x ${x0.toFixed(0)} -> ${e.x.toFixed(0)})`);
  assert.ok(closing.out.some(t => t.state === 'stalk'), 'still stalking');
});

test('ai nav: touching same-height segments (solid into plank) connect — the hound crosses the seam', () => {
  reseed();
  const s = worksSim('ZAI19'); s.idle();
  const e = foeOf(s, 'wk_hound');
  const nav = getPlatformNav(s.world.level);
  s.at(30); // far side of the plank run (cols14-17), same height
  const step = nextNavStep(nav, e, col(30), FEET, { upTiles: 3, gapTiles: 4, dropTiles: 6, homeX: e.homeX, territory: 380 });
  assert.ok(step, 'a nav route exists across the solid/plank seam');
  const { out } = trace(s, e, 900);
  assert.ok(out.some(t => t.x > 18 * TILE - e.w && t.y + e.h === FEET), 'it walked across the plank seam onto the far floor');
});

// QA (T2): every Salvager hit on the sword-only route came from its chase WALK, never the lunge:
// in chase it kept advancing inside lunge range (cooldown running) and simply walked into a
// standing player, so the telegraphed windup was not the threat. Inside .atkMin it now holds
// or gives ground instead; contact still hurts, but the lunge is what closes the distance.
test('salvager: chasing, it never walks into a standing player — only the telegraphed lunge closes in', () => {
  reseed();
  const s = worksSim('ZAI15'); s.idle();
  const e = foeOf(s, 'wk_salvager');
  s.at(30);
  const gap = () => Math.abs((s.p.x + s.p.w / 2) - (e.x + e.w / 2));
  // Bodies touch at a centre gap under (her width + its width) / 2.
  const touch = (s.p.w + e.w) / 2;
  let chased = 0, lunges = 0, walkedIn = 0, last = e.state;
  for (let i = 0; i < 1800; i++) {
    s.p.invulnT = 999;
    s.step(1);
    if (e.state === 'chase') {
      chased++;
      if (gap() < touch) walkedIn++;
    }
    if (e.state === 'charge' && last !== 'charge') lunges++;
    last = e.state;
  }
  assert.ok(chased > 60, `it hunted her (${chased} chase steps)`);
  assert.equal(walkedIn, 0, `chase steps with its body inside hers: ${walkedIn}`);
  assert.ok(lunges >= 2, `it keeps lunging at her (${lunges} lunges)`);
});

// QA (T2): blockedAhead read only solid tiles as floor, so a Salvager on a one-way plank ledge
// saw a drop on both sides and stood frozen (B5's lower foe, parked on the player's landing).
test('salvager: on a plank ledge it patrols and paces the planks instead of standing frozen', () => {
  reseed();
  const s = worksSim('ZAI20'); s.idle();
  const e = foeOf(s, 'wk_salvager');
  const unseen = trace(s, e, 600);
  assert.ok(unseen.span > 40, `it patrols the plank ledge unseen (span ${unseen.span.toFixed(0)} px)`);
  s.at(26); // on the floor right below it, in sight: it hunts (a nav drop) or paces, but it moves
  const seen = trace(s, e, 900);
  assert.ok(seen.out.some(t => t.state === 'chase' || t.state === 'alert'), 'it spotted her');
  assert.ok(seen.span > 40, `it paces or hunts across the planks, never a statue (span ${seen.span.toFixed(0)} px)`);
});

// QA W3-1: a salvager that patrols into a wall/ledge flipped its direction in the ledge branch
// and then AGAIN at mid-pause, pointing back into the obstacle — a zero-progress pause/walk
// cycle that froze it at the boundary forever (until the player came into sight).
test('salvager: patrolling into a wall it pauses, turns and walks away — never frozen at the boundary (W3-1)', () => {
  reseed();
  const s = worksSim('ZF'); s.idle();
  s.world.enemies.length = 0;
  const e = createEnemy({ kind: 'wk_salvager', x: col(5), bottom: FEET });
  s.world.enemies.push(e); e.worksKey = null;
  s.place(col(56)); // far east, well outside its 300 px sight while it patrols the west end
  // Walk west to the wall (col 1): e.x bottoms out at one tile in.
  let reachedWall = false;
  for (let i = 0; i < 1200 && !reachedWall; i++) {
    s.p.invulnT = 999; s.place(col(56)); s.step(1);
    reachedWall = e.x <= TILE + 1;
  }
  assert.ok(reachedWall, `it patrolled west to the wall (x ${e.x.toFixed(1)})`);
  assert.equal(e.state, 'patrol', 'still patrolling with the player out of sight');
  const wallX = e.x;
  let maxX = e.x;
  for (let i = 0; i < 600; i++) {
    s.p.invulnT = 999; s.place(col(56)); s.step(1);
    maxX = Math.max(maxX, e.x);
  }
  assert.ok(maxX - wallX > 30, `after the wall it turned and walked away (wall x ${wallX.toFixed(1)} -> max x ${maxX.toFixed(1)} in 5 s)`);
  assert.equal(e.dead, false);
  // And it keeps patrolling (not a one-off): over the next 10 s it covers ground again.
  let lo = e.x, hi = e.x;
  for (let i = 0; i < 1200; i++) {
    s.p.invulnT = 999; s.place(col(56)); s.step(1);
    lo = Math.min(lo, e.x); hi = Math.max(hi, e.x);
  }
  assert.ok(hi - lo > 40, `it keeps patrolling the west end (span ${(hi - lo).toFixed(0)} px in 10 s)`);
});

// QA W2-2: in B5 a salvager lunging west on a short plank reached the plank's end mid-charge,
// switched to recover keeping its full lunge velocity, braked too late, sailed off the edge
// into the bottomless drain and died permanently without the player ever hitting it.
test('salvager: a lunge that reaches the plank end stops dead — it never carries off the edge into the pit', () => {
  reseed();
  const s = worksSim('ZAI21'); s.idle();
  const e = foeOf(s, 'wk_salvager');
  const PLANK_WEST = 21 * TILE; // 336
  let lunged = false, minX = Infinity;
  for (let i = 0; i < 1800; i++) {
    // Pinned player on the higher west plank, in sight, never attacking.
    s.place(col(19), 9 * TILE); s.p.grounded = false; s.p.invulnT = 999;
    s.step(1);
    if (e.state === 'charge') lunged = true;
    minX = Math.min(minX, e.x);
    assert.equal(e.dead, false, `the salvager died (step ${i}, state ${e.state}, x ${e.x.toFixed(0)})`);
    assert.ok(e.x >= PLANK_WEST - 1, `the salvager crossed the plank's west edge (x ${e.x.toFixed(1)}, step ${i})`);
  }
  assert.ok(lunged, 'it actually lunged at her (charge state seen)');
  assert.ok(minX < PLANK_WEST + 40, `the lunge carried it up to the edge (min x ${minX.toFixed(0)})`);
});

// Sibling of W2-2's floor rule: the piston charger's ledge check read only solid tiles as
// floor, so on a one-way plank every charge was cancelled on its first frame (vx=0, stun)
// and the piston could never charge from a plank at all.
test('piston: on a one-way plank it winds up and really charges toward the hero', () => {
  reseed();
  const s = worksSim('ZAI22'); s.idle();
  const e = foeOf(s, 'wk_piston');
  assert.equal(e.y + e.h, 12 * TILE, 'the piston starts standing on the plank');
  let charged = false, minDx = 0, xAtCharge = null;
  for (let i = 0; i < 900; i++) {
    s.place(col(20), 12 * TILE); s.p.grounded = false; s.p.invulnT = 999;
    s.step(1);
    if (e.state === 'charge') {
      charged = true;
      if (xAtCharge === null) xAtCharge = e.x;
      minDx = Math.min(minDx, e.x - xAtCharge);
    }
    assert.equal(e.dead, false);
  }
  assert.ok(charged, 'it entered its charge on the plank');
  assert.ok(minDx < -40, `the charge actually travelled toward her on the plank (${minDx.toFixed(0)} px)`);
});

// QA W4-1: a ground foe KNOCKED into a slag/spike strip (or placed in one) froze there forever:
// the hazard probe ahead read "blocked" in BOTH directions once inside, pinning patrol/chase/watch
// velocity to 0. It must walk back out (or at minimum keep moving) instead of standing in the
// hazard alive forever. Approaching a strip from SAFE ground must still turn at its edge
// (pinned by the ZAI7/ZAI11/ZAI17 tests above).
test('ground foes inside a slag/spike strip walk out instead of freezing there forever (W4-1)', () => {
  reseed();
  const STRIP = [25 * TILE, 41 * TILE]; // cols 25..40
  const runCase = (room, kind, exits) => {
    const s = worksSim(room); s.idle();
    s.world.enemies.length = 0;
    const e = createEnemy({ kind, x: col(32), bottom: FEET });
    s.world.enemies.push(e); e.worksKey = null;
    let minX = e.x, maxX = e.x;
    for (let i = 0; i < 1200; i++) {
      s.p.x = col(10) - s.p.w / 2; s.p.y = FEET - s.p.h; s.p.vx = 0; s.p.vy = 0; s.p.invulnT = 999;
      s.step(1);
      minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x);
      assert.equal(e.dead, false, `${kind} in ${room} died at step ${i}`);
    }
    const span = maxX - minX, c0 = e.x + e.w / 2;
    assert.ok(span > 80, `${kind} in ${room} is not frozen (span ${span.toFixed(0)} px over 10 s)`);
    if (exits) assert.ok(c0 < STRIP[0] || c0 > STRIP[1], `${kind} in ${room} walked out of the strip (end centre x ${c0.toFixed(0)})`);
    return { s, e };
  };
  runCase('ZAI23', 'wk_salvager', true);
  runCase('ZAI23', 'wk_piston', true);
  runCase('ZAI23', 'wk_choir', true);
  runCase('ZAI23', 'wk_hound', false); // leash-paced: kept moving across the strip is the contract
  runCase('ZAI23', 'wk_censer', false);
  runCase('ZAI24', 'wk_salvager', true);
  runCase('ZAI24', 'wk_hound', false);
  // Natural trigger: a blast-scale shove eastward carries a salvager into the slag; the player
  // stands west of the strip, so it must walk back out the way it came.
  const s = worksSim('ZAI23'); s.idle();
  s.world.enemies.length = 0;
  const e = createEnemy({ kind: 'wk_salvager', x: col(22), bottom: FEET });
  s.world.enemies.push(e); e.worksKey = null;
  s.step(30);
  pushEnemy(e, 260, -60);
  let entered = false;
  for (let i = 0; i < 1200; i++) {
    s.p.x = col(8) - s.p.w / 2; s.p.y = FEET - s.p.h; s.p.vx = 0; s.p.vy = 0; s.p.invulnT = 999;
    s.step(1);
    const cc = e.x + e.w / 2;
    if (cc >= STRIP[0] && cc <= STRIP[1]) entered = true;
  }
  assert.ok(entered, 'the shove really carried it into the slag strip');
  assert.ok(e.x + e.w / 2 < STRIP[0], `it walked back out west (end centre x ${(e.x + e.w / 2).toFixed(0)})`);
});

// QA W4-2: re-claiming a held token under a DIFFERENT kind mutated the token's kind with no cap
// check for the new kind (2 melee + 3 ranged holders, one melee holder re-claiming 'ranged'
// produced 4 ranged holders over the cap of 3). A kind change must be cap-checked like a fresh
// claim; a same-kind re-claim (the Bulwark's every-frame refresh) must still just refresh.
test('ai tokens: re-claiming under a different kind is cap-checked (W4-2)', () => {
  const world = { t: 0, level: {}, levelId: 'fake-w42', enemies: [], player: null };
  const mk = () => ({ dead: false, x: 0, y: 0, w: 10, h: 10 });
  const [a, b, c, d, f] = [mk(), mk(), mk(), mk(), mk()];
  assert.equal(claimAttackToken(world, a, 'melee', 100), true);
  assert.equal(claimAttackToken(world, b, 'melee', 100), true);
  assert.equal(claimAttackToken(world, c, 'ranged', 100), true);
  assert.equal(claimAttackToken(world, d, 'ranged', 100), true);
  assert.equal(claimAttackToken(world, f, 'ranged', 100), true);
  assert.equal(attackTokenCount(world, 'melee'), 2);
  assert.equal(attackTokenCount(world, 'ranged'), 3);
  // Same-kind refresh still works and changes no counts.
  assert.equal(claimAttackToken(world, a, 'melee', 100), true, 'same-kind re-claim refreshes');
  assert.equal(attackTokenCount(world, 'melee'), 2);
  // Kind change into a FULL pool is refused and leaves the held melee token intact.
  assert.equal(claimAttackToken(world, a, 'ranged', 100), false, 'kind change into a full ranged pool is refused');
  assert.equal(attackTokenCount(world, 'melee'), 2, 'the melee token is still held');
  assert.equal(attackTokenCount(world, 'ranged'), 3, 'the ranged cap still holds');
  assert.equal(hasAttackToken(world, a), true);
  // Once a ranged slot frees, the same kind change succeeds.
  releaseAttackToken(world, c);
  assert.equal(claimAttackToken(world, a, 'ranged', 100), true, 'kind change succeeds when a slot is free');
  assert.equal(attackTokenCount(world, 'melee'), 1);
  assert.equal(attackTokenCount(world, 'ranged'), 3);
  // And the reverse direction is capped too: b (melee) cannot become a second... melee is 1/2
  // after a leaves, so fill it first, then c (now tokenless after release) joining melee is fine,
  // while a switching back to melee while full is refused.
  assert.equal(claimAttackToken(world, c, 'melee', 100), true);
  assert.equal(claimAttackToken(world, a, 'melee', 100), false, 'switching back into a full melee pool is refused');
  assert.equal(attackTokenCount(world, 'ranged'), 3);
});
