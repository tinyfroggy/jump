// Environment rendering (M4): parallax layers, the composed back wall, animated machinery, light,
// ambience and the vignette. Strictly presentation:
//   - reads world.level / world.t / the camera; never writes simulation state
//   - never calls Math.random (cosmetic randomness is hashed, js/env/rng.js)
//   - caches are built lazily on the first frame a room is drawn, never in the simulation step
//   - nothing is drawn in front of the play space (back planes and low floor details only)
import { TILE, VIEW_W, VIEW_H } from '../config.js';
import { makeCanvas, canvasBytes } from '../core/art.js';
import { direction } from './direction.js';
import { zoneOf, ZONES } from './zones.js';
import { envArt, hasEnvArt } from './kit.js';
import { composeRoom, ANIMATED } from './compose.js';
import { hash01, hash32 } from './rng.js';
import { zonePalette, hexToRgb } from './direction.js';
import { isSolidChar } from '../chapter/room-level.js';
import { sceneFor, buildScene, sceneFromData, SCENE_OPTS, drawSceneBack, buildRim, buildInteriorMask, drawSceneFg } from './scene.js';
import { ROOMS, DOORS } from '../chapter/rooms.js';
import { inlineWorkerUrl } from '../core/inline-worker.js';

// Presentation options (js/core/settings.js writes these; defaults = full presentation).
export const ENV_OPTS = {
  detail: 'high',      // 'high' | 'low'  (low: no animated props, no ambience, fewer lights)
  parallax: 'full',    // 'full' | 'reduced' | 'off'
  vignette: true,
  particles: 'full',   // 'full' | 'reduced' | 'off'
  reduceMotion: false, // slower, smaller ambient motion; no gear spin; banners still
  reduceFlashes: false,// no light flicker
  highContrast: false, // darker backgrounds behind the play space
};

export const envActive = () => hasEnvArt();

// --- room identity ------------------------------------------------------------------------------
export function levelId(level) {
  return (level && level.def && level.def.id) || 'test';
}

export function gridOf(level) {
  const id = levelId(level), map = level.glyph;
  if (map) {
    return {
      id, cols: level.cols, rows: level.rows,
      // Composition uses the map as authored (cracked walls count as solid), so a room always
      // looks the same whether or not its walls have been broken.
      solid: (c, r) => (c < 0 || r < 0 || c >= level.cols || r >= level.rows) ? true : isSolidChar(map[r][c]),
      glyph: (c, r) => (c < 0 || r < 0 || c >= level.cols || r >= level.rows) ? ' ' : map[r][c],
    };
  }
  return {
    id, cols: level.cols, rows: level.rows,
    solid: (c, r) => (c < 0 || r < 0 || c >= level.cols || r >= level.rows) ? true : level.solid[r * level.cols + c] === 1,
    glyph: () => ' ',
  };
}

// --- per-room state (LRU of 3 rooms) ------------------------------------------------------------
const rooms = new Map();
const LRU = 3;

// --- shared byte budget for the chapter env caches (R7-7) ---------------------------------------
// rooms (3 entries) and prebuilt (6 built scenes awaiting entry) were count-capped only:
// a large scene room's entry is ~13 MiB of canvases (built planes + back/front/rim), so
// the count caps alone retained ~64 MiB, on top of the kit cache's own 32 MiB budget.
// Both caches now share one measured budget: trimEnvCaches() re-measures the retained
// canvases (canvasBytes, deduped across the two maps) whenever new plates are built —
// entries gain canvases lazily (built/back/front/rim/mask), so an insert-time snapshot
// would under-count exactly like the Works plate caches did (R7-4) — and evicts oldest
// first: speculative prebuilt scenes first, then rooms other than the one being drawn.
// The count caps stay as backstops for entries whose plates are not built yet. A single
// entry larger than the budget is kept while it is the only one (evicting it would
// repaint/rebuild the room on screen every frame), as with the plate caches.
export const ENV_CACHE_BUDGET_BYTES = 32 * 1024 * 1024;
let currentEnvKey = null; // key of the room most recently returned by roomEnv()
export function envCacheBytes() {
  const seen = new Set();
  let n = 0;
  for (const st of rooms.values()) n += canvasBytes(st, seen);
  for (const built of prebuilt.values()) n += canvasBytes(built, seen);
  return n;
}
function trimEnvCaches(protectKey = currentEnvKey) {
  while (envCacheBytes() > ENV_CACHE_BUDGET_BYTES) {
    let victim = null;
    for (const key of prebuilt.keys()) if (key !== protectKey) { victim = ['prebuilt', key]; break; }
    if (!victim) for (const key of rooms.keys()) if (key !== protectKey) { victim = ['rooms', key]; break; }
    if (!victim) break;
    (victim[0] === 'prebuilt' ? prebuilt : rooms).delete(victim[1]);
  }
}

