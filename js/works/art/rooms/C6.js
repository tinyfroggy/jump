// Room C6, Conduit Throat (The Registry). See BIBLE.md §6 C6.
// Where the overflow from the lists was poured into the pipes. The shaft has become a throat: the back
// wall is soft tissue banded with cartilage rings (open at the back, where the muscle runs down, as a
// windpipe's are), the conduits that ran down it have become vessels, and at the top a hopper still
// stands where people were tipped in. A pair of shoes is lined up neatly at its foot, as if someone was
// told to take them off. At the bottom right the pipes gather into the riser that holds the Voice: the
// case (drawn by the actors) is one glass length of it. It is warm. Every ~11 s the throat swallows.
import { room, pal, WALL } from '../districts/registry.js';
import { box, line, poly, oval, hash, time, still, ink } from '../districts/common.js';

const W = 480, H = 544;
const [m0, m1, m2, m3] = pal.metal;
// Tissue: dark and warm, never red enough to be mistaken for the spikes' fire.
const TIS = ['#160e15', '#21141d', '#2c1925', '#3a2130', '#4e2c3a'];
// Cartilage: the tissue's own hue, paler and denser (grey read as iron pipes). Rings in shadow behind
// the trackers go two steps darker.
const CART = ['#22141c', '#3a2630', '#563c42', '#7a5a5a', '#9c7c74'];
const VES = ['#2a1420', '#43202e', '#5e2c3a', '#7e4250'];
// The rings: y of the top edge at the wall's sides, thickness, dark (a tracker sits in front).
const RINGS = [
  { y: 28, h: 12 }, { y: 92, h: 10 }, { y: 140, h: 13, dark: true }, { y: 214, h: 9 },
  { y: 318, h: 12 }, { y: 404, h: 13, dark: true }, { y: 470, h: 11 },
];
const MX0 = 222, MX1 = 262;               // the muscle strip at the back, where the rings are open
const VOICE = { x: 408, y: 464 };         // the case's foot (actors: 26 x 34, anchored bottom centre)

function far(g, P) {
  // what lies below: the throat goes on down, ring after ring, into a dim warmth
  box(g, '#0d090e', 0, 0, P.w, P.h);
  const cx = P.w >> 1;
  for (let i = 0; i < 9; i++) {
    const y = 20 + i * Math.floor((P.h - 40) / 9), w = 150 - i * 8;
    box(g, '#1a1119', cx - w, y, w * 2, 2);
    box(g, '#130c12', cx - 14, y - 2, 28, 6);
  }
  oval(g, '#241219', cx, P.h - 10, 90, 30);
}

// --- wall ----------------------------------------------------------------------------------------
function tissue(g) {
  box(g, TIS[1], 0, 0, W, H);
  // long fibres running down, in faint pairs
  for (let x = 2; x < W; x += 5 + Math.floor(hash(x, 1) * 5)) box(g, hash(x, 2) < 0.5 ? TIS[0] : TIS[2], x, 0, 1, H);
  // the muscle strip at the back: denser fibres, a step lighter, a seam down the middle
  box(g, TIS[2], MX0, 0, MX1 - MX0, H);
  for (let x = MX0 + 2; x < MX1 - 1; x += 3) box(g, TIS[3], x, 0, 1, H);
  box(g, TIS[0], ((MX0 + MX1) >> 1), 0, 1, H);
  box(g, TIS[0], MX0, 0, 1, H); box(g, TIS[0], MX1 - 1, 0, 1, H);
}

// One ring: a smooth band curving away at its ends (it is the back of a tube), pearly, lit along its
// upper edge, casting a soft shadow on the tissue under it, its ends rounding off at the muscle strip.
function ring(g, R) {
  const C = R.dark ? [CART[0], CART[0], CART[1], CART[2], CART[2]] : CART;
  for (const [a, b] of [[0, MX0 - 3], [MX1 + 3, W]]) {
    for (let x = a; x < b; x++) {
      const u = (x - 240) / 240, y = R.y + Math.round(9 * Math.cos(u * Math.PI / 2));
      const r = a === 0 ? b - 1 - x : x - a;       // r: distance from the muscle
      const pinch = r < 6 ? Math.round((6 - r) * (6 - r) / 6) : 0;
      const top = y + (pinch >> 1), th = R.h - pinch;
      if (th < 2) continue;
      // toward the outer walls the tube turns away from us: the ring dims and its lit edge goes
      const far = Math.abs(u) > 0.72, D = far ? [C[0], C[0], C[1], C[2], C[2]] : C;
      box(g, TIS[0], x, top + th, 1, 2);                // its shadow on the tissue
      box(g, D[2], x, top, 1, th);
      box(g, D[1], x, top + th - 2, 1, 2);
      box(g, D[3], x, top + 1, 1, 2);
      if (!far) box(g, D[4], x, top, 1, 1);
    }
  }
  // the ligament under it: faint fibres hanging to the next ring
  for (let x = 6; x < W; x += 9) if (x < MX0 - 6 || x > MX1 + 6) box(g, TIS[3], x, R.y + R.h + 14 + (x % 4), 1, 3);
}

