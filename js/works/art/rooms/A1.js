// Room A1, Wake Cradle (The Intake). The player's first image. See BIBLE.md §6 A1.
//
// Units are cast standing, in upright iron moulds, and delivered on carriages. This mould jammed at
// the receiving end of the line. Its door hangs open toward the spawn; inside it, the hollow is the
// shape of the one who left it (the hero's own silhouette, cast at twice its size). The inspector's
// stamp on the carriage says what the Works decided: UNIT 0417, FIT FOR SERVICE. Inside the door,
// tally marks, scratched from inside. Through a torn gap in the back wall the line goes on: closed
// moulds, every one a different size, at three diminishing scales; far away, one is lit.
//
// The camera never moves here (the room is one cell), so every plane is painted in screen space.
// Light falls from the two ceiling slots in hard bands (lightBands): the same wall is painted dark
// and lit, and the lit copy is kept only inside the shafts.
import { room, pal, stencil, textWidth, lightBands, shaft } from '../districts/intake.js';
import { box, line, poly, oval, dither, band, hash, time, still, ink, VW, VH } from '../districts/common.js';

const [f0, f1, f2] = pal.fold;

// The two ramps of the back wall: in shadow, and inside a shaft of cold daylight.
const DARK = {
  b0: '#0e111c', b1: '#141826', b2: '#1a1f30', b3: '#232a3e', b4: '#313a50', b5: '#4a566b', b6: '#6c7886',
  hole: '#090a13', ink: '#0b0c17', violet: '#2a2338', scratch: '#353c50', rust: '#2b2130', chalk: '#3a4152',
};
const LIT = {
  b0: '#232a3c', b1: '#2f3850', b2: '#3e4962', b3: '#56637a', b4: '#77879a', b5: '#a5b0b2', b6: '#d6d4bc',
  hole: '#0d0f1a', ink: '#161829', violet: '#55416e', scratch: '#d2cfb4', rust: '#5d4850', chalk: '#a4aaa6',
};
const EDGE = Object.fromEntries(Object.keys(DARK).map(k => [k, k === 'violet' ? '#3a2e4e' : k === 'scratch' ? '#7c7f7c' : undefined]).filter(([, v]) => v));
// The edge ramp is a half step: halfway between shadow and light.
for (const k of Object.keys(DARK)) if (!EDGE[k]) EDGE[k] = mid(DARK[k], LIT[k]);
function mid(a, b) {
  const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round((v + B[i]) / 2).toString(16).padStart(2, '0')).join('');
}

// Slot light: daylight enters at the top of each ceiling slot and leans right as it falls.
const SLOPE = 0.3;
const SHAFTS = [
  { pts: shaft(147, 189, 16, 272, SLOPE), edge: 2, level: 2 },
  { pts: shaft(260, 332, 16, 272, SLOPE), edge: 2, level: 2 },
  { pts: shaft(142, 194, 16, 272, SLOPE), edge: 2, level: 1 },
  { pts: shaft(254, 338, 16, 272, SLOPE), edge: 2, level: 1 },
];

// The cradle: the mould stands on the pedestal block (cols 12-14, rows 12-13) which stands on the
// carriage (cols 10-15, rows 14-15).
const MX = 190, MW = 54, MTOP = 100, MBOT = 192; // the mould casting (wall plane)
const DOOR = { x0: 164, x1: 190 };               // the open door, foreshortened, hinged at MX
let FAR_LIT = null; // the far mould under its own light (set when the hall is painted)
const GAP = { x0: 252, x1: 356, y0: 98, y1: 208 }; // the torn gap in the back wall

// The hollow: the hero's silhouette (helmet, shoulders, arms at the sides, feet together), x2.
const HOLLOW = [
  '....######....',
  '...########...',
  '..##########..',
  '..##########..',
  '..##########..',
  '..##########..',
  '...########...',
  '.....####.....',
  '..##########..',
  '.############.',
  '##############',
  '##.########.##',
  '##.########.##',
  '##..######..##',
  '##..######..##',
  '##..######..##',
  '##..######..##',
  '.#..######..#.',
  '....######....',
  '...###..###...',
  '...###..###...',
  '...###..###...',
  '...###..###...',
  '..####..####..',
];

