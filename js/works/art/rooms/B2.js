// Room B2, Long Gallery (The Vertebrae · The Bellows). See BIBLE.md §6 B2.
// The forced-air gallery that feeds the furnaces: a bank of leather lungs along the back wall, each
// pumped by a team hanging by the wrists from a rocker beam. The team's body weight is the stroke.
//
// The player enters from B1 at the RIGHT end and walks left toward B4, so the arc is authored in
// walking order (cell = 480 px bay, gx 6 -> 0):
//   6  ENTRY      the first lung at full force, a team of four. Hottest light. (Runner)
//   5  DOUBLE     two lungs on one rocker, counter-phased; a foreman's whistle post. (Runner)
//   4  SURPRISE   the ribcage: the bellows is a giant iron ribcage; the team works inside it, over
//                 the valve pit (the spike run). The landmark of the room.
//   3  AFTERMATH  the torn lung: hide split open, a burnt register number on the flap, the team
//                 hanging limp. The rocker is jammed. The rhythm stumbles here.
//   2  REST       a lung under a tarp, empty shackles; a stretcher hoist lowers a worker to B3.
//   1  QUIET      the bench polished by sitting, the work song scratched as rhythm marks (eye: B3)
//   0  STAIRHEAD  the oldest lung, cold; the porter's harness chain anchored in the floor (B4 below)
// Light falls from right to left: the furnace glow behind the windows dims bay by bay.
import { room, pal, lung, rocker, worker, chain, vertebra, BONE, LEATHER, SKIN, seg, limb, digits, plaque, chimneys, hoist, pulley } from '../districts/vertebrae.js';
import { box, line, poly, oval, ring, band, dither, hash, plate, time, still, ink, TILE } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
const copper = '#a2563f', web = '#16101d';
const WALL = ['#120b16', '#1a1220', '#231829', '#2e2033'];   // the gallery's back wall, dark cast panels
const BAY = 480, FLOOR = 256;
// Per bay (index = cell gx): how much furnace glow reaches it (1 = full) and the duct's swell.
const GLOW = [0.15, 0.25, 0.45, 0.6, 0.85, 0.95, 1];

// --- the sky and the far plane: kilns glowing beyond the windows, brighter toward B1 -------------
function sky(g) {
  const s = pal.sky;
  band(g, [[s[0], 70], [s[1], 56], [s[2], 48], [s[3], 40], [s[4], 30], [s[5], 18], [s[6], 8]], 0, 0, 480);
}
function far(g, P) {
  // a low skyline of beehive kilns; each mouth glows by its bay's heat
  const base = P.margin + 214;
  for (let i = 0, x = -20; x < P.w + 40; i++) {
    const w = 34 + Math.floor(hash(i, 21) * 30), h = 22 + Math.floor(hash(i, 22) * 26);
    const wx = (x - P.margin - 240 * (1 - P.kx)) / P.kx, glow = GLOW[Math.max(0, Math.min(6, Math.floor(wx / BAY)))];
    poly(g, '#33202f', [x, base, x + 4, base - h * 0.7, x + w * 0.3, base - h, x + w * 0.7, base - h, x + w - 4, base - h * 0.7, x + w, base]);
    box(g, '#3a2236', x + 5, base - Math.round(h * 0.7), 2, Math.round(h * 0.7));
    // the mouth
    const mw = Math.max(4, Math.round(w * 0.22) & ~1), mh = Math.round(h * 0.3), mx = x + Math.round(w / 2 - mw / 2);
    const mc = glow > 0.5 ? f3 : glow > 0.3 ? f2 : f1;
    box(g, mc, mx, base - mh + 2, mw, mh - 2); box(g, mc, mx + 1, base - mh, mw - 2, 2);
    if (glow > 0.6) box(g, '#f6c48a', mx + 1, base - 3, mw - 2, 3);
    // the dome's lit flank, faint
    box(g, '#4a2a3a', x + Math.round(w * 0.7), base - Math.round(h * 0.6), 2, Math.round(h * 0.6));
    // a chimney stack above some kilns
    if (hash(i, 23) < 0.5) { const cw = 6, ch = 40 + Math.floor(hash(i, 24) * 50); box(g, '#26172a', x + Math.round(w / 2) - 3, base - h - ch, cw, ch); box(g, '#3a2236', x + Math.round(w / 2) - 3, base - h - ch, 1, ch); if (glow > 0.4) for (let y = base - h - ch + 6; y < base - h - 4; y += 12) box(g, f2, x + Math.round(w / 2) - 1, y, 2, 5); }
    x += w + 6 + Math.floor(hash(i, 25) * 18);
  }
  // the ground plane under the kilns, in heat bands
  band(g, [['#3a1f2e', 6], ['#5a2a36', 4], ['#844451', 4], ['#2b1a2c', 40]], 0, base, P.w);
  // far hoist lines, thin, counting out the distance
  for (let i = 0; i < 9; i++) { const x = Math.floor(hash(i, 26) * P.w); box(g, '#3a2236', x, 0, 1, base - 30 - Math.floor(hash(i, 27) * 40)); }
}
// The middle plane: another gallery further back, its lungs small (the motif at a second size).
function mid(g, P) {
  const y = P.y(236);
  box(g, '#1e1322', 0, y, P.w, P.h - y);
  box(g, '#2c1b2c', 0, y, P.w, 1);
  for (let x = 10, i = 0; x < P.w; x += 74 + Math.floor(hash(i, 31) * 30), i++) {
    lung(g, x, y, 26, 44 + Math.floor(hash(i, 32) * 10), hash(i, 33) * 0.6, { ramp: ['#1a1020', '#24162a', '#2e1c30', '#3a2236', '#5a2c38'], pleats: 4, seam: false });
    box(g, '#1e1322', x + 2, y - 86, 3, 40); box(g, '#2c1b2c', x - 10, y - 88, 36, 3);
  }
  box(g, '#1a1020', 0, P.y(40), P.w, 10);
}

