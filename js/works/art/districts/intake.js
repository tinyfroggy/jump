// The Intake · The Discard (A1–A8): cold iron, folded sheet, daylight through a missing wall.
// See BIBLE.md §5. Deterministic, presentation only.
//
//   import { room, pal, horn, bundle, pylons } from '../districts/intake.js';
//   export default room({ far, mid, wall, near, live, tiles, k });   // see common.js for the spec
//
// Exports
//   room(spec)                    a complete room module in the Intake's materials and sky
//   pal                           the Intake palette (palette.js intake)
//   mats                          the terrain materials (override any of them per room via tiles)
//   sky(g, P)                     the default banded daylight sky (screen-fixed)
//   far(g, P)                     the default vista: descending pylons, suspended causeways
//   pylons(g, P, opts)            far pylons losing their feet in the haze
//     opts: { seed, y0, foot, step, colors: [shade, face, lit] }
//   causeway(g, x0, x1, y, sag, colors, seed, step=9)  a suspended causeway, hangers every `step` px
//   horn(g, cx, top, len, bell, dir, colors)   a receiving horn: throat at (cx, top), bell at the
//                                 bottom, len px long, bell px wide; dir -1/1 bends the throat
//                                 colors: [outline, shadow, body, lit, rim, mouth?]
//   bundle(g, x, y, w, seed, colors)           a body sewn into a sheet, head left, lying on a belt
//   ribs(g, x, y0, y1, colors)                 a torn exterior wall stanchion with sheet stubs
import { room as makeRoom, box, line, poly, oval, band, dither, hash, mix, spikeTeeth, anchorRing, hairline, motes, ink, milk, gold, fire, TILE } from './common.js';
import { intake as pal } from '../palette.js';
export { pal };

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2] = pal.fold;

