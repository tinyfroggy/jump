// MV-04 district painters: the shared core. Presentation only, deterministic (no Math.random).
//
// A room module is built with a district's `room(spec)` (intake.js, vertebrae.js, registry.js),
// which calls `room(D, spec)` here. Everything is baked once per visit; the per-frame hooks only
// blit canvases and draw a little live motion.
//
//   import { room } from '../districts/intake.js';
//   export default room({
//     sky(g, P) {},    screen-fixed plane (480x270). Default: the district sky.
//     far(g, P) {},    distance plane, parallax k.far.  Default: the district vista.
//     mid(g, P) {},    middle plane, parallax k.mid.    Default: none.
//     wall(g, P) {},   back wall at k = 1 (world pixels), behind the terrain: the landmark.
//     near(g, P) {},   cut-paper foreground at k = 1, drawn after actors. Sparse, dark, partly open.
//     k: { far: [kx, ky], mid: [kx, ky] },   optional parallax factors (district defaults).
//     tiles: { ...material overrides },      optional, see TERRAIN below.
//     live: {                                optional per-frame motion (all time from f.t):
//       back(g, f, S) {},    screen space, after the planes (subtract S.cam yourself, or use S.at)
//       world(g, f, S) {},   world space, after the terrain, before props/foes/hero
//       front(g, f, S) {},   world space, after everything
//       light(g, f, S) {},   screen space, after the terrain (replaces the district light)
//     },
//     bake(f, S) {},   optional extra baking; S is the room state (keep your canvases on it).
//   });
//
// P, the plane helper passed to every painter:
//   P.g (its 2d context, same as g)   P.w, P.h (canvas size)   P.kx, P.ky (parallax factors)
//   P.x(wx), P.y(wy): where a world point lands in this plane when the camera is centred on it
//   P.xAt(wx), P.yAt(wy): the same with the camera clamped to the room (use near a room's edges)
//   P.s: the plane's scale relative to the world (k; 1 for wall/near), for sizing far copies
//   P.W, P.H: the room's size in world pixels   P.grid   P.f (frame context)   P.pal (district)
//   P.id (room id)   P.open(x, y, w, h): true if that world rect holds no solid tile
//
// Primitives (all integer, no smoothing): box, line, poly, oval, ring, stamp, band, dither, hash,
// mix, and plate(w, h, paint) -> canvas.
//
// TERRAIN. The terrain painter walks the grid in passes and calls the district's materials:
//   core(g, x, y, T)            one solid tile's interior (x, y world px of the tile; T.c, T.r)
//   side(g, x, y0, h, dir, T)   a vertical run of exposed wall (dir -1 faces left, +1 right)
//   under(g, x0, y, w, T)       a run of exposed ceiling (y = the tile's top)
//   top(g, x0, y, w, T)         a run of walkable top (y = the tile's top). Draw the bright lip.
//   oneway(g, x0, y, w, T)      a run of one-way planks
//   cracked(g, x, y, T)  reinforced(g, x, y, T)  anchor(g, x, y, T)
//   spike(g, x, y, dir, T)      dir: 'up' | 'down' | 'left' | 'right'
//   slag(g, x, y, surface, T)   surface: true on the pool's top row
//   frame(g, x, y, what, T)     an authored shutter ('H') or ladder (':') cell: drawn live by props;
//                               paint a recess or jamb only (the cell is air in the terrain)
// T = { grid, c, r, hash(i), pal, W, H, solid(c, r), kind(c, r), auth(c, r), id }
import { makeCanvas } from '../../../core/art.js';

import { ink, gold, milk, fire, ice } from '../../../core/palette.js';
export { ink, gold, milk, fire, ice };
export const TILE = 16, VW = 480, VH = 270;
const M = 24; // plane margin (screen shake, rounding)

