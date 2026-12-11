// M4.1 architecture elements, painted into an indexed buffer (js/env/paint.js). Every element is
// built value-first (a silhouette mass in one ramp value, then a lit edge on the side that faces
// the room's key light, a shadow edge on the other side, then sparse texture), so a room reads in
// large shapes before any detail. Element painters are pure functions of their spec (no randomness
// beyond the cosmetic hash), so the same room always paints the same pixels.
//
// Conventions: o.v = base ramp step (0..7), o.ls = light side (-1 left, +1 right, 0 top only).
import { I, R, H, L, W, h01, bayer } from './paint.js';

const rv = v => R[Math.max(0, Math.min(7, Math.round(v)))];

// --- surfaces -------------------------------------------------------------------------------------
// Coursed masonry: blocks of bw x bh, staggered joints, top edge of each block catches light,
// sparse value variation. style: 'ashlar' (big blocks), 'brick' (small), 'plate' (riveted iron),
// 'crust' (cooled slag: fractured plates with glassy facets), 'rubble' (irregular).
export function surface(p, x, y, w, h, o = {}) {
  const v = o.v ?? 3, style = o.style || 'ashlar', seed = o.seed || 0;
  p.rect(x, y, w, h, rv(v));
  if (style === 'crust') return crust(p, x, y, w, h, o);
  const bw = o.bw || (style === 'brick' ? 8 : style === 'plate' ? 24 : 16);
  const bh = o.bh || (style === 'brick' ? 4 : style === 'plate' ? 16 : 8);
  for (let yy = 0; yy < h; yy++) {
    const course = Math.floor((y + yy) / bh), cy = (y + yy) - course * bh;
    const shift = (course & 1) ? bw >> 1 : 0;
    for (let xx = 0; xx < w; xx++) {
      const X = x + xx, Y = y + yy, bx = Math.floor((X + shift) / bw), cx = (X + shift) - bx * bw;
      const jitter = h01(bx, course, seed);
      const quiet = o.quiet;
      let c = v + (quiet ? (jitter < 0.05 ? -1 : 0) : (jitter < 0.12 ? -1 : jitter > 0.93 ? 1 : 0));
      if (style === 'plate') {
        if (cy === 0 || cx === 0) c = v - 1;
        else if (cy === 1) c = v + 1;
        else if ((cx === 3 || cx === bw - 3) && (cy === 3 || cy === bh - 3)) c = v + 2; // rivets
        else if ((cx === 3 || cx === bw - 3) && (cy === 4 || cy === bh - 2)) c = v - 1;
      } else {
        if (cy === bh - 1 || cx === bw - 1) c = v - 1;           // mortar / joint (shadow side)
        else if (cy === 0 && style !== 'rubble' && !quiet) c = v + 1; // top arris catches light
        else if (style === 'ashlar' && h01(X, Y, seed + 7) < 0.025) c = v - 1; // pitting
      }
      p.set(X, Y, rv(c));
    }
  }
  // A few cracks and stains (vertical drips from courses), never more than one per ~40 px.
  const n = Math.floor(w * h / 1600);
  for (let i = 0; i < n; i++) {
    if (h01(i, seed, 3) > (o.wear ?? 0.5)) continue;
    const sx = x + Math.floor(h01(i, seed, 4) * w), sy = y + Math.floor(h01(i, seed, 5) * h), len = 4 + Math.floor(h01(i, seed, 6) * 14);
    for (let k = 0; k < len; k++) p.set(sx + (k % 3 === 2 ? 1 : 0) * (h01(i, k) > 0.5 ? 1 : -1), sy + k, rv(v - 1));
  }
}

// Cooled slag crust: industrial pour strata, not ground. Slag is tipped in successive flows that
// cool as wavy layers: each layer a flat value, a thin dark glassy skin on its top, columnar
// shrinkage cracks through it (offset per layer, like cooled basalt/slag dumps) and sparse gas
// pores near its top. Boundaries are dark (never lit) so no layer reads as a walkable ledge.
// (M4.1 replaced a Voronoi "plate" crust that read as cobblestone / flagstones.)
function crust(p, x, y, w, h, o) {
  const v = o.v ?? 2, seed = o.seed || 0;
  // Layer boundaries: base heights on a seeded schedule, waviness a sum of two low sines.
  const tops = [];
  for (let yy = Math.floor(y / 4) * 4 - 32, i = 0; yy < y + h + 32; i++) { tops.push(yy); yy += 7 + Math.floor(h01(i, seed, 41) * 9); }
  const wave = (i, X) => Math.round(Math.sin(X * 0.021 + i * 1.7 + seed) * 2.2 + Math.sin(X * 0.057 + i * 0.6) * 1.1);
  for (let xx = 0; xx < w; xx++) {
    const X = x + xx;
    for (let i = 0; i + 1 < tops.length; i++) {
      const t0 = tops[i] + wave(i, X), t1 = tops[i + 1] + wave(i + 1, X);
      if (t1 <= y || t0 >= y + h) continue;
      const lv = v - (h01(i, seed, 43) < 0.35 ? 1 : 0);
      // Shrinkage cracks: per layer, at hashed spacing, slightly leaning.
      const sp = 12 + Math.floor(h01(i, seed, 44) * 14), off = Math.floor(h01(i, seed, 45) * sp);
      for (let Y = Math.max(y, t0); Y < Math.min(y + h, t1); Y++) {
        const d = Y - t0;
        let c = rv(lv);
        if (d === 0) c = rv(lv - 1);                                            // dark boundary
        else if (d === 1 && h01(X >> 2, i, seed + 46) < 0.55) c = I.C;         // glassy skin, broken
        else {
          const k = ((X + off + Math.floor(d * 0.25 * (h01(i, seed, 47) - 0.5) * 2)) % sp + sp) % sp;
          if (k === 0 && h01(X, i, seed + 48) < 0.92) c = rv(lv - (o.quiet ? 1 : 2));
          else if (d < 4 && h01(X, Y, seed + 49) < 0.035) c = rv(lv - 1);       // gas pore
        }
        p.set(X, Y, c);
      }
    }
  }
}

