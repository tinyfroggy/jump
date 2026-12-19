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
//   - a draft written while a save is on its way also records a short mark of what was
//     sent: if that save lands after the page is gone, the draft still matches the saved
//     data and the edits typed after the send are not lost (V5-persistence-5);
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

// A short mark of a snapshot (its length and two FNV-1a hashes): enough to recognise the
// data a save sent without storing a second copy of it in the draft.
export function snapshotMark(snapshot) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < snapshot.length; i++) {
    const c = snapshot.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b);
  }
  return `${snapshot.length}:${(a >>> 0).toString(16)}:${(b >>> 0).toString(16)}`;
}
// The saves on their way while a draft is written: an editor calls sent() as it sends,
// landed(mark) when that save is answered with success, and adds marks() to each draft.
export function createSentMarks(max = 4) {
  let list = [];
  return {
    sent(snapshot) {
      const mark = snapshotMark(snapshot);
      list = [...list, mark].slice(-max);
      return mark;
    },
    // The server applies saves in the order sent, so this answer covers the ones before it.
    // A mark already gone (two saves of the same data) says nothing about the later ones.
    landed(mark) { const i = list.indexOf(mark); if (i >= 0) list = list.slice(i + 1); },
    clear() { list = []; },
    marks: () => (list.length ? { sentMarks: [...list] } : {}),
  };
}

// The saved data a draft was written against: the data loaded then, or the data of a save
// that was still on its way.
export function draftMatches(draft, currentSnapshot) {
  if (typeof draft.savedSnapshot !== 'string') return false;
  return draft.savedSnapshot === currentSnapshot
    || (Array.isArray(draft.sentMarks) && typeof currentSnapshot === 'string' && draft.sentMarks.includes(snapshotMark(currentSnapshot)));
}

// A draft may be adopted only when it was taken against exactly the saved data now
// loaded (the Rooms draftAdoptable rule, editor/rooms/undo-logic.js).
export function draftAdoptable(draft, currentSnapshot) {
  return !!draft && typeof draft === 'object' && !Array.isArray(draft)
    && draftMatches(draft, currentSnapshot)
    && !!draft.sections && typeof draft.sections === 'object' && !Array.isArray(draft.sections);
}

const defaultStorage = () => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

// One editor's draft slot. `schedule(makePayload)` debounces (700 ms like Rooms):
// makePayload runs at write time, so it always captures the newest work; returning
// null/undefined writes nothing. `adopt(currentSnapshot?)` returns the draft when it is
// still adoptable and clears it when it is stale or malformed (no argument = the store's
// own saved marker, below).
//
// The saved marker (V3-PER-1): the store owns `savedSnapshot` — the snapshot of the saved
// sections as last known saved. It is set by init(data) at boot, captured at send time by
// beginSave(data), and advanced ONLY by markSaved(sent) to that sent snapshot (the Rooms
// `sentSnapshot` pattern). It must never be recomputed from live data after a save
// resolves: live data may already hold edits made during the flight, and keying the next
// draft to them makes that draft unadoptable at the next reload (its anchor can never
// match the freshly loaded saved data) — the edit then vanishes silently.
export function createDraftStore(key, { storage = undefined, delay = 700, onFail = null, now = () => Date.now(), sections = [] } = {}) {
  const store = storage === undefined ? defaultStorage() : storage;
  let timer = 0, failNoted = false;
  let current = null, pendingSent = null;
  const inFlight = createSentMarks();
  const answered = () => { if (pendingSent !== null) inFlight.landed(snapshotMark(pendingSent)); pendingSent = null; };
  const noteFail = () => {
    if (failNoted) return;
    failNoted = true;
    if (onFail) { try { onFail(); } catch { /* the warning must never break the editor */ } }
  };
  const api = {
    key,
    get savedSnapshot() { return current; },
    // Boot/load: the marker is the snapshot of the data just loaded.
    init(data) { current = snapshotOf(data, sections); pendingSent = null; inFlight.clear(); return current; },
    // At send time (just before the saver clones its sections): capture what this save
    // will contain. Returns the sent snapshot for markSaved.
    beginSave(data) { pendingSent = snapshotOf(data, sections); inFlight.sent(pendingSent); return pendingSent; },
    // After a successful save: advance the marker to the SENT snapshot (or the pending
    // one from beginSave) — never to a recomputation over live data.
    markSaved(sent) {
      current = sent !== undefined ? sent : pendingSent;
      if (typeof current === 'string') inFlight.landed(snapshotMark(current));
      pendingSent = null;
      return current;
    },
    // V4-PER-1: advance the marker to the snapshot of the ADOPTED SAVED sections (the
    // saver's base / the server's merged sections the editor adopted on ack), not merely
    // to what was sent: when another writer's entries merged in during the flight, sent
    // and saved differ, and a marker left at sent can never match the next reload's
    // loaded snapshot — every later draft would be silently discarded. `savedData` is an
    // object carrying the store's sections as saved (e.g. saver.base); fall back to the
    // sent snapshot when it is unavailable. Never compute this from live editor data.
    markSavedTo(savedData, fallbackSent) {
      if (savedData) current = snapshotOf(savedData, sections);
      else if (fallbackSent !== undefined && fallbackSent !== null) current = fallbackSent;
      else if (pendingSent) current = pendingSent;
      if (typeof fallbackSent === 'string') inFlight.landed(snapshotMark(fallbackSent));
      else answered();
      pendingSent = null;
      return current;
    },
    write(payload) {
      if (!payload || typeof payload !== 'object') return false;
      try {
        if (!store) throw new Error('localStorage unavailable');
        store.setItem(key, JSON.stringify({ v: 1, ts: now(), ...payload, ...inFlight.marks() }));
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
    // V2-beginner-5: write NOW (cancel any pending debounce). Creation paths call this so
    // a brand-new drawing/enemy/boss/room is durable the moment it appears on screen —
    // closing the window a moment later (even a crash with no unload event) cannot lose it.
    flush(makePayload) {
      clearTimeout(timer);
      timer = 0;
      let payload = null;
      try { payload = makePayload(); } catch { payload = null; }
      return payload ? api.write(payload) : false;
    },
    // Flush on unload while dirty: even a change made inside the debounce window is kept
    // when the user closes the tab and accepts the Leave prompt. Returns an unregister fn.
    guardUnload(isDirty, makePayload, target = undefined) {
      const t = target !== undefined ? target : (typeof globalThis !== 'undefined' ? globalThis : null);
      if (!t || typeof t.addEventListener !== 'function') return () => {};
      const fn = () => { try { if (isDirty()) api.flush(makePayload); } catch { /* best effort */ } };
      t.addEventListener('beforeunload', fn);
      return () => { try { t.removeEventListener('beforeunload', fn); } catch { /* best effort */ } };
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
      if (!draftAdoptable(draft, currentSnapshot !== undefined ? currentSnapshot : current)) { api.clear(); return null; }
      return draft;
    },
  };
  return api;
}