// --- primitives -----------------------------------------------------------------------------------
export function box(g, c, x, y, w = 1, h = 1) {
  if (w <= 0 || h <= 0) return;
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
// A stepped line of square dots (size px) from (x, y) to (u, v).
export function line(g, c, x, y, u, v, size = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))));
  g.fillStyle = c;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + ((u - x) * i) / n), Math.round(y + ((v - y) * i) / n), size, size);
}
// A filled polygon, scanline, hard edges: pts = [x0, y0, x1, y1, ...].
export function poly(g, c, pts) {
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
  g.fillStyle = c;
  const n = pts.length / 2;
  for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0; i < n; i++) {
      const ax = pts[i * 2], ay = pts[i * 2 + 1], bx = pts[((i + 1) % n) * 2], by = pts[((i + 1) % n) * 2 + 1];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = Math.round(xs[i]), b = Math.round(xs[i + 1]);
      if (b > a) g.fillRect(a, y, b - a, 1);
    }
  }
}
export function oval(g, c, cx, cy, rx, ry) {
  g.fillStyle = c;
  for (let dy = -ry; dy <= ry; dy++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)));
    g.fillRect(Math.round(cx - w), Math.round(cy + dy), 2 * w + 1, 1);
  }
}
// A ring: oval minus an inner oval (drawn as spans).
export function ring(g, c, cx, cy, r, t = 1) {
  g.fillStyle = c;
  for (let dy = -r; dy <= r; dy++) {
    const o = Math.round(Math.sqrt(Math.max(0, (r + 0.5) ** 2 - dy * dy)));
    const ri = r - t, i = Math.abs(dy) <= ri ? Math.round(Math.sqrt(Math.max(0, (ri + 0.5) ** 2 - dy * dy))) : -1;
    if (i < 0) g.fillRect(cx - o, cy + dy, 2 * o + 1, 1);
    else { g.fillRect(cx - o, cy + dy, o - i, 1); g.fillRect(cx + i + 1, cy + dy, o - i, 1); }
  }
}
// Pixel rows: each character indexes colors (missing = transparent). scale >= 1, flip mirrors.
export function stamp(g, x, y, rows, colors, scale = 1, flip = false) {
  const w = rows.reduce((m, l) => Math.max(m, l.length), 0);
  rows.forEach((l, i) => {
    for (let j = 0; j < l.length; j++) {
      const c = colors[l[j]];
      if (c) box(g, c, x + (flip ? w - 1 - j : j) * scale, y + i * scale, scale, scale);
    }
  });
}
// Vertical bands of flat colour, top to bottom, with a 1-px checker row where two bands meet.
// stops: [[colour, height], ...]. Returns the y after the last band.
export function band(g, stops, x, y, w, dither = true) {
  for (let i = 0; i < stops.length; i++) {
    const [c, h] = stops[i];
    box(g, c, x, y, w, h);
    if (dither && i > 0) for (let u = (y & 1); u < w; u += 2) box(g, stops[i - 1][0], x + u, y);
    y += h;
  }
  return y;
}
// A checker row or block of c over whatever is there (sparse 50%).
export function dither(g, c, x, y, w, h = 1, phase = 0) {
  g.fillStyle = c;
  for (let v = 0; v < h; v++) for (let u = (v + phase) & 1; u < w; u += 2) g.fillRect(x + u, y + v, 1, 1);
}
// Deterministic hash of integers -> [0, 1).
export function hash(a, b = 0, c = 0) {
  let h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
// Mix two hex colours (t = 0 gives a). Bake-time only.
export function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export function plate(w, h, paint) {
  const c = makeCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (paint) paint(g, c);
  return c;
}

// --- parallax -------------------------------------------------------------------------------------
// Same convention as js/env/scene.js: reduced halves the relative motion, off locks to the world.
const PK = { full: k => k, reduced: k => 1 - (1 - k) * 0.5, off: () => 1 };
export function kOf(opts, k) { return (PK[opts && opts.parallax] || PK.full)(k); }

const camAt = (w, view, size) => Math.max(0, Math.min(w - view / 2, size - view));
function planeHelper(D, f, W, H, kx, ky, margin) {
  const w = Math.ceil(Math.max(VW, (W - VW) * kx + VW)) + margin * 2;
  const h = Math.ceil(Math.max(VH, (H - VH) * ky + VH)) + margin * 2;
  const canvas = plate(w, h);
  const g = canvas.getContext('2d');
  const P = {
    g, canvas, w, h, kx, ky, s: Math.min(kx, ky), W, H, f, grid: f.grid, pal: D.pal, id: f.id, margin,
    x: wx => Math.round(wx * kx + (VW / 2) * (1 - kx) + margin),
    y: wy => Math.round(wy * ky + (VH / 2) * (1 - ky) + margin),
    // The same, with the camera as close to centred as the room's edges allow (a floor near the
    // bottom of a room is seen with the camera clamped, not centred on it).
    xAt: wx => Math.round(wx - camAt(wx, VW, W) * (1 - kx) + margin),
    yAt: wy => Math.round(wy - camAt(wy, VH, H) * (1 - ky) + margin),
    open: (x, y, ww, hh) => openRect(f.grid, x, y, ww, hh),
  };
  return P;
}
function openRect(grid, x, y, w, h) {
  for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 1) / TILE); r++)
    for (let c = Math.floor(x / TILE); c <= Math.floor((x + w - 1) / TILE); c++) if (grid.solid(c, r)) return false;
  return true;
}

