// Room B4, Vertebral Lift (The Vertebrae). Slice room. See BIBLE.md §6 B4.
// The porter is the lift. Its spine stands behind the plank column (cols 13–16) and every plank rests
// on one of its ribs. The head hangs bowed under the ceiling; one arm comes down the left wall and the
// hand grips the sill of the landing by the rest. It must not move, so nothing of it moves.
import { room, pal, vertebra, BONE, hoist, pulley, chimneys } from '../districts/vertebrae.js';
import { box, line, poly, oval, stamp, dither, hash, time, still, ink, gold } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
// Skin lit only from below by the heat: dark everywhere, a hot rim on the undersides.
const SK = ['#1c121d', '#33202c', '#523339', '#7f4e45', '#c3814f'];
const S = { o: ink, d: SK[1], b: SK[2], a: SK[3], w: SK[4], s: SK[0], z: '#d6b48a', k: ink };

const CX = 240;                    // the spine's axis (cols 13–16)
const PLANKS = [];                 // plank tops, rows 4, 7, ... 28
for (let r = 4; r <= 28; r += 3) PLANKS.push(r * 16);

// A tapered limb from (x, y) radius r0 to (u, v) radius r1: ink, the body, a groove, heat on the
// underside (the side facing down, where the glow comes from).
function taper(g, x, y, u, v, r0, r1) {
  const dx = u - x, dy = v - y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const sx = ny > 0 ? 1 : -1; // the normal pointing down
  const side = (o, r0b, r1b) => [x + nx * r0b * o, y + ny * r0b * o, u + nx * r1b * o, v + ny * r1b * o];
  const ring = (a, b) => { const [p, q, r, t] = side(1, a, b), [p2, q2, r2, t2] = side(-1, a, b); return [p, q, r, t, r2, t2, p2, q2]; };
  poly(g, ink, ring(r0 + 1, r1 + 1));
  poly(g, SK[1], ring(r0, r1));
  const up = side(-sx, r0 * 0.75, r1 * 0.75);
  poly(g, SK[0], [x, y, u, v, up[2], up[3], up[0], up[1]].map((q, i) => q + (i % 2 ? -ny * sx * r0 * 0.2 : -nx * sx * r0 * 0.2)));
  const lo = side(sx, r0 - 1, r1 - 1), mid = side(sx, r0 * 0.45, r1 * 0.45);
  poly(g, SK[2], [mid[0], mid[1], mid[2], mid[3], lo[2], lo[3], lo[0], lo[1]]);
  line(g, SK[3], lo[0], lo[1], lo[2], lo[3], 2);
  line(g, SK[4], lo[0] + nx * sx, lo[1] + ny * sx, lo[2] + nx * sx, lo[3] + ny * sx, 1);
}