export const mats = {
  core(g, x, y, T) {
    const { c, r } = T;
    box(g, pal.core, x, y, 16, 16);
    // Large quiet panels: seams every few tiles, staggered per band of rows.
    if (hash(c, Math.floor(r / 3), 1) < 0.3) box(g, '#161a2b', x, y, 1, 16);
    if (r % 3 === Math.floor(c / 4) % 3) { box(g, '#161a2b', x, y, 16, 1); box(g, '#22273c', x, y + 1, 16, 1); }
    if (hash(c, r, 3) < 0.05) { box(g, '#22273c', x + 5, y + 6, 6, 4); for (let j = 0; j < 3; j++) box(g, '#161a2b', x + 6, y + 6 + j * 1.5, 4, 1); }
  },
  side(g, x, y0, h, dir, T) {
    const e = dir > 0 ? x + 15 : x;           // the outer pixel column
    const s = -dir;                           // inward step
    box(g, ink, e, y0, 1, h);
    box(g, m3, e + s, y0, 1, h);
    box(g, f1, e + 2 * s, y0, 1, h);
    box(g, f2, e + 3 * s, y0, 1, h);
    box(g, m1, dir > 0 ? x + 7 : x + 4, y0, 5, h);
    box(g, m2, e + 4 * s, y0, 1, h);
    for (let y = y0; y < y0 + h; y += 2) box(g, m1, dir > 0 ? x + 6 : x + 9, y + ((y >> 1) & 1), 1, 1);
    for (let y = y0 + 16; y < y0 + h; y += 16) {
      if (hash(T.c, y >> 4, 5) < 0.45) { box(g, ink, dir > 0 ? x + 7 : x + 1, y, 8, 1); box(g, m2, dir > 0 ? x + 7 : x + 2, y + 1, 7, 1); }
    }
  },
  under(g, x0, y, w, T) {
    box(g, ink, x0, y + 13, w, 3);
    box(g, m0, x0, y + 10, w, 3);
    dither(g, m0, x0, y + 9, w, 1);
    for (let x = x0 + 6; x < x0 + w - 4; x += 16) if (hash(x, y, 7) < 0.4) { box(g, ink, x, y + 16, 1, 2); box(g, m2, x - 1, y + 12, 3, 1); }
  },
  top(g, x0, y, w, T) {
    const L = !T.solid(T.c - 1, T.r), R = !T.solid(T.c + w / TILE, T.r);
    box(g, ink, x0, y, w, 6);
    box(g, pal.lip, x0 + (L ? 1 : 0), y, w - (L ? 1 : 0) - (R ? 1 : 0), 1);
    box(g, f0, x0 + (L ? 1 : 0), y + 1, w - (L ? 1 : 0) - (R ? 1 : 0), 1);
    box(g, f1, x0 + (L ? 1 : 0), y + 2, w - (L ? 2 : 0) - (R ? 2 : 0), 2);
    box(g, f2, x0 + (L ? 2 : 0), y + 4, w - (L ? 3 : 0) - (R ? 3 : 0), 1);
    box(g, m2, x0 + (L ? 2 : 0), y + 6, w - (L ? 4 : 0) - (R ? 4 : 0), 1);
    box(g, m1, x0 + (L ? 2 : 0), y + 7, w - (L ? 4 : 0) - (R ? 4 : 0), 3);
    dither(g, m1, x0 + 2, y + 10, w - 4, 1);
    // Seams every two or three tiles; an inset vent in an occasional panel; plain groups between.
    let x = x0 + 24 + Math.floor(hash(x0, y, 1) * 16);
    while (x < x0 + w - 8) {
      box(g, ink, x, y + 1, 1, 9);
      box(g, f0, x + 1, y + 2, 1, 1);
      if (hash(x, y, 2) < 0.3) for (let j = 0; j < 3; j++) box(g, ink, x + 5 + j * 3, y + 7, 2, 2);
      x += 32 + Math.floor(hash(x, y, 3) * 3) * 8;
    }
    if (L) box(g, ink, x0, y, 1, 11);
    if (R) box(g, ink, x0 + w - 1, y, 1, 11);
  },
  oneway(g, x0, y, w, T) {
    box(g, ink, x0, y, w, 5);
    box(g, milk, x0 + 1, y, w - 2, 1);
    box(g, f0, x0 + 1, y + 1, w - 2, 1);
    box(g, f1, x0 + 2, y + 2, w - 4, 1);
    for (let x = x0 + 4; x < x0 + w - 3; x += 16) {
      box(g, ink, x, y + 5, 3, 3);
      box(g, m2, x + 1, y + 5, 1, 2);
      box(g, ink, x + 8, y + 1, 1, 2);
    }
  },
  cracked(g, x, y, T) { hairline(g, x, y, T.c * 31 + T.r, ink, f0); },
  reinforced(g, x, y, T) {
    for (const v of [3, 10]) { box(g, ink, x, y + v - 1, 16, 4); box(g, m2, x, y + v, 16, 2); box(g, m3, x, y + v, 16, 1); box(g, f0, x + 3, y + v, 1, 1); box(g, f0, x + 12, y + v, 1, 1); }
  },
  anchor(g, x, y) { anchorRing(g, x, y, gold); },
  spike(g, x, y, dir) {
    spikeTeeth(g, x, y, dir, gg => { box(gg, ink, 0, 12, 16, 4); box(gg, m1, 0, 13, 16, 2); for (let i = 1; i < 16; i += 5) box(gg, m3, i, 13, 2, 1); });
  },
  slag(g, x, y, surface) {
    box(g, '#3a1420', x, y, 16, 16);
    dither(g, '#5c1a1e', x, y + 8, 16, 8, (x >> 4) & 1);
    if (surface) { box(g, ink, x, y, 16, 1); box(g, fire, x, y + 1, 16, 3); box(g, milk, x + 3, y + 1, 4, 1); box(g, '#a52a1e', x, y + 4, 16, 2); }
  },
  frame(g, x, y, what) {
    if (what === 'H') { box(g, ink, x, y, 16, 16); box(g, '#101221', x + 3, y, 10, 16); }
  },
};

