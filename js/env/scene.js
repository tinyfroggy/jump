// M4.1 authored room scenes: architecture instead of wallpaper.
//
// A room with a scene (js/env/scenes.js) is drawn from four authored planes instead of M4's tiled
// parallax strips and procedural back wall:
//   far   screen-space parallax (small k): sky, haze and the distant facility. Never tiled: one
//         painting sized to the room's camera span, so nothing repeats as the camera travels.
//   mid   parallax (medium k): the room's big structure (a colossal machine, a loading line, an
//         arcade) that extends beyond the frame.
//   wall  world-anchored (k = 1): the room's architecture (bays, piers, floors, openings that look
//         through to mid/far), near supports with cast shadows, lit by the room's key light.
//   fg    foreground silhouettes (k > 1) that are only ever visible inside solid terrain (masked by
//         the terrain interior), so they add depth but can never cover the player, a landing
//         point, a door, a pickup, a threat or an aiming path.
// Light is baked into the wall/mid planes as discrete bands (pixel clusters with ordered-dither
// edges) and as rim light on terrain edges that face a key light. Everything here is presentation:
// built once per room (LRU in env.js), never reads or writes simulation state, no Math.random.
import { TILE, VIEW_W, VIEW_H } from '../config.js';
import { makeCanvas } from '../core/art.js';
import { Pix, I, bayer } from './paint.js';
import { zonePalette, hexToRgb, rgbToHex } from './direction.js';
import { ZONES } from './zones.js';
import { SCENES } from './scenes.js';

export const SCENE_OPTS = { variant: null }; // dev comparison: ?scene=<variant> (never saved)

export function sceneFor(id) {
  const s = SCENES[id];
  if (!s) return null;
  if (SCENE_OPTS.variant && s.variants && s.variants[SCENE_OPTS.variant]) return { ...s, ...s.variants[SCENE_OPTS.variant] };
  return s;
}

// --- colours --------------------------------------------------------------------------------------
// Haze (sky / distance) and light ramps per zone. Kept low in saturation and away from the reserved
// gameplay hues (player blue, dash cyan, enemy magenta, pickup pale yellow, slag orange).
const ZONE_LIGHT = {
  //        haze ramp: top (dark) .......................................... horizon (glow)
  gate: { haze: ['#0d0c18', '#141427', '#1c1c34', '#262741', '#35344f', '#4a4560', '#685a6c', '#8e7476'], warm: '#e0a050', cool: '#8c9ac0' },
  bellows: { haze: ['#070b10', '#0b1118', '#111a22', '#18242d', '#22303a', '#2f3d45', '#47504f', '#665e50'], warm: '#d8913c', cool: '#7e98a0' },
  forge: { haze: ['#0b0505', '#130807', '#1c0c09', '#28110c', '#38170e', '#4d1f10', '#6a2c12', '#8a3e18'], warm: '#f08a30', cool: '#9a8a90' },
  slag: { haze: ['#0b0807', '#120d0b', '#1a1310', '#241a15', '#30211a', '#3f2a1e', '#56341f', '#734424'], warm: '#d0602a', cool: '#8c8a8c' },
  spire: { haze: ['#09060f', '#0f0a1a', '#160f25', '#1f1633', '#2b1f44', '#3a2a58', '#4e3a6c', '#6a5080'], warm: '#d09a58', cool: '#a898d0' },
  heart: { haze: ['#0d0406', '#15070a', '#1e0a0d', '#2a0e11', '#3a1414', '#501c17', '#6c2818', '#8e3a1c'], warm: '#f07a28', cool: '#9a7a8a' },
};

const mixHex = (a, b, k) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * k)); };

