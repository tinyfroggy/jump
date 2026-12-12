// Room C8, Registrar Hall (The Registry). The final arena. See BIBLE.md §6 C8.
// The inside of a book's spine. The ceiling is the spine's back, sewn: the four ceiling columns are the
// binding stitches, their threads running up into it. The pages hang from it to either side and fan
// down and out to the floor, so the hall is the gutter of an open book seen from inside, and the
// Registrar (actors) hangs where the book is bound. The side walls are page blocks. Before it, alone
// on the floor, one chair for the appellant.
//
// Staging rules (boss-registrar.js): the core hovers ~196 px over the floor at the K anchor's x; its
// telegraphs are vertical beams (fire and milk), a translucent ice safe band, red tier bands and a dark
// press slab. So the backdrop is cool, dark and low in contrast: no vertical bright stripes (they read as
// beams), no full-width bright bands (they read as tiers), nothing warm or red. The page lines are
// curves, which no telegraph uses. The gutter behind the core is the darkest place in the room. The boss
// bar sits at the bottom centre of the screen; the chair is under it during the fight (it is there to be
// seen before the fight).
import { room, pal } from '../districts/registry.js';
import { box, line, poly, oval, hash, time, still, ink, at } from '../districts/common.js';

const W = 960, H = 544, FLOOR = 528;
const GX = 488;                                   // the gutter: the K anchor's x (col 30 + half a tile)
// Cool slate, in narrow steps. Everything in the arena band stays at or under V[4].
const V = ['#0f131b', '#131821', '#171d27', '#1b222d', '#202834', '#283240', '#34404e'];
const THREAD = ['#2a3040', '#465060', '#66707c'];

// --- far: the same fans, coarse (it is only seen when the detail setting drops the mid plane) --------
function far(g, P) { fans(g, P, 4); }

// --- mid: the page fans ----------------------------------------------------------------------------
// Pages hang from the spine at the top of the gutter and splay down and out to the floor on either
// side, bunched at the sewing and opening like a skirt toward their feet: a stack of leaves, alternate
// values one step apart, each with a hairline on its edge. The outer leaves are ruled (the ledger's
// lines, which curve with the paper). The inner leaves are the darkest, so the gutter stays quiet
// behind the core.
function mid(g, P) { fans(g, P, 10); }
function fans(g, P, n) {
  // bot: the plane row where the floor sits when the camera frames the fight (it rests at the room's
  // bottom), so the leaves land on the floor in the view that matters
  const gx = P.x(GX), top = P.y(36), bot = P.h - 24 - (H - FLOOR), half = Math.max(gx, P.w - gx);
  const inner = i => i / (n - 1) < 0.4;
  const face = i => inner(i) ? (i % 2 ? V[2] : V[1]) : (i % 2 ? V[3] : V[2]);
  const edge = i => inner(i) ? V[3] : V[4];
  const pageX = (i, u) => {
    const spread = 26 + (half - 30) * Math.pow(i / (n - 1), 0.8);
    return 4 + i * 2 + spread * (0.22 * u + 0.78 * u * u);
  };
  // above the gutter's head the outermost leaf is all there is (no edge where the fans begin)
  box(g, face(n - 1), 0, 0, P.w, P.h);
  box(g, V[0], 0, bot + 1, P.w, P.h - bot - 1);
  const prev = [];
  for (let y = top; y <= bot; y++) {
    const u = (y - top) / (bot - top);
    const xs = []; for (let i = 0; i < n; i++) xs.push(Math.round(pageX(i, u)));
    box(g, V[0], gx - xs[0] + 1, y, xs[0] * 2 - 1, 1);       // the gutter
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const a = xs[i], b = i + 1 < n ? xs[i + 1] : half + 4;
        const x0 = s < 0 ? gx - b : gx + a, w = b - a;
        box(g, face(i), x0, y, w, 1);
        // the ledger's rules on the outer leaves, stopping short of both edges
        if (i >= n - 4 && i > 0 && w > 10 && (y - top) % 6 === 3) box(g, edge(i - 1), x0 + 3, y, w - 6, 1);
      }
      for (let i = 0; i < n; i++) {
        const p = prev.length ? prev[i] : xs[i], lo = Math.min(p, xs[i]), hi = Math.max(p, xs[i]);
        box(g, edge(i), s < 0 ? gx - hi : gx + lo, y, hi - lo + 1, 1);
      }
    }
    prev.splice(0, n, ...xs);
  }
  // the spine running up out of sight, and where the leaves are sewn to it: a dark fold, the sewing
  // crossing it
  box(g, V[0], gx - 7, 0, 15, top + 20);
  for (let y = top - 8; y < top + 18; y += 7) {
    line(g, THREAD[0], gx - 6, y, gx + 6, y + 4); line(g, THREAD[1], gx + 6, y, gx - 6, y + 4);
  }
}

