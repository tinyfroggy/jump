// JUMP developer editors: add someone else's editor work (a friend's my-work.json or an exported
// jump-editor-data.json) to yours, without losing anything of yours.
//
//   mergeWork(mine, theirs, { shipped, takeTheirs }) -> { data, notes, conflicts }
//
// New things of theirs are added. A name both of you used for different things is renamed on their
// side (drawing `tree` -> `tree_2`, enemy 3 -> a free digit, new room A9 -> the next free A number),
// and every reference of theirs follows (enemies' drawings, blocks, reskins, art layers, room maps,
// and every place that names a room: ./room-refs.js). A room both of you changed (the same shipped
// room, or the same new room in the same place) is merged part by part (its tiles, sound, name,
// pictures, painted blocks, look): their parts you lack are added; a part you both have that
// differs is a conflict, listed in `conflicts` and kept as yours unless `takeTheirs` (the whole
// room then comes from theirs). Their `removed` list (my-work.json) is ignored: nothing of yours is deleted.
// Merging the same work twice is safe: content already present under a renamed name (a drawing, an
// enemy, a block or a room from an earlier merge) is recognised, so the second merge changes nothing.
// Pure data in, data out (also used by tests in Node).

import { remapRoomRefs } from './room-refs.js';
import { FOE_GLYPH_POOL } from '../../js/works/custom/custom.js';

const MAPS = ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
const clone = o => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const has = (o, k) => !!o && Object.hasOwn(o, k);
// "__proto__" can never be stored as a key (assigning it sets the prototype and the entry
// vanishes from custom-data.js); "constructor"/"prototype" are not room ids either. A drawing
// or block may still be called "constructor": rename maps below are Maps and every lookup is an
// own-property check, so that name is kept safely instead of matching the inherited one.
const BAD_ROOM_IDS = new Set(['__proto__', 'constructor', 'prototype', '']);
// A room id both gates accept: a district letter A-C and 1-99 (customRoomIds in
// js/works/custom/custom.js, ROOM_ID_RE in editor/shared/share.js). Anything else
// (A100, D5, a9, XYZ) could never be saved, so norm() leaves it out instead of
// carrying it into the output (E7-8).
const ROOM_ID_RE = /^[ABC][0-9]{1,2}$/;
const validRect = r => Array.isArray(r) && r.length >= 4 && r.slice(0, 4).every(Number.isInteger) && r[0] >= 0 && r[1] >= 0 && r[2] >= 1 && r[3] >= 1;
const SECTION_LABEL = { rooms: 'new room', overrides: 'changed room', foes: 'enemy', sprites: 'drawing', scenery: 'art layers for room', blocks: 'block', reskins: 'redrawn game art' };

function stripProtoKeys(value) {
  if (Array.isArray(value)) { for (const v of value) stripProtoKeys(v); return value; }
  if (isObj(value)) {
    for (const k of Object.keys(value)) {
      if (k === '__proto__') delete value[k];
      else stripProtoKeys(value[k]);
    }
  }
  return value;
}