// The default sky: banded overcast daylight, brightest at the gulf below mid-height.
export function sky(g, P) {
  const s = pal.sky;
  band(g, [[s[0], 34], [s[1], 26], [s[2], 28], [s[3], 30], [s[4], 30], [s[5], 26], [s[6], 8], [s[5], 14], [s[4], 22], [s[3], 26], [s[2], 26]], 0, 0, 480);
}

// Far pylons that lose their feet in the haze.
export function pylons(g, P, o = {}) {
  const seed = o.seed || 1, step = o.step || 46, y0 = o.y0 ?? 0, foot = o.foot ?? P.h - 70;
  const [shade, face, lit] = o.colors || [pal.far[0], pal.far[1], pal.far[2]];
  for (let x = -20, i = 0; x < P.w + 20; x += step * (0.6 + hash(i, seed) * 0.8), i++) {
    const w = 4 + Math.floor(hash(i, seed, 2) * 4) * 2, bottom = foot - Math.floor(hash(i, seed, 3) * 30);
    box(g, shade, x, y0, w, bottom - y0);
    box(g, face, x + 1, y0, w - 3, bottom - y0);
    box(g, lit, x + 1, y0, 1, bottom - y0);
    for (let y = y0 + 10 + Math.floor(hash(i, seed, 4) * 20); y < bottom - 10; y += 24 + Math.floor(hash(i, y, seed) * 20)) {
      box(g, shade, x - 2, y, w + 4, 3);
      box(g, lit, x - 2, y, w + 2, 1);
    }
    dither(g, shade, x, bottom, w, 6, i & 1);
  }
}
// A suspended causeway: a sagging deck with hangers and tiny bundles.
export function causeway(g, x0, x1, y, sag, colors, seed = 1, step = 9) {
  const [shade, face, lit] = colors;
  for (let x = x0; x < x1; x++) {
    const q = (x - x0) / (x1 - x0) * 2 - 1, v = Math.round(y + sag * (1 - q * q));
    box(g, shade, x, v, 1, 3);
    box(g, face, x, v, 1, 1);
    if ((x - x0) % step === 0) box(g, shade, x, v - Math.round(sag * (1 - q * q)) - 12, 1, Math.round(sag * (1 - q * q)) + 12);
    if (hash(x, seed) < 0.05) { box(g, lit, x, v - 2, 2, 2); box(g, shade, x, v - 1, 3, 1); }
  }
}
export function far(g, P) {
  pylons(g, P, { seed: 3, step: 52, foot: P.h - 90 });
  causeway(g, -10, P.w * 0.6, P.margin + 92, 14, [pal.far[0], pal.far[2], pal.far[3]], 4);
  causeway(g, P.w * 0.4, P.w + 10, P.margin + 120, 10, [pal.far[0], pal.far[2], pal.far[3]], 5);
}

