// Volume-shaded pixel drawing for the mini-boss cast (the Weighmaster, and the bosses after him):
// the actor kit's Bits (./kit.js) plus shapes shaded from a colour ramp by a key light from the
// upper left, with ordered dithering. Hard pixels, no alpha. Each body part is drawn on its own
// layer and outlined in ink (part), so overlapping parts read apart. Like the rest of the kit,
// nothing here reads the simulation or calls Math.random: the same inputs give the same pixels.
import { Bits, ink, fire, gold, milk, ice } from './kit.js';
import { makeCanvas } from '../../../core/art.js';
export { ink, fire, gold, milk, ice };

// Colour ramps, dark to light.
export const IRON = ['#11141f', '#1d2535', '#2f3d52', '#4b6172', '#7b96a0', '#c3d9d6'];
export const BRASS = ['#2e1a1a', '#5c3522', '#93582a', '#cc8a37', '#f4c45a', '#fff0b8'];
export const BONE = ['#3a2128', '#6e4239', '#a8775a', '#d9b48a', '#f3dfb8', '#fffaea'];
export const CRIM = ['#1c0d1a', '#3a1328', '#621b34', '#93283c', '#c64142', '#ef7656'];
export const PORC = ['#4a3a48', '#8a7a82', '#c2b6b4', '#e8e0d6', '#fffdf6'];
export const FIRE = ['#5a1020', '#a8202a', '#ff4c26', '#ff9b63', '#ffca42', '#fffbd5'];
export const HEART = ['#2a0a16', '#5e1226', '#9c2236', '#d13c3f', '#ff7a5c'];
export const NIGHT = ['#0f0d1a', '#1b1830', '#2b2848', '#433f68', '#615d8c', '#8f8cb8'];
export const SKIN = ['#1f1626', '#3a2a40', '#5c475e', '#87717f', '#b6a2a6', '#e2d4cc'];
export const WOOD = ['#21130f', '#3d2418', '#6b3f24', '#a5683a', '#dca063'];
export const TEAL = ['#0f1f26', '#1b3139', '#2f5555', '#4c807a', '#7fb3a3'];
export const ICE = ['#0e2a3a', '#156379', '#3fb3c4', '#88fffa', '#e6fffd'];
export const VIOL = ['#140d1f', '#24182e', '#3f2a4d', '#5d4370', '#836396'];

