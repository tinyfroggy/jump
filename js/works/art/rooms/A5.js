// Room A5, Proving Lane (The Intake). See BIBLE.md §6 A5.
//
// A long firing range. At the left, under the A3 door, the inspectors' end: a firing bench behind
// the pistol stand (the pickup and the sign are props), an inspector's stool, a tray of spent
// casings, ear defenders on a hook. Along the right cell a return rail carries the targets: work
// suits stuffed with sorted remains, hung by the shoulders, each with a chest plate pocked through.
// One has its arms raised, as if it learned what the range is for. Hard lane lamps hang over the
// targets; their light falls straight down in banded cones (A1's light language, vertical here).
// Through a long observation slot in the left wall the same range repeats beyond, at three
// diminishing scales, into impossible distance: lit suits receding forever.
// Live: every 9 s the last carriage squeals out along the rail and comes back.
import { room, pal, stencil, lightBands } from '../districts/intake.js';
import { box, line, poly, oval, dither, band, hash, plate, at, time, still, ink } from '../districts/common.js';

const W = 960, H = 272, FLOOR = 256;
const DARK = { b0: '#0d0f1a', b1: '#131724', b2: '#191d2d', b3: '#222839', b4: '#2f364b', b5: '#475267', b6: '#68727f',
  suit: '#2c2a30', suitL: '#3a373b', suitD: '#1d1c22', plate: '#3a3f4b', plateL: '#52596a', flesh: '#3a2a33', hole: '#07080f' };
const LIT = { b0: '#1f2536', b1: '#29304a', b2: '#36405a', b3: '#4b5770', b4: '#6a7890', b5: '#98a3aa', b6: '#cfcdb7',
  suit: '#6b6560', suitL: '#8e8676', suitD: '#46413f', plate: '#8a9096', plateL: '#b9bcb4', flesh: '#a85d5a', hole: '#0b0c16' };
const EDGE = {};
for (const k of Object.keys(DARK)) EDGE[k] = mid(DARK[k], LIT[k]);
function mid(a, b) {
  const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round((v + B[i]) / 2).toString(16).padStart(2, '0')).join('');
}

// targets: x centre, arms raised?
const TARGETS = [{ x: 492 }, { x: 556 }, { x: 650, raised: true }, { x: 724 }];
const LIVE_T = { x0: 846, x1: 792 };  // the carriage that runs: out of the wall and back
const RAIL_Y = 24;
// lamps over the targets: a cone straight down, a narrower core
const cone = (cx, top, w0, w1) => [cx - w0, top, cx + w0, top, cx + w1, FLOOR, cx - w1, FLOOR];
const LAMPS = [524, 650, 724];
const SHAFTS = [
  ...LAMPS.map(x => ({ pts: cone(x, 22, 6, 34), edge: 3, level: 1 })),
  ...LAMPS.map(x => ({ pts: cone(x, 22, 4, 20), edge: 2, level: 2 })),
  { pts: cone(440, 18, 4, 24), edge: 2, level: 1 },  // a work lamp over the bench
];
const SLOT = { x0: 72, x1: 384, y0: 112, y1: 196 }; // the observation slot

// --- sky: nothing beyond the slot but dark air --------------------------------------------------
function sky(g, P) {
  band(g, [['#0b0d16', 60], ['#10131e', 60], ['#151926', 60], ['#10131e', P.h]], 0, 0, P.w);
}