// Between the rings the tissue bulges toward us: a soft lighter swell midway, so the wall reads as the
// ribbed inside of a tube and not as a wall with bars on it.
function bulges(g) {
  for (let i = 0; i + 1 < RINGS.length; i++) {
    const a = RINGS[i], b = RINGS[i + 1], gap = b.y - (a.y + a.h);
    if (gap < 24) continue;
    for (let x = 0; x < W; x++) {
      if (x >= MX0 - 3 && x < MX1 + 3) continue;
      const u = (x - 240) / 240, sag = Math.round(9 * Math.cos(u * Math.PI / 2)), y = a.y + a.h + sag + (gap >> 1) - 6;
      if (Math.abs(u) > 0.8) continue;
      if ((x + i) % 2) box(g, TIS[2], x, y - 4, 1, 3);
      box(g, TIS[2], x, y - 1, 1, 8);
      if (x % 3) box(g, TIS[3], x, y + 1, 1, 1);
      if ((x + i) % 2) box(g, TIS[2], x, y + 7, 1, 3);
    }
  }
}

// A conduit that becomes a vessel: riveted iron at the top, then the iron thins, the seams open and
// it is red-brown tissue, branching, going down into the tissue.
function vessel(g, x, y0, y1, turn, seed) {
  for (let y = y0; y < y1; y++) {
    const k = (y - y0) / (y1 - y0), metal = y < turn;
    const w = metal ? 10 : 8 + Math.round(Math.sin(y * 0.09 + seed) * 1.2);
    const dx = metal ? 0 : Math.round(Math.sin(y * 0.03 + seed) * 3 * k);
    box(g, ink, x + dx - (w >> 1) - 1, y, w + 2, 1);
    box(g, metal ? m1 : VES[1], x + dx - (w >> 1), y, w, 1);
    box(g, metal ? m2 : VES[2], x + dx - (w >> 1) + 1, y, 2, 1);
    box(g, metal ? m0 : VES[0], x + dx + (w >> 1) - 2, y, 2, 1);
    if (metal && y % 28 === 0) { box(g, ink, x - 7, y, 14, 4); box(g, m2, x - 6, y + 1, 12, 1); box(g, m3, x - 5, y + 1, 1, 1); box(g, m3, x + 4, y + 1, 1, 1); }
  }
  // where it turns: the last flange split, the tissue swelling out over the iron
  box(g, ink, x - 8, turn - 2, 16, 5); box(g, m1, x - 7, turn - 1, 6, 2); box(g, VES[2], x, turn - 1, 7, 3);
  oval(g, VES[1], x + 1, turn + 6, 6, 5); box(g, VES[3], x - 2, turn + 3, 4, 1);
  // two branches off into the wall
  for (let i = 0; i < 2; i++) {
    let bx = x, by = turn + 40 + i * 60 + Math.floor(hash(seed, i) * 20);
    const s = i ? 1 : -1;
    for (let j = 0; j < 22; j++) { box(g, VES[1], bx, by, 2, 2); bx += s; if (j % 3 === 0) by += 1; }
  }
}

// The hopper at the top of the throat, and the shoes at its foot.
function hopper(g) {
  const x = 136, y = 20;
  // the funnel: a wide iron mouth tapering into a pipe that goes down into the floor's mass
  poly(g, ink, [x - 42, y, x + 42, y, x + 10, y + 64, x - 10, y + 64]);
  poly(g, m1, [x - 40, y + 1, x + 40, y + 1, x + 9, y + 63, x - 9, y + 63]);
  poly(g, m2, [x - 40, y + 1, x - 22, y + 1, x - 4, y + 63, x - 9, y + 63]);
  box(g, ink, x - 44, y - 2, 88, 5); box(g, m2, x - 43, y - 1, 86, 2); box(g, m3, x - 43, y - 1, 86, 1);
  // the inside of the lip worn bright where things were tipped over it
  box(g, '#8a9a90', x - 20, y + 2, 26, 1);
  // a list nailed to its side: the overflow, ruled and struck through to the bottom
  box(g, ink, x + 26, y + 10, 16, 22); box(g, '#5a5650', x + 27, y + 11, 14, 20);
  for (let v = 0; v < 6; v++) { box(g, '#2c2830', x + 29, y + 13 + v * 3, 10, 1); box(g, '#6a2c3c', x + 28, y + 13 + v * 3, 12, 1); }
  // the pipe under it, down into the mass
  box(g, ink, x - 9, y + 64, 18, 44); box(g, m1, x - 8, y + 64, 16, 44); box(g, m2, x - 7, y + 64, 3, 44);
  // the shoes: one pair, side by side, toes to the wall, on the floor (y 128) by the pipe
  const shoe = sx => {
    // side view, toe to the right: sole, heel, the opening, a loose lace
    poly(g, ink, [sx - 1, 129, sx + 14, 129, sx + 14, 124, sx + 9, 122, sx + 6, 118, sx - 1, 118]);
    poly(g, '#3e2e2c', [sx, 127, sx + 13, 127, sx + 13, 125, sx + 9, 123, sx + 6, 119, sx, 119]);
    box(g, '#6e5848', sx, 119, 6, 1); box(g, '#5a4640', sx + 8, 123, 5, 1);
    box(g, ink, sx + 1, 119, 4, 2);                                  // the opening
    box(g, '#1e1618', sx - 1, 127, 15, 1);                          // the sole
    box(g, '#9a8a74', sx + 7, 121, 1, 1); box(g, '#9a8a74', sx + 8, 122, 1, 1);
  };
  shoe(80); shoe(96);
}