// The shape mergeWork works on. Theirs is cleaned entry by entry (with `dropped` notes when
// given): a broken entry — a null block, a door that names no rooms, a "__proto__" id — is left
// out and named, never crashed on and never silently stored. Mine is cleaned the same way
// (without notes). A top level that is not an object at all reads as empty work.
function norm(d, dropped) {
  const empty = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  if (!isObj(d)) return empty;
  let o;
  try { o = clone(d); } catch { return empty; }
  if (!isObj(o)) return empty;
  // Only the editor-data keys are carried through: an extra top-level key on either
  // side (a `removed` list, a stray note) would make every later save fail the dev
  // server's shape check, so the output is always the plain editor-data shape (E7-8).
  const out = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  const drop = (section, key) => { if (dropped) dropped.push(`${SECTION_LABEL[section]} ${key} (theirs) is broken and was left out`); };
  for (const k of MAPS) {
    const raw = isObj(o[k]) ? o[k] : {};
    const clean = {};
    for (const [key, val] of Object.entries(raw)) {
      if (key === '__proto__') { drop(k, key); continue; }
      if ((k === 'rooms' || k === 'overrides' || k === 'scenery') && (BAD_ROOM_IDS.has(key) || !ROOM_ID_RE.test(key))) { drop(k, key); continue; }
      if (k === 'reskins') { // the one section whose values are names, not objects
        // Lower-case targets only: the game looks reskins up by exact lower-case key,
        // so an upper-case target could never take effect (E6-9 sibling).
        if (!/^[a-z][a-z0-9_]*$/.test(key)) { drop(k, key); continue; }
        if (typeof val !== 'string') { drop(k, key); continue; }
        clean[key] = val;
        continue;
      }
      if (!isObj(val)) { drop(k, key); continue; }
      if (k === 'rooms' && Array.isArray(val.rects)) {
        // Broken rect entries (null, short, fractional) are left out with a note: the
        // overlap checks below destructured them and threw (E7-8). A room left with no
        // usable place at all is a broken entry and is left out whole.
        const usable = val.rects.filter(validRect);
        if (usable.length !== val.rects.length) {
          if (!usable.length) { drop(k, key); continue; }
          if (dropped) dropped.push(`new room ${key} (theirs): some broken places on the map were left out`);
          val.rects = usable;
        }
      }
      if (k === 'scenery') {
        // A non-list pictures section reads as no pictures, but never silently (E6-7):
        // theirs is named in the dropped notes, exactly like a broken entry.
        if (val.items !== undefined && !Array.isArray(val.items)) {
          val.items = [];
          if (dropped) dropped.push(`art layers for room ${key} (theirs): their pictures were not a list, so they were left out`);
        }
        if (Array.isArray(val.items)) {
          const kept = val.items.filter(isObj);
          if (kept.length !== val.items.length && dropped) dropped.push(`art layers for room ${key} (theirs): some pictures were broken, so they were left out`);
          val.items = kept;
        }
        if (val.tiles !== undefined && !isObj(val.tiles) && dropped) dropped.push(`art layers for room ${key} (theirs): their tiles were not a list of named blocks, so they were left out`);
        if (!isObj(val.tiles)) val.tiles = {};
        else for (const tk of Object.keys(val.tiles)) if (typeof val.tiles[tk] !== 'string') delete val.tiles[tk];
      }
      clean[key] = val;
    }
    out[k] = clean;
  }
  out.doors = [];
  for (const door of Array.isArray(o.doors) ? o.doors : []) {
    if (Array.isArray(door) && door.length >= 2 && typeof door[0] === 'string' && typeof door[1] === 'string'
      && ROOM_ID_RE.test(door[0]) && ROOM_ID_RE.test(door[1])) out.doors.push(door);
    else if (dropped) dropped.push('a door (theirs) is broken and was left out');
  }
  // Any "__proto__" nested inside an entry (or a door's settings) goes too: it can never be
  // stored in custom-data.js. Section-level ones were already dropped above, with a note.
  stripProtoKeys(out);
  return out;
}

function uniqueName(base, taken) {
  const stem = base.replace(/_\d+$/, '');
  // The suffix must always fit inside 32 chars: shrink the stem to make room for its digits,
  // or a 30-32 char stem would truncate the suffix away and loop on a taken name forever.
  for (let i = 2; ; i++) { const suf = `_${i}`; const n = stem.slice(0, Math.max(0, 32 - suf.length)) + suf; if (!taken.has(n)) return n; }
}

