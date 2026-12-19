// The Art editor's undo and redo, pure (no DOM), so the tests drive it exactly as art.js does
// (tests/editor/art-history.test.mjs).
//
// Each drawing has its own undo and redo stacks. An action works in two steps:
//   begin(main, names)  before it changes anything: remember how the drawings `names` look now
//                       (main, the drawing open, is always one of them)
//   commit()            after it: if any of them really changed, that is one undo step on main's
//                       stack (and main's redo is gone); if nothing changed, nothing is kept and
//                       redo survives (ART-3: a click that paints the colour already there, a
//                       "move left" on the first frame, a shade on a transparent pixel).
// One step may hold several drawings (ART-1: a colour changed in one hero pose changes it in the
// others, and "One palette for all" rewrites every pose): undo and redo put all of them back.
//
// The drawings are read and written through the caller: read(name) is the drawing's JSON text
// (null when there is no such drawing), write(name, json) puts it back (null deletes it).

// Size estimate for the byte budget: the __seq stamp (wave 5) is bookkeeping, not drawing
// bytes, and a number's .length would poison the sum with NaN.
const sizeOf = rec => Object.entries(rec).reduce((a, [k, v]) => a + (k === '__seq' ? 0 : (typeof v === 'string' ? v.length : 4)), 0);

