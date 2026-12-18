// Shared reload drafts for the editors (V2-coverage-1): unsaved work kept in this
// browser only (localStorage), so a reload with auto-save off — or inside auto-save's
// quiet seconds, or after the server died — loses nothing. This generalises the Rooms
// draft (RUX-7, editor/rooms/rooms.js — same rules there, kept on its own key/format):
//
//   - while the editor is dirty, a debounced draft of its sections is written;
//   - the draft records the snapshot of the saved data it was taken against, and is
//     adopted at boot ONLY when the freshly loaded saved data still snapshots exactly
//     the same (a save landing meanwhile wins; the stale draft is discarded);
//   - any successful save clears the draft;
//   - storage failures warn once in plain words and never break the editor.
//
// Pure snapshot/adopt rules plus a tiny storage wrapper (injectable for tests). Editors
// own what goes in `sections`/`extra` and what adoption means for their state.

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Same JSON regardless of key order (like save-merge.js's canon).
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v).sort()) o[k] = canon(v[k]); return o; }
  return v;
}
// A stable snapshot string of `data` restricted to `sections` (missing = empty): equal
// iff the picked sections are equal as JSON. Editors keep the snapshot taken at load (and
// refresh it after every successful save) to judge draft freshness.
export function snapshotOf(data, sections) {
  const picked = {};
  for (const s of sections) picked[s] = isObj(data) && data[s] !== undefined ? data[s] : {};
  return JSON.stringify(canon(picked));
}

// A draft may be adopted only when it was taken against exactly the saved data now
// loaded (the Rooms draftAdoptable rule, editor/rooms/undo-logic.js).
export function draftAdoptable(draft, currentSnapshot) {
  return !!draft && typeof draft === 'object' && !Array.isArray(draft)
    && typeof draft.savedSnapshot === 'string' && draft.savedSnapshot === currentSnapshot
    && !!draft.sections && typeof draft.sections === 'object' && !Array.isArray(draft.sections);
}

const defaultStorage = () => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

// One editor's draft slot. `schedule(makePayload)` debounces (700 ms like Rooms):
// makePayload runs at write time, so it always captures the newest work; returning
// null/undefined writes nothing. `adopt(currentSnapshot)` returns the draft when it is
// still adoptable and clears it when it is stale or malformed.
export function createDraftStore(key, { storage = undefined, delay = 700, onFail = null, now = () => Date.now() } = {}) {
  const store = storage === undefined ? defaultStorage() : storage;
  let timer = 0, failNoted = false;
  const noteFail = () => {
    if (failNoted) return;
    failNoted = true;
    if (onFail) { try { onFail(); } catch { /* the warning must never break the editor */ } }
  };
  const api = {
    key,
    write(payload) {
      if (!payload || typeof payload !== 'object') return false;
      try {
        if (!store) throw new Error('localStorage unavailable');
        store.setItem(key, JSON.stringify({ v: 1, ts: now(), ...payload }));
        return true;
      } catch { noteFail(); return false; }
    },
    schedule(makePayload) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = 0;
        let payload = null;
        try { payload = makePayload(); } catch { payload = null; }
        if (payload) api.write(payload);
      }, delay);
    },
    clear() {
      clearTimeout(timer);
      timer = 0;
      try { if (store) store.removeItem(key); } catch { /* private window */ }
    },
    read() {
      try {
        const raw = store ? store.getItem(key) : null;
        return raw ? JSON.parse(raw) : null;
      } catch { return null; }
    },
    adopt(currentSnapshot) {
      const draft = api.read();
      if (!draft) return null;
      if (!draftAdoptable(draft, currentSnapshot)) { api.clear(); return null; }
      return draft;
    },
  };
  return api;
}
