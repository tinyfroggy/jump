// Shared procedural pixel-sculpting primitives for JUMP · The Unending Works.
// Adapted from stmn/pixelship's MIT-licensed chamfer distance-field shading, Bayer-4 ordered
// dithering, and height-field z-buffered 2.5D banking math, tailored natively to JUMP's B3 palette
// and zero-dependency canvas architecture (js/core/art.js). Presentation only; never uses Math.random.
import { makeCanvas } from '../../../core/art.js';
import { ink, milk } from './cast.js';
import { bakeBits } from '../pixel-bake.js';

export const B3_RAMPS = {
  // Bronze / brass reliquary metal (dark rust -> bright gilt)
  bronze: ['#3c1b29', '#633039', '#ad633a', '#ebac52', '#ffdf89'],
  // Dark obsidian / iron plates (deep plum-black -> cool ash rim)
  obsidian: ['#140f23', '#292135', '#47415a', '#66748a', '#9ea6b8'],
  // Carved bone / ivory (warm umber shadow -> cream highlight)
  bone: ['#4a2a33', '#754646', '#936054', '#c99878', '#e4c194'],
  // Tattered dark vestments / cloak
  cloth: ['#140f23', '#241830', '#3a2540', '#543857', '#7b587a'],
  // Hot furnace ember / magma blade
  ember: ['#631b26', '#a72a39', '#ff4c26', '#ffca42', '#fffbd5'],
  // Vulnerable cooling ice core / steam
  ice: ['#163f52', '#1f7085', '#3eb8c9', '#88fffa', '#effffe'],
};

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

// A lightweight 2D binary mask builder with integer drawing primitives for sculpting silhouettes.
export class Mask {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h);
  }
  get(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[y * this.w + x];
  }
  set(x, y, v = 1) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = v ? 1 : 0;
    return this;
  }
  rect(x, y, w, h, v = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, v);
    return this;
  }
  oval(cx, cy, rx, ry, v = 1) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.3), dy = (y - cy) / (ry + 0.3);
        if (dx * dx + dy * dy <= 1) this.set(x, y, v);
      }
    }
    return this;
  }
  line(x0, y0, x1, y1, size = 1, v = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const half = Math.floor((size - 1) / 2);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.rect(x - half, y - half, size, size, v);
    }
    return this;
  }
  poly(pts, v = 1) {
    const ys = pts.filter((_, i) => i % 2);
    const minY = Math.floor(Math.min(...ys)), maxY = Math.ceil(Math.max(...ys));
    for (let y = minY; y <= maxY; y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i += 2) {
        const x0 = pts[i], y0 = pts[i + 1];
        const x1 = pts[(i + 2) % pts.length], y1 = pts[(i + 3) % pts.length];
        if ((y0 <= y + 0.5 && y1 > y + 0.5) || (y1 <= y + 0.5 && y0 > y + 0.5)) {
          xs.push(x0 + ((y + 0.5 - y0) * (x1 - x0)) / (y1 - y0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, v);
      }
    }
    return this;
  }
  mirrorX(cx = (this.w - 1) / 2) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.data[y * this.w + x]) this.set(2 * cx - x, y, 1);
      }
    }
    return this;
  }
}

export function mask(w, h, fn) {
  const m = new Mask(w, h);
  fn(m);
  return m;
}

// 3-4 chamfer distance field inside a binary mask (0 outside, >= 3 inside).
export function chamferDist(maskData, w, h) {
  const d = new Int32Array(w * h);
  const INF = 1e6;
  for (let i = 0; i < w * h; i++) d[i] = maskData[i] ? INF : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!d[idx]) continue;
      let v = d[idx];
      if (x > 0) v = Math.min(v, d[idx - 1] + 3);
      if (y > 0) v = Math.min(v, d[idx - w] + 3);
      if (x > 0 && y > 0) v = Math.min(v, d[idx - w - 1] + 4);
      if (x + 1 < w && y > 0) v = Math.min(v, d[idx - w + 1] + 4);
      d[idx] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const idx = y * w + x;
      if (!d[idx]) continue;
      let v = d[idx];
      if (x + 1 < w) v = Math.min(v, d[idx + 1] + 3);
      if (y + 1 < h) v = Math.min(v, d[idx + w] + 3);
      if (x + 1 < w && y + 1 < h) v = Math.min(v, d[idx + w + 1] + 4);
      if (x > 0 && y + 1 < h) v = Math.min(v, d[idx + w - 1] + 4);
      d[idx] = v;
    }
  }
  return d;
}