// --- structure --------------------------------------------------------------------------------
// Pier: a load-bearing mass with plinth and capital; lit edge facing the key light.
export function pier(p, x, y, w, h, o = {}) {
  const v = o.v ?? 3, ls = o.ls ?? 1, base = o.base ?? 8, cap = o.cap ?? 6;
  surface(p, x, y, w, h, { v, style: o.style || 'ashlar', bw: o.bw || w, bh: o.bh || 12, seed: o.seed });
  // Volume: shadow edge, lit edge (2 px), core line.
  const lit = ls >= 0 ? x + w - 2 : x, dark = ls >= 0 ? x : x + w - 2;
  p.rect(lit, y, 2, h, rv(v + 2));
  p.rect(dark, y, 2, h, rv(v - 1));
  p.rect(ls >= 0 ? lit - 1 : lit + 2, y, 1, h, rv(v + 1));
  if (base) {
    p.rect(x - 2, y + h - base, w + 4, base, rv(v));
    p.rect(x - 2, y + h - base, w + 4, 1, rv(v + 2));
    p.rect(ls >= 0 ? x + w : x - 2, y + h - base, 2, base, rv(v + 1));
  }
  if (cap) {
    p.rect(x - 3, y, w + 6, cap, rv(v));
    p.rect(x - 3, y + cap - 1, w + 6, 1, rv(v - 2));
    p.rect(x - 3, y, w + 6, 1, rv(v + 2));
  }
  if (o.outline !== false) { p.rect(x - (cap ? 3 : 0) - 1, y, 1, cap || 0, I.K); }
}

// Iron column: thinner, riveted bands, flared foot.
export function column(p, x, y, w, h, o = {}) {
  const v = o.v ?? 3, ls = o.ls ?? 1;
  p.rect(x, y, w, h, rv(v));
  p.rect(ls >= 0 ? x + w - 1 : x, y, 1, h, rv(v + 2));
  p.rect(ls >= 0 ? x : x + w - 1, y, 1, h, rv(v - 1));
  for (let yy = y + 10; yy < y + h - 6; yy += o.band || 28) {
    p.rect(x - 1, yy, w + 2, 3, rv(v + 1));
    p.rect(x - 1, yy + 2, w + 2, 1, rv(v - 1));
  }
  p.rect(x - 2, y + h - 4, w + 4, 4, rv(v));
  p.rect(x - 2, y + h - 4, w + 4, 1, rv(v + 1));
}

// Horizontal beam / girder carrying a floor or a rail. kind: 'girder' (riveted I-beam),
// 'timber', 'stone' (lintel). Knee braces at the given x positions.
export function beam(p, x0, x1, y, o = {}) {
  const v = o.v ?? 3, d = o.depth ?? 6, kind = o.kind || 'girder';
  p.rect(x0, y, x1 - x0, d, rv(v));
  p.rect(x0, y, x1 - x0, 1, rv(v + 2));
  p.rect(x0, y + d - 1, x1 - x0, 1, rv(v - 2));
  if (kind === 'girder') {
    p.rect(x0, y + 2, x1 - x0, d - 4, rv(v - 1));
    for (let x = x0 + 4; x < x1 - 2; x += 8) p.set(x, y + 1, rv(v + 3));
  } else if (kind === 'timber') {
    for (let x = x0; x < x1; x++) if (h01(x >> 2, y, 9) < 0.18) p.set(x, y + 2 + ((x >> 1) & 1), rv(v - 1));
  }
  for (const bx of o.braces || []) {
    const s = o.brace || 10;
    for (let k = 0; k < s; k++) { p.rect(bx - k - 1, y + d + k, 2, 1, rv(v - 1)); p.rect(bx + k, y + d + k, 2, 1, rv(v - 1)); }
  }
}

// String course: a projecting ledge that marks a floor level across the wall.
export function course(p, x0, x1, y, o = {}) {
  const v = o.v ?? 4;
  p.rect(x0, y, x1 - x0, 1, rv(v + 2));
  p.rect(x0, y + 1, x1 - x0, 2, rv(v));
  p.rect(x0, y + 3, x1 - x0, 1, rv(v - 2));
  if (o.dentils) for (let x = x0 + 2; x < x1 - 2; x += 6) p.rect(x, y + 4, 3, 2, rv(v - 1));
}

// Lattice truss between two chords.
export function truss(p, x0, x1, y, h, o = {}) {
  const v = o.v ?? 3, step = o.step || h;
  p.rect(x0, y, x1 - x0, 2, rv(v));
  p.rect(x0, y, x1 - x0, 1, rv(v + 1));
  p.rect(x0, y + h - 2, x1 - x0, 2, rv(v - 1));
  for (let x = x0, i = 0; x + step <= x1 + 1; x += step, i++) {
    p.rect(x, y, 1, h, rv(v));
    if (i & 1) p.line(x, y + 1, x + step, y + h - 2, rv(v)); else p.line(x, y + h - 2, x + step, y + 1, rv(v));
  }
}

// Chain from (x, y0) down to y1: alternating face-on / edge-on links.
export function chain(p, x, y0, y1, o = {}) {
  const v = o.v ?? 4;
  for (let y = y0, i = 0; y < y1; y += 3, i++) {
    if (i & 1) p.rect(x, y, 1, 3, rv(v));
    else { p.rect(x - 1, y, 3, 1, rv(v + 1)); p.rect(x - 1, y + 2, 3, 1, rv(v - 1)); p.set(x - 1, y + 1, rv(v)); p.set(x + 1, y + 1, rv(v)); }
  }
}

// Pipe (axis 'h' or 'v') with round shading and flanges.
export function pipe(p, x, y, len, o = {}) {
  const v = o.v ?? 3, t = o.t || 6, vert = o.axis === 'v', fl = o.flange || 32;
  const shade = [v - 2, v + 1, v + 2, v + 1, v, v - 1, v - 1, v - 2, v - 2, v - 2, v - 2, v - 2];
  for (let k = 0; k < t; k++) {
    const c = rv(shade[Math.min(shade.length - 1, Math.floor(k * 8 / t))]);
    if (vert) p.rect(x + k, y, 1, len, c); else p.rect(x, y + k, len, 1, c);
  }
  p.rect(vert ? x - 1 : x, vert ? y : y - 1, vert ? 1 : len, vert ? len : 1, I.K);
  p.rect(vert ? x + t : x, vert ? y : y + t, vert ? 1 : len, vert ? len : 1, I.K);
  for (let s = fl >> 1; s < len - 2; s += fl) {
    if (vert) { p.rect(x - 1, y + s, t + 2, 3, rv(v)); p.rect(x - 1, y + s, t + 2, 1, rv(v + 2)); p.rect(x - 1, y + s + 2, t + 2, 1, rv(v - 2)); }
    else { p.rect(x + s, y - 1, 3, t + 2, rv(v)); p.rect(x + s, y - 1, 1, t + 2, rv(v + 2)); p.rect(x + s + 2, y - 1, 1, t + 2, rv(v - 2)); }
  }
}

