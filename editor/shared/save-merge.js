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

// The name generations an editor may safely adopt from a save it did not make through its own
// saver (V1-backdrops-3: the Room editor's cut-piece save): starting from the editor's current
// generations, a generation from the save only lands for a name whose entry here is exactly
// what was saved, so a drawing another editor replaced meanwhile (this editor still holds the
// old pixels) never gains the new generation by the back door. Returns the merged generations
// object ({ drawings, blocks } name -> gen); inputs untouched.
export function adoptHeldGens(current, incoming, held, saved) {
  if (!isObj(incoming)) return current;
  const out = cloneJson(current) || {};
  for (const [label, sec] of [['drawings', 'sprites'], ['blocks', 'blocks']]) {
    const rg = incoming[label], rs = isObj(saved) ? saved[sec] : null, hs = isObj(held) ? held[sec] : null;
    if (!isObj(rg) || !isObj(rs) || !isObj(hs)) continue;
    out[label] = out[label] || {};
    for (const [name, g] of Object.entries(rg))
      if (Object.hasOwn(hs, name) && Object.hasOwn(rs, name) && sameValue(hs[name], rs[name])) out[label][name] = g;
  }
  return out;
}
const own = (o, k) => isObj(o) && Object.hasOwn(o, k);
const cloneJson = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// R-ROOMDATA-7: a drawing/block rename is a change to names used by other sections (scenery
// pictures and tiles, foes, blocks, reskins). The Art editor sends its rename maps with the save;
// mergeSections gets them as opts.renames / opts.renamedBlocks.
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

