// Room C3, Hook Cradle (The Registry). See BIBLE.md §6 C3.
// A tool crib where cutting equipment and its operators were stored together, in cast cradles stood
// against the wall: each one a mould of a body with the right arm ending in the tool's own shape.
// One cradle still holds its operator, eyes shut, the forearm a blade. The last cradle, under the
// skylight, is the Hook's: the body hollow is empty, the arm hollow is a hook, and the cloth that was
// wound round its grip lies in the hand's place, worn to the shape of a hand. Between them the page
// press waits over its bed. Quiet: the only motion is a glint running round the Hook's hollow.
import { room, pal, membrane, backWall, SKIN, WALL, taper } from '../districts/registry.js';
import { box, line, poly, oval, ring, dither, hash, time, still, ink } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const IRON = ['#12151f', '#262c3c', '#343d4f', '#4b5668', '#6c7889']; // cast iron of the cradles
const HOLLOW = '#0c0e16';
const CLOTH = ['#4a4246', '#6e6462', '#958a80', '#b8ad9c'];
// The cradles: x centre, top, kind. The Hook's stands at col 25 over its plank.
const CRADLES = [
  { x: 34, y: 150, kind: 'shears', n: 11 },
  { x: 68, y: 146, kind: 'blade', n: 12, occupied: true },
  { x: 326, y: 152, kind: 'saw', n: 15 },
  { x: 380, y: 140, kind: 'hook', n: 17, big: true },
];

// A cradle: a cast plate with a body-shaped hollow, the arm hollow running down the right side and
// ending in the tool's shape, a stamped plate at the head.
function cradle(g, c) {
  const s = c.big ? 1.25 : 1, w = Math.round(30 * s), h = Math.round(84 * s), x0 = c.x - (w >> 1), y0 = c.y;
  // the plate, rounded at the head, its foot behind the floor
  oval(g, ink, c.x, y0 + 12, (w >> 1) + 1, 13);
  box(g, ink, x0 - 1, y0 + 12, w + 2, h);
  oval(g, IRON[2], c.x, y0 + 12, w >> 1, 12);
  box(g, IRON[2], x0, y0 + 12, w, h);
  box(g, IRON[3], x0, y0 + 12, 2, h); box(g, IRON[1], x0 + w - 2, y0 + 12, 2, h);
  box(g, IRON[3], c.x - 6, y0 + 1, 10, 1);
  // the stamped number plate at the head
  box(g, ink, c.x - 5, y0 + 3, 10, 6); box(g, IRON[3], c.x - 4, y0 + 4, 8, 4);
  for (let i = 0; i < 3; i++) if (hash(c.n, i) < 0.8) box(g, IRON[1], c.x - 3 + i * 2, y0 + 5, 1, 2);
  // the body hollow: head, neck, shoulders, torso drawn in to the hips, legs together
  const hx = c.x - Math.round(2 * s), hy = y0 + Math.round(20 * s), hr = Math.round(5 * s);
  const body = col => {
    oval(g, col, hx, hy, hr, hr + 1);
    box(g, col, hx - 2, hy + hr, 5, Math.round(3 * s));
    poly(g, col, [hx - Math.round(9 * s), hy + hr + Math.round(4 * s), hx + Math.round(9 * s), hy + hr + Math.round(4 * s), hx + Math.round(7 * s), hy + Math.round(38 * s), hx + Math.round(5 * s), hy + Math.round(66 * s), hx - Math.round(5 * s), hy + Math.round(66 * s), hx - Math.round(7 * s), hy + Math.round(38 * s)]);
    // the left arm hollow, straight at the side
    poly(g, col, [hx - Math.round(9 * s), hy + hr + Math.round(4 * s), hx - Math.round(12 * s), hy + Math.round(14 * s), hx - Math.round(11 * s), hy + Math.round(40 * s), hx - Math.round(8 * s), hy + Math.round(40 * s), hx - Math.round(8 * s), hy + Math.round(16 * s)]);
  };
  body(ink);
  g.save(); g.translate(0, 1); body(HOLLOW); g.restore();
  // the lit lip of the hollow (cold light from above catches the top edges)
  box(g, IRON[4], hx - hr + 1, hy - hr - 1, hr * 2 - 1, 1);
  box(g, IRON[3], hx - Math.round(9 * s), hy + hr + Math.round(3 * s), Math.round(18 * s), 1);
  // the right arm hollow, down the side, ending in the tool
  const ax = hx + Math.round(11 * s), ay = hy + Math.round(10 * s), ey = hy + Math.round(36 * s);
  box(g, ink, ax - 2, ay, 5, ey - ay); box(g, HOLLOW, ax - 1, ay + 1, 3, ey - ay);
  tool(g, c.kind, ax, ey, s);
  if (c.occupied) operator(g, hx, hy, s);
}

