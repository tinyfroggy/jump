// The Registry · The Living Assembly (C1–C8): binding, transmitted light through membranes.
// See BIBLE.md §5. Deterministic, presentation only.
//
//   import { room, pal, membrane, shelf, spines, stitches } from '../districts/registry.js';
//   export default room({ far, mid, wall, near, live, tiles, k });   // see common.js for the spec
//
// Exports
//   room(spec)                    a complete room module in the Registry's materials and sky
//   pal                           the Registry palette (palette.js registry)
//   mats                          the terrain materials: compressed folios in metal shoes
//   sky(g, P)                     the default sky: near-black, a membrane glow band at mid height
//   far(g, P)                     the default vista: membrane windows between dissolving shelves
//   membrane(g, x, y, w, h, seed, colors)   a tall arched window of stretched skin, veined, lit
//                                 from behind. colors: [frame, skin, glow, vein]
//   shelf(g, x, y, w, colors)     one shelf board with a metal shoe edge
//   spines(g, x, y, w, h, seed, colors)     a row of ledger spines standing on a shelf at y (their
//                                 feet), up to h tall: bands, labels, a few swollen or stitched
//                                 colors: [outline, dark, mid, lit edge, flesh, label?, thread?]
//   stitches(g, x0, y0, x1, y1, n, colors)  n cross-stitches along a seam (tendon thread)
//   PAGE                          the page/skin ramp: [ink, shadow, mid, lit, edge]
import { room as makeRoom, box, line, poly, oval, band, dither, hash, spikeTeeth, anchorRing, hairline, motes, ink, milk, gold, fire, TILE } from './common.js';
import { registry as pal } from '../palette.js';
export { pal };

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2] = pal.fold;
const leaf = '#20253a', bind = '#12151f';
export const PAGE = [ink, '#5a5260', '#8f8478', '#beb29a', '#e9e3c4'];

export const mats = {
  // Compressed folios: paired leaf edges stopping 2 px short of a broad vertical binding.
  core(g, x, y, T) {
    const { c, r } = T;
    box(g, pal.core, x, y, 16, 16);
    const b = (c + (r >> 1)) % 3 === 0;
    for (let v = 1; v < 16; v += 4) { box(g, leaf, x + (b ? 6 : 0), y + v, b ? 10 : 16, 1); box(g, leaf, x + (b ? 6 : 0), y + v + 1, b ? 10 : 16, 1); }
    if (b) { box(g, bind, x, y, 4, 16); box(g, '#262c40', x + 3, y, 1, 16); }
    if (hash(c, r, 6) < 0.04) { box(g, '#3a2a3a', x + 8, y + 5, 5, 2); }
  },
  side(g, x, y0, h, dir, T) {
    const e = dir > 0 ? x + 15 : x, s = -dir;
    box(g, ink, e, y0, 1, h);
    box(g, f1, e + s, y0, 1, h);          // the single green-grey bevel on the fore edge
    box(g, m1, e + 2 * s, y0, 1, h);
    box(g, bind, e + 3 * s, y0, 1, h);
    for (let y = y0 + 2; y < y0 + h; y += 3) box(g, '#2c3346', dir > 0 ? e - 9 : e + 4, y, 6, 1);
  },
  under(g, x0, y, w, T) {
    box(g, ink, x0, y + 13, w, 3);
    box(g, m1, x0, y + 11, w, 2);
    box(g, m2, x0 + 1, y + 11, w - 2, 1);
    for (let x = x0 + 6; x < x0 + w - 6; x += 24) { box(g, ink, x, y + 16, 3, 2); }
  },
  top(g, x0, y, w, T) {
    const L = !T.solid(T.c - 1, T.r), R = !T.solid(T.c + w / TILE, T.r);
    const a = x0 + (L ? 1 : 0), b = w - (L ? 1 : 0) - (R ? 1 : 0);
    box(g, ink, x0, y, w, 7);
    box(g, pal.lip, a, y, b, 1);
    box(g, f0, a, y + 1, b, 1);
    box(g, m2, a, y + 2, b, 2);   // the metal shoe
    box(g, m1, a, y + 4, b, 1);
    for (let x = x0 + 8 + Math.floor(hash(x0, y) * 8); x < x0 + w - 4; x += 24) { box(g, ink, x, y + 2, 1, 3); box(g, m3, x + 1, y + 2, 1, 1); }
    // the paired leaf edges under the shoe
    for (const v of [8, 9, 11]) box(g, '#2c3346', x0 + 2, y + v, w - 4, 1);
    if (L) box(g, ink, x0, y, 1, 11);
    if (R) box(g, ink, x0 + w - 1, y, 1, 11);
  },
  // Binding boards with index tabs hanging from them.
  oneway(g, x0, y, w, T) {
    box(g, ink, x0, y, w, 5);
    box(g, pal.lip, x0 + 1, y, w - 2, 1);
    box(g, f0, x0 + 1, y + 1, w - 2, 1);
    box(g, m1, x0 + 1, y + 2, w - 2, 2);
    for (let x = x0 + 5; x < x0 + w - 6; x += 12) {
      const c = hash(x, y, 3) < 0.25 ? '#a0475b' : f1;
      box(g, ink, x, y + 5, 5, 5); box(g, c, x + 1, y + 5, 3, 4);
    }
  },
  cracked(g, x, y, T) { hairline(g, x, y, T.c * 31 + T.r, ink, f1); },
  reinforced(g, x, y, T) {
    for (const v of [3, 10]) { box(g, ink, x, y + v - 1, 16, 4); box(g, m2, x, y + v, 16, 2); box(g, m3, x, y + v, 16, 1); box(g, ink, x + 7, y + v, 2, 2); }
  },
  anchor(g, x, y) { anchorRing(g, x, y, gold); },
  spike(g, x, y, dir) {
    spikeTeeth(g, x, y, dir, gg => { box(gg, ink, 0, 12, 16, 4); box(gg, m1, 0, 13, 16, 2); for (let i = 2; i < 16; i += 5) box(gg, f1, i, 13, 1, 1); });
  },
  slag(g, x, y, surface) {
    box(g, '#3a1420', x, y, 16, 16);
    dither(g, '#5c1a1e', x, y + 8, 16, 8, (x >> 4) & 1);
    if (surface) { box(g, ink, x, y, 16, 1); box(g, fire, x, y + 1, 16, 3); box(g, milk, x + 6, y + 1, 4, 1); box(g, '#a52a1e', x, y + 4, 16, 2); }
  },
  frame(g, x, y, what) {
    if (what === 'H') { box(g, ink, x, y, 16, 16); box(g, bind, x + 3, y, 10, 16); }
  },
};

