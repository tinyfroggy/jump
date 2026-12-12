// Room A7, Freight Lift (The Intake). See BIBLE.md §6 A7.
//
// A tall shaft, three cells. The cage (the lift prop, col 7, top cell) hangs on two cables that rise
// to a sheave housing under the head; on the far side of the shaft its counterweight, a stack of
// cast slabs, hangs in the middle cell on a chain that disappears upward. The shaft's own frame is an
// open riveted lattice (X-braced every 96 px); through it, the far wall of a bigger shaft beyond,
// cables and a few cold lights going down forever. The top cell opens east toward B1: the first warm
// light of the Vertebrae (#ed9d64) spills in from the door as hard bands, leaning down and left,
// warming the lattice it crosses. Lower cells stay cold and dark so the plank tops read.
// Human trace: the operator's call board by the cage, numbered bell pulls, a chalked tally.
// Live: the board's bell lamp strikes three times and pauses, as the bell far above does (dark
// under reduce motion / flashes). The cables are the lift prop's.
import { room, pal, stencil, lightBands } from '../districts/intake.js';
import { box, line, poly, dither, band, hash, at, time, still, ink } from '../districts/common.js';

const W = 480, H = 816;
const COLD = { b0: '#0c0e18', b1: '#121521', b2: '#181c2b', b3: '#212739', b4: '#2e364b', b5: '#435068', b6: '#626f82',
  rope: '#57534b', ropeL: '#77715f', wood: '#3a2f2c', woodL: '#4e3f38', chalk: '#4a5060' };
const WARM = { b0: '#2a1c1e', b1: '#3a2524', b2: '#4c302a', b3: '#683f31', b4: '#8c5a3e', b5: '#c07c4e', b6: '#ed9d64',
  rope: '#a07454', ropeL: '#d29a68', wood: '#7a4a34', woodL: '#a86a46', chalk: '#d29a68' };
const HALF = {};
for (const k of Object.keys(COLD)) HALF[k] = mid(COLD[k], WARM[k]);
function mid(a, b) {
  const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round((v + B[i]) / 2).toString(16).padStart(2, '0')).join('');
}
// warm bands from the B1 door (x 464-480, y 192-256), leaning down-left as they cross the shaft
const band3 = (y0, y1, dx, dy) => [480, y0, 480, y1, 480 - dx, y1 + dy, 480 - dx, y0 + dy];
const SHAFTS = [
  { pts: band3(186, 258, 470, 34), edge: 3, level: 1 },
  { pts: band3(196, 238, 470, 26), edge: 2, level: 2 },
];
const CAGE = { x: 120, top: 222 };            // the lift prop's cage: ~40 wide, 34 tall over row 15
const SHEAVE = { y: 96 };                     // the underside of the solid shoulder (cols 5-8)
const CW = { x: 404, top: 330, h: 72 };       // the counterweight, middle cell

// --- far: the bigger shaft beyond the lattice ----------------------------------------------------
function far(g, P) {
  band(g, [['#141826', 80], ['#10131e', 120], ['#0d1019', 200], ['#0a0c14', P.h]], 0, 0, P.w);
  // its far wall: tall plates, cables, a few cold lamps, dimmer as they go down
  for (let x = 6; x < P.w; x += 38) box(g, '#151927', x, 0, 1, P.h);
  for (const x of [60, 140, 300, 410]) { box(g, '#1d2232', x, 0, 1, P.h); box(g, '#252b3d', x + 3, 0, 1, P.h); }
  for (let y = 40, i = 0; y < P.h; y += 64, i++) {
    const d = y / P.h;
    for (const x of [86 + (i * 53) % 90, 300 + (i * 31) % 120]) {
      box(g, d < 0.4 ? '#c9c4aa' : d < 0.7 ? '#91a8a7' : '#44566d', x, y, d < 0.3 ? 2 : 1, d < 0.3 ? 2 : 1);
      if (d < 0.5) box(g, '#262d3f', x - 2, y + 3, 6, 1);
    }
  }
}