// --- the gallery wall (k = 1): panels, piers with vertebral capitals, a window per bay ------------
// Windows are cut out of the wall so the kilns show through. Each bay has its own opening.
function cut(g, pts) { g.globalCompositeOperation = 'destination-out'; poly(g, '#000', pts); g.globalCompositeOperation = 'source-over'; }
function cutRect(g, x, y, w, h) { g.globalCompositeOperation = 'destination-out'; box(g, '#000', x, y, w, h); g.globalCompositeOperation = 'source-over'; }
function arch(x, y, w, h) { // a round-headed opening as a polygon
  const pts = [x, y + h], r = w / 2;
  for (let i = 0; i <= 12; i++) { const q = Math.PI - (i / 12) * Math.PI; pts.push(Math.round(x + r + Math.cos(q) * r), Math.round(y + r - Math.sin(q) * r)); }
  pts.push(x + w, y + h);
  return pts;
}
// The reveal of an opening: ink lip, a lit sill from the heat outside, a dark jamb.
function reveal(g, x, y, w, h, glow) {
  box(g, ink, x - 2, y + h, w + 4, 3); box(g, glow > 0.5 ? '#c0704a' : '#6a3236', x - 1, y + h, w + 2, 1);
  box(g, ink, x - 2, y, 2, h); box(g, ink, x + w, y, 2, h);
  box(g, WALL[3], x + w + 2, y, 1, h);
}