export function roomEnv(level) {
  const dir = direction(), key = `${levelId(level)}|${dir.id}|${ENV_OPTS.detail}|${ENV_OPTS.highContrast ? 1 : 0}|${ENV_OPTS.parallax}`;
  // Hits promote their entry (R4-5): without it, cycling detail -> highContrast -> parallax
  // and back evicted the base variant (oldest inserted, however often used), so returning
  // to it rebuilt the room instead of hitting the cache.
  const promote = s => { if (rooms.has(key)) { rooms.delete(key); rooms.set(key, s); } };
  let st = level.__env;
  if (st && st.key === key) { promote(st); currentEnvKey = key; return st; }
  st = rooms.get(key);
  if (st) promote(st);
  if (!st || st.cols !== level.cols || st.rows !== level.rows) {
    const zone = zoneOf(levelId(level));
    // M4.1: a room with an authored scene (js/env/scenes.js) keeps only the composer's small props,
    // lights and landmarks; the scene paints the architecture, depth and key light.
    const scene = sceneFor(levelId(level));
    const d0 = ENV_OPTS.detail === 'low' ? { ...dir, density: dir.density * 0.55 } : dir;
    const d = scene ? { ...d0, scene: true } : d0;
    const comp = composeRoom(gridOf(level), zone, d);
    st = { key, zone, dir, comp, scene, built: null, cols: level.cols, rows: level.rows, back: null, front: null, rim: null, mask: null };
    rooms.set(key, st);
    while (rooms.size > LRU) rooms.delete(rooms.keys().next().value);
  }
  Object.defineProperty(level, '__env', { value: st, writable: true, configurable: true, enumerable: false });
  currentEnvKey = key;
  return st;
}

// Scene planes are built on the first frame a room is drawn (never in the simulation step), unless
// the worker already built them while the player was in a neighbouring room.
function sceneOf(st, level) {
  if (!st.scene) return null;
  if (!st.built) {
    const pre = prebuilt.get(st.key);
    if (pre) { prebuilt.delete(st.key); sceneStats.hits++; }
    else sceneStats.sync++;
    st.built = pre || buildScene(st.scene, gridOf(level), st.zone, st.dir, ENV_OPTS);
    trimEnvCaches(st.key); // R7-7: built planes are room-sized; bound the shared total now
    prefetchAround(levelId(level));
  }
  return st.built;
}

// --- neighbour prefetch (M4.1) ------------------------------------------------------------------
// A room's scene bake costs tens of ms; doing it on entry hitches the first frame. A module worker
// (js/env/scene-worker.js) bakes the rooms beside the current one; their canvases wait here until
// the player walks in. Same bytes as a synchronous build; presentation only.
const prebuilt = new Map(), pending = new Set();
const PREBUILT_MAX = 6;
let worker = null, workerOff = false, gen = 0;
export const sceneStats = { hits: 0, sync: 0, built: 0, errors: 0 };
const sceneKey = (id, dir) => `${id}|${dir.id}|${ENV_OPTS.detail}|${ENV_OPTS.highContrast ? 1 : 0}|${ENV_OPTS.parallax}`;

function sceneWorker() {
  if (worker || workerOff) return worker;
  try {
    const proto = typeof location !== 'undefined' ? location.protocol : '';
    const url = inlineWorkerUrl('scene');
    if (typeof Worker === 'undefined' || (!url && !/^https?:$/.test(proto)) || /[?&]prefetch=0\b/.test(location.search)) { workerOff = true; return null; }
    worker = url ? new Worker(url) : new Worker(new URL('./scene-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      pending.delete(m.key);
      if (m.gen !== gen) return;
      if (m.error) { sceneStats.errors++; return; }
      if (m.none || rooms.get(m.key)?.built) return;
      const scene = sceneFor(m.key.split('|')[0]);
      if (!scene) return;
      prebuilt.set(m.key, sceneFromData(scene, m.data));
      sceneStats.built++;
      while (prebuilt.size > PREBUILT_MAX) prebuilt.delete(prebuilt.keys().next().value);
      trimEnvCaches(); // R7-7: a prefetched scene is room-sized too
    };
    worker.onerror = () => { workerOff = true; worker = null; pending.clear(); };
  } catch { workerOff = true; worker = null; }
  return worker;
}

function neighbours(id) {
  const out = [];
  for (const [a, b] of DOORS) {
    const ia = a.split(':')[0], ib = b.split(':')[0];
    if (ia === id && !out.includes(ib)) out.push(ib);
    if (ib === id && !out.includes(ia)) out.push(ia);
  }
  return out;
}

function prefetchAround(id) {
  if (!ROOMS[id]) return;
  const w = sceneWorker();
  if (!w) return;
  const dir = direction();
  for (const n of neighbours(id)) {
    const def = ROOMS[n], key = sceneKey(n, dir);
    if (!def || !def.map || !sceneFor(n) || pending.has(key) || prebuilt.has(key) || rooms.get(key)?.built) continue;
    const map = def.map, rows = map.length, cols = map[0].length, solid = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) solid[r * cols + c] = isSolidChar(map[r][c]) ? 1 : 0;
    pending.add(key);
    w.postMessage({ key, gen, id: n, variant: SCENE_OPTS.variant, map, cols, rows, solid, dirId: dir.id,
      opts: { parallax: ENV_OPTS.parallax, highContrast: ENV_OPTS.highContrast, detail: ENV_OPTS.detail } }, [solid.buffer]);
  }
}