// The key in a map whose value is exactly this content, if there is one (a re-merge recognises
// what an earlier merge already added under a renamed key, instead of adding it again).
const findSameKey = (map, value) => { const j = JSON.stringify(value); return Object.keys(map).find(k => JSON.stringify(map[k]) === j); };
// That, preferring the names uniqueName would have tried for this base, in order: an earlier merge
// chose the first free one, so a re-merge must find the same one even when another entry happens
// to hold identical content under an unrelated name (which would send every reference elsewhere).
function findCandidateKey(map, base, value, limit) {
  const stem = base.replace(/_\d+$/, ''), j = JSON.stringify(value);
  for (let i = 2; i <= limit; i++) { const suf = `_${i}`; const n = stem.slice(0, Math.max(0, 32 - suf.length)) + suf; if (has(map, n) && JSON.stringify(map[n]) === j) return n; }
  return null;
}

// The parts of a room, per section: the fields each part holds (null: every field no other part
// names). Parts depend on each other inside (a map and its params, a room's tiles and its traps),
// so a part is merged whole.
const ROOM_PARTS = {
  rooms: [{ name: 'name', fields: ['name'] }, { name: 'sound', fields: ['like', 'music', 'ambience'] }, { name: 'tiles', fields: null }],
  overrides: [{ name: 'tiles', fields: null }],
  scenery: [{ name: 'pictures', fields: ['items'] }, { name: 'painted blocks', fields: ['tiles'] }, { name: 'look', fields: null }],
};
const SECTION_PART = { rooms: 'room', overrides: 'tiles', scenery: 'art layers' };
const emptyValue = v => v === undefined || v === null || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
// Yours with theirs added part by part: { value, clashed: [part names], added: [part names] }.
function mergeParts(mine, theirs, parts) {
  if (!isObj(mine) || !isObj(theirs)) return { value: mine, clashed: ['tiles'], added: [] };
  const named = new Set(parts.flatMap(p => p.fields || []));
  const fieldsOf = (p, o) => (p.fields || Object.keys(o).filter(f => !named.has(f)));
  const pick = (o, fields) => Object.fromEntries(fields.filter(f => Object.hasOwn(o, f) && !emptyValue(o[f])).map(f => [f, o[f]]));
  const value = clone(mine), clashed = [], added = [];
  for (const p of parts) {
    const fields = [...new Set([...fieldsOf(p, mine), ...fieldsOf(p, theirs)])];
    const a = pick(mine, fields), b = pick(theirs, fields);
    if (!Object.keys(b).length || same(a, b)) continue;
    if (!Object.keys(a).length) { for (const f of fields) if (Object.hasOwn(theirs, f)) value[f] = clone(theirs[f]); added.push(p.name); continue; }
    clashed.push(p.name);
  }
  return { value, clashed, added };
}
const unique = list => [...new Set(list)];
const listWords = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

