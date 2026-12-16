// Moving a new room to another spot on the world map (Room editor › Move on the map). Plain data, no
// page needed, so the tests run it in node. The door geometry is the same as
// tools/works/author-works.mjs: two rooms can have a door when their cell rectangles share a wall.

import { remapRoomRefs } from '../shared/room-refs.js';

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

// The rectangles of room `id` with its top-left corner at x, y.
export function shiftedRects(rects, x, y) {
  const x0 = Math.min(...rects.map(r => r[0])), y0 = Math.min(...rects.map(r => r[1]));
  return rects.map(([rx, ry, w, h]) => [rx - x0 + x, ry - y0 + y, w, h]);
}

// Can room `id` (one of the editor's new rooms) go with its top-left corner at x, y? The spot may
// overlap the room's own old place, never another room. Returns null when it can, else why not.
export function whyNotHere(data, shipped, id, x, y) {
  const room = data.rooms[id];
  if (!room) return 'Only your new rooms can be moved: a shipped room keeps its place in the game.';
  const moved = shiftedRects(room.rects, x, y);
  if (moved.some(([rx, ry]) => rx < 0 || ry < 0)) return 'That spot is off the map.';
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const ids = sameWorldIds(data, shipped, id);
  const hit = ids.find(o => o !== id && rectsOf(o).some(r => moved.some(m => overlap(m, r))));
  return hit ? `That spot overlaps ${hit}.` : null;
}

// Moves room `id` (changes `data`). Its map, enemies, items and art layers move with it; they are
// stored inside the room. Doors to rooms it no longer touches are removed. A door whose wall
// changed starts again at the default place on the new wall (its size and shutter are kept). With
// no door left, one is added to the first room it now touches, as for a new room.
// Returns { ok, why } or { ok: true, dropped: [ids], kept: [ids], added: id | null }.
export function moveRoom(data, shipped, id, x, y) {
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
      const o = d[2] || {}, keep = {};
      if (o.size) keep.size = o.size;
      if (o.shutter) keep.shutter = o.shutter;
      d[2] = keep;
    }
    kept.push(other);
    return true;
  });
  let added = null;
  if (!kept.length) {
    added = ids.find(o => o !== id && wallBetween(rectsOf(id), rectsOf(o))) || null;
    if (added) data.doors.push([id, added, {}]);
  }
  return { ok: true, dropped, kept, added };
}
