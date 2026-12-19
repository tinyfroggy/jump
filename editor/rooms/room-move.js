// Moving a new room to another spot on the world map (Room editor › Move on the map). Plain data, no
// page needed, so the tests run it in node. The door geometry is the same as
// tools/works/author-works.mjs: two rooms can have a door when their cell rectangles share a wall.

import { remapRoomRefs } from '../shared/room-refs.js';
import { normalizeDoor, checkDoor, startAgain, CELL_W, CELL_H } from './door-drag.js';
import { RECTS } from '../../js/works/world/layout.js';

const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

// The shared wall of two rooms, given as lists of [x, y, w, h] cell rectangles; null if none.
// orient 'V' or 'H': only that kind of wall (two rooms can share a side wall and a floor).
export function wallBetween(rectsA, rectsB, orient) {
  for (const [ax, ay, aw, ah] of rectsA) for (const [bx, by, bw, bh] of rectsB) {
    if (orient !== 'H' && (ax + aw === bx || bx + bw === ax)) {
      const y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
      if (y1 > y0) return { orient: 'V', line: ax + aw === bx ? bx : ax, aLeft: ax + aw === bx, cells: range(y0, y1) };
    }
    if (orient !== 'V' && (ay + ah === by || by + bh === ay)) {
      const x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw);
      if (x1 > x0) return { orient: 'H', line: ay + ah === by ? by : ay, aTop: ay + ah === by, cells: range(x0, x1) };
    }
  }
  return null;
}

const overlap = ([ax, ay, aw, ah], [bx, by, bw, bh]) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
const isObjRoom = o => !!o && typeof o === 'object' && !Array.isArray(o);

// The world (separate map) a room belongs to: its own `world` for a new room, 'main' for a
// shipped room (E5-3: each map has its own grid, so overlap and door logic is per-world).
export const worldOfRoomId = (data, i) => {
  const r = data && data.rooms && data.rooms[i];
  return r && typeof r.world === 'string' && r.world ? r.world : 'main';
};
const sameWorldIds = (data, shipped, id) => {
  const w = worldOfRoomId(data, id);
  return [...Object.keys(shipped || {}).filter(i => !(data.rooms || {})[i]), ...Object.keys(data.rooms || {})]
    .filter(o => worldOfRoomId(data, o) === w);
};

// Deletes new room `id` from editor data (E4-11): the room, its art layers and any override
// entry under the same id, and every door naming it. Leaving the scenery behind orphaned the
// room id in the saved data, and the author gate then refused every later save. Other rooms'
// entries naming it go too (E5-9): a dangling entry key fails every save with no editor fix.
export function deleteRoomData(data, id) {
  if (!data || !id) return data;
  if (Array.isArray(data.doors)) data.doors = data.doors.filter(d => Array.isArray(d));
  // Every other reference to it goes too (editor/shared/room-refs.js): entries, a `like`, a
  // lift or hatch going there. By hand, only doors and entries were cleared, and a lift to the
  // deleted room was left to crash the game when ridden (NEW-rooms-data-3).
  remapRoomRefs(data, new Map([[id, null]]));
  return data;
}

// Deletes several rooms (a whole separate map) through the one deletion path above, so no
// reference to any of them is left behind in entries, likes, lifts or overrides (RDA-9: the
// old hand-rolled deleteMap left those to fail every later save).
export function deleteRoomsData(data, ids) {
  for (const id of ids || []) deleteRoomData(data, id);
  return data;
}

export const ROOM_ID_RE = /^[ABC][0-9]{1,2}$/;

// Renames a new room's id everywhere (doors, entries, likes, lift/lever flags, art layers)
// through remapRoomRefs, so nothing points at the old id or at a different room (M2). The new
// id must look like a room id (A/B/C + number), still be that room, and be free in every
// section; a rename onto an existing key is refused before anything changes. The room's
// display name is not touched (the editor edits that separately). Returns { ok, why? }.
export function renameRoomData(data, oldId, newId) {
  if (!data || !isObjRoom(data.rooms) || !data.rooms[oldId]) return { ok: false, why: 'Only your new rooms can be renamed.' };
  if (oldId === newId) return { ok: false, why: `${newId} is already this room's id.` };
  if (!ROOM_ID_RE.test(newId || '')) return { ok: false, why: 'A room id is a letter A, B or C and a number, like A9.' };
  // A shipped room's id (RECTS) is taken even though it appears in no editor-data section:
  // accepting it made the author refuse every later save (V1-rooms-world-1).
  if (Object.hasOwn(RECTS, newId)) return { ok: false, why: `${newId} is already used by a room in the game.` };
  for (const section of ['rooms', 'overrides', 'scenery']) {
    if (isObjRoom(data[section]) && Object.hasOwn(data[section], newId))
      return { ok: false, why: `${newId} is already used by another room.` };
  }
  // An entries key with the new id would be overwritten when the old key moves onto it.
  for (const r of Object.values(data.rooms)) {
    if (isObjRoom(r) && isObjRoom(r.entries) && Object.hasOwn(r.entries, newId) && Object.hasOwn(r.entries, oldId))
      return { ok: false, why: `${newId} already names an arrival spot in a room that also names ${oldId}.` };
  }
  remapRoomRefs(data, new Map([[oldId, newId]]));
  return { ok: true };
}

