// Every place in the editors' data (js/works/custom/custom.js) that names a room by its id, in one
// list. Code that renames or drops rooms (editor/shared/merge.js) goes through remapRoomRefs, so a
// reference can never be left pointing at the old id, or at a different room that now holds it.
//
// What names a room:
//   section keys   rooms[id], overrides[id], scenery[id]
//   doors          [a, b, options]: both ends
//   rooms[id]      like, ambience (a room whose sound is borrowed), entries (keyed by the room the
//                  player comes from), cond (flags such as 'shutter:B1'), params (below)
//   overrides[id]  params (below)
//   scenery[id]    likeWall (a room whose painted back wall is borrowed)
//   params         j / u: [{ to: room }] (lifts and hatches), l: [flag] (levers)
//   flags          '<kind>:<room>' ('shutter:B1', 'ladder:A2', 'lift:C7'): a flag minted for one
//                  room, so a renamed room takes its flags along
//
// Every field a room, an override or an art-layers entry may hold is listed below with what it
// holds (null: no room in it). tests/editor/room-refs.test.mjs fails for a field documented in
// custom.js that is missing here, so a new field has to be sorted before it can be merged.
// Pure data, no DOM (used by the editors and by tests in Node).

export const REF = { ROOM: 'room', ROOM_KEYS: 'room-keys', PARAMS: 'params', FLAGS: 'flags' };

export const ROOM_FIELDS = {
  name: null, rects: null, map: null, world: null, start: null, worldName: null,
  boss: null, traps: null, music: null, foeParams: null,
  like: REF.ROOM, ambience: REF.ROOM,
  entries: REF.ROOM_KEYS,
  params: REF.PARAMS,
  cond: REF.FLAGS,
};
export const OVERRIDE_FIELDS = { map: null, params: REF.PARAMS, foeParams: null };
export const SCENERY_FIELDS = { hideSky: null, hideWall: null, sky: null, edgeShadows: null, likeWall: REF.ROOM, likeWallFit: null, items: null, tiles: null };
// params glyphs that hold room references; every other glyph's settings (signs, lore, NPCs,
// guns, modules) never name a room.
export const PARAM_REFS = { j: 'to', u: 'to', l: 'flag' };
// The sections keyed by room id.
export const ROOM_SECTIONS = ['rooms', 'overrides', 'scenery'];

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const FLAG_RE = /^([a-z][a-z0-9_-]*):([ABC][0-9]{1,2})$/;

// The room a flag belongs to ('shutter:B1' -> B1), or null.
export const flagRoom = flag => { const m = typeof flag === 'string' ? FLAG_RE.exec(flag) : null; return m ? m[2] : null; };

// Calls visit(ref) for every room reference inside one room-ish entry (a rooms / overrides value).
// ref: { field, id, set(v) } where set(null) removes the reference (the field, the entry or the
// `to`), and set('X') points it at room X.
// A key reference (entries) is moved when `finish` runs, all keys of one object at once, so
// renaming A9 -> A10 and A10 -> A11 in the same object never overwrites one with the other.
function visitEntry(entry, fields, visit, finish) {
  if (!isObj(entry)) return;
  for (const [field, kind] of Object.entries(fields)) {
    if (!kind || !Object.hasOwn(entry, field)) continue;
    const v = entry[field];
    if (kind === REF.ROOM) {
      if (typeof v === 'string') visit({ field, id: v, set: to => { if (to === null) delete entry[field]; else entry[field] = to; } });
    } else if (kind === REF.ROOM_KEYS) {
      if (!isObj(v)) continue;
      const moves = new Map();
      for (const k of Object.keys(v)) visit({ field: `${field}.${k}`, id: k, key: true, set: to => { moves.set(k, to); } });
      finish.push(() => {
        if (!moves.size) return;
        entry[field] = Object.fromEntries(Object.entries(v).map(([k, val]) => [moves.has(k) ? moves.get(k) : k, val]).filter(([k]) => k !== null));
      });
    } else if (kind === REF.FLAGS) {
      if (!isObj(v)) continue;
      for (const k of Object.keys(v)) visitFlag(v, k, `${field}.${k}`, visit);
    } else if (kind === REF.PARAMS) {
      if (!isObj(v)) continue;
      for (const [glyph, what] of Object.entries(PARAM_REFS)) {
        const list = v[glyph];
        if (!Array.isArray(list)) continue;
        list.forEach((p, i) => {
          if (what === 'flag') visitFlag(list, i, `${field}.${glyph}[${i}]`, visit);
          else if (isObj(p) && typeof p.to === 'string') visit({ field: `${field}.${glyph}[${i}].to`, id: p.to, set: to => { if (to === null) delete p.to; else p.to = to; } });
        });
      }
    }
  }
}
// A flag names its room after the colon. Dropping the room leaves the flag as it is: it is a
// name, and the lever or shutter holding it still works on its own.
function visitFlag(holder, key, field, visit) {
  const room = flagRoom(holder[key]);
  if (!room) return;
  const kind = holder[key].slice(0, holder[key].indexOf(':'));
  visit({ field, id: room, flag: true, set: to => { if (to !== null) holder[key] = `${kind}:${to}`; } });
}

