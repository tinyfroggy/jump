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

// A read that says what happened: 'present' (value), 'absent' (never written), 'tombstone'
// (explicitly removed under the namespace) or 'unavailable' (storage threw or is missing).
// Callers that must never mistake "could not read" for "nothing there" (the Works save) use
// this; sget keeps the old null-for-everything-else contract.
export function sgetState(key) {
  const s = store();
  if (!s) return { status: 'unavailable', value: null };
  try {
    const n = storageNs(), own = s.getItem(n + key);
    if (own === TOMB) return { status: 'tombstone', value: null };
    if (own !== null || !n) return own === null ? { status: 'absent', value: null } : { status: 'present', value: own };
    const legacy = s.getItem(key);
    return legacy === null ? { status: 'absent', value: null } : { status: 'present', value: legacy };
  } catch { return { status: 'unavailable', value: null }; }
}

export function sget(key) {
  const st = sgetState(key);
  return st.status === 'present' ? st.value : null;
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
  // Only drop the staging copy once the main record is known-good: if the main write died
  // part-way, the stage copy is the complete new record and must survive for recovery.
  if (ok) sremove(`${key}~stage`);
  return ok;
}

// Reads a JSON record with an optional acceptance test (a parsed value the test rejects — or
// that does not parse — falls through to the staging copy). A tombstoned main record is
// definitive: the stage copy of a removed record never resurrects it. Status is 'ok',
// 'absent', 'invalid' (present but unusable everywhere) or 'unavailable' (a read threw and
// nothing usable was found).
export function sgetJsonState(key, accept = null) {
  let unavailable = false, invalid = false;
  for (const [i, k] of [key, `${key}~stage`].entries()) {
    const st = sgetState(k);
    if (st.status === 'unavailable') { unavailable = true; continue; }
    if (st.status === 'tombstone') {
      if (i === 0) return { status: 'absent', value: null };
      continue;
    }
    if (st.status === 'absent') continue;
    let v;
    try { v = JSON.parse(st.value); } catch { invalid = true; continue; }
    let ok = true;
    if (accept) { try { ok = !!accept(v); } catch { ok = false; } }
    if (!ok) { invalid = true; continue; }
    return { status: 'ok', value: v };
  }
  if (unavailable) return { status: 'unavailable', value: null };
  if (invalid) return { status: 'invalid', value: null };
  return { status: 'absent', value: null };
}

export function sgetJson(key, accept = null) {
  return sgetJsonState(key, accept).value;
}