// --- the room module --------------------------------------------------------------------------------
// D (district): { name, pal, k: { far, mid }, sky(g, P), far(g, P), mats: {...}, light(g, f, S),
//                 dark: the high-contrast veil colour }
export function room(D, spec = {}) {
  const live = spec.live || {};
  const mats = { ...D.mats, ...(spec.tiles || {}) };
  return {
    // This bake reads detail (low skips mid/near planes) and parallax (plane factors),
    // so the state cache keys it by both (R4-5).
    bakeReads: ['detail', 'parallax'],
    bake(f) {
      const W = f.level.width, H = f.level.height, opts = f.opts || {};
      const kf = spec.k && spec.k.far || D.k.far, km = spec.k && spec.k.mid || D.k.mid;
      const S = { W, H, D, spec, planes: [], wall: null, near: null, low: opts.detail === 'low' };
      const sky = plate(VW, VH);
      (spec.sky || D.sky)(sky.getContext('2d'), { g: sky.getContext('2d'), w: VW, h: VH, f, pal: D.pal, id: f.id, W, H });
      S.sky = sky;
      const far = spec.far === null ? null : (spec.far || D.far);
      if (far) {
        const P = planeHelper(D, f, W, H, kOf(opts, kf[0]), kOf(opts, kf[1]), M);
        far(P.g, P);
        S.planes.push(P);
      }
      const mid = spec.mid === null ? null : (spec.mid || D.mid);
      if (mid && !S.low) {
        const P = planeHelper(D, f, W, H, kOf(opts, km[0]), kOf(opts, km[1]), M);
        mid(P.g, P);
        S.planes.push(P);
      }
      if (spec.wall || D.wall) {
        const P = planeHelper(D, f, W, H, 1, 1, 0);
        if (D.wall) D.wall(P.g, P);
        if (spec.wall) spec.wall(P.g, P);
        S.wall = P;
      }
      if (spec.near && !S.low) {
        const P = planeHelper(D, f, W, H, 1, 1, 0);
        spec.near(P.g, P);
        S.near = P;
      }
      if (spec.bake) spec.bake(f, S);
      return S;
    },
    terrain(f, S) { return paintTerrain(D, mats, f, spec); },
    back(g, f, S) {
      const cam = f.cam;
      g.drawImage(S.sky, 0, 0);
      for (const P of S.planes) drawSliced(g, P.canvas, -P.margin - Math.round(cam.x * P.kx), -P.margin - Math.round(cam.y * P.ky), 0, 0);
      if (S.wall) drawSliced(g, S.wall.canvas, -Math.round(cam.x), -Math.round(cam.y), 0, 0);
      if (live.back) live.back(g, f, S);
      if (f.opts && f.opts.highContrast) { g.fillStyle = D.dark || 'rgba(15,16,30,0.55)'; g.fillRect(0, 0, VW, VH); }
    },
    light(g, f, S) { (live.light || D.light || (() => {}))(g, f, S); },
    world(g, f, S) { if (live.world) live.world(g, f, S); },
    front(g, f, S) {
      if (S.near) drawSliced(g, S.near.canvas, 0, 0, f.cam.x, f.cam.y);
      if (live.front) live.front(g, f, S);
    },
    sceneArt: spec.sceneArt || D.sceneArt,
  };
}

