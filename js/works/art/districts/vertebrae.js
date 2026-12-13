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

// ---------------------------------------------------------------------------------------------------
// MV-04 district kit (B1, B2, B3, B5, B7, B8). Everything below is additive; the slice API above is
// unchanged. All drawing is integer and hard-edged; nothing here reads the clock.
//
//   LEATHER, SKIN                  ramps [ink, shade, body, lit, heat rim] for hides and workers
//   seg(g, x0, y0, x1, y1, w, c)   a centred square-brush stroke (line() is top-left anchored)
//   limb(g, x0, y0, x1, y1, w, ramp)  an inked stroke lit from below (two passes, shade under)
//   digits(g, x, y, str, c, s)     cast numerals and a few letters (3x5 font, s = pixel size)
//   plaque(g, x, y, str, o)        a cast number plate: ink rim, recessed face, raised numerals
//   lung(g, cx, by, w, h, sq, o)   a leather lung-bellows standing on a base, top press plate;
//                                  sq 0 (full) .. 1 (squeezed). o: { ramp, pleats, seam, torn, brand }
//   rocker(g, px, py, ang, l0, l1, o)  an iron rocker beam on a pivot; returns the two ends
//   worker(g, hx, hy, o)           a labourer hanging from a chain by the wrists, hands at (hx, hy).
//                                  o: { drop: body sag px, lean, knees, head, flip, ramp, slump }
//   chain(g, x0, y0, x1, y1, c)    a hanging chain of alternating links
//   gear(g, cx, cy, r, n, a, o)    a spur gear: n teeth, angle a; o: { ramp, depth, hub, spokes }
//   louvre(g, x, y, w, h, open, o) a bank of horizontal slats, open 0 (shut) .. 1 (fully open)
//   pegs(g, x, y0, y1, step, seed) climbing pegs hammered into a wall, worn bright on top
// ---------------------------------------------------------------------------------------------------
export const LEATHER = [ink, '#2a1621', '#47222c', '#6a3236', '#b3603f'];
export const SKIN = [ink, '#24161f', '#3d2429', '#5e3833', '#a8673f'];

export function seg(g, x0, y0, x1, y1, w, c) {
  const o = Math.floor(w / 2);
  line(g, c, x0 - o, y0 - o, x1 - o, y1 - o, w);
}
export function limb(g, x0, y0, x1, y1, w, ramp = SKIN) {
  seg(g, x0, y0, x1, y1, w + 2, ramp[0]);
  seg(g, x0, y0, x1, y1, w, ramp[2]);
  if (w >= 3) seg(g, x0, y0 + 1, x1, y1 + 1, Math.max(1, w - 2), ramp[1]);
  if (w >= 2) seg(g, x0, y0 + Math.floor(w / 2), x1, y1 + Math.floor(w / 2), 1, ramp[4]);
}

const FONT = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  B: '110101110101110', T: '111010010010010', I: '111010010010111', V: '101101101101010', X: '101101010101101',
  L: '100100100100111', N: '101111111111101', O: '111101101101111', '-': '000000111000000', '.': '000000000000010',
  '/': '001001010100100', C: '111100100100111',
};
export function digits(g, x, y, str, c, s = 1) {
  let u = x;
  for (const ch of String(str)) {
    const m = FONT[ch];
    if (m) for (let i = 0; i < 15; i++) if (m[i] === '1') box(g, c, u + (i % 3) * s, y + Math.floor(i / 3) * s, s, s);
    u += 4 * s;
  }
  return u;
}
export function plaque(g, x, y, str, o = {}) {
  const s = o.s || 1, w = String(str).length * 4 * s + 3 * s + 1, h = 5 * s + 6;
  box(g, ink, x, y, w, h);
  box(g, o.face || m1, x + 1, y + 1, w - 2, h - 2);
  box(g, o.lit || m2, x + 1, y + 1, w - 2, 1);
  box(g, web, x + 1, y + h - 2, w - 2, 1);
  digits(g, x + 2 + s, y + 4, str, web, s);
  digits(g, x + 2 + s, y + 3, str, o.ink || m3, s);
  box(g, ink, x + 2, y + 2, 1, 1); box(g, ink, x + w - 3, y + 2, 1, 1);
  return w;
}