// Opening in a wall: cuts the shape to transparent (the layer behind shows through) and rings it
// with voussoirs / a frame. shape: 'round', 'gothic', 'rect', 'breach' (broken, ragged).
export function opening(p, x, y, w, h, o = {}) {
  const v = o.v ?? 3, shape = o.shape || 'round', ring = o.ring ?? 4;
  if (shape === 'breach') return breach(p, x, y, w, h, o);
  const draw = (dx, dy, ww, hh, c) => shape === 'gothic' ? p.gothic(dx, dy, ww, hh, c) : shape === 'rect' ? p.rect(dx, dy, ww, hh, c) : p.arch(dx, dy, ww, hh, c);
  if (ring) {
    draw(x - ring, y - ring, w + ring * 2, h + ring, rv(v + 1));
    // voussoir joints: darker dots along the ring
    draw(x - 1, y - 1, w + 2, h + 1, rv(v - 1));
  }
  draw(x, y, w, h, o.fill ?? 0);
  if (o.sill !== false) { p.rect(x - ring - 1, y + h, w + ring * 2 + 2, 2, rv(v + 2)); p.rect(x - ring - 1, y + h + 2, w + ring * 2 + 2, 1, rv(v - 2)); }
}

// Broken breach: a ragged hole that breaks along masonry blocks (block-quantised edge, stagger per
// course), with the wall's thickness showing on the broken faces: lit ledges on top of the lower
// edge, a dark underside on the upper edge, an outline at the sides.
function breach(p, x, y, w, h, o) {
  const v = o.v ?? 3, seed = o.seed || 0, cx = x + w / 2, cy = y + h / 2, bw = o.bw || 12, bh = o.bh || 8, pad = 16;
  const hole = (X, Y) => {
    const row = Math.floor(Y / bh), shift = (row & 1) ? bw >> 1 : 0, col = Math.floor((X + shift) / bw);
    const bxc = col * bw - shift + bw / 2, byc = row * bh + bh / 2;
    const nx = (bxc - cx) / (w / 2), ny = (byc - cy) / (h / 2);
    const d = Math.pow(Math.abs(nx), 2.4) + Math.pow(Math.abs(ny), 2.4);
    return d < 0.72 + h01(col, row, seed) * 0.42;
  };
  const x0 = x - pad, y0 = y - pad, ww = w + pad * 2, hh = h + pad * 2, m = new Uint8Array(ww * hh);
  for (let yy = 0; yy < hh; yy++) for (let xx = 0; xx < ww; xx++) if (hole(x0 + xx, y0 + yy)) m[yy * ww + xx] = 1;
  const H_ = (xx, yy) => xx >= 0 && yy >= 0 && xx < ww && yy < hh && m[yy * ww + xx] === 1;
  for (let yy = 0; yy < hh; yy++) for (let xx = 0; xx < ww; xx++) {
    const X = x0 + xx, Y = y0 + yy;
    if (m[yy * ww + xx]) { p.set(X, Y, 0); continue; }
    if (!p.at(X, Y)) continue;
    // Side view: no lit top on the lower edge (a lit broken top reads as a walkable ledge); a dark
    // outline all round and a one-step lighter broken face on the sides only.
    if (H_(xx, yy - 1) || H_(xx, yy + 1) || H_(xx - 1, yy) || H_(xx + 1, yy)) p.set(X, Y, I.K);
    else if (H_(xx - 2, yy) || H_(xx + 2, yy)) p.set(X, Y, rv(v + 1));
    else if (H_(xx, yy + 2) || H_(xx, yy + 3)) p.set(X, Y, rv(v - 1));
  }
}

// Window that follows the architecture: pane area either cut (shows the layer behind) or glazed,
// mullions and a transom, sill below.
export function window_(p, x, y, w, h, o = {}) {
  const v = o.v ?? 3, glaze = o.glaze || 'cut', shape = o.shape || 'gothic';
  opening(p, x, y, w, h, { v, shape, ring: o.ring ?? 3, fill: glaze === 'cut' ? 0 : I.W[0], sill: o.sill ?? false }); // no lit sill in the air by default (review pass 2)
  if (glaze !== 'cut') {
    // Glass: cool ramp, brighter toward the top (sky), leaded cames.
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      if (p.at(x + xx, y + yy) !== I.W[0]) continue;
      const t = 1 - yy / h, lvl = t * 2.4 + (bayer(x + xx, y + yy) / 16) * 0.9;
      let c = I.W[Math.max(0, Math.min(o.peak ?? 2, Math.floor(lvl)))];
      if (glaze === 'stained' && h01((x + xx) >> 2, (y + yy) / 5 | 0, 3) < 0.25) c = I.C;
      if (glaze === 'stained' && h01((x + xx) >> 2, (y + yy) / 5 | 0, 4) < 0.12) c = I.D;
      if (glaze === 'dark') c = yy < h * 0.3 && ((xx + (yy >> 2)) & 3) === 0 ? I.W[1] : I.W[0]; // dim sky glint, upper panes only
      p.set(x + xx, y + yy, c);
    }
    if (glaze === 'stained') for (let yy = y + 4; yy < y + h; yy += 5) p.hline(x, x + w - 1, yy, I.K);
  }
  const bars = o.bars ?? Math.max(1, Math.round(w / 10) - 1);
  for (let i = 1; i <= bars; i++) p.rect(x + Math.round(i * w / (bars + 1)), y + 2, 1, h - 2, rv(v - 1));
  if (o.transom) p.rect(x, y + Math.round(h * o.transom), w, 2, rv(v));
}

// Rose window: circular tracery.
export function rose(p, cx, cy, r, o = {}) {
  const v = o.v ?? 4;
  p.disc(cx, cy, r + 4, rv(v + 1));
  p.ring(cx, cy, r + 4, rv(v - 1), 1);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.sqrt(x * x + y * y);
    if (d > r) continue;
    const t = 1 - (y + r) / (2 * r), lvl = t * 2 + bayer(cx + x, cy + y) / 16;
    let c = I.W[Math.max(0, Math.min(2, Math.floor(lvl)))];
    const a = Math.atan2(y, x), seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12);
    if (d < r * 0.3) c = seg & 1 ? I.D : I.W[2];
    else if (h01(seg, Math.floor(d / 5), 7) < 0.3) c = I.C;
    p.set(cx + x, cy + y, c);
  }
  // Tracery: spokes and rings in stone.
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    p.line(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3, cx + Math.cos(a) * r, cy + Math.sin(a) * r, rv(v - 1));
  }
  p.ring(cx, cy, Math.round(r * 0.3), rv(v), 2);
  p.ring(cx, cy, Math.round(r * 0.66), rv(v - 1), 1);
  p.ring(cx, cy, r, rv(v), 2);
}