// Screen x/y of a world point for a plane factor k (live motion on a far plane).
export function at(cam, k, wx, wy) {
  return { x: Math.round(wx * k + (VW / 2) * (1 - k) - cam.x * k), y: Math.round(wy * k + (VH / 2) * (1 - k) - cam.y * k) };
}
// Draw only the visible part of a plate: (destX,destY) is the plate origin in the current
// space, (viewX,viewY) the view's top-left there. 1:1 blit of the visible sub-rect.
function drawSliced(g, img, destX, destY, viewX, viewY) {
  if (!img) return;
  if (!Number.isFinite(img.width) || !Number.isFinite(img.height) || img.width <= 0 || img.height <= 0) {
    g.drawImage(img, destX, destY);
    return;
  }
  const sx = Math.max(0, Math.floor(viewX - destX)), sy = Math.max(0, Math.floor(viewY - destY));
  const ex = Math.min(img.width, Math.ceil(viewX + VW - destX)), ey = Math.min(img.height, Math.ceil(viewY + VH - destY));
  if (ex > sx && ey > sy) g.drawImage(img, sx, sy, ex - sx, ey - sy, destX + sx, destY + sy, ex - sx, ey - sy);
}

// Motion helpers honouring the player's settings.
export const still = f => !!(f.opts && f.opts.reduceMotion);
export const time = f => (still(f) ? 0 : f.t || 0);

// --- terrain ---------------------------------------------------------------------------------------
const DIRS = { '^': 'up', v: 'down', '<': 'left', '>': 'right' };
export function paintTerrain(D, mats, f, spec = {}) {
  const grid = f.grid, cols = grid.cols, rows = grid.rows;
  const W = cols * TILE, H = rows * TILE;
  return plate(W, H, g => {
    const auth = (c, r) => grid.authored(c, r);
    const framed = (c, r) => { const a = auth(c, r); return a === 'H' || a === ':'; };
    const solid = (c, r) => grid.solid(c, r) && !framed(c, r);
    const T = { grid, pal: D.pal, W, H, id: f.id, solid, kind: grid.kind, auth, hash: i => hash(i, cols, rows), c: 0, r: 0, spec };
    const at = (c, r) => { T.c = c; T.r = r; return T; };
    // 1. cores
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (solid(c, r)) mats.core(g, c * TILE, r * TILE, at(c, r));
    // 2. exposed walls (vertical runs)
    for (const dir of [-1, 1]) for (let c = 0; c < cols; c++) {
      let r0 = -1;
      for (let r = 0; r <= rows; r++) {
        const e = r < rows && solid(c, r) && !solid(c + dir, r) && c + dir >= 0 && c + dir < cols;
        if (e && r0 < 0) r0 = r;
        if (!e && r0 >= 0) { mats.side(g, c * TILE, r0 * TILE, (r - r0) * TILE, dir, at(c, r0)); r0 = -1; }
      }
    }
    // 3. exposed ceilings, 4. walkable tops (horizontal runs)
    for (const [key, dr] of [['under', 1], ['top', -1]]) for (let r = 0; r < rows; r++) {
      let c0 = -1;
      for (let c = 0; c <= cols; c++) {
        const e = c < cols && solid(c, r) && !solid(c, r + dr) && r + dr >= 0 && r + dr < rows;
        if (e && c0 < 0) c0 = c;
        if (!e && c0 >= 0) { mats[key](g, c0 * TILE, r * TILE, (c - c0) * TILE, at(c0, r)); c0 = -1; }
      }
    }
    // 5. special solids, frames, hazards
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const k = grid.kind(c, r), x = c * TILE, y = r * TILE;
      if (framed(c, r)) { mats.frame && mats.frame(g, x, y, auth(c, r), at(c, r)); continue; }
      if (k === 'cracked') mats.cracked(g, x, y, at(c, r));
      else if (k === 'reinforced') mats.reinforced(g, x, y, at(c, r));
      else if (k === 'anchor') mats.anchor(g, x, y, at(c, r));
      else if (k === 'spike') mats.spike(g, x, y, DIRS[grid.glyph(c, r)] || 'up', at(c, r));
      else if (k === 'slag') mats.slag(g, x, y, grid.kind(c, r - 1) !== 'slag', at(c, r));
    }
    // 6. one-way runs (after everything so their tops stay crisp)
    for (let r = 0; r < rows; r++) {
      let c0 = -1;
      for (let c = 0; c <= cols; c++) {
        const e = c < cols && grid.kind(c, r) === 'oneway' && !framed(c, r);
        if (e && c0 < 0) c0 = c;
        if (!e && c0 >= 0) { mats.oneway(g, c0 * TILE, r * TILE, (c - c0) * TILE, at(c0, r)); c0 = -1; }
      }
    }
    if (spec.terrain) spec.terrain(g, T);
  });
}