// Terrain for foreground masking and rim light: plain solid cells only ('#'). Cracked walls,
// crumbles and gates can open during play, so they never carry a foreground silhouette or a rim.
// Foreground mask predicate: only plain '#' terrain hosts foreground silhouettes (never cracked
// secret walls, crumble blocks, anchors or gates). Exported for tests.
export function plainSolid(level) {
  const map = level.glyph;
  if (map) return (c, r) => c >= 0 && r >= 0 && c < level.cols && r < level.rows && map[r][c] === '#';
  return (c, r) => c >= 0 && r >= 0 && c < level.cols && r < level.rows && level.solid[r * level.cols + c] === 1;
}

export function clearEnvCache() {
  rooms.clear();
  prebuilt.clear();
  currentEnvKey = null;
  pending.clear();
  gen++;
  layerCache.clear();
  lightCache.clear();
  vignetteCache = null;
}

// --- drawing helpers ----------------------------------------------------------------------------
function frame(key, zone, plane, i = 0) {
  const f = envArt(key, zone, plane);
  return f ? f[((i % f.length) + f.length) % f.length] : null;
}

function drawItem(g, it, zone, fi = 0) {
  // tone: colour plane when it differs from the draw order (e.g. long pipes kept dim so they
  // never read as poles or walls).
  const img = frame(it.key, zone, it.tone || it.plane, fi);
  if (!img) return;
  if (it.tile) {
    // Repeated along one axis (pipes, chains, trusses, cables) or a sliced pillar.
    if (it.tile.w) for (let x = 0; x < it.tile.w; x += img.width) g.drawImage(img, 0, 0, Math.min(img.width, it.tile.w - x), img.height, it.x + x, it.y, Math.min(img.width, it.tile.w - x), img.height);
    if (it.tile.h) for (let y = 0; y < it.tile.h; y += img.height) g.drawImage(img, 0, 0, img.width, Math.min(img.height, it.tile.h - y), it.x, it.y + y, img.width, Math.min(img.height, it.tile.h - y));
    return;
  }
  if (it.slice) {
    // Pillar: capital (top 12 px), repeated shaft, base (bottom 12 px).
    const H = it.slice.h, cap = 12, base = 12, sh = img.height - cap - base;
    g.drawImage(img, 0, img.height - base, img.width, base, it.x, it.y + H - base, img.width, base);
    for (let y = cap; y < H - base; y += sh) g.drawImage(img, 0, cap, img.width, Math.min(sh, H - base - y), it.x, it.y + y, img.width, Math.min(sh, H - base - y));
    if (it.slice.capped) g.drawImage(img, 0, 0, img.width, cap, it.x, it.y, img.width, cap);
    return;
  }
  if (it.reverse) {
    g.save();
    g.translate(it.x + img.width, it.y);
    g.scale(-1, 1);
    g.drawImage(img, 0, 0);
    g.restore();
    return;
  }
  g.drawImage(img, it.x, it.y);
}

