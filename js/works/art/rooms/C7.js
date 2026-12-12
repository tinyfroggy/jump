// Room C7, Archive Gate (The Registry). See BIBLE.md §6 C7.
// Entries are sealed here before they go to the Registrar. The door to the Registrar's hall (bottom
// right; the BIBLE's "top" predates the map) is held by the clasp: two great forearms come out of the
// wall and their hands lock over the doorway, fingers interlaced, and where the thumbs cross they have
// been sealed with wax, a thumbprint pressed into it. Above, an arch opens on the archive aisle, sealed
// bundles going away into the dark. The rest lamp burns by the door: this is the last quiet. Dust sifts
// from the clasp in a double beat (the Registrar, on the other side).
import { room, pal, backWall, SKIN, WALL, taper, finger, PAGE } from '../districts/registry.js';
import { box, line, poly, oval, ring, hash, time, still, ink } from '../districts/common.js';

const W = 480, H = 544;
const [m0, m1, m2, m3] = pal.metal;
const ARCH = { x: 204, y: 24, w: 140, h: 128 };
// The clasp's flesh: the district skin, one step warmer in its light (lamp from below-left).
const FLESH = ['#221a28', '#3c2f3e', '#5c4a52', '#87706a', '#b49e88'];
const WAX = ['#2a0f18', '#4e1824', '#7a2c3c', '#a0475b'];

// --- far: the archive aisle through the arch -------------------------------------------------------
function far(g, P) {
  box(g, '#0f121a', 0, 0, P.w, P.h);
  const cx = P.margin + ARCH.x + (ARCH.w >> 1), top = P.margin + 6;
  // shelf bays going away: each pair nearer is taller and wider; sealed bundles on the boards
  for (let i = 5; i >= 0; i--) {
    const hw = 18 + i * 14, h = 40 + i * 26, y0 = top + 70 - i * 10, c = ['#1a202c', '#1e2532', '#222a38', '#262f3e', '#2a3443', '#2e3949'][i];
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? cx - hw - 12 - i * 3 : cx + hw;
      box(g, c, x0, y0, 12 + i * 3, h);
      for (let v = y0 + 6; v < y0 + h; v += 8 + i) {
        box(g, '#141821', x0, v, 12 + i * 3, 1);
        if (i > 1 && hash(i, v, s + 2) < 0.4) box(g, '#4e1824', x0 + 3 + ((v + i) % 5), v - 2, 2, 2);  // a seal on a bundle
      }
    }
  }
  // the end of the aisle: a membrane window, small and far
  box(g, '#1c2630', cx - 8, top + 50, 16, 30);
  box(g, pal.far[0], cx - 6, top + 54, 12, 24); box(g, pal.far[1], cx - 4, top + 58, 8, 16); box(g, pal.far[2], cx - 2, top + 62, 4, 8);
}

// --- wall ------------------------------------------------------------------------------------------
function arch(g) {
  const { x, y, w, h } = ARCH, r = w >> 1;
  // the frame: courses of bound folios round the opening
  oval(g, ink, x + r, y + r, r + 8, r + 8); box(g, ink, x - 8, y + r, w + 16, h - r + 6);
  oval(g, WALL[3], x + r, y + r, r + 6, r + 6); box(g, WALL[3], x - 6, y + r, w + 12, h - r + 4);
  for (let a = 0; a <= 16; a++) {                                    // the voussoirs: bundle ends
    const t = Math.PI + (a / 16) * Math.PI, px = x + r + Math.round(Math.cos(t) * (r + 3)), py = y + r + Math.round(Math.sin(t) * (r + 3));
    box(g, WALL[0], px - 1, py - 1, 3, 3);
  }
  // cut the opening
  g.save(); g.globalCompositeOperation = 'destination-out';
  oval(g, '#000', x + r, y + r, r, r); box(g, '#000', x, y + r, w, h - r);
  g.restore();
  // the sill: a rail of iron the bundles slid along
  box(g, ink, x - 10, y + h, w + 20, 6); box(g, m2, x - 9, y + h + 1, w + 18, 2); box(g, m3, x - 9, y + h + 1, w + 18, 1);
}

