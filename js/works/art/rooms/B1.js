// Room B1, Overlook Spine (The Vertebrae · The Bellows). See BIBLE.md §6 B1.
// The structural spine that carries the load of the Works. The shaft (cols 61–88, ten camera cells
// high) is the inside of a colossal vertebral column: the back wall is the stacked vertebral bodies,
// one per cell, with the discs between them; the ribs bow out of both walls; each body is numbered
// on a cast plate, T1 at the top to T9, and the corridor at the foot is T10, the overlook. Between
// the bodies, the intervertebral foramina open on the district: warm and low at the bottom, cold and
// thin at the top. The hoist lines run up the core; a load climbs and falls on the district's
// compulsory cycle (moves on the exhale, holds otherwise).
// Each vertebra has its own condition, so the climb is a sequence, never a stack of copies:
//   T1  the crown: the hoist head frame under the ceiling, cold light from above
//   T2  old repair plates riveted over the lamina
//   T3  a crack held by iron splint bands
//   T4  the B8 foramen: the shutter in the left wall framed as a bony opening with a lid
//   T5  the chalk height marks reach their highest here (90 rows up from the corridor floor)
//   T6  the memorial: a helmet tied to a climbing peg, a tally scratched beside it
//   T7  calm and dark, no ribs (the tracker drifts here)
//   T8  fused to T7: the spinous tip welded into it, iron straps across the gap
//   T9  the lowest vertebra of the shaft, warmest; the chalk marks start
//   T10 the overlook corridor: a loggia of openings on the district, the foot of the spine
import { room, pal, vertebra, BONE, LEATHER, seg, chain, digits, plaque, pegs, hoist } from '../districts/vertebrae.js';
import { box, line, poly, oval, ring, band, dither, hash, plate, time, still, ink, milk, TILE } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
const copper = '#a2563f', web = '#16101d';
const CELL = 272, SX0 = 976, SX1 = 1424, SCX = 1200;      // the shaft's walls and axis
const CORR = 153 * TILE;                                   // the corridor ceiling line
// Bone ramps from cold (top) to warm (bottom): the heat of the corridor rises into the spine.
const COLD = ['#120e17', '#1d1723', '#2a2230', '#3c3442', '#5a5060'];
const WARM = ['#170e15', '#261820', '#38242a', '#563a38', '#865a48'];
const mixc = (a, b, u) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * u).toString(16).padStart(2, '0')).join(''); };
const toneAt = gy => { const u = Math.max(0, Math.min(1, gy / 9)); return COLD.map((c, i) => mixc(c, WARM[i], u)); };

// --- far: the district seen through the foramina, cold at the top, furnaces at the bottom --------
function far(g, P) {
  const H = P.h;
  for (let y = 0; y < H; y += 4) {
    const u = y / H, c = u < 0.5 ? mixc('#2e2638', '#4a2a40', u * 2) : mixc('#4a2a40', '#a05250', (u - 0.5) * 2);
    box(g, c, 0, y, P.w, 4);
  }
  // other spines in the distance: tall pale columns, segmented
  for (let i = 0, x = 6; x < P.w; i++) {
    const w = 10 + Math.floor(hash(i, 11) * 8);
    box(g, '#2b1a2c', x, 0, w, H);
    for (let y = Math.floor(hash(i, 12) * 30); y < H; y += 26 + Math.floor(hash(i, 13) * 8)) { box(g, '#3d2434', x - 2, y, w + 4, 4); box(g, '#533247', x - 2, y, w + 4, 1); }
    x += w + 30 + Math.floor(hash(i, 14) * 40);
  }
  // the furnace glow at the foot
  band(g, [['#6a3446', 3], ['#844451', 3], ['#ba6150', 2], ['#844451', 6]], 0, P.y(2690), P.w);
}

