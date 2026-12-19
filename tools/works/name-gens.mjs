// Drawing and block identities for the developer editors' saves (R-ROOMDATA-16/-17/-18).
//
// The rename history (rename-log.mjs) works from names and fingerprints alone, so it cannot tell
// two drawings apart when their names were swapped, or when a copy with the very same pixels took
// over a freed name. This module gives every drawing/block name a generation number instead:
//   - a name keeps its generation while the same drawing lives there (edits in place included);
//   - it gets a new generation whenever the drawing under it changes identity: renamed away,
//     deleted, drawn again, created, or taken over by another drawing renamed onto it;
//   - a move (old name at generation g -> new name at generation h) is remembered, so an editor
//     that loaded the old name at g can follow its drawing to wherever it lives now.
// The dev server hands the generations out (GET /__dev/names), the editors send back the ones
// they loaded with every save, and the server refuses a save that touches a name whose drawing
// changed identity since, unless the moves lead it to that same drawing under a free name.
//
// Pure: no filesystem, no server. State shape (JSON-safe once serialised):
//   { counter, drawings: { gens: Map name -> gen, prints: Map name -> fingerprint,
//                          moves: Map 'name#gen' -> [to, toGen] }, blocks: { ... } }
// Moves are keyed by name and generation, so a name reused and renamed again later never
// overwrites where its earlier drawing went.
import { entryPrint } from './rename-log.mjs';

export const LABELS = ['drawings', 'blocks'];
export const SECTION_OF = { drawings: 'sprites', blocks: 'blocks' };
// Moves are only needed while an editor that loaded before them may still save; the oldest are
// dropped beyond this many per label.
export const MAX_MOVES = 400;

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const isGen = v => Number.isSafeInteger(v) && v > 0;
const moveKey = (name, gen) => `${name}#${gen}`;

function emptyLabel() { return { gens: new Map(), prints: new Map(), moves: new Map() }; }

// A fresh state for the saved data ({ sprites, blocks }). The counter starts from the clock, so a
// state rebuilt after its log was lost never hands out a generation an editor may still hold.
export function createGens(data, now = Date.now()) {
  const state = { counter: Math.max(1, Math.floor(now)) * 1000, drawings: emptyLabel(), blocks: emptyLabel() };
  return syncGens(state, data);
}
const bump = state => ++state.counter;

// Bring the state up to the saved data when it was changed outside the server's saves (a
// checkout, a merge tool, a restore, a first start): a name whose entry no longer matches its
// recorded fingerprint may hold another drawing now, so it gets a new generation, as do new and
// vanished names. Unchanged names keep theirs. Returns the same state, changed in place.
export function syncGens(state, data) {
  for (const label of LABELS) {
    const section = isObj(data) && isObj(data[SECTION_OF[label]]) ? data[SECTION_OF[label]] : {};
    const L = state[label];
    for (const [name, value] of Object.entries(section)) {
      if (!NAME_RE.test(name)) continue;
      const print = entryPrint(value);
      if (!L.gens.has(name) || L.prints.get(name) !== print) {
        L.gens.set(name, bump(state));
        L.prints.set(name, print);
      }
    }
    for (const name of [...L.prints.keys()]) {
      if (!Object.hasOwn(section, name)) { L.prints.delete(name); L.gens.set(name, bump(state)); }
    }
  }
  return state;
}

// Follow a rename map to its end (null on a cycle).
function follow(map, from) {
  let cur = from;
  const seen = new Set();
  while (Object.hasOwn(map, cur) && map[cur] !== cur) {
    if (seen.has(cur)) return null;
    seen.add(cur);
    cur = map[cur];
  }
  return cur;
}

// The state after a successful save.
//   before    the saved data before this save ({ sprites, blocks })
//   after     the saved data after it
//   renames   { drawings: {old: new}, blocks: {old: new} } this save made (the Art editor's maps)
//   recreated { drawings: [...], blocks: [...] } names deleted and drawn again in this save
// A rename moves the drawing's identity when the old name was saved before, is gone afterwards
// (or drawn again) and the new name is saved afterwards; a name taken over that way loses its old
// identity. Everything else is an edit in place (same generation), a creation or a deletion.
export function gensAfterSave(state, before, after, renames = {}, recreated = {}) {
  for (const label of LABELS) {
    const sec = SECTION_OF[label];
    const b = isObj(before) && isObj(before[sec]) ? before[sec] : {};
    const a = isObj(after) && isObj(after[sec]) ? after[sec] : {};
    const map = isObj(renames) && isObj(renames[label]) ? renames[label] : {};
    const rec = new Set(isObj(recreated) && Array.isArray(recreated[label]) ? recreated[label] : []);
    const L = state[label];
    const movedInto = new Map(); // new name -> old name whose drawing moved there
    for (const from of Object.keys(map)) {
      const to = follow(map, from);
      if (to == null || to === from || !NAME_RE.test(to)) continue;
      if (!Object.hasOwn(b, from) || !Object.hasOwn(a, to) || rec.has(to)) continue;
      if (Object.hasOwn(a, from) && !rec.has(from)) continue; // the old name still holds it
      if (!movedInto.has(to)) movedInto.set(to, from);
    }
    const oldGen = name => L.gens.get(name);
    const next = new Map(L.gens);
    for (const [to, from] of movedInto) {
      const gen = bump(state);
      next.set(to, gen);
      if (isGen(oldGen(from))) L.moves.set(moveKey(from, oldGen(from)), [to, gen]);
    }
    const movedAway = new Set(movedInto.values());
    for (const name of new Set([...Object.keys(b), ...Object.keys(a)])) {
      if (!NAME_RE.test(name) || movedInto.has(name)) continue;
      const was = Object.hasOwn(b, name), is = Object.hasOwn(a, name);
      if (was && is && !rec.has(name) && !movedAway.has(name)) continue; // edited in place
      next.set(name, bump(state)); // created, deleted, drawn again or renamed away
    }
    L.gens = next;
    L.prints = new Map(Object.entries(a).filter(([n]) => NAME_RE.test(n)).map(([n, v]) => [n, entryPrint(v)]));
    if (L.moves.size > MAX_MOVES) {
      const keep = [...L.moves].sort((x, y) => y[1][1] - x[1][1]).slice(0, MAX_MOVES);
      L.moves = new Map(keep);
    }
  }
  return state;
}