// --- set pieces ---------------------------------------------------------------------------------
// Colossal furnace: wide hearth, tapering stack that leaves the top of the frame, riveted bands,
// a glowing mouth, tuyere pipes and a pour spout. (x = centre, base = floor y)
export function furnace(p, cx, base, w, h, o = {}) {
  const v = o.v ?? 2, ls = o.ls ?? 0, top = base - h;
  const half = y => { const t = (base - y) / h; return w / 2 * (t < 0.32 ? 1 : 1 - (t - 0.32) * 0.62); };
  for (let y = top; y < base; y++) {
    const hw = Math.round(half(y));
    p.rect(cx - hw, y, hw * 2, 1, rv(v));
    p.rect(cx - hw, y, 2, 1, rv(ls < 0 ? v + 2 : v - 1));
    p.rect(cx + hw - 2, y, 2, 1, rv(ls > 0 ? v + 2 : v - 1));
    p.set(cx - hw - 1, y, I.K); p.set(cx + hw, y, I.K);
  }
  // Riveted hoops: lighter bands where the stack is bound.
  for (let y = base - 22; y > top + 4; y -= o.hoop || 26) {
    const hw = Math.round(half(y));
    p.rect(cx - hw, y, hw * 2, 3, rv(v + 1));
    p.rect(cx - hw, y + 3, hw * 2, 1, rv(v - 1));
    for (let x = cx - hw + 3; x < cx + hw - 2; x += 6) p.set(x, y + 1, rv(v + 3));
  }
  // Plate seams on the stack.
  for (let y = top; y < base - 30; y++) {
    const hw = Math.round(half(y));
    for (const f of [-0.5, 0, 0.5]) p.set(Math.round(cx + hw * f), y, rv(v - 1));
  }
  // Hearth mouth: an arch with a molten interior, brightest low and in the middle.
  const mw = Math.round(w * 0.34), mh = Math.round(w * 0.3), mx = cx - (mw >> 1), my = base - mh - 10;
  p.arch(mx - 4, my - 4, mw + 8, mh + 4, rv(v + 2));
  p.arch(mx - 2, my - 2, mw + 4, mh + 2, I.K);
  for (let yy = 0; yy < mh; yy++) for (let xx = 0; xx < mw; xx++) {
    const nx = (xx - mw / 2) / (mw / 2), ny = yy / mh;
    const heat = (1 - Math.abs(nx) * 0.7) * (0.4 + ny * 0.8) * 2 + bayer(mx + xx, my + yy) / 16 * 0.7;
    const c = heat > 1.85 && !o.dim ? I.F : heat > 1.15 ? (o.dim === 2 ? I.L[1] : o.dim ? I.L[2] : I.E) : heat > 0.6 ? (o.dim === 2 ? I.L[0] : I.L[1]) : I.K;
    p.set(mx + xx, my + yy, c);
  }
  p.arch(mx, my, mw, mh, 0); // keep the arch silhouette
  for (let yy = 0; yy < mh; yy++) for (let xx = 0; xx < mw; xx++) {
    if (p.at(mx + xx, my + yy) !== 0) continue;
    const nx = (xx - mw / 2) / (mw / 2), ny = yy / mh;
    const heat = (1 - Math.abs(nx) * 0.7) * (0.4 + ny * 0.8) * 2 + bayer(mx + xx, my + yy) / 16 * 0.7;
    p.set(mx + xx, my + yy, heat > 1.85 && !o.dim ? I.F : heat > 1.15 ? (o.dim === 2 ? I.L[1] : o.dim ? I.L[2] : I.E) : heat > 0.6 ? (o.dim === 2 ? I.L[0] : I.L[1]) : I.K);
  }
  // Grate bars across the mouth.
  for (let x = mx + 4; x < mx + mw - 2; x += 6) p.rect(x, my + 4, 1, mh - 4, I.K);
  // Hearth plinth.
  p.rect(cx - w / 2 - 6, base - 8, w + 12, 8, rv(v + 1));
  p.rect(cx - w / 2 - 6, base - 8, w + 12, 1, rv(v + 3));
  // Tuyeres: pipes feeding the hearth from both sides.
  for (const s of [-1, 1]) {
    const px = s < 0 ? cx - w / 2 - 40 : cx + w / 2;
    const tv = o.dim === 2 ? v - 1 : v + 1; // dim furnace: tuyeres recede (a lit pipe over the lake read as a rail)
    pipe(p, px, base - 46, 40, { v: tv, t: 6, flange: 20 });
    pipe(p, s < 0 ? px : px + 34, base - 46, 46, { v: tv, t: 6, axis: 'v', flange: 22 });
  }
}

// Distant loading line: a crane rail on trestles with hanging crucibles; seen through a breach.
export function loadingLine(p, x0, x1, railY, o = {}) {
  const v = o.v ?? 3, groundY = o.groundY ?? railY + 90;
  beam(p, x0, x1, railY, { v, depth: 5 });
  for (let x = x0 + 20; x < x1; x += o.span || 96) {
    p.rect(x, railY + 5, 4, groundY - railY - 5, rv(v - 1));
    p.line(x - 14, groundY, x + 1, railY + 6, rv(v - 1));
    p.line(x + 18, groundY, x + 3, railY + 6, rv(v - 1));
  }
  let i = 0;
  for (let x = x0 + 50; x < x1 - 20; x += o.gap || 64, i++) {
    const drop = 14 + (i % 3) * 9;
    p.rect(x - 4, railY - 3, 9, 4, rv(v + 1)); // trolley
    chain(p, x, railY + 5, railY + 5 + drop, { v: v + 1 });
    // crucible: bucket shape
    const cy = railY + 5 + drop;
    p.poly([[x - 9, cy], [x + 9, cy], [x + 6, cy + 13], [x - 6, cy + 13]], rv(v));
    p.rect(x - 10, cy, 21, 2, rv(v + 2));
    if (i % 3 === 1) p.rect(x - 6, cy + 1, 13, 1, I.E); // a full one: dim molten rim
  }
  // Conveyor ground line and stacked ingots.
  p.rect(x0, groundY, x1 - x0, 3, rv(v));
  p.rect(x0, groundY, x1 - x0, 1, rv(v + 1));
  for (let x = x0 + 8; x < x1; x += 22) if (h01(x, 3) < 0.6) { p.rect(x, groundY - 4, 10, 4, rv(v + 1)); p.rect(x + 2, groundY - 7, 6, 3, rv(v + 1)); }
}

