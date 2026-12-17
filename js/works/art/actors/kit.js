// MV-04 actors: the drawing kit shared by every actor module. Sprites are painted into a plain
// pixel buffer (Bits), outlined and flashed in JS, then baked once into canvases (onInit with an
// explicit module key). Nothing here reads the simulation or calls Math.random: the same inputs
// always give the same pixels, in
// the browser and in the Node tests (where canvases are inert stubs).
import { makeCanvas } from '../../../core/art.js';
import { bakeBits } from '../pixel-bake.js';

// The B3 accents and ink live in one place (js/core/palette.js), shared by the whole game.
import { ink, gold, milk, fire, ice } from '../../../core/palette.js';
export { ink, gold, milk, fire, ice };

// The cast palette. Flesh is the B3 "bone" ramp (Runner, Palm, Foreman) so every actor belongs to
// the same body; metal is cold and sits back; the accents stay reserved (fire = active threat,
// gold/milk = touch me, ice = the player's side / an opening).
export const P = {
  x: ink,
  // flesh, dark to light (B3 bone: v r a w) with a deeper bruise and a pale scar between
  d: '#34203a', v: '#662744', r: '#bf4939', p: '#d9785a', a: '#f3b290', w: '#ffedc2',
  // metal, dark to light
  k: '#262a3f', s: '#3e4760', b: '#66748a', c: '#8492a1', l: '#b9c2c4',
  // cloth / leather / paper
  n: '#4a3140', o: '#7a5148', e: '#a9876a', q: '#d8c39a',
  // accents
  f: fire, g: gold, m: milk, i: ice, h: '#ff9b63', // h: hot ember (fire's light side)
  // deep tissue
  t: '#4f1830', u: '#8c2f3f',
};

// A pixel buffer: colours as strings, null = transparent.
export class Bits {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Array(w * h).fill(null); }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x]; }
  set(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.px[y * this.w + x] = c;
    return this;
  }
  // Only where something is already drawn (shading inside a shape).
  over(x, y, c) { x = Math.round(x); y = Math.round(y); if (this.get(x, y)) this.set(x, y, c); return this; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  // A stepped line of square brush `size` (B3 cord).
  line(x0, y0, x1, y1, c, size = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.rect(x - Math.floor((size - 1) / 2), y - Math.floor((size - 1) / 2), size, size, c);
    }
    return this;
  }
  // Filled ellipse (centre, radii); `only` restricts to pixels already drawn.
  oval(cx, cy, rx, ry, c, only = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35), dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) only ? this.over(x, y, c) : this.set(x, y, c);
      }
    return this;
  }
  // Rows of palette keys ('.' or ' ' = skip). `pal` maps a key to a colour (default P).
  stamp(x, y, rows, pal = P, flip = false) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = pal[row[i]];
        if (c) this.set(flip ? x + row.length - 1 - i : x + i, y + j, c);
      }
    });
    return this;
  }
  // Polygon fill (even-odd, pixel centres).
  poly(pts, c) {
    const ys = pts.filter((_, i) => i % 2).map(Number);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i += 2) {
        const x0 = pts[i], y0 = pts[i + 1], x1 = pts[(i + 2) % pts.length], y1 = pts[(i + 3) % pts.length];
        if ((y0 <= y + 0.5 && y1 > y + 0.5) || (y1 <= y + 0.5 && y0 > y + 0.5)) xs.push(x0 + ((y + 0.5 - y0) * (x1 - x0)) / (y1 - y0));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, c);
    }
    return this;
  }
  // Paste another buffer (transparent pixels skipped).
  paste(b, x, y, flip = false) {
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
      const c = b.px[j * b.w + i];
      if (c) this.set(x + (flip ? b.w - 1 - i : i), y + j, c);
    }
    return this;
  }
  // One pixel of ink around every drawn pixel (4-neighbours; `diag` adds corners). Existing pixels
  // are kept, so hand-placed interior ink survives.
  outline(c = ink, diag = false) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      const side = (nx, ny) => { const n = this.get(nx, ny); return n && n !== c; };
      if (side(x - 1, y) || side(x + 1, y) || side(x, y - 1) || side(x, y + 1)
        || (diag && (side(x - 1, y - 1) || side(x + 1, y - 1) || side(x - 1, y + 1) || side(x + 1, y + 1)))) add.push(x, y);
    }
    for (let i = 0; i < add.length; i += 2) this.set(add[i], add[i + 1], c);
    return this;
  }
  // Thicken the ink under a mass (BIBLE: double on the underside of a great mass).
  underside(c = ink) {
    const add = [];
    for (let y = 1; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!this.get(x, y) && this.get(x, y - 1) === c && this.get(x, y - 2) && this.get(x, y - 2) !== c) add.push(x, y);
    for (let i = 0; i < add.length; i += 2) this.set(add[i], add[i + 1], c);
    return this;
  }
  // Recolour: map old colour -> new colour (or a function).
  map(fn) { for (let i = 0; i < this.px.length; i++) if (this.px[i]) this.px[i] = fn(this.px[i]); return this; }
  clone() { const b = new Bits(this.w, this.h); b.px = this.px.slice(); return b; }
  canvas() {
    const fast = bakeBits(this.w, this.h, this.px);
    if (fast) return fast;
    const cv = makeCanvas(this.w, this.h), g = cv.getContext('2d');
    if (!g || !g.fillRect) return cv;
    let last = null;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.px[y * this.w + x];
      if (!c) continue;
      if (c !== last) { g.fillStyle = c; last = c; }
      g.fillRect(x, y, 1, 1);
    }
    return cv;
  }
}

