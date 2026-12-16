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

// Keys whose tombstone write failed in this session (quota): the removal is remembered
// in memory so the legacy value cannot resurface on the next read here. A later
// successful write (sset) or tombstone (sremove) clears the entry. A sessionStorage
// marker (S6-7) carries the same memory across a same-tab reload: the in-memory set
// dies with the page, but the tab's sessionStorage does not, so a legacy seed the
// player already tried to delete stays deleted here. (A brand-new tab under a still
// full quota can still resurrect it — under a genuinely full storage nothing can be
// written to shadow it — but the run that failed to clear already warned.)
const failedTombstones = new Set();
function sessStore() {
  try { return globalThis.sessionStorage || null; } catch { return null; }
}
const tombMarker = logical => `${storageNs()}${logical}~tombstone-failed`;
function markTombstoneFailed(logical) {
  failedTombstones.add(logical);
  try { sessStore()?.setItem(tombMarker(logical), '1'); } catch { /* best effort */ }
}
function clearTombstoneFailed(logical) {
  failedTombstones.delete(logical);
  try { sessStore()?.removeItem(tombMarker(logical)); } catch { /* best effort */ }
}
function hasTombMarker(logical) {
  const s = sessStore();
  if (!s) return false;
  try { return s.getItem(tombMarker(logical)) !== null; } catch { return false; }
}

// The state of one physical storage slot, with no legacy fall-through. A present
// value always wins over an in-memory failed tombstone (the write landed somehow).
function slotState(slot) {
  const s = store();
  if (!s) return { status: 'unavailable', value: null };
  let v;
  try { v = s.getItem(slot.physical); } catch { return { status: 'unavailable', value: null }; }
  if (v === TOMB) return { status: 'tombstone', value: null };
  if (v !== null) {
    if (!slot.legacy) failedTombstones.delete(slot.logical);
    return { status: 'present', value: v };
  }
  if (!slot.legacy && (failedTombstones.has(slot.logical) || hasTombMarker(slot.logical))) return { status: 'tombstone', value: null };
  return { status: 'absent', value: null };
}

// The slots a JSON record may live in, newest build first: namespaced main, namespaced
// stage, then the legacy seed (main, then stage). With no namespace (Node harness) the
// bare main and stage are the only slots, as before.
function jsonSlots(key) {
  const n = storageNs();
  if (!n) return [
    { physical: key, logical: key, legacy: false },
    { physical: `${key}~stage`, logical: `${key}~stage`, legacy: false },
  ];
  return [
    { physical: n + key, logical: key, legacy: false },
    { physical: `${n}${key}~stage`, logical: `${key}~stage`, legacy: false },
    { physical: key, logical: key, legacy: true },
    { physical: `${key}~stage`, logical: `${key}~stage`, legacy: true },
  ];
}

// A read that says what happened: 'present' (value), 'absent' (never written), 'tombstone'
// (explicitly removed under the namespace) or 'unavailable' (storage threw or is missing).
// Callers that must never mistake "could not read" for "nothing there" (the Works save) use
// this; sget keeps the old null-for-everything-else contract.
export function sgetState(key) {
  const slots = jsonSlots(key);
  const own = slotState(slots[0]);
  if (own.status !== 'absent' || slots.length < 3) return own;
  return slotState(slots[2]); // no namespaced main: the legacy seed (read-only)
}

export function sget(key) {
  const st = sgetState(key);
  return st.status === 'present' ? st.value : null;
}

export function sset(key, value) {
  const s = store();
  if (!s) return false;
  try { s.setItem(storageNs() + key, String(value)); clearTombstoneFailed(key); return true; } catch { return false; }
}

