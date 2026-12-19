// JUMP room editor: per-room undo, pure (no DOM), so tests drive it exactly as rooms.js does
// (tests/editor/room-undo.test.mjs). The pattern mirrors editor/art/art-history.js (begin /
// commit), scoped to one room at a time.
//
// A gesture works in two steps:
//   begin(roomId, label)  before it changes anything: remember the room's parts now
//   commit()              after it: if any part really changed, that is one undo step for that
//                         room (and its redo is gone); if nothing changed (a click on a tile
//                         that is already right, selecting a picture, a drag that ends where
//                         it started), nothing is kept and redo survives (RUX-4).
// `capture(roomId)` returns the room's parts as plain values:
//   { map: [rows], sc: <scenery|null>, room: <room record or override|null>, doors: [[a,b,o]] }
// `room` excludes the map (the `map` part owns it) and `doors` holds only the doors touching
// this room. `apply(roomId, parts, changed, fromParts)` writes back only the parts in
// `changed` (`fromParts` holds the values the step was taken from, for the door rule), so an
// undo step restores exactly what its gesture changed: undoing a paint never touches doors
// another room gained in the meantime, and undoing a door drag never repaints tiles (RUX-1/2).
// When a step does restore doors, restoreDoorsStep re-resolves them by identity.
//
// Because other rooms move on in between, a step can stop making sense. `check(roomId, parts,
// changed, redo)` may refuse it with a plain reason: nothing is changed, the step stays, and
// undo/redo returns { refused: reason }. `apply` returns true when it had to adjust what it
// wrote (a door that no longer fits); the opposite step then records what really changed, so it
// puts exactly that back (V6-rooms-1).
//
// Held keys and sliders: begin() while a gesture on the same room is already pending keeps the
// earliest capture, so a burst of arrow-key repeats (RUX-5) or a slider drag is one step;
// commit() ends the burst. abort() puts the pending capture back (Esc mid-drag, RUX-9).

import { draftMatches } from '../shared/draft.js';

const canonical = v => (Array.isArray(v)
  ? v.map(canonical)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]))
    : v);

export const encodePart = v => (v === undefined ? 'null' : JSON.stringify(canonical(v)));
export const decodePart = s => (s === null || s === undefined ? null : JSON.parse(s));

const encodeParts = parts => Object.fromEntries(Object.keys(parts || {}).map(k => [k, encodePart(parts[k])]));

// The parts whose encoded value differs between two captures.
export function diffParts(before, after) {
  const a = encodeParts(before), b = encodeParts(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]);
}

const doorClone = d => JSON.parse(JSON.stringify(d));
const pairKey = d => [d[0], d[1]].sort().join('\u0000');

