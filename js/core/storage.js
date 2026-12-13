// Storage isolation (The Unending Works build). Every write of this build lands under its own
// namespace, so saves, settings, controls, analytics and migrations of earlier builds are never
// overwritten or cleared:
//   write  k  ->  '<NS>k'                     (never the legacy key)
//   read   k  ->  '<NS>k', else legacy 'k'    (one-way seed: earlier settings carry over, read-only)
//   remove k  ->  a tombstone under '<NS>k'   (the legacy value can never resurface; legacy untouched)
// No code in this build calls localStorage.clear().
//
// The namespace defaults to 'jump-mv:'. globalThis.JUMP_STORAGE_NS (a string) overrides it before
// the first access; the Node harness sets '' so the pre-existing test expectations (which read the
// legacy key names directly) keep their meaning.
export const DEFAULT_NS = 'jump-mv:';
const TOMB = '\u0000removed';
let ns = null;

export function storageNs() {
  if (ns === null) ns = typeof globalThis.JUMP_STORAGE_NS === 'string' ? globalThis.JUMP_STORAGE_NS : DEFAULT_NS;
  return ns;
}

// Tests only: switch namespace at runtime.
export function setStorageNs(value) { ns = value; }

function store() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export function sget(key) {
  const s = store();
  if (!s) return null;
  try {
    const n = storageNs(), own = s.getItem(n + key);
    if (own === TOMB) return null;
    if (own !== null || !n) return own;
    return s.getItem(key);
  } catch { return null; }
}

export function sset(key, value) {
  const s = store();
  if (!s) return false;
  try { s.setItem(storageNs() + key, String(value)); return true; } catch { return false; }
}

export function sremove(key) {
  const s = store();
  if (!s) return;
  try {
    const n = storageNs();
    if (n) s.setItem(n + key, TOMB);
    else s.removeItem(key);
  } catch { /* storage unavailable */ }
}

// Atomic-enough write for a JSON record: serialise first (a throw leaves the old record), write a
// staging copy, then the record, then drop the staging copy. A reader that finds a parse failure in
// the record falls back to the staging copy (sgetJson).
export function ssetJson(key, value) {
  let text;
  try { text = JSON.stringify(value); } catch { return false; }
  if (!sset(`${key}~stage`, text)) return false;
  const ok = sset(key, text);
  sremove(`${key}~stage`);
  return ok;
}

export function sgetJson(key) {
  for (const k of [key, `${key}~stage`]) {
    const raw = sget(k);
    if (raw === null) continue;
    try { return JSON.parse(raw); } catch { /* try the staging copy */ }
  }
  return null;
}