// Giant winding wheel (headframe), spoked.
export function wheel(p, cx, cy, r, o = {}) {
  const v = o.v ?? 3, spokes = o.spokes || 8;
  p.ring(cx, cy, r, rv(v + 1), 4);
  p.ring(cx, cy, r - 4, rv(v - 1), 1);
  for (let i = 0; i < spokes; i++) {
    const a = i / spokes * Math.PI * 2 + (o.rot || 0);
    p.line(cx, cy, cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3), rv(v), 2);
  }
  p.disc(cx, cy, Math.max(3, r * 0.12), rv(v + 1));
  p.disc(cx, cy, Math.max(1, r * 0.05), I.K);
}

// Bell in a timber frame.
export function bell(p, cx, top, s, o = {}) {
  const v = o.v ?? 4;
  beam(p, cx - s * 1.3, cx + s * 1.3, top, { v: v - 1, depth: 6, kind: 'timber' });
  p.rect(cx - 2, top + 6, 4, 5, rv(v - 1));
  const by = top + 11;
  for (let y = 0; y < s * 1.1; y++) {
    const t = y / (s * 1.1), hw = s * (0.28 + 0.22 * t * t + (t > 0.85 ? 0.12 : 0));
    p.rect(Math.round(cx - hw), by + y, Math.round(hw * 2), 1, rv(v));
    p.set(Math.round(cx - hw), by + y, rv(v + 2));
    p.set(Math.round(cx - hw) + 1, by + y, rv(v + 1));
    p.set(Math.round(cx + hw) - 1, by + y, rv(v - 2));
  }
  p.rect(Math.round(cx - s * 0.62), Math.round(by + s * 1.1) - 2, Math.round(s * 1.24), 2, rv(o.lip === 'dark' ? v - 2 : v + 1));
}

// Pressure gauge: bezel, pale face with tick marks, a dark needle. Cool values only.
export function gauge(p, cx, cy, r, o = {}) {
  const v = o.v ?? 3;
  p.disc(cx, cy, r + 3, rv(v + 1)); p.ring(cx, cy, r + 3, I.K, 1);
  p.disc(cx, cy, r, I.W[0]);
  for (let y = -r; y <= 0; y++) for (let x = -r; x <= r; x++) if (x * x + y * y < r * r && bayer(cx + x, cy + y) < 6) p.set(cx + x, cy + y, I.W[1]);
  for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.8 + i * 1.4 / 8); p.line(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75, cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2), I.K); }
  p.line(cx, cy, cx + Math.cos(1.95 * Math.PI) * r * 0.8, cy + Math.sin(1.95 * Math.PI) * r * 0.8, I.K, 2);
  p.disc(cx, cy, 3, rv(v + 1));
  p.rect(cx - 4, cy + r + 3, 8, 10, rv(v)); // stem into the manifold below
}

// Stencilled numerals (3x5 font scaled), painted on a wall at value v.
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
export function stencil(p, x, y, text, o = {}) {
  const sc = o.scale || 3, c = rv(o.v ?? 3);
  let cx = x - Math.round(text.length * 4 * sc / 2);
  for (const ch of text) {
    const g = DIG[+ch]; if (!g) { cx += 4 * sc; continue; }
    for (let i = 0; i < 15; i++) if (g[i] === '1' && ((i * 7 + cx) % 5)) p.rect(cx + (i % 3) * sc, y + Math.floor(i / 3) * sc, sc, sc, c);
    cx += 4 * sc;
  }
}

// Robed colossus (the Examiner's statues): hooded head, folded hands, long robe.
export function colossus(p, cx, base, h, o = {}) {
  const v = o.v ?? 2, ls = o.ls ?? 0, s = h / 100;
  const pts = [[cx - 13 * s, base - 88 * s], [cx + 13 * s, base - 88 * s], [cx + 20 * s, base - 70 * s], [cx + 22 * s, base - 30 * s], [cx + 28 * s, base], [cx - 28 * s, base], [cx - 22 * s, base - 30 * s], [cx - 20 * s, base - 70 * s]];
  p.poly(pts, rv(v));
  // Hood.
  p.poly([[cx, base - 100 * s], [cx + 12 * s, base - 90 * s], [cx + 14 * s, base - 74 * s], [cx - 14 * s, base - 74 * s], [cx - 12 * s, base - 90 * s]], rv(v + 1));
  p.poly([[cx - 7 * s, base - 88 * s], [cx + 7 * s, base - 88 * s], [cx + 6 * s, base - 77 * s], [cx - 6 * s, base - 77 * s]], I.K);
  if (o.eye) { p.rect(Math.round(cx - 1), Math.round(base - 84 * s), 3, 2, I.E); p.set(Math.round(cx), Math.round(base - 84 * s), I.F); }
  // Robe folds: vertical darker lines that widen toward the hem, lit edge on the light side.
  for (const f of [-0.55, -0.2, 0.2, 0.55]) p.line(cx + f * 16 * s, base - 66 * s, cx + f * 26 * s, base - 2, rv(v - 1));
  p.line(cx + (ls >= 0 ? 20 : -20) * s, base - 70 * s, cx + (ls >= 0 ? 28 : -28) * s, base - 1, rv(v + 2));
  // Folded hands holding a sword (point down).
  // Clasped hands as a peaked shape and a dark crossguard (review pass 2: a flat lit block here sat
  // level with the start ledge and read as a step).
  p.poly([[cx - 6 * s, base - 52 * s], [cx, base - 62 * s], [cx + 6 * s, base - 52 * s]], rv(v + 1));
  p.rect(Math.round(cx - 1), Math.round(base - 52 * s), 2, Math.round(40 * s), rv(v + 2));
  p.rect(Math.round(cx - 5 * s), Math.round(base - 52 * s), Math.round(10 * s), 2, rv(v - 1));
}

