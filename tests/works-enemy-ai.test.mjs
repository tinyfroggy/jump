// Enemy AI upgrade (feat/smart-enemy-ai): foes must never feel "dumb" — freezing dead at a
// ledge staring at an unreachable player, ignoring an on-screen player until point-blank, or
// hanging motionless in midair. Ground foes now patrol/prowl their platform (turning at ledges,
// walls and floor hazards) while the player is visible but unreachable, ranged heavies fire
// their telegraphed attacks across gaps, and aerial foes sweep around home when idle and
// engage as soon as the player is in sight. Ambush identities (Mimic, Hanged, Carrier) are
// untouched elsewhere; here we pin the new movement/pressure contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from './works-kit.mjs';
import { ROOMS } from '../js/works/rooms.js';
import { RECTS } from '../js/works/layout.js';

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
// Two levels: an upper floor (row12, pit shaft cols24-33) and a lower floor (row16).
// The hound stands on the upper floor; the player starts below-right, seen across the shaft.
function twoLevel() {
  const g = [];
  for (let r = 0; r < H; r++) {
    const row = Array(W).fill(r === 0 || r === H - 1 ? '#' : '.');
    if (r > 0 && r < H - 1) { row[0] = '#'; row[W - 1] = '#'; }
    g.push(row);
  }
  for (let c = 0; c < W; c++) if (c < 24 || c > 33) g[12][c] = '#'; // upper floor with the shaft
  g[11][22] = 'd';
  g[15][32] = 'P';
  return g.map(r => r.join(''));
}

const rooms = {
  // Bell Hound on a floor ending at the pit (cols34-37, x544): player across the pit, same level.
  ZAI1: hall('d', 28, 15, pit(34, 37)),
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

test('hound: across a pit it patrols its platform and turns at the edge — never frozen at the ledge', () => {
  reseed();
  const s = worksSim('ZAI1'); s.idle();
  const e = foeOf(s, 'wk_hound');
  s.at(40); // far side of the pit, same floor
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
  const UPPER_TOP = 12 * TILE; // 192
  assert.equal(e.y + e.h, UPPER_TOP, 'the hound starts on the upper floor');
  const { out, span } = trace(s, e, 1200); // the player spawn (lower floor, across the shaft) stays put
  assert.ok(span > 80, `it patrols the upper floor while she is below (span ${span.toFixed(0)} px)`);
  assert.ok(reversals(out) >= 2, 'it turns at the floor edges');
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
