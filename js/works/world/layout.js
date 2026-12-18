// JUMP — The Unending Works: world layout. Shared by the game (map screen, room meta) and the room
// author tool (tools/works/author-works.mjs).
//
// The world is a grid of cells; one cell is one camera view (CW x CH tiles). Every room is one or
// more cell rectangles [x, y, w, h]; its tile map spans the bounding box of its rectangles (cells
// outside them are solid rock). Two rooms joined by a door share a wall in this grid, so the map
// and the geography agree. Exceptions (recorded in docs/works/DEVIATIONS.md):
//   - A7 <-> C7 is a lift through a shaft (cells SHAFT), not a door.
//   - B3 <-> C3 is the maintenance arch: a crawl duct behind C5's machinery, drawn dashed on the map.
import { WORKS_ZONES, ZONES } from '../../env/zones.js';
import { CUSTOM, customRoomIds } from '../custom/custom.js';
import { TILE } from '../../config.js';

export const CW = 30, CH = 17;

// The one solid-rock tile list, shared by the game (collision in run/run-room.js), the room
// editor (door tunnelling in editor/rooms/door-drag.js) and the author tool (door carving in
// tools/works/author-works.mjs and tools/works/custom-apply.mjs). Four hand-copied lists had
// drifted (the author's omitted Y and H), so a reinforced tile behind a door passed every
// gate and then stayed solid in the game (RDA-4). Y is reinforced rock and H is a shutter
// tile: both are solid, and a door tunnel must carve through them exactly like plain rock.
export const SOLID_TILES = ['#', '%', 'X', 'Y', 'A', 'G', 'H'];
export const SOLID_TILE_SET = new Set(SOLID_TILES);

// The wake spawn a room's map gives the player, in pixels { x, bottom }: the game walks
// the map in reading order and every 'P' overwrites the last, so with two or more P
// tiles the LAST one is the spawn. One helper shared by the game (parseRoom in
// run/run-room.js) and the door judge (doorLanding's scan-null fallback in
// door-carve.js), so they can never disagree about which P a hazard return or respawn
// lands on (V9-COV-1). Rows may be strings or char arrays. Null when the map has no P.
export function wakeSpawn(lines) {
  let spawn = null;
  (lines || []).forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] === 'P') spawn = { x: c * TILE + TILE / 2, bottom: (r + 1) * TILE };
  });
  return spawn;
}

export const DISTRICTS = Object.fromEntries(Object.entries(WORKS_ZONES).map(([id, zone]) => {
  const { name, motto } = ZONES[zone];
  return [id, { name, motto, zone }];
}));

export const RECTS = {
  A1: [[1, 10, 1, 1]],
  A2: [[2, 10, 2, 1]],
  A3: [[4, 9, 1, 2]],
  A4: [[5, 9, 1, 1]],
  A5: [[4, 11, 2, 1]],
  A6: [[2, 11, 2, 1]],
  A7: [[6, 9, 1, 3]],
  A8: [[2, 12, 2, 1]],
  B1: [[7, 9, 2, 1], [9, 0, 1, 10]],
  B2: [[2, 0, 7, 1]],
  B3: [[4, 1, 2, 1]],
  B4: [[2, 1, 2, 2]],
  B5: [[3, 3, 1, 7]],
  B6: [[0, 1, 2, 2]],
  B7: [[4, 2, 5, 1]],
  B8: [[4, 3, 5, 1]],
  C1: [[5, 8, 1, 1]],
  C2: [[5, 6, 1, 2]],
  C3: [[5, 5, 1, 1]],
  C4: [[4, 5, 1, 4]],
  C5: [[4, 4, 3, 1]],
  C6: [[7, 4, 1, 2]],
  C7: [[6, 5, 1, 2]],
  C8: [[7, 6, 2, 2]],
  C9: [[8, 4, 1, 2]], // MV-04: the Clerk's Office, an optional mini-boss arena behind C6
  A13: [[7, 11, 1, 1]], // the Weighing Hall, an optional mini-boss arena off the bottom of A7
  B13: [[6, 1, 1, 1]], // the Mending Loft, an optional mini-boss arena off the east end of B3
  C13: [[8, 8, 1, 1]], // the Bell Chapel, an optional mini-boss arena under C8, entered from the B1 spine
  B14: [[10, 7, 3, 1]], // the Tolling Walk, a trap gallery off the east wall of the B1 spine
  B15: [[13, 7, 1, 1]], // the Scriptorium, an optional mini-boss arena at the end of the Tolling Walk
};
// New rooms drawn in the room editor (./custom.js): their cell rectangles join the world grid.
// A malformed room (not an object, or rects that are not whole cells on the map) adds nothing
// here: the author tool reports it by name (tools/works/custom-apply.mjs) instead of this
// module crashing on it at import time.
export const validRects = rects => Array.isArray(rects) && rects.length > 0
  && rects.every(r => Array.isArray(r) && r.length >= 4 && r.slice(0, 4).every(Number.isInteger) && r[0] >= 0 && r[1] >= 0 && r[2] >= 1 && r[3] >= 1);
for (const id of customRoomIds()) {
  const room = CUSTOM.rooms && CUSTOM.rooms[id];
  if (!RECTS[id] && room && validRects(room.rects)) RECTS[id] = room.rects;
}
export const SHAFT = [[6, 7, 1, 2]]; // the A7-C7 lift shaft (no room; drawn on the map)

// Bounding box of a room in cells and its tile origin in world tiles.
export function roomBox(id) {
  const rs = RECTS[id];
  const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
  const x1 = Math.max(...rs.map(r => r[0] + r[2])), y1 = Math.max(...rs.map(r => r[1] + r[3]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, ox: x0 * CW, oy: y0 * CH, cols: (x1 - x0) * CW, rows: (y1 - y0) * CH };
}

// True when the world tile (wc, wr) lies inside one of the room's cell rectangles.
export function inRoomCells(id, wc, wr) {
  return RECTS[id].some(([x, y, w, h]) => wc >= x * CW && wc < (x + w) * CW && wr >= y * CH && wr < (y + h) * CH);
}

export const ROOM_IDS = Object.keys(RECTS);