// A lung-bellows: two lobes of stitched hide hanging from a bronchus, under an iron press frame. The
// base board sits on by; cx is the axis; w, h the pair's size at rest. sq 0 (full) .. 1 (squeezed):
// the lobes shorten and bulge. The bronchial tree shows as raised seams, so it reads as a lung, not a
// sack. o: { ramp, torn, brand, seed }. Returns the y of the press frame's top.
export function lung(g, cx, by, w, h, sq = 0, o = {}) {
  const R = o.ramp || LEATHER, [k, d, b, a, rim] = R, seed = o.seed || 1;
  const hh = Math.round(h * (1 - 0.36 * sq)), top = by - hh, bulge = 1 + 0.18 * sq;
  // each lobe: narrow at the apex (top), full and rounded at the base; the inner edge straighter
  // (the fissure), the rim bumpy where hides join. Lit from below: dark apex, warm base.
  const lobe = (lx, lw, dir) => {
    const prof = t => {
      const u = Math.min(1, t * 1.12), round = t > 0.9 ? Math.sqrt(Math.max(0, 1 - ((t - 0.9) / 0.13) ** 2)) : 1;
      return Math.max(2, Math.round(lw * bulge * (0.28 + 0.72 * Math.sin(u * Math.PI / 2)) * (0.55 + 0.45 * round) * (1 + 0.04 * Math.sin(t * 19 + seed * 3 + dir))));
    };
    for (let y = top + 4; y < by; y++) {
      const t = (y - top - 4) / Math.max(1, hh - 4), hw = prof(t);
      const x0 = lx - hw + (dir > 0 ? Math.round(hw * 0.12) : 0), x1 = lx + hw - (dir < 0 ? Math.round(hw * 0.12) : 0);
      box(g, k, x0 - 1, y, x1 - x0 + 3, 1);
      box(g, d, x0, y, x1 - x0 + 1, 1);
      if (t > 0.45) { const li = Math.round((x1 - x0) * (t - 0.45) * 1.1); box(g, b, dir < 0 ? x0 + 1 : x1 - li, y, li, 1); }
      if (t > 0.78) { const li = Math.round((x1 - x0) * (t - 0.78) * 1.4); box(g, a, dir < 0 ? x0 + 2 : x1 - li - 1, y, li, 1); }
      if (t < 0.5 && (y & 1)) box(g, b, dir < 0 ? x0 + 1 : x1 - 1, y, 1, 1);   // a thin lit edge up the outside
    }
    const hw = prof(0.97);
    box(g, rim, lx - hw + 4, by - 2, 2 * hw - 8, 1);
    return prof;
  };
  const off = Math.round(w * 0.25), lw = Math.round(w * 0.27);
  const pl = lobe(cx - off, lw - 2, -1), pr = lobe(cx + off, lw, 1);
  // the bronchial tree: raised seams branching inside each lobe (clipped to the lobe)
  const inside = (x, y, lx, prof) => { const t = (y - top - 4) / Math.max(1, hh - 4); return t > 0 && t < 0.95 && Math.abs(x - lx) < prof(t) - 3; };
  const tree = (x, y, ang, len, depth, lx, prof) => {
    if (depth > 3 || len < 4) return;
    let u = x, v = y;
    for (let i = 1; i <= len; i++) {
      const nx = Math.round(x + Math.sin(ang) * i), ny = Math.round(y + Math.cos(ang) * i);
      if (!inside(nx, ny, lx, prof)) break;
      box(g, k, nx, ny, 1, 1); box(g, depth < 2 ? a : b, nx + 1, ny, 1, 1);
      u = nx; v = ny;
    }
    if (u === x && v === y) return;
    tree(u, v, ang - 0.5, len * 0.6, depth + 1, lx, prof); tree(u, v, ang + 0.45, len * 0.62, depth + 1, lx, prof);
  };
  const hil = top + Math.round(hh * 0.2);
  tree(cx - off + 4, hil, -0.25, hh * 0.3, 0, cx - off, pl); tree(cx + off - 4, hil, 0.25, hh * 0.3, 0, cx + off, pr);
  // hide seams: stitched joins between skins, running round each lobe
  for (const [lx, dir, prof] of [[cx - off, -1, pl], [cx + off, 1, pr]]) {
    const ys = top + Math.round(hh * (0.55 + 0.1 * hash(seed, dir)));
    const hw = prof((ys - top - 4) / Math.max(1, hh - 4));
    box(g, k, lx - hw + 2, ys, 2 * hw - 4, 1);
    for (let x = lx - hw + 3; x < lx + hw - 2; x += 3) { box(g, k, x, ys - 1, 1, 3); box(g, a, x + 1, ys - 1, 1, 1); }
  }
  // a brand burnt into one hide (the hide had a register entry)
  if (o.brand) { const bx = cx + off - 6, byy = top + Math.round(hh * 0.62); box(g, d, bx - 2, byy - 2, 4 * String(o.brand).length + 3, 9); digits(g, bx, byy, o.brand, '#1e0c12', 1); }
  // the bronchus: the stem rising from the fissure through the press frame
  box(g, k, cx - 5, top - 10, 11, 18); box(g, d, cx - 4, top - 10, 9, 18); box(g, b, cx - 4, top - 10, 2, 18);
  for (let y = top - 8; y < top + 6; y += 5) { box(g, k, cx - 5, y, 11, 1); box(g, '#5c4446', cx - 4, y + 1, 9, 1); }
  // the press frame: an iron yoke across both lobes, bolted to two tie-rods
  const pw = Math.round(w * 0.9), py = top - 2;
  box(g, k, cx - pw / 2 - 1, py - 5, pw + 2, 7); box(g, m1, cx - pw / 2, py - 4, pw, 4); box(g, m3, cx - pw / 2, py - 4, pw, 1); box(g, copper, cx - pw / 2, py - 1, pw, 1);
  for (const u of [-pw / 2 + 3, pw / 2 - 6]) { box(g, k, cx + u, py - 3, 3, 3); box(g, k, cx + u + 1, py + 2, 1, by - py - 4); }
  // the base board
  box(g, k, cx - pw / 2 - 3, by - 1, pw + 6, 8); box(g, m0, cx - pw / 2 - 2, by, pw + 4, 6); box(g, m2, cx - pw / 2 - 2, by, pw + 4, 1);
  return py - 5;
}

