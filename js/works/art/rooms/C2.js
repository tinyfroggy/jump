// Room C2, Technician's Post (The Registry). See BIBLE.md §6 C2.
// The warmest room of the Registry. At the bottom left the technician keeps a post by the rest lamp:
// a cot, a kettle, a note pinned under the horn. The landmark is the shift-call horn: a speaking
// horn of stitched hide on an iron bracket, with a lever marked by one worn notch. The being called
// the shift changes through it. Its tube climbs the whole back wall into the ceiling; above, through
// the open gallery, the same tubes cross the Registry's shaft to smaller and smaller horns.
// To the right the index drum the technician maintains turns one card at a time.
import { room, pal, membrane, backWall, spines, shelf, SKIN, WALL, taper } from '../districts/registry.js';
import { box, line, poly, oval, ring, band, dither, hash, time, still, at, ink, plate } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
// Hide, cured dark, the bell lit warm by the lamp on its lower lip.
const HIDE = ['#1d1620', '#36262e', '#5a3f3e', '#86604f', '#b48a68'];
const TX = 100;                 // the speaking tube's axis on the back wall (col 6)
const BELL = { x: 58, y: 402 }; // the horn's mouth centre (left wall, above the cot)
const DRUM = { x: 322, y: 372, r: 46 };

// --- far: the Registry's shaft seen through the upper gallery ------------------------------------
function far(g, P) {
  const s = pal.sky;
  // stacks in the distance: tall dark blocks with ruled shelves, paler toward the membrane band
  for (let x = P.margin - 20, i = 0; x < P.w; x += 46 + (i % 3) * 8, i++) {
    const top = P.margin + 10 + Math.floor(hash(i, 4) * 30), w = 30 + (i % 2) * 6;
    box(g, '#1a2230', x, top, w, P.h);
    for (let y = top + 6; y < P.h; y += 5) box(g, '#222c3a', x + 2, y, w - 4, 1);
  }
  // the membrane band at mid height behind them
  for (let x = P.margin + 8, i = 0; x < P.w; x += 74, i++) membrane(g, x, P.y(140) - 40, 14, 70, i + 21, ['#243440', '#36515b', '#4a6a66', '#2c3f48']);
  // speaking tubes crossing the shaft, with small horn mouths (the shift calls reached everywhere)
  for (let k = 0; k < 4; k++) {
    const y = P.margin + 40 + k * 46, c = k % 2 ? '#2c3a48' : '#33414c';
    box(g, c, 0, y, P.w, 2);
    for (let x = 30 + k * 37, j = 0; x < P.w; x += 120 + k * 10, j++) {
      const s = (j + k) % 2 ? 1 : -1, hl = 3 + k;
      box(g, c, x, y, 2, 6 + k * 2);
      const yy = y + 6 + k * 2;
      poly(g, c, [x, yy - 1, x + s * hl, yy - 1, x + s * (hl + 4), yy - 4, x + s * (hl + 4), yy + 4, x + s * hl, yy + 1, x, yy + 1]);
      box(g, '#141a24', x + s * (hl + 4), yy - 3, 1, 7);
    }
  }
}

// --- mid: one tube across the shaft at half distance, its horn turned down toward the stacks ------
function mid(g, P) {
  const y = P.y(84), c = ['#151b27', '#243041', '#2f3b4c', '#3b4758'];
  box(g, c[0], 0, y - 1, P.w, 7); box(g, c[1], 0, y, P.w, 5); box(g, c[2], 0, y, P.w, 1);
  for (let x = 0; x < P.w; x += 4) box(g, c[0], x, y + 1, 1, 4);
  for (const [wx, s] of [[330, -1], [620, 1]]) {
    const x = P.x(wx);
    box(g, c[0], x - 3, y + 5, 7, 22); box(g, c[1], x - 2, y + 5, 5, 22);
    poly(g, c[0], [x - 4, y + 26, x + 4, y + 26, x + s * 20 + 4, y + 40, x + s * 20 - 4, y + 52, x - 4, y + 34]);
    poly(g, c[1], [x - 3, y + 27, x + 3, y + 27, x + s * 19 + 2, y + 41, x + s * 19 - 3, y + 50, x - 3, y + 33]);
    oval(g, c[0], x + s * 20, y + 46, 3, 7); oval(g, '#0f131c', x + s * 20, y + 46, 2, 6);
  }
}

