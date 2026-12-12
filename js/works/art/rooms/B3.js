// Room B3, Repair Bay (The Vertebrae · The Bellows). See BIBLE.md §6 B3.
// The district keeps its labour force the way it keeps its pulleys: on a schedule, on a bench, with
// spares on a shadow board. A workshop between the gallery and the Registry hatch.
// Walking order (from B2 on the left, cell = 480 px):
//   0  THE JIG        the landmark: a worker held up by the wrists on a turntable while a leg brace is
//                     fitted; a fitter kneels at the brace with a torch. A hanging lamp, the fitter's
//                     coat on the post (its sleeve mended with careful stitches).
//      SHADOW BOARD   spares for people hung like tools, each in its painted outline; one outline is
//                     empty: that brace is on the jig.
//      THE GANTRY     a runway over the middle block, the hook and spreader hanging empty over the gun
//                     (the gun is the pickup on the plinth), three lancets of far light behind it.
//   1  SERVICE BOARD  the schedule of workers by number, ticked like machines; a window above it
//      THE BENCH      a vise, hung spanners, a cooling rack; a toolbox with a drawing taped in its lid
//      THE HATCH      the way to C3: a riveted surround, pinned Registry papers, a tag in the draught
//      (secret)       behind the cracked wall: a dim store with a retired turntable on its edge
// Live: the weld (on for 1.4 s of every 4 s, then a silence, then the table turns a quarter); the
// paper tag by the hatch flutters. reduceFlashes: the weld glows steadily without sparks.
import { room, pal, worker, seg, chain, plaque, digits, vertebra, LEATHER, SKIN, BONE } from '../districts/vertebrae.js';
import { box, line, poly, oval, ring, dither, hash, plate, time, still, ink, milk, TILE } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const copper = '#a2563f', web = '#16101d';
const WALL = ['#110a13', '#191019', '#221622', '#2d1f2b'];
const DADO = ['#0e0810', '#150d16', '#1e131e'];
const FLOOR = 256, W = 960;
const PAPER = ['#3a3a40', '#8a8676', '#c9c3a6', '#e9e4c4'];     // Registry paper: pale, cool, not milk
const CYCLE = 4, WELD = 1.4;                                      // the jig's rhythm (seconds)
const JX = 104, JY = 244;                                         // turntable centre (its top face)

// --- the wall -------------------------------------------------------------------------------------
function wallBase(g, P) {
  // riveted plate, courses of 48 px; seams offset course by course
  box(g, WALL[1], 0, 0, P.w, P.h);
  for (let y = 0, r = 0; y < P.h; y += 48, r++) {
    box(g, WALL[0], 0, y, P.w, 1); box(g, WALL[2], 0, y + 1, P.w, 1);
    for (let x = (r % 2) * 40 - 40, i = 0; x < P.w; i++) {
      const w = 64 + Math.floor(hash(i, r, 31) * 3) * 16;
      box(g, WALL[0], x, y, 1, 48); box(g, WALL[2], x + 1, y + 2, 1, 46);
      for (const ry of [y + 4, y + 43]) for (let rx = x + 6; rx < x + w - 4; rx += 14) box(g, WALL[0], rx, ry, 2, 2);
      x += w;
    }
  }
  // the dado: a darker band of boarding below hand height, its top rail polished by shoulders
  box(g, DADO[1], 0, 196, P.w, P.h - 196);
  for (let x = 0, i = 0; x < P.w; x += 10 + (hash(i, 32) < 0.2 ? 2 : 0), i++) box(g, DADO[0], x, 198, 1, P.h - 198);
  box(g, ink, 0, 194, P.w, 3); box(g, DADO[2], 0, 195, P.w, 1);
  for (let x = 0; x < P.w; x += 2) if (hash(x, 33) < 0.35) box(g, WALL[3], x, 195, 2, 1);
  // the shaft up through the ceiling gap (cols 13-16): deeper dark, a ladder's rungs
  box(g, WALL[0], 210, 0, 60, 30);
  for (let y = 2; y < 30; y += 6) box(g, '#2a1c28', 228, y, 24, 1);
}