// An iron rocker beam: pivot (px, py), angle ang (radians, + tips the right end down), arm lengths
// l0 (left) and l1 (right). Returns { L: [x, y], R: [x, y] } (the ends, for rods and chains).
export function rocker(g, px, py, ang, l0, l1, o = {}) {
  const c = Math.cos(ang), s = Math.sin(ang), th = o.th || 5;
  const L = [Math.round(px - c * l0), Math.round(py - s * l0)], Rr = [Math.round(px + c * l1), Math.round(py + s * l1)];
  seg(g, L[0], L[1], Rr[0], Rr[1], th + 2, ink);
  seg(g, L[0], L[1], Rr[0], Rr[1], th, m1);
  seg(g, L[0], L[1] - Math.floor(th / 2) + 1, Rr[0], Rr[1] - Math.floor(th / 2) + 1, 1, m2);
  seg(g, L[0], L[1] + Math.floor(th / 2), Rr[0], Rr[1] + Math.floor(th / 2), 1, copper);
  for (const [x, y] of [L, Rr]) { box(g, ink, x - 3, y - 3, 7, 7); box(g, m2, x - 2, y - 2, 5, 5); box(g, ink, x - 1, y - 1, 3, 3); }
  // the pivot: a vertebral boss
  oval(g, ink, px, py, 6, 6); oval(g, m2, px, py, 5, 5); oval(g, m1, px + 1, py + 1, 3, 3); box(g, m3, px - 3, py - 4, 3, 1); box(g, ink, px, py, 1, 1);
  return { L, R: Rr };
}