// colour of index idx with warm band wb (0..3) and cool band cb (0..2), at depth (0 near .. 1 far)
function tableFor(zone, dir, depth, hc) {
  const pal = zonePalette(zone, dir), Z = ZONE_LIGHT[zone] || ZONE_LIGHT.gate, fog = ZONES[zone].fogTint;
  const base = [null, pal.k, ...pal.ramp, pal.a, pal.b, pal.c, pal.d, pal.e, pal.f, ...Z.haze];
  const warm = Z.warm, cool = Z.cool;
  base[24] = mixHex(pal.ramp[4], warm, 0.45); base[25] = mixHex(pal.ramp[5], warm, 0.7); base[26] = warm; base[27] = mixHex(warm, '#ffffff', 0.18);
  base[28] = mixHex(pal.ramp[2], cool, 0.35); base[29] = mixHex(pal.ramp[3], cool, 0.55); base[30] = mixHex(pal.ramp[5], cool, 0.75); base[31] = mixHex(cool, '#ffffff', 0.12);
  // First band is a tint only (no ramp step): the outer edge of a light reads as a soft seam, not a line.
  const WSTEP = [0, 0, 1, 2], WTINT = [0, 0.14, 0.2, 0.32], CSTEP = [0, 0, 1], CTINT = [0, 0.14, 0.22];
  const out = [];
  for (let idx = 0; idx < 32; idx++) {
    out[idx] = [];
    for (let wb = 0; wb < 4; wb++) {
      out[idx][wb] = [];
      for (let cb = 0; cb < 3; cb++) {
        let c = base[idx];
        if (!c) { out[idx][wb][cb] = null; continue; }
        if (wb || cb) {
          if (idx >= 2 && idx <= 9) c = base[Math.min(9, idx + WSTEP[wb] + CSTEP[cb])];
          else if (idx === 1) c = wb + cb >= 2 ? base[2] : base[1];
          else if (idx === 10 || idx === 12) c = wb + cb >= 2 ? base[idx + 1] : base[idx];
          if (idx < 14 || idx > 23) { if (wb) c = mixHex(c, warm, WTINT[wb]); if (cb) c = mixHex(c, cool, CTINT[cb]); }
        }
        // Distance: everything but emissives and haze sinks toward the fog colour.
        if (depth > 0 && !(idx >= 14 && idx <= 23)) c = mixHex(c, fog, depth);
        if (depth > 0 && (idx === 14 || idx === 15)) c = mixHex(c, fog, depth * 0.35);
        if (hc) c = mixHex(c, '#000000', idx >= 16 && idx <= 23 ? 0.45 : 0.35);
        out[idx][wb][cb] = c;
      }
    }
  }
  return out;
}

// --- light ------------------------------------------------------------------------------------------
// Light: { x, y, r, k, kind: 'warm' | 'cool', shape: 'pool' | 'shaft', dir: [dx, dy], w, len, flat }
//   pool   radial falloff (flat < 1 squashes it vertically, e.g. a floor spill)
//   shaft  a band from the segment (x, y)-(x + w, y) along dir for len px; occluders (rects) in
//          its way cut shadows into it (supports interrupt window light)
// One light's contribution at (x, y) in the buffer's own coordinates (0 when out of reach).
function lightOne(L, occ, x, y) {
  let v = 0;
  if (L.shape === 'shaft') {
    const [dx, dy] = L.dir, t = (y - L.y) / dy;
    if (t < 0 || t > L.len) return 0;
    const sx = x - dx * t;
    if (sx < L.x || sx > L.x + L.w) return 0;
    const edge = Math.min(sx - L.x, L.x + L.w - sx) / Math.max(1, L.w * 0.25);
    v = L.k * (1 - t / L.len) * Math.min(1, edge);
    // Occluders between the window and the point.
    for (const o of occ) {
      for (let s = 0.15; s < 1; s += 0.17) {
        const px = sx + dx * t * s, py = L.y + dy * t * s;
        if (px >= o.x && px < o.x + o.w && py >= o.y && py < o.y + o.h) { v = 0; break; }
      }
      if (!v) break;
    }
  } else if (L.shape === 'grad') {
    // Directional light (sun, sky through a roof): strata perpendicular to dir, optional box.
    if (L.box && (x < L.box[0] || y < L.box[1] || x >= L.box[2] || y >= L.box[3])) return 0;
    const t = (x - L.x) * L.dir[0] + (y - L.y) * L.dir[1];
    if (t < 0 || t > L.len) return 0;
    const f = 1 - t / L.len;
    v = L.k * f * f;
  } else if (L.shape === 'cone') {
    // A lamp: light falls in a cone below the source (no circular halo above it).
    // Falls to zero both with distance and toward the cone's sides (a hard-sided cone read as a
    // lit pyramid / tent), so after banding it is a soft teardrop spill of clusters.
    const dy = y - L.y, half = 8 + Math.max(0, dy) * (L.spread ?? 0.7), ax = Math.abs(x - L.x);
    if (dy < -4 || dy > L.r || ax > half) return 0;
    const f = 1 - Math.max(0, dy) / L.r, e = 1 - ax / half;
    v = L.k * f * f * e * (2 - e);
  } else if (L.shape === 'rise') {
    // Light rising off a glowing floor (a slag lake): horizontal strata, soft at the ends.
    const up = L.y - y;
    if (up < -8 || up > L.len || x < L.x || x > L.x + L.w) return 0; // hard ends: walls stop it
    const f = 1 - Math.max(0, up) / L.len;
    v = L.k * f * f;
  } else {
    const ddx = x - L.x, ddy = (y - L.y) / (L.flat || 1), d = Math.sqrt(ddx * ddx + ddy * ddy);
    if (d >= L.r) return 0;
    const f = 1 - d / L.r;
    v = L.k * f * f * (L.hard ? 1.6 : 1);
  }
  return v;
}