// --- the hall beyond the torn wall (screen-fixed: the room never scrolls) ------------------------
// Three lines of closed moulds at three scales, each mould a different height, standing against the
// pale band of a far missing wall. Far away, one mould stands in its own thin shaft of light.
const AIR = ['#0f121d', '#141826', '#1a1f2f', '#20283a', '#2a3448', '#3b4a5c', '#55687a', '#7d9496'];
function mouldShape(g, c, x, base, w, h) {
  const r = Math.max(1, Math.round(w * 0.3));
  poly(g, c, [x + r, base - h, x + w - r, base - h, x + w, base - h + r, x + w, base, x, base, x, base - h + r]);
}
function moulds(g, base, x0, x1, s, seed, C, lean = 0) {
  const [shade, face, lit, rail] = C, out = [];
  const t = Math.max(1, Math.round(3 * s));
  for (let x = x0; x < x1; x++) box(g, rail, x, base + Math.round((x - x0) * lean), 1, t);
  let x = x0 + Math.round(hash(seed, 1) * 14 * s), i = 0;
  while (x < x1) {
    const h = Math.round((40 + hash(seed, i, 2) * 52) * s), w = Math.max(3, Math.round(h * (0.4 + hash(seed, i, 3) * 0.1)));
    const b = base + Math.round((x + w / 2 - x0) * lean);
    if (hash(seed, i, 4) > 0.1) {
      mouldShape(g, shade, x, b, w, h);
      if (s > 0.3) {
        mouldShape(g, face, x + 1, b - 1, Math.max(1, Math.round(w * 0.45)), h - 2);
        box(g, lit, x + 1, b - h + Math.round(w * 0.3), 1, h - Math.round(w * 0.3) - 2);
        box(g, shade, x + Math.round(w * 0.5), b - h + Math.round(w * 0.3) + 2, 1, h - Math.round(w * 0.3) - 4);
        box(g, lit, x + Math.round(w * 0.25), b - h + Math.round(w * 0.3) + 2, Math.max(2, Math.round(w * 0.4)), 1); // the crown plate
      }
      if (s > 0.5) for (const u of [3, w - 6]) { box(g, rail, x + u, b - 1, 4, 3); }
      out.push({ x, w, top: b - h, base: b });
    }
    x += w + Math.round((5 + hash(seed, i, 5) * 14) * s) + 1;
    i++;
  }
  return out;
}
function hall(g) {
  // dark air above, the pale band of a far missing wall low down, dark floor below
  band(g, [[AIR[0], 104], [AIR[1], 14], [AIR[2], 10], [AIR[3], 8], [AIR[4], 8], [AIR[5], 6], [AIR[6], 6], [AIR[7], 4], [AIR[6], 4], [AIR[5], 6], [AIR[3], 8], [AIR[2], 14], [AIR[1], 78]], 0, 0, VW);
  // far line (x0.2): almost air; one mould under its own pale light
  const far = moulds(g, 166, GAP.x0 - 30, GAP.x1 + 30, 0.2, 11, [AIR[4], AIR[4], AIR[5], AIR[4]]);
  const lit = far.find(m => m.x > 326) || far[far.length - 1];
  // its light: a thin shaft from a far slot, leaning like ours
  for (let y = 98; y < lit.base; y++) { const x = lit.x - Math.round((lit.base - y) * 0.3); box(g, AIR[4], x - 1, y, 5, 1); dither(g, AIR[5], x, y, 3, 1, y & 1); }
  mouldShape(g, '#91a8a7', lit.x, lit.base, lit.w, lit.base - lit.top);
  box(g, '#c9c4aa', lit.x, lit.top + 1, Math.max(1, lit.w - 1), 2);
  // middle line (x0.36)
  moulds(g, 178, GAP.x0 - 40, GAP.x1 + 40, 0.36, 5, [AIR[2], AIR[3], AIR[5], AIR[2]], 0);
  // near line (x0.62), sloping down toward this room's cradle
  moulds(g, 204, GAP.x0 - 6, GAP.x1 + 50, 0.62, 2, ['#0b0d17', '#151a29', '#34405a', '#0a0c15'], -0.03);
  return lit;
}