// The clasp. Drawing order makes the interlace: A's palm-back, B's fingers over it, B's back, A's fingers
// over that; thumbs last, crossed, sealed.
// The clasp, seen from the front as clasped hands are: the two hands locked together with the backs of
// the eight interlaced fingers curling down over the front, alternating one hand and the other, the
// nails in a row along the bottom; the thumbs crossed on top and sealed. (Seen from above the hands
// read as balls, crates or a coil; this view is the one everyone knows.)
const K = { x: 416, y: 404 };                      // centre of the knuckle row
const FB = ['#1a1420', '#2e2432', '#463a44', '#6a5a5a', '#8e7c70'];   // B: a step darker, further from the lamp
function arm(g, pts, rs, lit) {
  for (let i = 0; i + 3 < pts.length; i += 2) taper(g, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], rs[i >> 1], rs[(i >> 1) + 1], FLESH, lit);
}
function fingerDown(g, x, y, len, w, F, nail) {
  // a finger's back curling down: knuckle on top, two creases, rounded tip, the nail at the bottom
  const h = len;
  box(g, ink, x - 1, y - 1, w + 2, h + 1); oval(g, ink, x + (w >> 1), y + h - 1, (w >> 1) + 1, 3);
  box(g, F[2], x, y, w, h - 1); oval(g, F[2], x + (w >> 1), y + h - 2, w >> 1, 2);
  box(g, F[3], x + 1, y, 2, h - 3);                                      // lit side (the lamp is left)
  box(g, F[1], x + w - 2, y, 2, h - 2);
  box(g, F[4], x + 1, y + 1, w - 3, 2);                                  // the knuckle
  for (const k of [0.4, 0.68]) box(g, F[1], x + 1, y + Math.round(h * k), w - 2, 1);   // the creases
  box(g, F[0], x + 1, y + h - 5, w - 2, 4); box(g, nail, x + 2, y + h - 4, w - 4, 2);   // the nail
}
function clasp(g) {
  const { x, y } = K;
  // the forearms come in level from both sides, like the two straps of a book's clasp: A out of a
  // bound bundle on the wall at the left, B out of the wall beside the door
  arm(g, [334, y + 14, x - 36, y + 12], [12, 12], 1);
  arm(g, [492, y + 16, x + 36, y + 14], [12, 12], -1);
  line(g, FLESH[3], 344, y + 6, 376, y + 5); line(g, '#4a3a4a', 350, y + 18, 374, y + 17);   // a tendon, a vein
  for (const [bx, F] of [[328, 0], [462, 1]]) {                       // the binding cuffs
    box(g, ink, bx - 4, y - 2, 10, 32); box(g, '#5e5a58', bx - 3, y - 1, 8, 30); box(g, '#8a8478', bx - 3, y - 1, 1, 30);
    for (let v = y + 3; v < y + 28; v += 6) box(g, ink, bx - 3, v, 8, 1);
  }
  // the heels of the hands at either side
  oval(g, ink, x - 30, y + 14, 15, 18); oval(g, FLESH[2], x - 30, y + 14, 14, 17); oval(g, FLESH[3], x - 34, y + 7, 6, 7);
  oval(g, ink, x + 30, y + 15, 15, 18); oval(g, FB[2], x + 30, y + 15, 14, 17); oval(g, FB[1], x + 34, y + 22, 7, 8);
  // the eight fingers, woven: each hand's fingers lean in toward the other hand as they curl down, so
  // the row reads as fingers and not as a rack of tubes; the knuckles make an arch, the nails a row
  const L = [22, 27, 31, 33, 33, 31, 27, 22], R = [4.2, 4.6, 4.8, 4.8, 4.8, 4.8, 4.6, 4.2];
  const order = [0, 7, 1, 6, 2, 5, 3, 4];                               // outer fingers first: inner ones overlap them
  for (const i of order) {
    const a = i % 2 === 0, F = a ? FLESH : FB, kx = x - 28 + i * 8, ky = y - 2 + Math.round(Math.abs(i - 3.5) * Math.abs(i - 3.5) * 0.5);
    const lean = a ? 3 : -3, tx = kx + lean, ty = ky + L[i];
    taper(g, kx, ky, tx, ty, R[i], R[i] - 0.8, F, a ? 1 : -1);
    oval(g, ink, kx, ky, Math.ceil(R[i]) + 1, 3); oval(g, F[3], kx, ky, Math.ceil(R[i]), 2); box(g, F[4], kx - 1, ky - 1, 2, 1);   // knuckle
    box(g, F[1], Math.round((kx + tx) / 2) - 2, Math.round((ky + ty) / 2), 4, 1);                                                    // crease
    box(g, ink, tx - 2, ty - 4, 5, 5); box(g, a ? '#cdbfa6' : '#a49882', tx - 1, ty - 3, 3, 2);                                       // nail
  }
  // the thumbs, crossed on top, A's over B's, and the seal over the cross
  taper(g, x + 24, y, x - 8, y - 16, 5, 4, FB, -1);
  box(g, FB[0], x - 11, y - 19, 4, 4); box(g, '#a49882', x - 10, y - 18, 2, 2);
  taper(g, x - 24, y, x + 10, y - 18, 5.5, 4.5, FLESH, 1);
  box(g, FLESH[0], x + 8, y - 21, 4, 4); box(g, '#cdbfa6', x + 9, y - 20, 2, 2);
  seal(g, x + 1, y - 10);
}
function seal(g, x, y) {
  // wax poured over the crossed thumbs, run down between them, a thumbprint pressed in
  oval(g, ink, x, y, 10, 9); oval(g, WAX[1], x, y, 9, 8); oval(g, WAX[2], x - 1, y - 1, 7, 6);
  box(g, WAX[1], x + 4, y + 7, 3, 7); box(g, ink, x + 4, y + 14, 3, 1); box(g, WAX[2], x + 4, y + 7, 1, 5);   // the drip
  box(g, WAX[1], x - 7, y + 6, 2, 5);
  // the print: concentric ridges, broken, off-centre
  for (const r of [5, 3, 1]) {
    for (let a = 0; a < 20; a++) {
      if (hash(r, a) < 0.25) continue;
      const t = (a / 20) * Math.PI * 2;
      box(g, WAX[0], x - 1 + Math.round(Math.cos(t) * r * 0.8), y - 1 + Math.round(Math.sin(t) * r), 1, 1);
    }
  }
  box(g, WAX[3], x - 5, y - 5, 3, 1);                                     // the light on the rim
}