// Computes chamfer height-field lighting (directional + rim + ridge + AO) and maps to a B3 ramp
// with Bayer-4 ordered dithering. Returns { px: string[]|null[], height: Float32Array, w, h }.
export function sculptLayer(maskOrData, w, h, ramp, opts = {}) {
  const data = maskOrData instanceof Mask ? maskOrData.data : maskOrData;
  const {
    lightX = -0.58,
    lightY = -0.72,
    lightZ = 0.38,
    rim = 0.22,
    ridge = 0.2,
    ao = 0.25,
    dither = 0.32,
    heightScale = 1,
    bias = 0,
  } = opts;
  const dist = chamferDist(data, w, h);
  let maxD = 1;
  for (let i = 0; i < w * h; i++) if (dist[i] > maxD) maxD = dist[i];

  const height = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!data[i]) continue;
    const t = dist[i] / maxD;
    // Rounded dome profile (sqrt curve gives meaty metallic/armored bevels)
    height[i] = Math.sqrt(t) * heightScale;
  }

  const px = new Array(w * h).fill(null);
  const steps = ramp.length - 1;
  const lLen = Math.hypot(lightX, lightY, lightZ) || 1;
  const lx = lightX / lLen, ly = lightY / lLen, lz = lightZ / lLen;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!data[idx]) continue;
      const hL = x > 0 ? height[idx - 1] : 0;
      const hR = x + 1 < w ? height[idx + 1] : 0;
      const hU = y > 0 ? height[idx - w] : 0;
      const hD = y + 1 < h ? height[idx + w] : 0;
      const nx = (hL - hR) * 2.2;
      const ny = (hU - hD) * 2.2;
      const nz = 0.85;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const ndl = Math.max(0, (nx * lx + ny * ly + nz * lz) / nLen);

      // Edge rim catch on light-facing silhouette pixels
      const onEdge = dist[idx] <= 4;
      const rimBoost = onEdge && (nx * lx + ny * ly) > 0.15 ? rim : 0;
      // Crest ridge highlight on interior peaks
      const ridgeBoost = height[idx] > 0.72 * heightScale ? ridge * ((height[idx] / heightScale - 0.72) / 0.28) : 0;
      // Subtle ambient occlusion near tight concavities/edges
      let occ = 0;
      if (dist[idx] <= 6) occ = ao * (1 - dist[idx] / 7);

      let lum = Math.max(0, Math.min(1, 0.14 + ndl * 0.78 + rimBoost + ridgeBoost - occ + bias));
      const b = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * dither;
      const slot = Math.max(0, Math.min(steps, Math.round(lum * steps + b)));
      px[idx] = ramp[slot];
    }
  }
  return { px, height, w, h };
}

// Z-buffered 2.5D height-field banking around the vertical axis (angle in radians).
export function bankSculpt(layer, angleRad, cx = layer.w / 2, depthPx = 7) {
  const { px, height, w, h } = layer;
  const outPx = new Array(w * h).fill(null);
  const zBuf = new Float32Array(w * h).fill(-1e9);
  const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const c = px[idx];
      if (!c) continue;
      const dx = x - cx;
      const z0 = height[idx] * depthPx;
      const sx = Math.round(cx + dx * cos + z0 * sin);
      const sz = -dx * sin + z0 * cos;
      if (sx < 0 || sx >= w) continue;
      const oIdx = y * w + sx;
      if (sz >= zBuf[oIdx]) {
        zBuf[oIdx] = sz;
        outPx[oIdx] = c;
      }
    }
  }
  // Fill 1px horizontal gaps created by foreshortening expansion
  const filled = outPx.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!outPx[idx] && outPx[idx - 1] && outPx[idx + 1]) filled[idx] = outPx[idx - 1];
    }
  }
  return { px: filled, height, w, h };
}

// Composite multiple sculpted layers (or raw string[] pixel arrays) in painter's order, add a crisp
// 1px B3 ink outline (plus optional underside weight), and bake to a canvas.
export function compositeSculpt(w, h, layers, opts = {}) {
  const { outlineColor = ink, underside = false, flash = false } = opts;
  const px = new Array(w * h).fill(null);
  for (const l of layers) {
    if (!l) continue;
    const src = l.px || l;
    const ox = Math.round(l.ox || 0), oy = Math.round(l.oy || 0);
    const lw = l.w || w, lh = l.h || h;
    for (let y = 0; y < lh; y++) {
      const dy = y + oy;
      if (dy < 0 || dy >= h) continue;
      for (let x = 0; x < lw; x++) {
        const c = src[y * lw + x];
        if (!c) continue;
        const dx = x + ox;
        if (dx >= 0 && dx < w) px[dy * w + dx] = c;
      }
    }
  }
  if (outlineColor) {
    const add = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[y * w + x]) continue;
        const n = (x > 0 && px[y * w + x - 1])
          || (x + 1 < w && px[y * w + x + 1])
          || (y > 0 && px[(y - 1) * w + x])
          || (y + 1 < h && px[(y + 1) * w + x]);
        if (n && n !== outlineColor) add.push(x, y);
      }
    }
    for (let i = 0; i < add.length; i += 2) px[add[i + 1] * w + add[i]] = outlineColor;
  }
  if (underside && outlineColor) {
    const add = [];
    for (let y = 2; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!px[y * w + x] && px[(y - 1) * w + x] === outlineColor && px[(y - 2) * w + x] && px[(y - 2) * w + x] !== outlineColor) {
          add.push(x, y);
        }
      }
    }
    for (let i = 0; i < add.length; i += 2) px[add[i + 1] * w + add[i]] = outlineColor;
  }
  if (flash) {
    for (let i = 0; i < px.length; i++) if (px[i] && px[i] !== outlineColor) px[i] = milk;
  }
  return bakePixels(w, h, px);
}

export function bakePixels(w, h, px) {
  // One ImageData write for the opaque sculpt palette (SPRITE-1); the per-pixel fillRect path
  // stays as the fallback for fake canvases / non-hex colours.
  const fast = bakeBits(w, h, px);
  if (fast) return fast;
  const cv = makeCanvas(w, h);
  const g = cv.getContext('2d');
  if (!g || !g.fillRect) return cv;
  let last = null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = px[y * w + x];
      if (!c) continue;
      if (c !== last) { g.fillStyle = c; last = c; }
      g.fillRect(x, y, 1, 1);
    }
  }
  return cv;
}