function tool(g, kind, x, y, s) {
  const H = HOLLOW;
  if (kind === 'shears') {
    // two crossed blade hollows
    line(g, ink, x, y, x - 3, y + 18, 3); line(g, ink, x, y, x + 3, y + 18, 3);
    line(g, H, x, y + 1, x - 3, y + 17, 1); line(g, H, x, y + 1, x + 3, y + 17, 1);
  } else if (kind === 'saw') {
    box(g, ink, x - 3, y, 6, 22); box(g, H, x - 2, y, 4, 21);
    for (let v = y + 2; v < y + 21; v += 3) box(g, ink, x + 3, v, 2, 2);
  } else if (kind === 'blade') {
    poly(g, ink, [x - 3, y, x + 3, y, x + 2, y + 20, x, y + 24, x - 2, y + 20]);
    poly(g, H, [x - 2, y, x + 2, y, x + 1, y + 19, x, y + 22, x - 1, y + 19]);
  } else if (kind === 'hook') {
    // the shaft down, then the curve back up: the Hook's own shape
    const r = Math.round(7 * s);
    box(g, ink, x - 3, y, 6, Math.round(14 * s)); box(g, H, x - 2, y, 4, Math.round(14 * s));
    const cy = y + Math.round(14 * s);
    ring(g, ink, x - r + 2, cy, r + 1, 5);
    ring(g, H, x - r + 2, cy, r, 3);
    box(g, IRON[2], x - r * 2 - 2, cy - r - 2, r * 2 + 1, r + 2);   // keep only the lower half of the ring
    box(g, ink, x - r * 2 + 1, cy - 5, 5, 6); box(g, H, x - r * 2 + 2, cy - 5, 3, 5);
    box(g, ink, x - r * 2 + 1, cy - 7, 5, 2);                         // the barb
  }
}

// The operator still in the cradle: grey skin, head bowed, eyes shut; the right forearm is the blade.
function operator(g, hx, hy, s) {
  const K = SKIN;
  oval(g, ink, hx, hy + 1, 5, 6); oval(g, K[2], hx, hy + 1, 4, 5); oval(g, K[1], hx + 1, hy + 3, 3, 3);
  box(g, K[3], hx - 3, hy - 3, 3, 1);                        // the scalp, shaved, lit from above
  box(g, ink, hx - 3, hy + 2, 3, 1); box(g, ink, hx + 1, hy + 2, 2, 1);   // eyes shut
  box(g, K[0], hx - 1, hy + 5, 3, 1);
  box(g, ink, hx - 2, hy + 7, 5, 3); box(g, K[1], hx - 1, hy + 7, 3, 3);   // the neck
  // shoulders and the thin chest, the ribs, the arms at the sides
  poly(g, ink, [hx - 10, hy + 10, hx + 10, hy + 10, hx + 8, hy + 40, hx + 6, hy + 62, hx - 6, hy + 62, hx - 8, hy + 40]);
  poly(g, K[1], [hx - 9, hy + 11, hx + 9, hy + 11, hx + 7, hy + 40, hx + 5, hy + 61, hx - 5, hy + 61, hx - 7, hy + 40]);
  poly(g, K[2], [hx - 9, hy + 11, hx - 1, hy + 11, hx - 2, hy + 40, hx - 5, hy + 61, hx - 7, hy + 40]);
  for (let v = hy + 16; v < hy + 30; v += 3) box(g, K[0], hx - 6, v, 10, 1);
  box(g, K[3], hx - 9, hy + 11, 7, 1);
  line(g, ink, hx - 1, hy + 42, hx - 1, hy + 61);              // the legs pressed together
  taper(g, hx - 10, hy + 13, hx - 10, hy + 40, 2, 2, K, -1);   // the left arm
  // the right arm runs into the arm hollow; below the elbow it is the blade
  taper(g, hx + 10, hy + 13, hx + 12, hy + 28, 2, 2, K, 1);
  box(g, ink, hx + 10, hy + 28, 5, 3); box(g, '#5a5f6c', hx + 11, hy + 29, 3, 1);   // the collar where skin meets steel
  poly(g, ink, [hx + 10, hy + 31, hx + 15, hy + 31, hx + 14, hy + 50, hx + 12, hy + 54, hx + 10, hy + 50]);
  poly(g, '#7c8796', [hx + 11, hy + 31, hx + 14, hy + 31, hx + 13, hy + 49, hx + 12, hy + 52, hx + 11, hy + 49]);
  box(g, '#aeb7bd', hx + 11, hy + 32, 1, 16);
}

// The only opening in the crib: one skylight of thin membrane over the Hook's cradle, cut through the
// wall so the far plane shows; its light falls in two hard flat bands down to the cradle.
const SKY = { x: 362, y: 16, w: 40, h: 12 };
function skylight(g) {
  const { x, y, w, h } = SKY;
  const c = ['#243040', '#2b3747'];
  for (let i = 0; i < 2; i++) poly(g, c[i], [x - 2 + i * 6, y + h, x + w + 2 - i * 6, y + h, x + w + 14 - i * 10, 232, x - 22 + i * 12, 232]);
  box(g, ink, x - 3, y, w + 6, h + 3);
  // the membrane, lit from outside: pale at the top where it is thinnest
  box(g, pal.far[1], x, y, w, h); box(g, pal.far[2], x + 2, y, w - 4, 6); box(g, pal.far[3], x + 6, y, w - 12, 2);
  box(g, pal.tissue[3], x + 14, y + 7, 9, 1);                              // a vein in the skin
  // the membrane's cross-stitched seam, and the iron frame's lit lower lip
  for (let i = 5; i < w; i += 10) box(g, pal.far[0], x + i, y, 1, h);
  box(g, IRON[3], x - 3, y + h, w + 6, 1); box(g, IRON[1], x - 3, y + h + 1, w + 6, 2);
}