// --- wall --------------------------------------------------------------------------------------
function walls(g) {
  backWall(g, 0, 0, 480, 544, 23);
  // the upper gallery: an open frame onto the shaft (the far plane shows through the hole)
  g.clearRect(150, 18, 290, 226);
  box(g, ink, 146, 14, 4, 234); box(g, m1, 147, 14, 2, 234); box(g, m2, 147, 14, 1, 234);
  box(g, ink, 440, 14, 4, 234); box(g, m1, 441, 14, 2, 234);
  box(g, ink, 146, 244, 298, 5); box(g, m1, 146, 245, 298, 2); box(g, m2, 146, 245, 298, 1);
  // a ruled rail across the gallery at sill height, broken in the middle
  box(g, ink, 150, 206, 120, 3); box(g, m1, 150, 206, 120, 1);
  box(g, ink, 300, 210, 140, 3); box(g, m1, 300, 210, 140, 1);
  line(g, ink, 270, 207, 284, 222, 2);
}

// The speaking tube: hide stitched over a spiral wire, from the ceiling to the horn's throat.
function tube(g) {
  const seg = (x, y0, y1) => {
    box(g, ink, x - 4, y0, 9, y1 - y0);
    box(g, HIDE[1], x - 3, y0, 7, y1 - y0);
    box(g, HIDE[2], x - 3, y0, 2, y1 - y0);
    for (let y = y0 + 2; y < y1; y += 5) { box(g, ink, x - 3, y, 7, 1); box(g, HIDE[3], x - 3, y - 1, 2, 1); }
  };
  seg(TX, 16, 344);
  // the elbow and the run across to the horn on the left wall
  oval(g, ink, TX - 2, 348, 7, 7); oval(g, HIDE[1], TX - 2, 348, 6, 6); box(g, HIDE[2], TX - 6, 344, 4, 2);
  box(g, ink, BELL.x + 18, 344, TX - BELL.x - 20, 9); box(g, HIDE[1], BELL.x + 18, 345, TX - BELL.x - 20, 7); box(g, HIDE[2], BELL.x + 18, 345, TX - BELL.x - 20, 2);
  for (let x = BELL.x + 20; x < TX - 4; x += 5) box(g, ink, x, 345, 1, 7);
  // it drops to the throat of the horn
  oval(g, ink, BELL.x + 16, 352, 7, 7); oval(g, HIDE[1], BELL.x + 16, 352, 6, 6);
  seg(BELL.x + 16, 356, 386);
  // iron clamps every cell's height, bolted to the wall
  for (const y of [40, 120, 200, 286]) { box(g, ink, TX - 7, y, 15, 5); box(g, m2, TX - 6, y + 1, 13, 1); box(g, m3, TX - 6, y + 1, 2, 1); }
}

// The horn: a bell of stitched hide opening toward the room, on an iron bracket, with a lever.
function horn(g) {
  const { x, y } = BELL;
  // bracket from the wall
  box(g, ink, 16, y + 18, 34, 5); box(g, m1, 17, y + 19, 32, 2); box(g, m2, 17, y + 19, 32, 1);
  line(g, ink, 18, y + 40, 46, y + 21, 3); line(g, m1, 19, y + 39, 46, y + 22, 1);
  // the throat bends from the tube into the bell, which flares to the right
  taper(g, x + 16, y - 16, x + 8, y + 2, 4, 6, HIDE, 1);
  poly(g, ink, [x + 2, y - 6, x + 14, y - 4, x + 38, y - 22, x + 41, y - 20, x + 41, y + 24, x + 38, y + 26, x + 14, y + 10, x + 2, y + 8]);
  poly(g, HIDE[1], [x + 3, y - 5, x + 14, y - 3, x + 37, y - 20, x + 39, y - 19, x + 39, y + 23, x + 37, y + 24, x + 14, y + 9, x + 3, y + 7]);
  poly(g, HIDE[2], [x + 3, y + 1, x + 14, y + 2, x + 37, y + 6, x + 37, y + 24, x + 14, y + 9, x + 3, y + 7]);   // lit from the lamp below
  line(g, HIDE[3], x + 14, y + 9, x + 37, y + 24);
  // the seams of the hide: two stitched lines running out along the bell
  for (const [a, b] of [[[x + 6, y - 2], [x + 37, y - 12]], [[x + 6, y + 4], [x + 37, y + 12]]]) {
    line(g, HIDE[0], a[0], a[1], b[0], b[1]);
    for (let i = 0; i <= 6; i++) { const u = a[0] + ((b[0] - a[0]) * i) / 6, v = a[1] + ((b[1] - a[1]) * i) / 6; box(g, '#c9b796', Math.round(u), Math.round(v) - 1, 1, 3); }
  }
  // the mouth, seen a little from the side: a rim, and inside it a stretched skin like an eardrum
  oval(g, ink, x + 41, y + 2, 9, 25);
  oval(g, HIDE[2], x + 41, y + 2, 8, 24);
  oval(g, '#120d14', x + 42, y + 2, 6, 21);
  oval(g, '#3a2a30', x + 43, y + 6, 3, 12);       // the drum of skin stretched in the throat
  box(g, '#4d3a3c', x + 44, y + 3, 1, 6);
  box(g, HIDE[4], x + 46, y + 14, 2, 10);         // the lamp on the lower rim
  box(g, HIDE[3], x + 44, y + 24, 3, 2);
  box(g, HIDE[3], x + 40, y - 22, 2, 3);
  // the lever: an iron arm with a worn grip, and one notch filed into the plate behind it
  box(g, ink, x + 2, y + 28, 22, 14); box(g, m1, x + 3, y + 29, 20, 12); box(g, m2, x + 3, y + 29, 20, 1);
  box(g, '#cfc3a0', x + 7, y + 33, 3, 1);         // the single worn mark
  line(g, ink, x + 14, y + 35, x + 26, y + 16, 3); line(g, m3, x + 14, y + 34, x + 25, y + 17, 1);
  oval(g, ink, x + 27, y + 15, 3, 3); oval(g, '#8a6a52', x + 27, y + 15, 2, 2); box(g, '#c7a47a', x + 26, y + 13, 2, 1);
}

