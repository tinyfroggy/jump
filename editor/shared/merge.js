// JUMP developer editors: add someone else's editor work (a friend's my-work.json or an exported
// jump-editor-data.json) to yours, without losing anything of yours.
//
//   mergeWork(mine, theirs, { shipped, takeTheirs }) -> { data, notes, conflicts }
//
// New things of theirs are added. A name both of you used for different things is renamed on their
// side (drawing `tree` -> `tree_2`, enemy 3 -> a free digit, new room A9 -> the next free A number),
// and every reference of theirs follows (enemies' drawings, blocks, reskins, art layers, room maps,
// doors). A room both of you changed (the same shipped room, or the same new room in the same place)
// is a conflict: listed in `conflicts`, kept as yours unless `takeTheirs` (its tiles and art layers
// then come from theirs). Their `removed` list (my-work.json) is ignored: nothing of yours is deleted.
// Merging the same work twice is safe: content already present under a renamed name (a drawing, an
// enemy, a block or a room from an earlier merge) is recognised, so the second merge changes nothing.
// Pure data in, data out (also used by tests in Node).

const MAPS = ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
const clone = o => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const norm = d => { const o = clone(d || {}); for (const k of MAPS) o[k] = o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? o[k] : {}; o.doors = Array.isArray(o.doors) ? o.doors : []; return o; };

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
  for (let i = 2; i <= limit; i++) { const suf = `_${i}`; const n = stem.slice(0, Math.max(0, 32 - suf.length)) + suf; if (map[n] !== undefined && JSON.stringify(map[n]) === j) return n; }
  return null;
}