// --- the shaft wall: one vertebra per cell -------------------------------------------------------
// Seen from inside the column, each cell is one vertebra seen from behind (the district motif, at
// its largest): transverse processes reaching into both walls, the lamina in the middle, and the
// spinous process pointing down over the next vertebra like a shingle. Between them the dark
// interlaminar gaps, strung with ligament.
const VCY = 104;                               // the lamina's centre within a cell
function gapFill(g, P) {
  box(g, '#0c080e', SX0, 0, SX1 - SX0, P.h);
  for (let i = 0; i < 260; i++) { const x = SX0 + Math.floor(hash(i, 3) * (SX1 - SX0)), y = Math.floor(hash(i, 4) * 2440); box(g, '#1e1612', x, y, 1, 10 + Math.floor(hash(i, 5) * 20)); }
}
function bigVertebra(g, gy, T) {
  const cy = gy * CELL + VCY, cx = SCX;
  // the transverse processes: a broad wing from wall to wall, the tips rising into the walls
  const wing = [];
  for (let i = 0; i <= 28; i++) { const u = i / 28, x = Math.round(SX0 + u * (SX1 - SX0)), d = Math.abs(u - 0.5) * 2; wing.push([x, Math.round(cy - 34 - d * d * 26)]); }
  const under = wing.map(([x, y]) => [x, y + 40 - Math.round(Math.abs((x - cx) / (SX1 - SX0)) * 18)]).reverse();
  poly(g, ink, [...wing.flat(), ...under.flat()].map((v, i) => v + (i % 2 ? (i < 58 ? -2 : 2) : 0)));
  poly(g, T[1], [...wing.flat(), ...under.flat()]);
  for (let i = 0; i < 28; i++) { seg(g, wing[i][0], wing[i][1] + 1, wing[i + 1][0], wing[i + 1][1] + 1, 1, T[2]); seg(g, under[i][0], under[i][1] - 2, under[i + 1][0], under[i + 1][1] - 2, 2, T[2]); seg(g, under[i][0], under[i][1] - 1, under[i + 1][0], under[i + 1][1] - 1, 1, T[3]); }
  // the superior articular processes: two short oblique stubs with flat facets, leaning outward
  for (const d of [-1, 1]) {
    const x = cx + d * 70;
    poly(g, ink, [x - 14, cy - 30, x + 14, cy - 30, x + 12 + d * 10, cy - 70, x - 12 + d * 10, cy - 64]);
    poly(g, T[1], [x - 12, cy - 31, x + 12, cy - 31, x + 10 + d * 10, cy - 68, x - 10 + d * 10, cy - 62]);
    seg(g, x - 10 + d * 10, cy - 63, x + 10 + d * 10, cy - 68, 2, T[3]);
  }
  // the lamina: a roof between the wings, narrowing down into the spinous process
  const lam = [cx - 96, cy - 36, cx - 40, cy - 54, cx + 40, cy - 54, cx + 96, cy - 36, cx + 70, cy + 14, cx + 34, cy + 50, cx - 34, cy + 50, cx - 70, cy + 14];
  poly(g, ink, lam.map((v, i) => v + (i % 2 ? (v > cy ? 2 : -2) : (v > cx ? 2 : v < cx ? -2 : 0))));
  poly(g, T[1], lam);
  poly(g, T[2], [cx - 80, cy - 30, cx - 36, cy - 44, cx + 36, cy - 44, cx + 80, cy - 30, cx + 60, cy + 8, cx + 28, cy + 40, cx - 28, cy + 40, cx - 60, cy + 8]);
  seg(g, cx - 70, cy + 14, cx - 34, cy + 50, 1, T[4]); seg(g, cx + 70, cy + 14, cx + 34, cy + 50, 1, T[4]);
  seg(g, cx - 60, cy + 10, cx - 30, cy + 38, 1, T[3]); seg(g, cx + 60, cy + 10, cx + 30, cy + 38, 1, T[3]);
  // the ridge where the two laminae meet, down the middle
  box(g, T[1], cx - 1, cy - 44, 3, 84); box(g, T[3], cx - 1, cy - 44, 1, 84);
  // the spinous process, down over the next vertebra
  const tip = cy + 190;
  poly(g, ink, [cx - 32, cy + 38, cx + 32, cy + 38, cx + 14, tip - 6, cx + 6, tip + 2, cx - 6, tip + 2, cx - 14, tip - 6]);
  poly(g, T[2], [cx - 30, cy + 42, cx + 30, cy + 42, cx + 12, tip - 6, cx + 5, tip, cx - 5, tip, cx - 12, tip - 6]);
  poly(g, T[1], [cx + 2, cy + 50, cx + 28, cy + 44, cx + 12, tip - 6, cx + 5, tip]);
  seg(g, cx - 12, tip - 6, cx - 4, tip, 1, T[4]); seg(g, cx - 28, cy + 46, cx - 12, tip - 8, 1, T[3]);
  // bone grain: a few long strokes, hashed
  for (let i = 0; i < 10; i++) { const x = cx - 70 + Math.floor(hash(i, gy, 31) * 140), y = cy - 40 + Math.floor(hash(i, gy, 32) * 70); box(g, T[1], x, y, 1, 6 + Math.floor(hash(i, gy, 33) * 10)); }
}
// A rib bowing out of a wall from a transverse tip: out, down, and back into the wall.
function rib(g, y, dir, T, reach = 40) {
  const x0 = dir < 0 ? SX0 : SX1;
  const pts = [];
  for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push([Math.round(x0 - dir * Math.sin(u * Math.PI) * reach), Math.round(y + u * 120 - Math.sin(u * Math.PI) * 14)]); }
  for (const [w, c, dy] of [[8, ink, 0], [5, T[1], 0], [1, T[3], 2]]) for (let i = 0; i < 20; i++) seg(g, pts[i][0], pts[i][1] + dy, pts[i + 1][0], pts[i + 1][1] + dy, w, c);
}
// The numbered cast plate on each lamina.
function bodyPlate(g, gy) { plaque(g, SCX - 10, gy * CELL + VCY - 20, 'T' + (gy + 1)); }