// --- the back wall -------------------------------------------------------------------------------
// Folded sheet panels, the ceiling slots and their grilles, the gantry and the hoist, the rail that
// brought the carriage, a worn bay number, the torn gap, and the cradle mould itself.
function wall(g, R) {
  box(g, R.b1, 0, 0, VW, 272);
  // panels of folded sheet: plain groups, a lit return on the left of each, seams hashed, not a grid
  for (let x = 0, i = 0; x < VW; i++) {
    const w = [44, 58, 36, 52, 40, 62, 34, 48][i % 8];
    box(g, R.b2, x + 2, 0, w - 3, 272);
    box(g, R.b3, x + 2, 0, 1, 272);
    box(g, R.b0, x + w - 1, 0, 1, 272);
    for (let y = 70 + (i * 37) % 60; y < 236; y += 64 + (i * 13) % 30) { box(g, R.b0, x + 2, y, w - 3, 1); box(g, R.b3, x + 2, y + 1, w - 3, 1); }
    if (hash(i, 7) < 0.5) for (let j = 0; j < 3; j++) box(g, R.b0, x + 8 + j * 4, 150 + (i % 3) * 14, 2, 2); // an inset vent
    x += w;
  }
  // the ceiling cavity: darker toward the slots
  for (const [x0, x1] of [[96, 368]]) { box(g, R.b1, x0, 16, x1 - x0, 70); dither(g, R.b0, x0, 84, x1 - x0, 2); }
  // the slots: we look up into each one; its back wall is lit from the sky above (the light keeps
  // its value in both ramps), and a grate crosses its mouth
  for (const [x0, x1, y1] of [[144, 192, 64], [256, 336, 80]]) {
    band(g, [['#c9c4aa', 2], ['#91a8a7', 5], ['#627b89', 8], ['#44566d', 12], ['#34405a', 12], ['#2a3249', y1 - 55]], x0, 16, x1 - x0, true);
    for (let x = x0 + 4; x < x1 - 2; x += 8) { box(g, '#2a3249', x, 16, 1, 10); }
    box(g, '#20263a', x0, 25, x1 - x0, 2); box(g, '#4a5669', x0, 25, x1 - x0, 1);
  }
  // the gantry beam and its trolley; a short chain to the mould's lifting eye
  box(g, R.ink, 96, 86, 276, 10); box(g, R.b3, 96, 87, 276, 2); box(g, R.b4, 96, 87, 276, 1); box(g, R.b2, 96, 90, 276, 4); box(g, R.b3, 96, 94, 276, 1);
  for (let x = 104; x < 372; x += 22) box(g, R.b0, x, 91, 2, 2);
  box(g, R.ink, 207, 80, 22, 10); box(g, R.b4, 208, 81, 20, 3); box(g, R.b5, 208, 81, 20, 1);
  for (const x of [210, 224]) { oval(g, R.ink, x, 87, 3, 3); oval(g, R.b3, x, 87, 2, 2); }
  for (let y = 96; y < 104; y += 3) { box(g, R.ink, 216, y, 3, 3); box(g, R.b5, 217, y, 1, 2); }
  // the bay number: a big stencilled 04, worn and cut by a seam, in the quiet left third
  stencil(g, 62, 120, '04', R.b3, 6);
  for (let i = 0; i < 60; i++) box(g, R.b2, 62 + Math.floor(hash(i, 3) * 42), 120 + Math.floor(hash(i, 4) * 30), 1 + (i & 1), 1);
  box(g, R.b0, 62, 133, 46, 1);
  // the rail that brought the carriage, ending at a buffer stop
  box(g, R.ink, 120, 246, 250, 4); box(g, R.b4, 120, 246, 250, 1);
  for (let x = 124; x < 370; x += 9) box(g, R.b0, x, 250, 4, 6);
  box(g, R.ink, 116, 236, 8, 20); box(g, R.b3, 117, 237, 5, 18); box(g, R.b4, 117, 237, 1, 18);
  // the torn gap: a few large sheet ends bent back toward the hall, their bent faces catching light
  g.clearRect(GAP.x0, GAP.y0, GAP.x1 - GAP.x0, GAP.y1 - GAP.y0);
  tornEdge(g, R, GAP.x0, GAP.x1, GAP.y0, 1, 3);
  tornEdge(g, R, GAP.x0, GAP.x1, GAP.y1, -1, 7);
  for (const [x, d] of [[GAP.x0, 1], [GAP.x1, -1]]) {
    for (let y = GAP.y0; y < GAP.y1; y += 12) {
      const u = 2 + Math.floor(hash(y, x, 4) * 7), v = 9 + Math.floor(hash(y, x, 5) * 4);
      const xa = d > 0 ? x : x - u;
      box(g, R.b2, xa, y, u, v);
      box(g, d > 0 ? R.b4 : R.b0, d > 0 ? x + u : x - u - 1, y, 1, v);
    }
  }
  // the far end of the exit corridor: the sorting floor's daylight on the last panel
  box(g, R.b3, 464, 176, 16, 80); box(g, R.b4, 470, 176, 10, 80); box(g, R.b5, 476, 176, 4, 80);
  dither(g, R.b3, 462, 176, 2, 80); dither(g, R.b4, 468, 176, 2, 80, 1); dither(g, R.b5, 474, 176, 2, 80);
  mould(g, R);
}