// R-ROOMDATA-16/-18: the drawing and block names a save touches. A name counts when the save edits,
// adds or deletes its drawing/block, renames it or draws it again, or when an entry the save changed
// (a room's scenery, an enemy, a block, a reskin) names it. Entries the save left as they were in
// its base take the saved version anyway, so their names do not count. Returns
// { drawings: Set, blocks: Set }; the dev server checks these against the generations the editor
// loaded (tools/works/name-gens.mjs).
export function touchedNames(ours, base, { renames = null, renamedBlocks = null, recreated = null } = {}) {
  const drawings = new Set(), blocks = new Set();
  const draw = v => { if (typeof v === 'string' && v) drawings.add(v); };
  const block = v => { if (typeof v === 'string' && v) blocks.add(v); };
  const sec = (side, name) => (isObj(side) && isObj(side[name]) ? side[name] : null);
  const changed = (name, fn) => {
    const o = sec(ours, name);
    if (!o) return;
    const b = sec(base, name);
    for (const [k, v] of Object.entries(o)) if (!b || !Object.hasOwn(b, k) || !sameValue(v, b[k])) fn(k, v);
    if (b) for (const k of Object.keys(b)) if (!Object.hasOwn(o, k)) fn(k, undefined);
  };
  changed('sprites', k => draw(k));
  changed('blocks', (k, v) => { block(k); if (isObj(v)) draw(v.art); });
  changed('foes', (k, v) => { if (isObj(v)) draw(v.sprite); });
  changed('reskins', (k, v) => draw(v));
  // Scenery item by item and tile by tile: the Art editor's rename rewrites a room's scenery from
  // the newest saved data, and only the items and tiles that differ from base are this save's.
  const baseScenery = sec(base, 'scenery') || {};
  changed('scenery', (k, v) => {
    if (!isObj(v)) return;
    const bv = isObj(baseScenery[k]) ? baseScenery[k] : {};
    const left = new Map();
    for (const it of Array.isArray(bv.items) ? bv.items : []) { const key = JSON.stringify(canon(it)); left.set(key, (left.get(key) || 0) + 1); }
    if (Array.isArray(v.items)) for (const it of v.items) {
      const key = JSON.stringify(canon(it)), n = left.get(key) || 0;
      if (n > 0) left.set(key, n - 1); else if (isObj(it)) draw(it.art);
    }
    const bt = isObj(bv.tiles) ? bv.tiles : {};
    if (isObj(v.tiles)) for (const [t, name] of Object.entries(v.tiles)) if (bt[t] !== name) block(name);
  });
  if (isObj(renames)) for (const k of Object.keys(renames)) if (renames[k] !== k) draw(k);
  if (isObj(renamedBlocks)) for (const k of Object.keys(renamedBlocks)) if (renamedBlocks[k] !== k) block(k);
  if (Array.isArray(recreated)) for (const n of recreated) { draw(n); }
  return { drawings, blocks };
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

// Flatten a rename map to old -> final new, dropping identity entries (a rename-back leaves
// `old: old` in the Art editor's pending map). Own-property lookups only: a drawing may be named
// "constructor" (E6-4).
function flattenRenameMap(map) {
  const out = {};
  if (!isObj(map)) return out;
  for (const key of Object.keys(map)) {
    let cur = map[key];
    if (typeof cur !== 'string' || cur === key) continue;
    const seen = new Set([key]);
    let cycle = false;
    while (Object.hasOwn(map, cur) && typeof map[cur] === 'string' && map[cur] !== cur) {
      if (seen.has(cur)) { cycle = true; break; }
      seen.add(cur);
      cur = map[cur];
    }
    if (cycle) continue;
    if (cur !== key) out[key] = cur;
  }
  return out;
}

const ownEntry = (side, section, key) => isObj(side) && isObj(side[section]) && Object.hasOwn(side[section], key);

// Rename `old` keys to `new` on one side of the merge. A side that already has the new key keeps
// an old-named entry: that old name was deliberately reused for a new drawing/block (R-ROOMDATA-8,
// R-DEVX-19). A client side that introduces an old name absent from its base is also creating a
// new entry, not carrying the stale pre-rename copy.
function moveRenamedKeys(sectionObj, map, role, baseSection) {
  if (!isObj(sectionObj)) return;
  for (const old of Object.keys(map)) {
    if (!Object.hasOwn(sectionObj, old)) continue;
    const to = map[old];
    if (old === to || Object.hasOwn(sectionObj, to)) continue;
    if (role === 'ours' && !(isObj(baseSection) && Object.hasOwn(baseSection, old))) continue;
    sectionObj[to] = sectionObj[old];
    delete sectionObj[old];
  }
}

// Apply rename maps to one side of a three-way merge before the entries are compared:
// - drawing/block keys of `sprites`/`blocks` move old -> new when this side still has the old
//   pre-rename key and no separate new entry under the old name;
// - references in scenery/foes/blocks/reskins follow the maps (tiles use the block map).
// A name recreated in the same save by `ours` is left alone there: new references to that name
// belong to the new drawing/block, not the renamed one (R-ROOMDATA-8, R-DEVX-19). Concurrent
// edits to a renamed drawing arrive under the old key and move to the new key, so the edit lands
// on the renamed drawing instead of becoming a duplicate (R-ROOMDATA-9).
function renameSide(side, role, base, drawMap, blockMap, recreatedDraw, recreatedBlocks) {
  if (!isObj(side)) return side;
  const out = cloneJson(side);
  moveRenamedKeys(out.sprites, drawMap, role, isObj(base) ? base.sprites : undefined);
  moveRenamedKeys(out.blocks, blockMap, role, isObj(base) ? base.blocks : undefined);
  const valueDraw = { ...drawMap }, valueBlock = { ...blockMap };
  if (role === 'ours') {
    for (const old of recreatedDraw) delete valueDraw[old];
    for (const old of recreatedBlocks) delete valueBlock[old];
  }
  if (Object.keys(valueDraw).length || Object.keys(valueBlock).length)
    applyRenamesToData(out, valueDraw, valueBlock);
  return out;
}

function mergePrepared(latest, ours, base) {
  const sections = {}, conflicts = [];
  for (const [name, mine] of Object.entries(ours || {})) {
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
  return { sections, conflicts };
}

// R-ART-16: a rename map from this request expects old -> new, but another editor already
// renamed or deleted old and new does not exist in the saved data. Applying the map to base as
// if old still lived there would make ours look unchanged and silently drop the request; report
// these superseded renames so the server can refuse the save with a clear message.
// R-DEVX-26: the same when `old` is in latest but is no longer base's entry: another editor
// renamed base's entry away (latest holds it, unchanged, under another name) or the server's
// history says the name was renamed away and given to a new entry (`reused`). Moving latest[old]
// would rename, and could overwrite, that unrelated new entry.
// R-ROOMDATA-18: without the editor's generations (identityChecked false), a reused name whose new
// drawing has the very same content as base's old one cannot be told from it by content. When that
// content also still lives under another name (where the old drawing went), the rename is refused
// as ambiguous instead of moving what may be the new drawing. An editor that sent generations was
// already checked name by name, so this guess is skipped for it.
function supersededRenames(section, map, latest, ours, base, reused, identityChecked = false) {
  const out = [];
  const l = isObj(latest) && isObj(latest[section]) ? latest[section] : {};
  const o = isObj(ours) && isObj(ours[section]) ? ours[section] : {};
  const b = isObj(base) && isObj(base[section]) ? base[section] : {};
  const wasReused = new Set(isObj(reused) && Array.isArray(reused[section]) ? reused[section] : []);
  for (const [old, to] of Object.entries(map)) {
    if (!Object.hasOwn(b, old)) continue;
    // R-GAMEPLAY-15 (r8): the name-only `reused` list cannot tell whether this editor loaded the
    // old drawing or the new one; an editor whose generations were checked loaded the drawing
    // that still lives under `old` (edited since, perhaps), so its rename goes ahead.
    if (Object.hasOwn(l, old) && !sameValue(l[old], b[old])
      && ((!identityChecked && wasReused.has(old)) || Object.keys(l).some(k => k !== old && sameValue(l[k], b[old])))) {
      out.push({ section, old, new: to });
      continue;
    }
    if (!identityChecked && Object.hasOwn(l, old) && wasReused.has(old) && sameValue(l[old], b[old])
      && Object.keys(l).some(k => k !== old && k !== to && sameValue(l[k], b[old]))) {
      out.push({ section, old, new: to });
      continue;
    }
    if (Object.hasOwn(l, old) || Object.hasOwn(l, to)) continue;
    if (!Object.hasOwn(o, to) || Object.hasOwn(b, to)) continue;
    out.push({ section, old, new: to });
  }
  return out;
}

// R-DEVX-30 (r8): without the editor's generations, an edit in place to a name the history says
// was renamed away and given to a new drawing (`reused`) may come from an editor that loaded the
// old drawing: when the saved entry is no longer the one this editor loaded, merging would write
// the stale edit over the new drawing. Such edits are refused (reload) instead.
function reusedEditConflicts(section, latest, ours, base, reused) {
  const out = [];
  const wasReused = isObj(reused) && Array.isArray(reused[section]) ? reused[section] : [];
  const l = isObj(latest) && isObj(latest[section]) ? latest[section] : {};
  const o = isObj(ours) && isObj(ours[section]) ? ours[section] : null;
  const b = isObj(base) && isObj(base[section]) ? base[section] : {};
  if (!o) return out;
  for (const k of wasReused) {
    if (!Object.hasOwn(b, k) || !Object.hasOwn(l, k) || sameValue(l[k], b[k])) continue;
    if (!Object.hasOwn(o, k)) continue; // deleted here: the merge keeps the saved drawing anyway
    if (sameValue(o[k], b[k]) || sameValue(o[k], l[k])) continue; // not edited here, or already the saved one
    out.push({ section, key: k });
  }
  return out;
}

// V2-PER-2: erase-and-delete re-application at merge time. A save that deletes a foe glyph
// AND sends rooms/overrides (the erase-and-delete shape) must not leave that glyph painted
// in rooms it never touched: a meanwhile placement (acked by another editor after the
// deleter's fresh load) would otherwise survive the per-entry merge as a dangling glyph
// (the author gate then refuses the whole save, or in the same-room case the deleter wins
// silently). So after the entry merge, the deleted glyphs are erased from the merged
// rooms/overrides (map tiles, a glyphs list if a room shape carries one, and the per-room
// foeParams entry for the glyph), and each room where that erases a placement that arrived
// after `base` is reported as an `erased` conflict so both sides are told in plain words.
// A foes-only delete (no rooms sent) is NOT re-applied: the author gate refuses it there,
// which is the safe refusal for a save that never asked to erase.
const roomHasGlyph = (room, g) => !!room && typeof room === 'object' &&
  ((Array.isArray(room.map) && room.map.some(r => typeof r === 'string' && r.includes(g))) ||
   (Array.isArray(room.glyphs) && room.glyphs.includes(g)));
function eraseGlyphFromRoom(room, g) {
  if (Array.isArray(room.map)) room.map = room.map.map(r => typeof r === 'string' ? r.split(g).join('.') : r);
  if (Array.isArray(room.glyphs)) room.glyphs = room.glyphs.filter(x => x !== g);
  if (isObj(room.foeParams) && Object.hasOwn(room.foeParams, g)) {
    delete room.foeParams[g];
    if (!Object.keys(room.foeParams).length) delete room.foeParams;
  }
}
function applyErasePass(result, latest, ours, base, opts = {}) {
  if (!isObj(result) || !isObj(result.sections)) return result;
  result.conflicts = result.conflicts || [];
  if (!isObj(ours) || !(Object.hasOwn(ours, 'rooms') || Object.hasOwn(ours, 'overrides'))) return result;
  const deleted = isObj(ours.foes) && isObj(base) && isObj(base.foes)
    ? Object.keys(base.foes).filter(g => !Object.hasOwn(ours.foes, g)) : [];
  // V2-PER-2 reverse race: a placer's save can LAND after the erase completed (sent
  // before it, merged after). Then neither base nor ours knows the glyph was deleted —
  // only the server does (opts.erasedGlyphs: glyphs an erase-and-delete already removed
  // in this process, still absent from latest.foes). Re-applying those too keeps the
  // pair consistent whoever lands second; the placer side is told via the conflict.
  const optErased = isObj(opts) && Array.isArray(opts.erasedGlyphs)
    ? opts.erasedGlyphs.filter(g => typeof g === 'string' && g && !(isObj(latest) && isObj(latest.foes) && Object.hasOwn(latest.foes, g))) : [];
  for (const g of optErased) if (!deleted.includes(g)) deleted.push(g);
  // Placer side (stateless half): this save's rooms are untouched since `base`, a foe this
  // editor's base knew is gone from `latest`, and latest's room no longer paints it — the
  // placement was erased by an erase-and-delete meanwhile. Report it (kept: 'theirs',
  // erased) instead of silently adopting the erased room. (The server adds the same
  // telling for savers whose base carries no foes section; see mergeSaved in serve.mjs.)
  if (isObj(base) && isObj(base.foes) && isObj(latest) && isObj(latest.foes)) {
    const goneGlyphs = Object.keys(base.foes).filter(g => !Object.hasOwn(latest.foes, g));
    for (const sec of ['rooms', 'overrides']) {
      const oursSec = isObj(ours[sec]) ? ours[sec] : null;
      if (!oursSec) continue;
      for (const [id, oursRoom] of Object.entries(oursSec)) {
        const baseRoom = isObj(base[sec]) ? base[sec][id] : undefined;
        const latestRoom = isObj(latest[sec]) ? latest[sec][id] : undefined;
        if (!baseRoom || !latestRoom || !sameValue(oursRoom, baseRoom)) continue;
        for (const g of goneGlyphs) {
          if (roomHasGlyph(baseRoom, g) && !roomHasGlyph(latestRoom, g) &&
            !result.conflicts.some(c => c.section === sec && c.key === id && c.erased === g)) {
            result.conflicts.push({ section: sec, key: id, kept: 'theirs', erased: g });
          }
        }
      }
    }
  }
  if (!deleted.length) return result;
  for (const sec of ['rooms', 'overrides']) {
    const mergedSec = result.sections[sec];
    if (!isObj(mergedSec)) continue;
    for (const [id, room] of Object.entries(mergedSec)) {
      if (!isObj(room)) continue;
      for (const g of deleted) {
        if (!roomHasGlyph(room, g)) continue;
        const latestRoom = isObj(latest) && isObj(latest[sec]) ? latest[sec][id] : undefined;
        const baseRoom = isObj(base) && isObj(base[sec]) ? base[sec][id] : undefined;
        const oursRoom = isObj(ours[sec]) ? ours[sec][id] : undefined;
        const meanwhile = roomHasGlyph(latestRoom, g) && !roomHasGlyph(baseRoom, g);
        const landingAfter = !roomHasGlyph(latestRoom, g) && roomHasGlyph(oursRoom, g);
        const copy = { ...room };
        if (Array.isArray(room.map)) copy.map = [...room.map];
        if (Array.isArray(room.glyphs)) copy.glyphs = [...room.glyphs];
        if (isObj(room.foeParams)) copy.foeParams = { ...room.foeParams };
        eraseGlyphFromRoom(copy, g);
        mergedSec[id] = copy;
        if (meanwhile || landingAfter) {
          const existing = result.conflicts.find(c => c.section === sec && c.key === id);
          if (existing) { existing.erased = g; if (landingAfter && !meanwhile) existing.kept = 'theirs'; }
          else result.conflicts.push({ section: sec, key: id, kept: landingAfter && !meanwhile ? 'theirs' : 'ours', erased: g });
        }
      }
    }
  }
  return result;
}

// Every section of `ours` over `latest`. A section with no base (this editor never loaded it), or
// one that is not an object/list of entries, is saved whole, as before.
// opts.renames / opts.renamedBlocks (R-ROOMDATA-7): an Art editor save carrying drawing/block
// renames, or the server's remembered aliases for a stale save. Each side is brought to the
// post-rename names before merging: concurrent scenery/foes that reference the old names follow
// the rename, and a concurrent pixel edit to the old-named drawing merges onto the new name.
// Returns { sections, conflicts: [{ section, key, kept }], renameConflicts?: [{ section, old, new }],
// editConflicts?: [{ section, key }] }.
export function mergeSections(latest, ours, base, opts = {}) {
  const renames = isObj(opts) && isObj(opts.renames) ? opts.renames : null;
  const renamedBlocks = isObj(opts) && opts.renamedBlocks !== undefined ? opts.renamedBlocks : undefined;
  const drawMap = flattenRenameMap(renames);
  const blockMap = renamedBlocks === undefined ? drawMap : flattenRenameMap(renamedBlocks);
  const reused = isObj(opts) && isObj(opts.reused) ? opts.reused : null;
  const identityChecked = !!(isObj(opts) && opts.identityChecked);
  const editConflicts = identityChecked || !reused ? []
    : [...reusedEditConflicts('sprites', latest, ours, base, reused), ...reusedEditConflicts('blocks', latest, ours, base, reused)];
  if (!Object.keys(drawMap).length && !Object.keys(blockMap).length) {
    const plain = mergePrepared(latest, ours, base);
    if (editConflicts.length) plain.editConflicts = editConflicts;
    return applyErasePass(plain, latest, ours, base, opts);
  }
  const renameConflicts = [
    ...supersededRenames('sprites', drawMap, latest, ours, base, reused, identityChecked),
    ...supersededRenames('blocks', blockMap, latest, ours, base, reused, identityChecked),
  ];
  // A name this request deliberately creates again becomes a new drawing/block, not the renamed
  // one: references to it in the request stay on the new entry.
  const recreatedDraw = new Set(), recreatedBlocks = new Set();
  for (const old of Object.keys(drawMap)) {
    const to = drawMap[old];
    if (!ownEntry(ours, 'sprites', old)) continue;
    if (!ownEntry(base, 'sprites', old) || (to !== old && ownEntry(ours, 'sprites', to))) recreatedDraw.add(old);
  }
  for (const old of Object.keys(blockMap)) {
    const to = blockMap[old];
    if (!ownEntry(ours, 'blocks', old)) continue;
    if (!ownEntry(base, 'blocks', old) || (to !== old && ownEntry(ours, 'blocks', to))) recreatedBlocks.add(old);
  }
  const L = renameSide(latest, 'latest', base, drawMap, blockMap, recreatedDraw, recreatedBlocks);
  const O = renameSide(ours, 'ours', base, drawMap, blockMap, recreatedDraw, recreatedBlocks);
  const B = renameSide(base, 'base', base, drawMap, blockMap, recreatedDraw, recreatedBlocks);
  const result = mergePrepared(L, O, B);
  if (renameConflicts.length) result.renameConflicts = renameConflicts;
  if (editConflicts.length) result.editConflicts = editConflicts;
  return applyErasePass(result, L, O, B, opts);
}

// After a save: the editor's own copy, brought up to what was saved, without losing what the
// person changed while the save was on its way. sent: what was sent (the merge's base here),
// saved: what the server now has, mine: the editor's copy now. The entries changed since `sent`
// keep the person's version — deletions included (PER-1): an entry deleted here while the save
// was in flight stays deleted locally even when the saved side changed it, so the deletion is
// not silently undone; the next save merges it against the saved entry as a visible conflict.
// (Reusing mergeSection with the roles swapped got this wrong: its delete-vs-change rule keeps
// the changed side, which is right for the server merge but resurrects in-flight deletions.)
// Returns { value, conflicts: [{ section, key, kept: 'ours' }] } for entries both sides changed
// differently since `sent`; adoptSaved below keeps the old sections-only shape.
export function adoptSavedDetailed(mine, sent, saved) {
  const out = {}, conflicts = [];
  const present = (o, k) => isObj(o) && Object.hasOwn(o, k);
  for (const [name, sec] of Object.entries(saved || {})) {
    if (isObj(sec) && isObj(sent && sent[name]) && isObj(mine && mine[name])) {
      const value = {};
      const keys = new Set([...Object.keys(sent[name]), ...Object.keys(sec), ...Object.keys(mine[name])]);
      for (const k of keys) {
        const mHas = present(mine[name], k), sHas = present(sent[name], k), vHas = present(sec, k);
        const m = mHas ? mine[name][k] : undefined, s = sHas ? sent[name][k] : undefined, v = vHas ? sec[k] : undefined;
        const mineChanged = mHas !== sHas || (mHas && !sameValue(m, s));
        const savedChanged = vHas !== sHas || (vHas && !sameValue(v, s));
        if (mineChanged && savedChanged && (mHas !== vHas || (mHas && !sameValue(m, v))))
          conflicts.push({ section: name, key: k, kept: 'ours' });
        if (mineChanged) { if (mHas) value[k] = m; }
        else if (vHas) value[k] = v;
      }
      out[name] = value;
    } else {
      out[name] = (mine && Object.hasOwn(mine, name) && !sameValue(mine[name], sent && sent[name]) ? mine[name] : sec);
    }
  }
  return { value: out, conflicts };
}
export function adoptSaved(mine, sent, saved) {
  return adoptSavedDetailed(mine, sent, saved).value;
}

// In plain words, for a toast.
export function conflictText(conflicts, what = { sprites: 'drawing', foes: 'enemy', blocks: 'block', reskins: 'redrawn sprite', rooms: 'room', overrides: 'changed room', scenery: 'art layers for room', doors: 'door' }) {
  if (!conflicts || !conflicts.length) return '';
  const name = c => `${what[c.section] || c.section} ${c.key}`;
  const erased = conflicts.filter(c => c.erased);
  const ours = conflicts.filter(c => c.kept === 'ours' && !c.erased), theirs = conflicts.filter(c => c.kept === 'theirs' && !c.erased);
  const out = [];
  // V2-PER-2: a placement erased by an erase-and-delete in another editor (or by this save
  // reaching a meanwhile placement) — said plainly to whichever side lost it.
  for (const c of erased) {
    out.push(c.kept === 'theirs'
      ? `enemy ${c.erased} was erased and deleted in another editor: ${name(c)} no longer has it — that placement is gone.`
      : `enemy ${c.erased} was also placed in ${name(c)} just now: erasing it there too saved, so that new placement is gone (the other editor is told on its next save).`);
  }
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
