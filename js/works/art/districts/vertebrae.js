// The Vertebrae · The Bellows (B1–B8, B6 excepted): cast iron, heat from below, compulsory rhythm.
// See BIBLE.md §5. Deterministic, presentation only.
//
//   import { room, pal, vertebra, chimneys, hoist, pulley } from '../districts/vertebrae.js';
//   export default room({ far, mid, wall, near, live, tiles, k });   // see common.js for the spec
//
// Exports
//   room(spec)                    a complete room module in the Vertebrae's materials and sky
//   pal                           the Vertebrae palette (palette.js vertebrae)
//   mats                          the terrain materials: hollow castings (override any via tiles)
//   sky(g, P)                     the default sky: near-black above, a heat band low down
//   far(g, P)                     the default vista: chimney banks with luminous slots, hoist lines
//   chimneys(g, P, opts)          a bank of far chimneys, each with lit vertical slots
//     opts: { seed, step, foot, colors: [shade, face, slot] }
//   hoist(g, x, y0, y1, colors)   a hanging hoist line (two strands, a hook) from y0 to y1
//   pulley(g, cx, cy, r, colors)  a split pulley: rim, spokes, the split, an axle boss
//   vertebra(g, cx, cy, s, colors, opts)   the district motif. A vertebra seen from behind: body,
//                                 transverse processes, a spinous process pointing down. s scales
//                                 (1 = 28 px wide). colors: [outline, shade, body, lit, rim].
//                                 opts: { ribs: px, rib reach each side (0 = none), flip }
//   BONE                          the default bone ramp for vertebra()
import { room as makeRoom, box, line, poly, oval, ring, band, dither, hash, spikeTeeth, anchorRing, hairline, motes, ink, milk, gold, fire, TILE } from './common.js';
import { vertebrae as pal } from '../palette.js';
export { pal };

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2] = pal.fold;
const copper = '#a2563f', web = '#16101d';
export const BONE = [ink, '#3b2533', '#6b4a4c', '#a27a68', '#e0b88c'];