function tornEdge(g, R, x0, x1, y, dir, seed) {
  // dir 1: the top edge (sheet hangs down into the gap), -1: the bottom edge (sheet stands up)
  let x = x0;
  while (x < x1) {
    const w = 8 + Math.floor(hash(x, seed) * 16), d = 2 + Math.floor(hash(x, seed, 2) * 8), p = Math.floor(hash(x, seed, 4) * w);
    const pts = dir > 0 ? [x, y, x + w, y, x + p, y + d] : [x, y, x + w, y, x + p, y - d];
    poly(g, R.b2, pts);
    if (dir > 0) line(g, R.b4, x + 1, y + 1, x + p, y + d - 1); else line(g, R.b0, x + 1, y - 1, x + p, y - d + 1);
    x += w + (hash(x, seed, 3) < 0.3 ? 3 : 0);
  }
}

// The cradle mould: an upright iron casting, its door open toward the spawn, the hollow inside it
// shaped like the one who left.
function mould(g, R) {
  const x0 = MX, x1 = MX + MW, top = MTOP, bot = MBOT, cx = MX + MW / 2;
  // casting: a crowned slab with chamfered shoulders and a flange
  const out = [x0 + 10, top, x1 - 10, top, x1 - 2, top + 10, x1, top + 24, x1, bot, x0, bot, x0, top + 24, x0 + 2, top + 10];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [2, 1]]) poly(g, R.ink, out.map((v, i) => v + (i % 2 ? dy : dx)));
  poly(g, R.b3, out);
  poly(g, R.b4, [x0 + 10, top + 1, cx, top + 1, cx - 6, top + 10, x0 + 3, top + 24, x0 + 1, top + 24, x0 + 3, top + 10]);
  box(g, R.b4, x0 + 1, top + 24, 3, bot - top - 25);
  box(g, R.b5, x0 + 1, top + 12, 1, bot - top - 13);
  box(g, R.b2, x1 - 4, top + 20, 3, bot - top - 21);
  // the flange: a raised band around the hollow
  box(g, R.b2, x0 + 7, top + 22, MW - 14, 1);
  // the crown plate, cast: UNIT 0417
  const tx = cx - (textWidth('UNIT', 1) >> 1);
  box(g, R.ink, x0 + 8, top + 7, MW - 16, 13); box(g, R.b2, x0 + 9, top + 8, MW - 18, 11);
  stencil(g, tx, top + 9, 'UNIT', R.b5);
  // the lifting eye on the crown
  oval(g, R.ink, cx, top - 3, 3, 3); oval(g, R.b4, cx, top - 3, 2, 2); box(g, R.ink, cx, top - 3, 1, 1);
  // the hollow
  const hx = cx - 14, hy = top + 26;
  recess(g, HOLLOW, hx, hy, 2, 2, R);
  // what drained out of it: one dark run from the feet down to the pedestal
  for (let y = hy + 48; y < bot; y++) box(g, R.b1, cx - 1 + (y > hy + 56 ? 1 : 0), y, y < hy + 52 ? 3 : 2, 1);
  // bolts on the flange; the parting line of the casting
  for (let y = top + 30; y < bot - 4; y += 12) { box(g, R.ink, x1 - 5, y, 2, 2); box(g, R.b4, x1 - 5, y, 1, 1); }
  // the number cast under the crown
  stencil(g, cx - (textWidth('0417') >> 1), top + 14, '0417', R.b6);
  // the hinge on the left edge: three knuckles
  for (const y of [top + 30, top + 56, top + 82]) { box(g, R.ink, x0 - 3, y, 6, 8); box(g, R.b4, x0 - 2, y + 1, 4, 6); box(g, R.b5, x0 - 2, y + 1, 1, 6); }
  door(g, R);
}
// A recess shaped by a 1-bit mask, stretched sx by sy, lit from the upper left: the lower-right
// inner wall catches the light, the upper-left inner wall falls into shadow, the back is black.
function recess(g, mask, x, y, sx, sy, R) {
  const W = Math.round(mask[0].length * sx), H = Math.round(mask.length * sy);
  const at = (u, v) => u >= 0 && v >= 0 && u < W && v < H && mask[Math.floor(v / sy)][Math.floor(u / sx)] === '#';
  for (let v = -1; v <= H; v++) for (let u = -1; u <= W; u++) {
    const X = x + u, Y = y + v;
    if (!at(u, v)) {
      if (at(u + 1, v) || at(u, v + 1)) box(g, R.b2, X, Y, 1, 1);          // the lip in shadow
      else if (at(u - 1, v) || at(u, v - 1)) box(g, R.b5, X, Y, 1, 1);     // the lip catching light
      continue;
    }
    let c = R.hole;
    if (!at(u - 1, v) || !at(u, v - 1)) c = R.ink;
    else if (!at(u + 1, v) || !at(u, v + 1)) c = R.b4;
    else if (!at(u + 2, v) || !at(u, v + 2)) c = R.b2;
    else if (!at(u + 3, v) || !at(u, v + 3)) c = R.b1;
    box(g, c, X, Y, 1, 1);
  }
}
// The door, swung open toward the viewer: a foreshortened slab hinged at the mould's left edge. Its
// inner face holds the front half of the hollow; inside that hollow, where hands could reach, the
// tallies, scratched from inside. The last group is never finished.
function door(g, R) {
  const { x0, x1 } = DOOR, top0 = MTOP + 16, top1 = MTOP + 22, bot0 = MBOT + 5, bot1 = MBOT;
  const pts = [x0, top0, x1, top1, x1, bot1, x0, bot0];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) poly(g, R.ink, pts.map((v, i) => v + (i % 2 ? dy : dx)));
  poly(g, R.b3, pts);
  poly(g, R.b2, [x0 + 4, top0 + 4, x1 - 2, top1 + 3, x1 - 2, bot1 - 3, x0 + 4, bot0 - 4]);
  // its thickness, on the free edge, nearest to us
  box(g, R.b4, x0, top0, 3, bot0 - top0); box(g, R.b5, x0, top0, 1, bot0 - top0); box(g, R.b2, x0 + 3, top0, 1, bot0 - top0);
  // the front half of the hollow, foreshortened
  const hx = x0 + 6, hy = MTOP + 26;
  recess(g, HOLLOW, hx, hy, 1.4, 2.08, R);
  // tallies in the chest of the hollow: four strokes and one across, rows going ragged
  const tx = hx + 3, ty = hy + 20;
  let n = 0;
  for (let row = 0; row < 5; row++) for (let k = 0; k < 3; k++, n++) {
    if (n > 12) break;
    const x = tx + k * 6 + (row === 3 ? 1 : 0), y = ty + row * 6 + (k === 2 && row > 2 ? 1 : 0);
    for (let s = 0; s < 4; s++) box(g, R.scratch, x + s, y + (row > 2 && s === 2 ? 1 : 0), 1, 4);
    if (n < 12) line(g, R.scratch, x - 1, y + 3, x + 4, y);
  }
  box(g, R.scratch, tx + 6, ty + 24 + 1, 1, 4); // the thirteenth, unfinished: one stroke
}

