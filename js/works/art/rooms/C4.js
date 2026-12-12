// Room C4, Hanging Rail (The Registry). See BIBLE.md §6 C4.
// The vertical filing rail that carries registered bodies up from the Rail Window (C1) to the stacks
// (C5). It comes in from the right at the foot of the shaft, bends up, and climbs past the anchors
// (its file hooks) to the opening in the roof. Behind it, a slot of skin lit from outside runs the
// whole height of the shaft, and the files hang against it as silhouettes at three depths: tiny on
// the distant rails, middling on the middle rail, life size on the spurs of this one. One file near
// the lever landing carries a tag with a line of handwriting under its typed entry.
import { room, pal, backWall, folder, WALL } from '../districts/registry.js';
import { box, line, poly, oval, hash, time, still, ink, at, plate } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
const W = 480, H = 1088;
const RX = 312;                       // the rail's axis: the anchors at col 19 hang on it
const SX0 = 196, SX1 = 292;           // the lit slot behind the rail
// The skin of the slot, darkest at the foot of the shaft, brightening toward the stacks above.
const SLOT = ['#25343a', '#2e4244', '#3a5250', '#4a645c', '#5e7a68'];
// The big files on the spurs: hanger y, spur end x, length, sway period.
const BIG = [
  { y: 228, x: 270, L: 104, p: 7.3, seed: 3 },
  { y: 548, x: 262, L: 96, p: 6.1, seed: 8 },
  { y: 870, x: 266, L: 100, p: 8.2, seed: 5, tag: true },
];

// --- far: the slot's light and the distant rails --------------------------------------------------
function far(g, P) {
  box(g, '#11151d', 0, 0, P.w, P.h);
  // the room is one screen wide, so the camera never moves sideways: plane x = screen x + margin
  const x0 = P.margin + SX0 - 4, x1 = P.margin + SX1 + 4, w = x1 - x0;
  // the skin field: flat bands, brighter toward the top (the stacks)
  for (let y = 0; y < P.h; y += 8) {
    const k = y / P.h, c = k < 0.25 ? SLOT[4] : k < 0.5 ? SLOT[3] : k < 0.78 ? SLOT[2] : SLOT[1];
    box(g, c, x0, y, w, 8);
  }
  // thin places in the skin where the light comes through strongest, and the veins across them
  // (long, narrow: stretched skin, not windows)
  for (let i = 0; i < 4; i++) {
    const y = 30 + i * Math.floor(P.h / 4) + Math.floor(hash(i, 2) * 30), x = x0 + 34 + Math.floor(hash(i, 3) * (w - 68));
    oval(g, i < 2 ? SLOT[4] : SLOT[3], x, y, 7, 34);
    oval(g, i < 1 ? f2 : SLOT[4], x, y + 4, 3, 22);
  }
  for (let i = 0; i < 5; i++) {
    let x = x0 + 10 + Math.floor(hash(i, 5) * (w - 20)), y = Math.floor(hash(i, 6) * P.h);
    for (let k = 0; k < 60; k++) { box(g, SLOT[1], x, y, 1, 2); if (hash(i, k) < 0.3) x += hash(i, k, 2) < 0.5 ? -1 : 1; y += 2; }
  }
  // two distant rails climbing, with tiny files on them, each a step apart, all going up
  for (const [rx, s] of [[x0 + 16, 1], [x1 - 18, 2]]) {
    box(g, SLOT[1], rx, 0, 2, P.h);
    for (let y = 14 + s * 9; y < P.h - 10; y += 34 + Math.floor(hash(s, y) * 10)) {
      box(g, SLOT[1], rx - 3, y - 1, 8, 1);
      folder(g, rx + 1, y, 20 + Math.floor(hash(s, y, 3) * 6), y + s, [SLOT[1]]);
    }
  }
}

// --- mid: one middle rail with files in a column -------------------------------------------------
function mid(g, P) {
  const rx = P.margin + 248, c = '#1d2730';
  box(g, c, rx - 1, 0, 3, P.h);
  for (let y = P.y(30), i = 0; y < P.h - 40; y += 74 + Math.floor(hash(i, 4) * 20), i++) {
    box(g, c, rx - 6, y - 2, 13, 2);
    folder(g, rx, y, 48 + Math.floor(hash(i, 7) * 8), i * 3 + 2, [c]);
  }
}