// The foramina: openings at each disc level near both walls, cut through so the far plane shows.
function cutForamen(g, cx, cy) {
  g.globalCompositeOperation = 'destination-out';
  for (let y = -16; y <= 16; y++) { const w = Math.round(12 * Math.sqrt(1 - (y / 17) ** 2)); box(g, '#000', cx - w, cy + y, 2 * w, 1); }
  g.globalCompositeOperation = 'source-over';
}
function foramenRim(g, cx, cy, T) {
  for (let y = -17; y <= 17; y++) { const w = Math.round(13 * Math.sqrt(Math.max(0, 1 - (y / 18) ** 2))); box(g, ink, cx - w - 1, cy + y, 2, 1); box(g, ink, cx + w - 1, cy + y, 2, 1); }
}
// The conditions.
function repairPlates(g, y0) {
  for (const [x, y, w, h] of [[SCX - 80, y0 + VCY - 10, 44, 34], [SCX + 30, y0 + VCY + 20, 40, 30], [SX1 - 110, y0 + 70, 46, 22]]) {
    box(g, ink, x - 1, y - 1, w + 2, h + 2); box(g, m0, x, y, w, h); box(g, m1, x, y, w, 1); box(g, '#3a2836', x, y + h - 2, w, 1);
    for (let xx = x + 4; xx < x + w - 2; xx += 10) { box(g, ink, xx, y + 3, 2, 2); box(g, ink, xx, y + h - 5, 2, 2); }
  }
}
function splint(g, y0, T) {
  // a crack running diagonally across the body, held by three iron bands bolted to the walls
  const pts = [[SCX - 90, y0 + 70], [SCX - 40, y0 + 96], [SCX - 10, y0 + 92], [SCX + 30, y0 + 130], [SCX + 84, y0 + 150]];
  for (let i = 0; i < pts.length - 1; i++) { seg(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3, ink); seg(g, pts[i][0], pts[i][1] + 2, pts[i + 1][0], pts[i + 1][1] + 2, 1, T[3]); }
  for (const y of [y0 + 76, y0 + 120]) {
    box(g, ink, SCX - 100, y - 1, 200, 9); box(g, m1, SCX - 99, y, 198, 7); box(g, m2, SCX - 99, y, 198, 1); box(g, copper, SCX - 99, y + 6, 198, 1);
    for (const x of [SCX - 96, SCX + 92]) { box(g, ink, x, y + 2, 3, 3); box(g, m3, x, y + 2, 1, 1); }
  }
}
function fusedSeam(g, gy, T) {
  // T7 and T8 fused: the spinous tip of T7 welded into T8's lamina with a heavy bead, and iron
  // straps across the gap on both sides
  const y = (gy + 1) * CELL + VCY - 76;
  for (let x = SCX - 30; x < SCX + 30; x += 3) { const h = 3 + ((x * 7) % 5 === 0 ? 2 : 0); box(g, ink, x, y - h, 3, 2 * h); box(g, '#6a4a3e', x, y - h + 1, 2, 1); }
  for (const dx of [-120, 120]) { box(g, ink, SCX + dx - 8, y - 60, 17, 90); box(g, m0, SCX + dx - 7, y - 59, 15, 88); box(g, m1, SCX + dx - 7, y - 59, 1, 88); for (const yy of [y - 52, y + 18]) box(g, ink, SCX + dx - 1, yy, 3, 3); }
}
function memorial(g, x, y) {
  // a helmet tied to a peg with a strip of cloth; a tally of five scratched next to it
  box(g, ink, x - 1, y - 1, 9, 4); box(g, m2, x, y, 7, 2); box(g, '#e0a676', x, y, 5, 1);
  seg(g, x + 3, y + 3, x + 3, y + 10, 1, '#8a6a52'); seg(g, x + 4, y + 3, x + 7, y + 8, 1, '#a87a5a');
  const hx = x + 3, hy = y + 17;
  for (let i = -8; i <= 8; i++) { const h = Math.round(7 * Math.sqrt(1 - (i / 9) ** 2)); box(g, ink, hx + i, hy - h - 1, 1, h + 2); box(g, '#5e4a40', hx + i, hy - h, 1, h); }
  box(g, ink, hx - 10, hy, 21, 3); box(g, '#7a6250', hx - 9, hy, 19, 1); box(g, '#9a7e66', hx - 5, hy - 6, 4, 1);
  box(g, '#3a2c2a', hx + 2, hy - 4, 3, 3);    // a dent
  for (let i = 0; i < 4; i++) box(g, '#8a7e6c', x + 18 + i * 3, y + 4, 1, 7); seg(g, x + 16, y + 10, x + 30, y + 4, 1, '#8a7e6c');
}
function crown(g, T) {
  // the hoist head frame under the ceiling: a cross beam, two sheaves, the lines going down
  box(g, ink, SX0 + 70, 18, SX1 - SX0 - 140, 14); box(g, m1, SX0 + 71, 19, SX1 - SX0 - 142, 12); box(g, m2, SX0 + 71, 19, SX1 - SX0 - 142, 1); box(g, copper, SX0 + 71, 30, SX1 - SX0 - 142, 1);
  for (const x of [SCX - 12, SCX + 12]) { oval(g, ink, x, 40, 12, 12); oval(g, m1, x, 40, 11, 11); oval(g, m0, x, 40, 7, 7); oval(g, ink, x, 40, 2, 2); box(g, ink, x - 2, 30, 5, 8); }
  // cold light from a slot above (the only daylight in the district): pale bars down the wall
  for (const [x, w] of [[SX0 + 120, 6], [SX0 + 136, 3], [SX1 - 150, 5]]) dither(g, '#4e4a5a', x, 32, w, 120, 0);
}
function chalkMarks(g) {
  // height marks on the left wall of the shaft, counted from the corridor floor in tens of rows
  const chalk = '#9a8e80';
  for (let n = 1; n <= 9; n++) {
    const y = 2704 - n * 160; if (y < 1200) break;
    box(g, chalk, SX0 + 8, y, 14, 1); digits(g, SX0 + 26, y - 2, String(n * 10), chalk);
    if (n === 4 || n === 7) { box(g, chalk, SX0 + 8, y + 6, 10, 1); box(g, chalk, SX0 + 9, y + 9, 6, 1); }   // two names, now only strokes
  }
}