export function mergeWork(mineIn, theirsIn, { shipped = [], takeTheirs = false } = {}) {
  const mine = norm(mineIn), th = norm(theirsIn), notes = [], conflicts = [];

  // 1. drawings: rename theirs on a clash, then follow everywhere on their side. A renamed drawing
  // must not land on an existing block name either: blocks share the drawing names in the editors,
  // and landing on one would silently make their tiles use that (different) block.
  const spriteTo = {}, takenS = new Set([...Object.keys(mine.sprites), ...Object.keys(th.sprites), ...Object.keys(mine.blocks), ...Object.keys(th.blocks)]);
  const nameLimit = takenS.size + Object.keys(mine.sprites).length + Object.keys(th.sprites).length + 10;
  for (const [n, s] of Object.entries(th.sprites)) {
    if (mine.sprites[n] && !same(mine.sprites[n], s)) {
      const existing = findCandidateKey(mine.sprites, n, s, nameLimit) || findSameKey(mine.sprites, s);
      if (existing) { spriteTo[n] = existing; continue; } // already merged under that name
      const n2 = uniqueName(n, takenS); takenS.add(n2); spriteTo[n] = n2; notes.push(`drawing ${n} (theirs) is now ${n2}`);
    }
  }
  const sp = n => spriteTo[n] || n;
  // Two blocks (or foes) are the same content when everything but their drawing's name matches
  // and those drawings are identical pictures: a re-merge may recognise a drawing under a
  // different identical name than the first merge chose, and must not duplicate its block/foe.
  const spriteContent = n => (n && (mine.sprites[n] || th.sprites[n])) || null;
  const sameDrawing = (a, b, field) => {
    if (!a || !b) return a === b;
    const { [field]: _a, ...ra } = a, { [field]: _b, ...rb } = b;
    if (!same(ra, rb)) return false;
    const ca = spriteContent(a[field]), cb = spriteContent(b[field]);
    return ca && cb ? same(ca, cb) : a[field] === b[field];
  };
  const findSameDrawingKey = (map, value, field) => Object.keys(map).find(k => sameDrawing(map[k], value, field));
  const findDrawingCandidate = (map, base, value, field, limit) => {
    const stem = base.replace(/_\d+$/, '');
    for (let i = 2; i <= limit; i++) { const suf = `_${i}`; const n = stem.slice(0, Math.max(0, 32 - suf.length)) + suf; if (map[n] !== undefined && sameDrawing(map[n], value, field)) return n; }
    return null;
  };
  if (Object.keys(spriteTo).length) {
    th.sprites = Object.fromEntries(Object.entries(th.sprites).map(([n, s]) => [sp(n), s]));
    th.blocks = Object.fromEntries(Object.entries(th.blocks).map(([n, b]) => [n, { ...b, art: sp(b.art) }]));
    for (const f of Object.values(th.foes)) if (f.sprite) f.sprite = sp(f.sprite);
    for (const k of Object.keys(th.reskins)) th.reskins[k] = sp(th.reskins[k]);
    for (const sc of Object.values(th.scenery)) for (const it of sc.items || []) if (it.art) it.art = sp(it.art);
  }

  // 1b. blocks: their own clash check (a block name used for different art/base behaviour), with
  // scenery tiles following the block rename -- never falling through to a same-named block of mine.
  const blockTo = {}, takenB = new Set([...Object.keys(mine.blocks), ...Object.keys(mine.sprites), ...Object.keys(th.blocks), ...Object.keys(th.sprites)]);
  for (const [n, b] of Object.entries(th.blocks)) {
    const desired = sp(n);
    const existing = findDrawingCandidate(mine.blocks, desired, b, 'art', nameLimit) || findSameDrawingKey(mine.blocks, b, 'art');
    if (existing) { blockTo[n] = existing; continue; } // already merged under that name
    if (!mine.blocks[desired]) { blockTo[n] = desired; continue; }
    const n2 = uniqueName(desired, takenB); takenB.add(n2); blockTo[n] = n2; notes.push(`block ${n} (theirs) is now ${n2}`);
  }
  th.blocks = Object.fromEntries(Object.entries(th.blocks).map(([n, b]) => [blockTo[n] || sp(n), b]));
  for (const sc of Object.values(th.scenery)) for (const k of Object.keys(sc.tiles || {})) { const v = sc.tiles[k]; sc.tiles[k] = v in blockTo ? blockTo[v] : sp(v); }

  // 2. enemies (digits 1-9 in the room maps)
  const glyphTo = {};
  for (const [g, f] of Object.entries(th.foes)) {
    if (!mine.foes[g] || same(mine.foes[g], f)) continue;
    const existing = findSameDrawingKey(mine.foes, f, 'sprite');
    if (existing) { glyphTo[g] = existing; continue; } // already merged under that digit
    const free = [...'123456789'].find(d => !mine.foes[d] && !th.foes[d] && !Object.values(glyphTo).includes(d));
    if (!free) { notes.push(`enemy ${g} (${f.name}, theirs): all nine enemy slots are used, so it was left out`); glyphTo[g] = null; continue; }
    glyphTo[g] = free; notes.push(`enemy ${g} (${f.name}, theirs) is now enemy ${free}`);
  }
  if (Object.keys(glyphTo).length) {
    const foes = {};
    for (const [g, f] of Object.entries(th.foes)) if (glyphTo[g] !== null) foes[glyphTo[g] || g] = f;
    th.foes = foes;
    const remap = rows => (rows || []).map(r => [...r].map(c => (c in glyphTo ? (glyphTo[c] || '.') : c)).join(''));
    for (const r of Object.values(th.rooms)) r.map = remap(r.map);
    for (const o of Object.values(th.overrides)) o.map = remap(o.map);
  }

  // 3. new rooms: the same id in a different place is a different room -> the next free number
  const ids = new Set([...shipped, ...Object.keys(mine.rooms), ...Object.keys(th.rooms)]);
  const roomTo = {};
  for (const [id, r] of Object.entries(th.rooms)) {
    const m = mine.rooms[id];
    if (!m || same(m, r) || same(m.rects, r.rects)) continue;
    // Already merged under a different id? Rects are the room's place (a room id in a different
    // place is a different room, above), so the same rects under another id is the same room;
    // step 4 then keeps or takes its tiles exactly as for a same-id room.
    const existing = Object.entries(mine.rooms).find(([mid, mr]) => mid !== id && same(mr.rects, r.rects));
    if (existing) { roomTo[id] = existing[0]; continue; }
    const letter = id[0];
    let n = 1; while (ids.has(`${letter}${n}`)) n++;
    roomTo[id] = `${letter}${n}`; ids.add(roomTo[id]);
    notes.push(`new room ${id} (theirs, ${r.name}) is now ${roomTo[id]}`);
  }
  if (Object.keys(roomTo).length) {
    const rid = id => roomTo[id] || id;
    th.rooms = Object.fromEntries(Object.entries(th.rooms).map(([id, r]) => [rid(id), r]));
    th.scenery = Object.fromEntries(Object.entries(th.scenery).map(([id, s]) => [rid(id), s]));
    th.overrides = Object.fromEntries(Object.entries(th.overrides).map(([id, o]) => [rid(id), o]));
    th.doors = th.doors.map(([a, b, o]) => [rid(a), rid(b), o]);
    for (const r of Object.values(th.rooms)) if (r.entries && typeof r.entries === 'object' && !Array.isArray(r.entries)) r.entries = Object.fromEntries(Object.entries(r.entries).map(([k, v]) => [rid(k), v]));
  }

  // 4. rooms both of you changed: conflicts (a room = its tiles and its art layers)
  const roomIds = new Set([...Object.keys(th.rooms), ...Object.keys(th.overrides), ...Object.keys(th.scenery)]);
  const out = clone(mine);
  for (const id of roomIds) {
    const parts = ['rooms', 'overrides', 'scenery'];
    const clash = parts.some(k => th[k][id] && mine[k][id] && !same(th[k][id], mine[k][id]));
    if (clash) conflicts.push(id);
    const take = !clash || takeTheirs;
    for (const k of parts) if (th[k][id] && take) out[k][id] = th[k][id];
  }

  // 5. the rest: add what is new, keep yours on a clash
  Object.assign(out.sprites, th.sprites); // clashes were renamed above
  for (const [g, f] of Object.entries(th.foes)) {
    if (!out.foes[g] || same(out.foes[g], f)) out.foes[g] = f;
    else if (!sameDrawing(out.foes[g], f, 'sprite')) out.foes[g] = f; // renamed above, so this is new
    // else: the same foe under an identical drawing's other name -- keep the existing name
  }
  for (const k of ['blocks', 'reskins']) for (const [n, v] of Object.entries(th[k])) {
    if (!out[k][n]) out[k][n] = v;
    else if (!same(out[k][n], v)) notes.push(`${k === 'blocks' ? 'block' : 'redrawn game art'} ${n}: yours kept`);
  }
  const have = new Set(out.doors.map(d => JSON.stringify(d)));
  for (const d of th.doors) if (!have.has(JSON.stringify(d))) { out.doors.push(d); have.add(JSON.stringify(d)); }
  delete out.removed;
  out.version = 1;
  return { data: out, notes, conflicts };
}