// The riser that holds the Voice: the pipes gather from above into one, the glass case is a length of
// it, and it goes on down into the floor. Behind the case the niche is dark so its murk and hands read.
function riser(g) {
  const { x, y } = VOICE, top = y - 34;
  // the niche: a deep dark recess, lipped with tissue, wider than the case
  box(g, ink, x - 22, top - 20, 44, 56);
  box(g, '#0e080d', x - 20, top - 18, 40, 52);
  oval(g, '#1b0f17', x, top + 12, 16, 22);
  for (let v = top - 18; v < y; v += 2) { box(g, TIS[3], x - 22, v, 2, 1); box(g, TIS[3], x + 20, v, 2, 1); }
  // the riser above the case, into the solid above it (rows 24-28 are solid to the right of col 26)
  box(g, ink, x - 11, 384, 22, top - 384); box(g, m1, x - 10, 384, 20, top - 384); box(g, m2, x - 9, 384, 4, top - 384);
  // pipes coming in from the left to meet it, the higher ones already gone to tissue
  vesselRun(g, 330, 300, x - 10, 392, true);
  vesselRun(g, 352, 340, x - 10, 404, false);
}
function vesselRun(g, x0, y0, x1, y1, flesh) {
  const c = flesh ? VES : [m0, m1, m2, m3];
  for (let i = 0; i <= 40; i++) {
    const k = i / 40, x = Math.round(x0 + (x1 - x0) * k), y = Math.round(y0 + (y1 - y0) * (k * k));
    box(g, ink, x - 3, y - 3, 7, 7);
  }
  for (let i = 0; i <= 40; i++) {
    const k = i / 40, x = Math.round(x0 + (x1 - x0) * k), y = Math.round(y0 + (y1 - y0) * (k * k));
    box(g, c[1], x - 2, y - 2, 5, 5); box(g, c[2], x - 2, y - 2, 5, 1);
  }
}

function near(g) {
  // a fold of tissue hanging into the frame top right, and a fibre strand at the left
  // strands of fibre hanging into the frame: thin, dark, uneven
  for (const [x, y0, n] of [[446, 16, 44], [453, 16, 28], [20, 272, 52]]) {
    let u = x;
    for (let v = y0; v < y0 + n; v++) { box(g, '#0c070b', u, v, 2, 1); if (v % 9 === 0) u += v % 2 ? 1 : -1; }
    oval(g, '#0c070b', u, y0 + n, 2, 3);
  }
}

// --- live: the swallow -----------------------------------------------------------------------------
// Every 11 s a constriction runs down the throat in ~1.6 s: the band of wall at the wave is redrawn
// pulled 1-2 px in toward the muscle strip. Blits from the baked wall only; nothing allocated.
const SWALLOW = 11, RUN = 1.6;
function backLive(g, f, S) {
  if (still(f) || !S.wall) return;
  const p = time(f) % SWALLOW;
  if (p > RUN) return;
  const wy = Math.round((p / RUN) * (H + 60)) - 30, cam = f.cam, src = S.wall.canvas;
  for (let i = -2; i <= 2; i++) {
    const y = wy + i * 8, sy = y - Math.round(cam.y), s = i === 0 ? 2 : Math.abs(i) === 1 ? 1 : 0;
    if (!s || sy < -8 || sy > 278 || y < 0 || y + 8 > H) continue;
    g.drawImage(src, 0, y, MX0, 8, s - Math.round(cam.x), sy, MX0, 8);
    g.drawImage(src, MX1, y, W - MX1, 8, MX1 - s - Math.round(cam.x), sy, W - MX1, 8);
  }
}

export default room({
  far,
  wall(g, P) {
    tissue(g);
    bulges(g);
    for (const R of RINGS) ring(g, R);
    vessel(g, 70, 140, 300, 196, 1);
    vessel(g, 330, 16, 300, 120, 2);
    vessel(g, 116, 300, 530, 330, 3);
    hopper(g);
    riser(g);
  },
  near,
  live: { back: backLive },
});