// --- wall --------------------------------------------------------------------------------------------
// The spine's back across the top: a vault of sewn leather, and the stitches (the ceiling columns) with
// their threads going up into it and their tails hanging below.
const STITCH = [256, 384, 576, 704];             // x centres of the four ceiling columns (cols 15-16, ...)
function spine(g) {
  for (let y = 0; y < 100; y++) {
    const c = y < 30 ? V[3] : y < 60 ? V[2] : V[1];
    const w = 960;
    box(g, c, 0, y, w, 1);
  }
  // the vault's ribs: shallow arcs, faint
  for (let i = 0; i < 4; i++) {
    for (let x = 112; x < 848; x++) {
      const u = (x - 480) / 368, y = 22 + i * 16 + Math.round(12 * u * u);
      box(g, V[4], x, y, 1, 1);
    }
  }
  // fade the vault down into the transparent hall in three ragged steps (no gradient)
  for (let x = 0; x < W; x += 2) {
    const d = Math.floor(hash(x, 7) * 8);
    g.clearRect(x, 92 + d, 2, 10 - d);
  }
  g.clearRect(112, 102, 736, 40);
  for (const x of STITCH) {
    // the thread: two strands crossing up into the vault above the column, and a tail hanging below
    for (const s of [-1, 1]) line(g, THREAD[1], x + s * 6, 66, x - s * 4, 16, 2);
    box(g, THREAD[2], x - 1, 20, 2, 2);
  }
  // under the columns the thread comes back through: slack loops, and on the last one the needle,
  // left hanging where the work stopped
  for (const x of STITCH.slice(0, 3)) {
    for (let i = 0; i <= 12; i++) box(g, THREAD[0], x - 6 + i, 80 + Math.round(9 * Math.sin((i / 12) * Math.PI)), 1, 2);
  }
  const nx = STITCH[3];
  line(g, THREAD[0], nx - 2, 80, nx - 3, 126, 1);
  box(g, ink, nx - 5, 124, 4, 24); box(g, THREAD[1], nx - 4, 125, 2, 22); box(g, THREAD[2], nx - 4, 125, 1, 16);
  box(g, ink, nx - 4, 127, 2, 3); box(g, ink, nx - 4, 148, 2, 2); box(g, THREAD[1], nx - 3, 148, 1, 3);
}

// The page blocks at the sides: the closed part of the book, its leaves seen edge-on. Fine lines, one
// value apart, the block's fore edge bowing out slightly. Behind the entry gate (col 2, rows 12-15) the
// block is cut back so the gate's column is clear.
function blocks(g) {
  for (const s of [-1, 1]) {
    for (let y = 100; y < FLOOR; y++) {
      const u = (y - 100) / (FLOOR - 100), bow = Math.round(14 * Math.sin(u * Math.PI));
      const w = 150 + bow;
      const x0 = s < 0 ? 0 : W - w;
      const c = (y % 3 === 0) ? V[3] : V[2];
      box(g, c, x0, y, w, 1);
      if (y % 9 === 0) box(g, V[4], x0 + (s < 0 ? 0 : 8), y, w - 8, 1);
      box(g, V[5], s < 0 ? x0 + w - 1 : x0, y, 1, 1);    // the fore edge, a hairline
    }
  }
  // the head of each block, where it meets the vault: a band of headband stitching
  for (const x0 of [0, W - 160]) { box(g, V[1], x0, 100, 160, 4); for (let x = x0 + 2; x < x0 + 158; x += 4) box(g, THREAD[0], x, 101, 2, 2); }
}