// --- the corridor (T10): the overlook ---------------------------------------------------------------
function loggia(g, T) {
  const top = CORR + 16, floor = 2704;
  box(g, T[1], 0, top, SX1, floor - top);
  // the openings: arches of different widths; the far plane shows through
  const OPEN = [[70, 120], [250, 90], [400, 150], [620, 110], [790, 140]];
  g.globalCompositeOperation = 'destination-out';
  for (const [x, w] of OPEN) { const y = top + 26, h = floor - 40 - y, r = w / 2; for (let yy = 0; yy < h; yy++) { const d = yy < r ? Math.round(r - Math.sqrt(r * r - (r - yy) ** 2)) : 0; box(g, '#000', x + d, y + yy, w - 2 * d, 1); } }
  g.globalCompositeOperation = 'source-over';
  for (const [x, w] of OPEN) {
    const y = top + 26, h = floor - 40 - y;
    box(g, ink, x - 3, y + h, w + 6, 4); box(g, '#c0704a', x - 2, y + h, w + 4, 1);     // the lit sill
    // the piers between openings: transverse processes, each capped with a small vertebra
    box(g, ink, x - 8, y - 6, 6, h + 10); box(g, T[2], x - 7, y - 6, 4, h + 10);
    vertebra(g, x - 5, y - 12, 0.6, [ink, T[1], T[2], T[3], T[4]]);
  }
  // the foot of the spine: T10 rests on an iron saddle over the corridor's right end
  // the foot of the spine: T10, the last vertebra, seen from below the shaft
  bigVertebra(g, 9, T); bodyPlate(g, 9);
}