// --- terrain over the default: the pedestal and the carriage --------------------------------------
function cradleTerrain(g, T) {
  // the pedestal (cols 12-14, rows 12-13): the mould's base box, rolled rim, the inspection stamp
  const px = 192, py = 192, pw = 48;
  box(g, ink, px - 1, py, pw + 2, 32);
  box(g, '#2c3449', px, py + 6, pw, 26);
  box(g, '#3a4459', px, py + 6, 2, 26);
  box(g, '#212739', px + pw - 3, py + 6, 3, 26);
  // rim: a walkable top in the Intake's folded language, lit by the slot above
  box(g, pal.lip, px, py, pw, 1); box(g, '#d8d6c0', px, py + 1, pw, 1); box(g, f0, px, py + 2, pw, 2); box(g, f1, px + 1, py + 4, pw - 2, 1); box(g, ink, px, py + 5, pw, 1);
  // ribs
  for (const x of [px + 5, px + pw - 8]) { box(g, ink, x, py + 7, 4, 25); box(g, '#46516a', x + 1, py + 7, 2, 24); box(g, '#5d6a7e', x + 1, py + 7, 1, 24); }
  // the inspector's stamp, in violet ink, a little askew: FIT FOR / SERVICE
  const sx = px + 11, sy = py + 10;
  const V = '#7a5f97', v = '#5b4675';
  box(g, V, sx, sy, 27, 1); box(g, V, sx, sy + 15, 27, 1); box(g, V, sx, sy, 1, 16); box(g, V, sx + 26, sy + 1, 1, 15);
  box(g, v, sx + 2, sy + 2, 23, 1);
  stencil(g, sx + 3, sy + 4, 'FIT', V); stencil(g, sx + 16, sy + 4, 'FOR', V);
  stencil(g, sx + 1, sy + 10, 'SERVICE', V);
  // the ink did not take everywhere
  for (const [dx, dy] of [[4, 0], [19, 15], [26, 9], [0, 6], [13, 0], [22, 2]]) box(g, '#2c3449', sx + dx, sy + dy, dx === 22 ? 3 : 1, 1);
  // the carriage (cols 10-15, rows 14-15): a heavy frame on wheels, its steps walkable
  const cx0 = 160, cy = 224, cw = 96;
  box(g, ink, cx0, cy, cw, 32);
  box(g, '#262d40', cx0 + 1, cy + 6, cw - 2, 18);
  for (const [x0, x1] of [[cx0, px], [px + pw, cx0 + cw]]) {
    box(g, pal.lip, x0 + (x0 === cx0 ? 1 : 0), cy, x1 - x0 - (x0 === cx0 ? 1 : 1), 1);
    box(g, f0, x0 + 1, cy + 1, x1 - x0 - 2, 1); box(g, f1, x0 + 1, cy + 2, x1 - x0 - 2, 2); box(g, f2, x0 + 2, cy + 4, x1 - x0 - 4, 1);
  }
  box(g, '#3a4459', cx0 + 1, cy + 6, cw - 2, 1);
  box(g, '#171b29', cx0 + 1, cy + 22, cw - 2, 2);
  // bolts along the frame
  for (let x = cx0 + 6; x < cx0 + cw - 4; x += 10) { box(g, '#141725', x, cy + 9, 2, 2); box(g, '#536479', x, cy + 9, 1, 1); }
  // a cast number plate on the frame (the line's position: last)
  box(g, '#141725', cx0 + 6, cy + 13, 17, 7); stencil(g, cx0 + 7, cy + 14, '17', '#6c7886'); box(g, '#6c7886', cx0 + 15, cy + 16, 6, 1);
  // wheels on the rail
  for (const x of [cx0 + 14, cx0 + 48, cx0 + 82]) {
    oval(g, ink, x, cy + 26, 7, 6); oval(g, '#2c3449', x, cy + 26, 6, 5); oval(g, '#171b29', x, cy + 26, 3, 3);
    box(g, '#5d6a7e', x - 4, cy + 21, 4, 1); box(g, ink, x, cy + 26, 1, 1);
  }
  box(g, ink, cx0, cy + 31, cw, 1);
}

