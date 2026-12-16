// Shared byte-budgeted LRU caches for full-room plates (R5-1).
//
// Terrain plates, scene-bake state, intake light plates and edge-shadow plates are
// all room-sized canvases. Each cache used to carry its own independent 32 MiB
// budget — four budgets, a 128 MiB ceiling, and nothing bounding the sum (a full
// tour retained ~90 MB of heap). The caches now share one global budget on top of
// their per-cache caps: 96 MiB in total. That holds the whole B1..B5 chain's
// working set (measured ~72 MiB across terrain+state+intake: B1 alone ~38 MiB,
// B2/B5 ~12 MiB each), so a chain walk and the backtrack to B1 stay cache hits
// instead of repainting B1 in the door frame (R7-1: at 64 MiB the chain itself
// evicted B1). A full tour still cannot grow the plate caches past the global
// cap however the four caches interleave.
//
// Eviction is by a per-entry sequence number (set = newest, get promotes), so the
// globally oldest plate goes first across caches, a re-set key is promoted instead
// of keeping its stale position (the old Map.set trap), and the just-inserted entry
// is never the victim of its own insert. A single plate larger than every budget is
// still kept while it is the only entry — evicting it would repaint it every frame.
// Sizes are re-measured on get (plateGet): a bake state mutated after insert — the
// Astra lazy far plate (R7-4) — must not stay accounted at its insert-time bytes.
import { canvasBytes } from '../../core/art.js';

export const PLATE_PER_CACHE_BYTES = 32 * 1024 * 1024;
export const PLATE_GLOBAL_BUDGET_BYTES = 96 * 1024 * 1024;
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

// Shallow identity fingerprint of a cached value's own fields, taken when its
// bytes are measured. plateGet compares it (a handful of entries) instead of
// re-walking the whole state every frame — a deep canvasBytes walk of a B1
// bake state (wall/span canvases plus hundreds of corner pairs) measured
// ~0.24 ms per get, several times per frame. The mutations the game actually
// performs on a cached state are top-level assignments (the Astra lazy far
// plate: st.far = st.farPaint()), which change a field's identity and trigger
// one full re-measure; nested in-place edits are not a pattern any bake uses.
function fingerprint(v) {
  return v && typeof v === 'object' ? new Map(Object.entries(v)) : null;
}
function fingerprintStale(v, fp) {
  if (!fp) return false;
  const entries = Object.entries(v);
  if (entries.length !== fp.size) return true;
  for (const [k, val] of entries) if (!fp.has(k) || fp.get(k) !== val) return true;
  return false;
}

export function plateGet(cache, key) {
  const v = cache.map.get(key);
  if (v !== undefined) {
    const e = cache.sizes.get(key);
    if (e) {
      e.seq = ++cache.budget.seq;
      // A cached state can grow after insert (R7-4, see fingerprint above):
      // re-measure when its fingerprint changed, adjust both totals and evict
      // the oldest other plate if the grown entry busts a budget — otherwise
      // the shared cap under-reports retained canvases by one far plate per
      // lazily-painted state.
      if (fingerprintStale(v, e.fp)) {
        e.fp = fingerprint(v);
        const now = canvasBytes(v);
        if (now !== e.bytes) {
          const delta = now - e.bytes;
          e.bytes = now;
          cache.bytes += delta;
          cache.budget.bytes += delta;
          enforceBudgets(cache, key);
        }
      }
    }
  }
  return v;
}

// Drop an entry (subtracting its bytes): a plate patched in place for a new
// grid signature is removed under its old key and re-set under the new one, so
// its bytes are counted exactly once (R7-2).
export function plateRemove(cache, key) {
  removeEntry(cache, key);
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

// Evict oldest-first (never excludeKey's own entry) until this cache and the
// shared global budget are back within their caps; a lone entry over every cap
// is kept, as evicting it would repaint it every frame.
function enforceBudgets(cache, excludeKey) {
  const budget = cache.budget;
  for (;;) {
    const cacheOver = cache.bytes > cache.perCacheBytes || cache.map.size > PLATE_MAX_ENTRIES;
    const globalOver = budget.bytes > budget.globalBytes;
    if (!cacheOver && !globalOver) break;
    const victim = (cacheOver && oldestEntry(budget, cache, excludeKey, cache))
      || (globalOver && oldestEntry(budget, cache, excludeKey));
    if (!victim) break;
    removeEntry(victim.cache, victim.key);
  }
}

export function plateSet(cache, key, v) {
  const budget = cache.budget;
  if (cache.sizes.has(key)) removeEntry(cache, key);
  const bytes = canvasBytes(v);
  cache.map.set(key, v);
  cache.sizes.set(key, { bytes, seq: ++budget.seq, fp: fingerprint(v) });
  cache.bytes += bytes;
  budget.bytes += bytes;
  enforceBudgets(cache, key);
}