// --- far: the same range, repeated, smaller, further ---------------------------------------------
function lane(g, base, s, x0, x1, C, seed) {
  const hgt = Math.round(150 * s), top = base - hgt;
  // no wall: each range floats in the dark, its floor, its rail and its lit targets only
  dither(g, C.wall, x0, top, x1 - x0, 1);
  box(g, C.floor, x0, base, x1 - x0, Math.max(1, Math.round(6 * s)));
  box(g, C.rail, x0, top + Math.round(8 * s), x1 - x0, Math.max(1, Math.round(2 * s)));
  // cones and suits at the lane's own rhythm
  const step = Math.round(118 * s);
  for (let x = x0 + Math.round(30 * s) + (seed * 13) % step, i = 0; x < x1; x += step, i++) {
    const cw = Math.round(22 * s), cTop = top + Math.round(10 * s);
    poly(g, C.cone, [x - 2, cTop, x + 2, cTop, x + cw, base, x - cw, base]);
    box(g, C.lamp, x - 1, cTop - 1, Math.max(2, Math.round(3 * s)), Math.max(1, Math.round(2 * s)));
    // the suit: a hanging bag of a body, a plate on its chest
    const sw = Math.max(3, Math.round(14 * s)), sh = Math.max(6, Math.round(40 * s)), sy = top + Math.round(12 * s);
    box(g, C.suit, x - (sw >> 1), sy, sw, sh);
    box(g, C.suit, x - (sw >> 1) - Math.max(1, Math.round(3 * s)), sy + 1, Math.max(1, Math.round(3 * s)), Math.round(sh * 0.6));
    box(g, C.suit, x + (sw >> 1), sy + 1, Math.max(1, Math.round(3 * s)), Math.round(sh * 0.6));
    if (s > 0.3) box(g, C.plate, x - Math.round(4 * s), sy + Math.round(8 * s), Math.round(8 * s), Math.round(8 * s));
    box(g, C.suit, x - Math.max(1, Math.round(s * 4)), sy + sh, Math.max(1, Math.round(3 * s)), Math.round(sh * 0.4));
    box(g, C.suit, x + 1, sy + sh, Math.max(1, Math.round(3 * s)), Math.round(sh * 0.4));
  }
}
function far(g, P) {
  band(g, [['#0b0d16', 70], ['#0f121c', 40], ['#141826', 40], ['#0f121c', P.h]], 0, 0, P.w);
  // the furthest first: three ranges, one above the other, smaller and paler; the room is one
  // camera row high, so the screen y of each base is fixed
  const Y = y => P.margin + y;
  lane(g, Y(132), 0.18, 0, P.w, { wall: '#1a1f2e', floor: '#44566d', rail: '#2e374b', cone: '#2a3348', lamp: '#c9c4aa', suit: '#627b89', plate: '#91a8a7' }, 1);
  lane(g, Y(158), 0.3, 0, P.w, { wall: '#161a27', floor: '#3a4760', rail: '#262d40', cone: '#252e44', lamp: '#c9c4aa', suit: '#4f5a66', plate: '#91a8a7' }, 2);
  lane(g, Y(198), 0.48, 0, P.w, { wall: '#131725', floor: '#2f3a50', rail: '#1f2536', cone: '#20283c', lamp: '#dcd6b8', suit: '#43464f', plate: '#849096' }, 3);
}

// --- the wall plane -------------------------------------------------------------------------------
function suit(g, R, cx, top, raised, seed) {
  // hook and hanger
  box(g, ink, cx - 1, top - 6, 2, 6); box(g, R.b5, cx - 1, top - 6, 1, 3);
  box(g, ink, cx - 10, top - 1, 20, 3); box(g, R.b4, cx - 9, top - 1, 18, 1);
  // the body: a stuffed coverall, sagging, the legs hanging and tied off at the ankles
  const body = [cx - 9, top + 1, cx + 9, top + 1, cx + 10, top + 14, cx + 9, top + 34, cx + 7, top + 40, cx - 7, top + 40, cx - 9, top + 34, cx - 10, top + 14];
  poly(g, ink, body.map((v, i) => v + (i % 2 ? 0 : v < cx ? -1 : 1)));
  poly(g, R.suit, body);
  // the lit left of it, the shadowed right
  box(g, R.suitL, cx - 9, top + 2, 3, 32); box(g, R.suitD, cx + 6, top + 4, 3, 32);
  // seams: the zip, the belt
  box(g, R.suitD, cx, top + 3, 1, 30); box(g, R.suitD, cx - 9, top + 24, 18, 2);
  // what it is stuffed with shows at a tear at the hip
  box(g, R.flesh, cx + 3, top + 28, 4, 3); box(g, R.suitD, cx + 3, top + 31, 4, 1);
  // arms: hanging, or raised over the hanger
  if (raised) {
    for (const s of [-1, 1]) {
      const pts = [cx + s * 8, top + 4, cx + s * 12, top + 4, cx + s * 16, top - 14, cx + s * 13, top - 16];
      poly(g, ink, pts.map((v, i) => v + (i % 2 ? 0 : s)));
      poly(g, R.suit, pts);
      box(g, R.flesh, cx + s * 15 - (s > 0 ? 1 : 0), top - 18, 3, 3); // the cuffs open: hands
    }
  } else {
    for (const s of [-1, 1]) {
      box(g, ink, cx + s * 11 - (s > 0 ? 0 : 3), top + 2, 4, 26);
      box(g, R.suit, cx + s * 11 - (s > 0 ? 0 : 2), top + 3, 2, 24);
      box(g, R.suitD, cx + s * 11 - (s > 0 ? 0 : 2), top + 26, 2, 2);
    }
  }
  // legs
  for (const s of [-1, 1]) {
    box(g, ink, cx + (s < 0 ? -8 : 2), top + 40, 7, 22);
    box(g, R.suit, cx + (s < 0 ? -7 : 3), top + 40, 5, 20);
    box(g, R.suitD, cx + (s < 0 ? -7 : 3), top + 56, 5, 2); // the tie at the ankle
  }
  // the chest plate, pocked through
  box(g, ink, cx - 6, top + 7, 12, 12); box(g, R.plate, cx - 5, top + 8, 10, 10); box(g, R.plateL, cx - 5, top + 8, 10, 1);
  ring(g, R.plateL, cx, top + 13, 3);
  for (let k = 0; k < 7; k++) {
    const dx = Math.round((hash(seed, k, 1) - 0.5) * 8), dy = Math.round((hash(seed, k, 2) - 0.5) * 8);
    box(g, R.hole, cx + dx, top + 13 + dy, 1, 1);
  }
}
function ring(g, c, cx, cy, r) {
  for (let a = 0; a < 24; a++) box(g, c, Math.round(cx + Math.cos(a / 24 * Math.PI * 2) * r), Math.round(cy + Math.sin(a / 24 * Math.PI * 2) * r), 1, 1);
}