// One room's doors taken from the state a gesture left (`afterDoors`) back to the state
// before it (`beforeDoors`), inside the global list, without touching other rooms' doors.
// The gesture's own changes are undone — a door it added goes, a door it dragged returns to
// its old place/size, a door it removed comes back — while doors other rooms added or changed
// since the gesture are kept (they are in neither list, or changed to a third value on a pair
// the gesture never touched). Doors are matched by exact value first, then by room pair.
export function restoreDoorsStep(currentDoors, beforeDoors, afterDoors, roomId) {
  const cur = (currentDoors || []).map(doorClone);
  const before = (beforeDoors || []).map(doorClone);
  const after = (afterDoors || []).map(doorClone);
  const touching = d => d[0] === roomId || d[1] === roomId;
  const beforeUsed = new Array(before.length).fill(false);
  const afterUsed = new Array(after.length).fill(false);
  const findIn = (list, used, d, byPair) => list.findIndex((x, i) => !used[i] && touching(x)
    && (byPair ? pairKey(x) === pairKey(d) : encodePart(x) === encodePart(d)));
  const out = [];
  for (const d of cur) {
    if (!touching(d)) { out.push(d); continue; }
    const biExact = findIn(before, beforeUsed, d, false);
    if (biExact >= 0) { beforeUsed[biExact] = true; out.push(doorClone(d)); continue; }
    const biPair = findIn(before, beforeUsed, d, true);
    const aiPair = findIn(after, afterUsed, d, true);
    if (biPair >= 0 && aiPair >= 0) { // the gesture changed this door: put the old one back
      beforeUsed[biPair] = true; afterUsed[aiPair] = true; out.push(doorClone(before[biPair])); continue;
    }
    const aiExact = findIn(after, afterUsed, d, false);
    if (aiExact >= 0) { afterUsed[aiExact] = true; continue; } // the gesture added it: it goes
    if (biPair >= 0) { beforeUsed[biPair] = true; out.push(d); continue; } // another room's version: keep
    if (aiPair >= 0) { afterUsed[aiPair] = true; continue; } // added by the gesture, changed since: it goes
    out.push(d); // added by another room since: keep it
  }
  // Doors the gesture itself removed come back — counted by exact value, since two doors
  // between the same pair are told apart only by their options. A door the gesture KEPT
  // (present in `after` just as in `before`) is never re-added here: if it is gone now,
  // another room's later undo removed it, and resurrecting it would break the cooperative
  // undo-all invariant (V1-ROOMS-UNDO-3). Only a net removal by this gesture (more copies
  // in `before` than in `after`) is restored.
  const beforeCount = new Map(), afterCount = new Map(), resultCount = new Map();
  for (const b of before) if (touching(b)) beforeCount.set(encodePart(b), (beforeCount.get(encodePart(b)) || 0) + 1);
  for (const a of after) if (touching(a)) afterCount.set(encodePart(a), (afterCount.get(encodePart(a)) || 0) + 1);
  for (const d of out) if (touching(d)) resultCount.set(encodePart(d), (resultCount.get(encodePart(d)) || 0) + 1);
  before.forEach((b, i) => {
    if (beforeUsed[i] || !touching(b)) return;
    const k = encodePart(b);
    const netRemoved = (beforeCount.get(k) || 0) > (afterCount.get(k) || 0);
    if (netRemoved && (resultCount.get(k) || 0) < (beforeCount.get(k) || 0)) {
      resultCount.set(k, (resultCount.get(k) || 0) + 1);
      out.push(doorClone(b));
    }
  });
  return out;
}

// Restoring a door snapshot with no gesture context (after = before): additions since the
// snapshot are kept and drags revert, but a door deleted since the snapshot is NOT brought
// back — with no gesture to say who removed it, resurrecting it could undo another room's
// later work (V1-ROOMS-UNDO-3). Used only as a fallback; real steps always carry fromParts.
export const scopedDoorRestore = (currentDoors, snapshotDoors, roomId) =>
  restoreDoorsStep(currentDoors, snapshotDoors, snapshotDoors, roomId);

// Drop references to rooms that no longer exist from a restored record/door list
// (defence in depth for V1-ROOMS-UNDO-1): arrival spots keyed by a gone room and a `like`
// naming one are removed; doors naming one are dropped. `exists(id)` decides.
export function scrubRoomRefs(rec, exists) {
  if (!rec || typeof rec !== 'object') return rec;
  if (rec.entries && typeof rec.entries === 'object' && !Array.isArray(rec.entries)) {
    for (const k of Object.keys(rec.entries)) if (!exists(k)) delete rec.entries[k];
  }
  if (typeof rec.like === 'string' && !exists(rec.like)) delete rec.like;
  return rec;
}
export function scrubDoors(doors, exists) {
  return (doors || []).filter(d => Array.isArray(d) && exists(d[0]) && exists(d[1]));
}
// A scenery record borrowed from a room by id (likeWall): gone room, gone borrowing.
export function scrubSceneryRefs(sc, exists) {
  if (sc && typeof sc === 'object' && typeof sc.likeWall === 'string' && !exists(sc.likeWall)) delete sc.likeWall;
  return sc;
}