// Removes a record. Returns whether the removal is known to hold: under a namespace
// that means the tombstone landed — if quota refused it, the namespaced slot is freed
// and the (tiny) tombstone retried once, and if that still fails the removal is
// remembered in memory (failedTombstones) so the legacy value cannot resurface here.
export function sremove(key) {
  const s = store();
  if (!s) { markTombstoneFailed(key); return false; }
  const n = storageNs();
  if (!n) {
    try { s.removeItem(key); clearTombstoneFailed(key); return true; } catch { markTombstoneFailed(key); return false; }
  }
  try { s.setItem(n + key, TOMB); clearTombstoneFailed(key); return true; } catch { /* retry below */ }
  try { s.removeItem(n + key); } catch { /* storage unavailable */ }
  try { s.setItem(n + key, TOMB); clearTombstoneFailed(key); return true; } catch { markTombstoneFailed(key); return false; }
}

// A token identifying the main slot's current state (present raw text, tombstone,
// absent or unavailable). A writer that captured the token at load can pass it to
// ssetJson to refuse overwriting a record another tab changed underneath it: the
// check is re-read at write time, so it also catches writes from a closing tab. The
// stage slot is deliberately not part of the token: a failed write from this writer
// leaves its own stage copy behind, and that must not block its own retry.
export function storageToken(key) {
  const st = slotState(jsonSlots(key)[0]);
  return `${st.status}:${st.value ?? ''}`;
}

// Per-slot write sequences (S7-3): every ssetJson write takes the next number for its key and
// records it beside the slot it lands in ('<key>~seq' for main, '<key>~stage~seq' for the stage
// copy). A reader can then tell a complete newer staged copy (a write interrupted or faulted
// after the stage copy landed) from a stale stage leftover (an older write whose stage removal
// failed), which the record text alone cannot. Sequence writes are best-effort: quota may refuse
// them, degrading to the long-standing main-first precedence below, never losing the record.
const seqOf = slotKey => { const v = sget(slotKey); const n = v === null ? NaN : Number(v); return Number.isInteger(n) && n >= 0 ? n : null; };
const seqMainKey = key => `${key}~seq`;
const seqStageKey = key => `${key}~stage~seq`;
function nextSeq(key) {
  // The counter is its own key, never the main slot's sequence: the main sequence may only
  // advance once the main record itself has landed, or an interrupted write would tie with
  // its own staged copy and the recovery compare above could not tell them apart.
  const counterKey = `${key}~seq~next`;
  const cur = seqOf(counterKey);
  const seq = (cur === null ? 0 : cur) + 1;
  sset(counterKey, String(seq)); // best effort: the in-memory value still orders this write's slots
  return seq;
}

// Atomic-enough write for a JSON record: serialise first (a throw leaves the old record), write a
// staging copy, then the record, then drop the staging copy. A reader that finds a parse failure in
// the record falls back to the staging copy (sgetJson). When storage cannot fit two copies the
// staging write fails first; then the main record is written directly — a non-atomic write beats
// no write at all. The symmetric window (the stage copy fits, stage + main together do not, but
// the main record alone does) falls back the same way: drop the stage copy and retry the main
// write directly, restoring the stage copy if that also fails so a torn main record can still
// be recovered from it. expectedToken (see storageToken) refuses the write entirely when the
// main record moved since the caller loaded it.
export function ssetJson(key, value, expectedToken = undefined) {
  let text;
  try { text = JSON.stringify(value); } catch { return false; }
  // The token is re-checked immediately before every main-slot write, not only at entry:
  // the stage write and the quota-retry in between are storage round-trips during which
  // another tab can land a newer main record (S5-1), and that newer record must not be
  // overwritten by this now-stale writer. Two exemptions, both safe:
  //  - an 'unavailable:' expected token never matches (S6-2/B6-3): it proves nothing
  //    about the slot, so a guarded write must refuse rather than write blind.
  //  - a main slot holding a torn proper prefix of the stage copy (S6-3): that is this
  //    writer's own (or a crashed writer's) incomplete write, never a complete newer
  //    record — a complete JSON text cannot be a proper prefix of another complete one.
  const tornMainOfStage = () => {
    const slots = jsonSlots(key);
    const m = slotState(slots[0]);
    if (m.status !== 'present' || !m.value) return false;
    const stg = slotState(slots[1]);
    return stg.status === 'present' && stg.value.length > m.value.length && stg.value.startsWith(m.value);
  };
  const tokenOk = () => {
    if (expectedToken === undefined) return true;
    if (String(expectedToken).startsWith('unavailable:')) return false;
    return storageToken(key) === expectedToken || tornMainOfStage();
  };
  if (!tokenOk()) return false;
  const seq = nextSeq(key);
  const dropStage = () => { sremove(`${key}~stage`); sremove(seqStageKey(key)); };
  if (sset(`${key}~stage`, text)) {
    sset(seqStageKey(key), String(seq)); // after the record: a crash before this only loses recovery, never orders a stale copy first
    if (!tokenOk()) { dropStage(); return false; }
    let ok = sset(key, text);
    // Only drop the staging copy once the main record is known-good: if the main write died
    // part-way, the stage copy is the complete new record and must survive for recovery.
    if (ok) { sset(seqMainKey(key), String(seq)); dropStage(); return true; }
    // Check before freeing the stage copy (S6-3): if the main write just tore, the main
    // slot is a prefix of the stage text — our own torn write, not another tab's record —
    // and the retry (or the stage restore below) must still be allowed to recover it.
    const retryOk = tokenOk();
    dropStage(); // free the quota the stage copy holds, then retry main alone
    if (!retryOk) return false;
    ok = sset(key, text);
    if (ok) { sset(seqMainKey(key), String(seq)); return true; }
    sset(`${key}~stage`, text); sset(seqStageKey(key), String(seq)); // best effort: restore the complete copy for torn-main recovery
    return false;
  }
  if (!tokenOk()) return false;
  const ok = sset(key, text);
  if (ok) { sset(seqMainKey(key), String(seq)); dropStage(); } // clear any partial stage copy; best effort
  else { sset(`${key}~stage`, text); sset(seqStageKey(key), String(seq)); } // best effort (S5-5): a torn direct write may have shrunk
  // the main slot enough for the complete copy to fit in stage, where the reader recovers it.
  return ok;
}

