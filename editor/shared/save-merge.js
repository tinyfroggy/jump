// Two editors open at once (ART-9): each saves its sections over the newest saved data, but a
// section such as `foes` or `sprites` is shared. The Art editor and the Enemy editor both hold a
// copy of `foes`, loaded when they opened; saving that whole copy would put back what the copy
// held then and drop what the other editor saved since.
//
// So a save is a three-way merge, one entry (one drawing, one enemy, one block) at a time:
//   base    what this editor last loaded or saved (the common ancestor)
//   ours    what this editor holds now
//   latest  what is saved now (maybe changed by another editor since base)
// An entry this editor did not change takes the saved one, so another editor's additions, edits
// and deletions all stay. An entry changed only here takes ours. Changed on both sides, to
// different things: ours wins (it is what the person is looking at) and the key is reported in
// `conflicts`, so the editor can say so; the other version is still in History, which keeps every
// save. Deleted here but changed there: the changed one is kept (deleting is never allowed to throw
// away someone's newer work) and reported too.
//
// Pure: no DOM, no fetch (tests/editor/save-merge.test.mjs).

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Same JSON regardless of key order.
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v).sort()) o[k] = canon(v[k]); return o; }
  return v;
}
export const sameValue = (a, b) => a === b || JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const own = (o, k) => isObj(o) && Object.hasOwn(o, k);
const cloneJson = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// R-ROOMDATA-7: a drawing/block rename is a change to names used by other sections (scenery
// pictures and tiles, foes, blocks, reskins). renameSceneryForSave records its rename map on the
// returned scenery object so a pure in-process merge (tests, a future caller) follows it without
// a separate argument; the dev server gets the same maps in the POST body and passes them
// explicitly, because JSON over HTTP loses object identity.
const SCENERY_RENAMES = new WeakMap();
export function noteSceneryRenames(scenery, renames, renamedBlocks) {
  if (isObj(scenery)) SCENERY_RENAMES.set(scenery, {
    renames: isObj(renames) ? { ...renames } : {},
    renamedBlocks: isObj(renamedBlocks) ? { ...renamedBlocks } : (renamedBlocks === undefined ? undefined : {}),
  });
  return scenery;
}
const renameValue = (map, v) => typeof v === 'string' && isObj(map) && Object.hasOwn(map, v) ? map[v] : v;

// Apply a drawing rename map (and block rename map for scenery tiles) to scenery in place.
export function applyRenamesToScenery(scenery, renames, renamedBlocks) {
  if (!isObj(scenery)) return scenery;
  const tileRenames = renamedBlocks === undefined ? renames : renamedBlocks;
  for (const sc of Object.values(scenery)) {
    if (!isObj(sc)) continue;
    if (Array.isArray(sc.items)) for (const it of sc.items) if (isObj(it)) it.art = renameValue(renames, it.art);
    if (isObj(sc.tiles)) for (const k of Object.keys(sc.tiles)) sc.tiles[k] = renameValue(tileRenames, sc.tiles[k]);
  }
  return scenery;
}

// Apply drawing/block renames to every section that references a drawing or block name, in
// place: scenery items and tiles, foes (custom enemies), blocks and reskins.
export function applyRenamesToData(data, renames, renamedBlocks) {
  if (!isObj(data)) return data;
  if (isObj(renames)) {
    if (isObj(data.foes)) for (const f of Object.values(data.foes)) if (isObj(f)) f.sprite = renameValue(renames, f.sprite);
    if (isObj(data.blocks)) for (const b of Object.values(data.blocks)) if (isObj(b)) b.art = renameValue(renames, b.art);
    if (isObj(data.reskins)) for (const k of Object.keys(data.reskins)) data.reskins[k] = renameValue(renames, data.reskins[k]);
  }
  if (isObj(data.scenery)) applyRenamesToScenery(data.scenery, renames, renamedBlocks);
  return data;
}

// One section (an object of entries). Returns { value, conflicts: [{ key, kept }] } where kept is
// 'ours' or 'theirs'.
export function mergeSection(latest, ours, base) {
  const value = {}, conflicts = [];
  const keys = [...new Set([...Object.keys(isObj(latest) ? latest : {}), ...Object.keys(isObj(ours) ? ours : {})])];
  for (const k of keys) {
    const o = own(ours, k) ? ours[k] : undefined, l = own(latest, k) ? latest[k] : undefined, b = own(base, k) ? base[k] : undefined;
    let pick;
    if (sameValue(o, b)) pick = l;              // not changed here: the saved one (or its deletion)
    else if (sameValue(l, b) || sameValue(o, l)) pick = o; // changed only here, or both the same way
    else if (o === undefined) { pick = l; conflicts.push({ key: k, kept: 'theirs' }); }
    else { pick = o; conflicts.push({ key: k, kept: 'ours' }); }
    if (pick !== undefined) value[k] = pick;
  }
  return { value, conflicts };
}

// A list section such as `doors` is a set of whole entries (a door is an atom): an entry added
// on either side is kept, an entry deleted here stays deleted unless the other side only kept
// the same unchanged entry, and entries both sides have are never duplicated. Returns the
// merged list, keeping `ours` order first and then anything only `latest` added.
function mergeList(latest, ours, base) {
  const key = x => JSON.stringify(canon(x));
  const baseSet = new Set(base.map(key)), oursSet = new Set(ours.map(key)), latestSet = new Set(latest.map(key));
  const keep = new Map();
  for (const k of new Set([...baseSet, ...oursSet, ...latestSet])) {
    const b = baseSet.has(k), o = oursSet.has(k), l = latestSet.has(k);
    keep.set(k, o === b ? l : l === b ? o : o === l ? o : o);
  }
  const out = [], seen = new Set();
  for (const x of [...ours, ...latest]) {
    const k = key(x);
    if (keep.get(k) && !seen.has(k)) { seen.add(k); out.push(x); }
  }
  return out;
}

