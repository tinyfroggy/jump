// M4.1 indexed pixel painter. Architecture is painted into a buffer of palette INDICES (not
// colours), so a whole layer can be composed in large value masses first, lit by shifting indices
// (pixel clusters, never a blur), checked in grayscale, and only turned into colours at the end
// for a given zone and depth. Pure JS, no canvas needed until toCanvas() (tests run it in Node).
//
// Index space (see layerColors in js/env/scene.js):
//   0          transparent
//   1          K  outline / deepest shadow
//   2 .. 9     R0..R7 main material ramp (dark -> light)
//   10 11      A B secondary material (dark, light)
//   12 13      C D tertiary material (dark, light)
//   14 15      E F emissive (dim, bright)
//   16 .. 23   H0..H7 haze ramp (sky / distance: dark top -> glowing horizon)
//   24 .. 27   L0..L3 key light ramp (warm: dim -> hot)
//   28 .. 31   W0..W3 cool light ramp (window / sky light)
export const I = {
  NONE: 0, K: 1, R: [2, 3, 4, 5, 6, 7, 8, 9], A: 10, B: 11, C: 12, D: 13, E: 14, F: 15,
  H: [16, 17, 18, 19, 20, 21, 22, 23], L: [24, 25, 26, 27], W: [28, 29, 30, 31],
};
export const R = I.R, H = I.H, L = I.L, W = I.W;