// Back cache: deep structures, the ruined back wall, back-plane props, light shafts and fog.
function buildBack(st) {
  const { comp, zone, dir } = st, W = comp.cols * TILE, H = comp.rows * TILE;
  const c = makeCanvas(W, H), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (const it of comp.items) if (it.plane === 'deep') drawItem(g, it, zone);
  for (const a of comp.anim) if (a.plane === 'deep') drawItem(g, a, zone);
  const built = st.built;
  if (built) g.drawImage(built.wall, 0, 0);
  const back = built ? null : envArt(`t_${zone}_back`, zone, 'front');
  if (back) {
    for (let r = 0; r < comp.rows; r++) for (let cc = 0; cc < comp.cols; cc++) {
      if (!comp.backReach[r * comp.cols + cc]) continue;
      g.drawImage(back[hash32(cc, r, 3) % back.length], cc * TILE, r * TILE);
    }
    // Ruined edges: bite jagged notches out of wall cells that border the open hall, then shade
    // the break so the wall reads as broken masonry, not as a hard rectangle.
    const reach = (cc, r) => cc < 0 || r < 0 || cc >= comp.cols || r >= comp.rows || comp.backReach[r * comp.cols + cc] === 1;
    const pal = zonePalette(zone, dir);
    // Pixel ops run in draw order into a per-pixel state map (1 = knocked out, 2 = shaded; later
    // ops win), then land as two mask blits: no GPU readback and no per-pixel composite switches.
    // The fillRect path stays for colour forms or canvases without ImageData (the Node stub).
    const fast = /^#[0-9a-f]{6}$/i.test(pal.ramp[0]) && typeof g.putImageData === 'function' && typeof ImageData !== 'undefined';
    const state = fast ? new Uint8Array(W * H) : null;
    const cut = (x0, y0, w, h) => {
      if (!state) { g.globalCompositeOperation = 'destination-out'; g.fillRect(x0, y0, w, h); return; }
      for (let yy = y0; yy < y0 + h; yy++) state.fill(1, yy * W + x0, yy * W + x0 + w);
    };
    const shade = (x0, y0) => {
      if (!state) { g.globalCompositeOperation = 'source-over'; g.fillStyle = pal.ramp[0]; g.fillRect(x0, y0, 1, 1); return; }
      state[y0 * W + x0] = 2;
    };
    g.save();
    // Break depth along an edge is value noise in world pixels (continuous across cells, so the
    // break meanders instead of stepping), with a dithered pixel row at the broken face.
    const noise = (p, line, side) => {
      const i = Math.floor(p / 8), f = (p % 8) / 8, a = hash01(i, line, side, 1), b = hash01(i + 1, line, side, 1);
      return a + (b - a) * (f * f * (3 - 2 * f));
    };
    const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let r = 0; r < comp.rows; r++) for (let cc = 0; cc < comp.cols; cc++) {
      if (!reach(cc, r)) continue;
      const x = cc * TILE, y = r * TILE;
      for (let s = 0; s < 4; s++) {
        const [dx, dy] = sides[s];
        if (reach(cc + dx, r + dy)) continue;
        for (let k = 0; k < 16; k++) {
          const p = dx === 0 ? x + k : y + k, line = dx === 0 ? r * 2 + (dy > 0 ? 1 : 0) : cc * 2 + (dx > 0 ? 1 : 0);
          const depth = 1 + Math.floor(noise(p, line, s & 1) * 5);
          if (dx === 0) cut(x + k, dy < 0 ? y : y + TILE - depth, 1, depth);
          else cut(dx < 0 ? x : x + TILE - depth, y + k, depth, 1);
          // Dither: every other pixel of the next row is also knocked out.
          if ((p & 1) === 0) {
            if (dx === 0) cut(x + k, dy < 0 ? y + depth : y + TILE - depth - 1, 1, 1);
            else cut(dx < 0 ? x + depth : x + TILE - depth - 1, y + k, 1, 1);
          }
          if (dx === 0) shade(x + k, dy < 0 ? y + depth + 1 : y + TILE - depth - 2);
          else shade(dx < 0 ? x + depth + 1 : x + TILE - depth - 2, y + k);
        }
      }
    }
    g.restore();
    if (state) {
      const [sr, sg, sb] = hexToRgb(pal.ramp[0]);
      const m = makeCanvas(W, H), mg = m.getContext('2d');
      for (const [want, rgb, op] of [[1, [0, 0, 0], 'destination-out'], [2, [sr, sg, sb], 'source-over']]) {
        const img = new ImageData(W, H), d = img.data;
        for (let i = 0; i < state.length; i++) {
          if (state[i] !== want) continue;
          const o = i * 4;
          d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
        }
        mg.putImageData(img, 0, 0);
        g.save();
        g.globalCompositeOperation = op;
        g.drawImage(m, 0, 0);
        g.restore();
      }
    }
  }
  for (const it of comp.items) if (it.plane === 'back') drawItem(g, it, zone);
  // Light shafts from windows and glass (direction C leans on these; B has none).
  if (dir.shafts > 0 && !built) {
    const [lr, lg, lb] = hexToRgb(zonePalette(zone, dir).f);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const it of comp.anim.concat(comp.items)) {
      if (it.key !== 'pr_window' && it.key !== 'pr_glass') continue;
      const w = it.key === 'pr_glass' ? 24 : 24, len = 90 + (hash32(it.x, it.y) % 60);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(${lr},${lg},${lb},${(0.035 * dir.shafts * (6 - i) / 6).toFixed(3)})`;
        g.beginPath();
        const y0 = it.y + 30;
        g.moveTo(it.x + 4 + i, y0);
        g.lineTo(it.x + w - 4 - i, y0);
        g.lineTo(it.x + w - 4 - i + len * 0.45, y0 + len);
        g.lineTo(it.x + 4 + i + len * 0.45, y0 + len);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
  }
  // Fog pushes the whole back plane toward the zone tint; high contrast pushes it further down.
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = built ? Math.min(0.8, built.wallFog + (ENV_OPTS.highContrast ? 0.3 : 0)) : Math.min(0.8, dir.fog * 0.45 + (ZONES[zone].wallFog || 0) + (ENV_OPTS.highContrast ? 0.3 : 0));
  g.fillStyle = ENV_OPTS.highContrast ? '#000000' : ZONES[zone].fogTint;
  g.fillRect(0, 0, W, H);
  g.restore();
  return c;
}

// Front cache: low floor details on walkable tops (full colour, never above head height).
function buildFront(st) {
  const { comp, zone } = st, c = makeCanvas(comp.cols * TILE, comp.rows * TILE), g = c.getContext('2d');
  for (const it of comp.items) if (it.plane === 'front') drawItem(g, it, zone);
  return c;
}

// --- parallax layers ----------------------------------------------------------------------------
const layerCache = new Map();
function layer(zone, which, dir) {
  const id = `${dir.id}|${zone}|${which}|${ENV_OPTS.highContrast ? 1 : 0}`;
  if (layerCache.has(id)) return layerCache.get(id);
  const f = envArt(`p_${zone}_${which}`, zone, 'front');
  let out = null;
  if (f) {
    out = makeCanvas(f[0].width, f[0].height);
    const g = out.getContext('2d');
    g.drawImage(f[0], 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = Math.min(0.92, (which === 'far' ? dir.farDim : dir.midDim) + (ENV_OPTS.highContrast ? 0.35 : 0));
    g.fillStyle = ENV_OPTS.highContrast ? '#000000' : ZONES[zone].fogTint;
    g.fillRect(0, 0, out.width, out.height);
  }
  layerCache.set(id, out);
  return out;
}

const PARALLAX = { full: [0.18, 0.42], reduced: [0.08, 0.2], off: [0, 0] };

function tileLayer(g, img, cam, k, yBias, xBias = 0) {
  const w = img.width, h = img.height;
  const ox = ((xBias - Math.floor(cam.x * k)) % w + w) % w, oy = ((-Math.floor(cam.y * k) + yBias) % h + h) % h;
  for (let y = oy - h; y < VIEW_H; y += h) for (let x = ox - w; x < VIEW_W; x += w) g.drawImage(img, x, y);
}

// Screen space, before the world transform: fills the view (replaces the flat clear).
export function drawEnvBack(g, world, cam) {
  const st = roomEnv(world.level), dir = st.dir, zone = st.zone;
  const [kf, km] = PARALLAX[ENV_OPTS.parallax] || PARALLAX.full;
  g.fillStyle = ZONES[zone].fogTint;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const built = sceneOf(st, world.level);
  if (built) { drawSceneBack(g, built, cam); return; }
  const far = layer(zone, 'far', dir), mid = layer(zone, 'mid', dir);
  // Parallax off: the layers hold still on screen (no motion against the play space).
  if (far) tileLayer(g, far, cam, kf, 0);
  if (mid) tileLayer(g, mid, cam, km, 40, st.comp.hallOffset);
}

// --- lights -------------------------------------------------------------------------------------
const lightCache = new Map();
function lightSprite(r, rgb) {
  const id = `${r}|${rgb}`;
  if (lightCache.has(id)) return lightCache.get(id);
  const s = r * 2, c = makeCanvas(s, s), g = c.getContext('2d');
  // Many faint bands: a pixel-exact falloff with steps too small to read as rings.
  const bands = [];
  for (let i = 0; i < 16; i++) { const f = 1 - i * 0.055; bands.push([f, 0.009 + 0.02 * (1 - f)]); }
  for (const [f, a] of bands) {
    g.fillStyle = `rgba(${rgb},${a})`;
    const rr = Math.round(r * f);
    for (let y = -rr; y < rr; y++) {
      const half = Math.round(Math.sqrt(Math.max(0, rr * rr - (y + 0.5) * (y + 0.5))));
      g.fillRect(r - half, r + y, half * 2, 1);
    }
  }
  lightCache.set(id, c);
  return c;
}

// Deterministic flicker: smooth value noise from the light's seed and time.
function flicker(seed, t) {
  if (ENV_OPTS.reduceFlashes) return 1;
  const s = t * 7, i = Math.floor(s), f = s - i;
  const a = hash01(seed, i), b = hash01(seed, i + 1);
  return 0.86 + 0.14 * (a + (b - a) * f * f * (3 - 2 * f));
}

function inView(x, y, w, h, cam, pad = 8) {
  return x + w > cam.x - pad && y + h > cam.y - pad && x < cam.x + VIEW_W + pad && y < cam.y + VIEW_H + pad;
}

// World space, before the terrain: back cache, animated machinery, lights, ambience.
export function drawEnvWorldBack(g, world, cam) {
  const level = world.level, st = roomEnv(level), { comp, zone, dir } = st;
  sceneOf(st, level);
  if (!st.back) { st.back = buildBack(st); trimEnvCaches(st.key); }
  // Only the visible part of the back cache.
  const sx = Math.max(0, Math.floor(cam.x)), sy = Math.max(0, Math.floor(cam.y));
  const sw = Math.min(st.back.width - sx, VIEW_W + 1), sh = Math.min(st.back.height - sy, VIEW_H + 1);
  if (sw > 0 && sh > 0) g.drawImage(st.back, sx, sy, sw, sh, sx, sy, sw, sh);
  // Scene state overlay (render-only reading of world state, e.g. the arena's boss phase).
  const ov = st.built && st.built.overlayKey && st.built.overlays[st.built.overlayKey(world)];
  if (ov && sw > 0 && sh > 0) g.drawImage(ov, sx, sy, sw, sh, sx, sy, sw, sh);
  const t = world.t || 0, still = ENV_OPTS.detail === 'low';
  for (const a of comp.anim) {
    if (a.plane === 'deep') continue; // baked into the back cache
    const img0 = frame(a.key, zone, a.plane, 0);
    if (!img0 || !inView(a.x, a.y, img0.width, img0.height, cam)) continue;
    let fps = a.fps;
    if (ENV_OPTS.reduceMotion) fps *= (a.key === 'pr_gear_l' || a.key === 'pr_gear_s' || a.key === 'pr_banner' || a.key === 'pr_bellows') ? 0 : 0.5;
    if (ENV_OPTS.reduceFlashes && ANIMATED[a.key] && ANIMATED[a.key].light) fps = Math.min(fps, 2);
    const fi = still ? 0 : Math.floor(t * fps + a.phase);
    drawItem(g, a, zone, a.reverse ? -fi : fi);
  }
  // Lights: additive banded glows.
  const pal = zonePalette(zone, dir), rgb = hexToRgb(pal.f).join(','), gain = dir.lightGain * (still ? 0.8 : 1);
  g.save();
  g.globalCompositeOperation = 'lighter';
  // Scene rooms: light is baked into the architecture as banded clusters and rim light, so the
  // M4 additive circular glows (repeated along slag and props) are not drawn at all.
  for (const L of st.scene ? [] : comp.lights) {
    const r = L.r, k = L.k;
    if (!inView(L.x - r, L.y - r, r * 2, r * 2, cam, 0)) continue;
    g.globalAlpha = Math.min(1, k * gain * flicker(L.seed, t));
    g.drawImage(lightSprite(r, rgb), L.x - r, L.y - r);
  }
  g.restore();
  drawAmbient(g, st, t, cam);
}

// World space, right after the terrain: front-plane floor details.
export function drawEnvWorldFront(g, world, cam) {
  const st = roomEnv(world.level);
  let builtPlate = false;
  if (!st.front) { st.front = buildFront(st); builtPlate = true; }
  const sx = Math.max(0, Math.floor(cam.x)), sy = Math.max(0, Math.floor(cam.y));
  const sw = Math.min(st.front.width - sx, VIEW_W + 1), sh = Math.min(st.front.height - sy, VIEW_H + 1);
  if (sw > 0 && sh > 0) g.drawImage(st.front, sx, sy, sw, sh, sx, sy, sw, sh);
  const built = st.built;
  if (built) {
    const solidAt = plainSolid(world.level);
    if (!st.rim) { st.rim = buildRim(world.level, st.zone, st.dir, built.lights, solidAt, ENV_OPTS); builtPlate = true; }
    if (sw > 0 && sh > 0) g.drawImage(st.rim, sx, sy, sw, sh, sx, sy, sw, sh);
    if (built.fg) {
      if (!st.mask) { st.mask = buildInteriorMask(world.level, solidAt); builtPlate = true; }
      drawSceneFg(g, built, st.mask, cam);
    }
  }
  if (builtPlate) trimEnvCaches(st.key); // R7-7
}

// --- ambience: stateless particles (a pure function of time; nothing to update or reset) ---------
const AMBIENT = {
  dust: { vx: 3, vy: 2, sway: 6, size: 1, alpha: 0.35, col: 'ramp6' },
  steam: { vx: 2, vy: -9, sway: 5, size: 2, alpha: 0.12, col: 'ramp7' },
  embers: { vx: 4, vy: -14, sway: 7, size: 1, alpha: 0.75, col: 'f' },
  ash: { vx: 5, vy: 7, sway: 8, size: 1, alpha: 0.4, col: 'ramp5' },
  motes: { vx: 1, vy: -3, sway: 9, size: 1, alpha: 0.5, col: 'f' },
};

function drawAmbient(g, st, t, cam) {
  if (ENV_OPTS.particles === 'off' || ENV_OPTS.detail === 'low') return;
  const { comp, zone, dir } = st, pal = zonePalette(zone, dir), W = comp.cols * TILE, H = comp.rows * TILE;
  const scale = (ENV_OPTS.particles === 'reduced' ? 0.4 : 1), slow = ENV_OPTS.reduceMotion ? 0.35 : 1;
  const colorOf = k => k.startsWith('ramp') ? pal.ramp[+k.slice(4)] : pal[k];
  for (const em of comp.emitters) {
    const kind = em.kind === 'zone' ? ZONES[zone].ambient : em.kind, A = AMBIENT[kind] || AMBIENT.dust;
    const n = Math.round(em.n * scale);
    g.fillStyle = colorOf(A.col);
    for (let i = 0; i < n; i++) {
      const h1 = hash01(i, em.n, 1), h2 = hash01(i, em.n, 2), h3 = hash01(i, em.n, 3);
      let x, y, a = A.alpha;
      if (em.kind === 'zone') {
        // Whole room: wrap around the room box.
        x = ((h1 * W + A.vx * t * slow * (0.5 + h3) + Math.sin(t * slow * (0.4 + h2) + i) * A.sway) % W + W) % W;
        y = ((h2 * H + A.vy * t * slow * (0.5 + h3)) % H + H) % H;
      } else {
        // Local source: rise from the point over a short life, then restart.
        const life = 1.6 + h3 * 1.4, p = ((t * slow / life + h1) % 1);
        x = em.x + (h2 - 0.5) * 14 + Math.sin(t * 2 + i) * 3 * p;
        y = em.y + A.vy * p * life * 2.2;
        a *= 1 - p;
      }
      if (x < cam.x - 2 || y < cam.y - 2 || x > cam.x + VIEW_W + 2 || y > cam.y + VIEW_H + 2) continue;
      g.globalAlpha = a * (0.6 + 0.4 * h3);
      g.fillRect(Math.round(x), Math.round(y), A.size, A.size);
    }
  }
  g.globalAlpha = 1;
}

// --- vignette (screen space, low-res view, after the world) -------------------------------------
// Elliptical falloff, not the old circle: normalised distance d is 0 at the centre, 1 at every
// edge midpoint and ~1.41 at the corners, so darkening can start late (d=0.7) and still reach
// most of its strength in the corners while edge midpoints — where doors, incoming foes and
// floor hazards appear — stay under a 0.085 alpha cap in every direction (0.07 in the default
// A; see tests/works/view/lighting-vignette.test.mjs). The old circle (inner r 0.45*H, outer
// r 0.62*W) put 0.22 alpha on the left/right edges in A and measurably cut baked-hazard
// contrast (A6/A8 spikes lost ~40%). Gameplay sprites are drawn after this (renderer.js), so
// they are never darkened at any strength; only backdrop and baked terrain sit under it.
export const VIGNETTE_SHAPE = { start: 0.7, end: 1.6 };
export function vignetteAlphaAt(x, y, w, h, k) {
  if (!(k > 0) || !(w > 0) || !(h > 0)) return 0;
  const nx = (x - w / 2) / (w / 2), ny = (y - h / 2) / (h / 2);
  const d = Math.sqrt(nx * nx + ny * ny);
  const t = Math.min(1, Math.max(0, (d - VIGNETTE_SHAPE.start) / (VIGNETTE_SHAPE.end - VIGNETTE_SHAPE.start)));
  return k * t * t * (3 - 2 * t); // smoothstep: no visible band where the falloff starts
}
let vignetteCache = null;
function bakeVignette(k) {
  const c = makeCanvas(VIEW_W, VIEW_H), vg = c.getContext('2d');
  let baked = false;
  if (typeof ImageData !== 'undefined' && vg && typeof vg.putImageData === 'function') {
    try {
      const img = new ImageData(VIEW_W, VIEW_H), data = img.data;
      for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) {
        // RGB stay 0 (fresh ImageData); only the alpha channel carries the falloff.
        data[(y * VIEW_W + x) * 4 + 3] = Math.round(255 * vignetteAlphaAt(x, y, VIEW_W, VIEW_H, k));
      }
      vg.putImageData(img, 0, 0);
      baked = true;
    } catch { baked = false; }
  }
  if (!baked) {
    // Fallback for contexts without ImageData (the Node test harness, some tooling canvases):
    // a radial gradient whose radii approximate the same caps — edge midpoints (r=240 at
    // 480x270) sit at ~26% of the strength, corners (r=275) at ~89%, top/bottom at 0.
    // Guard the returned gradient too: canvas-like contexts without gradient support hand
    // back undefined instead of throwing.
    const grad = vg.createRadialGradient && vg.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.47, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.585);
    if (grad && grad.addColorStop) {
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${k})`);
      vg.fillStyle = grad;
      vg.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }
  return c;
}
export function drawVignette(g) {
  if (!ENV_OPTS.vignette) return;
  const k = direction().vignette;
  if (k <= 0) return;
  const id = `${VIEW_W}x${VIEW_H}|${k}`;
  if (!vignetteCache || vignetteCache.id !== id) vignetteCache = { id, c: bakeVignette(k) };
  g.drawImage(vignetteCache.c, 0, 0);
}