// The post: the cot under the horn, the note, the kettle on its bench by the lamp.
function post(g) {
  // the cot: an iron frame, a thin mattress, a grey blanket folded square at the foot
  const cx = 18, cy = 448;
  box(g, ink, cx, cy - 14, 62, 4); box(g, m1, cx + 1, cy - 14, 60, 1);
  for (const dx of [2, 56]) { box(g, ink, cx + dx, cy - 12, 3, 12); box(g, m1, cx + dx + 1, cy - 11, 1, 10); }
  box(g, ink, cx + 1, cy - 20, 60, 7); box(g, '#4a4552', cx + 2, cy - 19, 58, 5); box(g, '#5f5a66', cx + 2, cy - 19, 58, 1);
  box(g, ink, cx + 40, cy - 26, 20, 7); box(g, '#5e6a74', cx + 41, cy - 25, 18, 5); box(g, '#7d8a90', cx + 41, cy - 25, 18, 1); box(g, '#4a5560', cx + 41, cy - 22, 18, 1);
  box(g, ink, cx + 3, cy - 24, 13, 5); box(g, '#8c8270', cx + 4, cy - 23, 11, 3);          // a pillow of folded paper sacks
  // the note pinned under the horn: a small sheet, a nail, three lines of writing, one underlined
  const nx = 50, ny = 372;
  box(g, ink, nx - 1, ny - 1, 14, 20); box(g, '#b9ae92', nx, ny, 12, 18); box(g, '#d6ccad', nx, ny, 12, 1);
  for (const [v, w] of [[4, 9], [8, 7], [12, 9]]) box(g, '#4a4040', nx + 2, ny + v, w, 1);
  box(g, '#7a2c3c', nx + 2, ny + 14, 8, 1);
  box(g, ink, nx + 6, ny - 2, 2, 3); box(g, m3, nx + 6, ny - 2, 1, 1);
  // the bench by the lamp, the kettle on a ring, a cup
  const bx = 120, by = 448;
  box(g, ink, bx, by - 18, 34, 4); box(g, m1, bx + 1, by - 18, 32, 1); box(g, '#3c3540', bx + 1, by - 17, 32, 2);
  for (const dx of [2, 29]) box(g, ink, bx + dx, by - 14, 3, 14);
  const kx = bx + 12, ky = by - 18;
  oval(g, ink, kx, ky - 7, 8, 7); oval(g, '#5d6a72', kx, ky - 7, 7, 6); oval(g, '#7f8d92', kx - 2, ky - 9, 3, 2);
  box(g, ink, kx - 8, ky - 3, 17, 3); box(g, '#46525c', kx - 7, ky - 3, 15, 1);
  line(g, ink, kx + 6, ky - 9, kx + 12, ky - 13, 2); box(g, ink, kx - 4, ky - 16, 9, 2); box(g, ink, kx - 1, ky - 18, 3, 2);
  box(g, ink, bx + 25, ky - 6, 6, 6); box(g, '#8a8478', bx + 26, ky - 5, 4, 4); box(g, '#b7ae9a', bx + 26, ky - 5, 4, 1);
}