function wallBase(g, P) {
  box(g, WALL[1], 0, 0, P.w, P.h);
  // cast panels of irregular widths, seams hashed; never a grid
  for (let x = 0, i = 0; x < P.w; i++) {
    const w = 40 + Math.floor(hash(i, 41) * 4) * 12;
    box(g, WALL[2], x + 1, 0, 1, P.h); box(g, WALL[0], x, 0, 1, P.h);
    const yb = 120 + Math.floor(hash(i, 42) * 4) * 24;
    box(g, WALL[0], x, yb, w, 2); box(g, WALL[2], x, yb + 2, w, 1);
    if (hash(i, 43) < 0.4) for (let y = 60; y < 240; y += 48) { box(g, ink, x + 5, y, 2, 2); box(g, ink, x + w - 7, y, 2, 2); }
    x += w;
  }
  // heat creeping along the foot of the wall, strongest toward B1
  for (let b = 0; b < 7; b++) {
    const gl = GLOW[b], x0 = b * BAY;
    if (gl > 0.2) dither(g, '#3a1a26', x0, FLOOR - 26, BAY, 10, 0);
    if (gl > 0.4) { box(g, '#3a1a26', x0, FLOOR - 16, BAY, 16); dither(g, '#5a2430', x0, FLOOR - 10, BAY, 4, 1); }
    if (gl > 0.7) box(g, '#5a2430', x0, FLOOR - 6, BAY, 6);
  }
}
// A pier with a vertebral capital (the motif at the middle scale).
function pier(g, x, w = 28, top = 40, bottom = FLOOR) {
  box(g, ink, x - 1, top, w + 2, bottom - top);
  box(g, m0, x, top, w, bottom - top);
  box(g, m1, x + 2, top, 3, bottom - top);
  box(g, '#3d2a3d', x + w - 4, top, 2, bottom - top);
  for (let y = top + 30; y < bottom; y += 36) { box(g, ink, x, y, w, 2); box(g, m1, x, y + 2, w, 1); }
  vertebra(g, x + w / 2, top + 14, 0.9, [ink, '#2e1f2b', '#4a3439', '#6e5048', '#9a7258']);
}
// The trachea: the duct that collects every lung's breath, ringed like cartilage, along the top.
function duct(g, P) {
  for (let x = 0; x < P.w; x++) {
    const b = Math.min(6, Math.floor(x / BAY)), gl = GLOW[b], r = Math.round(7 + gl * 5);
    const cy = 34;
    box(g, ink, x, cy - r - 1, 1, 2 * r + 3);
    box(g, '#1e1520', x, cy - r, 1, 2 * r + 1);
    box(g, '#2b1d2a', x, cy - 2, 1, r + 1);
    box(g, '#3e2a35', x, cy + Math.round(r / 2), 1, Math.max(1, Math.round(r / 2)));
    box(g, gl > 0.5 ? '#8a5040' : '#4a3038', x, cy + r - 1, 1, 1);
  }
  // iron collars over cartilage, spaced wider where the duct is slack
  for (let x = 10, i = 0; x < P.w; i++) {
    const bb = Math.min(6, Math.floor(x / BAY)), gl = GLOW[bb], r = Math.round(7 + gl * 5);
    box(g, ink, x - 1, 34 - r - 3, 6, 2 * r + 7); box(g, m1, x, 34 - r - 2, 4, 2 * r + 5); box(g, m2, x, 34 - r - 2, 1, 2 * r + 5); box(g, copper, x, 34 + r + 2, 4, 1);
    box(g, ink, x + 1, 34 - 1, 2, 2);
    x += 30 + Math.floor(hash(i, 44) * 3) * 6 - Math.round(gl * 6);
  }
}
// A bronchus: a hose from a lung's base up the wall into the duct.
function bronchus(g, x, y0, y1 = 44) {
  box(g, ink, x - 4, y1, 9, y0 - y1); box(g, '#2b1d2a', x - 3, y1, 7, y0 - y1); box(g, '#3e2a35', x - 3, y1, 2, y0 - y1);
  for (let y = y1 + 6; y < y0; y += 9) { box(g, ink, x - 4, y, 9, 2); box(g, '#5c4446', x - 3, y, 7, 1); }
}

// --- the working bays (baked in four squeeze states) ----------------------------------------------
// A standard bay: a lung under the left arm of a rocker, the team hanging from a yoke on the right.
// sq: 0 = full (team down, feet on the floor), 1 = squeezed (team lifted). team: poses.
export function workBay(g, B, sq) {
  const A = 0.2, ang = A * (1 - 2 * sq);
  const px = B.px, py = B.py;
  const lungTop = lung(g, px - B.l0, B.by || 252, B.w, B.h, sq, { pleats: B.pleats || 6, brand: B.brand });
  // the bracket hanging from the beam above
  box(g, ink, px - 4, 40, 9, py - 40); box(g, m1, px - 3, 40, 7, py - 40); box(g, m2, px - 3, 40, 1, py - 40);
  const E = rocker(g, px, py, ang, B.l0, B.l1, { th: 6 });
  // the connecting rod to the press plate
  seg(g, E.L[0], E.L[1], px - B.l0, lungTop, 5, ink); seg(g, E.L[0], E.L[1], px - B.l0, lungTop, 3, m2); seg(g, E.L[0] - 1, E.L[1], px - B.l0 - 1, lungTop, 1, m3);
  // the yoke and the team
  const yk = E.R[1] + 14;
  chain(g, E.R[0], E.R[1] + 3, E.R[0], yk);
  const n = B.team.length, yw = (n - 1) * 21 + 8;
  box(g, ink, E.R[0] - yw / 2 - 1, yk, yw + 2, 4); box(g, m2, E.R[0] - yw / 2, yk + 1, yw, 1);
  B.team.forEach((p, i) => {
    const hx = Math.round(E.R[0] - yw / 2 + 4 + i * 21), cl = B.chain + (p.dy || 0), hy = yk + cl;
    chain(g, hx, yk + 3, hx, hy - 2);
    worker(g, hx, hy, { ...p, knees: Math.round((1 - sq) * (p.knees ?? 4)), drop: 0 });
  });
}

