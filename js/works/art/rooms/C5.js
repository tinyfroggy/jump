// Room C5, Ledger Stacks (The Registry). Slice room. See BIBLE.md §6 C5.
// The Ledger stands open on the central lectern, its pages rising up the back wall. The clerk who had
// to keep it open has grown into the binding: the forearm is sewn into the gutter, the tendons run on
// as the binding threads into clasps, and one finger is still lifted at the page corner.
import { room, pal, membrane, shelf, spines, stitches } from '../districts/registry.js';
import { box, line, poly, oval, dither, hash, time, still, ink, milk } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
const SK = ['#221a28', '#3c2f3e', '#5c4a52', '#87706a', '#b49e88'];
// The pages are skin, lit only from behind by the membranes: dim, warm-grey, never paper-white.
const PAGE = [ink, '#3e3a46', '#615a5a', '#857b6c', '#b8ae92'];
const GX = 720, TOP = 60, BOT = 191;   // the gutter, the top of the pages, the foot of the book

// A page as a polygon from the gutter out to the fore edge; s = -1 left, 1 right.
const pageTop = (s, x) => { const d = Math.abs(x - GX); return TOP + 16 - Math.round(16 * Math.sqrt(Math.min(1, d / 100))) + (d > 92 ? d - 92 : 0); };
function page(g, s) {
  const xo = GX + s * 104;
  // shading by distance from the gutter: the page curves down into it
  for (let x = GX; x !== xo; x += s) {
    const d = Math.abs(x - GX), t = pageTop(s, x);
    const c = d < 10 ? PAGE[1] : d < 28 ? PAGE[2] : d < 88 ? PAGE[3] : PAGE[2];
    box(g, ink, x, t - 1, 1, 1);
    box(g, c, x, t, 1, BOT - t);
    if (d >= 28 && d < 34) dither(g, PAGE[2], x, t, 1, BOT - t, x & 1);
    if (d >= 10 && d < 14) dither(g, PAGE[1], x, t, 1, BOT - t, x & 1);
  }
  // ruled lines and the entries: names, one per line, a few struck through
  for (let y = TOP + 22, i = 0; y < BOT - 8; y += 6, i++) {
    const x0 = GX + s * 14, x1 = GX + s * 96;
    for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x += 2) if (y > pageTop(s, x) + 4) box(g, '#6e6658', x, y + 3, 1, 1);
    const full = s < 0 || i < 14;                       // the right page stops mid-column
    if (!full) continue;
    let x = GX + s * 18, n = 0;
    while (Math.abs(x - GX) < 90 && n < 4) {
      const w = 4 + Math.floor(hash(i, n, s + 5) * 14);
      for (let u = 0; u < w; u++) if (hash(i * 31 + u, n, s) < 0.75) box(g, '#2e2a36', x + s * u, y + 1 + (hash(u, i) < 0.2 ? -1 : 0), 1, 2);
      x += s * (w + 4); n++;
    }
    if (hash(i, s, 9) < 0.12) box(g, '#7a2c3c', GX + s * 16 + (s < 0 ? -60 : 0), y + 2, 60, 1);
  }
  // the last entry on the right page breaks off in a long stroke down the page
  if (s > 0) { const y = TOP + 22 + 14 * 6; line(g, '#2e2a36', GX + 40, y + 2, GX + 56, y + 30); }
  // skin: faint veins near the gutter, a mole, pores in the light
  for (let j = 0; j < 4; j++) { let x = GX + s * (6 + j * 3), y = TOP + 30 + j * 24; for (let k = 0; k < 16; k++) { box(g, '#8a6a6e', x, y, 1, 1); x += s * (hash(j, k) < 0.5 ? 1 : 0); y += 1; } }
  box(g, '#5a3a40', GX + s * 70, TOP + 64, 2, 2);
  // the fore edge: hundreds of leaves, paired, bright
  const xe = GX + s * 104;
  for (let k = 0; k < 6; k++) { const x = xe + s * k; box(g, k % 2 ? PAGE[4] : PAGE[3], x, pageTop(s, xe - s) + k + 1, 1, BOT - pageTop(s, xe - s) - k - 1); }
  box(g, ink, xe + s * 6, pageTop(s, xe - s) + 6, 1, BOT - pageTop(s, xe - s) - 6);
}

// A clasp made of knuckles on the fore edge: three bone bumps and a nail.
function clasp(g, x, y, s) {
  for (let k = 0; k < 3; k++) { oval(g, ink, x + s * k * 5, y + k * 2, 4, 4); oval(g, SK[3], x + s * k * 5, y + k * 2, 3, 3); box(g, SK[4], x + s * k * 5 - 1, y + k * 2 - 2, 2, 1); }
  box(g, ink, x + s * 15 - 2, y + 3, 5, 4); box(g, '#cdbfa6', x + s * 15 - 1, y + 4, 3, 2);
}