// The head, hung forward under the ceiling beam, in profile, looking down the lift: a deep socket with
// one pale point, lips drawn back from clenched teeth. Lit only from below. Built upright in a local
// frame (facing left, origin at the skull's centre) and turned down by ANG.
const HC = [86, 66], ANG = -0.62;
const R = (x, y) => [Math.round(HC[0] + x * Math.cos(ANG) - y * Math.sin(ANG)), Math.round(HC[1] + x * Math.sin(ANG) + y * Math.cos(ANG))];
const RP = pts => { const o = []; for (let i = 0; i < pts.length; i += 2) o.push(...R(pts[i], pts[i + 1])); return o; };
function head(g) {
  // the skull: dark above, where no light reaches
  const [cx, cy] = R(8, -8);
  oval(g, ink, cx, cy, 37, 35); oval(g, SK[1], cx, cy, 36, 34); oval(g, SK[0], cx + 6, cy - 8, 28, 24);
  // the face in profile, from the forehead down to the chin and back along the jaw to the ear
  const face = [-20, -30, -30, -16, -34, -4, -29, 1, -33, 8, -43, 21, -34, 25, -35, 30, -30, 33, -35, 38, -31, 49, -22, 55, -2, 51, 18, 40, 22, 10, 10, -20];
  poly(g, ink, RP(face.map((v, i) => v + (i % 2 ? 0 : -1))));
  poly(g, SK[1], RP(face));
  // the lit underside of the face: cheek, jaw and chin catch the heat
  poly(g, SK[2], RP([-30, 14, -12, 12, 14, 20, 18, 38, -2, 49, -22, 53, -30, 47, -33, 38, -30, 33, -34, 25]));
  for (const [a, b, c, d] of [[-31, 48, -22, 54], [-22, 54, -2, 50], [-2, 50, 18, 39], [-42, 21, -34, 25], [-34, -3, -29, 1]]) { const [x, y] = R(a, b), [u, v] = R(c, d); line(g, SK[4], x, y, u, v, 1); }
  // the brow shelf and the socket under it, the eye a pale point looking down
  poly(g, SK[0], RP([-32, -10, -6, -12, -4, -4, -30, -2]));
  { const [x, y] = R(-20, 2); oval(g, ink, x, y, 8, 6); oval(g, '#0b070d', x, y, 7, 5); box(g, '#ece2c6', x - 3, y + 2, 2, 2); }
  { const [x, y] = R(-12, 12), [u, v] = R(10, 16); line(g, SK[3], x, y, u, v, 2); }        // the cheekbone
  // lips drawn back: the teeth bared in profile, clenched
  poly(g, ink, RP([-36, 28, -14, 26, -12, 40, -35, 40]));
  poly(g, '#5a2230', RP([-34, 29, -15, 27, -13, 39, -33, 39]));
  poly(g, '#cbb894', RP([-34, 30, -15, 28, -14, 37, -33, 37]));                       // one clenched row
  for (let j = 0; j < 4; j++) { const [x, y] = R(-29 + j * 4.5, 28), [u, v] = R(-29 + j * 4.5, 37); line(g, '#4a2a30', x, y, u, v, 1); }
  { const [x, y] = R(-34, 33), [u, v] = R(-14, 33); line(g, '#4a2a30', x, y, u, v, 1); }
  // the ear
  { const [x, y] = R(12, 6); oval(g, ink, x, y, 6, 9); oval(g, SK[2], x, y, 5, 8); box(g, SK[0], x - 1, y - 4, 3, 7); }
}
// The harness: a chain from the ceiling beam to an iron collar round the neck.
function harness(g) {
  for (let y = 16; y < 62; y += 7) { const x = 150; if ((y / 7) & 1) { box(g, ink, x - 2, y, 5, 9); box(g, m2, x - 1, y + 1, 3, 7); box(g, ink, x, y + 2, 1, 5); } else { box(g, ink, x - 1, y, 3, 9); box(g, m3, x, y + 1, 1, 7); } }
  // the collar: an iron band round the neck, bolted, the skin swollen either side of it
  poly(g, ink, [140, 66, 154, 64, 162, 108, 148, 110]); poly(g, m1, [142, 68, 152, 66, 159, 106, 150, 108]); line(g, m3, 142, 68, 149, 107);
  for (const y of [74, 98]) { box(g, ink, 150, y, 4, 4); box(g, m3, 151, y, 1, 1); }
  line(g, SK[3], 138, 70, 146, 110, 1); line(g, SK[3], 164, 66, 168, 106, 1);
  box(g, ink, 148, 64, 5, 4); box(g, f0x, 149, 64, 2, 1);
}
const f0x = '#ffdcaa';
// The back of the alcove behind the porter: dark cast panels, so the bone reads.
function alcove(g) {
  box(g, '#140d19', 16, 16, 560, 512);
  for (let x = 16; x < 576; x += 48) {
    box(g, '#1d1424', x + 2, 16, 44, 512);
    box(g, '#271b2d', x + 2, 16, 1, 512);
    for (let y = 40 + (x % 96 ? 24 : 0); y < 528; y += 96) { box(g, '#100a14', x + 2, y, 44, 2); box(g, '#271b2d', x + 2, y + 2, 44, 1); }
  }
  // the hollow behind the spine is darker still
  box(g, '#0e0912', CX - 80, 16, 160, 512);
  for (let x = CX - 80; x < CX + 80; x += 2) dither(g, '#0e0912', x, 16, 1, 0);
}