// The ribcage bay: the bellows is a giant ribcage, iron sternum and bone ribs. The team is chained
// inside it by the wrists; when they drop their weight the ribs spread (inhale), when the cage
// closes they are lifted (exhale). Seen from the front: back halves of the ribs behind the team,
// front halves and the sternum in front of it. sq: 0 open .. 1 shut.
export function ribBay(g, R, sq) {
  const cx = R.cx, top = R.top, spread = 1.06 - 0.14 * sq;
  const REACH = [40, 60, 76, 88, 94, 92, 80];
  const ribs = REACH.map((re, i) => {
    const y = top + 16 + i * 19, reach = Math.round(re * spread);
    return { i, y, reach, B: [7, y], L: [reach, y + 18 + i], F: [Math.round(reach * (i < 5 ? 0.36 : 0.7)) + 6, y + 40 + i * 2], floating: i >= 5 };
  });
  const quad = (a, c, b, t) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  const curve = (a, c, b, cols, dir) => {
    const N = 18, pts = [];
    for (let j = 0; j <= N; j++) { const [x, y] = quad(a, c, b, j / N); pts.push([Math.round(cx + dir * x), Math.round(y)]); }
    for (const [col, w, dy] of cols) for (let j = 0; j < N; j++) seg(g, pts[j][0], pts[j][1] + dy, pts[j + 1][0], pts[j + 1][1] + dy, w, col);
    return pts;
  };
  // the spine behind everything
  box(g, ink, cx - 6, top - 6, 13, 176); box(g, '#2e1f2b', cx - 5, top - 6, 11, 176);
  for (let y = top; y < top + 166; y += 16) { box(g, ink, cx - 8, y, 17, 4); box(g, '#4a3439', cx - 7, y + 1, 15, 2); box(g, '#6e5048', cx - 7, y + 1, 15, 1); }
  // back halves (darker, behind the team)
  for (const r of ribs) for (const dir of [-1, 1]) curve(r.B, [r.reach * 0.8, r.y - 4], r.L, [[ink, 6, 0], ['#3a2830', 4, 0], ['#54403e', 1, -1]], dir);
  // the diaphragm: a hide dome low in the cage
  const dTop = top + 150 - Math.round((1 - sq) * 10), dw = Math.round(64 * spread);
  for (let u = -dw; u <= dw; u++) {
    const y = dTop + Math.round(12 * (1 - Math.sqrt(Math.max(0, 1 - (u / (dw + 0.5)) ** 2))) * 1.4);
    box(g, ink, cx + u, y - 1, 1, 2); box(g, LEATHER[2], cx + u, y, 1, 18); box(g, LEATHER[3], cx + u, y, 1, 1);
  }
  // the costal cartilage: dull, thin, behind the team so they stay readable
  for (const r of ribs) if (!r.floating) for (const dir of [-1, 1]) {
    const sy = top + 14 + r.i * 17;
    seg(g, cx + dir * r.F[0], r.F[1], cx + dir * 8, sy, 3, ink); seg(g, cx + dir * r.F[0], r.F[1], cx + dir * 8, sy, 1, '#4e3c42');
  }
  // the team, chained by the wrists to the second rib, hanging over the diaphragm
  const r1 = ribs[2], drop = Math.round((1 - sq) * 10);
  R.team.forEach((p, i) => {
    const hx = cx - 60 + i * 30, ay = r1.y + 10 + (Math.abs(hx - cx) / 6 | 0);
    const hy = ay + 18 + drop + (p.dy || 0);
    chain(g, hx, ay, hx, hy - 2, '#6e5048');
    worker(g, hx, hy, { ...p, knees: Math.round((1 - sq) * 3) });
  });
  // front halves (lit bone)
  for (const r of ribs) for (const dir of [-1, 1]) curve(r.L, [r.reach * 1.04, r.L[1] + 16], r.F, [[ink, 7, 0], [BONE[2], 5, 0], [BONE[3], 2, -1], [BONE[4], 1, 2]], dir);
  // the sternum: a bolted iron plate down the front
  box(g, ink, cx - 7, top + 6, 15, 84); box(g, m1, cx - 6, top + 7, 13, 82); box(g, m2, cx - 6, top + 7, 3, 82); box(g, copper, cx - 6, top + 88, 13, 1);
  for (let y = top + 14; y < top + 86; y += 14) { box(g, ink, cx - 3, y, 2, 2); box(g, ink, cx + 2, y, 2, 2); box(g, m3, cx - 3, y, 1, 1); }
  poly(g, ink, [cx - 7, top + 90, cx + 8, top + 90, cx, top + 104]); poly(g, m1, [cx - 5, top + 90, cx + 6, top + 90, cx, top + 101]);
}