// --- far distance ---------------------------------------------------------------------------------
// Skyline of the facility: built masses, chimneys with smoke, gantries, the Spire. Painted with the
// haze ramp only (H), so it always recedes. o.spireX: where the Spire stands (layer x) or null.
export function skyline(p, x0, x1, horizon, o = {}) {
  const seed = o.seed || 1, tone = o.tone ?? 2;
  const sil = H[tone], sil2 = H[Math.max(0, tone - 1)], win = I.E;
  // Back row (lighter, lower), front row (darker, taller).
  for (const [row, c, hMin, hMax] of [[0, H[tone + 1], 14, 34], [1, sil, 22, 60]]) {
    let x = x0 - 10;
    while (x < x1 + 10) {
      const k = h01(Math.floor(x), row, seed), w = 18 + Math.floor(k * 46), hh = hMin + Math.floor(h01(x, row + 7, seed) * (hMax - hMin));
      const kind = h01(x, row + 3, seed);
      if (kind < 0.45) {
        p.rect(x, horizon - hh, w, hh, c);
        if (kind < 0.2) for (let s = 0; s < w; s += 10) p.poly([[x + s, horizon - hh], [x + s + 10, horizon - hh], [x + s + 10, horizon - hh - 6]], c); // sawtooth roof
      } else if (kind < 0.7) {
        p.rect(x, horizon - hh, w, hh, c);
        p.rect(x + 4, horizon - hh - 8, w - 8, 8, c);
      } else {
        // Chimney with a plume.
        const cw = 4 + (k * 4 | 0), ch = hh + 30 + (h01(x, 11, seed) * 30 | 0);
        p.rect(x + (w >> 1), horizon - ch, cw, ch, c);
        p.rect(x + (w >> 1) - 1, horizon - ch, cw + 2, 2, c);
        if (o.smoke !== false) plume(p, x + (w >> 1) + cw / 2, horizon - ch, 60 + (h01(x, 5) * 50 | 0), seed + x);
      }
      if (row === 1) for (let i = 0; i < w * hh / 160; i++) {
        if (h01(x, i, seed + 9) < 0.55) continue;
        p.set(x + 2 + Math.floor(h01(i, x, 1) * (w - 4)), horizon - 4 - Math.floor(h01(i, x, 2) * (hh - 8)), win);
      }
      x += w + Math.floor(h01(x, 9, seed) * 16) - 4;
    }
    // Gantries / cranes on the back row.
    for (let gx = x0 + 40 + (seed % 60); gx < x1; gx += 150 + (h01(gx, 4) * 120 | 0)) {
      const gh = 50 + (h01(gx, 6) * 30 | 0);
      p.rect(gx, horizon - gh, 2, gh, sil2);
      p.rect(gx - 30, horizon - gh, 60, 2, sil2);
      p.line(gx, horizon - gh - 12, gx - 30, horizon - gh, sil2);
      p.line(gx, horizon - gh - 12, gx + 28, horizon - gh, sil2);
      p.rect(gx + 20, horizon - gh + 2, 1, 14, sil2);
    }
  }
  p.rect(x0, horizon, x1 - x0, o.groundH ?? 80, sil);
  if (o.spireX != null) spire(p, o.spireX, horizon, o.spireH || 150, H[Math.max(0, tone - 1)]);
}

// The Crucible Spire as a distant silhouette: the goal of the trial, visible from many rooms.
export function spire(p, cx, base, h, c) {
  const pts = [[cx - 14, base], [cx - 11, base - h * 0.55], [cx - 7, base - h * 0.62], [cx - 6, base - h * 0.85], [cx, base - h], [cx + 6, base - h * 0.85], [cx + 7, base - h * 0.62], [cx + 11, base - h * 0.55], [cx + 14, base]];
  p.poly(pts, c);
  p.rect(cx - 22, base - h * 0.3, 8, h * 0.3, c);
  p.rect(cx + 14, base - h * 0.38, 9, h * 0.38, c);
  p.poly([[cx - 22, base - h * 0.3], [cx - 18, base - h * 0.38], [cx - 14, base - h * 0.3]], c);
  p.set(cx, Math.round(base - h * 0.7), I.E);
  p.set(cx, Math.round(base - h * 0.7) + 1, I.E);
  p.rect(cx - 1, Math.round(base - h * 0.45), 3, 2, I.E);
}

// Smoke plume rising and drifting, dithered so it stays light.
export function plume(p, x, y, len, seed = 0) {
  for (let i = 0; i < len; i++) {
    const t = i / len, r = 2 + t * 9, cx = x + t * t * 40 + Math.sin(i * 0.15 + seed) * 2, cy = y - i;
    for (let dx = -r; dx <= r; dx++) {
      const X = Math.round(cx + dx), Y = Math.round(cy);
      if (bayer(X, Y) < (1 - t) * 7 * (1 - Math.abs(dx) / r)) p.set(X, Y, H[3]);
    }
  }
}

// Sky / haze gradient over a box with an optional glow band at the horizon.
export function sky(p, x, y, w, h, o = {}) {
  const idx = o.ramp || [H[0], H[1], H[2], H[3], H[4], H[5]];
  p.vgrad(x, y, w, h, idx);
}

// Hanging lantern on a chain (a light source that belongs to the architecture).
export function lantern(p, x, y0, y1, o = {}) {
  chain(p, x, y0, y1 - 6, { v: o.v ?? 3 });
  p.rect(x - 2, y1 - 6, 5, 1, R[2]);
  p.rect(x - 2, y1 - 5, 5, 5, I.K);
  p.rect(x - 1, y1 - 4, 3, 3, I.F);
  p.set(x, y1 - 3, I.L[3]);
  p.rect(x - 2, y1, 5, 1, R[2]);
}

// Cast shadow of a support onto the wall behind it (offset away from the light).
export function castShadow(p, x, y, w, h, dx, dy) {
  for (let yy = y + dy; yy < y + h + dy; yy++) for (let xx = x + dx; xx < x + w + dx; xx++) {
    const c = p.at(xx, yy);
    if (c >= 3 && c <= 9) p.set(xx, yy, c - 1);
  }
}