// Warm and cool light at (x, y): every light, summed in list order (rim light uses it per pixel).
function lightAt(Ls, occ, x, y) {
  let warm = 0, cool = 0;
  for (const L of Ls) { const v = lightOne(L, occ, x, y); if (L.kind === 'cool') cool += v; else warm += v; }
  return [warm, cool];
}

// Where a light can reach, [x0, y0, x1, y1] in light coordinates, or null (no bound: whole buffer).
// Generous: lightOne still decides every pixel, the box only skips pixels it would return 0 for.
function lightBox(L) {
  let b = null;
  if (L.shape === 'shaft') {
    const [dx, dy] = L.dir;
    if (!dy) return null;
    const ya = L.y, yb = L.y + dy * L.len;
    b = [L.x + Math.min(0, dx * L.len), Math.min(ya, yb), L.x + L.w + Math.max(0, dx * L.len), Math.max(ya, yb)];
  } else if (L.shape === 'grad') {
    b = L.box ? [L.box[0], L.box[1], L.box[2], L.box[3]] : null;
  } else if (L.shape === 'cone') {
    const half = Math.max(8, 8 + L.r * (L.spread ?? 0.7));
    b = [L.x - half, L.y - 4, L.x + half, L.y + L.r];
  } else if (L.shape === 'rise') {
    b = [L.x, L.y - L.len, L.x + L.w, L.y + 8];
  } else {
    const ry = L.r * Math.abs(L.flat || 1);
    b = [L.x - L.r, L.y - ry, L.x + L.r, L.y + ry];
  }
  return b && b.every(Number.isFinite) ? b : null;
}

// Quantise light to bands: solid clusters with a narrow ordered-dither seam between steps (a
// spread of 0.85 band made whole walls look like screen-door noise; 0.3 keeps edges soft but readable).
// The first step (unlit -> first tint) is the one that spans whole walls; there an ordered-dither
// ramp over ~0.6 band turns what read as a hard-edged box of light into a gradient.
const band = (v, x, y, max) => {
  const s = v * max + 0.35;
  if (s > 0.55 && s < 1.15) return bayer(x, y) / 16 < (s - 0.55) / 0.6 ? 1 : 0;
  return Math.max(0, Math.min(max, Math.floor(s + (bayer(x, y) / 16 - 0.5) * 0.3)));
};

// Light pass over a painted buffer: returns per-pixel warm and cool bands.
// Light-major: each light visits only its bounding box (lightBox). Each pixel still sums its lights
// in list order, so the result is bit-identical to a per-pixel loop over every light.
function lightPass(pix, Ls, occ) {
  const n = pix.w * pix.h, wb = new Uint8Array(n), cb = new Uint8Array(n);
  if (!Ls.length) return { wb, cb };
  const takes = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const c = pix.d[i]; takes[i] = c && !(c >= 14 && c <= 23) ? 1 : 0; }
  const W = new Float64Array(n), C = new Float64Array(n);
  for (const L of Ls) {
    const acc = L.kind === 'cool' ? C : W, bb = lightBox(L);
    let x0 = 0, y0 = 0, x1 = pix.w - 1, y1 = pix.h - 1;
    if (bb) {
      x0 = Math.max(x0, Math.floor(bb[0]) + pix.ox - 2); y0 = Math.max(y0, Math.floor(bb[1]) + pix.oy - 2);
      x1 = Math.min(x1, Math.ceil(bb[2]) + pix.ox + 2); y1 = Math.min(y1, Math.ceil(bb[3]) + pix.oy + 2);
    }
    for (let y = y0; y <= y1; y++) for (let x = x0, i = y * pix.w + x0; x <= x1; x++, i++) {
      if (takes[i]) acc[i] += lightOne(L, occ, x - pix.ox, y - pix.oy);
    }
  }
  for (let y = 0, i = 0; y < pix.h; y++) for (let x = 0; x < pix.w; x++, i++) {
    if (!takes[i]) continue;
    if (W[i] > 0.02) wb[i] = band(W[i], x, y, 3);
    if (C[i] > 0.02) cb[i] = band(C[i], x, y, 2);
  }
  return { wb, cb };
}