export function chain(g, x0, y0, x1, y1, c = m2) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4));
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
    if (i & 1) { box(g, ink, x - 1, y, 3, 5); box(g, c, x, y + 1, 1, 3); } else { box(g, ink, x - 1, y, 3, 4); box(g, c, x - 1, y + 1, 1, 2); box(g, c, x + 1, y + 1, 1, 2); }
  }
}

// A labourer hanging by the wrists from a chain (hands at hx, hy). The weight of the body is the
// work. Built from rects with a 1-px ink silhouette: raised arms with air between them and the head,
// broad shoulders, a narrow waist, dark trousers, bare feet. o: { lean, knees (feet on the floor:
// the legs fold), slump (head down, shoulders dropped), head (turn: -1, 0, 1), flip, ramp, cloth }.
export function worker(g, hx, hy, o = {}) {
  const R = o.ramp || SKIN, C = o.cloth || ['#1c1824', '#2a2433'], f = o.flip ? -1 : 1;
  const lean = Math.round((o.lean || 0) * f), kn = Math.max(0, Math.min(6, o.knees || 0)), sl = o.slump ? 2 : 0;
  const parts = [];                                   // [x, y, w, h, colour]
  const P = (x, y, w, h, c) => parts.push([x, y, w, h, c]);
  // arms: from the shackle out to the shoulders, 2 px, stepped
  for (let i = 0; i < 10 + sl; i++) { const u = Math.round(i * 0.45); P(hx - 3 - u, hy + 1 + i, 2, 1, R[2]); P(hx + 2 + u, hy + 1 + i, 2, 1, R[2]); }
  const sy = hy + 11 + sl;                            // shoulder line
  P(hx - 7, sy, 15, 3, R[2]);                         // shoulders
  // the head between the arms, bowed or turned
  const hdx = hx - 2 + (o.head || 0) * f, hdy = hy + 5 + sl * 2;
  P(hdx, hdy, 5, 6, R[2]);
  // torso tapering to the waist, shifted by the lean
  for (let i = 0; i < 9; i++) { const w = 13 - Math.round(i * 0.7), x = hx - Math.floor(w / 2) + Math.round((lean * i) / 12); P(x, sy + 3 + i, w, 1, R[2]); }
  const wy = sy + 12, wx = hx + Math.round((lean * 9) / 12);
  // trousers and legs; knees fold forward when the feet take weight
  P(wx - 4, wy, 9, 4, C[1]);
  const leg = (s) => {
    const kx = wx + s * 2 + f * Math.round(kn * 0.6), ky = wy + 7 - Math.round(kn * 0.4);
    for (let i = 0; i < 4; i++) P(Math.round(wx + s * 2 + ((kx - wx - s * 2) * i) / 4) - 1, wy + 3 + Math.round(((ky - wy - 3) * i) / 4), 3, 2, C[1]);
    const fx = kx - f * Math.round(kn * 0.5), fy = ky + 7 - Math.round(kn * 0.3);
    for (let i = 0; i < 4; i++) P(Math.round(kx + ((fx - kx) * i) / 4) - 1, ky + Math.round(((fy - ky) * i) / 4), 3, 2, i < 2 ? C[1] : R[2]);
    P(fx - 1 + (s > 0 ? 0 : -1), fy + 1, 3, 1, R[2]);
    return [fx, fy + 1];
  };
  const F1 = leg(-1), F2 = leg(1);
  for (const [x, y, w, h] of parts) box(g, ink, x - 1, y - 1, w + 2, h + 2);
  for (const [x, y, w, h, c] of parts) box(g, c, x, y, w, h);
  // modelling: the back of the head and the far side in shadow, a hot rim under everything
  box(g, R[1], hdx + (f > 0 ? 3 : 0), hdy, 2, 6); box(g, R[1], hdx, hdy, 5, 1);
  box(g, R[3], hdx + (f > 0 ? 0 : 3), hdy + 4, 2, 2);                     // the face catching the heat
  box(g, R[1], hx + f * 3, sy + 3, 3, 8);                                   // the far flank
  box(g, R[3], hx - f * 5 + (f < 0 ? -1 : 0), sy + 4, 2, 5);                // ribs on the near side
  box(g, R[4], wx - 3, wy - 1, 7, 1);                                       // the belly over the belt
  box(g, ink, wx - 4, wy, 9, 1);                                            // the belt
  box(g, C[0], wx + f * 1, wy + 1, 1, 3);
  box(g, R[4], F1[0] - 1, F1[1], 3, 1); box(g, R[4], F2[0] - 1, F2[1], 3, 1);
  // the shackle
  box(g, ink, hx - 4, hy - 2, 9, 4); box(g, m2, hx - 3, hy - 1, 7, 1); box(g, m3, hx - 3, hy - 1, 2, 1);
  return { feet: Math.max(F1[1], F2[1]) };
}