const BAY = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const LX = -0.6, LY = -0.8; // key light from upper-left
const pick = (ramp, v, x, y, dither = 0.5) => {
  const n = ramp.length, t = (BAY[y & 3][x & 3] + 0.5) / 16 - 0.5;
  const k = Math.floor(Math.max(0, Math.min(0.9999, v)) * n + t * dither);
  return ramp[Math.max(0, Math.min(n - 1, k))];
};
export class Px extends Bits {
  // shaded mask: pixels => colour from ramp by a sphere-ish normal inside the bbox + edge darkening
  shadeMask(m, ramp, { bias = 0, edge = 0.25, light = 1, dither = 0.5, flat = 0 } = {}) {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const k of m) { const x = k % this.w, y = (k / this.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2);
    const has = (x, y) => m.has(y * this.w + x);
    for (const k of m) {
      const x = k % this.w, y = (k / this.w) | 0;
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      let l = 0.5 + 0.62 * (nx * LX + ny * LY) * light;
      let e = 0; if (!has(x - 1, y) || !has(x + 1, y) || !has(x, y - 1) || !has(x, y + 1)) e = 1;
      else if (!has(x - 2, y) || !has(x + 2, y) || !has(x, y - 2) || !has(x, y + 2)) e = 0.4;
      // the lit rim stays lit, the shadow rim gets darker
      const v = l * (1 - flat) + 0.5 * flat - e * edge * (l < 0.55 ? 1 : 0.2) + bias;
      this.set(x, y, pick(ramp, v, x, y, dither));
    }
    return m;
  }
  maskPoly(pts) { const t = new Bits(this.w, this.h); t.poly(pts, '#000'); return maskOf(t); }
  maskOval(cx, cy, rx, ry) { const t = new Bits(this.w, this.h); t.oval(cx, cy, rx, ry, '#000'); return maskOf(t); }
  spoly(pts, ramp, o) { return this.shadeMask(this.maskPoly(pts), ramp, o); }
  soval(cx, cy, rx, ry, ramp, o) { return this.shadeMask(this.maskOval(cx, cy, rx, ry), ramp, o); }
  // tapered tube, shaded across its width (limbs, horns, beams, chains, needles)
  tube(x0, y0, x1, y1, r0, r1, ramp, { bias = 0, dither = 0.5, out = null } = {}) {
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2);
    const nx = -dy / L, ny = dx / L; // normal
    const R = Math.max(r0, r1) + 1;
    const m = new Set();
    for (let y = Math.floor(Math.min(y0, y1) - R); y <= Math.ceil(Math.max(y0, y1) + R); y++)
      for (let x = Math.floor(Math.min(x0, x1) - R); x <= Math.ceil(Math.max(x0, x1) + R); x++) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        let t = ((x - x0) * dx + (y - y0) * dy) / L2; t = Math.max(0, Math.min(1, t));
        const px = x0 + dx * t, py = y0 + dy * t, d = Math.hypot(x - px, y - py), r = r0 + (r1 - r0) * t;
        if (d > r + 0.25) continue;
        const s = ((x - px) * nx + (y - py) * ny) / Math.max(0.5, r); // -1..1 across
        const facing = nx * LX + ny * LY; // which side faces the light
        let v = 0.5 + 0.6 * s * Math.sign(facing || 1) - (Math.abs(s) > 0.85 ? 0.12 : 0) + bias;
        if (r < 1.2) v = 0.55 + bias;
        m.add(y * this.w + x);
        this.set(x, y, pick(ramp, v, x, y, dither));
      }
    if (out) for (const k of m) out.add(k);
    return m;
  }
  // a chain of tubes through points with radii
  limb(pts, ramp, o) { const m = new Set(); for (let i = 0; i + 3 < pts.length; i += 3) this.tube(pts[i], pts[i + 1], pts[i + 3], pts[i + 4], pts[i + 2], pts[i + 5], ramp, { ...o, out: m }); return m; }
  ball(cx, cy, r, ramp, o) { return this.soval(cx, cy, r, r, ramp, o); }
  // rim light: pixels of mask whose neighbour toward (dx,dy) is outside the mask
  rim(m, dx, dy, c, depth = 1) {
    for (const k of m) { const x = k % this.w, y = (k / this.w) | 0; let edge = false;
      for (let d = 1; d <= depth; d++) if (!m.has((y + dy * d) * this.w + x + dx * d)) edge = true;
      if (edge) this.set(x, y, c); }
    return this;
  }
  // glint: a 1px specular plus optional cross
  glint(x, y, c, cross = false) { this.set(x, y, c); if (cross) this.set(x - 1, y, c).set(x + 1, y, c).set(x, y - 1, c).set(x, y + 1, c); return this; }
  // stepped chain of links along a curve (sag)
  chain(x0, y0, x1, y1, sag, cA, cB) {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
    for (let k = 0; k <= n; k++) { const t = k / n; const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
      if (k % 2) this.set(x, y, cA); else { this.set(x, y, cB); this.set(x + 1, y, cA); } }
    return this;
  }
  // draw a part on its own layer, ink-outline it, then lay it over what is already there
  part(fn, c = ink) { const t = new Px(this.w, this.h); const r = fn(t); t.outline(c); for (let i = 0; i < t.px.length; i++) if (t.px[i]) this.px[i] = t.px[i]; return r; }
}
const maskOf = t => { const m = new Set(); for (let i = 0; i < t.px.length; i++) if (t.px[i]) m.add(i); return m; };
export const px = (w, h, fn) => { const b = new Px(w, h); fn(b); return b; };