// Colour lookup: table[idx][warm band][cool band] (hex) packed once into bytes; -1 = not drawn.
function packTable(table) {
  const lut = new Int16Array(32 * 12 * 3).fill(-1);
  for (let idx = 0; idx < 32; idx++) for (let w = 0; w < 4; w++) for (let k = 0; k < 3; k++) {
    const h = table[idx] && table[idx][w] && table[idx][w][k];
    if (!h) continue;
    const [r, g, b] = hexToRgb(h), o = (idx * 12 + w * 3 + k) * 3;
    lut[o] = r; lut[o + 1] = g; lut[o + 2] = b;
  }
  return lut;
}

// Plane pixels as RGBA bytes: { w, h, rgba } (plain data, so a worker can build it).
function toRGBA(pix, table, lit) {
  const out = new Uint8ClampedArray(pix.w * pix.h * 4), lut = packTable(table), d = pix.d;
  for (let i = 0; i < d.length; i++) {
    const idx = d[i];
    if (!idx) continue;
    const o = (idx * 12 + (lit ? lit.wb[i] * 3 + lit.cb[i] : 0)) * 3;
    if (lut[o] < 0) continue;
    const q = i * 4;
    out[q] = lut[o]; out[q + 1] = lut[o + 1]; out[q + 2] = lut[o + 2]; out[q + 3] = 255;
  }
  return { w: pix.w, h: pix.h, rgba: out };
}

function canvasOf(plane) {
  const c = makeCanvas(plane.w, plane.h), g = c.getContext('2d');
  if (!plane.rgba || typeof g.createImageData !== 'function') return c;
  const img = g.createImageData(plane.w, plane.h);
  if (!img || !img.data) return c; // headless stubs
  img.data.set(plane.rgba);
  g.putImageData(img, 0, 0);
  return c;
}

// Can this environment hold pixels? (Node tests run with canvas stubs: no pixel work needed.)
let pixelsOk = null;
function canHoldPixels() {
  if (pixelsOk === null) { try { const g = makeCanvas(1, 1).getContext('2d'); pixelsOk = typeof g.createImageData === 'function' && !!(g.createImageData(1, 1) || {}).data; } catch { pixelsOk = false; } }
  return pixelsOk;
}

// --- parallax geometry --------------------------------------------------------------------------
export const PARALLAX_K = {
  full: k => k,
  reduced: k => 1 - (1 - k) * 0.5,
  off: () => 1, // locked to the world: no relative motion; depth stays in value and scale
};
const M = 24; // margin for screen shake and rounding

// A parallax layer for a room: Pix in "layer coordinates" (lx = wx * k + VIEW/2 * (1 - k)), so a
// structure authored at world x appears there when the camera is centred on it.
function parallaxPix(roomW, roomH, kx, ky) {
  const w = Math.max(VIEW_W, (roomW - VIEW_W) * kx + VIEW_W) + M * 2, h = Math.max(VIEW_H, (roomH - VIEW_H) * ky + VIEW_H) + M * 2;
  const p = new Pix(w, h);
  p.ox = M; p.oy = M;
  p.kx = kx; p.ky = ky;
  p.lx = wx => wx * kx + VIEW_W / 2 * (1 - kx);
  p.ly = wy => wy * ky + VIEW_H / 2 * (1 - ky);
  p.x0 = -M; p.y0 = -M; p.x1 = w - M; p.y1 = h - M; // paintable range in layer coordinates
  return p;
}

