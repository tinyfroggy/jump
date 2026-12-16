// A small software <canvas> for Node, enough to bake and compose the cast's pixel art without a
// browser (tools/works/art/sprite-sheet.mjs, lint.mjs, the enemy-art exporter and their tests).
//
// It does exactly what hard-pixel sprites need: fillRect, clearRect, createImageData/putImageData,
// getImageData and drawImage (nearest neighbour), under integer translate/scale transforms, with
// source-over blending and globalAlpha. Anything else a drawing calls (paths, text, gradients,
// clip) is a no-op that is counted in `ctx.unsupported`, so a tool can say a picture is incomplete
// instead of silently showing less. `installDom()` points document.createElement('canvas') here.
//
// Not a tool on its own. Plain JS, no dependencies.

const NAMED = { transparent: [0, 0, 0, 0], black: [0, 0, 0, 255], white: [255, 255, 255, 255] };

// '#rgb', '#rrggbb', '#rrggbbaa', 'rgb(r,g,b)', 'rgba(r,g,b,a)' -> [r, g, b, a 0..255] or null.
const COLOURS = new Map();
export function parseColour(c) {
  if (typeof c !== 'string') return null;
  let hit = COLOURS.get(c);
  if (hit === undefined) { hit = parseColourRaw(c); if (COLOURS.size < 4096) COLOURS.set(c, hit); }
  return hit && hit.slice();
}
function parseColourRaw(c) {
  const s = c.trim().toLowerCase();
  if (NAMED[s]) return NAMED[s].slice();
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return [...m[1]].map(h => parseInt(h + h, 16)).concat(255);
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(s);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) : 255];
  }
  m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) {
    const p = m[1].split(',').map(v => Number(v.trim()));
    if (p.length < 3 || p.slice(0, 3).some(v => !Number.isFinite(v))) return null;
    const a = p.length > 3 && Number.isFinite(p[3]) ? p[3] : 1;
    return [p[0], p[1], p[2], Math.round(Math.max(0, Math.min(1, a)) * 255)].map(v => Math.max(0, Math.min(255, Math.round(v))));
  }
  return null;
}

export const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');

export class PixelCanvas {
  constructor(w = 300, h = 150) { this._w = 0; this._h = 0; this.data = new Uint8ClampedArray(0); this.resize(w, h); this._ctx = null; }
  resize(w, h) {
    this._w = Math.max(0, Math.floor(w) || 0); this._h = Math.max(0, Math.floor(h) || 0);
    this.data = new Uint8ClampedArray(this._w * this._h * 4);
  }
  get width() { return this._w; }
  set width(v) { this.resize(v, this._h); }
  get height() { return this._h; }
  set height(v) { this.resize(this._w, v); }
  toDataURL() { throw new Error('pixel-canvas: use encodePng(canvas) (tools/works/art/png.mjs)'); }
  getContext(type) { if (type !== '2d') return null; return this._ctx || (this._ctx = new PixelContext(this)); }
  // RGBA of one pixel ([0,0,0,0] outside).
  pixel(x, y) {
    if (x < 0 || y < 0 || x >= this._w || y >= this._h) return [0, 0, 0, 0];
    const i = (y * this._w + x) * 4, d = this.data;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  }
}

export const isPixelCanvas = v => v instanceof PixelCanvas;

// The rest of the 2D API the sprites never need for their pixels: counted no-ops (see the header).
// (A Proxy catching every name cost a third of the bake time, so they are listed.)
const NOOPS = ['beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect',
  'quadraticCurveTo', 'bezierCurveTo', 'fill', 'stroke', 'clip', 'strokeRect', 'fillText', 'strokeText',
  'setLineDash', 'skewX', 'drawFocusIfNeeded'];
const gradient = () => ({ addColorStop() {} });

const IDENTITY = [1, 0, 0, 1, 0, 0];

class PixelContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000000';
    this.strokeStyle = '#000000';
    this.globalAlpha = 1;
    this.imageSmoothingEnabled = false;
    this.globalCompositeOperation = 'source-over';
    this.font = '10px sans-serif';
    this.lineWidth = 1;
    this.m = IDENTITY.slice();
    this.stack = [];
    this.unsupported = new Map(); // method name -> calls
    this.onDrawImage = null;      // (img, rect) for probes: rect in device pixels {x, y, w, h, flipX, flipY}
  }
  save() { this.stack.push({ m: this.m.slice(), fillStyle: this.fillStyle, globalAlpha: this.globalAlpha, op: this.globalCompositeOperation }); }
  restore() { const s = this.stack.pop(); if (s) { this.m = s.m; this.fillStyle = s.fillStyle; this.globalAlpha = s.globalAlpha; this.globalCompositeOperation = s.op; } }
  translate(x, y) { const [a, b, c, d, e, f] = this.m; this.m = [a, b, c, d, e + a * x + c * y, f + b * x + d * y]; }
  scale(sx, sy) { const [a, b, c, d, e, f] = this.m; this.m = [a * sx, b * sx, c * sy, d * sy, e, f]; }
  setTransform(a, b, c, d, e, f) {
    if (typeof a === 'object' && a) ({ a, b, c, d, e, f } = a);
    this.m = [a, b, c, d, e, f];
  }
  resetTransform() { this.m = IDENTITY.slice(); }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  transform(a2, b2, c2, d2, e2, f2) {
    const [a, b, c, d, e, f] = this.m;
    this.m = [a * a2 + c * b2, b * a2 + d * b2, a * c2 + c * d2, b * c2 + d * d2, a * e2 + c * f2 + e, b * e2 + d * f2 + f];
  }
  measureText(t) { this._skip('measureText'); return { width: String(t).length * 5 }; }
  createLinearGradient() { this._skip('gradient'); return gradient(); }
  createRadialGradient() { this._skip('gradient'); return gradient(); }
  createPattern() { this._skip('pattern'); return null; }
  getLineDash() { return []; }
  isPointInPath() { return false; }
  _skip(k) { this.unsupported.set(k, (this.unsupported.get(k) || 0) + 1); }
  rotate(r) { if (r) { this.unsupported.set('rotate', (this.unsupported.get('rotate') || 0) + 1); } }
  // Device rectangle of a user-space rect under the current (axis-aligned) transform.
  _rect(x, y, w, h) {
    const [a, b, c, d, e, f] = this.m;
    if (b || c) { this.unsupported.set('skew', (this.unsupported.get('skew') || 0) + 1); return null; }
    const x0 = a * x + e, x1 = a * (x + w) + e, y0 = d * y + f, y1 = d * (y + h) + f;
    return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), flipX: a < 0, flipY: d < 0 };
  }
  _blend(i, r, g, b, a) {
    const D = this.canvas.data;
    if (a >= 255) { D[i] = r; D[i + 1] = g; D[i + 2] = b; D[i + 3] = 255; return; }
    if (a <= 0) return;
    const sa = a / 255, da = D[i + 3] / 255, oa = sa + da * (1 - sa);
    D[i] = Math.round((r * sa + D[i] * da * (1 - sa)) / oa);
    D[i + 1] = Math.round((g * sa + D[i + 1] * da * (1 - sa)) / oa);
    D[i + 2] = Math.round((b * sa + D[i + 2] * da * (1 - sa)) / oa);
    D[i + 3] = Math.round(oa * 255);
  }
  fillRect(x, y, w, h) {
    const col = COLOURS.get(this.fillStyle) || parseColour(this.fillStyle);
    if (!col) { this.unsupported.set('fillStyle', (this.unsupported.get('fillStyle') || 0) + 1); return; }
    const R = this._rect(x, y, w, h);
    if (!R) return;
    const W = this.canvas.width, H = this.canvas.height;
    const xs = Math.max(0, Math.round(R.x0)), xe = Math.min(W, Math.round(R.x1));
    const ys = Math.max(0, Math.round(R.y0)), ye = Math.min(H, Math.round(R.y1));
    const a = Math.round(col[3] * Math.max(0, Math.min(1, this.globalAlpha)));
    for (let py = ys; py < ye; py++) for (let px = xs; px < xe; px++) this._blend((py * W + px) * 4, col[0], col[1], col[2], a);
  }
  clearRect(x, y, w, h) {
    const R = this._rect(x, y, w, h);
    if (!R) return;
    const W = this.canvas.width, H = this.canvas.height, D = this.canvas.data;
    for (let py = Math.max(0, Math.round(R.y0)); py < Math.min(H, Math.round(R.y1)); py++)
      for (let px = Math.max(0, Math.round(R.x0)); px < Math.min(W, Math.round(R.x1)); px++) D.fill(0, (py * W + px) * 4, (py * W + px) * 4 + 4);
  }
  createImageData(w, h) {
    if (typeof w === 'object' && w) ({ width: w, height: h } = w);
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  getImageData(x, y, w, h) {
    const out = this.createImageData(w, h), W = this.canvas.width, H = this.canvas.height, D = this.canvas.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const sx = x + i, sy = y + j;
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
      const s = (sy * W + sx) * 4, d = (j * w + i) * 4;
      out.data[d] = D[s]; out.data[d + 1] = D[s + 1]; out.data[d + 2] = D[s + 2]; out.data[d + 3] = D[s + 3];
    }
    return out;
  }
  // Like the browser: a raw copy, no transform, no alpha, no blending.
  putImageData(im, dx, dy) {
    const W = this.canvas.width, H = this.canvas.height, D = this.canvas.data;
    for (let j = 0; j < im.height; j++) for (let i = 0; i < im.width; i++) {
      const x = dx + i, y = dy + j;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const s = (j * im.width + i) * 4, d = (y * W + x) * 4;
      D[d] = im.data[s]; D[d + 1] = im.data[s + 1]; D[d + 2] = im.data[s + 2]; D[d + 3] = im.data[s + 3];
    }
  }
  // drawImage(img, dx, dy) | (img, dx, dy, dw, dh) | (img, sx, sy, sw, sh, dx, dy, dw, dh), nearest neighbour.
  drawImage(img, ...a) {
    if (!img || !img.width || !img.height) return;
    if (!isPixelCanvas(img)) { this.unsupported.set('drawImage:foreign', (this.unsupported.get('drawImage:foreign') || 0) + 1); return; }
    let sx = 0, sy = 0, sw = img.width, sh = img.height, dx, dy, dw, dh;
    if (a.length === 2) [dx, dy] = a, dw = sw, dh = sh;
    else if (a.length === 4) [dx, dy, dw, dh] = a;
    else if (a.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a;
    else return;
    const R = this._rect(dx, dy, dw, dh);
    if (!R) return;
    if (this.onDrawImage) this.onDrawImage(img, { x: R.x0, y: R.y0, w: R.x1 - R.x0, h: R.y1 - R.y0, flipX: R.flipX, flipY: R.flipY, sx, sy, sw, sh });
    const W = this.canvas.width, H = this.canvas.height, S = img.data, ga = Math.max(0, Math.min(1, this.globalAlpha));
    const xs = Math.max(0, Math.round(R.x0)), xe = Math.min(W, Math.round(R.x1));
    const ys = Math.max(0, Math.round(R.y0)), ye = Math.min(H, Math.round(R.y1));
    const rw = R.x1 - R.x0, rh = R.y1 - R.y0;
    for (let py = ys; py < ye; py++) {
      let v = (py + 0.5 - R.y0) / rh; if (R.flipY) v = 1 - v;
      const iy = Math.floor(sy + v * sh);
      if (iy < 0 || iy >= img.height) continue;
      for (let px = xs; px < xe; px++) {
        let u = (px + 0.5 - R.x0) / rw; if (R.flipX) u = 1 - u;
        const ix = Math.floor(sx + u * sw);
        if (ix < 0 || ix >= img.width) continue;
        const s = (iy * img.width + ix) * 4;
        if (!S[s + 3]) continue;
        this._blend((py * W + px) * 4, S[s], S[s + 1], S[s + 2], Math.round(S[s + 3] * ga));
      }
    }
  }
}

for (const k of NOOPS) PixelContext.prototype[k] = function () { this._skip(k); };

// Point document.createElement('canvas') at PixelCanvas (and give the game modules the few globals
// they read at import). Returns a function that restores what was there before.
export function installDom() {
  const before = { document: globalThis.document, window: globalThis.window };
  const el = tag => (String(tag).toLowerCase() === 'canvas' ? new PixelCanvas() : { style: {}, appendChild() {}, addEventListener() {}, setAttribute() {} });
  globalThis.document = { createElement: el, addEventListener() {}, body: { appendChild() {} }, querySelector: () => null };
  if (!globalThis.window) globalThis.window = globalThis;
  return () => { globalThis.document = before.document; if (before.window === undefined) delete globalThis.window; };
}
