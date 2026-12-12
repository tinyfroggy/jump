// Room A6, Hopper Gallery (The Intake). See BIBLE.md §6 A6.
//
// Left cell: a great hopper hangs in the ceiling well over the comb (the spike bed, cols 6-20): an
// iron funnel on hoop bands, its mouth skirted in rubber, two chains dropping from its lip toward
// the carriers. Behind the carriers the wall is calm and mid-value: nothing busy where a threat
// hangs. The comb's housing is a dark bed so the fire-tipped teeth stand out. Right cell: the three
// ceiling teeth ARE inverted hoppers (painted over the terrain): cold iron funnels whose fleshy
// rubber skirts ripple when they breathe (live, 5.2 s, staggered). Through a torn opening low in the
// back wall, more hoppers hang beyond in rows, smaller and paler, the gallery repeating.
// Human trace: a coat hung neatly on a hook beside the module alcove, as if someone meant to come
// back for it.
import { room, pal } from '../districts/intake.js';
import { box, line, poly, oval, dither, band, hash, at, time, still, ink } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const W = 960, H = 272;
const IRON = { k: '#0f111c', d: '#1b1f2e', b: '#262c3e', m: '#343d52', l: '#4a556b', h: '#6a7689' };
const SKIN = ['#34283e', '#67384a', '#a85d5a', '#da916d'];
const TEETH = [{ x0: 528, x1: 576 }, { x0: 688, x1: 736 }, { x0: 848, x1: 896 }]; // tip spans, at y 128
const TIP = 128;
const OPEN = { x0: 592, x1: 944, y0: 150, y1: 256 }; // the torn opening onto the gallery beyond

// --- far: the gallery beyond, more hoppers in rows -----------------------------------------------
function hopperSil(g, cx, top, s, c, skin) {
  const w = Math.round(40 * s), h = Math.round(56 * s), m = Math.max(2, Math.round(8 * s));
  poly(g, c, [cx - w, top, cx + w, top, cx + m, top + h, cx - m, top + h]);
  box(g, c, cx - Math.max(1, Math.round(s * 2)), 0, Math.max(1, Math.round(s * 3)), top);
  if (skin) box(g, skin, cx - m, top + h, 2 * m, Math.max(1, Math.round(5 * s)));
}
function far(g, P) {
  // the gallery beyond is hazed: pale air low down, the hoppers dark against it
  band(g, [['#141826', 70], ['#1c2232', 30], ['#283044', 30], ['#36405a', 30], ['#44566d', 26], ['#3a465c', 20], ['#283044', P.h]], 0, 0, P.w);
  for (const [s, top, gap, c, skin] of [[0.22, 182, 30, '#2e374c', '#5a4452'], [0.36, 186, 48, '#20263a', '#5a3a48'], [0.56, 190, 76, '#141826', '#67384a']])
    for (let x = (s * 97) % gap; x < P.w + gap; x += gap) hopperSil(g, Math.round(x), P.margin + top - Math.round(56 * s), s, c, skin);
  // the gallery's floor: the comb line repeated, faintly hot
  box(g, '#141826', 0, P.margin + 214, P.w, P.h); box(g, '#3a1420', 0, P.margin + 213, P.w, 1); dither(g, '#5c1a1e', 0, P.margin + 212, P.w, 1);
}

// --- the wall plane -------------------------------------------------------------------------------
function panels(g, x0, x1, y0, y1, C, seed) {
  box(g, C[1], x0, y0, x1 - x0, y1 - y0);
  for (let x = x0, i = seed; x < x1; i++) {
    const w = [46, 60, 38, 52][i % 4];
    box(g, C[2], x + 2, y0, Math.min(w, x1 - x) - 3, y1 - y0); box(g, C[3], x + 2, y0, 1, y1 - y0); box(g, C[0], x + w - 1, y0, 1, y1 - y0);
    for (let y = y0 + 40 + (i * 29) % 40; y < y1; y += 70) { box(g, C[0], x + 2, y, w - 3, 1); box(g, C[3], x + 2, y + 1, w - 3, 1); }
    x += w;
  }
}
const COLD = ['#0f121d', '#151927', '#1b2030', '#252b3e'];
const CALM = ['#1c2134', '#22283c', '#272e44', '#2f374e'];     // mid-value, behind the carriers