// --- the gantry, the window lancets behind it ----------------------------------------------------------
function cutLancet(g, x, y, w, h) {
  // cut to the far plane, arched top, two glazing bars; a heavy cill
  g.save(); g.globalCompositeOperation = 'destination-out';
  box(g, '#000', x, y + 6, w, h - 6); oval(g, '#000', x + w / 2, y + 6, w / 2 - 1, 6);
  g.restore();
  box(g, ink, x - 2, y + h, w + 4, 4); box(g, m1, x - 1, y + h, w + 2, 1);
  for (const bx of [x + Math.floor(w / 3), x + Math.floor((2 * w) / 3)]) box(g, ink, bx, y + 2, 2, h - 2);
  for (const by of [y + 24, y + 46]) if (by < y + h) box(g, ink, x, by, w, 2);
  box(g, ink, x - 1, y + 6, 1, h - 6); box(g, ink, x + w, y + 6, 1, h - 6);
}
function gantry(g) {
  // the runway: two beams side by side from the column to the hanging pillar
  const x0 = 332, x1 = 546, y = 28;
  box(g, ink, x0, y, x1 - x0, 12); box(g, m1, x0, y + 1, x1 - x0, 4); box(g, m2, x0, y + 1, x1 - x0, 1); box(g, m0, x0, y + 6, x1 - x0, 5);
  for (let x = x0 + 8; x < x1; x += 22) { box(g, ink, x, y + 5, 2, 7); box(g, m0, x + 2, y + 6, 1, 5); }
  // the column standing on the block's corner, with a knee brace
  box(g, ink, 338, y, 10, 208 - y); box(g, m0, 339, y, 8, 208 - y); box(g, m1, 339, y, 2, 208 - y); box(g, m2, 339, y, 1, 208 - y);
  box(g, ink, 334, 204, 18, 4); box(g, m1, 335, 204, 16, 1);
  line(g, ink, 348, 70, 380, 40, 3); line(g, m1, 348, 69, 379, 40, 1);
  // the trolley on the runway, the chain down, the hook and the spreader, empty over the plinth
  const tx = 428;
  box(g, ink, tx - 18, y + 10, 36, 10); box(g, m1, tx - 17, y + 11, 34, 8); box(g, m2, tx - 17, y + 11, 34, 1);
  for (const wx of [tx - 12, tx + 12]) { oval(g, ink, wx, y + 3, 4, 4); oval(g, m2, wx, y + 3, 2, 2); }
  plaque(g, tx - 9, y + 12, '2T', { face: m0, lit: m1, ink: m3 });
  chain(g, tx, y + 21, tx, 124, m2);
  // hook
  box(g, ink, tx - 3, 122, 7, 6); box(g, m2, tx - 2, 123, 5, 4);
  ring(g, ink, tx, 132, 6, 3); ring(g, m2, tx, 132, 5, 1); box(g, WALL[1], tx - 7, 125, 7, 7);
  // the spreader bar on the hook, two slings ending in open shackles above the gun
  box(g, ink, tx - 30, 137, 60, 5); box(g, m1, tx - 29, 138, 58, 2); box(g, m3, tx - 29, 138, 58, 1);
  for (const sx of [tx - 26, tx + 26]) { line(g, ink, sx, 142, sx + (sx < tx ? 4 : -4), 150, 2); box(g, ink, sx + (sx < tx ? 2 : -6), 150, 6, 5); box(g, m2, sx + (sx < tx ? 3 : -5), 151, 4, 1); }
  // where the runway enters the pillar: a bracket with a stencilled limit mark
  box(g, ink, 530, 22, 16, 24); box(g, m1, 531, 23, 14, 22); box(g, m2, 531, 23, 14, 1);
  for (let i = 0; i < 4; i++) box(g, i % 2 ? '#c9a24a' : ink, 532 + i * 3, 42, 3, 2);
}