function wallPaint(g, R) {
  box(g, R.b1, 0, 0, W, H);
  // panels: the range walls are heavy, horizontal-banded sheet (sound plate), tall vertical ribs
  for (let x = 0, i = 0; x < W; i++) {
    const w = [64, 48, 72, 56][i % 4];
    box(g, R.b2, x + 2, 0, w - 3, H); box(g, R.b3, x + 2, 0, 1, H); box(g, R.b0, x + w - 1, 0, 1, H);
    for (let y = 12; y < FLOOR; y += 10) box(g, R.b1, x + 4, y, w - 7, 1);
    x += w;
  }
  // the backstop behind the targets: sandbagged plate, pocked
  box(g, R.b0, 452, 92, 440, 2);
  for (let y = 94; y < FLOOR; y += 9) for (let x = 452 + ((y / 9) & 1) * 12; x < 892; x += 24) {
    box(g, R.b3, x, y, 22, 8); box(g, R.b4, x + 1, y, 20, 1); box(g, R.b1, x, y + 7, 22, 1);
  }
  for (let k = 0; k < 160; k++) {
    const x = 456 + Math.floor(hash(k, 3) * 430), y = 96 + Math.floor(hash(k, 4) * 150);
    box(g, R.b0, x, y, 1, 1);
  }
  // the return rail and its hangers
  box(g, ink, 440, RAIL_Y - 2, 500, 5); box(g, R.b4, 440, RAIL_Y - 2, 500, 1); box(g, R.b3, 440, RAIL_Y - 1, 500, 2);
  for (let x = 452; x < 940; x += 48) { box(g, ink, x, 0, 2, RAIL_Y - 2); box(g, R.b3, x, 0, 1, RAIL_Y - 2); }
  // the lamps: hard shades over each target
  for (const x of [...LAMPS, 440]) {
    box(g, ink, x, 0, 1, 14);
    poly(g, ink, [x - 7, 22, x + 8, 22, x + 4, 13, x - 3, 13]);
    poly(g, R.b4, [x - 6, 21, x + 7, 21, x + 3, 14, x - 2, 14]);
    box(g, '#c9c4aa', x - 4, 21, 9, 1);
  }
  // the targets
  TARGETS.forEach((t, i) => suit(g, R, t.x, RAIL_Y + 8, t.raised, i + 3));
  // distance plates on the backstop
  for (const [x, n] of [[540, '10'], [690, '20'], [790, '30']]) { box(g, ink, x - 1, 196, 14, 9); box(g, R.b2, x, 197, 12, 7); stencil(g, x + 2, 198, n, R.b5); }
  // the inspectors' end: the firing bench (behind the stand), its work lamp, the stool, the tray
  const BX = 404;
  box(g, ink, BX, 228, 74, 5); box(g, R.b4, BX + 1, 228, 72, 1); box(g, R.b3, BX + 1, 229, 72, 3);
  for (const x of [BX + 4, BX + 66]) { box(g, ink, x, 233, 4, 23); box(g, R.b3, x + 1, 233, 2, 23); }
  // a tray of spent casings on the bench
  box(g, ink, BX + 44, 224, 20, 5); box(g, R.b3, BX + 45, 225, 18, 3);
  for (let k = 0; k < 8; k++) box(g, k % 2 ? '#8a7a5c' : '#6d604a', BX + 46 + k * 2, 223 + (k % 3 === 0 ? 0 : 1), 1, 2);
  // a few under the bench, on the floor
  for (const [x, y] of [[BX + 20, 254], [BX + 26, 255], [BX + 38, 254], [BX + 52, 255]]) box(g, '#6d604a', x, y, 2, 1);
  // ear defenders on a hook, over the bench
  box(g, ink, BX + 20, 196, 2, 6);
  poly(g, ink, [BX + 12, 214, BX + 14, 202, BX + 28, 202, BX + 30, 214, BX + 27, 214, BX + 26, 205, BX + 16, 205, BX + 15, 214]);
  box(g, ink, BX + 10, 210, 7, 9); box(g, R.flesh, BX + 11, 211, 5, 7); box(g, ink, BX + 25, 210, 7, 9); box(g, R.flesh, BX + 26, 211, 5, 7);
  // the inspector's stool, set back from the bench
  const SX = 372;
  box(g, ink, SX - 9, 232, 20, 4); box(g, R.b4, SX - 8, 232, 18, 1); box(g, R.b3, SX - 8, 233, 18, 2);
  line(g, ink, SX - 6, 236, SX - 10, FLOOR - 1, 2); line(g, ink, SX + 7, 236, SX + 11, FLOOR - 1, 2); line(g, ink, SX, 236, SX, FLOOR - 1, 2);
  box(g, R.b3, SX - 8, 246, 18, 1);
  // the observation slot's frame (its opening is cut after the bands)
  box(g, ink, SLOT.x0 - 3, SLOT.y0 - 4, SLOT.x1 - SLOT.x0 + 6, SLOT.y1 - SLOT.y0 + 8);
  box(g, R.b4, SLOT.x0 - 3, SLOT.y0 - 4, SLOT.x1 - SLOT.x0 + 6, 1);
  box(g, R.b3, SLOT.x0 - 3, SLOT.y1 + 2, SLOT.x1 - SLOT.x0 + 6, 2);
  const lw = stencil(g, SLOT.x0, SLOT.y1 + 8, 'LANE 4 OF', R.b4);
  for (let k = 0; k < 9; k++) box(g, R.b4, SLOT.x0 + lw + 4 + k, SLOT.y1 + 8 + ((k * 3) % 5), 1, 1); // the count scratched out
  // the firing line: a painted mark on the wall at the bench, worn
  for (let y = 100; y < FLOOR; y += 6) box(g, R.b4, 484, y, 2, 3);
}