// the great hopper over the comb: funnel from the ceiling well, hoops, a skirted mouth, two chains
const HOP = { cx: 214, top: 0, w: 118, mouth: 22, bot: 104 };
function bigHopper(g) {
  const { cx, top, w, mouth, bot } = HOP;
  const pts = [cx - w, top, cx + w, top, cx + mouth, bot, cx - mouth, bot];
  poly(g, ink, pts.map((v, i) => v + (i % 2 ? (i > 4 ? 2 : 0) : v < cx ? -2 : 2)));
  poly(g, IRON.b, pts);
  // its light side (left) and dark side
  poly(g, IRON.m, [cx - w + 4, top, cx - w * 0.45, top, cx - mouth * 0.3, bot, cx - mouth + 2, bot]);
  poly(g, IRON.d, [cx + w * 0.5, top, cx + w - 3, top, cx + mouth - 2, bot, cx + mouth * 0.4, bot]);
  // hoop bands, foreshortened as it narrows
  for (const v of [0.18, 0.42, 0.66, 0.86]) {
    const y = Math.round(top + (bot - top) * v), hw = Math.round(w + (mouth - w) * v);
    box(g, ink, cx - hw, y, 2 * hw, 3); box(g, IRON.l, cx - hw + 2, y, Math.round(hw * 0.9), 1); box(g, IRON.m, cx - hw + 1, y + 1, 2 * hw - 2, 1);
    for (let x = cx - hw + 6; x < cx + hw - 4; x += 12) box(g, IRON.h, x, y + 1, 1, 1);
  }
  // a stencil plate: HOPPER 6
  box(g, ink, cx - 20, 30, 40, 9); box(g, IRON.d, cx - 19, 31, 38, 7);
  // the mouth's rubber skirt, hanging slack
  for (let x = cx - mouth - 2; x <= cx + mouth + 2; x++) {
    const l = 8 + Math.round(3 * Math.sin(x * 0.7) + 2 * Math.sin(x * 0.23));
    box(g, ink, x, bot + 2, 1, l + 1); box(g, x < cx - 6 ? SKIN[2] : SKIN[1], x, bot + 2, 1, l); if (x % 3 === 0) box(g, SKIN[0], x, bot + 2 + l - 3, 1, 3);
  }
  box(g, ink, cx - mouth - 3, bot, 2 * mouth + 6, 3); box(g, IRON.l, cx - mouth - 2, bot, 2 * mouth + 4, 1);
  // the chains, from the lip down toward where the carriers hang (stopping short above them)
  for (const [x0, y0, x1, y1] of [[cx - 60, 50, 162, 146], [cx + 40, 60, 258, 132]]) {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 4);
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n + Math.sin(k / n * Math.PI) * 6);
      box(g, ink, x - 1, y - 1, 3, 4); box(g, k % 2 ? IRON.l : IRON.m, x, y, 1, 2);
    }
  }
}

// the comb's housing: a dark bed under the teeth, a drum's curve, a hot slot
function combBed(g) {
  box(g, '#0c0d16', 96, 204, 240, 36);
  for (let x = 98; x < 336; x += 6) box(g, '#141624', x, 206, 3, 32);
  box(g, ink, 96, 202, 240, 2);
  // the slot between the teeth roots: a faint ember line
  dither(g, '#3a1420', 96, 236, 240, 4);
}

// the module alcove (cols 1-5, rows 8-11) and the coat on its hook
function alcove(g) {
  panels(g, 16, 96, 128, 192, ['#141826', '#1a1f2e', '#20263a', '#2c344b'], 2);
  // the hook
  box(g, ink, 80, 134, 3, 5); box(g, IRON.l, 81, 134, 1, 3); box(g, ink, 82, 138, 3, 2);
  // the coat: a work coat hung by its loop, shoulders square, one sleeve folded in, collar turned
  const cx = 82, t = 140;
  poly(g, ink, [cx - 10, t + 3, cx - 3, t, cx + 3, t, cx + 10, t + 3, cx + 11, t + 40, cx - 11, t + 40]);
  poly(g, '#45403f', [cx - 9, t + 4, cx - 3, t + 1, cx + 3, t + 1, cx + 9, t + 4, cx + 10, t + 39, cx - 10, t + 39]);
  box(g, '#5a524c', cx - 9, t + 5, 3, 33); box(g, '#302c2e', cx + 6, t + 6, 3, 33);
  box(g, '#302c2e', cx, t + 4, 1, 34);                            // the front edge
  poly(g, '#5a524c', [cx - 4, t + 1, cx, t + 8, cx + 4, t + 1]);  // the collar
  box(g, '#302c2e', cx - 7, t + 22, 5, 1); box(g, '#302c2e', cx + 3, t + 22, 5, 1); // pockets
  box(g, '#8a7a5c', cx + 1, t + 12, 1, 1); box(g, '#8a7a5c', cx + 1, t + 19, 1, 1); box(g, '#8a7a5c', cx + 1, t + 26, 1, 1); // buttons
  // a name tape, unreadable
  box(g, '#6a6258', cx - 8, t + 9, 6, 2);
}