// The default sky: near-black, a band of membrane glow at mid height where the windows are.
export function sky(g, P) {
  const s = pal.sky;
  band(g, [[s[0], 50], [s[1], 40], [s[2], 40], [s[3], 30], [s[2], 36], [s[1], 40], [s[0], 34]], 0, 0, 480);
}

export function membrane(g, x, y, w, h, seed = 1, colors = [pal.far[0], pal.far[2], pal.far[3], pal.far[1]]) {
  const [fr, skin, glow, vein] = colors, r = Math.floor(w / 2);
  // the arch and the frame
  oval(g, fr, x + r, y + r, r + 2, r + 2); box(g, fr, x - 2, y + r, w + 4, h - r + 2);
  oval(g, skin, x + r, y + r, r, r); box(g, skin, x, y + r, w, h - r);
  // brightest where it is stretched thinnest, the middle
  oval(g, glow, x + r, y + r + Math.floor(h * 0.25), Math.max(1, r - 3), Math.floor(h * 0.3));
  // veins branching down from the top
  let vx = x + r;
  for (let v = y + 2; v < y + h - 2; v += 2) {
    vx += hash(seed, v) < 0.5 ? -1 : 1; vx = Math.max(x + 1, Math.min(x + w - 2, vx));
    box(g, vein, vx, v, 1, 2);
    if (hash(seed, v, 2) < 0.12) line(g, vein, vx, v, vx + (hash(seed, v, 3) < 0.5 ? -1 : 1) * Math.floor(w * 0.35), v + 8);
  }
}
export function shelf(g, x, y, w, colors = [ink, m1, m2]) {
  const [o, b, a] = colors;
  box(g, o, x, y, w, 4); box(g, b, x, y + 1, w, 2); box(g, a, x, y + 1, w, 1);
}
export function spines(g, x, y, w, h, seed = 1, colors = [ink, '#2a3040', '#3a4458', '#566072', '#6a3a48', '#b8b49a', '#c9b898']) {
  const [o, d, b, a, flesh, label = '#b8b49a', thread = '#c9b898'] = colors;
  for (let i = 0, u = x; u < x + w - 3; i++) {
    const sw = 4 + Math.floor(hash(seed, i) * 5), sh = Math.floor(h * (0.6 + hash(seed, i, 2) * 0.4));
    if (u + sw > x + w) break;
    const swollen = hash(seed, i, 3) < 0.12, c = swollen ? flesh : hash(seed, i, 4) < 0.5 ? d : b;
    box(g, o, u, y - sh, sw, sh);
    box(g, c, u + 1, y - sh + 1, sw - 2, sh - 1);
    box(g, a, u + 1, y - sh + 1, 1, sh - 1);
    box(g, o, u + 1, y - sh + 4, sw - 2, 1); box(g, o, u + 1, y - 5, sw - 2, 1);
    if (hash(seed, i, 5) < 0.4) box(g, label, u + 1, y - Math.floor(sh / 2), sw - 2, 2); // a label
    if (swollen) for (let v = y - sh + 6; v < y - 6; v += 4) box(g, thread, u + Math.floor(sw / 2), v, 1, 2); // stitched shut
    u += sw + (hash(seed, i, 6) < 0.1 ? 3 : 0);
  }
}
export function stitches(g, x0, y0, x1, y1, n, colors = [ink, '#d8cfae']) {
  const [o, t] = colors;
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
    line(g, o, x - 3, y - 3, x + 3, y + 3, 2); line(g, o, x - 3, y + 3, x + 3, y - 3, 2);
    line(g, t, x - 2, y - 2, x + 2, y + 2, 1); line(g, t, x - 2, y + 2, x + 2, y - 2, 1);
  }
}

export function far(g, P) {
  const [f0_, f1_, f2_, f3_] = pal.far;
  for (let x = 10, i = 0; x < P.w; x += 64, i++) membrane(g, x, P.margin + 40 + (i % 2) * 6, 22, 120, i + 3);
  // shelves dissolving into ruled lines between the windows
  for (let y = P.margin + 30; y < P.h; y += 7) for (let x = 36; x < P.w; x += 64) box(g, '#1f2a36', x, y, 34, 1);
}

export const D = {
  name: 'registry', pal, mats, sky, far,
  k: { far: [0.18, 0.12], mid: [0.5, 0.4] },
  dark: 'rgba(12,16,22,0.55)',
  // Paper dust hanging in the membrane light, barely moving.
  light(g, f) { motes(g, f, '#c7c79255', 12, 1, 2, 0.5, 0.6, [1, 1]); },
};
export const room = spec => makeRoom(D, spec);