// The doorway's jamb (the lintel is the terrain): bundle ends, worn at hand height.
function doorway(g) {
  box(g, ink, 456, 452, 8, 76); box(g, WALL[3], 457, 454, 7, 74);
  for (let v = 456; v < 528; v += 5) box(g, WALL[0], 457, v, 7, 1);
  box(g, '#3e4656', 457, 486, 7, 8);                                       // worn where hands steadied
}

// The sealing desk at the bottom left: where entries were tied, waxed and pressed before they went in.
function desk(g) {
  const x = 56, y = 492;
  box(g, ink, x, y, 92, 5); box(g, m1, x + 1, y + 1, 90, 2); box(g, m2, x + 1, y + 1, 90, 1);
  for (const lx of [x + 4, x + 84]) { box(g, ink, lx, y + 5, 5, 31); box(g, m0, lx + 1, y + 5, 3, 31); }
  // a stack of tied entries, each sealed, and the last one open
  for (let i = 0; i < 4; i++) { box(g, ink, x + 10, y - 6 - i * 6, 30, 6); box(g, PAGE[1], x + 11, y - 5 - i * 6, 28, 4); box(g, WAX[2], x + 24, y - 5 - i * 6, 3, 3); }
  box(g, ink, x + 46, y - 3, 24, 3); box(g, PAGE[2], x + 47, y - 3, 22, 2);
  // the wax pot on its trivet, the seal stamp lying by it
  box(g, ink, x + 74, y - 10, 12, 10); box(g, '#3a3036', x + 75, y - 9, 10, 8); box(g, WAX[1], x + 76, y - 9, 8, 2);
  box(g, ink, x + 60, y - 6, 10, 3); box(g, '#6a5a4a', x + 61, y - 5, 8, 1); box(g, ink, x + 68, y - 8, 4, 7);
  // the stool pushed back
  box(g, ink, x + 30, y + 14, 18, 3); box(g, ink, x + 32, y + 17, 2, 19); box(g, ink, x + 44, y + 17, 2, 19);
}

function near(g) {
  // the edge of a bundle stack in the foreground, bottom left; a hanging tag cord at the top right
  // (the left column at the bottom is the C2 shutter's: kept clear)
  for (const [lx, n] of [[60, 34], [66, 22]]) { line(g, '#0e1018', lx, 16, lx, 16 + n, 2); box(g, '#0e1018', lx - 3, 16 + n, 8, 10); }
  line(g, '#0e1018', 452, 16, 452, 60, 2); box(g, '#0e1018', 447, 60, 11, 14);
}

// --- live: dust from the clasp, in a double beat -----------------------------------------------------
const BEAT = 2.6;
function worldLive(g, f) {
  if (still(f)) return;
  const t = time(f);
  for (let i = 0; i < 14; i++) {
    const beat = i & 1 ? 0.28 : 0;                          // the second thump just after the first
    const age = (t - beat + hash(i, 1) * 0.2) % BEAT;
    if (age > 1.9) continue;
    const x = 370 + Math.floor(hash(i, 2) * 92) + Math.round(Math.sin(t * 1.3 + i) * 1);
    const y = 440 + Math.round(age * age * 22 + age * 10);
    if (y > 526) continue;
    box(g, age < 0.4 ? '#9a9486' : '#6a6862', x, y, 1, 1);
  }
}

export default room({
  far,
  wall(g) {
    backWall(g, 0, 0, W, H, 71);
    arch(g);
    doorway(g);
    desk(g);
    clasp(g);
  },
  near,
  live: { world: worldLive },
});