// The working shaft (cols 37–58): hoists, split pulleys, a heat glow rising from the sluice below.
function shaft(g) {
  for (let y = 440; y < 544; y += 2) { const t = (y - 440) / 104; dither(g, t > 0.6 ? '#6e2e33' : '#4a2232', 592, y, 368, 1, y & 2 ? 1 : 0); }
  for (const [x, y1, r] of [[648, 150, 11], [700, 176, 9], [904, 112, 8]]) {
    pulley(g, x + 2, 30, r + 4);
    hoist(g, x, 30, y1);
  }
  // a load on the middle hoist: a cage with tools, ore and one boot (the categories are interchangeable)
  const cx = 702, cy = 190;
  box(g, ink, cx - 16, cy, 34, 26); box(g, '#241826', cx - 15, cy + 1, 32, 24);
  for (let x = cx - 14; x < cx + 17; x += 5) { box(g, m2, x, cy + 1, 1, 24); }
  box(g, m3, cx - 15, cy + 1, 32, 1);
  box(g, m1, cx - 12, cy + 16, 10, 8); box(g, f1, cx - 2, cy + 18, 7, 6); box(g, '#3b2a26', cx + 6, cy + 14, 6, 10); box(g, '#3b2a26', cx + 6, cy + 21, 9, 3);
  line(g, ink, cx - 16, cy, cx + 1, cy - 12); line(g, ink, cx + 17, cy, cx + 1, cy - 12);
  // a painted bay number, flaking
  const paint = '#4a3140';
  for (const [x, y, w, h] of [[880, 290, 5, 30], [872, 296, 8, 5]]) box(g, paint, x, y, w, h);
}