// 4x4 ordered (Bayer) threshold, 0..15.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// Integer hash -> [0, 1). Cosmetic only (never Math.random).
export function h01(a, b = 0, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export class Pix {
  constructor(w, h) {
    this.w = Math.max(1, Math.ceil(w));
    this.h = Math.max(1, Math.ceil(h));
    this.d = new Uint8Array(this.w * this.h);
    this.ox = 0; // painting offset (layer coordinates -> buffer coordinates)
    this.oy = 0;
  }
  at(x, y) {
    x = Math.round(x) + this.ox; y = Math.round(y) + this.oy;
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x];
  }
  set(x, y, c) {
    x = Math.round(x) + this.ox; y = Math.round(y) + this.oy;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }
  // Only over existing paint (keeps silhouettes intact when adding texture).
  over(x, y, c) {
    x = Math.round(x) + this.ox; y = Math.round(y) + this.oy;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[y * this.w + x]) this.d[y * this.w + x] = c;
  }
  rect(x, y, w, h, c) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const x0 = Math.max(0, x + this.ox), y0 = Math.max(0, y + this.oy);
    const x1 = Math.min(this.w, x + this.ox + w), y1 = Math.min(this.h, y + this.oy + h);
    for (let yy = y0; yy < y1; yy++) this.d.fill(c, yy * this.w + x0, yy * this.w + Math.max(x0, x1));
  }
  // Rect painted only where something is already painted.
  rectOver(x, y, w, h, c) {
    for (let yy = Math.round(y); yy < Math.round(y + h); yy++) for (let xx = Math.round(x); xx < Math.round(x + w); xx++) this.over(xx, yy, c);
  }
  hline(x0, x1, y, c) { this.rect(Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, c); }
  vline(x, y0, y1, c) { this.rect(x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, c); }
  // Dithered rect: level 0..16 = share of pixels painted (ordered pattern, stable in world space).
  dither(x, y, w, h, c, level, onlyOver = false) {
    for (let yy = Math.round(y); yy < Math.round(y + h); yy++) for (let xx = Math.round(x); xx < Math.round(x + w); xx++) {
      if (bayer(xx, yy) < level) onlyOver ? this.over(xx, yy, c) : this.set(xx, yy, c);
    }
  }
  // Vertical gradient through a list of indices, with dithered transitions.
  vgrad(x, y, w, h, idx) {
    const n = idx.length;
    for (let yy = 0; yy < h; yy++) {
      const t = (yy / Math.max(1, h - 1)) * (n - 1), i = Math.floor(t), f = t - i;
      for (let xx = 0; xx < w; xx++) {
        const c = f * 16 > bayer(x + xx, y + yy) && i + 1 < n ? idx[i + 1] : idx[i];
        this.set(x + xx, y + yy, c);
      }
    }
  }
  line(x0, y0, x1, y1, c, wdt = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
      if (wdt === 1) this.set(x0, y0, c); else this.rect(x0 - (wdt >> 1), y0 - (wdt >> 1), wdt, wdt, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  // Scanline polygon fill (points: [[x, y], ...]).
  poly(pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const xs = [], yc = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + (yc - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.round(xs[k]), b = Math.round(xs[k + 1]);
        if (b > a) this.rect(a, y, b - a, 1, c);
      }
    }
  }
  disc(cx, cy, r, c) {
    for (let y = -r; y <= r; y++) {
      const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
      this.rect(cx - half, cy + y, half * 2 + 1, 1, c);
    }
  }
  ring(cx, cy, r, c, wdt = 1) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (d <= r + 0.5 && d > r - wdt + 0.5 - 1e-9) this.set(cx + x, cy + y, c);
    }
  }
  // Round-topped arch shape (filled): x, y = top-left of the bounding box.
  arch(x, y, w, h, c) {
    const r = w / 2;
    for (let yy = 0; yy < h; yy++) {
      let half = r;
      if (yy < r) { const dy = r - yy - 0.5; half = Math.sqrt(Math.max(0, r * r - dy * dy)); }
      const a = Math.round(x + r - half), b = Math.round(x + r + half);
      if (b > a) this.rect(a, y + yy, b - a, 1, c);
    }
  }
  // Pointed (gothic) arch.
  gothic(x, y, w, h, c) {
    const r = w * 0.8;
    for (let yy = 0; yy < h; yy++) {
      let half = w / 2;
      const rise = Math.sqrt(Math.max(0, r * r - (r - w / 2) * (r - w / 2)));
      if (yy < rise) {
        const dy = rise - yy - 0.5, xx = Math.sqrt(Math.max(0, r * r - dy * dy));
        half = Math.max(0, xx - (r - w / 2));
      }
      const a = Math.round(x + w / 2 - half), b = Math.round(x + w / 2 + half);
      if (b > a) this.rect(a, y + yy, b - a, 1, c);
    }
  }
  // Replace one index with another inside a box (texture over a value mass).
  swap(x, y, w, h, from, to) {
    for (let yy = Math.round(y); yy < Math.round(y + h); yy++) for (let xx = Math.round(x); xx < Math.round(x + w); xx++) {
      if (this.at(xx, yy) === from) this.set(xx, yy, to);
    }
  }
  // Copy a mask of painted pixels (any non-zero) into a Uint8Array (buffer coordinates).
  mask() {
    const m = new Uint8Array(this.w * this.h);
    for (let i = 0; i < m.length; i++) m[i] = this.d[i] ? 1 : 0;
    return m;
  }
  // Colours: array index -> '#rrggbb' (or null). Writes one ImageData.
  toCanvas(colors, makeCanvas) {
    const c = makeCanvas(this.w, this.h), g = c.getContext('2d');
    if (typeof g.createImageData !== 'function') return c; // Node stub: geometry only
    const img = g.createImageData(this.w, this.h);
    if (!img?.data) return c; // The headless canvas proxy returns undefined for unimplemented methods.
    const out = img.data;
    const rgb = colors.map(h => h ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] : null);
    for (let i = 0; i < this.d.length; i++) {
      const v = this.d[i];
      if (!v) continue;
      const col = rgb[v];
      if (!col) continue;
      const o = i * 4;
      out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
}

// Ramp helpers: value up / down along the main ramp (clamped), keeping non-ramp indices.
export function up(c, n = 1) {
  if (c >= 2 && c <= 9) return Math.max(2, Math.min(9, c + n));
  if (c >= 16 && c <= 23) return Math.max(16, Math.min(23, c + n));
  return c;
}