const cloneEntries = (list, limit) => list.slice(-Math.max(0, limit)).map(e => ({
  label: e.label,
  parts: { ...e.parts },
  fromParts: e.fromParts ? { ...e.fromParts } : undefined,
  changed: [...e.changed],
}));

// A reload draft (RUX-7) may be adopted only when it was taken against exactly the saved
// data now loaded: if the saved snapshot moved on (a save landed meanwhile), the draft is
// stale and the newest saved data wins.
export function draftAdoptable(draft, currentSnapshot) {
  return !!draft && typeof draft === 'object' && !Array.isArray(draft)
    && draftMatches(draft, currentSnapshot)
    && !!draft.sections && typeof draft.sections === 'object' && !Array.isArray(draft.sections);
}

export function createRoomHistory({ capture, apply, check = null, cap = 400, onDrop = null } = {}) {
  const stacks = new Map(); // roomId -> { undo: [], redo: [] }
  let pending = null;       // { id, label, before: { part: encoded } }
  const stackOf = id => {
    let st = stacks.get(id);
    if (!st) stacks.set(id, st = { undo: [], redo: [] });
    return st;
  };
  const api = {
    // Start a gesture on `id`. A gesture already pending on another room is committed first;
    // one pending on the same room keeps its earliest capture (a held-key burst is one step).
    begin(id, label = 'edit') {
      if (!id || !capture) return;
      if (pending && pending.id !== id) api.commit();
      // A different kind of gesture on the same room ends the pending one first (typing a
      // sign, then painting, is two steps) — the same kind keeps its earliest capture.
      if (pending && label && pending.label !== 'edit' && label !== pending.label) api.commit();
      if (!pending) pending = { id, label, before: encodeParts(capture(id)) };
      else if (label && pending.label === 'edit') pending.label = label;
    },
    get pendingId() { return pending ? pending.id : null; },
    // End the gesture: one undo step if a part really changed. Returns whether it did.
    commit(label) {
      if (!pending) return false;
      const p = pending;
      pending = null;
      const now = encodeParts(capture(p.id));
      const changed = Object.keys(p.before).filter(k => p.before[k] !== now[k]);
      if (!changed.length) return false;
      const parts = {}, fromParts = {};
      for (const k of changed) { parts[k] = p.before[k]; fromParts[k] = now[k]; }
      const st = stackOf(p.id);
      st.undo.push({ label: label || p.label, parts, fromParts, changed });
      while (st.undo.length > cap) { st.undo.shift(); if (onDrop) onDrop(p.id); }
      st.redo.length = 0;
      return true;
    },
    // Forget the pending gesture (nothing is restored).
    cancel() { pending = null; },
    // Put the pending gesture's capture back (Esc cancels a drag): only the parts that
    // actually moved are written, so an untouched room is not rewritten at all.
    abort() {
      if (!pending) return false;
      const p = pending;
      pending = null;
      const now = capture(p.id);
      const changed = Object.keys(p.before).filter(k => p.before[k] !== encodePart(now[k]));
      if (!changed.length) return true;
      const parts = {}, fromParts = {};
      for (const k of changed) { parts[k] = decodePart(p.before[k]); fromParts[k] = now[k]; }
      if (apply) apply(p.id, parts, changed, fromParts);
      return true;
    },
    // Undo (redo = false) or redo the newest step of `id`. Returns the step's label, null when
    // there was nothing to undo or redo, or { refused } when `check` said no.
    step(id, redo = false) {
      api.commit();
      const st = stacks.get(id);
      if (!st) return null;
      const from = redo ? st.redo : st.undo, to = redo ? st.undo : st.redo;
      if (!from.length) return null;
      const entry = from[from.length - 1];
      const now = encodeParts(capture(id));
      const parts = {}, fromParts = {}, back = {};
      for (const k of entry.changed) {
        parts[k] = decodePart(entry.parts[k]);
        fromParts[k] = entry.fromParts ? decodePart(entry.fromParts[k]) : decodePart(now[k]);
        back[k] = now[k];
      }
      const why = check && check(id, parts, entry.changed, redo);
      if (why) return { refused: why };
      from.pop();
      let other = { label: entry.label, parts: back, fromParts: entry.parts, changed: entry.changed };
      if (apply && apply(id, parts, entry.changed, fromParts) === true) {
        const after = encodeParts(capture(id));
        const changed = Object.keys(after).filter(k => after[k] !== now[k]);
        const pick = from => Object.fromEntries(changed.map(k => [k, from[k]]));
        other = changed.length ? { label: entry.label, parts: pick(now), fromParts: pick(after), changed } : null;
      }
      if (other) to.push(other);
      return entry.label;
    },
    undo: id => api.step(id, false),
    redo: id => api.step(id, true),
    depth(id) {
      const st = stacks.get(id);
      return {
        undo: st ? st.undo.length : 0,
        redo: st ? st.redo.length : 0,
        undoLabel: st && st.undo.length ? st.undo[st.undo.length - 1].label : null,
        redoLabel: st && st.redo.length ? st.redo[st.redo.length - 1].label : null,
      };
    },
    forget(id) {
      if (pending && pending.id === id) pending = null;
      stacks.delete(id);
    },
    // The stacks as plain JSON (newest `limit` steps per room), for keeping undo across a
    // page reload (RUX-7): entries are { label, parts, fromParts, changed } with encoded
    // parts, all JSON-safe. importStacks puts them back; junk entries are skipped.
    exportStacks(limit = 50) {
      const out = {};
      for (const [id, st] of stacks) {
        out[id] = {
          undo: cloneEntries(st.undo, limit),
          redo: cloneEntries(st.redo, limit),
        };
      }
      return out;
    },
    importStacks(obj) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
      let n = 0;
      for (const [id, st] of Object.entries(obj)) {
        if (!st || typeof st !== 'object') continue;
        const clean = list => (Array.isArray(list) ? list.filter(e => e && typeof e === 'object' && e.parts && typeof e.parts === 'object' && Array.isArray(e.changed)).map(e => ({
          label: String(e.label || 'edit'),
          parts: { ...e.parts },
          fromParts: e.fromParts && typeof e.fromParts === 'object' ? { ...e.fromParts } : {},
          changed: [...e.changed],
        })) : []);
        const undo = clean(st.undo), redo = clean(st.redo);
        stacks.set(id, { undo, redo });
        n++;
      }
      return n;
    },
    // A room renamed: its stacks follow under the new id (any pending gesture is committed
    // first, under the old id). Steps taken before the rename keep working: their room and
    // scenery parts hold no id, and their door parts mention the old id, which
    // restoreDoorsStep can never match against the renamed doors — so a pre-rename door
    // step simply leaves the renamed door alone instead of resurrecting the old id.
    rename(from, to) {
      if (from === to) return;
      if (pending) api.commit();
      if (stacks.has(from)) { stacks.set(to, stacks.get(from)); stacks.delete(from); }
    },
    // Drop every other room's history whose encoded steps reference `id` (in their room or
    // door parts): after `id` is deleted or renamed away, undoing one of those steps would
    // resurrect a reference to a room that no longer exists under that name and block every
    // save (V1-ROOMS-UNDO-1). Returns the room ids cleared, for a plain toast.
    forgetReferencing(id, except = null) {
      const needle = `"${id}"`;
      const cleared = [];
      for (const [roomId, st] of [...stacks]) {
        if (roomId === except) continue;
        const hit = [st.undo, st.redo].some(list => list.some(e => ['room', 'doors', 'sc'].some(k => typeof e.parts?.[k] === 'string' && e.parts[k].includes(needle))));
        if (hit) {
          if (pending && pending.id === roomId) pending = null;
          stacks.delete(roomId);
          cleared.push(roomId);
        }
      }
      return cleared;
    },
    clear() { pending = null; stacks.clear(); },
  };
  return api;
}
