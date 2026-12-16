// Pixel buffer and outline primitives adapted from the MV-04 cast kit.
import { ENV_OPTS } from '../../../env/env.js';
import { makeCanvas } from '../../../core/art.js';

// The B3 accents and ink (js/works/b3/masonry.js), shared by the whole cast.
export const ink = '#171931', gold = '#ffca42', milk = '#fffbd5', fire = '#ff4c26', ice = '#88fffa';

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
class Bits {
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
// Paint into a new buffer and return it.
export function paint(w, h, fn) { const b = new Bits(w, h); fn(b); return b; }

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

// A punched-out silhouette falls in strips. The Works starts knitting a replacement
// at the spawn, even if the old body was dragged to the other side of the room.
export function remains(sprite, anchorY, tether) {
  return (g, e, world, t, life) => {
    const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h / 2);
    const sx = Math.round(e.spawnX + e.w / 2), sy = Math.round(e.spawnY + e.h / 2);
    const age = life.deadT;
    if (tether) tether(g, world.level, sx, sy - 9);
    if (age < .32) {
      const k = age / .32;
      g.save();
      g.globalAlpha *= 1 - k;
      g.translate(x, y);
      if (e.dir < 0 && !tether) g.scale(-1, 1);
      for (let i = 0; i < sprite.width; i += 3) {
        const offset = i - sprite.width / 2;
        const fall = ENV_OPTS.reduceMotion ? 0 : Math.round(17 * k * k - (i % 5 + 5) * k);
        const dx = Math.round(offset * (ENV_OPTS.reduceMotion ? 1 : 1 + k * .7));
        g.drawImage(sprite, i, 0, 3, sprite.height, dx, fall - anchorY, 3, sprite.height);
      }
      g.restore();
    }
    if (e.respawnT > 0 && e.respawnT < .48) {
      const r = Math.ceil(8 * (1 - e.respawnT / .48));
      const thread = tether ? P.e : P.c;
      box(g, thread, sx, sy - r, 1, 2 * r);
      for (let j = -r; j <= r; j += 2) {
        const w = Math.max(1, r - Math.floor(Math.abs(j) * .6));
        box(g, P.s, sx - w, sy + j, w * 2, 1);
        box(g, thread, sx - w, sy + j, 2);
        box(g, P.l, sx + w - 1, sy + j);
      }
    }
    return true;
  };
}

export function show(g, frames, i, e, y, oy, life, flip = e.dir < 0) {
  const x = Math.round(e.x + e.w / 2);
  const img = frames[Number.isInteger(i) && i >= 0 && i < frames.length ? i : 0] || frames[0];
  if (!img) return true;
  put(g, e.hurtT > .15 && !ENV_OPTS.reduceFlashes ? frames.hit : img, x, y, flip, img.width >> 1, oy);
  if (e.hurtT > 0 && ENV_OPTS.reduceFlashes) {
    const top = Math.round(e.y) - 3;
    box(g, milk, x - 3, top, 6, 1);
    box(g, milk, x - 1, top - 1, 2, 3);
  }
  if (life?.bornT < .18 && !ENV_OPTS.reduceMotion) {
    const d = Math.round(6 + 35 * life.bornT);
    for (const side of [-1, 1]) box(g, P.l, x + side * d, e.y + 3, 1, 4);
  }
  return true;
}

export function poses(n, draw) {
  const frames = Array.from({ length: n }, (_, i) => draw(i).outline().canvas());
  frames.hit = flashed(draw(0).outline()).canvas();
  return frames;
}