function clerk(g) {
  // narrow bony shoulders behind the top of the book; the head bowed over the page, face toward us
  oval(g, ink, GX + 4, TOP + 10, 34, 12); oval(g, SK[1], GX + 4, TOP + 10, 33, 11); oval(g, SK[0], GX + 4, TOP + 6, 26, 6);
  box(g, SK[2], GX - 26, TOP + 4, 3, 1); box(g, SK[2], GX + 30, TOP + 4, 3, 1); // the points of the shoulders
  // the neck, stretched forward
  box(g, ink, GX - 7, 50, 15, 14); box(g, SK[1], GX - 6, 50, 13, 13); box(g, SK[2], GX - 6, 50, 4, 12);
  // the skull: long, the scalp thin, the face gaunt, lit from below by the page
  oval(g, ink, GX, 34, 17, 21); oval(g, SK[1], GX, 34, 16, 20); oval(g, SK[0], GX + 3, 24, 12, 10);
  for (const x of [GX - 8, GX - 2, GX + 5]) line(g, '#15111b', x, 15, x + 2, 24);
  poly(g, SK[2], [GX - 14, 36, GX + 14, 36, GX + 10, 52, GX, 56, GX - 10, 52]);         // the face
  box(g, SK[0], GX - 13, 36, 26, 3);                                                    // the brow's shadow
  for (const x of [GX - 10, GX + 3]) { box(g, ink, x, 38, 8, 5); box(g, '#0d0b12', x + 1, 39, 6, 3); box(g, '#e6dcc0', x + 3, 41, 2, 1); } // eyes wide, on the page
  box(g, SK[3], GX - 1, 41, 2, 7); box(g, SK[4], GX - 2, 47, 4, 1);                     // the nose, the dent of spectacles
  box(g, '#7a4a4e', GX - 3, 40, 1, 1); box(g, '#7a4a4e', GX + 2, 40, 1, 1);
  line(g, SK[1], GX - 12, 44, GX - 8, 52); line(g, SK[1], GX + 12, 44, GX + 8, 52);    // the hollow cheeks
  // the mouth sewn shut: a line of stitches across the lips
  box(g, ink, GX - 6, 51, 12, 1);
  for (let x = GX - 5; x <= GX + 5; x += 2) box(g, '#d8cfae', x, 50, 1, 3);
  box(g, SK[4], GX - 6, 54, 12, 1);
}
function clerkArm(g) {
  // the upper arm over the top edge of the page, the elbow in the head of the gutter, the forearm
  // straight down the gutter: sewn into it like a signature, the thread through page and skin
  poly(g, ink, [GX + 8, TOP + 8, GX + 28, TOP + 4, GX + 30, TOP + 12, GX + 9, TOP + 30]);
  poly(g, SK[2], [GX + 9, TOP + 10, GX + 27, TOP + 6, GX + 28, TOP + 11, GX + 9, TOP + 28]);
  box(g, SK[3], GX + 10, TOP + 9, 16, 1);
  box(g, ink, GX - 5, TOP + 18, 11, BOT - TOP - 34); box(g, SK[1], GX - 4, TOP + 18, 9, BOT - TOP - 35);
  box(g, SK[2], GX - 4, TOP + 18, 4, BOT - TOP - 35); box(g, SK[3], GX - 4, TOP + 18, 1, BOT - TOP - 35);
  oval(g, ink, GX + 1, TOP + 22, 7, 6); oval(g, SK[2], GX + 1, TOP + 22, 6, 5); box(g, SK[3], GX - 3, TOP + 18, 4, 1); // the elbow
  for (let y = TOP + 34; y < BOT - 20; y += 9) {
    line(g, ink, GX - 13, y - 1, GX + 13, y + 1, 1);
    line(g, '#d8cfae', GX - 12, y, GX + 12, y + 1, 1);
    box(g, ink, GX - 14, y - 1, 2, 2); box(g, ink, GX + 12, y + 1, 2, 2);         // the needle holes
    box(g, '#7a4a4e', GX - 4, y + 2, 9, 1);                                      // the skin pulled and bruised under each stitch
  }
  // the hand at the foot of the gutter, fingers spread on the pages
  oval(g, ink, GX + 1, BOT - 12, 8, 6); oval(g, SK[2], GX + 1, BOT - 12, 7, 5); box(g, SK[3], GX - 5, BOT - 16, 7, 1);
  for (const [dx, dy] of [[-14, -2], [-12, 3], [-5, 6]]) { line(g, ink, GX, BOT - 10, GX + dx, BOT - 10 + dy, 4); line(g, SK[2], GX, BOT - 10, GX + dx, BOT - 10 + dy, 2); box(g, '#cdbfa6', GX + dx, BOT - 11 + dy, 1, 1); }
  // the tendons leave the wrist and run on as the binding threads to the clasps on the fore edges
  for (const s of [-1, 1]) { line(g, ink, GX + s * 6, BOT - 15, GX + s * 92, BOT - 22, 1); line(g, '#cfc29e', GX + s * 6, BOT - 16, GX + s * 92, BOT - 23, 1); clasp(g, GX + s * 92, BOT - 26, s); }
  // the lifted finger, raised under the corner of the top leaf by the gutter, still trying to turn it
  line(g, ink, GX + 5, BOT - 12, GX + 15, BOT - 21, 4); line(g, SK[3], GX + 5, BOT - 12, GX + 15, BOT - 21, 2); box(g, '#cdbfa6', GX + 15, BOT - 22, 2, 1);
  poly(g, ink, [GX + 13, BOT - 19, GX + 26, BOT - 16, GX + 28, BOT, GX + 14, BOT]);
  poly(g, PAGE[3], [GX + 15, BOT - 18, GX + 25, BOT - 15, GX + 26, BOT - 1, GX + 15, BOT - 1]);
  line(g, PAGE[4], GX + 15, BOT - 18, GX + 25, BOT - 15);
  box(g, PAGE[1], GX + 15, BOT - 4, 11, 3);
}