function wall(g, P) {
  panels(g, 0, W, 0, H, COLD, 0);
  // the calm wall behind the carriers: plain mid-value sheet, nothing else on it
  panels(g, 120, 300, 112, 204, CALM, 1);
  // its edges dissolve into the cold wall (no hard box)
  for (let k = 0; k < 4; k++) { dither(g, COLD[1], 120, 112 + k, 180, 1, k); dither(g, COLD[1], 120 + k, 112, 1, 92, k); dither(g, COLD[1], 299 - k, 112, 1, 92, k); }
  dither(g, CALM[1], 120, 108, 180, 4);
  bigHopper(g);
  combBed(g);
  alcove(g);
  // the right cell: hoppers' feed pipes rising out of the ceiling (above each tooth)
  for (const t of TEETH) { const cx = (t.x0 + t.x1) / 2; box(g, IRON.d, cx - 10, 0, 20, 16); }
  // the torn opening: a ragged hole low in the back wall onto the gallery beyond
  g.clearRect(OPEN.x0, OPEN.y0, OPEN.x1 - OPEN.x0, OPEN.y1 - OPEN.y0);
  for (let x = OPEN.x0; x < OPEN.x1; x += 3) {
    const d = Math.round(4 + 6 * hash(x, 1, 5));
    box(g, COLD[2], x, OPEN.y0, 3, d); box(g, ink, x, OPEN.y0 + d, 3, 1);
  }
  for (let y = OPEN.y0; y < OPEN.y1; y += 3) { const d = Math.round(3 + 5 * hash(y, 2, 5)); box(g, COLD[2], OPEN.x0, y, d, 3); box(g, ink, OPEN.x0 + d, y, 1, 3); }
  // the A2 door above lets a cold band of the hall's light in; it falls on the plank at row 8
  g.save(); g.globalAlpha = 0.12;
  poly(g, '#91a8a7', [386, 0, 446, 0, 482, 256, 422, 256]);
  g.globalAlpha = 0.12; poly(g, '#c9c4aa', [398, 0, 432, 0, 468, 256, 434, 256]);
  g.restore();
  // a stencil on the wall near the A2 door: the gallery's number
  box(g, ink, 400, 24, 34, 9); box(g, COLD[2], 401, 25, 32, 7);
}

// --- terrain: the ceiling teeth are hoppers --------------------------------------------------------
function terrain(g, T) {
  // walk each tooth row by row and repaint it as funnel iron (sides kept from the material)
  for (let r = 1; r <= 7; r++) for (let c = 31; c <= 57; c++) {
    if (!T.solid(c, r) || T.solid(c, 8)) continue;
    const x = c * 16, y = r * 16;
    const L = !T.solid(c - 1, r), R = !T.solid(c + 1, r);
    box(g, IRON.b, x + (L ? 5 : 0), y, 16 - (L ? 5 : 0) - (R ? 5 : 0), 16);
    if (L) box(g, IRON.m, x + 5, y, 3, 16);
    if (R) box(g, IRON.d, x + 8, y, 3, 16);
    // a hoop every other row
    if (r % 2 === 0) { box(g, ink, x + (L ? 5 : 0), y + 6, 16 - (L ? 5 : 0) - (R ? 5 : 0), 2); box(g, IRON.l, x + (L ? 6 : 0), y + 6, 16 - (L ? 6 : 0) - (R ? 6 : 0), 1); }
    if (hash(c, r, 9) < 0.3) box(g, IRON.h, x + 8, y + 3, 1, 1);
  }
  // the mouths: a lip ring under each tooth
  for (const t of TEETH) { box(g, ink, t.x0 - 2, TIP - 2, t.x1 - t.x0 + 4, 3); box(g, IRON.l, t.x0 - 1, TIP - 2, t.x1 - t.x0 + 2, 1); }
}

// --- live: the skirts breathe --------------------------------------------------------------------
function skirts(g, f) {
  const t = time(f), calm = still(f);
  TEETH.forEach((tt, i) => {
    const ph = calm ? 0.3 : ((t + i * 1.7) % 5.2) / 5.2;
    const breath = Math.sin(ph * Math.PI * 2);           // in (draw up) / out (billow down)
    for (let x = tt.x0 - 1; x <= tt.x1 + 1; x++) {
      const base = 9 + Math.round(2.5 * Math.sin(x * 0.6 + i) + 1.5 * Math.sin(x * 0.21));
      const ripple = calm ? 0 : Math.round(2 * Math.sin(x * 0.35 - t * 3.1 + i));
      const l = Math.max(3, base + Math.round(breath * 3) + ripple);
      const p = at(f.cam, 1, x, TIP + 1);
      box(g, ink, p.x, p.y, 1, l + 1);
      box(g, x < (tt.x0 + tt.x1) / 2 - 6 ? SKIN[2] : SKIN[1], p.x, p.y, 1, l);
      if ((x & 3) === 0) box(g, SKIN[0], p.x, p.y + l - 3, 1, 3);
      if (x === tt.x0 + 6 || x === tt.x0 + 18) box(g, SKIN[3], p.x, p.y + 1, 1, 2);
    }
  });
}

export default room({
  far, wall, terrain,
  k: { far: [0.2, 0.12], mid: [0.5, 0.4] },
  live: { back: skirts },
});