// --- the jig (landmark) -----------------------------------------------------------------------------
// The lamp's light on the wall: two hard-edged steps, not a gradient.
function lampLight(g) {
  poly(g, WALL[2], [JX + 4, 166, JX + 36, 166, JX + 84, FLOOR, JX - 44, FLOOR]);
  poly(g, WALL[3], [JX + 12, 166, JX + 28, 166, JX + 54, FLOOR, JX - 14, FLOOR]);
  // the dado under the light takes it too
  box(g, '#28192a', JX - 20, 197, 72, FLOOR - 197);
  for (let x = JX - 20; x < JX + 52; x += 10) box(g, DADO[1], x, 198, 1, FLOOR - 198);
}
const POST_L = JX - 40, POST_R = JX + 34, TOP = 150;
function jigFrame(g) {
  const L = POST_L, R = POST_R, top = TOP;
  // posts and the top housing (the jig's drive)
  for (const px of [L, R]) { box(g, ink, px, top, 8, JY - top); box(g, m0, px + 1, top, 6, JY - top); box(g, m1, px + 1, top, 2, JY - top); box(g, m2, px + 1, top, 1, JY - top); }
  box(g, ink, L - 4, top - 6, R - L + 16, 12); box(g, m1, L - 3, top - 5, R - L + 14, 10); box(g, m2, L - 3, top - 5, R - L + 14, 1); box(g, m0, L - 3, top + 3, R - L + 14, 2);
  for (let x = L + 4; x < R + 8; x += 12) box(g, ink, x, top - 2, 2, 2);
  plaque(g, L + 6, top - 3, '2', { face: m0, lit: m1, ink: m3 });
  // the drop rod from the housing to the wrist shackle, a turnbuckle on it
  box(g, ink, JX - 2, top + 6, 4, 200 - top - 6); box(g, m2, JX - 1, top + 6, 1, 200 - top - 6);
  box(g, ink, JX - 3, 172, 6, 8); box(g, m3, JX - 2, 173, 1, 6);
  // the lamp hanging from the housing on its own short chain, a shade and the bulb
  chain(g, JX + 20, top + 6, JX + 20, 160, m1);
  poly(g, ink, [JX + 12, 166, JX + 28, 166, JX + 25, 159, JX + 15, 159]);
  poly(g, m1, [JX + 13, 165, JX + 27, 165, JX + 24, 160, JX + 16, 160]);
  box(g, '#f2c58c', JX + 17, 166, 6, 2); box(g, milk, JX + 19, 166, 2, 1);
  // the brace's spare straps hung on the right post
  box(g, ink, R + 7, 196, 4, 14); box(g, LEATHER[3], R + 8, 197, 2, 12); box(g, LEATHER[4], R + 8, 197, 2, 1);
  // the old back plate waiting on the left post's hook
  box(g, ink, L - 12, 182, 12, 22); box(g, m1, L - 11, 183, 10, 20); box(g, m2, L - 11, 183, 10, 1);
  for (const yy of [188, 194, 200]) box(g, LEATHER[3], L - 11, yy, 10, 2);
  box(g, ink, L - 7, 176, 2, 7);
}
// The turntable: a disc on a low plinth with eight bolts round the rim; k turns it by sixteenths.
function turntable(g, k) {
  box(g, ink, JX - 48, JY + 2, 96, FLOOR - JY - 2); box(g, m0, JX - 47, JY + 3, 94, FLOOR - JY - 3);
  for (let x = JX - 40; x < JX + 44; x += 16) box(g, ink, x, JY + 6, 2, 2);
  oval(g, ink, JX, JY, 46, 7); oval(g, m1, JX, JY - 1, 44, 5); oval(g, m2, JX, JY - 2, 38, 3);
  box(g, m3, JX - 22, JY - 5, 44, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + (k * Math.PI) / 8, x = JX + Math.round(41 * Math.cos(a)), y = JY + Math.round(4 * Math.sin(a));
    if (Math.sin(a) < -0.2) continue;                               // the far side of the disc
    box(g, ink, x - 1, y - 1, 3, 2); box(g, i === 0 ? '#c9a24a' : m3, x, y - 1, 1, 1);  // one bolt painted: the index mark
  }
}
// The leg brace being fitted: two bars down the shin, two leather straps (its outline on the board is empty).
function brace(g, x, y) {
  box(g, ink, x - 1, y - 1, 6, 13);
  box(g, '#b89a80', x, y, 1, 11); box(g, '#b89a80', x + 3, y, 1, 11);
  box(g, LEATHER[3], x, y + 2, 4, 2); box(g, LEATHER[3], x, y + 8, 4, 2); box(g, LEATHER[4], x, y + 2, 4, 1);
}
// The fitter: kneeling on the table at the near leg, facing it, in a welding mask, the torch held in.
// Shirt sleeves (the coat is on the post), a leather apron. Drawn as one clear silhouette, rim-lit
// from the lamp above.
function fitter(g, x, y) {
  const APRON = ['#1e1418', '#3a2428', '#52343a'], SHIRT = ['#2a2834', '#423e4e', '#5c566a'];
  // the back leg kneeling: thigh down to the knee on the disc, shin and boot behind
  poly(g, ink, [x + 8, y + 10, x + 15, y + 10, x + 12, y + 20, x + 22, y + 20, x + 22, y + 24, x + 4, y + 24]);
  poly(g, APRON[1], [x + 9, y + 11, x + 14, y + 11, x + 11, y + 19, x + 21, y + 21, x + 21, y + 23, x + 5, y + 23]);
  box(g, ink, x + 19, y + 19, 4, 5);
  // the torso bent forward from the hips, the apron over it
  poly(g, ink, [x + 1, y - 1, x + 9, y - 2, x + 16, y + 12, x + 7, y + 13]);
  poly(g, SHIRT[1], [x + 2, y, x + 8, y - 1, x + 15, y + 11, x + 8, y + 12]);
  poly(g, APRON[1], [x + 3, y + 4, x + 7, y + 3, x + 11, y + 12, x + 7, y + 12]);
  box(g, SHIRT[2], x + 3, y, 5, 1); box(g, SHIRT[2], x + 9, y + 3, 1, 4);           // the lamp on the shoulders
  // the head in the mask, bowed to the work: a plate with a hot slit
  box(g, ink, x - 4, y - 6, 8, 8); box(g, '#3a3236', x - 3, y - 5, 6, 6); box(g, '#5a4e50', x - 3, y - 5, 6, 1);
  box(g, '#c06a3a', x - 3, y - 2, 3, 1);
  // the arm in to the torch, the forearm bare; the hose off to the bottles
  line(g, ink, x + 3, y + 2, x - 3, y + 8, 3); line(g, SHIRT[1], x + 3, y + 2, x - 2, y + 7, 1);
  box(g, ink, x - 6, y + 7, 5, 4); box(g, SKIN[3], x - 5, y + 8, 3, 2);
  box(g, ink, x - 11, y + 8, 6, 3); box(g, m2, x - 10, y + 9, 4, 1);
  line(g, ink, x + 16, y + 22, x + 46, FLOOR - 2, 1);
}
// The fitter's coat on a peg on the right post: wool on a hanger, the right sleeve mended with a
// patch of different cloth, the stitches round it close and even.
function coat(g, x, y) {
  const C = ['#1a1016', '#3a2630', '#523642', '#6a4a54'];
  box(g, ink, x + 6, y - 5, 2, 5); box(g, m2, x + 6, y - 5, 1, 2);                           // peg
  poly(g, ink, [x + 7, y - 1, x - 2, y + 4, x - 3, y + 32, x + 17, y + 32, x + 16, y + 4]);
  poly(g, C[2], [x + 7, y, x - 1, y + 5, x - 2, y + 31, x + 16, y + 31, x + 15, y + 5]);
  box(g, C[3], x + 1, y + 3, 4, 1); box(g, C[3], x + 9, y + 3, 4, 1);                         // shoulders lit
  line(g, C[0], x + 4, y + 3, x + 7, y + 12, 1); line(g, C[0], x + 10, y + 3, x + 7, y + 12, 1); // the lapels' V
  box(g, C[1], x + 7, y + 12, 1, 19); box(g, '#8a6a58', x + 5, y + 15, 1, 1); box(g, '#8a6a58', x + 5, y + 21, 1, 1);
  // the sleeves, hanging forward of the body: left plain, right patched
  box(g, ink, x - 5, y + 5, 6, 24); box(g, C[1], x - 4, y + 6, 4, 22); box(g, C[2], x - 4, y + 6, 1, 22);
  box(g, ink, x + 14, y + 5, 7, 25); box(g, C[1], x + 15, y + 6, 5, 23); box(g, C[2], x + 19, y + 6, 1, 23);
  box(g, '#6e6052', x + 15, y + 13, 5, 9);                                                     // the patch
  for (let i = 0; i < 5; i++) { box(g, '#e4d2aa', x + 15, y + 13 + i * 2, 1, 1); box(g, '#e4d2aa', x + 19, y + 14 + i * 2, 1, 1); }
  box(g, '#e4d2aa', x + 16, y + 13, 1, 1); box(g, '#e4d2aa', x + 18, y + 21, 1, 1);
}
// The whole jig for table position k, baked into frames so the table can turn between welds. The
// worker turns with the table (alternate quarters face the other way); the brace stays on the near leg.
function jig(g, k) {
  turntable(g, k);
  worker(g, JX, 202, { flip: k % 4 >= 2, head: 1, ramp: SKIN, cloth: ['#1c1824', '#2a2433'] });
  brace(g, JX + 2, 227);
  fitter(g, JX + 18, 222);
}