// Where the drawing an editor loaded as `name` at generation `gen` lives now: its current name,
// or null when it was deleted, drawn over, or its moves lead nowhere alive.
export function routeName(state, label, name, gen) {
  const L = state[label];
  let cur = name, g = gen;
  for (let steps = 0; steps <= L.moves.size + 1; steps++) {
    if (L.prints.has(cur) && L.gens.get(cur) === g) return cur;
    const mv = L.moves.get(moveKey(cur, g));
    if (!mv) return null;
    [cur, g] = mv;
  }
  return null;
}

// The generations an editor needs: every current name of each label.
export function currentGens(state) {
  const out = {};
  for (const label of LABELS) {
    out[label] = {};
    for (const name of state[label].prints.keys()) out[label][name] = state[label].gens.get(name);
  }
  return out;
}

// Check a save against the generations its editor loaded.
//   clientGens  { drawings: {name: gen}, blocks: {...} } as the editor loaded them
//   touched     { drawings: Set, blocks: Set } names the save edits, deletes, renames or references
//               in an entry it changed (save-merge.js touchedNames)
//   latest      the saved data now ({ sprites, blocks })
// Returns { refused: [{ label, name, why }], routes: { drawings: {old: new}, blocks: {...} } }.
// A touched name whose generation is unchanged is fine. One that changed is followed through the
// moves: if its drawing lives under another name and the loaded name is free now, the save may
// follow it (route); otherwise (deleted, drawn over, its name taken by another drawing) it is
// refused, because the merge would put the edit or reference on the wrong drawing.
export function checkSave(state, clientGens, touched, latest) {
  const refused = [], routes = { drawings: {}, blocks: {} };
  for (const label of LABELS) {
    const cg = isObj(clientGens) && isObj(clientGens[label]) ? clientGens[label] : {};
    const names = touched && touched[label] instanceof Set ? touched[label] : new Set();
    const sec = isObj(latest) && isObj(latest[SECTION_OF[label]]) ? latest[SECTION_OF[label]] : {};
    for (const name of names) {
      if (!Object.hasOwn(cg, name) || !isGen(cg[name])) continue; // unknown to the editor: new
      if (state[label].gens.get(name) === cg[name]) continue;
      const to = routeName(state, label, name, cg[name]);
      if (to && to !== name && !Object.hasOwn(sec, name)) { routes[label][name] = to; continue; }
      refused.push({ label, name, why: to ? 'taken' : (Object.hasOwn(sec, name) ? 'replaced' : 'deleted') });
    }
  }
  return { refused, routes };
}

// Serialise for the rename log file, and read it back (malformed parts are dropped).
export function gensJson(state) {
  const out = { counter: state.counter };
  for (const label of LABELS) {
    const L = state[label];
    out[label] = {
      gens: Object.fromEntries(L.gens),
      prints: Object.fromEntries(L.prints),
      moves: Object.fromEntries(L.moves),
    };
  }
  return out;
}
export function parseGens(saved) {
  if (!isObj(saved) || !isGen(saved.counter)) return null;
  const state = { counter: saved.counter, drawings: emptyLabel(), blocks: emptyLabel() };
  for (const label of LABELS) {
    const s = isObj(saved[label]) ? saved[label] : {};
    const L = state[label];
    for (const [n, g] of Object.entries(isObj(s.gens) ? s.gens : {})) if (NAME_RE.test(n) && isGen(g)) L.gens.set(n, g);
    for (const [n, p] of Object.entries(isObj(s.prints) ? s.prints : {})) if (NAME_RE.test(n) && typeof p === 'string' && L.gens.has(n)) L.prints.set(n, p);
    for (const [k, m] of Object.entries(isObj(s.moves) ? s.moves : {})) {
      const km = /^([a-z][a-z0-9_]{0,31})#(\d+)$/.exec(k);
      if (km && isGen(Number(km[2])) && Array.isArray(m) && m.length === 2 && typeof m[0] === 'string' && NAME_RE.test(m[0]) && isGen(m[1])) L.moves.set(k, [m[0], m[1]]);
    }
    for (const g of L.gens.values()) if (g > state.counter) state.counter = g;
    for (const [, g] of L.moves.values()) if (g > state.counter) state.counter = g;
  }
  return state;
}