// --- the static bays ---------------------------------------------------------------------------
// The torn lung: split down the seam, the hide hanging in flaps; the team limp on their chains.
function tornBay(g) {
  const px = 1660, py = 66;
  // the lung, full height but slack and split
  const cx = px - 66, by = 252;
  lung(g, cx, by, 92, 150, 0.15, { torn: true, pleats: 5, seam: false });
  // the split: the right lobe is torn open along its seam, the hide hanging out in a flap
  const tx = cx + 24;
  poly(g, ink, [tx - 5, 128, tx + 7, 126, tx + 13, 172, tx + 4, 230, tx - 9, 204, tx - 12, 160]);
  poly(g, '#0c070e', [tx - 3, 132, tx + 5, 130, tx + 10, 172, tx + 3, 222, tx - 7, 202, tx - 9, 160]);
  poly(g, ink, [tx + 12, 160, tx + 30, 178, tx + 33, 214, tx + 22, 222, tx + 10, 204]);
  poly(g, LEATHER[3], [tx + 13, 163, tx + 28, 179, tx + 30, 212, tx + 22, 219, tx + 12, 203]);
  poly(g, LEATHER[2], [tx + 18, 194, tx + 30, 212, tx + 22, 219, tx + 15, 209]);
  digits(g, tx + 15, 184, '2290', '#2a1016');
  for (let y = 134; y < 214; y += 7) box(g, '#8a6a5e', tx - 10 + Math.round((y - 134) / 20), y, 2, 1);
  // the rocker, jammed: the left end down hard, the yoke high
  box(g, ink, px - 4, 40, 9, py - 40); box(g, m1, px - 3, 40, 7, py - 40);
  const E = rocker(g, px, py, -0.28, 66, 76, { th: 6 });
  seg(g, E.L[0], E.L[1], cx, 100, 5, ink); seg(g, E.L[0], E.L[1], cx, 100, 3, m2);
  // a wedge of iron driven under the left end: someone stopped it
  poly(g, ink, [E.L[0] - 8, E.L[1] + 4, E.L[0] + 10, E.L[1] + 4, E.L[0] + 2, E.L[1] + 16]); poly(g, m2, [E.L[0] - 6, E.L[1] + 5, E.L[0] + 8, E.L[1] + 5, E.L[0] + 2, E.L[1] + 14]);
  const yk = E.R[1] + 12;
  chain(g, E.R[0], E.R[1] + 3, E.R[0], yk);
  box(g, ink, E.R[0] - 21, yk, 42, 4); box(g, m2, E.R[0] - 20, yk + 1, 40, 1);
  const team = [{ slump: 1, lean: -2 }, { slump: 1, lean: 1, head: 1 }, null, { slump: 1, lean: 2, flip: true }];
  team.forEach((p, i) => {
    const hx = E.R[0] - 17 + i * 12;
    if (!p) { chain(g, hx, yk + 3, hx + 2, yk + 60); box(g, ink, hx, yk + 60, 5, 3); box(g, m2, hx + 1, yk + 60, 3, 1); return; } // an empty shackle
    chain(g, hx, yk + 3, hx, yk + 52);
    worker(g, hx, yk + 54, p);
  });
}
// The rest bay: a lung under a tarp, a rocker with empty shackles, and the stretcher hoist to B3.
function restBay(g) {
  const cx = 1010, by = 252;
  lung(g, cx, by, 80, 120, 0.6, { pleats: 4 });
  // the tarp: dirty canvas thrown over both lobes (two humps), roped at the waist, a corner lifted
  const T = ['#1e171d', '#352a2e', '#4a3c3a', '#6a5848'];
  const tarp = [cx - 50, by, cx - 46, 170, cx - 38, 142, cx - 22, 132, cx - 6, 140, cx + 6, 140, cx + 22, 130, cx + 38, 140, cx + 46, 168, cx + 50, by];
  poly(g, ink, tarp.map((v, i) => v + (i % 2 ? 0 : (v < cx ? -1 : 1)))); poly(g, T[1], tarp);
  poly(g, T[2], [cx - 40, 150, cx - 22, 134, cx - 8, 142, cx - 16, 200]); poly(g, T[2], [cx + 8, 142, cx + 22, 132, cx + 36, 142, cx + 26, 190]);
  for (const [x0, x1] of [[-34, -40], [-14, -18], [16, 20], [36, 44]]) { line(g, T[0], cx + x0, 160, cx + x1, by - 2); }
  box(g, T[3], cx - 26, 134, 8, 1); box(g, T[3], cx + 18, 132, 8, 1);
  for (let x = cx - 48; x < cx + 48; x += 2) box(g, ink, x, 196 + Math.round(Math.sin((x - cx) / 14) * 2), 2, 2);
  for (let x = cx - 47; x < cx + 47; x += 4) box(g, '#8a6a48', x, 196 + Math.round(Math.sin((x - cx) / 14) * 2), 1, 1);
  // the lifted corner shows the hide underneath
  poly(g, ink, [cx + 34, by, cx + 52, 212, cx + 58, by]); poly(g, LEATHER[3], [cx + 36, by - 1, cx + 51, 214, cx + 56, by - 1]);
  // the rocker above it, level, with empty shackles swinging (live)
  const px = cx + 64;
  box(g, ink, px - 4, 40, 9, 26); box(g, m1, px - 3, 40, 7, 26);
  rocker(g, px, 66, 0, 64, 70, { th: 6 });
  // the stretcher hoist over the drop to B3 (cols 73-76): a worker on a board, going down for repair
  const hx = 1200;
  pulley(g, hx, 52, 10);
  hoist(g, hx - 8, 52, 150, [ink, m1, m3]);
  box(g, ink, hx - 36, 162, 70, 5); box(g, '#5a4a40', hx - 35, 163, 68, 2); box(g, '#8a7058', hx - 35, 163, 68, 1);
  line(g, ink, hx - 34, 162, hx - 6, 152); line(g, ink, hx + 32, 162, hx - 4, 152);
  // the body on the board, under a sheet, one arm hanging off
  poly(g, ink, [hx - 30, 162, hx - 28, 154, hx + 18, 152, hx + 28, 156, hx + 30, 162]);
  poly(g, '#6a5e5a', [hx - 28, 161, hx - 26, 155, hx + 17, 153, hx + 26, 157, hx + 28, 161]);
  oval(g, ink, hx + 20, 153, 5, 4); oval(g, '#8a7a70', hx + 20, 153, 4, 3);
  limb(g, hx - 10, 163, hx - 12, 182, 2, SKIN);
  box(g, SKIN[4], hx - 14, 183, 3, 2);
  // a tag tied to the board's corner
  box(g, ink, hx + 30, 164, 7, 9); box(g, '#b8a888', hx + 31, 165, 5, 7); box(g, '#5a4a40', hx + 32, 167, 3, 1); box(g, '#5a4a40', hx + 32, 169, 2, 1);
}
// The quiet bay: the bench polished by sitting, the work song scratched as rhythm marks. The eye
// (Palm/Lookout, B3 art) sits at col 39 row 6: the wall behind it stays plain and mid-dark.
function quietBay(g) {
  // the oldest lung of the bank, small, at rest
  lung(g, 840, 252, 70, 120, 0.25, { pleats: 5, ramp: [ink, '#24141e', '#3a1e28', '#552a30', '#8a4a3a'] });
  box(g, ink, 900, 40, 9, 26); box(g, m1, 901, 40, 7, 26);
  rocker(g, 904, 66, 0.12, 64, 56, { th: 5 });
  bronchus(g, 790, 246);
  // the bench, under the plank at cols 34-43: a thick beam on two blocks, worn bright where people sat
  const bx = 690, by = 216;
  box(g, ink, bx, by, 96, 9); box(g, '#3e2a30', bx + 1, by + 1, 94, 6); box(g, '#6a4a40', bx + 1, by + 1, 94, 1);
  box(g, '#d0956a', bx + 10, by + 1, 18, 1); box(g, '#a87458', bx + 8, by + 2, 22, 1);
  box(g, '#d0956a', bx + 54, by + 1, 14, 1); box(g, '#a87458', bx + 52, by + 2, 18, 1);
  for (const x of [bx + 6, bx + 78]) { box(g, ink, x, by + 9, 12, 31); box(g, '#2a1c24', x + 1, by + 9, 10, 31); box(g, '#3e2a30', x + 1, by + 9, 2, 31); }
  // a folded cloth and a tin cup left on it
  box(g, ink, bx + 60, by - 4, 14, 5); box(g, '#5a5060', bx + 61, by - 3, 12, 3); box(g, '#7a7080', bx + 61, by - 3, 12, 1);
  box(g, ink, bx + 84, by - 7, 7, 8); box(g, m3, bx + 85, by - 6, 5, 6); box(g, '#e0b88c', bx + 85, by - 6, 1, 4);
  // the work song: scratched beats above the bench, read like a score: long, short, short, rest
  const sc = '#4f3c46', sl = '#2a1c24';
  for (let row = 0; row < 4; row++) {
    const y = 140 + row * 16;
    for (let i = 0, x = 700 + row * 3; i < 9; i++) {
      const beat = [2, 1, 1, 0][i % 4];
      if (beat === 2) { box(g, sl, x + 1, y + 1, 2, 9); box(g, sc, x, y, 2, 9); x += 7; }
      else if (beat === 1) { box(g, sl, x + 1, y + 4, 2, 6); box(g, sc, x, y + 3, 2, 6); x += 5; }
      else x += 9;
    }
  }
}
// The stairhead: the end of the bank above the drop to B4. The porter's harness chain is anchored
// here: an iron staple in the floor, the chain going down through a slot (B4 hangs from it).
function stairBay(g) {
  // the duct turns down into the floor: an elbow and a trunk descending
  box(g, ink, 60, 30, 30, 226); box(g, '#2b1d2a', 62, 30, 26, 226); box(g, '#3e2a35', 62, 30, 6, 226);
  for (let y = 60; y < 256; y += 34) { box(g, ink, 58, y, 34, 5); box(g, m1, 59, y + 1, 32, 3); box(g, m2, 59, y + 1, 32, 1); }
  plaque(g, 64, 120, 'B2', { s: 1 });
  // the anchor staple for the porter's harness, by the B4 drop (x 208-271)
  const sx = 150;
  box(g, ink, sx - 18, 236, 37, 20); box(g, m1, sx - 17, 237, 35, 18); box(g, m3, sx - 17, 237, 35, 1);
  for (const u of [-14, 12]) { box(g, ink, sx + u, 241, 3, 3); }
  oval(g, ink, sx, 232, 9, 9); oval(g, m2, sx, 232, 7, 7); oval(g, ink, sx, 232, 4, 4);
  chain(g, sx, 238, sx, 256, m3);
  // a lantern hung by the stairhead, unlit
  box(g, ink, 344, 120, 1, 40); box(g, ink, 340, 160, 9, 12); box(g, '#3a2c30', 341, 161, 7, 10); box(g, '#6a4a3a', 342, 163, 5, 6);
}