// The rectangles of room `id` with its top-left corner at x, y.
export function shiftedRects(rects, x, y) {
  const x0 = Math.min(...rects.map(r => r[0])), y0 = Math.min(...rects.map(r => r[1]));
  return rects.map(([rx, ry, w, h]) => [rx - x0 + x, ry - y0 + y, w, h]);
}

// The other rooms of `id`'s map that lie on any cell of `rects`.
export function roomsUnder(data, shipped, id, rects) {
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  return sameWorldIds(data, shipped, id).filter(o => o !== id && rectsOf(o).some(r => rects.some(m => overlap(m, r))));
}

// Can room `id` (one of the editor's new rooms) go with its top-left corner at x, y? The spot may
// overlap the room's own old place, never another room. Returns null when it can, else why not.
export function whyNotHere(data, shipped, id, x, y) {
  const room = data.rooms[id];
  if (!room) return 'Only your new rooms can be moved: a shipped room keeps its place in the game.';
  const moved = shiftedRects(room.rects, x, y);
  if (moved.some(([rx, ry]) => rx < 0 || ry < 0)) return 'That spot is off the map.';
  const [hit] = roomsUnder(data, shipped, id, moved);
  return hit ? `That spot overlaps ${hit}.` : null;
}

// The inward ray behind a door candidate in one room, for checkDoor (door-drag.js): step
// tiles inside from the wall, i-th tile of the opening. `lines` may be strings or char rows.
function inwardFor(lines, rects, side, wall, cand) {
  const vert = wall.orient === 'V';
  const bx = Math.min(...rects.map(r => r[0])), by = Math.min(...rects.map(r => r[1]));
  const wallLocal = vert ? (side === 'R' ? wall.line * CELL_W - bx * CELL_W - 1 : wall.line * CELL_W - bx * CELL_W)
    : (side === 'B' ? wall.line * CELL_H - by * CELL_H - 1 : wall.line * CELL_H - by * CELL_H);
  const dc = side === 'L' ? 1 : side === 'R' ? -1 : 0, dr = side === 'T' ? 1 : side === 'B' ? -1 : 0;
  const cellWorld = wall.cells[cand.cell], len = vert ? CELL_H : CELL_W;
  return (step, i) => {
    const along = cellWorld * len + cand.off + i - (vert ? by * CELL_H : bx * CELL_W);
    const c = vert ? wallLocal + dc * step : along, r = vert ? along : wallLocal + dr * step;
    const row = lines[r];
    return row ? row[c] : undefined;
  };
}

// Would the build accept a default door between `id` and `other`, given both rooms' tile
// lines (`gridOf(roomId)`)? The one door rule (editor/rooms/door-drag.js checkDoor, mirrored
// by the author tool): an auto-added door on move/place must pass it, or the room lands next
// to a neighbour with a door into a rock pocket (RDA-5/6). Without lines for either room the
// check cannot run and the door is allowed, as before.
export function autoDoorOk(data, shipped, id, other, gridOf) {
  if (!gridOf) return true;
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const w = wallBetween(rectsOf(id), rectsOf(other));
  if (!w) return false;
  const linesA = gridOf(id), linesB = gridOf(other);
  if (!linesA || !linesB) return true;
  const cand = normalizeDoor({}, w);
  const side = w.orient === 'V' ? (w.aLeft ? 'R' : 'L') : (w.aTop ? 'B' : 'T');
  const opp = { L: 'R', R: 'L', T: 'B', B: 'T' }[side];
  return checkDoor(cand, w, { others: [], inward: [inwardFor(linesA, rectsOf(id), side, w, cand), inwardFor(linesB, rectsOf(other), opp, w, cand)] }).ok;
}

// A brand-new room's default map of w x h screens (rock border and floor, air inside), as
// createRoom draws it. Used to preview doors for a rect that does not exist yet.
export function defaultRoomLines(w, h) {
  const cols = w * CELL_W, rows = h * CELL_H;
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 || c === 0 || c === cols - 1 || r >= rows - 2) ? '#' : '.').join(''));
}