// --- the shadow board ---------------------------------------------------------------------------------
// Spares for people hung like tools, each painted round; one outline empty (the brace on the jig).
function shadowBoard(g) {
  const x = 234, y = 88, w = 90, h = 92;
  box(g, ink, x, y, w, h); box(g, '#2a2128', x + 1, y + 1, w - 2, h - 2); box(g, '#362a32', x + 1, y + 1, w - 2, 1);
  for (let yy = y + 8; yy < y + h; yy += 10) for (let xx = x + 5; xx < x + w; xx += 10) box(g, '#1e171d', xx, yy, 1, 1);
  const outline = (px, py, pw, ph) => { box(g, '#c4a27a', px - 1, py - 1, pw + 2, ph + 2); box(g, '#2a2128', px, py, pw, ph); };
  // row 1: three leg braces, the middle one missing
  for (let i = 0; i < 3; i++) {
    const bx = x + 10 + i * 18, by = y + 8;
    outline(bx, by, 7, 22);
    if (i !== 1) { box(g, ink, bx, by, 7, 22); box(g, '#9a8a78', bx + 1, by + 1, 1, 20); box(g, '#9a8a78', bx + 5, by + 1, 1, 20); box(g, LEATHER[3], bx + 1, by + 4, 5, 2); box(g, LEATHER[3], bx + 1, by + 15, 5, 2); }
    box(g, ink, bx + 3, by - 4, 1, 3);
  }
  // an arm cuff and a hand splint
  outline(x + 66, y + 8, 14, 9); box(g, ink, x + 66, y + 8, 14, 9); box(g, LEATHER[2], x + 67, y + 9, 12, 7); box(g, '#9a8a78', x + 67, y + 12, 12, 1);
  outline(x + 68, y + 24, 9, 11); box(g, ink, x + 68, y + 24, 9, 11); box(g, '#7a6a5e', x + 69, y + 25, 7, 9); for (let i = 0; i < 3; i++) box(g, ink, x + 70 + i * 2, y + 25, 1, 4);
  // row 2: a back plate and two jaw straps, numbered tags
  outline(x + 10, y + 44, 18, 26); box(g, ink, x + 10, y + 44, 18, 26); box(g, m1, x + 11, y + 45, 16, 24); box(g, m2, x + 11, y + 45, 16, 1);
  for (const yy of [50, 57, 64]) box(g, LEATHER[3], x + 11, y + yy, 16, 2);
  for (let i = 0; i < 2; i++) { const sx = x + 38 + i * 20; outline(sx, y + 46, 14, 6); box(g, ink, sx, y + 46, 14, 6); box(g, LEATHER[3], sx + 1, y + 47, 12, 4); box(g, '#9a8a78', sx + 12, y + 48, 1, 2); }
  // the board's own label and a tally of fittings this shift
  plaque(g, x + 36, y + 62, 'BT 2'); for (let i = 0; i < 7; i++) box(g, '#c4a27a', x + 62 + i * 3, y + 64, 1, 6); box(g, '#c4a27a', x + 61, y + 67, 21, 1);
}