// --- the wall plane ------------------------------------------------------------------------------
function wall(g, P) {
  wallBase(g, P);
  // windows, one per bay, each its own shape; cut so the kilns show through
  const W = [
    () => { cut(g, arch(176, 70, 72, 90)); reveal(g, 176, 70, 72, 90, GLOW[0]); },                                 // 0: one small round-head
    () => { for (const x of [560, 640]) { cutRect(g, x, 60, 14, 70); reveal(g, x, 60, 14, 70, GLOW[1]); } },     // 1: two slots (eye between)
    () => { for (let y = 70; y < 190; y += 10) cutRect(g, 1060, y, 110, 6); reveal(g, 1060, 70, 110, 120, GLOW[2]); }, // 2: louvred, shut
    () => { cut(g, [1470, 200, 1478, 80, 1500, 60, 1540, 72, 1556, 54, 1590, 66, 1600, 200]); reveal(g, 1478, 64, 120, 136, GLOW[3]); }, // 3: broken out
    () => { const c = 2150; cut(g, arch(c - 150, 48, 300, 190)); },                                              // 4: the great arch (ribcage)
    () => { for (const x of [2420, 2620]) { cut(g, arch(x, 56, 120, 160)); reveal(g, x, 56, 120, 160, GLOW[5]); } }, // 5: twin arches
    () => { cut(g, arch(3040, 52, 280, 170)); reveal(g, 3040, 52, 280, 170, GLOW[6]); },                          // 6: one tall arch
  ];
  W.forEach(fn => fn());
  // the great arch's rim: ringed like the duct, cartilage over iron
  ring(g, ink, 2150, 198, 156, 7); ring(g, m0, 2150, 198, 155, 5); ring(g, m1, 2150, 197, 155, 1);
  for (let i = 0; i <= 14; i++) { const q = Math.PI - (i / 14) * Math.PI, x = Math.round(2150 + Math.cos(q) * 152), y = Math.round(198 - Math.sin(q) * 152); box(g, ink, x - 2, y - 2, 5, 5); box(g, m2, x - 1, y - 1, 3, 1); }
  cutRect(g, 1990, 200, 320, 60);
  // piers at the bay joints and inside the big bays
  for (const x of [300, 470, 950, 1430, 1916, 2380, 2582, 2860, 3020]) pier(g, x - 14, 28);
  duct(g, P);
  // bronchi from each working lung down to its base
  for (const x of [3000, 2470, 1528]) bronchus(g, x, 246);
  stairBay(g); quietBay(g); restBay(g); tornBay(g);
  // the foreman's whistle post in the double bay: a pipe with a lever and a stool
  box(g, ink, 2846, 110, 6, 146); box(g, m1, 2847, 110, 4, 146); box(g, ink, 2840, 104, 18, 8); box(g, m2, 2841, 105, 16, 2);
  box(g, ink, 2852, 130, 14, 3); box(g, m3, 2853, 130, 12, 1);
  box(g, ink, 2810, 232, 20, 4); box(g, '#4a3238', 2811, 233, 18, 1); box(g, ink, 2812, 236, 3, 20); box(g, ink, 2825, 236, 3, 20);
  // shift numbers cast on the lintel, one per bay, counting down toward B4
  for (let b = 0; b < 7; b++) plaque(g, b * BAY + 236, 50, String(7 - b), { s: 1 });
}