export function createHistory({ read, write, maxBytes = 24e6 } = {}) {
  const stacks = Object.create(null);
  let pending = null; // { main, before: { name: json } }
  // Global step order (wave 4, V2-coverage-5; redesigned wave 5, V3-content-2): per-drawing
  // stacks alone cannot answer "undo the last thing that happened" after a delete switches the
  // open drawing. Every commit (and every step, which pushes the inverse record) stamps its
  // record with the next sequence number and appends { main, seq } to `order`. stepLatest
  // SEARCHES that log from the newest end for the newest record actually live on top of the
  // requested direction's stack -- it never pops entries of the other direction (the wave-4
  // version popped them and permanently lost redo/undo steps after one stray press). The seq
  // also rides ON the record as __seq (a drawing can never be named __seq: names start with a
  // letter), so the stacks themselves carry the order through the reload draft's JSON
  // round-trip (V3-content-3); step() ignores the key because read('__seq') is always null.
  let seq = 0;
  const seqOf = new WeakMap();
  const order = [];
  const recSeq = rec => {
    const s = seqOf.get(rec);
    if (s != null) return s;
    return rec && Number.isInteger(rec.__seq) ? rec.__seq : null;
  };
  const stamp = (main, rec) => {
    const s = ++seq;
    seqOf.set(rec, s);
    try { rec.__seq = s; } catch { /* a frozen record keeps only the WeakMap stamp */ }
    order.push({ main, seq: s });
  };
  const stack = main => stacks[main] || (stacks[main] = { undo: [], redo: [] });
  // Keep the newest steps while they fit in maxBytes, and always the newest one.
  function trim(list) {
    let total = 0, keep = list.length;
    for (let i = list.length - 1; i >= 0; i--) {
      total += sizeOf(list[i]);
      if (total > maxBytes && i < list.length - 1) break;
      keep = i;
    }
    if (keep > 0) list.splice(0, keep);
  }
  const api = {
    // Start an action on `main`, which may also change `others`. An action already begun on the
    // same drawing grows to the new names (each keeps its earliest look); one begun on another
    // drawing is committed first.
    begin(main, others = []) {
      if (main == null) return;
      if (pending && pending.main !== main) api.commit();
      if (!pending) pending = { main, before: {} };
      for (const n of [main, ...others]) if (!(n in pending.before)) pending.before[n] = read(n);
    },
    get pending() { return !!pending; },
    // End the action: one undo step if something changed. Returns whether it did.
    commit() {
      if (!pending) return false;
      const { main, before } = pending;
      pending = null;
      const changedNames = Object.keys(before).filter(n => read(n) !== before[n]);
      if (!changedNames.length) return false;
      const rec = {};
      for (const n of Object.keys(before)) rec[n] = before[n];
      const st = stack(main);
      st.undo.push(rec); trim(st.undo);
      // A new edit truncates the redo future GLOBALLY (wave 5 reference-model semantics):
      // redoing an older undone edit of another drawing after this edit would replay it out
      // of chronological order. Per-drawing stacks keep their undo history; only redo dies.
      for (const s of Object.values(stacks)) s.redo.length = 0;
      stamp(main, rec);
      return true;
    },
    // Forget an action begun but not wanted (nothing is restored).
    cancel() { pending = null; },
    // Undo (redo = false) or redo the newest step of `main`. Returns the names it put back, or
    // null when there was nothing to undo or redo.
    step(main, redo = false) {
      api.commit();
      const st = stacks[main];
      if (!st) return null;
      const from = redo ? st.redo : st.undo, to = redo ? st.undo : st.redo;
      if (!from.length) return null;
      // Another drawing in the step that was deleted since stays deleted: undo in this drawing
      // must never bring back a drawing removed on purpose.
      const rec = from.pop(), names = Object.keys(rec).filter(n => n === main || read(n) !== null), back = {};
      for (const n of names) back[n] = read(n);
      to.push(back);
      stamp(main, back);
      for (const n of names) write(n, rec[n]);
      return names;
    },
    // Undo (redo = false) or redo the newest step across ALL drawings, whichever drawing it
    // belonged to: after a delete switches the open drawing, Ctrl+Z still undoes the delete
    // (restoring the deleted drawing, the step's own main) instead of an older edit elsewhere.
    // Returns the names it put back, or null when neither direction has a step left.
    stepLatest(redo = false) {
      api.commit();
      const key = redo ? 'redo' : 'undo';
      // Compact occasionally: entries whose record is no longer in any stack can never match
      // again, and a long session's log would otherwise grow without bound.
      if (order.length > 8192) {
        const live = new Set();
        for (const st of Object.values(stacks)) for (const list of [st.undo, st.redo]) for (const rec of list) {
          const s = recSeq(rec);
          if (s != null) live.add(s);
        }
        for (let i = order.length - 1; i >= 0; i--) if (!live.has(order[i].seq)) order.splice(i, 1);
      }
      // Newest live record of the requested direction. Entries are only ever appended (by
      // stamp) and read here -- never popped -- so a stray press at either end (nothing to
      // undo/redo) cannot unregister steps of the other direction (V3-content-2).
      for (let i = order.length - 1; i >= 0; i--) {
        const top = order[i];
        const st = stacks[top.main], list = st && st[key];
        if (list && list.length && recSeq(list[list.length - 1]) === top.seq) return api.step(top.main, redo);
      }
      // Fallback for stacks restored without an order (a draft taken before adoptStacks, or
      // assigned straight onto .stacks): the newest record by its __seq stamp. Bumping the
      // counter past every restored seq keeps later stamps collision-free.
      let best = null;
      for (const main of Object.keys(stacks)) {
        const list = stacks[main] && stacks[main][key];
        if (!list || !list.length) continue;
        const s = recSeq(list[list.length - 1]);
        if (s != null && (!best || s > best.seq)) best = { main, seq: s };
      }
      if (!best) return null;
      if (best.seq > seq) seq = best.seq;
      return api.step(best.main, redo);
    },
    // Adopt stacks round-tripped through JSON (the reload draft): assigns each record its
    // stamped seq back into the WeakMap, rebuilds the global order from those seqs, and
    // resumes the counter above them -- so restored history is fully undoable/redoable
    // through stepLatest, exactly as the draft toast promises (V3-content-3). Records from a
    // pre-seq draft (no __seq) get fresh seqs in per-drawing list order: per-drawing undo
    // order is preserved, cross-drawing order is approximated for that one legacy draft.
    adoptStacks(saved) {
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
      const entries = [];
      let maxSeq = 0;
      for (const [main, st] of Object.entries(saved)) {
        if (!st || !Array.isArray(st.undo) || !Array.isArray(st.redo)) continue;
        stacks[main] = { undo: st.undo.slice(), redo: st.redo.slice() };
        for (const list of [st.undo, st.redo]) for (const rec of list) {
          if (rec && Number.isInteger(rec.__seq)) maxSeq = Math.max(maxSeq, rec.__seq);
        }
      }
      for (const main of Object.keys(stacks)) {
        for (const list of [stacks[main].undo, stacks[main].redo]) for (const rec of list) {
          if (!rec || typeof rec !== 'object') continue;
          if (!Number.isInteger(rec.__seq)) { rec.__seq = ++maxSeq; }
          seqOf.set(rec, rec.__seq);
          entries.push({ main, seq: rec.__seq });
        }
      }
      entries.sort((a, b) => a.seq - b.seq);
      order.length = 0;
      order.push(...entries);
      if (maxSeq > seq) seq = maxSeq;
      return true;
    },
    undo: main => api.step(main, false),
    redo: main => api.step(main, true),
    depth(main) { const st = stacks[main]; return { undo: st ? st.undo.length : 0, redo: st ? st.redo.length : 0 }; },
    // The per-drawing stacks: own entries only (a drawing may be called "constructor").
    stacks,
    // A drawing deleted: its own steps go with it, so a new drawing later given the same name
    // never undoes into the old one.
    forget(main) {
      if (pending && pending.main === main) pending = null;
      delete stacks[main];
    },
    // A drawing renamed: its stacks follow, and so do the names inside every step that held it.
    rename(from, to) {
      if (from === to) return;
      if (pending) api.commit();
      for (const o of order) if (o.main === from) o.main = to;
      if (stacks[from]) { stacks[to] = stacks[from]; delete stacks[from]; }
      for (const st of Object.values(stacks)) for (const list of [st.undo, st.redo]) for (const rec of list)
        if (Object.hasOwn(rec, from)) { rec[to] = rec[from]; delete rec[from]; }
    },
  };
  return api;
}