function wall(g, P) {
  box(g, '#120c14', 0, 0, P.w, P.h);
  gapFill(g, P);
  // ribs first (behind), from the transverse tips into the walls; T6 stays calm for the tracker
  for (let gy = 0; gy < 9; gy++) {
    if (gy === 6) continue;
    const T = toneAt(gy), y = gy * CELL + VCY - 40;
    rib(g, y, -1, T, 30 + (gy % 3) * 6); rib(g, y, 1, T, 34 + ((gy + 1) % 3) * 6);
  }
  // the vertebrae, lowest first, so each spinous process lies over the one below
  for (let gy = 8; gy >= 0; gy--) { const T = toneAt(gy); bigVertebra(g, gy, T); bodyPlate(g, gy); }
  // the hoist lines up the core, guided at each gap
  for (const x of [SCX - 12, SCX + 12]) { box(g, ink, x - 1, 40, 3, 2560); box(g, m1, x, 40, 1, 2560); }
  for (let gy = 1; gy < 10; gy++) { const y = gy * CELL + 8; box(g, ink, SCX - 20, y - 3, 41, 7); box(g, m1, SCX - 19, y - 2, 39, 5); box(g, m2, SCX - 19, y - 2, 39, 1); }
  // the conditions
  crown(g, toneAt(0));
  repairPlates(g, 1 * CELL);
  splint(g, 2 * CELL, toneAt(2));
  fusedSeam(g, 6, toneAt(7));
  chalkMarks(g);
  pegs(g, SX0 + 2, 5 * CELL + 30, 6 * CELL - 30, 26, 5); pegs(g, SX1 - 12, 3 * CELL + 40, 4 * CELL - 40, 24, 9); pegs(g, SX1 - 12, 7 * CELL + 30, 8 * CELL - 20, 28, 13);
  memorial(g, SX0 + 2, 5 * CELL + 30 + 26 * 2);
  loggia(g, toneAt(9));
  // the intervertebral foramina, near both walls between the wings, cut so the district shows
  for (let gy = 1; gy < 9; gy++) for (const cx of [SX0 + 26, SX1 - 26]) { if (gy === 7) continue; const cy = gy * CELL + 18; cutForamen(g, cx, cy); foramenRim(g, cx, cy, toneAt(gy)); }
}

// --- terrain: the B8 shutter framed as a bony foramen with a lid (left wall, rows 63–66) ----------
function terrain(g) {
  const cx = 60 * TILE + 8, cy = 65 * TILE, T = toneAt(4);
  for (let y = -46; y <= 46; y++) {
    const w = Math.round(22 * Math.sqrt(Math.max(0, 1 - (y / 47) ** 2)));
    box(g, ink, cx - w - 6, cy + y, 6, 1); box(g, T[3], cx - w - 5, cy + y, 3, 1);
  }
  // the lid: a hinged bone plate swung up above the opening
  poly(g, ink, [cx - 30, cy - 50, cx + 2, cy - 54, cx + 4, cy - 46, cx - 28, cy - 40]); poly(g, T[3], [cx - 28, cy - 49, cx + 1, cy - 53, cx + 2, cy - 48, cx - 27, cy - 43]);
  box(g, ink, cx - 32, cy - 48, 5, 5); box(g, m2, cx - 31, cy - 47, 3, 3);
  plaque(g, cx - 56, cy - 26, 'B8');
}

// --- live: the hoist load on the compulsory cycle -------------------------------------------------
const CYCLE = 2.4, MOVE = 0.8, TRAVEL = 34;          // a full climb takes TRAVEL cycles
function loadY(t) {
  const n = Math.floor(t / CYCLE), fr = Math.min(1, (t - n * CYCLE) / MOVE), s = n + fr;
  const p = (s % (2 * TRAVEL)) / TRAVEL, u = p < 1 ? p : 2 - p;
  return Math.round(2560 - u * 2440);
}
function backLive(g, f) {
  const cam = f.cam, y = still(f) ? 1400 : loadY(time(f)), x = SCX + 12;
  if (y < cam.y - 40 || y > cam.y + 320) return;
  const sx = x - Math.round(cam.x), sy = y - Math.round(cam.y);
  // the hook and a crate of castings on it
  box(g, ink, sx - 2, sy - 8, 5, 10); box(g, m2, sx - 1, sy - 7, 3, 8);
  box(g, ink, sx - 14, sy + 2, 29, 22); box(g, '#3a2a2a', sx - 13, sy + 3, 27, 20); box(g, '#5a4034', sx - 13, sy + 3, 27, 2); box(g, ink, sx - 13, sy + 12, 27, 1);
  for (const dx of [-9, 3]) { box(g, '#6e4a44', sx + dx, sy + 6, 6, 4); box(g, '#9a6a54', sx + dx, sy + 6, 6, 1); }
  seg(g, sx, sy + 2, sx - 13, sy + 3, 1, m2); seg(g, sx, sy + 2, sx + 14, sy + 3, 1, m2);
}

export default room({ far, wall, terrain, k: { far: [0.2, 0.08], mid: [0.5, 0.4] }, live: { back: backLive } });