// --- the working bays' definitions ---------------------------------------------------------------
export const BAYS = [
  // the entry: a team of four, lung large, hottest light
  { px: 3170, py: 66, l0: 70, l1: 76, w: 92, h: 154, chain: 112, phase: 0, team: [{ lean: -1 }, { lean: 1, head: 1 }, { lean: 0, flip: true }, { lean: 2, knees: 6 }], brand: null },
  // the double bay, two separate rockers in counter-phase
  { px: 2540, py: 66, l0: 66, l1: 70, w: 84, h: 146, chain: 116, phase: 1.2, team: [{ lean: 1 }, { lean: -1, flip: true }, { lean: 2, head: 1 }] },
  { px: 2740, py: 70, l0: 64, l1: 66, w: 80, h: 140, chain: 112, phase: 0.55, team: [{ lean: -2, flip: true }, { lean: 1, knees: 6 }, { lean: 0 }] },
];
export const RIB = { cx: 2150, top: 66, phase: 0.8, team: [{ lean: -1, dy: 4 }, { lean: 2, flip: true }, { head: 1, dy: 6 }, { lean: 1, flip: true, dy: 2 }, { lean: -2, slump: 1 }] };

// Frame canvases: each covers its bay's moving parts. Four squeeze states.
const SQ = [0, 0.34, 0.67, 1];
function bake(f, S) {
  S.bays = BAYS.map(B => {
    const x0 = B.px - B.l0 - B.w / 2 - 14, x1 = B.px + B.l1 + 34, y0 = 40, y1 = FLOOR;
    return { B, x0, y0, frames: SQ.map(sq => plate(x1 - x0, y1 - y0, g => { g.translate(-x0, -y0); workBay(g, B, sq); })) };
  });
  const x0 = RIB.cx - 140, y0 = RIB.top - 10;
  S.rib = { x0, y0, frames: SQ.map(sq => plate(280, FLOOR - y0, g => { g.translate(-x0, -y0); ribBay(g, RIB, sq); })) };
}
// The district cycle: inhale (team drops), hold, exhale (team lifted), knock. 2.4 s.
function squeeze(t) {
  const p = ((t % 2.4) + 2.4) % 2.4;
  if (p < 0.8) return 1 - p / 0.8;          // inhale: squeezed -> full
  if (p < 1.2) return 0;                     // hold
  if (p < 2.0) return (p - 1.2) / 0.8;      // exhale
  return p < 2.15 ? 0.85 : 1;               // the knock: a small bounce at the bottom
}
function backLive(g, f, S) {
  const t = time(f), cx = f.cam.x, cy = f.cam.y;
  const draw = (o, w, ph) => {
    if (o.x0 - cx > 480 || o.x0 + w - cx < 0) return;
    const i = Math.min(3, Math.round(squeeze(t + ph) * 3));
    g.drawImage(o.frames[i], Math.round(o.x0 - cx), Math.round(o.y0 - cy));
  };
  for (const o of S.bays) draw(o, o.frames[0].width, o.B.phase);
  draw(S.rib, 280, RIB.phase);
  // the torn bay's stumble: once every few cycles a single limp twitch of the jammed beam's chain
}

// Shackles swinging in the rest bay (world plane, tiny).
function worldLive(g, f) {
  if (still(f)) return;
  const t = f.t || 0;
  for (let i = 0; i < 3; i++) {
    const x = 1130 + i * 12, sw = Math.round(Math.sin(t * 1.3 + i * 1.7) * 2);
    for (let y = 74; y < 120 + i * 8; y += 4) box(g, ink, x + Math.round(sw * (y - 74) / 50), y, 2, 3);
    box(g, ink, x + sw - 2, 120 + i * 8, 6, 3); box(g, m2, x + sw - 1, 120 + i * 8, 4, 1);
  }
}

export default room({
  sky, far, mid, wall, bake,
  k: { far: [0.2, 0.1], mid: [0.5, 0.4] },
  live: { back: backLive, world: worldLive },
});