// A receiving horn hanging from above: the throat at (cx, top) narrows upward, the bell flares
// open at the bottom (an exponential trumpet). dir bends the throat sideways (-1 left, 1 right).
// colors: [outline, shadow, body, lit, rim, mouth]. Light comes from the left.
export function horn(g, cx, top, len, bell, dir = 0, colors = [ink, m0, m1, m2, m3]) {
  const [o, d, b, a, w, hole = '#0d0f1d'] = colors, r0 = 2, R = bell / 2;
  const rad = t => r0 + (R - r0) * Math.pow(t, 5);
  const off = t => Math.round(dir * t * t * len * 0.18);
  for (let i = 0; i <= len; i++) {
    const t = i / len, r = Math.round(rad(t)), x = cx + off(t), y = top + i;
    box(g, o, x - r - 1, y, 2 * r + 3, 1);
    box(g, d, x - r, y, 2 * r + 1, 1);
    box(g, b, x - r, y, Math.max(1, Math.round(r * 1.1)), 1);
    box(g, a, x - r, y, Math.max(1, Math.round(r * 0.35)), 1);
  }
  for (const t of [0.35, 0.7]) { const i = Math.round(t * len), r = Math.round(rad(t)) + 1, x = cx + off(t); box(g, o, x - r, top + i, 2 * r + 1, 2); box(g, w, x - r + 1, top + i, 1, 1); }
  // the mouth, seen from a little below: a dark ellipse inside a lit rim
  const x = cx + off(1), y = top + len, r = Math.round(R);
  const ry = Math.max(2, Math.round(r * 0.22));
  for (let v = -ry; v <= ry; v++) {
    const u = Math.round(r * Math.sqrt(1 - (v / (ry + 0.5)) ** 2));
    box(g, o, x - u - 1, y + v, 2 * u + 3, 1);
    box(g, v < 0 ? w : hole, x - u, y + v, 2 * u + 1, 1);
  }
  const ri = Math.max(1, r - 2), ryi = Math.max(1, ry - 1);
  for (let v = -ryi; v <= ryi; v++) { const u = Math.round(ri * Math.sqrt(1 - (v / (ryi + 0.5)) ** 2)); box(g, hole, x - u, y + v + 1, 2 * u + 1, 1); }
}
// A body sewn into a sheet, lying on a belt, feet at (x, y): head end left, a cord at the neck,
// the knees and the feet. w is the length in px (12..24).
export function bundle(g, x, y, w, seed = 0, colors = [ink, '#3c3f50', '#6c6f7a', '#a29d90', pal.tissue[2]]) {
  const [o, d, b, a, skin] = colors, h = Math.max(4, Math.round(w * 0.3));
  // silhouette: a rounded head, a dip at the neck, the chest the highest point, tapering to the feet
  const top = i => { const q = i / w; return q < 0.18 ? h - 1 - Math.round(Math.abs(q - 0.09) * 14) : q < 0.24 ? h - 2 : q < 0.5 ? h : Math.max(2, Math.round(h - (q - 0.5) * h * 1.3)); };
  for (let i = 0; i < w; i++) { const t = top(i); box(g, o, x + i, y - t - 1, 1, t + 1); box(g, d, x + i, y - t, 1, t); box(g, b, x + i, y - t, 1, 1); }
  box(g, o, x - 1, y - h + 2, 1, h - 2); box(g, o, x + w, y - 3, 1, 3);
  box(g, a, x + 1, y - h + 1, 2, 1); box(g, a, x + Math.round(w * 0.3), y - h, Math.round(w * 0.15), 1);
  for (const q of [0.22, 0.62, 0.9]) box(g, o, x + Math.round(w * q), y - top(Math.round(w * q)), 1, top(Math.round(w * q)));
  if (hash(seed, 9) < 0.4) box(g, skin, x + w, y - 2, 2, 1); // a foot left uncovered
}
// A torn stanchion of the missing exterior wall, from y0 to y1, with sheet stubs.
export function ribs(g, x, y0, y1, seed = 0, colors = [ink, m0, m1, m2]) {
  const [o, d, b, a] = colors;
  box(g, o, x - 1, y0, 7, y1 - y0);
  box(g, d, x, y0, 5, y1 - y0);
  box(g, b, x, y0, 2, y1 - y0);
  box(g, a, x, y0, 1, y1 - y0);
  for (let y = y0 + 6; y < y1 - 6; y += 14 + Math.floor(hash(seed, y) * 16)) {
    const len = 6 + Math.floor(hash(seed, y, 2) * 18), s = hash(seed, y, 3) < 0.5 ? -1 : 1;
    const x1 = s < 0 ? x - len : x + 5;
    box(g, o, x1, y - 1, len, 5);
    box(g, b, x1, y, len, 3);
    box(g, a, x1, y, len, 1);
    // a torn end: a gap, then a stub
    box(g, o, s < 0 ? x1 - 3 : x1 + len + 2, y + 1, 2, 4);
  }
}

export const D = {
  name: 'intake', pal, mats, sky, far,
  k: { far: [0.16, 0.1], mid: [0.5, 0.4] },
  dark: 'rgba(14,16,28,0.55)',
  light(g, f) { motes(g, f, '#e4e0c466', 14, 2, 5); },
};
export const room = spec => makeRoom(D, spec);