export function mergeWork(mineIn, theirsIn, { shipped = [], takeTheirs = false } = {}) {
  const notes = [], conflicts = [];
  const mine = norm(mineIn), th = norm(theirsIn, notes);

  // 1. drawings: rename theirs on a clash, then follow everywhere on their side. A renamed drawing
  // must not land on an existing block name either: blocks share the drawing names in the editors,
  // and landing on one would silently make their tiles use that (different) block.
  const spriteTo = new Map(), takenS = new Set([...Object.keys(mine.sprites), ...Object.keys(th.sprites), ...Object.keys(mine.blocks), ...Object.keys(th.blocks)]);
  const nameLimit = takenS.size + Object.keys(mine.sprites).length + Object.keys(th.sprites).length + 10;
  for (const [n, s] of Object.entries(th.sprites)) {
    if (has(mine.sprites, n) && !same(mine.sprites[n], s)) {
      const existing = findCandidateKey(mine.sprites, n, s, nameLimit) || findSameKey(mine.sprites, s);
      if (existing) { spriteTo.set(n, existing); continue; } // already merged under that name
      const n2 = uniqueName(n, takenS); takenS.add(n2); spriteTo.set(n, n2); notes.push(`drawing ${n} (theirs) is now ${n2}`);
    }
  }
  const sp = n => (typeof n === 'string' && spriteTo.has(n)) ? spriteTo.get(n) : n;
  // Two blocks (or foes) are the same content when everything but their drawing's name matches
  // and those drawings are identical pictures: a re-merge may recognise a drawing under a
  // different identical name than the first merge chose, and must not duplicate its block/foe.
  const spriteContent = n => {
    if (typeof n !== 'string') return null;
    if (has(mine.sprites, n)) return mine.sprites[n];
    if (has(th.sprites, n)) return th.sprites[n];
    return null;
  };
  const sameDrawing = (a, b, field) => {
    if (!a || !b) return a === b;
    if (!isObj(a) || !isObj(b)) return same(a, b);
    const { [field]: _a, ...ra } = a, { [field]: _b, ...rb } = b;
    if (!same(ra, rb)) return false;
    const ca = spriteContent(a[field]), cb = spriteContent(b[field]);
    return ca && cb ? same(ca, cb) : a[field] === b[field];
  };
  const sameDrawingKeys = (map, value, field) => Object.keys(map).filter(k => sameDrawing(map[k], value, field));
  if (spriteTo.size) {
    th.sprites = Object.fromEntries(Object.entries(th.sprites).map(([n, s]) => [sp(n), s]));
    th.blocks = Object.fromEntries(Object.entries(th.blocks).map(([n, b]) => [n, { ...b, art: sp(b.art) }]));
    for (const f of Object.values(th.foes)) if (isObj(f) && f.sprite) f.sprite = sp(f.sprite);
    for (const k of Object.keys(th.reskins)) th.reskins[k] = sp(th.reskins[k]);
    for (const sc of Object.values(th.scenery)) if (isObj(sc) && Array.isArray(sc.items)) for (const it of sc.items) if (isObj(it) && it.art) it.art = sp(it.art);
  }

  // 1b. blocks: their own clash check (a block name used for different art/base behaviour), with
  // scenery tiles following the block rename -- never falling through to a same-named block of mine.
  // The name a block lands on must also not already have been given to another of their blocks:
  // a drawing rename can send two block names to the same desired name (their block "rock" follows
  // its drawing to "tree", where their own block "tree" already sits), and rebuilding the map then
  // silently dropped the first of the pair.
  const blockTo = new Map(), assignedBlocks = new Map(), claimedBlocks = new Set(), takenB = new Set([...Object.keys(mine.blocks), ...Object.keys(mine.sprites), ...Object.keys(th.blocks), ...Object.keys(th.sprites)]);
  // The first block (in their order) wanting each desired name owns it; a later block
  // wanting the same name with the same content is the same block twice when the owner
  // kept that name (E5-4: a drawing rename can send two block names to one desired name).
  const desiredOwner = new Map();
  for (const [n] of Object.entries(th.blocks)) {
    const desired = sp(n);
    if (!desiredOwner.has(desired)) desiredOwner.set(desired, n);
  }
  for (const [n, b] of Object.entries(th.blocks)) {
    const desired = sp(n);
    const owner = desiredOwner.get(desired);
    if (owner !== n && blockTo.has(owner) && blockTo.get(owner) === desired && sameDrawing(th.blocks[owner], b, 'art')) { blockTo.set(n, desired); continue; } // the same block twice
    // Recognition takes identical entries in mine's order, but never one already claimed
    // this merge (E5-4: with identical duplicate blocks, the first match is the wrong twin
    // on a re-merge when the first merge kept each twin under its own name).
    const candidates = sameDrawingKeys(mine.blocks, b, 'art');
    // E6-3: a block whose own (desired) name is already mine with this content keeps that
    // name, even when an identical twin block of theirs claimed it first. On a re-merge the
    // sprite recognition can change (an identical drawing is found under a different name
    // than the first merge chose), so twins that the first merge collapsed onto one block
    // can want different names here; following the shared name keeps the merge idempotent
    // instead of duplicating the block under a fresh name (and stops a twin stealing the
    // name a later block wants).
    if (candidates.includes(desired)
      && (!claimedBlocks.has(desired)
        || [...blockTo.entries()].some(([tn, to]) => to === desired && tn !== n && sameDrawing(th.blocks[tn], b, 'art')))) {
      blockTo.set(n, desired); claimedBlocks.add(desired); continue;
    }
    const existing = candidates.find(k => !claimedBlocks.has(k));
    if (existing) { blockTo.set(n, existing); claimedBlocks.add(existing); continue; } // already merged under that name
    if (!has(mine.blocks, desired)) {
      if (!assignedBlocks.has(desired)) { blockTo.set(n, desired); assignedBlocks.set(desired, b); claimedBlocks.add(desired); continue; }
      if (sameDrawing(assignedBlocks.get(desired), b, 'art')) { blockTo.set(n, desired); continue; } // the same block twice
    }
    const n2 = uniqueName(desired, new Set([...takenB, ...assignedBlocks.keys()])); takenB.add(n2); assignedBlocks.set(n2, b); blockTo.set(n, n2); claimedBlocks.add(n2); notes.push(`block ${n} (theirs) is now ${n2}`);
  }
  th.blocks = Object.fromEntries(Object.entries(th.blocks).map(([n, b]) => [blockTo.has(n) ? blockTo.get(n) : sp(n), b]));
  // A tile names a block. Every block of theirs is in blockTo; a name that is not is one of yours
  // (theirs may paint your blocks) and stays as it is: following their drawing rename there sent
  // it to a block that does not exist (NEW-rooms-data-1).
  for (const sc of Object.values(th.scenery)) if (isObj(sc) && isObj(sc.tiles)) for (const k of Object.keys(sc.tiles)) { const v = sc.tiles[k]; if (typeof v === 'string' && blockTo.has(v)) sc.tiles[k] = blockTo.get(v); }

  // 2. enemies (their glyphs in the room maps: digits 1-9, then spare letters — ENT-4)
  const glyphTo = new Map(), claimedFoes = new Set(), reservedFoes = new Set();
  for (const [g, f] of Object.entries(th.foes)) {
    if (has(mine.foes, g) && same(mine.foes[g], f)) reservedFoes.add(g);
    else if (!has(mine.foes, g) && !sameDrawingKeys(mine.foes, f, 'sprite').length) reservedFoes.add(g);
  }
  for (const [g, f] of Object.entries(th.foes)) {
    if (!has(mine.foes, g) || same(mine.foes[g], f)) { claimedFoes.add(g); continue; }
    // As with blocks (E5-4): prefer an identical foe no earlier foe of theirs claimed and
    // none reserved for the foe keeping its own digit — a re-merge must find the digit the
    // first merge allocated, not the first twin.
    const candidates = sameDrawingKeys(mine.foes, f, 'sprite');
    const existing = candidates.find(k => !claimedFoes.has(k) && !reservedFoes.has(k) && ![...glyphTo.values()].includes(k));
    if (existing) { glyphTo.set(g, existing); claimedFoes.add(existing); continue; } // already merged under that digit
    const free = [...FOE_GLYPH_POOL].find(d => !has(mine.foes, d) && !has(th.foes, d) && ![...glyphTo.values()].includes(d) && !claimedFoes.has(d));
    if (!free) {
      if (candidates.length) { glyphTo.set(g, candidates[0]); continue; } // identical foe already there: keep the placement
      notes.push(`enemy ${g} (${f.name}, theirs): all ${FOE_GLYPH_POOL.length} enemy glyphs are used, so it was left out`); glyphTo.set(g, null); continue;
    }
    glyphTo.set(g, free); claimedFoes.add(free); notes.push(`enemy ${g} (${f.name}, theirs) is now enemy ${free}`);
  }
  if (glyphTo.size) {
    const foes = {};
    for (const [g, f] of Object.entries(th.foes)) if (glyphTo.get(g) !== null) foes[glyphTo.has(g) ? glyphTo.get(g) : g] = f;
    th.foes = foes;
    const remap = rows => (Array.isArray(rows) ? rows : []).map(r => typeof r === 'string' ? [...r].map(c => (glyphTo.has(c) ? (glyphTo.get(c) || '.') : c)).join('') : r);
    // ENT-7/V3-content-4: per-placement tunings follow their PLACEMENTS through the glyph
    // remap. When two of their glyphs land on one target (identical foes, pool exhausted),
    // a per-key copy would overwrite one list with the other and leave the merged room with
    // fewer settings than placements — work its own gate refuses. So rebuild each touched
    // def's lists positionally: walk the NEW map, each placement takes the tuning its
    // source placement (same cell, old glyph) carried.
    const rebuildFoeParams = (def, oldMap) => {
      if (!isObj(def) || !isObj(def.foeParams) || !Array.isArray(oldMap) || !Array.isArray(def.map)) return;
      const oldIndex = new Map();
      const seen = {};
      oldMap.forEach((row, r) => { for (let c = 0; c < String(row).length; c++) { const ch = row[c]; oldIndex.set(`${ch}@${c},${r}`, seen[ch] || 0); seen[ch] = (seen[ch] || 0) + 1; } });
      const out = {}, sources = {};
      def.map.forEach((row, r) => {
        for (let c = 0; c < String(row).length; c++) {
          const to = row[c];
          const from = String(oldMap[r] || '')[c];
          if (from === undefined) continue;
          const target = glyphTo.has(from) ? glyphTo.get(from) : from;
          if (!target || target !== to || !Object.hasOwn(foes, to)) continue; // only defined foe glyphs carry tunings
          (sources[to] ||= new Set()).add(from);
          const list = Array.isArray(def.foeParams[from]) ? def.foeParams[from] : [];
          (out[to] ||= []).push(list[oldIndex.get(`${from}@${c},${r}`)] ?? {});
        }
      });
      for (const [to, froms] of Object.entries(sources)) {
        if (froms.size > 1) notes.push(`enemies ${[...froms].sort().join(' and ')} are the same foe, so both are now enemy ${to} here — their per-copy tunings were combined placement by placement`);
      }
      if (Object.keys(out).length) def.foeParams = out; else delete def.foeParams;
    };
    const mapsBefore = new Map();
    for (const r of Object.values(th.rooms)) if (isObj(r) && Array.isArray(r.map)) mapsBefore.set(r, r.map);
    for (const o of Object.values(th.overrides)) if (isObj(o) && Array.isArray(o.map)) mapsBefore.set(o, o.map);
    for (const r of Object.values(th.rooms)) if (isObj(r)) r.map = remap(r.map);
    for (const o of Object.values(th.overrides)) if (isObj(o)) o.map = remap(o.map);
    for (const [def, oldMap] of mapsBefore) rebuildFoeParams(def, oldMap);
  }

  // 3. new rooms: the same id in a different place is a different room -> the next free number.
  // "The same place" means the same rects on the same map: separate maps have their own grid and
  // rooms there may share cells with main-map rooms, so rects alone must never recognise a room
  // across worlds (that turned a main-map room into a conflict on the cave start room).
  const worldOfRoom = r => (isObj(r) && typeof r.world === 'string' && r.world ? r.world : 'main');
  const samePlace = (a, b) => isObj(a) && isObj(b) && same(a.rects, b.rects) && worldOfRoom(a) === worldOfRoom(b);
  const placeKey = r => JSON.stringify([worldOfRoom(r), r && r.rects]);
  // Index access with an array guard per entry (never destructuring): a null or
  // non-array rect entry reads as no overlap instead of throwing (E7-8).
  const rectsOverlap = (ra, rb) => Array.isArray(ra) && Array.isArray(rb)
    && ra.some(a => Array.isArray(a) && rb.some(b => Array.isArray(b) && a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1]));
  const overlapsPlace = (a, b) => isObj(a) && isObj(b) && worldOfRoom(a) === worldOfRoom(b) && rectsOverlap(a.rects, b.rects);
  const ids = new Set([...shipped, ...Object.keys(mine.rooms), ...Object.keys(th.rooms)]);
  const takenIds = new Set([...shipped, ...Object.keys(mine.rooms)]); // ids a kept room may not take
  const roomTo = new Map(), usedExisting = new Set(), droppedRooms = new Set(), acceptedTheirs = [];
  // Every place already claimed in the output, by the room id that holds it: mine first, then
  // theirs as they are accepted. A room of theirs on a claimed place is that room (E4-3),
  // never a second room on the same cells the author gate would refuse.
  const claimedPlace = new Map();
  for (const [mid, mr] of Object.entries(mine.rooms)) if (!claimedPlace.has(placeKey(mr))) claimedPlace.set(placeKey(mr), mid);
  for (const [id, r] of Object.entries(th.rooms)) {
    const m = has(mine.rooms, id) ? mine.rooms[id] : undefined;
    if (m && (same(m, r) || samePlace(m, r))) { usedExisting.add(id); claimedPlace.set(placeKey(r), id); continue; }
    // Already merged under a different id? Rects are the room's place (a room id in a different
    // place is a different room, above), so the same rects under another id is the same room,
    // whether or not this id exists in mine (E4-3); step 4 then keeps or takes its tiles exactly
    // as for a same-id room. Two output rooms may share the same rects, though: recognise the
    // exact same room content first, and never hand the same existing room to two of theirs
    // rooms (E3-1: the second room then followed its door to the wrong room and reported a
    // false conflict) - the second instead follows the room that already claimed the place.
    const candidates = Object.entries(mine.rooms).filter(([mid, mr]) => mid !== id && !usedExisting.has(mid) && samePlace(mr, r));
    const existing = candidates.find(([, mr]) => same(mr, r)) || candidates[0];
    if (existing) { roomTo.set(id, existing[0]); usedExisting.add(existing[0]); claimedPlace.set(placeKey(r), existing[0]); continue; }
    if (claimedPlace.has(placeKey(r))) {
      const to = claimedPlace.get(placeKey(r));
      roomTo.set(id, to); droppedRooms.add(id);
      notes.push(`new room ${id} (theirs, ${r.name}): the same place as ${to}, so it was left out`);
      continue;
    }
    // Partly on a place already claimed: a conflicting version of that room, not a new one.
    const overlapMine = Object.entries(mine.rooms).find(([mid, mr]) => mid !== id && !usedExisting.has(mid) && overlapsPlace(mr, r));
    if (overlapMine) { roomTo.set(id, overlapMine[0]); usedExisting.add(overlapMine[0]); claimedPlace.set(placeKey(r), overlapMine[0]); continue; }
    const overlapTheirs = acceptedTheirs.find(a => a.world === worldOfRoom(r) && rectsOverlap(a.rects, r.rects));
    if (overlapTheirs) {
      roomTo.set(id, overlapTheirs.outId); droppedRooms.add(id);
      notes.push(`new room ${id} (theirs, ${r.name}): it overlaps ${overlapTheirs.outId}, so it was left out`);
      continue;
    }
    // A brand-new id nobody else has: kept as it is, no rename needed.
    if (!takenIds.has(id)) {
      claimedPlace.set(placeKey(r), id);
      acceptedTheirs.push({ world: worldOfRoom(r), rects: r.rects, outId: id });
      continue;
    }
    const letter = id[0];
    if (!letter) continue;
    // A room id is a district letter A, B or C and a number 1-99: when the district is full
    // there is no next free id (E3-7 minted A100, which no save can ever accept), so the room
    // is left out with a note, exactly as a foe is when all nine slots are used.
    let free = null;
    if (/^[ABC]$/.test(letter)) for (let n = 1; n <= 99 && !free; n++) if (!takenIds.has(`${letter}${n}`) && !ids.has(`${letter}${n}`)) free = `${letter}${n}`;
    if (!free) { roomTo.set(id, null); notes.push(`new room ${id} (theirs, ${r.name}): no free room id in district ${letter}, so it was left out`); continue; }
    roomTo.set(id, free); ids.add(free); takenIds.add(free);
    claimedPlace.set(placeKey(r), free);
    acceptedTheirs.push({ world: worldOfRoom(r), rects: r.rects, outId: free });
    notes.push(`new room ${id} (theirs, ${r.name}) is now ${free}`);
  }
  if (roomTo.size) {
    for (const id of droppedRooms) { delete th.rooms[id]; delete th.scenery[id]; delete th.overrides[id]; }
    // Every reference of theirs to a renamed or dropped room follows it (ROOMDATA-1): section
    // keys, doors, entries, `like`, lift and hatch targets, room flags. room-refs.js is the one
    // list of those places, so a new reference field cannot be missed here.
    const moved = remapRoomRefs(th, roomTo);
    // A door whose ends land on the same room after the rename (one end was recognised as
    // the room at that place, the other already named it) would be a self-door no save can
    // accept (E7-1): left out with a note, exactly like a door to a room mapped to null.
    for (const [a, b, na] of moved.selfDoors) notes.push(`door ${a}-${b} (theirs): both ends are now ${na}, so it was left out`);
  }

  // 4. rooms both of you changed. A room is made of parts (ROOM_PARTS): a part clashes only when
  // both of you have it and it differs. Their parts you do not have are always added; a clashing
  // part stays yours (ROOMDATA-5: one clash used to throw away every part of theirs, even ones
  // you never had). The room is listed in `conflicts` when any part clashed, with a note naming
  // the parts. With `takeTheirs`, a room with a clash is taken whole from theirs (E7-4): their
  // tiles never end up under your art layers, or the reverse.
  const roomIds = new Set([...Object.keys(th.rooms), ...Object.keys(th.overrides), ...Object.keys(th.scenery)]);
  const out = clone(mine);
  for (const id of roomIds) {
    const sections = ['rooms', 'overrides', 'scenery'];
    const clashed = [], added = [];
    const merged = {};
    for (const k of sections) {
      if (!has(th[k], id)) continue;
      if (!has(mine[k], id)) { merged[k] = th[k][id]; added.push(SECTION_PART[k]); continue; }
      if (same(th[k][id], mine[k][id])) continue;
      const r = mergeParts(mine[k][id], th[k][id], ROOM_PARTS[k]);
      merged[k] = r.value; clashed.push(...r.clashed); added.push(...r.added);
    }
    if (clashed.length) {
      conflicts.push(id);
      if (takeTheirs) {
        for (const k of sections) if (has(th[k], id)) out[k][id] = th[k][id]; else delete out[k][id];
        continue;
      }
      const c = unique(clashed), a = unique(added);
      notes.push(`room ${id}: you both changed its ${listWords(c)}, so yours ${c.length > 1 ? 'are' : 'is'} kept${a.length ? `; added from theirs: ${listWords(a)}` : ''}`);
    }
    for (const k of sections) if (has(merged, k)) out[k][id] = merged[k];
  }

  // 5. the rest: add what is new, keep yours on a clash
  Object.assign(out.sprites, th.sprites); // clashes were renamed above
  for (const [g, f] of Object.entries(th.foes)) {
    if (!has(out.foes, g) || same(out.foes[g], f)) out.foes[g] = f;
    else if (!sameDrawing(out.foes[g], f, 'sprite')) out.foes[g] = f; // renamed above, so this is new
    // else: the same foe under an identical drawing's other name -- keep the existing name
  }
  for (const k of ['blocks', 'reskins']) for (const [n, v] of Object.entries(th[k])) {
    if (!has(out[k], n)) out[k][n] = v;
    else if (!same(out[k][n], v)) notes.push(`${k === 'blocks' ? 'block' : 'redrawn game art'} ${n}: yours kept`);
  }
  const have = new Set(out.doors.map(d => JSON.stringify(d)));
  for (const d of th.doors) if (!have.has(JSON.stringify(d))) { out.doors.push(d); have.add(JSON.stringify(d)); }
  delete out.removed;
  out.version = 1;
  return { data: out, notes, conflicts };
}