// --- the right half: service board, bench, toolbox, hatch, the secret store ---------------------------
function cutWindow(g, x, y, w, h) {
  g.save(); g.globalCompositeOperation = 'destination-out'; box(g, '#000', x, y, w, h); g.restore();
  box(g, ink, x - 2, y - 2, w + 4, 2); box(g, ink, x - 2, y + h, w + 4, 4); box(g, m1, x - 1, y + h, w + 2, 1);
  box(g, ink, x - 2, y, 2, h); box(g, ink, x + w, y, 2, h);
  for (let bx = x + 19; bx < x + w - 4; bx += 20) box(g, ink, bx, y, 2, h);
  box(g, ink, x, y + Math.floor(h / 2), w, 2);
}
function serviceBoard(g) {
  const x = 596, y = 74, w = 104, h = 58;
  box(g, ink, x, y, w, h); box(g, '#241c24', x + 1, y + 1, w - 2, h - 2); box(g, '#33262f', x + 1, y + 1, w - 2, 1);
  // columns: worker number, then ticks for service intervals (filled = done, open = due)
  for (let r = 0; r < 6; r++) {
    const yy = y + 5 + r * 8, n = 2280 + ((r * 7) % 19);
    digits(g, x + 4, yy, String(n), '#9a8670');
    for (let c = 0; c < 9; c++) {
      const done = hash(r, c, 35) < 0.72 || c < 3, xx = x + 24 + c * 8;
      box(g, '#5a4a48', xx, yy, 6, 5); box(g, '#241c24', xx + 1, yy + 1, 4, 3);
      if (done) box(g, '#a08870', xx + 1, yy + 1, 4, 3);
    }
  }
  // one row struck through: a worker retired from the schedule
  box(g, '#c4a27a', x + 3, y + 5 + 4 * 8 + 2, w - 8, 1);
}
function bench(g) {
  const x = 596, y = 226, w = 74;
  box(g, ink, x, y, w, 5); box(g, '#4a3436', x + 1, y + 1, w - 2, 2); box(g, '#6a4c46', x + 1, y + 1, w - 2, 1);
  for (const lx of [x + 3, x + w - 7]) { box(g, ink, lx, y + 5, 4, FLOOR - y - 5); box(g, '#3a2a2e', lx + 1, y + 5, 2, FLOOR - y - 5); }
  box(g, ink, x + 3, y + 22, w - 6, 2);
  // the vise
  box(g, ink, x + 8, y - 9, 16, 9); box(g, m1, x + 9, y - 8, 14, 7); box(g, m2, x + 9, y - 8, 14, 1); box(g, ink, x + 15, y - 8, 2, 7);
  box(g, ink, x + 2, y - 5, 8, 2); box(g, m3, x + 2, y - 5, 2, 2);
  // hung spanners between the bench and the grate above, graded by size
  for (let i = 0; i < 6; i++) { const sx = x + 32 + i * 6, l = 8 + i * 2; box(g, ink, sx, 204, 3, l); box(g, '#8a7a72', sx + 1, 205, 1, l - 2); box(g, ink, sx - 1, 204 + l - 2, 5, 3); }
  // the gas bottles under the bench, the fitter's hose comes from here
  for (const bx of [x + 14, x + 26]) { box(g, ink, bx, y + 8, 9, FLOOR - y - 8); box(g, '#3a2430', bx + 1, y + 9, 7, FLOOR - y - 9); box(g, '#5a3038', bx + 1, y + 9, 2, FLOOR - y - 9); box(g, ink, bx + 3, y + 5, 3, 4); }
}
// The cooling rack by the block: three fitted parts still warm, a dull red that is not fire.
function coolingRack(g) {
  const x = 538, y = 214;
  box(g, ink, x, y, 44, 3); box(g, m1, x + 1, y, 42, 1);
  for (const lx of [x + 2, x + 38]) box(g, ink, lx, y, 3, FLOOR - y);
  box(g, ink, x, y + 22, 44, 3); box(g, m1, x + 1, y + 22, 42, 1);
  for (let i = 0; i < 3; i++) { const px = x + 8 + i * 11; box(g, ink, px, y + 3, 6, 18); box(g, '#5a2a2a', px + 1, y + 4, 4, 16); box(g, '#8a3a2e', px + 1, y + 14, 4, 6); box(g, '#b0503a', px + 2, y + 18, 2, 2); }
  // the quench bucket
  box(g, ink, x + 8, y + 28, 20, FLOOR - y - 28); box(g, '#2e2630', x + 9, y + 29, 18, FLOOR - y - 29); box(g, '#4a4250', x + 9, y + 29, 18, 1);
}
// The toolbox on its crate, lid up: inside the lid a child's drawing is taped at the corners.
function toolbox(g) {
  const x = 684, y = 220;
  box(g, ink, x - 2, y + 14, 40, FLOOR - y - 14); box(g, '#2e2228', x - 1, y + 15, 38, FLOOR - y - 15); box(g, '#3e2e32', x - 1, y + 15, 38, 1);
  for (let yy = y + 22; yy < FLOOR; yy += 8) box(g, ink, x - 1, yy, 38, 1);
  // the body
  box(g, ink, x, y, 36, 15); box(g, '#5a2a2a', x + 1, y + 1, 34, 13); box(g, '#7a3a32', x + 1, y + 1, 34, 1); box(g, ink, x + 1, y + 7, 34, 1);
  box(g, ink, x + 14, y + 3, 8, 3); box(g, m3, x + 15, y + 4, 6, 1);
  // tools standing up out of it
  box(g, ink, x + 4, y - 6, 2, 7); box(g, m2, x + 4, y - 6, 1, 5); box(g, ink, x + 28, y - 4, 4, 5); box(g, '#8a7a72', x + 29, y - 3, 2, 3);
  // the lid, open and leaning back to the wall; the drawing taped inside it
  box(g, ink, x, y - 26, 36, 26); box(g, '#4a2424', x + 1, y - 25, 34, 24); box(g, '#5a2a2a', x + 1, y - 25, 34, 1);
  const px = x + 6, py = y - 22;
  box(g, ink, px - 1, py - 1, 26, 19); box(g, PAPER[2], px, py, 24, 17); box(g, PAPER[3], px, py, 24, 1);
  // the drawing: a sun, a house with a door, two figures holding hands, one tall one small
  ring(g, '#c0703a', px + 19, py + 4, 2, 1);
  box(g, '#4a4a6a', px + 3, py + 8, 7, 6); poly(g, '#8a3a3a', [px + 2, py + 8, px + 6.5, py + 4, px + 11, py + 8]); box(g, PAPER[2], px + 5, py + 11, 2, 3);
  for (const [fx, fh] of [[px + 14, 8], [px + 19, 6]]) { box(g, '#3a3a5a', fx, py + 16 - fh, 2, 2); box(g, '#3a3a5a', fx, py + 18 - fh, 1, fh - 3); box(g, '#3a3a5a', fx - 1, py + 14, 1, 2); box(g, '#3a3a5a', fx + 1, py + 14, 1, 2); }
  box(g, '#3a3a5a', px + 15, py + 12, 4, 1);
  box(g, PAPER[1], px + 1, py + 16, 22, 1);                             // the ground line
  for (const [tx, ty] of [[px - 2, py - 2], [px + 21, py - 2], [px - 2, py + 15], [px + 21, py + 15]]) box(g, '#b8a878', tx, ty, 4, 3);  // tape
}
// The hatch to C3: a riveted surround, the Registry's papers pinned beside it, scraps on the floor.
function hatch(g) {
  const x = 852, y = 206;
  box(g, ink, x, y, 44, FLOOR - y); box(g, m0, x + 1, y + 1, 42, FLOOR - y - 1); box(g, m1, x + 1, y + 1, 42, 2);
  box(g, '#0c0a10', x + 6, y + 8, 32, FLOOR - y - 8);
  for (let yy = y + 6; yy < FLOOR; yy += 8) { box(g, m2, x + 2, yy, 1, 1); box(g, m2, x + 41, yy, 1, 1); }
  plaque(g, x + 14, y - 14, 'C3', { face: '#36515b', lit: '#52776f', ink: '#c7c792' });
  // the arrow under the plaque: the way is through, painted, flaking
  for (let i = 0; i < 4; i++) box(g, '#83a58a', x + 18 + i, y + 2 + i, 6 - 2 * i, 1);
  // pinned papers: a manifest of names and numbers in a cooler, paler ink than the district's
  const papers = [[806, 196, 18, 24], [826, 192, 16, 20], [812, 222, 20, 14]];
  for (const [px, py, pw, ph] of papers) {
    box(g, ink, px - 1, py - 1, pw + 2, ph + 2); box(g, PAPER[1], px, py, pw, ph); box(g, PAPER[2], px, py, pw - 1, ph - 1);
    for (let ly = py + 3; ly < py + ph - 2; ly += 3) box(g, '#6a7070', px + 2, ly, pw - 5 - (hash(px, ly) < 0.3 ? 4 : 0), 1);
    box(g, '#7a9282', px + Math.floor(pw / 2), py, 1, 1);
  }
  // scraps blown in under the hatch
  for (const [sx, sy] of [[838, 252], [902, 253], [914, 250], [824, 253]]) { box(g, ink, sx - 1, sy - 1, 6, 4); box(g, PAPER[2], sx, sy, 4, 2); }
}
// Behind the cracked wall: the store. Dimmer wall; crates; a retired turntable on its edge.
function store(g) {
  box(g, '#140c15', 752, 64, 192, 80);
  for (let x = 752; x < 944; x += 32) box(g, '#0e0810', x, 64, 1, 80);
  ring(g, ink, 910, 112, 28, 4); ring(g, '#2a2028', 910, 112, 27, 2); oval(g, '#1a121a', 910, 112, 22, 22); oval(g, ink, 910, 112, 4, 4);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; box(g, '#3a2e34', 910 + Math.round(25 * Math.cos(a)), 112 + Math.round(25 * Math.sin(a)), 2, 2); }
  for (const [cx, cy, cw, ch] of [[770, 118, 30, 26], [800, 126, 22, 18], [774, 100, 22, 18]]) {
    box(g, ink, cx, cy, cw, ch); box(g, '#2a1e22', cx + 1, cy + 1, cw - 2, ch - 2); box(g, '#3a2a2c', cx + 1, cy + 1, cw - 2, 1);
    line(g, ink, cx + 1, cy + 1, cx + cw - 2, cy + ch - 2, 1);
  }
}