// A spur gear drawn crisp from polygons: n teeth on radius r, depth d, angle a.
export function gear(g, cx, cy, r, n, a = 0, o = {}) {
  const [k, d, b, l] = o.ramp || [ink, m0, m1, m2], dep = o.depth || Math.max(3, Math.round(r * 0.12));
  const pts = [], ptsIn = [];
  for (let i = 0; i < n; i++) {
    const q = a + (i / n) * Math.PI * 2, w = Math.PI / n;
    for (const [qq, rr] of [[q - w * 0.5, r - dep], [q - w * 0.3, r], [q + w * 0.3, r], [q + w * 0.5, r - dep]]) {
      pts.push(cx + Math.cos(qq) * rr, cy + Math.sin(qq) * rr);
      ptsIn.push(cx + Math.cos(qq) * (rr - 1), cy + Math.sin(qq) * (rr - 1));
    }
  }
  poly(g, k, pts.map((v, i) => Math.round(v + (i % 2 ? 0 : 0))));
  poly(g, b, ptsIn);
  // lit upper-left tooth faces (heat comes from below: the lit band is the lower rim)
  oval(g, d, cx, cy, r - dep - 2, r - dep - 2);
  ring(g, l, cx, cy + 1, r - dep - 2, 1);
  if (o.spokes !== 0) {
    const ns = o.spokes || 6, hub = o.hub || Math.round(r * 0.28);
    oval(g, o.hole || web, cx, cy, r - dep - 6, r - dep - 6);
    for (let i = 0; i < ns; i++) {
      const q = a * 1 + (i / ns) * Math.PI * 2;
      seg(g, cx, cy, Math.round(cx + Math.cos(q) * (r - dep - 5)), Math.round(cy + Math.sin(q) * (r - dep - 5)), Math.max(3, Math.round(r * 0.12)), d);
    }
    oval(g, k, cx, cy, hub + 1, hub + 1); oval(g, d, cx, cy, hub, hub); oval(g, k, cx, cy, Math.round(hub / 3), Math.round(hub / 3));
    for (let i = -hub; i <= hub; i++) box(g, l, cx + i, cy + Math.round(Math.sqrt(Math.max(0, hub * hub - i * i))), 1, 1);
  }
}

// Louvre bank: slats as tilted bars. open 0 shows a shut face; 1 shows thin edges with the dark
// (or whatever is behind) between them. Drawn over an empty frame; returns nothing.
export function louvre(g, x, y, w, h, open, o = {}) {
  const [k, d, b, l] = o.ramp || [ink, m0, m1, m2], step = o.step || 6;
  for (let v = y; v < y + h; v += step) {
    const th = Math.max(1, Math.round(step * (1 - open * 0.8)));
    box(g, k, x, v, w, th);
    if (th > 2) { box(g, b, x, v, w, th - 1); box(g, l, x, v, w, 1); box(g, d, x, v + th - 2, w, 1); }
    else box(g, d, x, v, w, 1);
  }
}

export function pegs(g, x, y0, y1, step = 22, seed = 1) {
  for (let y = y0, i = 0; y < y1; y += step, i++) {
    const dx = Math.round((hash(i, seed) - 0.5) * 10);
    box(g, ink, x + dx - 1, y - 1, 9, 4); box(g, m2, x + dx, y, 7, 2); box(g, '#e0a676', x + dx, y, 5, 1);
  }
}