// The index drum: a wheel of cards on an axle, like a card file the size of a cart wheel. The cards
// are hide; they stand out past the iron discs in a ragged fringe, some raised, a few missing.
function drum(g) {
  const { x, y, r } = DRUM;
  // the stand
  box(g, ink, x - 5, y, 10, 448 - y); box(g, m1, x - 4, y, 8, 448 - y); box(g, m2, x - 4, y, 2, 448 - y);
  poly(g, ink, [x - 28, 448, x + 28, 448, x + 12, 432, x - 12, 432]); poly(g, m0, [x - 25, 447, x + 25, 447, x + 11, 433, x - 11, 433]);
  // the cards, radiating past the disc: uneven, pale on the lit edge
  const n = 30;
  for (let i = 0; i < n; i++) {
    if (hash(i, 5) < 0.08) continue;                                  // a card pulled
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + 0.05, ca = Math.cos(a), sa = Math.sin(a);
    const len = r + Math.floor(hash(i, 2) * 4) + (hash(i, 3) < 0.12 ? 6 : 0);
    line(g, ink, Math.round(x + ca * (r - 20)), Math.round(y + sa * (r - 20)), Math.round(x + ca * len), Math.round(y + sa * len), 5);
  }
  for (let i = 0; i < n; i++) {
    if (hash(i, 5) < 0.08) continue;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + 0.05, ca = Math.cos(a), sa = Math.sin(a);
    const len = r + Math.floor(hash(i, 2) * 4) + (hash(i, 3) < 0.12 ? 6 : 0);
    const c = hash(i, 4) < 0.5 ? '#6a5e60' : '#7a6c68';
    line(g, c, Math.round(x + ca * (r - 19) + 1), Math.round(y + sa * (r - 19) + 1), Math.round(x + ca * (len - 1) + 1), Math.round(y + sa * (len - 1) + 1), 3);
    box(g, '#a49484', Math.round(x + ca * (len - 1)) + 1, Math.round(y + sa * (len - 1)) + 1, 2, 2);  // the lit top edge
    if (hash(i, 6) < 0.3) box(g, '#7a2c3c', Math.round(x + ca * (len - 6)) + 2, Math.round(y + sa * (len - 6)) + 2, 1, 1); // a red-ruled entry
  }
  // the iron disc in front of the cards' roots, six spokes, the hub with a stitched leather cap
  oval(g, ink, x, y, r - 14, r - 14); oval(g, m0, x, y, r - 15, r - 15); ring(g, m1, x, y, r - 16, 2);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3; line(g, m1, x, y, Math.round(x + Math.cos(a) * (r - 17)), Math.round(y + Math.sin(a) * (r - 17)), 2); }
  oval(g, ink, x, y, 9, 9); oval(g, m2, x, y, 8, 8); oval(g, HIDE[1], x, y, 5, 5);
  for (let a = 0; a < 6; a++) box(g, '#c9b796', Math.round(x + Math.cos(a) * 4), Math.round(y + Math.sin(a) * 4), 1, 1);
  // the crank, its wooden grip worn
  line(g, ink, x, y, x + 20, y + 14, 3); line(g, m2, x, y, x + 19, y + 13, 1);
  box(g, ink, x + 18, y + 12, 5, 9); box(g, '#7a5a48', x + 19, y + 13, 3, 7);
  // the reading window at the top, where a card stands up to be read
  box(g, ink, x - 8, y - r - 16, 16, 12); box(g, '#2a2228', x - 7, y - r - 15, 14, 10);
  // tallies chalked on the stand: cards checked this shift
  for (let i = 0; i < 4; i++) box(g, '#8f9a94', x + 10 + i * 3, 436, 1, 6);
  line(g, '#8f9a94', x + 9, 441, x + 21, 437);
}

// Live: the drum turns one card at a time; the card at the reading window flips up and falls back.
function worldLive(g, f) {
  if (still(f)) return;
  const { x, y, r } = DRUM, p = (f.t || 0) % 4.2;
  if (p > 0.9) return;
  const k = Math.sin((p / 0.9) * Math.PI), h = Math.round(2 + k * 10), y0 = y - r - 6 - h;
  box(g, ink, x - 2, y0 - 1, 5, h + 2);
  box(g, '#8f8072', x - 1, y0, 3, h);
  box(g, '#b8aa92', x - 1, y0, 3, 1);
}

function near(g) {
  // ragged page corners in the room's closed corners, never over a landing
  const corner = (x, y, s, v) => {
    poly(g, '#0e1018', [x, y, x + s * 24, y, x + s * 18, y + v * 9, x + s * 8, y + v * 16, x + s * 3, y + v * 12]);
    line(g, '#1e2432', x + s * 5, y + v * 11, x + s * 17, y + v * 2);
  };
  corner(96, 16, 1, 1);
  corner(464, 16, -1, 1);
}

export default room({
  far, mid,
  wall(g) { walls(g); drum(g); tube(g); horn(g); post(g); },
  near,
  live: { world: worldLive },
});
