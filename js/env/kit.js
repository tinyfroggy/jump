// Bakes the indexed environment sprites (window.SPRITES_ENV) into canvases, recoloured per zone
// and art direction. Planes:
//   'front' full palette (terrain, front-plane floor details)
//   'back'  pushed back toward the zone fog colour (back-wall props, structures)
//   'deep'  pushed further back (large background structures)
// Fixed-palette UI sprites are baked once with their own colours.
import { makeCanvas, canvasBytes } from '../core/art.js';
import { direction, zonePalette, hexToRgb, rgbToHex } from './direction.js';
import { worksLayer, worksPlates } from './works.js';
import { ZONES } from './zones.js';

// Reuse indexed plate, masonry and carved tile silhouettes with each district's own ramp.
const WORKS_TILES = { intake: 'bellows', vertebrae: 'gate', registry: 'spire' };

const PLANE_MIX = { front: 0, mid: 0.22, back: 0.42, deep: 0.62 };
// Byte-budgeted LRU (R5-1): the cache keyspace is finite (directions x zones x
// planes x keys) but large — warming every combination retained 77 MB of canvases
// with nothing ever evicted. Hits promote their entry; inserts evict the oldest
// until the total is back under the budget. A direction switch still clears the
// whole cache (js/main.js), so in normal play this only bounds a long session that
// touches many zones/planes. One entry larger than the budget is kept while alone.
export const KIT_BUDGET_BYTES = 32 * 1024 * 1024;
const cache = new Map();
const cacheSizes = new Map();
let cacheBytes = 0;
function cacheGet(id) {
  if (!cache.has(id)) return undefined;
  const frames = cache.get(id);
  cache.delete(id); cache.set(id, frames); // promote: most-recently-used goes last
  return frames;
}
function cachePut(id, frames) {
  let n = 0;
  if (frames) for (const c of frames) n += canvasBytes(c);
  if (cache.has(id)) { cache.delete(id); cacheBytes -= cacheSizes.get(id) || 0; }
  cache.set(id, frames);
  cacheSizes.set(id, n);
  cacheBytes += n;
  while (cacheBytes > KIT_BUDGET_BYTES && cache.size > 1) {
    const oldest = cache.keys().next().value;
    if (oldest === id) break;
    cache.delete(oldest);
    cacheBytes -= cacheSizes.get(oldest) || 0;
    cacheSizes.delete(oldest);
  }
}

const src = () => (typeof window !== 'undefined' && window.SPRITES_ENV) || {};

function mix(hex, toward, k) {
  const a = hexToRgb(hex), b = hexToRgb(toward);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * k));
}

function colorsFor(zone, plane, dir) {
  const pal = zonePalette(zone, dir), fog = ZONES[zone].fogTint, k = PLANE_MIX[plane] || 0;
  const out = { '.': null };
  pal.ramp.forEach((c, i) => { out[String(i)] = mix(c, fog, k); });
  for (const s of ['a', 'b', 'c', 'd', 'k']) out[s] = mix(pal[s], fog, k);
  // Emissives keep more of their strength in the back planes (they are light sources).
  for (const s of ['e', 'f']) out[s] = mix(pal[s], fog, k * 0.35);
  return out;
}

// Opaque #rrggbb colours as [r, g, b], or null when any colour has another form.
function rgbTable(colors) {
  const out = {};
  for (const [k, v] of Object.entries(colors)) {
    if (v === null || v === undefined) continue;
    if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return null;
    out[k] = [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  }
  return out;
}

// One canvas per frame. The fast path writes the pixels in a single putImageData (the same
// pixels as one fillRect per pixel, several times quicker on room entry); other colour forms,
// or a context without ImageData (the Node test stub), use fillRect.
function bake(def, colors) {
  const table = rgbTable(colors);
  return def.frames.map(rows => {
    const c = makeCanvas(def.w, def.h), g = c.getContext('2d');
    const img = table && typeof g.createImageData === 'function' ? g.createImageData(def.w, def.h) : null;
    if (img && img.data && img.data.length === def.w * def.h * 4) {
      const d = img.data;
      for (let y = 0; y < def.h; y++) {
        const row = rows[y];
        for (let x = 0; x < def.w; x++) {
          const col = table[row[x]];
          if (!col) continue;
          const i = (y * def.w + x) * 4;
          d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    }
    for (let y = 0; y < def.h; y++) {
      const row = rows[y];
      for (let x = 0; x < def.w; x++) {
        const col = colors[row[x]];
        if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      }
    }
    return c;
  });
}

// Frames (canvases) of an environment sprite for a zone and plane. null if the sprite is missing.
export function envArt(key, zone, plane = 'front', dir = direction()) {
  const id = `${dir.id}|${zone}|${plane}|${key}`;
  const hit = cacheGet(id);
  if (hit !== undefined) return hit;
  const tiles = WORKS_TILES[zone];
  const def = src()[tiles ? key.replace(`t_${zone}_`, `t_${tiles}_`) : key];
  let frames = null;
  if (tiles && (key === `p_${zone}_far` || key === `p_${zone}_mid`)) {
    frames = [worksLayer(zone, key.endsWith('_far') ? 'far' : 'mid', zonePalette(zone, dir), makeCanvas)];
  } else if ((zone === 'intake' || zone === 'registry') && key === `t_${zone}_wall`) {
    frames = worksPlates(zone, zonePalette(zone, dir), makeCanvas);
  } else if (def && !def.palette) frames = bake(def, colorsFor(zone, plane, dir));
  cachePut(id, frames);
  return frames;
}

// Fixed-palette UI sprite frames.
export function uiArt(key) {
  const id = `ui|${key}`;
  const hit = cacheGet(id);
  if (hit !== undefined) return hit;
  const def = src()[key];
  const frames = def && def.palette ? bake(def, def.palette) : null;
  cachePut(id, frames);
  return frames;
}

export function hasEnvArt() {
  return Object.keys(src()).length > 0;
}

export function clearKitCache() {
  cache.clear();
  cacheSizes.clear();
  cacheBytes = 0;
}
