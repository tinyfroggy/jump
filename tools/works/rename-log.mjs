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
//   recreated) so new references to it stay on the new entry;
// - a link is bound to its target's identity, not only its name (R-ROOMDATA-14): each live target
//   carries a fingerprint of the drawing/block it was made for (Map#prints, saved as `prints` in
//   the log). A link is dropped when the target name was given to another drawing in one save
//   (deleted and drawn again, `opts.recreated`; or another drawing renamed onto it), or when the
//   target's content changed in a way no save accounts for (custom-data.js replaced out of band,
//   while the server runs or across a restart). Edits saved through the server carry the
//   fingerprint forward (`opts.continued`).
// Names that were renamed away and later reused for a new drawing are remembered too
// (Map#reused) so a stale rename of the old drawing is refused instead of moving the new one
// (R-DEVX-26).
export const RENAME_LOG_NAME = '.custom-data-renames.json';
export const DRAWING_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// A short, stable fingerprint of a drawing/block (cyrb53 over canonical JSON: key order does not
// matter, so the same entry read back from disk prints the same).
const canon = v => Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : isObj(v) ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`
    : (JSON.stringify(v) ?? 'null');
export function entryPrint(value) {
  const s = canon(value);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
// History Maps carry two hidden companions (non-enumerable, so a Map still compares by its links):
// prints (target name -> fingerprint) and reused (names renamed away, then given to a new entry).
const withExtras = (map, prints, reused) => {
  Object.defineProperty(map, 'prints', { value: prints, enumerable: false, writable: true, configurable: true });
  Object.defineProperty(map, 'reused', { value: reused, enumerable: false, writable: true, configurable: true });
  return map;
};
const printsOf = v => (v instanceof Map && v.prints instanceof Map ? v.prints : new Map());
const reusedOf = v => (v instanceof Map && v.reused instanceof Set ? v.reused : new Set());
const toSet = v => new Set(v instanceof Set ? v : Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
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
//   previous  remembered Map (flat, or a legacy raw-edge log), with its prints/reused if any
//   explicit  rename map of this save (object or Map; null when the save renamed nothing)
//   existing  the saved drawings/blocks after the save (name -> entry)
//   opts.recreated  names this save deleted and drew again (the Art editor says so): new identities
//   opts.continued  names whose entry this save edited in place, or the end of a rename this save
//                   made: the same identity, so their fingerprint moves on with them
// With no opts, any target whose entry differs from its fingerprint is a different drawing.
export function nextAliasHistory(previous, explicit, existing, opts = {}) {
  const prevRaw = toMap(previous);
  const prevPrints = printsOf(previous);
  const expRaw = toMap(explicit);
  const exp = new Map();
  for (const [from, to] of expRaw) if (from !== to) exp.set(from, to);
  const names = isObj(existing) ? existing : {};
  const recreated = toSet(opts && opts.recreated);
  const continued = toSet(opts && opts.continued);
  // Where this save's renames end: a name that is such an end without being renamed itself was
  // taken over by another drawing in this save (its old entry was deleted or renamed away first).
  // R-ROOMDATA-17: a rename onto a name ends every link to the drawing that name held before,
  // whatever its pixels: an identical copy renamed onto a freed name is still another drawing.
  // Only a rename this history already followed (an editor sending its map again) is no takeover.
  const takenOver = new Set();
  for (const from of exp.keys()) {
    const end = follow(exp, from);
    if (end != null && end !== from && follow(prevRaw, from) !== end) takenOver.add(end);
  }
  const sameIdentity = (before, after) => {
    if (recreated.has(after)) return false;
    if (continued.has(after) || !prevPrints.has(before)) return true;
    return Object.hasOwn(names, after) && entryPrint(names[after]) === prevPrints.get(before);
  };
  const candidates = new Map();
  for (const old of prevRaw.keys()) {
    if (exp.has(old)) continue;
    const before = follow(prevRaw, old);
    if (before == null) continue;
    let dest = before;
    if (exp.has(before)) dest = follow(exp, before);
    // R-ROOMDATA-14/-17: another drawing was renamed onto the name in this save (its old entry
    // was deleted or renamed away first): the links to the old drawing end here.
    else if (takenOver.has(before)) continue;
    if (dest == null || dest === old) continue;
    if (!sameIdentity(before, dest)) continue; // R-ROOMDATA-14: same name, different drawing
    candidates.set(old, dest);
  }
  for (const old of exp.keys()) {
    const dest = follow(exp, old);
    if (dest == null || dest === old || recreated.has(dest)) continue;
    candidates.set(old, dest);
  }
  const out = new Map(), prints = new Map();
  const reused = new Set([...reusedOf(previous)].filter(n => Object.hasOwn(names, n)));
  for (const old of prevRaw.keys()) if (Object.hasOwn(names, old) && !exp.has(old)) reused.add(old);
  for (const [old, dest] of candidates) {
    if (Object.hasOwn(names, old)) { reused.add(old); continue; }
    if (!Object.hasOwn(names, dest)) continue;
    out.set(old, dest);
    prints.set(dest, entryPrint(names[dest]));
  }
  return withExtras(out, prints, reused);
}

// Read a saved log ({ version: 1, drawings: {...}, blocks: {...} }) into flat, live Maps,
// ignoring malformed entries/cycles and dropping aliases whose target is absent now. When the
// saved data is unavailable (existing === null) the history is flattened but not pruned by name.
export function parseAliasLog(saved, existing = null) {
  const out = { drawings: withExtras(new Map(), new Map(), new Set()), blocks: withExtras(new Map(), new Map(), new Set()) };
  if (!isObj(saved)) return out;
  for (const label of ['drawings', 'blocks']) {
    const map = saved[label];
    if (!isObj(map)) continue;
    const raw = new Map();
    for (const [from, to] of Object.entries(map)) {
      if (DRAWING_NAME_RE.test(from) && typeof to === 'string' && DRAWING_NAME_RE.test(to)) raw.set(from, to);
    }
    const savedPrints = isObj(saved.prints) && isObj(saved.prints[label]) ? saved.prints[label] : {};
    const prints = new Map();
    for (const [n, p] of Object.entries(savedPrints)) if (DRAWING_NAME_RE.test(n) && typeof p === 'string') prints.set(n, p);
    const savedReused = isObj(saved.reused) && Array.isArray(saved.reused[label]) ? saved.reused[label] : [];
    const reused = new Set(savedReused.filter(n => typeof n === 'string' && DRAWING_NAME_RE.test(n)));
    withExtras(raw, prints, reused);
    const names = existing ? existing[label === 'drawings' ? 'sprites' : 'blocks'] : null;
    if (names && isObj(names)) {
      // R-ROOMDATA-14: a target whose saved entry no longer matches its fingerprint was replaced
      // while the server was not looking: its links are dropped, not pointed at the new drawing.
      out[label] = nextAliasHistory(raw, null, names);
    } else {
      const flat = new Map();
      for (const old of raw.keys()) {
        const dest = follow(raw, old);
        if (dest != null && dest !== old) flat.set(old, dest);
      }
      out[label] = withExtras(flat, new Map([...prints].filter(([n]) => [...flat.values()].includes(n))), reused);
    }
  }
  return out;
}

// The log file's content for a { drawings, blocks } history.
export function aliasLogJson(aliases) {
  const out = { version: 1, drawings: {}, blocks: {}, prints: { drawings: {}, blocks: {} }, reused: { drawings: [], blocks: [] } };
  for (const label of ['drawings', 'blocks']) {
    const map = aliases[label];
    for (const [from, to] of map) out[label][from] = to;
    for (const [n, p] of printsOf(map)) out.prints[label][n] = p;
    out.reused[label] = [...reusedOf(map)].sort();
  }
  return out;
}

// Whether two histories differ in anything the log stores (links, fingerprints, reused names).
export function sameAliasHistory(a, b) {
  const same = (x, y) => x.size === y.size && [...x].every(([k, v]) => y.get(k) === v);
  const ra = reusedOf(a), rb = reusedOf(b);
  return same(a, b) && same(printsOf(a), printsOf(b)) && ra.size === rb.size && [...ra].every(n => rb.has(n));
}

// Names whose drawing/block a merged save carries on as an existing identity: entries in both the
// save's base and the saved data under the same name (edited in place, not recreated), and the
// ends of the renames this save applied (explicit, or remembered links a stale save followed) to
// a base entry. A drawing renamed onto a freed name in this save is also an existing identity
// here; links that pointed at the name's previous drawing are dropped by nextAliasHistory's
// takeover rule, which checks the fingerprint and ignores this set.
export function continuedNames(baseSection, savedSection, applied, recreated) {
  const b = isObj(baseSection) ? baseSection : {}, s = isObj(savedSection) ? savedSection : {};
  const exp = new Map();
  for (const [from, to] of toMap(applied)) if (from !== to) exp.set(from, to);
  const rec = toSet(recreated);
  const out = new Set();
  for (const from of exp.keys()) {
    const end = follow(exp, from);
    if (end != null && Object.hasOwn(b, from) && Object.hasOwn(s, end) && !rec.has(end)) out.add(end);
  }
  for (const n of Object.keys(s)) if (Object.hasOwn(b, n) && !exp.has(n) && !rec.has(n)) out.add(n);
  return out;
}