// --- build ------------------------------------------------------------------------------------------
// grid: { cols, rows, solid(c, r), glyph(c, r) }. Returns plain data: plane pixels (RGBA, when
// opts.rgba) and draw parameters. Pure: the same inputs give the same bytes, here or in a worker
// (js/env/scene-worker.js).
export function buildSceneData(scene, grid, zone, dir, opts) {
  const W = grid.cols * TILE, Hh = grid.rows * TILE, pmode = PARALLAX_K[opts.parallax] || PARALLAX_K.full;
  const k = scene.k || {};
  const kf = [pmode(k.far?.[0] ?? 0.14), pmode(k.far?.[1] ?? 0.1)], km = [pmode(k.mid?.[0] ?? 0.42), pmode(k.mid?.[1] ?? 0.34)];
  const kfg = opts.parallax === 'off' ? [1, 1] : opts.parallax === 'reduced' ? [1.1, 1.06] : [k.fg?.[0] ?? 1.22, k.fg?.[1] ?? 1.12];
  const far = parallaxPix(W, Hh, kf[0], kf[1]), mid = parallaxPix(W, Hh, km[0], km[1]);
  const wall = new Pix(W, Hh), fg = parallaxPix(W, Hh, kfg[0], kfg[1]);
  const lights = [], midLights = [], occluders = [], rim = [];
  const S = {
    zone, W, H: Hh, cols: grid.cols, rows: grid.rows, grid, far, mid, wall, fg,
    solid: (c, r) => grid.solid(c, r), glyph: (c, r) => grid.glyph(c, r),
    light: L => lights.push(L), midLight: L => midLights.push(L), occlude: o => occluders.push(o), rimLight: L => rim.push(L),
    // Interior free-air test for a rect in world px (decor that must not sit in front of gameplay
    // objects uses it).
    open: (x, y, w, h) => {
      for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 1) / TILE); r++) for (let c = Math.floor(x / TILE); c <= Math.floor((x + w - 1) / TILE); c++) if (grid.solid(c, r)) return false;
      return true;
    },
  };
  scene.paint(S);
  const t0 = tableFor(zone, dir, 0, opts.highContrast), tMid = tableFor(zone, dir, scene.midDepth ?? 0.42, opts.highContrast);
  const tFar = tableFor(zone, dir, scene.farDepth ?? 0.25, opts.highContrast), tFg = tableFor(zone, dir, 0, opts.highContrast);
  const wallLit = lightPass(wall, lights, occluders);
  const midLit = lightPass(mid, midLights, []);
  // Render-only state overlays (the arena's response to boss phases): painted on a transparent
  // wall-sized buffer with the room's lights plus the overlay's own, then drawn over the back cache.
  const overlays = {};
  for (const [key, fn] of Object.entries(scene.overlays || {})) {
    const ov = new Pix(W, Hh), extra = [];
    fn({ ...S, wall: ov, light: L => extra.push(L) });
    const ovLit = lightPass(ov, lights.concat(extra), occluders);
    overlays[key] = opts.rgba ? toRGBA(ov, t0, ovLit) : { w: ov.w, h: ov.h, rgba: null };
    if (opts.keepPix) (opts.keepPix.overlays ||= {})[key] = { pix: ov, lit: ovLit };
  }
  const px = (pix, t, lit) => (opts.rgba ? toRGBA(pix, t, lit) : { w: pix.w, h: pix.h, rgba: null });
  const out = {
    overlays,
    far: px(far, tFar, null), mid: px(mid, tMid, midLit), wall: px(wall, t0, wallLit),
    fg: fg.d.some(v => v) ? px(fg, tFg, null) : null,
    kf, km, kfg, lights: lights.concat(rim), wallFog: scene.wallFog ?? 0,
    glows: scene.glows || [],
  };
  // Tests (Node, no canvas): the indexed buffers, their light bands and colour tables.
  if (opts.keepPix) Object.assign(opts.keepPix, { far, mid, wall, fg, wallLit, midLit, t0, tMid, tFar });
  return out;
}

// Canvases from built data (main thread). overlayKey is the scene's own function, never sent.
export function sceneFromData(scene, d) {
  return {
    ...d, overlayKey: scene.overlayKey || null,
    overlays: Object.fromEntries(Object.entries(d.overlays).map(([k, p]) => [k, canvasOf(p)])),
    far: canvasOf(d.far), mid: canvasOf(d.mid), wall: canvasOf(d.wall), fg: d.fg ? canvasOf(d.fg) : null,
  };
}

// Synchronous build on the main thread (a room entered before its worker build arrived).
export function buildScene(scene, grid, zone, dir, opts) {
  return sceneFromData(scene, buildSceneData(scene, grid, zone, dir, { ...opts, rgba: canHoldPixels() }));
}