// Draw through a margin-extended canvas with the actor's original coordinate system: every
// coordinate-taking Bits/Px method is shifted by (left, top), and `w`/`h` still read as the old
// logical size. Returns the real (larger) buffer so outline()/canvas() fill the margins too.
const COORD_METHODS = new Set(['set', 'get', 'over', 'rect', 'line', 'oval', 'stamp', 'poly', 'paste', 'outline',
  'underside', 'glint', 'maskPoly', 'spoly', 'maskOval', 'soval', 'tube', 'limb', 'ball', 'chain', 'shadeMask', 'rim']);
const shiftPts = (pts, ox, oy) => pts.map((v, i) => v + (i % 2 ? oy : ox));
function offsetView(target, ox, oy, lw, lh, pxKit) {
  let view;
  const translate = (name, args) => {
    const a = args;
    const add = (i, dx) => { if (typeof a[i] === 'number') a[i] += dx; };
    if (name === 'set' || name === 'get' || name === 'over' || name === 'glint') { add(0, ox); add(1, oy); }
    else if (name === 'rect' || name === 'oval' || name === 'stamp') { add(0, ox); add(1, oy); }
    else if (name === 'line') { add(0, ox); add(1, oy); add(2, ox); add(3, oy); }
    else if (name === 'poly' || name === 'maskPoly' || name === 'spoly') a[0] = shiftPts(a[0], ox, oy);
    else if (name === 'paste') { add(1, ox); add(2, oy); }
    else if (name === 'tube') { add(0, ox); add(1, oy); add(2, ox); add(3, oy); }
    else if (name === 'limb') a[0] = a[0].map((v, i) => v + (i % 3 === 0 ? ox : i % 3 === 1 ? oy : 0));
    else if (name === 'ball' || name === 'maskOval' || name === 'soval') { add(0, ox); add(1, oy); }
    else if (name === 'chain') { add(0, ox); add(1, oy); add(2, ox); add(3, oy); }
    return a;
  };
  view = new Proxy(target, {
    get(t, k) {
      if (k === 'w') return lw;
      if (k === 'h') return lh;
      if (k === '__raw') return t;
      if (k === 'part' && typeof t.part === 'function')
        return (fn, c) => { const r = t.part(x => fn(offsetView(x, ox, oy, lw, lh, pxKit)), c); return r === t ? view : r; };
      const v = t[k];
      if (typeof v !== 'function') return v;
      if (COORD_METHODS.has(k)) return (...args) => { const r = v.apply(t, translate(k, args)); return r === t ? view : r; };
      if (k === 'clone') return (...args) => v.apply(t, args);
      return (...args) => { const r = v.apply(t, args); return r === t ? view : r; };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return view;
}

export function pxPad(w, h, m, fn) {
  const left = m.left || 0, top = m.top || 0, right = m.right || 0, bottom = m.bottom || 0;
  const t = new Px(w + left + right, h + top + bottom);
  fn(offsetView(t, left, top, w, h, true));
  return t;
}
// hit flash used by the game: everything but ink turns milk

// A buffer to a canvas in one ImageData write (a big sprite has ~20k pixels; fillRect per pixel is
// slow). Falls back to the kit's per-pixel canvas where there is no ImageData (Node stubs).
const RGB = new Map();
function rgb(c) {
  let v = RGB.get(c);
  if (!v) { const n = parseInt(c.slice(1), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; RGB.set(c, v); }
  return v;
}
export function bake(b) {
  const cv = makeCanvas(b.w, b.h), g = cv.getContext && cv.getContext('2d');
  if (!g || !g.createImageData || !g.putImageData) return b.canvas();
  const im = g.createImageData(b.w, b.h), d = im && im.data;
  if (!d) return b.canvas();
  for (let i = 0; i < b.px.length; i++) {
    const c = b.px[i];
    if (!c) continue;
    const [r, gg, bb] = rgb(c);
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = bb; d[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return cv;
}