// Every section of `ours` over `latest`. A section with no base (this editor never loaded it), or
// one that is not an object/list of entries, is saved whole, as before.
// opts.renames / opts.renamedBlocks (R-ROOMDATA-7): an Art editor save carrying drawing/block
// renames. Merged scenery is taken from `latest` (the saved data now, including another editor's
// concurrent additions and edits) and follows the renames, so a room added or edited meanwhile
// keeps its change and still points at the renamed drawings/blocks; every other merged section
// that references a renamed drawing/block follows too.
// Returns { sections, conflicts: [{ section, key, kept }] }.
export function mergeSections(latest, ours, base, opts = {}) {
  let renames = isObj(opts) && isObj(opts.renames) ? opts.renames : null;
  let renamedBlocks = isObj(opts) && opts.renamedBlocks !== undefined ? opts.renamedBlocks : undefined;
  if (!renames && renamedBlocks === undefined && isObj(ours) && isObj(ours.scenery) && SCENERY_RENAMES.has(ours.scenery)) {
    const meta = SCENERY_RENAMES.get(ours.scenery);
    renames = meta.renames;
    renamedBlocks = meta.renamedBlocks;
  }
  const hasRenames = (isObj(renames) && Object.keys(renames).length > 0)
    || (isObj(renamedBlocks) && Object.keys(renamedBlocks).length > 0);
  const sections = {}, conflicts = [];
  for (const [name, mine] of Object.entries(ours || {})) {
    if (name === 'scenery' && hasRenames) {
      const source = isObj(latest) && isObj(latest.scenery) ? latest.scenery : (isObj(mine) ? mine : {});
      sections.scenery = applyRenamesToScenery(cloneJson(source) || {}, renames, renamedBlocks);
      continue;
    }
    if (isObj(base) && Object.hasOwn(base, name) && Array.isArray(mine) && Array.isArray(base[name])) {
      const l = isObj(latest) && Array.isArray(latest[name]) ? latest[name] : [];
      sections[name] = mergeList(l, mine, base[name]);
      continue;
    }
    if (!isObj(base) || !Object.hasOwn(base, name) || !isObj(mine) || !isObj(base[name])) { sections[name] = mine; continue; }
    const r = mergeSection(isObj(latest) ? latest[name] : undefined, mine, base[name]);
    sections[name] = r.value;
    for (const c of r.conflicts) conflicts.push({ section: name, ...c });
  }
  if (!hasRenames) return { sections, conflicts };
  return { sections: applyRenamesToData(cloneJson(sections), renames || {}, renamedBlocks), conflicts };
}

// After a save: the editor's own copy, brought up to what was saved, without losing what the
// person changed while the save was on its way. sent: what was sent (the merge's base here),
// saved: what the server now has, mine: the editor's copy now. The entries changed since `sent`
// keep the person's version.
export function adoptSaved(mine, sent, saved) {
  const out = {};
  for (const [name, sec] of Object.entries(saved || {})) {
    out[name] = isObj(sec) && isObj(sent && sent[name]) && isObj(mine && mine[name])
      ? mergeSection(sec, mine[name], sent[name]).value
      : (mine && Object.hasOwn(mine, name) && !sameValue(mine[name], sent && sent[name]) ? mine[name] : sec);
  }
  return out;
}

// In plain words, for a toast.
export function conflictText(conflicts, what = { sprites: 'drawing', foes: 'enemy', blocks: 'block', reskins: 'redrawn sprite', rooms: 'room', overrides: 'changed room', scenery: 'art layers for room', doors: 'door' }) {
  if (!conflicts || !conflicts.length) return '';
  const name = c => `${what[c.section] || c.section} ${c.key}`;
  const ours = conflicts.filter(c => c.kept === 'ours'), theirs = conflicts.filter(c => c.kept === 'theirs');
  const out = [];
  if (ours.length) out.push(`${ours.map(name).join(', ')} ${ours.length > 1 ? 'were' : 'was'} also changed in another editor: this editor's version was saved. The other version is in History.`);
  if (theirs.length) out.push(`${theirs.map(name).join(', ')} ${theirs.length > 1 ? 'were' : 'was'} deleted here but changed in another editor: the changed one was kept.`);
  return out.join('\n');
}

// Bring `target` (an editor's sections, changed in place) to `next`, keeping the very same objects
// for entries that did not change, so nothing holding one of them (an open form, a draft) is
// cut off from the editor's data.
export function applyInPlace(target, next) {
  for (const [name, sec] of Object.entries(next || {})) {
    const cur = target[name];
    if (!isObj(cur) || !isObj(sec)) { target[name] = sec; continue; }
    for (const k of Object.keys(cur)) if (!Object.hasOwn(sec, k)) delete cur[k];
    for (const [k, v] of Object.entries(sec)) if (!Object.hasOwn(cur, k) || !sameValue(cur[k], v)) cur[k] = v;
  }
  return target;
}