// Every room reference in editor data: [{ where, field, id, set }]. `where` is the section and
// key holding it ('rooms.A9', 'overrides.C7', 'doors[2]').
// Setting a key reference takes effect once the list's finish() runs (remapRoomRefs does).
export function roomRefs(data) {
  const out = [], finish = [];
  out.finish = () => { for (const f of finish) f(); finish.length = 0; };
  if (!isObj(data)) return out;
  for (const [section, fields] of [['rooms', ROOM_FIELDS], ['overrides', OVERRIDE_FIELDS], ['scenery', SCENERY_FIELDS]]) {
    if (!isObj(data[section])) continue;
    for (const [id, entry] of Object.entries(data[section])) visitEntry(entry, fields, ref => out.push({ where: `${section}.${id}`, ...ref }), finish);
  }
  if (Array.isArray(data.doors)) data.doors.forEach((d, i) => {
    if (!Array.isArray(d)) return;
    for (const end of [0, 1]) if (typeof d[end] === 'string') out.push({ where: `doors[${i}]`, field: end, id: d[end], door: true, set: to => { d[end] = to; } });
  });
  return out;
}

// Room fields no list above knows (a field added to the data without sorting it here).
export function unknownRoomFields(data) {
  const out = [];
  for (const [section, fields] of [['rooms', ROOM_FIELDS], ['overrides', OVERRIDE_FIELDS], ['scenery', SCENERY_FIELDS]]) {
    if (!isObj(data && data[section])) continue;
    for (const [id, entry] of Object.entries(data[section])) if (isObj(entry)) for (const f of Object.keys(entry)) if (!Object.hasOwn(fields, f)) out.push(`${section}.${id}.${f}`);
  }
  return out;
}

// Renames and drops rooms everywhere in `data` (changed in place). `to` maps an old id to its new
// id, or to null when the room is gone. Ids not in `to` stay. Returns what happened to the doors,
// so the caller can say so: { dropped: [[a, b]] (an end is gone), selfDoors: [[a, b, id]] (both
// ends are now the same room) }; both kinds are removed.
export function remapRoomRefs(data, to) {
  const res = { dropped: [], selfDoors: [] };
  if (!isObj(data) || !to || !to.size) return res;
  // A rename target must be free: renaming onto a key that stays would silently overwrite
  // that room in the section re-key below (RDA A6). Refuse before anything changes; the
  // merge machinery allocates fresh ids, so this only stops a careless direct caller.
  for (const [from, target] of to) {
    if (target === null || target === from) continue;
    for (const section of ROOM_SECTIONS) {
      if (isObj(data[section]) && Object.hasOwn(data[section], target) && !to.has(target)) {
        res.errors = [...(res.errors || []), `${section}.${target} already exists (rename ${from} -> ${target})`];
      }
    }
  }
  if (res.errors) return res;
  const rid = id => (typeof id === 'string' && to.has(id) ? to.get(id) : id);
  // 1. the references inside entries (before the keys move, while every entry is reachable)
  const refs = roomRefs(data);
  for (const ref of refs) if (!ref.door && to.has(ref.id)) ref.set(to.get(ref.id));
  refs.finish();
  // 2. doors: both ends, a door to a room that is gone goes too
  if (Array.isArray(data.doors)) data.doors = data.doors.flatMap(d => {
    if (!Array.isArray(d)) return [d];
    const [a, b, ...rest] = d;
    if (rid(a) === null || rid(b) === null) { if (to.has(a) || to.has(b)) res.dropped.push([a, b]); return []; }
    const na = rid(a), nb = rid(b);
    if (na === nb && (to.has(a) || to.has(b))) { res.selfDoors.push([a, b, na]); return []; }
    return [[na, nb, ...rest]];
  });
  // 3. the section keys (a room mapped to null is gone, with its tiles and art layers)
  for (const section of ROOM_SECTIONS) {
    if (!isObj(data[section])) continue;
    data[section] = Object.fromEntries(Object.entries(data[section]).map(([id, v]) => [rid(id), v]).filter(([k]) => k !== null));
  }
  return res;
}