export const mats = {
  // Hollow castings: dark webs between ribs, a boss on some ribs.
  core(g, x, y, T) {
    const { c, r } = T;
    box(g, pal.core, x, y, 16, 16);
    if ((c + r) % 2 === 0) { box(g, web, x + 6, y, 4, 16); box(g, '#2a1f31', x + 6, y, 1, 16); }
    if (r % 4 === 0) { box(g, web, x, y, 16, 1); box(g, '#2a1f31', x, y + 1, 16, 1); }
    if (hash(c, r, 4) < 0.06) { oval(g, ink, x + 8, y + 8, 3, 3); oval(g, m1, x + 8, y + 8, 2, 2); box(g, m2, x + 7, y + 7, 1, 1); }
  },
  side(g, x, y0, h, dir, T) {
    const e = dir > 0 ? x + 15 : x, s = -dir;
    box(g, ink, e, y0, 1, h);
    box(g, m2, e + s, y0, 1, h);
    box(g, m1, e + 2 * s, y0, 1, h);
    box(g, web, dir > 0 ? e - 4 : e + 3, y0, 2, h);
    // projecting ribs every 16 px, lit on the upper edge (the casting's bays)
    for (let y = y0 + 6; y < y0 + h - 4; y += 16) {
      box(g, ink, dir > 0 ? e - 6 : e + 1, y - 1, 6, 5);
      box(g, m1, dir > 0 ? e - 5 : e + 1, y, 5, 3);
      box(g, m2, dir > 0 ? e - 5 : e + 1, y, 5, 1);
    }
  },
  under(g, x0, y, w, T) {
    box(g, ink, x0, y + 12, w, 4);
    box(g, m0, x0, y + 9, w, 3);
    box(g, copper, x0 + 1, y + 14, w - 2, 1); // heat reflected from below
    for (let x = x0 + 4; x < x0 + w - 4; x += 8) box(g, ink, x, y + 9, 3, 3);
  },
  top(g, x0, y, w, T) {
    const L = !T.solid(T.c - 1, T.r), R = !T.solid(T.c + w / TILE, T.r);
    const a = x0 + (L ? 1 : 0), b = w - (L ? 1 : 0) - (R ? 1 : 0);
    box(g, ink, x0, y, w, 7);
    box(g, pal.lip, a, y, b, 1);
    box(g, f0, a, y + 1, b, 1);
    box(g, m3, a, y + 2, b, 1);
    box(g, m2, a, y + 3, b, 1);
    // the recessed flange, then the ribs below it
    box(g, web, x0 + 1, y + 5, w - 2, 2);
    for (let x = x0 + 3; x < x0 + w - 3; x += 12) {
      box(g, ink, x - 1, y + 6, 5, 7);
      box(g, m1, x, y + 7, 3, 5);
      box(g, m2, x, y + 7, 1, 1);
      if (hash(x, y, 2) < 0.18) { box(g, f1, x + 1, y + 9, 1, 1); }
    }
    if (L) box(g, ink, x0, y, 1, 12);
    if (R) box(g, ink, x0 + w - 1, y, 1, 12);
  },
  // Grates: a bar on feet, the air visible between them.
  oneway(g, x0, y, w, T) {
    box(g, ink, x0, y, w, 4);
    box(g, pal.lip, x0 + 1, y, w - 2, 1);
    box(g, f0, x0 + 1, y + 1, w - 2, 1);
    box(g, m2, x0 + 1, y + 2, w - 2, 1);
    for (let x = x0 + 2; x < x0 + w - 2; x += 6) { box(g, ink, x, y + 4, 3, 4); box(g, m1, x + 1, y + 4, 1, 3); }
    box(g, ink, x0, y + 7, w, 2); box(g, copper, x0 + 1, y + 8, w - 2, 1);
  },
  cracked(g, x, y, T) { hairline(g, x, y, T.c * 31 + T.r, ink, f1); },
  reinforced(g, x, y, T) {
    for (const v of [2, 9]) { box(g, ink, x, v + y - 1, 16, 5); box(g, m2, x, v + y, 16, 3); box(g, m3, x, v + y, 16, 1); box(g, ink, x + 4, v + y + 1, 2, 2); box(g, ink, x + 11, v + y + 1, 2, 2); }
  },
  anchor(g, x, y) { anchorRing(g, x, y, gold); },
  spike(g, x, y, dir) {
    spikeTeeth(g, x, y, dir, gg => { box(gg, ink, 0, 12, 16, 4); box(gg, m1, 0, 13, 16, 2); for (let i = 1; i < 16; i += 4) box(gg, f1, i, 13, 2, 1); });
  },
  slag(g, x, y, surface) {
    box(g, '#3a1420', x, y, 16, 16);
    dither(g, '#6a1e1e', x, y + 6, 16, 10, (x >> 4) & 1);
    if (surface) { box(g, ink, x, y, 16, 1); box(g, fire, x, y + 1, 16, 3); box(g, milk, x + 5, y + 1, 4, 1); box(g, '#b8361f', x, y + 4, 16, 2); }
  },
  frame(g, x, y, what) {
    if (what === 'H') { box(g, ink, x, y, 16, 16); box(g, web, x + 3, y, 10, 16); }
  },
};

// The default sky: near-black above, warming to a heat band at the bottom of the view.
export function sky(g, P) {
  const s = pal.sky;
  band(g, [[s[0], 60], [s[1], 50], [s[2], 50], [s[3], 40], [s[4], 30], [s[5], 26], [s[6], 14]], 0, 0, 480);
}

