// Shared byte-budgeted LRU caches for full-room plates (R5-1).
//
// Terrain plates, scene-bake state, intake light plates and edge-shadow plates are
// all room-sized canvases. Each cache used to carry its own independent 32 MiB
// budget — four budgets, a 128 MiB ceiling, and nothing bounding the sum (a full
// tour retained ~90 MB of heap). The caches now share one global budget on top of
// their per-cache caps: 64 MiB in total. That still holds the largest room's whole
// working set (B1 terrain+state+intake ≈ 38 MiB) plus its B2/B5 neighbours, so the
// district backtracks R2-1/R3-2 fixed do not repaint, while a full tour cannot grow
// the plate caches past the global cap however the four caches interleave.
//
// Eviction is by a per-entry sequence number (set = newest, get promotes), so the
// globally oldest plate goes first across caches, a re-set key is promoted instead
// of keeping its stale position (the old Map.set trap), and the just-inserted entry
// is never the victim of its own insert. A single plate larger than every budget is
// still kept while it is the only entry — evicting it would repaint it every frame.
import { canvasBytes } from '../../core/art.js';

export const PLATE_PER_CACHE_BYTES = 32 * 1024 * 1024;
export const PLATE_GLOBAL_BUDGET_BYTES = 64 * 1024 * 1024;
export const PLATE_MAX_ENTRIES = 32;

export function makePlateBudget(globalBytes = PLATE_GLOBAL_BUDGET_BYTES) {
  return { globalBytes, bytes: 0, seq: 0, caches: new Set() };
}

export function makePlateCache(budget, perCacheBytes = PLATE_PER_CACHE_BYTES) {
  const cache = { budget, perCacheBytes, map: new Map(), sizes: new Map(), bytes: 0 };
  budget.caches.add(cache);
  return cache;
}

// The one budget every Works room-plate cache shares.
export const worksPlateBudget = makePlateBudget();

export function plateGet(cache, key) {
  const v = cache.map.get(key);
  if (v !== undefined) {
    const e = cache.sizes.get(key);
    if (e) e.seq = ++cache.budget.seq;
  }
  return v;
}

function removeEntry(cache, key) {
  const e = cache.sizes.get(key);
  if (!e) return;
  cache.map.delete(key);
  cache.sizes.delete(key);
  cache.bytes -= e.bytes;
  cache.budget.bytes -= e.bytes;
}

// The least-recently-used entry (optionally restricted to one cache), never the
// just-inserted one. Returns { cache, key } or null when nothing else exists.
function oldestEntry(budget, excludeCache, excludeKey, onlyCache = null) {
  let best = null;
  for (const cache of onlyCache ? [onlyCache] : budget.caches) {
    for (const [key, e] of cache.sizes) {
      if (cache === excludeCache && key === excludeKey) continue;
      if (!best || e.seq < best.seq) best = { cache, key, seq: e.seq };
    }
  }
  return best;
}

export function plateSet(cache, key, v) {
  const budget = cache.budget;
  if (cache.sizes.has(key)) removeEntry(cache, key);
  const bytes = canvasBytes(v);
  cache.map.set(key, v);
  cache.sizes.set(key, { bytes, seq: ++budget.seq });
  cache.bytes += bytes;
  budget.bytes += bytes;
  for (;;) {
    const cacheOver = cache.bytes > cache.perCacheBytes || cache.map.size > PLATE_MAX_ENTRIES;
    const globalOver = budget.bytes > budget.globalBytes;
    if (!cacheOver && !globalOver) break;
    const victim = (cacheOver && oldestEntry(budget, cache, key, cache))
      || (globalOver && oldestEntry(budget, cache, key));
    if (!victim) break;
    removeEntry(victim.cache, victim.key);
  }
}