function wall(g, P) {
  wallBase(g, P);
  for (const lx of [356, 412, 468]) cutLancet(g, lx, 52, 30, 70);
  cutWindow(g, 600, 24, 80, 36);
  gantry(g);
  lampLight(g);
  jigFrame(g);
  coat(g, JX + 50, 172);
  shadowBoard(g);
  serviceBoard(g);
  bench(g);
  coolingRack(g);
  toolbox(g);
  hatch(g);
  store(g);
  plaque(g, 26, 150, 'B3');
  vertebra(g, 160, 40, 0.8, [ink, '#2e1f2b', '#4a3439', '#6e5048', '#9a7258']);
}
// A cut-paper foreground: a hook on a chain dropping in at the left edge of the gantry bay, and the
// dark lip of a parts bin at the bottom right. Sparse, never over a landing.
function near(g) {
  chain(g, 306, 0, 306, 30, '#0c0810');
  box(g, ink, 302, 30, 9, 4); ring(g, ink, 306, 39, 5, 2);
}

// --- bake and live --------------------------------------------------------------------------------
function bake(f, S) {
  S.jig = [0, 1, 2, 3].map(k => plate(132, 108, g => { g.translate(-(JX - 66), -(FLOOR - 108)); jig(g, k); }));
  S.tag = [0, 1].map(k => plate(10, 14, g => paperTag(g, k)));
}
function paperTag(g, k) {
  box(g, ink, 4, 0, 2, 2);
  const dx = k ? 2 : 0;
  line(g, '#6a7070', 5, 2, 5 + dx, 5, 1);
  box(g, ink, 2 + dx, 5, 7, 8); box(g, PAPER[2], 3 + dx, 6, 5, 6); box(g, '#6a7070', 4 + dx, 8, 3, 1);
}
function backLive(g, f, S) {
  const cam = f.cam, t = time(f), cx = Math.round(cam.x), cy = Math.round(cam.y);
  const turn = Math.floor(t / CYCLE), ph = t - turn * CYCLE;
  // the jig: one frame per table position
  const jx = JX - 66 - cx;
  if (jx < 480 && jx + 132 > 0) {
    g.drawImage(S.jig[turn % 4], jx, FLOOR - 108 - cy);
    // the weld at the brace: on for WELD s, then the silence (and the table turns at the cycle)
    if (!still(f) && ph < WELD) {
      const k = Math.floor(t * 12), bx = JX + 7 - cx, by = 233 - cy;
      const calm = f.opts && f.opts.reduceFlashes;
      box(g, '#ff9a4a', bx - 1, by - 1, 3, 3); box(g, '#fff2c0', bx, by, 1, 1);
      if (!calm) {
        if (k % 3 !== 0) { box(g, '#ffd27a', bx - 2, by, 5, 1); box(g, '#ffd27a', bx, by - 2, 1, 5); }
        for (let i = 0; i < 4; i++) { const sx = bx + Math.round((hash(k, i, 1) - 0.5) * 14), sy = by + Math.round(hash(k, i, 2) * 10) - 3; box(g, hash(k, i, 3) < 0.5 ? '#ffd27a' : '#ff9a4a', sx, sy, 1, 1); }
      }
    }
  }
  // the paper tag by the hatch, in the draught from the Registry
  const tx = 840 - cx;
  if (tx > -10 && tx < 480) g.drawImage(S.tag[still(f) ? 0 : Math.floor(t * 2.5 + hash(Math.floor(t * 2.5), 9) * 0.9) % 2], tx, 178 - cy);
}

export default room({ wall, near, bake, k: { far: [0.2, 0.1], mid: [0.5, 0.4] }, live: { back: backLive } });