// --- wall ----------------------------------------------------------------------------------------
// The slot: cut through the back wall so the far and middle planes show; its sides are the edges of
// compressed folios (stepped), crossed by binding ribs at irregular heights.
function slot(g) {
  for (let y = 0; y < H; y += 4) {
    const a = SX0 + Math.floor(hash(y, 1) * 3), b = SX1 - Math.floor(hash(y, 2) * 3);
    box(g, ink, a - 2, y, b - a + 4, 4);
    g.clearRect(a, y, b - a, 4);
  }
  for (const [y, h] of [[104, 8], [180, 5], [318, 10], [452, 6], [600, 8], [700, 5], [786, 10], [948, 7], [1010, 5]]) {
    box(g, ink, SX0 - 4, y - 1, SX1 - SX0 + 8, h + 2);
    box(g, WALL[2], SX0 - 3, y, SX1 - SX0 + 6, h);
    box(g, WALL[3], SX0 - 3, y, SX1 - SX0 + 6, 1);
    for (let x = SX0 + 4; x < SX1 - 2; x += 9) { box(g, '#4a4f5c', x, y + 1, 1, h - 2); box(g, '#4a4f5c', x - 1, y + (h >> 1), 3, 1); }
  }
  // the folio edges of the slot's sides, lit on the right side (the light is in the slot)
  for (let y = 0; y < H; y += 3) { box(g, WALL[3], SX0 - 6, y, 3, 1); box(g, '#36424e', SX1 + 3, y, 3, 1); }
}

// The rail: an iron double track. At the foot it comes in from the C1 door on the right and bends up;
// at the top it leans over to the roof opening (C5).
function track(g) {
  const T = [ink, m1, m2, m3];
  const seg = (x0, y0, x1, y1) => { line(g, T[0], x0, y0, x1, y1, 7); line(g, T[1], x0, y0, x1, y1, 5); line(g, T[2], x0 - 1, y0, x1 - 1, y1, 1); };
  // the climb
  box(g, T[0], RX + 6, 70, 9, 727); box(g, T[1], RX + 7, 70, 7, 727); box(g, T[2], RX + 7, 70, 1, 727); box(g, T[0], RX + 10, 70, 1, 727);
  // the joints: rivet pairs on the flange only (no rungs: nothing here may read as a ladder)
  for (let y = 84; y < 790; y += 26 + (y % 3) * 6) { box(g, T[3], RX + 8, y, 1, 1); box(g, T[3], RX + 12, y, 1, 1); box(g, T[0], RX + 7, y + 1, 7, 1); }
  // the foot: in from the right under the C1 door's lintel, then a curve up
  box(g, T[0], RX + 30, 812, W - RX - 30, 9); box(g, T[1], RX + 30, 813, W - RX - 30, 7); box(g, T[2], RX + 30, 813, W - RX - 30, 1);
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI / 2, x = RX + 30 - Math.round(20 * Math.cos(a)), y = 796 + Math.round(20 * Math.sin(a));
    box(g, T[0], x - 4, y - 4, 9, 9);
  }
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI / 2, x = RX + 30 - Math.round(20 * Math.cos(a)), y = 796 + Math.round(20 * Math.sin(a));
    box(g, T[1], x - 3, y - 3, 7, 7);
  }
  // the top: leaning over to the opening
  seg(RX + 10, 72, 262, 16); seg(262, 16, 254, 0);
  // the spurs: short arms off the rail for the big files, each with its hanger
  for (const b of BIG) {
    box(g, T[0], b.x - 6, b.y - 5, RX + 8 - b.x + 6, 5); box(g, T[1], b.x - 5, b.y - 4, RX + 8 - b.x + 4, 3); box(g, T[3], b.x - 5, b.y - 4, RX + 8 - b.x + 4, 1);
    poly(g, T[0], [RX + 6, b.y - 5, RX + 6, b.y + 10, RX - 2, b.y - 5]);   // the bracket
  }
}