// The porter's ribs: from the transverse process, out and down in a wide bow, then back up and in to
// the end of the plank above. Every plank sits in a pair of them.
function rib(g, cx, cy, py, dir) {
  const P = t => {
    const a = [cx + dir * 30, cy - 2], c = [cx + dir * 96, cy + 18], b = [cx + dir * 34, py + 9];
    return [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  };
  const N = 40;
  for (const [col, w, dy] of [[ink, 9, 0], [BONE[1], 7, 0], [BONE[2], 4, -1]]) {
    for (let i = 0; i < N; i++) { const [x, y] = P(i / N), [u, v] = P((i + 1) / N), r = Math.round(w * (1 - 0.4 * i / N)); line(g, col, x - r / 2, y - r / 2 + dy, u - r / 2, v - r / 2 + dy, r); }
  }
  for (let i = 4; i < N - 6; i++) { const [x, y] = P(i / N); box(g, BONE[4], x - 2, y + Math.round(3.5 * (1 - 0.4 * i / N)), 3, 1); }
  // the tip is lashed to the plank with a cord
  const [x, y] = P(1);
  box(g, ink, x - 4, y - 4, 9, 8); box(g, '#5a4040', x - 3, y - 3, 7, 6); box(g, '#8a6a58', x - 3, y - 3, 7, 1);
}

// The porter: the head under the ceiling, the neck, the shoulder, the arm down the wall, the spine.
function porter(g) {
  // the arm: the upper arm hangs down the wall, the forearm reaches across to the sill
  taper(g, 132, 124, 92, 326, 24, 17);
  taper(g, 92, 326, 296, 486, 19, 12);
  oval(g, ink, 92, 326, 19, 18); oval(g, SK[1], 92, 326, 18, 17); oval(g, SK[2], 86, 318, 9, 8); line(g, SK[4], 78, 342, 104, 343);
  // the hand behind the sill: the palm and wrist (the fingers are drawn over the terrain, see grip)
  // the back of the hand, turned toward us, the knuckles running up to the corner of the sill
  oval(g, ink, 312, 504, 25, 22); oval(g, SK[1], 312, 504, 24, 21); oval(g, SK[0], 316, 496, 16, 12);
  for (const [x, y] of [[300, 486], [314, 482], [327, 484]]) { line(g, SK[3], x - 18, y + 30, x, y + 2, 1); }
  box(g, SK[4], 292, 524, 32, 1); line(g, SK[4], 288, 520, 292, 524, 1);
  // veins and a tendon standing out along the forearm under the strain
  line(g, SK[3], 120, 360, 200, 410, 1); line(g, SK[3], 200, 410, 236, 440, 1); line(g, SK[3], 160, 372, 172, 392, 1);
  // the spine, from the sacrum on the floor up to the shoulders: a big vertebra under each plank
  box(g, ink, CX - 7, 130, 15, 400); box(g, BONE[1], CX - 6, 130, 13, 400); box(g, BONE[2], CX - 6, 130, 4, 400);
  for (let i = PLANKS.length - 1; i >= 2; i--) {
    const py = PLANKS[i - 1], cy = PLANKS[i] - 10;
    rib(g, CX, cy, py, -1); rib(g, CX, cy, py, 1);
    vertebra(g, CX, cy, 1.7, BONE);
  }
  // the sacrum: a wedge driven into the floor
  poly(g, ink, [CX - 34, 484, CX + 34, 484, CX + 18, 530, CX - 18, 530]);
  poly(g, BONE[2], [CX - 32, 486, CX + 32, 486, CX + 17, 528, CX - 17, 528]);
  poly(g, BONE[1], [CX + 4, 486, CX + 32, 486, CX + 17, 528, CX + 4, 528]);
  for (let j = 0; j < 4; j++) { oval(g, ink, CX - 12 + j * 0, 494 + j * 9, 3, 2); oval(g, ink, CX + 12, 494 + j * 9, 3, 2); }
  box(g, BONE[4], CX - 30, 527, 60, 1);
  // the shoulders and the upper back: flesh still on here, ending raggedly, sinews hanging onto the spine
  // the hunched back: a hump over the spine's top, the shoulder joint forward of it
  oval(g, ink, CX - 34, 116, 66, 30); oval(g, SK[1], CX - 34, 116, 65, 29); oval(g, SK[0], CX - 30, 106, 56, 18);
  oval(g, ink, 136, 126, 27, 25); oval(g, SK[1], 136, 126, 26, 24); oval(g, SK[0], 140, 118, 18, 14);
  line(g, SK[3], 116, 144, 150, 148, 2); line(g, SK[3], CX - 90, 140, CX + 20, 140, 1);
  // the scapula pushing through the skin of the shoulder
  poly(g, ink, [CX - 92, 104, CX - 52, 96, CX - 60, 140]); poly(g, BONE[2], [CX - 89, 105, CX - 54, 98, CX - 61, 136]); line(g, BONE[4], CX - 88, 106, CX - 62, 134);
  for (let i = 0; i < 12; i++) {
    const x = CX - 90 + i * 12 + Math.floor(hash(i, 4) * 6), y0 = 136 + Math.round(14 * Math.sin((i / 11) * Math.PI)) + Math.floor(hash(i, 5) * 6), l = 8 + Math.floor(hash(i, 6) * 26);
    box(g, ink, x - 1, y0 - 2, 5, l + 3); box(g, SK[2], x, y0 - 2, 3, l); box(g, '#7a2c34', x, y0 + l - 3, 3, 2); box(g, SK[4], x, y0 + l - 1, 3, 1);
  }
  // the neck: a thick column from the back of the shoulders forward to the hung head
  taper(g, CX - 50, 100, 104, 84, 26, 20);
  for (const [x, y] of [[CX - 60, 76], [CX - 84, 70], [CX - 108, 66]]) { box(g, ink, x - 5, y, 11, 6); box(g, BONE[2], x - 4, y + 1, 9, 3); box(g, BONE[3], x - 4, y + 1, 9, 1); }
  head(g);
  harness(g);
}

// The attendant's stool, and a stub of candle on it (human trace).
function stool(g) {
  const x = 532, y = 496;
  box(g, ink, x, y - 12, 16, 3); box(g, '#6a4a3a', x + 1, y - 12, 14, 1);
  box(g, ink, x + 2, y - 9, 2, 9); box(g, ink, x + 12, y - 9, 2, 9);
  box(g, '#e8d8b0', x + 6, y - 18, 3, 6); box(g, ink, x + 5, y - 13, 5, 1);
}

function far(g, P) {
  chimneys(g, P, { seed: 5, step: 38, colors: ['#3a2236', '#4d2a3e', f2] });
  chimneys(g, P, { seed: 9, step: 64, foot: P.h, colors: ['#1f1422', '#2c1b2c', f3] });
}

// Fingers over the sill's left edge, drawn on top of the terrain; the ring on the third finger.
function grip(g) {
  // three fingers hooked over the corner of the landing, the knuckles standing above the lip, the
  // tips dug into the top; the thumb braced under the corner. The ring on the middle finger.
  const X = 336, Y = 496;
  for (const [dx, h, tip] of [[-14, 12, 9], [-6, 17, 14], [3, 14, 13]]) {
    const x = X + dx;
    poly(g, ink, [x - 8, Y + 20, x + 4, Y + 20, x + 6, Y - h + 5, x + tip + 5, Y - 2, x + tip + 5, Y + 3, x + 2, Y + 3, x - 2, Y + 2, x - 9, Y - h + 7]);
    poly(g, SK[1], [x - 7, Y + 19, x + 3, Y + 19, x + 4, Y - h + 6, x + tip + 4, Y - 1, x + tip + 4, Y + 2, x + 2, Y + 2, x - 3, Y + 1, x - 8, Y - h + 8]);
    poly(g, SK[0], [x - 7, Y - h + 8, x + 4, Y - h + 6, x + 5, Y - h + 9, x - 6, Y - h + 12]);
    line(g, SK[3], x - 7, Y - h + 11, x - 7, Y + 16, 1);
    box(g, SK[4], x + 3, Y + 1, tip, 1);             // heat on the underside of the hooked tip
    box(g, '#c9a58a', x + tip + 2, Y - 1, 2, 2);    // the nail
    box(g, ink, x - 5, Y - h + 14, 6, 1);            // the knuckle crease
  }
  box(g, ink, X - 13, Y - 6, 10, 4); box(g, gold, X - 12, Y - 5, 8, 1); box(g, '#9a6a18', X - 12, Y - 4, 8, 1);
  poly(g, ink, [X - 10, Y + 16, X + 4, Y + 14, X + 6, Y + 22, X - 8, Y + 26]); poly(g, SK[2], [X - 9, Y + 17, X + 3, Y + 15, X + 5, Y + 21, X - 7, Y + 24]);
}

// Live: nothing of the porter moves. A drop falls from its chin every few seconds.
function worldLive(g, f) {
  if (still(f)) return;
  const t = (f.t || 0) % 5.3;
  if (t < 1.2) { const y = 132 + Math.round(t * t * 160); if (y < 144) { box(g, ink, 58, y - 1, 3, 4); box(g, '#c3814f', 59, y, 1, 2); } }
}

export default room({
  far,
  wall(g) { alcove(g); shaft(g); porter(g); stool(g); },
  tiles: {},
  terrain: grip,
  live: { world: worldLive },
});