function wall(g, P) {
  lightBands(g, P.w, P.h, wallPaint, [DARK, EDGE, LIT], SHAFTS);
  // cut the slot: the far range shows through; mullions every 52 px
  g.clearRect(SLOT.x0, SLOT.y0, SLOT.x1 - SLOT.x0, SLOT.y1 - SLOT.y0);
  for (let x = SLOT.x0 + 52; x < SLOT.x1; x += 52) { box(g, ink, x - 1, SLOT.y0, 4, SLOT.y1 - SLOT.y0); box(g, '#2f364b', x, SLOT.y0, 1, SLOT.y1 - SLOT.y0); }
}

// --- terrain: the lamp cones land on the floor lip and the block tops ---------------------------
function terrain(g, T) {
  for (const x0 of LAMPS) for (let x = x0 - 20; x <= x0 + 20; x++) {
    const c = x >> 4;
    for (let r = 1; r < 17; r++) if (T.solid(c, r) && !T.solid(c, r - 1)) { box(g, Math.abs(x - x0) < 12 ? '#fffbd5' : '#e4e0c4', x, r * 16, 1, 1); break; }
  }
}

// --- live: the last carriage runs out and back ---------------------------------------------------
function bakeCarrier(S) {
  S.carrier = plate(40, 80, g => suit(g, DARK, 20, 18, false, 9));
}
function backLive(g, f, S) {
  const t = time(f), ph = (t % 9) / 9;
  // out over 1.5 s, held, back over 1.5 s
  const u = still(f) ? 1 : ph < 0.17 ? ph / 0.17 : ph < 0.5 ? 1 : ph < 0.67 ? 1 - (ph - 0.5) / 0.17 : 0;
  const e = u * u * (3 - 2 * u);
  const x = Math.round(LIVE_T.x0 + (LIVE_T.x1 - LIVE_T.x0) * e);
  const p = at(f.cam, 1, x - 20, RAIL_Y + 8 - 18);
  g.drawImage(S.carrier, p.x, p.y);
}

export default room({
  sky, far, mid: null, wall, terrain,
  k: { far: [0.2, 0.12], mid: [0.5, 0.4] },
  bake(f, S) { bakeCarrier(S); },
  live: { back: backLive },
});