// --- M4.1 room landmarks ------------------------------------------------------------------------
// Suspended crucible: two chains to a bail, a tapering riveted bucket, trunnion pins.
export function crucible(p, cx, y0, rimY, s, o = {}) {
  const v = o.v ?? 2, h = Math.round(s * 1.25);
  for (const d of [-1, 1]) {
    chain(p, Math.round(cx + d * s * 0.55), y0, rimY - 10, { v: v + 1 });
    p.line(cx + d * s * 0.55, rimY - 10, cx + d * (s + 2), rimY + h * 0.35, rv(v + 1), 2);
  }
  p.poly([[cx - s, rimY], [cx + s, rimY], [cx + s * 0.72, rimY + h], [cx - s * 0.72, rimY + h]], rv(v));
  p.line(cx - s, rimY, cx - s * 0.72, rimY + h, rv(v + 2), 2);
  p.line(cx + s, rimY, cx + s * 0.72, rimY + h, rv(v - 1), 2);
  for (const f of [0.3, 0.7]) { const y = Math.round(rimY + h * f), hw = s - (s * 0.28) * f; p.rect(Math.round(cx - hw), y, Math.round(hw * 2), 2, rv(v + 1)); p.rect(Math.round(cx - hw), y + 2, Math.round(hw * 2), 1, rv(v - 1)); }
  p.rect(cx - s - 3, rimY - 3, s * 2 + 6, 4, rv(v + 1));
  p.rect(cx - s - 3, rimY - 3, s * 2 + 6, 1, rv(v + 3));
  for (const d of [-1, 1]) p.disc(Math.round(cx + d * (s + 2)), Math.round(rimY + h * 0.35), 3, rv(v + 2));
  if (o.molten) { p.rect(cx - s + 3, rimY - 4, s * 2 - 6, 1, o.molten === 2 ? I.E : I.L[1]); }
  if (o.drip) for (let y = rimY + 1; y < rimY + o.drip; y++) p.set(cx + s + 3, y, y < rimY + 6 ? I.L[0] : rv(v - 1));
}

// Accordion bellows between two timber boards, leather pleats in the secondary material, a nozzle
// and the rocker arm that works it.
export function bellows(p, x, top, w, h, o = {}) {
  if (o.vertical) {
    // Standing bellows (boards left and right, pleats vertical): paint it lying down, then transpose,
    // so a vertical shaft never shows a stack of horizontal, ledge-like pleats.
    const t = new p.constructor(h + 120, w + 120);
    bellows(t, 60, 60, h, w, { ...o, vertical: false, arm: 0 });
    for (let yy = 0; yy < t.h; yy++) for (let xx = 0; xx < t.w; xx++) { const c = t.d[yy * t.w + xx]; if (c) p.set(x - 60 + yy, top - 60 + xx, c); }
    return;
  }
  const folds = o.folds || 7, v = o.v ?? 2, LA = o.dark ? rv(v) : I.A, LB = o.dark ? rv(v + 1) : I.B;
  beam(p, x - 8, x + w + 8, top, { v: v + 1, depth: 9, kind: 'timber' });
  beam(p, x - 8, x + w + 8, top + h - 9, { v: v + 1, depth: 9, kind: 'timber' });
  const fh = (h - 18) / folds;
  for (let i = 0; i < folds; i++) {
    const y0 = Math.round(top + 9 + i * fh), y1 = Math.round(top + 9 + (i + 1) * fh), mid = (y0 + y1) >> 1;
    p.poly([[x, y0], [x + w, y0], [x + w - 10, mid], [x + 10, mid]], LB);
    p.poly([[x + 10, mid], [x + w - 10, mid], [x + w, y1], [x, y1]], LA);
    p.hline(x + 10, x + w - 10, mid, I.K);
  }
  const ny = Math.round(top + h / 2), dir = o.nozzle ?? 1, nx = dir > 0 ? x + w + 8 : x - 8;
  p.poly([[nx, ny - 10], [nx + dir * 46, ny - 3], [nx + dir * 46, ny + 3], [nx, ny + 10]], rv(v + 1));
  p.line(nx, ny - 10, nx + dir * 46, ny - 3, rv(v + 3));
  if (o.arm) {
    const ax = x + w / 2;
    p.rect(ax - 2, top - o.arm, 4, o.arm, rv(v));
    p.line(ax - w * 0.7, top - o.arm, ax + w * 0.7, top - o.arm - 16, rv(v + 1), 5);
    p.disc(ax, top - o.arm - 8, 5, rv(v + 2)); p.disc(ax, top - o.arm - 8, 2, I.K);
  }
}

// Trip hammer: a timber helve on an A-frame pivot, iron head over an anvil, cam wheel at the tail.
export function tripHammer(p, px, py, len, floor, o = {}) {
  const v = o.v ?? 2, hx = px - len, hy = py + Math.round(len * (o.drop ?? 0.18));
  p.poly([[px - 16, floor], [px - 3, py - 4], [px + 3, py - 4], [px + 16, floor]], rv(v));
  p.poly([[px - 9, floor], [px, py + 10], [px + 9, floor]], rv(v - 1));
  p.line(px - 16, floor, px - 3, py - 4, rv(v + 2));
  p.line(px + 30, py - 6, hx, hy, rv(v + 1), 6);
  p.line(px + 30, py - 8, hx, hy - 2, rv(v + 3));
  p.disc(px, py - 2, 4, rv(v + 2)); p.set(px, py - 2, I.K);
  p.rect(hx - 10, hy - 6, 20, 26, rv(v));
  // (review pass 2: the anvil's lit top read as a standable step at the pit edge: it is drawn dark,
  // its top edge darker than its body, below the terrain's value)
  p.rect(hx - 10, hy - 6, 20, 2, rv(v + 2)); p.rect(hx - 10, hy - 6, 2, 26, rv(v + 1)); p.rect(hx + 8, hy - 6, 2, 26, rv(v - 1));
  const ay = floor;
  p.poly([[hx - 18, ay - 16], [hx + 18, ay - 16], [hx + 10, ay - 9], [hx + 10, ay], [hx - 10, ay], [hx - 10, ay - 9]], rv(v - 1));
  p.rect(hx - 18, ay - 16, 36, 1, I.K);
  wheel(p, px + 40, py + 4, 14, { v, spokes: 4, rot: 0.4 });
}

// Tipped ladle: a huge bucket on its trunnion, tilted, with the frozen pour hanging from the lip
// (cooled slag, glassy facets).
export function ladle(p, cx, cy, s, tilt, pourTo, o = {}) {
  const v = o.v ?? 2, c = Math.cos(tilt), sn = Math.sin(tilt);
  const R2 = (x, y) => [Math.round(cx + x * c - y * sn), Math.round(cy + x * sn + y * c)];
  const h = s * 1.3;
  p.poly([R2(-s, -h / 2), R2(s, -h / 2), R2(s * 0.75, h / 2), R2(-s * 0.75, h / 2)], rv(v));
  for (const f of [-0.15, 0.25]) { const a = R2(-s * (0.95 - f * 0.3), h * f), b = R2(s * (0.95 - f * 0.3), h * f); p.line(a[0], a[1], b[0], b[1], rv(v + 1), 3); }
  const l0 = R2(-s - 3, -h / 2), l1 = R2(s + 3, -h / 2);
  p.line(l0[0], l0[1], l1[0], l1[1], rv(v + 2), 4);
  const lit = R2(-s, -h / 2), lit2 = R2(-s * 0.75, h / 2); p.line(lit[0], lit[1], lit2[0], lit2[1], rv(v + 2), 2);
  p.disc(cx, cy, 7, rv(v + 2)); p.disc(cx, cy, 3, I.K);
  // Pour: from the low lip down to pourTo, a lumpy column of crust.
  const lip = tilt > 0 ? l1 : l0;
  for (let y = lip[1]; y < pourTo; y++) {
    const t = (y - lip[1]) / Math.max(1, pourTo - lip[1]), hw = 3 + t * t * 14 + Math.sin(y * 0.3) * 1.5;
    const x0 = Math.round(lip[0] - hw), x1 = Math.round(lip[0] + hw);
    p.rect(x0, y, x1 - x0, 1, rv(v - 1 + ((y >> 3) & 1)));
    p.set(x0, y, rv(v + 1)); p.set(x1, y, I.K);
    if (((y * 7) % 23) < 2) p.set(lip[0] + ((y * 5) % 7) - 3, y, I.C);
  }
}