// Spines kept low in value so the binding boards (planks) in front of them always read first.
const SPINE = [ink, '#1a1f2d', '#222838', '#2e3648', '#3a2433', '#565646', '#8a7e68'];
// The bookcases of the stacks: dark, full in the left cell, emptying toward the right.
function stacks(g, x0, x1, seed, fill) {
  box(g, '#11141e', x0, 16, x1 - x0, 240);
  box(g, ink, x0, 16, 3, 240); box(g, ink, x1 - 3, 16, 3, 240);
  box(g, '#1d2232', x0 + 3, 16, 1, 240);
  for (let y = 58, i = 0; y < 256; y += 46, i++) {
    if (hash(seed, i, 7) < fill) spines(g, x0 + 4, y, x1 - x0 - 8, 40, seed * 13 + i, SPINE);
    else for (let j = 0; j < 3; j++) { const x = x0 + 10 + Math.floor(hash(seed, i, j) * (x1 - x0 - 30)); box(g, ink, x, y - 6, 14, 6); box(g, '#2a3040', x + 1, y - 5, 12, 4); } // a few fallen ledgers
    shelf(g, x0, y, x1 - x0, [ink, '#252b3a', '#30384a']);
  }
}

// The spectacles, folded on the lectern's step (human trace).
function spectacles(g) {
  const x = 586, y = 219;
  for (const dx of [0, 7]) { oval(g, ink, x + dx, y, 3, 2); oval(g, '#6f8a86', x + dx, y, 2, 1); box(g, milk, x + dx - 1, y - 1, 1, 1); }
  box(g, ink, x + 3, y - 1, 2, 1); line(g, ink, x - 3, y + 1, x + 12, y + 3);
}

function far(g, P) {
  for (let x = 6, i = 0; x < P.w; x += 58, i++) membrane(g, x, P.margin + 36 + (i % 3) * 5, 24, 130, i * 7 + 1);
  for (let y = P.margin + 20; y < P.h; y += 6) for (let x = 34; x < P.w; x += 58) box(g, '#1c2632', x, y, 28, 1);
}

// Live: every ~7 s the great page lifts a little at its lower corner and falls back.
function worldLive(g, f) {
  if (still(f)) return;
  const p = (f.t || 0) % 7;
  if (p > 1.4) return;
  const lift = Math.round(Math.sin((p / 1.4) * Math.PI) * 18), xe = GX + 104, cx = xe - Math.round(lift * 0.7);
  if (lift < 1) return;
  // the shadow the raised leaf throws on the page under it, then the leaf's back, its lit edge
  poly(g, '#2e2a34', [xe - 46, BOT, xe, BOT, cx - 2, BOT - lift + 4]);
  poly(g, ink, [xe - 47, BOT + 1, cx, BOT - lift - 1, xe + 1, BOT + 1]);
  poly(g, PAGE[1], [xe - 45, BOT, cx, BOT - lift, xe - 1, BOT]);
  line(g, PAGE[4], xe - 45, BOT - 1, cx, BOT - lift);
  box(g, PAGE[3], cx - 1, BOT - lift, 2, 1);
}

export default room({
  far,
  wall(g) {
    stacks(g, 144, 384, 3, 0.95);
    stacks(g, 984, 1136, 5, 0.55);
    stacks(g, 1240, 1328, 8, 0.3);
    clerk(g);
    page(g, -1); page(g, 1);
    clerkArm(g);
    spectacles(g);
  },
  live: { world: worldLive },
});