// --- shared hazard and interactable drawings (one danger language for the whole world) ------------
// Spike: tall narrow teeth, ink outline, fire body, milk point. base(g, x, y, w) paints the bed.
export function spikeTeeth(g, x, y, dir, bed, n = 3) {
  g.save();
  g.translate(x + 8, y + 8);
  g.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir] || 0);
  g.translate(-8, -8);
  const w = 16 / n;
  for (let i = 0; i < n; i++) {
    const cx = Math.round(i * w + w / 2) - 1, hgt = 11 + ((i * 7 + 3) % 3);
    for (let j = 0; j < hgt; j++) {
      const half = Math.floor((j * (w / 2 - 0.5)) / hgt);
      const yy = 16 - hgt + j - 3;
      box(g, ink, cx - half - 1, yy, 2 * half + 4, 1);
      box(g, j < 2 ? milk : fire, cx - half, yy, 2 * half + 2, 1);
      if (j >= 2 && half > 0) box(g, '#b62a1c', cx + half, yy, 1, 1);
    }
  }
  if (bed) bed(g);
  g.restore();
}
// Hook anchor: a full ring with a dark eye, always visible on any wall.
export function anchorRing(g, x, y, metal) {
  const cx = x + 8, cy = y + 8;
  box(g, ink, x + 2, y + 2, 12, 12);
  ring(g, ink, cx, cy, 6, 3);
  ring(g, metal || gold, cx, cy, 5, 2);
  box(g, milk, cx - 3, cy - 5, 3, 1);
  box(g, ink, cx - 2, cy - 2, 4, 4);
  box(g, '#0b0c18', cx - 1, cy - 1, 2, 2);
  box(g, ink, cx - 1, cy + 6, 2, 2);
}
// Cracked secret wall: hairline cracks with one brighter chip, over the solid already drawn.
export function hairline(g, x, y, seed, dark, light) {
  const a = hash(seed, 1), b = hash(seed, 2);
  const x0 = x + 3 + Math.floor(a * 8);
  let u = x0, v = y;
  for (let i = 0; i < 16; i++) {
    box(g, dark, u, v, 1, 1);
    v++;
    if ((i + seed) % 3 === 0) u += hash(seed, i) < 0.5 ? -1 : 1;
  }
  const yb = y + 4 + Math.floor(b * 7);
  line(g, dark, x0, yb, x0 + 5, yb + 3);
  line(g, dark, x0, yb + 1, x0 - 4, yb + 4);
  box(g, light, x0 + 1, yb - 1, 2, 1);
}

// Light motes drifting in screen space (deterministic from t).
export function motes(g, f, color, n = 18, vx = 3, vy = 6, kx = 0.5, ky = 0.6, size = [2, 1]) {
  if (f.opts && (f.opts.reduceMotion || f.opts.detail === 'low')) n = Math.floor(n / 3);
  const t = time(f);
  g.fillStyle = color;
  for (let j = 0; j < n; j++) {
    const x = (((j * 151 + t * vx - f.cam.x * kx) % VW) + VW) % VW;
    const y = (((j * 67 + t * vy * (0.6 + (j % 3) * 0.2) - f.cam.y * ky) % VH) + VH) % VH;
    g.fillRect(Math.round(x), Math.round(y), size[0], size[1]);
  }
}