// The appellant's chair: plain, upright, small in the hall, in profile, facing the place under the
// Registrar. A low pool of cold light on the boards around it is the only lit floor in the hall.
function chair(g) {
  const x = GX - 12, y = FLOOR;
  for (const [w, c] of [[64, V[2]], [44, V[3]], [24, V[4]]]) box(g, c, GX - w / 2, y - 2, w, 2);
  const c = '#07090d', r = V[6];
  box(g, c, x, y - 30, 3, 30);                              // the back leg rising into the back
  box(g, c, x + 1, y - 32, 2, 2);                           // its finial
  box(g, c, x, y - 15, 18, 3);                              // the seat
  box(g, c, x + 15, y - 12, 3, 12);                         // the front leg
  box(g, c, x + 3, y - 6, 12, 1);                           // the stretcher
  box(g, c, x + 3, y - 27, 1, 12);                          // the back's slat
  box(g, r, x + 1, y - 32, 2, 1); box(g, r, x, y - 15, 18, 1);   // cold light on the finial and the seat
  box(g, V[5], x + 2, y - 30, 1, 15);                       // and down the back
}

// The tiers are page edges: a board's lit lip, then the leaves under it seen edge-on, their ends
// deckled. No index tabs here (their red would read as the tier telegraph).
const tiles = {
  oneway(g, x0, y, w, T) {
    const [f0, f1] = pal.fold;
    box(g, ink, x0, y, w, 7);
    box(g, pal.lip, x0 + 1, y, w - 2, 1);
    box(g, f0, x0 + 1, y + 1, w - 2, 1);
    for (const [v, c] of [[2, '#3a4458'], [3, '#262c3c'], [4, '#46505f'], [5, '#2a3040']]) {
      const a = Math.floor(hash(x0, y, v) * 3), b = Math.floor(hash(x0 + w, y, v) * 3);
      box(g, c, x0 + 1 + a, y + v, w - 2 - a - b, 1);
    }
    // the leaves are cut unevenly: a few stand proud of the block's ends, and here and there one has
    // slipped and sags below it
    for (const [v, c] of [[2, '#3a4458'], [4, '#46505f']]) {
      if (hash(x0, y, v + 20) < 0.6) box(g, c, x0 - 2, y + v, 2, 1);
      if (hash(x0 + w, y, v + 20) < 0.6) box(g, c, x0 + w, y + v, 2, 1);
    }
    for (let x = x0 + 10 + Math.floor(hash(x0, y, 9) * 16); x < x0 + w - 24; x += 40 + Math.floor(hash(x, y, 4) * 30)) {
      const n = 12 + Math.floor(hash(x, y, 5) * 10);
      for (let i = 0; i < n; i++) box(g, '#2c3346', x + i, y + 7 + Math.round(2 * Math.sin((i / (n - 1)) * Math.PI)), 1, 1);
    }
  },
};

function near(g) {
  // the deckle of a hanging page edge at each top corner: dark, torn, out of focus
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? 16 : W - 16;
    const pts = [x0, 16];
    for (let i = 0; i <= 8; i++) pts.push(x0 + s * (i * 7), 16 + 30 + Math.round(hash(i, s + 3) * 8) - i * 2);
    pts.push(x0 + s * 56, 16);
    poly(g, '#0a0d13', pts);
  }
}

// --- live: a page turning far up in the vault, before the fight (out of the fight's framing) -------
const TURN = 13;
function backLive(g, f) {
  if (still(f)) return;
  const p = time(f) % TURN;
  if (p > 0.9) return;
  const s = at(f.cam, 1, 0, 0), k = p / 0.9;
  const x = 620 + s.x, y = 40 + s.y, w = Math.round(14 * Math.cos(k * Math.PI));
  if (y < -20 || y > 290) return;
  const a = Math.min(x, x + w), b = Math.max(x, x + w);
  box(g, V[5], a, y, Math.max(1, b - a), 10);
  box(g, V[6], w >= 0 ? a : b - 1, y, 1, 10);
}

export default room({
  far,
  mid,
  wall(g) {
    spine(g);
    blocks(g);
    chair(g);
  },
  near,
  tiles,
  live: { back: backLive },
});