// --- the wall plane: an open riveted lattice -----------------------------------------------------
function member(g, R, x0, y0, x1, y1, t = 3) {
  line(g, ink, x0, y0, x1, y1, t + 2);
  line(g, R.b3, x0, y0, x1, y1, t);
  line(g, R.b4, x0, y0 - 1, x1, y1 - 1, 1);
}
function lattice(g, R) {
  // posts down both sides of the shaft (inside the walls' lines) and two mid posts
  for (const x of [88, 384]) {
    box(g, ink, x - 4, 0, 10, H); box(g, R.b3, x - 3, 0, 8, H); box(g, R.b4, x - 3, 0, 2, H); box(g, R.b2, x + 3, 0, 2, H);
    for (let y = 8; y < H; y += 12) box(g, R.b5, x + 1, y, 1, 1);
  }
  // X bracing between them every 96 px, horizontal ties
  for (let y = 0; y < H; y += 96) {
    member(g, R, 92, y, 380, y + 96); member(g, R, 380, y, 92, y + 96);
    box(g, ink, 84, y - 3, 310, 7); box(g, R.b3, 84, y - 2, 310, 5); box(g, R.b4, 84, y - 2, 310, 1);
    for (let x = 94; x < 384; x += 16) box(g, R.b5, x, y, 1, 1);
    // gusset plates at the crossings
    box(g, ink, 230, y + 42, 14, 14); box(g, R.b4, 231, y + 43, 12, 12); box(g, R.b5, 231, y + 43, 12, 1);
  }
  // the level number on each tie, big and worn
  for (const [y, n] of [[110, 'L3'], [398, 'L2'], [686, 'L1']]) { box(g, ink, 336, y - 2, 30, 15); box(g, R.b2, 337, y - 1, 28, 13); stencil(g, 339, y + 1, n, R.b5, 2); }
}
function board(g, R) {
  // the operator's call board on the left wall by the cage: a wooden board, numbered bell pulls, a
  // chalked tally of trips under it
  const X = 22, Y = 162;
  box(g, ink, X - 1, Y - 1, 54, 34); box(g, R.wood, X, Y, 52, 32); box(g, R.woodL, X, Y, 52, 1);
  for (let k = 0; k < 4; k++) {
    const x = X + 6 + k * 12;
    box(g, ink, x - 1, Y + 3, 7, 9); box(g, R.b2, x, Y + 4, 5, 7); stencil(g, x + 1, Y + 5, String(k + 1), R.b6);
    // the pull: a cord down from the board, a wooden handle
    const len = 22 + (k % 2) * 8 + (k === 2 ? -10 : 0);
    box(g, R.rope, x + 2, Y + 32, 1, len); box(g, ink, x + 1, Y + 32 + len, 3, 5); box(g, R.woodL, x + 1, Y + 32 + len, 2, 4);
  }
  // the bell lamp (lit by live), its socket here
  box(g, ink, X + 22, Y + 16, 8, 8); box(g, R.b1, X + 23, Y + 17, 6, 6);
  // tally under the board, rows of five
  for (let row = 0; row < 2; row++) for (let gp = 0; gp < 4 - row; gp++) {
    const x0 = X + gp * 12, y0 = Y + 40 + row * 10;
    for (let k = 0; k < 4; k++) box(g, R.chalk, x0 + k * 2, y0, 1, 6);
    line(g, R.chalk, x0 - 1, y0 + 5, x0 + 8, y0 + 1);
  }
}
function sheave(g, R) {
  // the housing under the head, over the cage: a drum, its brake, the cables leave from it
  const x = CAGE.x, y = SHEAVE.y;
  box(g, ink, x - 22, y, 44, 12); box(g, R.b3, x - 21, y, 42, 10); box(g, R.b4, x - 21, y, 42, 1);
  for (let k = 0; k < 3; k++) box(g, R.b5, x - 16 + k * 14, y + 4, 4, 4);
}
function counterweight(g, R) {
  // the chain from far above down to it
  for (let y = 0; y < CW.top; y += 4) { box(g, ink, CW.x - 1, y, 4, 4); box(g, y % 8 ? R.b4 : R.b5, CW.x, y + 1, 2, 2); }
  // its guide rails
  for (const x of [CW.x - 18, CW.x + 20]) { box(g, ink, x - 1, 0, 3, H); box(g, R.b3, x, 0, 1, H); }
  // the slabs in their frame
  const x0 = CW.x - 14, w = 30;
  box(g, ink, x0 - 2, CW.top - 2, w + 4, CW.h + 4);
  for (let k = 0; k < 6; k++) { const y = CW.top + k * 12; box(g, R.b3, x0, y, w, 11); box(g, R.b4, x0, y, w, 1); box(g, R.b1, x0, y + 10, w, 1); }
  box(g, R.b5, x0 + 2, CW.top + 1, w - 4, 1);
  stencil(g, x0 + 4, CW.top + 26, '4T', R.b5);
}

function paint(g, R) {
  lattice(g, R);
  counterweight(g, R);
  sheave(g, R);
  board(g, R);
}

function wall(g, P) {
  lightBands(g, P.w, P.h, paint, [COLD, HALF, WARM], SHAFTS);
  // the warm light's own air, faint, where it crosses the open shaft
  g.save(); g.globalAlpha = 0.07;
  poly(g, '#ed9d64', SHAFTS[0].pts); g.globalAlpha = 0.08; poly(g, '#ed9d64', SHAFTS[1].pts);
  g.restore();
}

// --- terrain: the warm light lands on the floor lip and the door's jambs -----------------------
function terrain(g, T) {
  for (let x = 16; x < 464; x++) {
    const d = (464 - x) / 448;
    if (!T.solid(x >> 4, 15) && T.solid(x >> 4, 16)) box(g, d < 0.5 ? '#f6c08e' : '#d8a07a', x, 256, 1, 1);
  }
  // the B1 door's lower jamb face
  for (let y = 256; y < 262; y++) box(g, '#a86a46', 464, y, 16, 1);
}

// --- live: the cables sing, the bell lamp strikes --------------------------------------------------
function backLive(g, f, S) {
  const t = time(f), calm = still(f), cam = f.cam; // the cables are the lift prop's own
  // the bell lamp on the board: three strikes, a pause (8 s)
  const ph = (t % 8);
  const on = (f.opts && f.opts.reduceFlashes) || calm ? false : [0, 0.7, 1.4].some(s => ph >= s && ph < s + 0.25);
  const p = at(cam, 1, 45, 179);
  box(g, on ? '#e4e0c4' : '#2e364b', p.x, p.y, 4, 4);
}

export default room({
  far, wall, terrain,
  k: { far: [0.3, 0.3], mid: [0.5, 0.4] },
  live: { back: backLive },
});