// Far chimney banks with luminous vertical slots counting out the bays.
export function chimneys(g, P, o = {}) {
  const seed = o.seed || 1, step = o.step || 40, foot = o.foot ?? P.h;
  const [shade, face, slot] = o.colors || [pal.far[0], pal.far[1], pal.far[3]];
  for (let x = -10, i = 0; x < P.w + 10; x += step * (0.7 + hash(i, seed) * 0.6), i++) {
    const w = 10 + Math.floor(hash(i, seed, 2) * 4) * 4, top = Math.floor(P.h * (0.15 + hash(i, seed, 3) * 0.4));
    box(g, shade, x, top, w, foot - top);
    box(g, face, x + 1, top + 2, 2, foot - top - 2);
    box(g, shade, x - 2, top, w + 4, 3);
    // the slots: lit from inside, counted in bays
    for (let y = top + 12; y < foot - 8; y += 18) if (hash(i, y, seed) < 0.55) box(g, slot, x + Math.floor(w / 2) - 1, y, 2, 9);
  }
}
export function hoist(g, x, y0, y1, colors = [ink, m1, m3]) {
  const [o, b, a] = colors;
  box(g, o, x - 1, y0, 2, y1 - y0); box(g, b, x, y0, 1, y1 - y0);
  box(g, o, x + 3, y0, 2, y1 - y0 - 6); box(g, a, x + 3, y0, 1, y1 - y0 - 6);
  // the hook
  box(g, o, x - 2, y1, 9, 3); box(g, b, x - 1, y1 + 1, 7, 1);
  box(g, o, x + 1, y1 + 3, 3, 8); box(g, o, x - 2, y1 + 9, 6, 3); box(g, a, x + 2, y1 + 4, 1, 5);
}
export function pulley(g, cx, cy, r, colors = [ink, m1, m2, m3]) {
  const [o, d, b, a] = colors;
  oval(g, o, cx, cy, r + 1, r + 1);
  oval(g, b, cx, cy, r, r);
  oval(g, o, cx, cy, r - 3, r - 3);
  oval(g, d, cx, cy, r - 4, r - 4);
  for (let i = 0; i < 4; i++) { const q = i * Math.PI / 4 + 0.3; line(g, b, cx - Math.cos(q) * (r - 3), cy - Math.sin(q) * (r - 3), cx + Math.cos(q) * (r - 3), cy + Math.sin(q) * (r - 3), 2); }
  box(g, o, cx - r - 1, cy - 1, 2 * r + 3, 2); // the split
  oval(g, o, cx, cy, 3, 3); oval(g, a, cx, cy, 2, 2);
  for (let i = -r; i < 0; i++) { const u = Math.round(Math.sqrt(r * r - i * i)); box(g, a, cx - u, cy + i, 1, 1); }
}
// The motif: a vertebra seen from behind. Its centre (cx, cy); s = scale.
export function vertebra(g, cx, cy, s = 1, colors = BONE, o = {}) {
  const [k, d, b, a, w] = colors, S = v => Math.round(v * s);
  // the ribs first (behind): a curve out from each transverse process, bowing down then up
  if (o.ribs) for (const dir of [-1, 1]) {
    let px = cx + dir * S(12), py = cy - S(2);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24, x = cx + dir * (S(12) + t * o.ribs), y = cy - S(2) + Math.round(Math.sin(t * Math.PI) * S(6) - t * t * S(10));
      line(g, k, px, py - 1, x, y - 1, S(4) + 2);
      line(g, d, px, py, x, y, S(4));
      line(g, b, px, py, x, y - 1, Math.max(1, S(2)));
      px = x; py = y;
    }
    box(g, k, px - 2, py - S(3), 5, S(5) + 2); box(g, a, px - 1, py - S(3) + 1, 3, 1);
  }
  // transverse processes
  poly(g, k, [cx - S(16), cy - S(5), cx + S(16), cy - S(5), cx + S(14), cy + S(2), cx - S(14), cy + S(2)]);
  poly(g, d, [cx - S(15), cy - S(4), cx + S(15), cy - S(4), cx + S(13), cy + S(1), cx - S(13), cy + S(1)]);
  box(g, b, cx - S(15), cy - S(4), S(30), Math.max(1, S(2)));
  // the body (lamina) and the spinous process pointing down
  oval(g, k, cx, cy, S(9) + 1, S(8) + 1);
  oval(g, b, cx, cy, S(9), S(8));
  oval(g, d, cx + S(2), cy + S(2), S(6), S(5));
  poly(g, k, [cx - S(4) - 1, cy + S(4), cx + S(4) + 1, cy + S(4), cx + 1, cy + S(17) + 1, cx - 1, cy + S(17) + 1]);
  poly(g, b, [cx - S(3), cy + S(4), cx + S(3), cy + S(4), cx, cy + S(16)]);
  box(g, d, cx, cy + S(6), 1, S(9));
  // the lit rims: daylight never reaches here, so the heat lights the lower edges
  for (let i = -S(8); i <= S(8); i++) box(g, w, cx + i, cy + Math.round(S(8) * Math.sqrt(Math.max(0, 1 - (i / (S(9) + 0.5)) ** 2))), 1, 1);
  box(g, a, cx - S(8), cy - S(4), S(5), 1);
  box(g, k, cx - 1, cy - S(6), 3, S(3)); // the neural canal, dark
}

export function far(g, P) {
  chimneys(g, P, { seed: 3, step: 46 });
  for (let i = 0; i < 6; i++) { const x = Math.floor(hash(i, 11) * P.w); box(g, pal.far[0], x, 0, 1, Math.floor(P.h * (0.3 + hash(i, 12) * 0.4))); }
}

export const D = {
  name: 'vertebrae', pal, mats, sky, far,
  k: { far: [0.2, 0.15], mid: [0.55, 0.45] },
  dark: 'rgba(18,10,20,0.55)',
  // Heat rising: sparks and ash drifting up, faster than the Intake's dust.
  light(g, f) { motes(g, f, '#ed9d6488', 12, 2, -14, 0.5, 0.6, [1, 2]); },
};
export const room = spec => makeRoom(D, spec);