// The hit flash every actor shares (B3): the ink silhouette stays, everything else turns milk.
// `inkColour` is the actor's own ink when it has one; a near-black silhouette pixel (the old
// kit2 per-actor inks, or a future deliberate ink) is kept too, so a hurt flash never eats it.
const inkLum = c => {
  if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)) return Infinity;
  const n = parseInt(c.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};
export function flashed(b, inkColour = ink) {
  const out = b.clone();
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const i = y * b.w + x, c = b.px[i];
    if (!c) continue;
    let keep = c === ink || c === inkColour;
    if (!keep && inkLum(c) <= 32) {
      const nb = b.get(x - 1, y) || b.get(x + 1, y) || b.get(x, y - 1) || b.get(x, y + 1);
      keep = !b.get(x - 1, y) || !b.get(x + 1, y) || !b.get(x, y - 1) || !b.get(x, y + 1) || nb === null;
    }
    out.px[i] = keep ? c : milk;
  }
  return out;
}
// A pale "stunned" wash: light tones step to milk, darks stay (reads as a dazed white-out).
export function tint(b, table) { return b.clone().map(c => table[c] || c); }

// Paint into a new buffer and return it.
export function paint(w, h, fn) { const b = new Bits(w, h); fn(b); return b; }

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

export function paintPad(w, h, m, fn) {
  const left = m.left || 0, top = m.top || 0, right = m.right || 0, bottom = m.bottom || 0;
  const t = new Bits(w + left + right, h + top + bottom);
  fn(offsetView(t, left, top, w, h, false));
  return t;
}

// Bottom-centre anchored draw of a baked canvas: x = centre, y = feet line, `ox`/`oy` = anchor
// inside the canvas (default: horizontal centre, bottom row).
export function put(g, cv, x, y, flip = false, ox = cv.width >> 1, oy = cv.height) {
  if (!cv || !cv.width) return;
  const X = Math.round(x), Y = Math.round(y), OX = Math.round(ox), OY = Math.round(oy);
  if (!flip) { g.drawImage(cv, X - OX, Y - OY); return; }
  g.save();
  g.translate(X, Y);
  g.scale(-1, 1);
  g.drawImage(cv, -OX, -OY);
  g.restore();
}

export function box(g, c, x, y, w = 1, h = 1) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
export function cord(g, c, x, y, u, v, size = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))));
  g.fillStyle = c;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + ((u - x) * i) / n), Math.round(y + ((v - y) * i) / n), size, size);
}
// B3 corner brackets (the shared "this is about to act" frame).
export function brackets(g, x, y, w, h, c, arm = 7) {
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    box(g, ink, x + w * u - 1, y + h * v - 1, -(arm + 1) * u, 3);
    box(g, ink, x + w * u - 1, y + h * v - 1, 3, -(arm + 1) * v);
    box(g, c, x + w * u, y + h * v, -arm * u, 2);
    box(g, c, x + w * u, y + h * v, 2, -arm * v);
  }
}

// Deterministic hash (positions, never time-random).
export function hash(a, b = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const bake = (list) => list.map(b => b.canvas());