// --- terrain bake (called from the room bakes) ----------------------------------------------------
// The zone's terrain kit resolved once: a room bake draws thousands of cells, so the three
// envArt lookups and the palette must not repeat per cell. Bake loops resolve this once and
// pass it to drawTerrainCell; single calls resolve it themselves.
export function terrainKitFor(zone, dir = direction()) {
  return {
    top: envArt(`t_${zone}_top`, zone, 'front', dir),
    wall: envArt(`t_${zone}_wall`, zone, 'front', dir),
    under: envArt(`t_${zone}_under`, zone, 'front', dir),
    k: zonePalette(zone, dir).k,
  };
}
// Draws a solid cell with the zone's terrain kit. open: which sides face air (for the top, the
// underside and a 1 px outline that separates terrain from the back wall).
export function drawTerrainCell(g, zone, cc, r, open, kind = 'solid', kit = null) {
  const x = cc * TILE, y = r * TILE;
  const { top, wall, under, k } = kit || terrainKitFor(zone);
  if (!top || !wall) return false;
  let img;
  if (open.t) img = top[hash32(cc, r, 1) % top.length];
  else if (open.b && under) img = under[0];
  else img = wall[hash32(cc, r, 2) % wall.length];
  g.drawImage(img, x, y);
  if (kind === 'solid') {
    g.fillStyle = k;
    if (open.l) g.fillRect(x, y, 1, TILE);
    if (open.r) g.fillRect(x + TILE - 1, y, 1, TILE);
    if (open.b) g.fillRect(x, y + TILE - 1, TILE, 1);
  }
  return true;
}

export function zoneOfLevel(level) {
  return zoneOf(levelId(level));
}

// Bake for the base Level (Tutorial, Training Room): zone terrain, transparent air so the back
// wall and parallax show through. Returns false (caller falls back to the M3 bake) without the kit.
export function bakeBase(level) {
  if (!envActive()) return false;
  const zone = zoneOfLevel(level);
  level.canvas = makeCanvas(level.width, level.height);
  const g = level.canvas.getContext('2d');
  const kit = terrainKitFor(zone);
  const S = (c, r) => (c < 0 || c >= level.cols || r < 0) ? true : r >= level.rows ? false : level.solid[r * level.cols + c] === 1;
  for (let r = 0; r < level.rows; r++) for (let c = 0; c < level.cols; c++) {
    if (S(c, r)) {
      drawTerrainCell(g, zone, c, r, { t: !S(c, r - 1), b: r < level.rows - 1 && !S(c, r + 1), l: c > 0 && !S(c - 1, r), r: c < level.cols - 1 && !S(c + 1, r) }, 'solid', kit);
    } else if (S(c, r - 1)) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(c * TILE, r * TILE, TILE, 3);
    }
  }
  return true;
}