// Arcade / aqueduct: a run of arches with a deck (and a channel on top for aqueducts).
export function arcade(p, x0, x1, top, h, o = {}) {
  const v = o.v ?? 2, span = o.span || 64, pr = o.pier || 14, deck = o.deck ?? 20;
  surface(p, x0, top, x1 - x0, h, { v, style: o.style || 'ashlar', bw: o.bw || 16, bh: o.bh || 8, quiet: true, seed: o.seed || 2 });
  for (let x = x0 + pr; x + span - pr <= x1 + 1; x += span) {
    opening(p, x, top + deck, span - pr, h - deck + 2, { shape: o.shape || 'round', v, ring: o.ring ?? 3, fill: o.fill ?? 0, sill: false });
  }
  if (o.course !== false) course(p, x0, x1, top, { v: v + 2 });
  if (o.channel) { p.rect(x0, top - 6, x1 - x0, 6, rv(v + 1)); p.rect(x0, top - 6, x1 - x0, 1, rv(v + 3)); }
}

// Riveted pressure tank (vertical cylinder) with a dome, bands and a gauge.
export function tank(p, cx, top, w, h, o = {}) {
  const v = o.v ?? 2, x = cx - (w >> 1);
  const shade = [v - 1, v + 1, v + 2, v + 1, v, v, v - 1, v - 1, v - 2, v - 2];
  for (let k = 0; k < w; k++) p.rect(x + k, top + 10, 1, h - 10, rv(shade[Math.floor(k * shade.length / w)]));
  p.arch(x, top, w, 20, rv(v));
  p.arch(x + 3, top + 2, w - 6, 14, rv(v + 1));
  for (let y = top + 24; y < top + h - 8; y += o.band || 34) { p.rect(x, y, w, 2, rv(v + 2)); p.rect(x, y + 2, w, 1, rv(v - 2)); for (let xx = x + 3; xx < x + w - 2; xx += 6) p.set(xx, y + 1, rv(v + 3)); }
  p.rect(x - 1, top + 10, 1, h - 10, I.K); p.rect(x + w, top + 10, 1, h - 10, I.K);
  if (o.gauge) { const gy = top + o.gauge; p.disc(cx, gy, 6, rv(v + 3)); p.disc(cx, gy, 4, I.W[1]); p.line(cx, gy, cx + 3, gy - 2, I.K); }
}

// Battlement: a wall top with merlons and embrasures, standing on y (top of the merlons at y-14).
export function battlement(p, x0, x1, y, h, o = {}) {
  const v = o.v ?? 2;
  surface(p, x0, y, x1 - x0, h, { v, style: 'ashlar', bw: 16, bh: 8, quiet: true, seed: o.seed || 4 });
  for (let x = x0; x < x1; x += 24) { surface(p, x, y - 14, 14, 14, { v, style: 'ashlar', bw: 14, bh: 7, quiet: true, seed: x }); p.rect(x, y - 14, 14, 1, rv(v + 2)); p.rect(x + 13, y - 14, 1, 14, rv(v - 1)); }
  p.rect(x0, y, x1 - x0, 1, rv(v + 2));
}

// Portcullis: iron grid in an opening, raised to `raise` (0..1) with its spikes showing.
export function portcullis(p, x, y, w, h, raise, o = {}) {
  const v = o.v ?? 2, bottom = Math.round(y + h * (1 - raise));
  for (let xx = x + 3; xx < x + w - 1; xx += 7) { p.rect(xx, y, 2, bottom - y, rv(v)); p.rect(xx, y, 1, bottom - y, rv(v + 2)); p.poly([[xx - 1, bottom], [xx + 3, bottom], [xx + 1, bottom + 5]], rv(v + 1)); }
  for (let yy = y + 6; yy < bottom - 2; yy += 9) { p.rect(x, yy, w, 2, rv(v)); p.rect(x, yy, w, 1, rv(v + 1)); }
}

// Shelving with book spines / jars (the study, the storeroom).
export function shelves(p, x, y, w, h, o = {}) {
  const v = o.v ?? 2, sh = o.shelf || 18;
  p.rect(x, y, w, h, rv(v - 1));
  p.rect(x, y, 3, h, rv(v + 1)); p.rect(x + w - 3, y, 3, h, rv(v));
  for (let yy = y + sh; yy <= y + h; yy += sh) {
    // Review pass 2 (no fake ledges): boards are a dark band with no lit top edge, so a rack never
    // reads as a ladder of platforms; items stay inside the background value range.
    p.rect(x, yy - 3, w, 3, rv(v)); p.rect(x, yy - 3, w, 1, rv(v - 1));
    let xx = x + 4;
    while (xx < x + w - 6) {
      const k = h01(xx, yy, o.seed || 1), bw = 2 + Math.floor(k * 3), bh = sh - 6 - Math.floor(h01(yy, xx, 3) * 5);
      if (k < 0.12) { xx += 4; continue; }
      // (bright zone accents on book spines echoed the pickup / hostile colours: muted ramp only)
      const c = o.items === 'ingots' ? rv(v + 1) : [rv(v), rv(v + 1), I.W[0], rv(v + 1), rv(v - 1)][Math.floor(h01(xx, 7, yy) * 5)];
      if (o.items === 'ingots') { p.rect(xx, yy - 3 - 4, 8, 4, c); p.rect(xx, yy - 3, 8, 1, rv(v + 2)); xx += 10; continue; }
      p.rect(xx, yy - 3 - bh, bw, bh, c);
      xx += bw + (k > 0.85 ? 3 : 0);
    }
  }
}