// Draw the far and mid planes (screen space, before the world transform).
export function drawSceneBack(g, built, cam) {
  g.drawImage(built.far, -M - Math.round(cam.x * built.kf[0]), -M - Math.round(cam.y * built.kf[1]));
  g.drawImage(built.mid, -M - Math.round(cam.x * built.km[0]), -M - Math.round(cam.y * built.km[1]));
}

// --- terrain rim light ------------------------------------------------------------------------------
// One-pixel highlights on terrain edges that face a key light: the top edge of a floor lit from
// above, the side of a wall facing a furnace. Quantised to 3 values with dithered falloff.
export function buildRim(level, zone, dir, Ls, solidAt, opts) {
  const c = makeCanvas(level.cols * TILE, level.rows * TILE), g = c.getContext('2d');
  if (!Ls.length) return c;
  const t = tableFor(zone, dir, 0, opts.highContrast);
  const COL = [null, t[24][0][0], t[25][0][0], t[26][0][0]], CCOL = [null, t[28][0][0], t[29][0][0], t[30][0][0]];
  const occ = [];
  const put = (x, y, nx, ny) => {
    // Light must come from the open side of the edge.
    let w = 0, k = 0;
    for (const L of Ls) {
      const toL = L.shape === 'shaft' || L.shape === 'grad' ? [-L.dir[0], -L.dir[1]] : L.shape === 'rise' ? [0, 1] : L.shape === 'cone' ? [L.x - x, Math.min(0, L.y - y)] : [L.x - x, L.y - y];
      if (toL[0] * nx + toL[1] * ny <= 0) continue;
      const [a, b] = lightAt([L], occ, x, y);
      w += a; k += b;
    }
    const wb = band(w * 0.9, x, y, 3), cb = band(k * 0.9, x, y, 2);
    if (wb >= cb && wb > 0) { g.fillStyle = COL[wb]; g.fillRect(x, y, 1, 1); }
    else if (cb > 0) { g.fillStyle = CCOL[cb]; g.fillRect(x, y, 1, 1); }
  };
  for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
    if (!solidAt(cc, r)) continue;
    const x = cc * TILE, y = r * TILE;
    if (r > 0 && !solidAt(cc, r - 1)) for (let i = 0; i < TILE; i++) put(x + i, y, 0, -1);
    if (cc > 0 && !solidAt(cc - 1, r)) for (let i = 1; i < TILE; i++) put(x, y + i, -1, 0);
    if (cc < level.cols - 1 && !solidAt(cc + 1, r)) for (let i = 1; i < TILE; i++) put(x + TILE - 1, y + i, 1, 0);
  }
  return c;
}

// Terrain interior mask: solid cells inset by `inset` px from any open side. Foreground
// silhouettes are only drawn inside it.
export function buildInteriorMask(level, solidAt, inset = 4) {
  const c = makeCanvas(level.cols * TILE, level.rows * TILE), g = c.getContext('2d');
  g.fillStyle = '#000';
  for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
    if (!solidAt(cc, r)) continue;
    const l = cc > 0 && !solidAt(cc - 1, r) ? inset : 0, rr = cc < level.cols - 1 && !solidAt(cc + 1, r) ? inset : 0;
    const t = r > 0 && !solidAt(cc, r - 1) ? inset + 2 : 0, b = r < level.rows - 1 && !solidAt(cc, r + 1) ? inset : 0;
    g.fillRect(cc * TILE + l, r * TILE + t, TILE - l - rr, TILE - t - b);
  }
  return c;
}

let fgTemp = null;
export function drawSceneFg(g, built, mask, cam) {
  if (!built.fg || !mask) return;
  // Recreate at the current view size: a camera-mode switch must not leave the
  // mask composite running on a stale-sized scratch canvas (R5-6 sibling).
  if (!fgTemp || fgTemp.width !== VIEW_W || fgTemp.height !== VIEW_H) fgTemp = makeCanvas(VIEW_W, VIEW_H);
  const t = fgTemp.getContext('2d');
  t.globalCompositeOperation = 'source-over';
  t.clearRect(0, 0, VIEW_W, VIEW_H);
  t.drawImage(built.fg, -M - Math.round(cam.x * built.kfg[0]), -M - Math.round(cam.y * built.kfg[1]));
  t.globalCompositeOperation = 'destination-in';
  t.drawImage(mask, -cam.x, -cam.y);
  t.globalCompositeOperation = 'source-over';
  g.drawImage(fgTemp, cam.x, cam.y); // caller is in world space
}

export { M as PARALLAX_MARGIN, ZONE_LIGHT };