// The landings for the module and the lever: shelves where clerks stood to work the rail.
function landings(g) {
  // the module landing, cell 1: a ledger rack with three spines and a clerk's step
  const rack = (x, y, w) => { box(g, ink, x, y, w, 3); box(g, m1, x, y, w, 2); box(g, m2, x, y, w, 1); };
  rack(30, 150, 58);
  for (let i = 0; i < 6; i++) { const h = 14 + Math.floor(hash(i, 9) * 8); box(g, ink, 34 + i * 8, 150 - h, 7, h); box(g, i === 3 ? '#4a2c38' : '#2a3040', 35 + i * 8, 151 - h, 5, h - 1); }
  // the lever landing, cell 4: a speaking-tube stub and a duty board with pegs
  box(g, ink, 352, 846, 36, 28); box(g, WALL[3], 353, 847, 34, 26);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(g, (i + j) % 3 ? ink : '#7a2c3c', 357 + i * 8, 852 + j * 8, 2, 2);
}

function near(g) {
  // two hanging cords from the dark at the room's edges, swinging nothing: a cut-paper foreground
  for (const [x, y0, y1] of [[8, 300, 420], [470, 620, 700]]) {
    line(g, '#0e1018', x, y0, x, y1, 2);
    box(g, '#0e1018', x - 3, y1, 8, 5);
  }
}

// --- bake: the big files as sprites (they sway live) ---------------------------------------------
// Dark against the light, a cold rim on the lit side: they hang between us and the slot.
const SHEET = [ink, '#2a2a33', '#46505a', '#1e1e27', '#5a2634', '#5a4a48'];
function bake(f, S) {
  S.files = BIG.map(b => {
    const w = 60, h = b.L + 30;
    const c = plate(w, h, g => {
      folder(g, w / 2, 8, b.L, b.seed, SHEET);
      if (b.tag) tag(g, w / 2 + 7, 8 + b.L - 6);
    });
    return { c, b, w, h };
  });
}
// The tag on the ankle cord: typed entry, then one hand-written line under it in faded red-brown.
function tag(g, x, y) {
  line(g, ink, x - 6, y, x, y + 6);
  box(g, ink, x - 1, y + 5, 15, 19); box(g, '#9a8f7c', x, y + 6, 13, 17); box(g, '#b4a98f', x, y + 6, 13, 1);
  box(g, ink, x + 5, y + 7, 2, 2);                                        // the eyelet
  for (let v = 0; v < 3; v++) for (let u = 0; u < 10; u += 2) if (hash(u, v) < 0.8) box(g, '#2c2830', x + 1 + u, y + 11 + v * 2, 1, 1);
  const hand = [[1, 20], [2, 19], [3, 20], [4, 21], [5, 19], [6, 20], [7, 19], [8, 21], [9, 20], [10, 19], [11, 20]];
  for (const [u, v] of hand) box(g, '#7a3a34', x + u, y + v, 1, 1);
}

// Live: each big file sways at its own slow period: the lower half shifts a pixel, the top stays.
function backLive(g, f, S) {
  if (!S.files) return;
  const t = time(f), cam = f.cam;
  for (const F of S.files) {
    const p = at(cam, 1, F.b.x - F.w / 2, F.b.y - 8);
    if (p.y > 290 || p.y + F.h < -20) continue;
    const top = Math.round(F.h * 0.35), d = still(f) ? 0 : Math.round(Math.sin((t / F.b.p) * Math.PI * 2) * 1.4);
    g.drawImage(F.c, 0, 0, F.w, top, p.x, p.y, F.w, top);
    g.drawImage(F.c, 0, top, F.w, F.h - top, p.x + d, p.y + top, F.w, F.h - top);
  }
}

export default room({
  far,
  mid,
  wall(g) {
    backWall(g, 0, 0, W, H, 41);
    slot(g);
    track(g);
    landings(g);
  },
  near,
  bake,
  live: { back: backLive },
});