// Light on the play plane: where a shaft reaches a walkable top, the fold catches it.
function litTops(g, T) {
  const tops = [[96, 160, 256], [256, 368, 256], [160, 192, 224], [240, 256, 224], [192, 240, 192]];
  for (const s of SHAFTS.filter(s => s.level === 2)) {
    const [ax, ay, bx, , cx2, cy2, dx] = s.pts;
    for (const [x0, x1, y] of tops) {
      const t = (y - ay) / (cy2 - ay), l = Math.round(ax + (dx - ax) * t), r = Math.round(bx + (cx2 - bx) * t);
      const a = Math.max(x0 + 1, l), b = Math.min(x1 - 1, r);
      if (b > a) { box(g, '#fbf7e2', a, y, b - a, 1); box(g, '#c9c6b0', a, y + 1, b - a, 1); box(g, '#8f9ca2', a, y + 2, b - a, 2); }
    }
  }
}

// The cracked wall (col 23, rows 13-15) faces the right shaft: its left face is lit, its hairlines
// read darker for it. Only while it stands.
function crackedLight(g, T) {
  for (let r = 13; r <= 15; r++) {
    if (T.kind(23, r) !== 'cracked') continue;
    const x = 368, y = r * 16;
    box(g, '#46516a', x + 1, y, 2, 16);
    box(g, '#6c7886', x + 1, y, 1, 16);
  }
}