// The page press: guide rails come down from the two ceiling columns to the bed; the platen is
// wound up high between them, its own teeth faint on its underside (the fire-tipped teeth on the bed are
// the tiles). The bed is a low heap of what it pressed: sheets crushed flat and tied.
function press(g) {
  for (const x of [178, 266]) {
    box(g, ink, x, 96, 6, 132); box(g, IRON[2], x + 1, 96, 4, 132); box(g, IRON[3], x + 1, 96, 1, 132);
    for (let v = 104; v < 226; v += 14) box(g, IRON[1], x + 1, v, 4, 1);
  }
  // the platen, wound up under the anchors' line, a dark slab with a lit lip and a rank of dull teeth
  box(g, ink, 172, 120, 100, 14); box(g, IRON[1], 173, 121, 98, 11); box(g, IRON[3], 173, 121, 98, 1);
  for (let x = 176; x < 268; x += 6) poly(g, IRON[0], [x, 132, x + 4, 132, x + 2, 137]);
  // its winding screws up into the columns
  for (const x of [184, 260]) { box(g, ink, x - 2, 96, 5, 24); for (let v = 98; v < 120; v += 3) box(g, IRON[2], x - 1, v, 3, 1); }
  // the catch that holds it, and the tag on the catch
  box(g, ink, 214, 112, 16, 9); box(g, IRON[2], 215, 113, 14, 7); box(g, IRON[4], 215, 113, 14, 1);
  // the bed: pressed sheets, flat bundles stepping down to the teeth
  for (let x = 114, i = 0; x < 300; i++) {
    const w = 14 + Math.floor(hash(i, 3) * 16), h = 6 + Math.floor(hash(i, 4) * 10);
    const ww = Math.min(w, 302 - x);
    if (ww < 6) break;
    box(g, ink, x, 240 - h, ww, h);
    for (let v = 240 - h + 1; v < 240; v += 2) box(g, (v >> 1) % 2 ? '#262b38' : '#30354a', x + 1, v, ww - 2, 1);
    box(g, '#433b47', x + (ww >> 1) - 1, 240 - h, 2, h);   // the tie
    x += ww + 1;
  }
}

function hookCloth(g) {
  // the cloth from the Hook's grip, unwound and left folded on the plank at the cradle's foot: it keeps
  // the curl of the fingers that held it
  const x = 372, y = 231;
  poly(g, ink, [x, y + 9, x + 1, y + 3, x + 5, y, x + 13, y + 1, x + 16, y + 5, x + 16, y + 9]);
  poly(g, CLOTH[1], [x + 1, y + 8, x + 2, y + 3, x + 5, y + 1, x + 12, y + 2, x + 15, y + 5, x + 15, y + 8]);
  for (let i = 0; i < 4; i++) box(g, CLOTH[0], x + 4 + i * 3, y + 3, 1, 5);   // the finger creases
  box(g, CLOTH[3], x + 5, y + 1, 7, 1); box(g, CLOTH[2], x + 2, y + 4, 1, 3);
}

function near(g) {
  // a hanging work-tag on a cord from the ceiling, left of the frame: the crib's register
  line(g, '#0e1018', 26, 16, 26, 58);
  poly(g, '#0e1018', [20, 58, 33, 58, 33, 76, 26, 81, 20, 76]);
  box(g, '#1e2432', 22, 62, 9, 1); box(g, '#1e2432', 22, 66, 6, 1);
}

// Live: a glint runs round the rim of the Hook's hollow every 6 s, like a ring of metal still sounding.
function worldLive(g, f) {
  if (still(f) || (f.opts && f.opts.reduceFlashes)) return;
  const p = (f.t || 0) % 6;
  if (p > 1.2) return;
  const c = CRADLES[3], s = 1.25, hx = c.x - Math.round(2 * s), hy = c.y + Math.round(20 * s);
  const ax = hx + Math.round(11 * s), ey = hy + Math.round(36 * s), k = p / 1.2;
  const y = Math.round(hy + 10 + k * (ey - hy - 10 + 14));
  box(g, '#c9d3d0', ax + 3, y, 1, 2);
}

export default room({
  wall(g, P) {
    backWall(g, 0, 0, 480, 272, 37);
    skylight(g);
    press(g);
    for (const c of CRADLES) cradle(g, c);
    hookCloth(g);
  },
  near,
  live: { world: worldLive },
});