// Reads a JSON record with an optional acceptance test (a parsed value the test rejects — or
// that does not parse — falls through to the staging copy). A tombstoned main record is
// definitive: the stage copy of a removed record never resurrects it. One exception to
// main-before-stage order (S7-3): a complete staged copy whose write sequence is higher
// than main's is a newer write that was interrupted after staging, so it is recovered
// instead of rolling back to the older main record (same record version only). Status is
// 'ok', 'absent', 'invalid' (present but unusable everywhere) or 'unavailable' (a read
// threw and nothing usable was found).
export function sgetJsonState(key, accept = null) {
  let unavailable = false, invalid = false, sawOwn = false;
  const slots = jsonSlots(key);
  const parseSlot = slot => {
    const st = slotState(slot);
    if (st.status !== 'present') return null;
    let v;
    try { v = JSON.parse(st.value); } catch { return null; }
    if (accept) { try { if (!accept(v)) return null; } catch { return null; } }
    return v;
  };
  for (const [i, slot] of slots.entries()) {
    // The legacy slots are a one-time upgrade seed, not a permanent fallback: once any
    // namespaced slot has been seen (a present or torn main record, a stage copy or its
    // tombstone, or an unreadable slot), the namespaced build has written here, and a
    // corrupt or deleted namespaced record must not silently roll back to the seed.
    const legacy = slots.length > 2 && i >= 2;
    if (legacy && sawOwn) break;
    const st = slotState(slot);
    if (!legacy && st.status !== 'absent') sawOwn = true;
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
    if (i === 0 && slots.length > 1) {
      const ms = seqOf(seqMainKey(key)), ss = seqOf(seqStageKey(key));
      if (ms !== null && ss !== null && ss > ms) {
        const staged = parseSlot(slots[1]);
        const ver = x => (x && typeof x === 'object' ? x.v : undefined);
        if (staged !== null && ver(staged) === ver(v)) return { status: 'ok', value: staged };
      }
    }
    return { status: 'ok', value: v };
  }
  if (unavailable) return { status: 'unavailable', value: null };
  if (invalid) return { status: 'invalid', value: null };
  return { status: 'absent', value: null };
}

export function sgetJson(key, accept = null) {
  return sgetJsonState(key, accept).value;
}