// --- live ----------------------------------------------------------------------------------------
// Dust turning in the two shafts, and the far light breathing very slowly.
function inside(pts, x, y) {
  const [ax, ay, bx, , , cy2, dx] = pts;
  if (y < ay || y > cy2) return false;
  const t = (y - ay) / (cy2 - ay), l = ax + (dx - ax) * t, r = bx + (dx - ax) * t;
  return x > l + 1 && x < r - 1;
}
function lightLive(g, f) {
  const t = time(f), n = f.opts && f.opts.detail === 'low' ? 10 : 26;
  for (let j = 0; j < n; j++) {
    const s = SHAFTS[j & 1];
    const x = s.pts[0] + ((j * 37) % 80) + Math.round(Math.sin(t * 0.3 + j) * 3) + 0.3 * (((j * 53 + t * 4) % 230)), y = 20 + (((j * 53 + t * 4) % 230));
    if (inside(s.pts, x, y)) { g.fillStyle = j % 3 ? '#d9d5bb66' : '#f1edd4aa'; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
  }
}
function backLive(g, f, S) {
  const lit = FAR_LIT;
  if (!lit) return;
  const calm = still(f) || (f.opts && f.opts.reduceFlashes);
  const on = calm ? 1 : (Math.sin((f.t || 0) * 0.7) > -0.6 ? 1 : 0);
  box(g, on ? '#c9c4aa' : '#91a8a7', lit.x + 1, lit.top - 1, Math.max(1, lit.w - 2), 1);
  box(g, '#627b89', lit.x, lit.top, lit.w, 1);
}

export default room({
  sky(g) { FAR_LIT = hall(g); },
  far: null,
  wall(g, P) {
    lightBands(g, P.w, P.h, (gg, R) => wall(gg, R), [DARK, EDGE, LIT], SHAFTS);
  },
  terrain(g, T) { cradleTerrain(g, T); litTops(g, T); crackedLight(g, T); },
  live: { light: lightLive, back: backLive },
});
