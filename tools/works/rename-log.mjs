// Durable rename history for the developer editors (R-ROOMDATA-7/-11/-12/-13, R-ART-14/-16/-18).
// The dev server remembers drawing/block renames so a stale Room/Art save that still names an
// old drawing follows it to where that drawing lives now, even after a restart or in a copied
// JUMP_WORK folder. Pure helpers: no filesystem, no server (tools/serve.mjs uses them and
// tests/editor/rename-log-history.test.mjs tests them directly).
//
// The history is a set of flat `old -> live name` links:
// - a chain A -> B -> C is flattened to A -> C (and B -> C), so reusing the intermediate name B
//   for a new drawing can never capture a stale reference naming A;
// - a link is dropped when its target is no longer a saved drawing/block (a deleted renamed
//   drawing kills its aliases; a later unrelated drawing reusing that name is never captured);
// - a link is dropped when its source name is a current drawing/block again (the freed name was
//   recreated) so new references to it stay on the new entry.
export const RENAME_LOG_NAME = '.custom-data-renames.json';
export const DRAWING_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const toMap = v => {
  const map = new Map();
  if (v instanceof Map) {
    for (const [from, to] of v) if (typeof from === 'string' && typeof to === 'string') map.set(from, to);
  } else if (isObj(v)) {
    for (const [from, to] of Object.entries(v)) if (typeof to === 'string') map.set(from, to);
  }
  return map;
};
// Follow a rename map to its end; a cycle has no live destination.
function follow(map, value) {
  let cur = value;
  const seen = new Set();
  while (map.has(cur)) {
    if (seen.has(cur)) return null;
    seen.add(cur);
    cur = map.get(cur);
  }
  return cur;
}

// The current name for a stale name, or null when the name is current itself, is unknown, or its
// chain does not land on an existing name.
export function aliasTarget(map, name, existing) {
  if (!map.has(name) || Object.hasOwn(existing, name)) return null;
  let cur = name;
  const seen = new Set();
  while (map.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    cur = map.get(cur);
    if (Object.hasOwn(existing, cur)) return cur === name ? null : cur;
  }
  return null;
}
export function resolvedAliases(aliasMap, existing) {
  const out = {};
  for (const old of aliasMap.keys()) {
    const to = aliasTarget(aliasMap, old, existing);
    if (to) out[old] = to;
  }
  return out;
}

// Combine remembered aliases with the explicit rename maps of the current save. Aliases whose
// target the explicit map renames onward follow that chain; an explicit entry for the same old
// name replaces the remembered one. Kept for the server's merge options (pure).
export function composeRenames(aliasMap, explicitMap) {
  const exp = isObj(explicitMap) ? explicitMap : {};
  const expMap = new Map();
  for (const [from, to] of Object.entries(exp)) if (typeof to === 'string' && to !== from) expMap.set(from, to);
  const out = {};
  for (const [old, to] of toMap(aliasMap)) {
    if (Object.hasOwn(exp, old)) continue;
    let dest = follow(expMap, to);
    if (dest && dest !== old) out[old] = dest;
  }
  for (const key of Object.keys(exp)) if (typeof exp[key] === 'string') out[key] = exp[key];
  return out;
}

// The next flat history after a successful save.
//   previous  remembered Map (flat, or a legacy raw-edge log)
//   explicit  rename map of this save (object or Map; null when the save renamed nothing)
//   existing  the saved drawing/block names after the save
export function nextAliasHistory(previous, explicit, existing) {
  const prevRaw = toMap(previous);
  const expRaw = toMap(explicit);
  const exp = new Map();
  for (const [from, to] of expRaw) if (from !== to) exp.set(from, to);
  const names = isObj(existing) ? existing : {};
  const candidates = new Map();
  for (const old of prevRaw.keys()) {
    if (exp.has(old)) continue;
    let dest = follow(prevRaw, old);
    if (dest == null) continue;
    dest = follow(exp, dest);
    if (dest == null || dest === old) continue;
    candidates.set(old, dest);
  }
  for (const old of exp.keys()) {
    const dest = follow(exp, old);
    if (dest == null || dest === old) continue;
    candidates.set(old, dest);
  }
  const out = new Map();
  for (const [old, dest] of candidates) {
    if (Object.hasOwn(names, dest) && !Object.hasOwn(names, old)) out.set(old, dest);
  }
  return out;
}

// Read a saved log ({ version: 1, drawings: {...}, blocks: {...} }) into flat, live Maps,
// ignoring malformed entries/cycles and dropping aliases whose target is absent now. When the
// saved data is unavailable (existing === null) the history is flattened but not pruned by name.
export function parseAliasLog(saved, existing = null) {
  const out = { drawings: new Map(), blocks: new Map() };
  if (!isObj(saved)) return out;
  for (const label of ['drawings', 'blocks']) {
    const map = saved[label];
    if (!isObj(map)) continue;
    const raw = new Map();
    for (const [from, to] of Object.entries(map)) {
      if (DRAWING_NAME_RE.test(from) && typeof to === 'string' && DRAWING_NAME_RE.test(to)) raw.set(from, to);
    }
    const names = existing ? existing[label === 'drawings' ? 'sprites' : 'blocks'] : null;
    if (names && isObj(names)) {
      out[label] = nextAliasHistory(raw, null, names);
    } else {
      const flat = new Map();
      for (const old of raw.keys()) {
        const dest = follow(raw, old);
        if (dest != null && dest !== old) flat.set(old, dest);
      }
      out[label] = flat;
    }
  }
  return out;
}