// Which doors would the build accept for a hypothetical room with rect [x, y, w, h] on map
// `world`? Returns { linked: [ids], refused: [ids] } using the same gate autoDoorOk applies
// on placement (checkDoor on both rooms' tiles; the hypothetical room's tiles are the
// default new-room map). This is the placement preview's single source (V1-rooms-world-6):
// the world-map label must promise exactly the doors createRoom will make. `gridOf(roomId)`
// gives an existing room's tile lines; without it (or null lines) doors are assumed accepted.
export function doorsForRect(data, shipped, world, rect, gridOf = null) {
  const linked = [], refused = [];
  if (!rect || rect.length < 4) return { linked, refused };
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const ids = [...Object.keys(shipped || {}).filter(i => !(data.rooms || {})[i]), ...Object.keys(data.rooms || {})]
    .filter(o => worldOfRoomId(data, o) === world);
  const mine = defaultRoomLines(Math.max(1, rect[2]), Math.max(1, rect[3]));
  for (const other of ids) {
    const w = wallBetween([rect], rectsOf(other));
    if (!w) continue;
    let ok = true;
    if (gridOf) {
      const linesB = gridOf(other);
      if (linesB) {
        const cand = normalizeDoor({}, w);
        const side = w.orient === 'V' ? (w.aLeft ? 'R' : 'L') : (w.aTop ? 'B' : 'T');
        const opp = { L: 'R', R: 'L', T: 'B', B: 'T' }[side];
        ok = checkDoor(cand, w, { others: [], inward: [inwardFor(mine, [rect], side, w, cand), inwardFor(linesB, rectsOf(other), opp, w, cand)] }).ok;
      }
    }
    (ok ? linked : refused).push(other);
  }
  return { linked, refused };
}

// Moves room `id` (changes `data`). Its map, enemies, items and art layers move with it; they are
// stored inside the room. Doors to rooms it no longer touches are removed. A door whose wall
// changed starts again at the default place on the new wall (its size and shutter are kept). A
// door is also added to every room it now touches that has none yet, as for a new room (BEG-4,
// V1-rooms-world-3: keeping one door must not stop a new neighbour getting its door).
// Returns { ok, why } or { ok: true, dropped: [ids], kept: [ids], added: id | null,
//   addedAll: [ids], refused: [ids] } (added is the first of addedAll, kept for existing
//   callers; refused lists neighbours a door was not auto-added to because the build would
//   refuse it — only when opts.gridOf is given).
export function moveRoom(data, shipped, id, x, y, opts = {}) {
  const why = whyNotHere(data, shipped, id, x, y);
  if (why) return { ok: false, why };
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const ids = sameWorldIds(data, shipped, id);
  const mineDoor = d => d[0] === id || d[1] === id;
  const before = new Map((data.doors || []).filter(mineDoor).map(d => [d, JSON.stringify(wallBetween(rectsOf(d[0]), rectsOf(d[1])))]));
  data.rooms[id].rects = shiftedRects(data.rooms[id].rects, x, y);
  const dropped = [], kept = [];
  data.doors = (data.doors || []).filter(d => {
    if (!mineDoor(d)) return true;
    const other = d[0] === id ? d[1] : d[0];
    if (worldOfRoomId(data, other) !== worldOfRoomId(data, id)) { dropped.push(other); return false; }
    const wall = wallBetween(rectsOf(d[0]), rectsOf(d[1]));
    if (!wall) { dropped.push(other); return false; }
    if (JSON.stringify(wall) !== before.get(d)) {
      d[2] = startAgain(d[2], wall.orient);
    }
    kept.push(other);
    return true;
  });
  let addedAll = [], refused = [];
  {
    // A door to every room the moved room now shares a wall with that has none yet (BEG-4) —
    // whether or not another door was kept (V1-rooms-world-3) — gated by the one door rule
    // when the caller can supply both rooms' tiles (opts.gridOf).
    const linked = new Set(kept);
    const touching = ids.filter(o => o !== id && wallBetween(rectsOf(id), rectsOf(o)));
    for (const to of touching) {
      if (linked.has(to)) continue;
      if (opts.gridOf && !autoDoorOk(data, shipped, id, to, opts.gridOf)) { refused.push(to); continue; }
      addedAll.push(to);
      data.doors.push([id, to, {}]);
    }
  }
  return { ok: true, dropped, kept, added: addedAll[0] || null, addedAll, refused };
}
