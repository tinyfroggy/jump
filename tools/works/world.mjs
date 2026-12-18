// Room author kit for The Unending Works. District files (tools/works/rooms-a.mjs, -b, -c) draw
// rooms with it; tools/works/author-works.mjs joins the doors and writes js/works/room-maps.js.
//
// Coordinates are room-local tiles (column c, row r) unless a name says "world". Every room starts
// as solid rock over its bounding box; authors carve air ('.') and place glyphs. Doors are carved
// by the author tool from DOOR_SPECS at the shared wall (both rooms get the same world rows/cols).
//
// Tile legend (collision):  # rock  % crumble  X cracked (any attack breaks)  = plank (one-way)
//   ^ v > < spikes  ~ slag  A hook anchor  G boss gate (closed during a fight)
//   H shutter (solid until its room flag is set, then air)  : ladder rung (air until its room flag
//   is set, then a plank; a column of rungs every 3 rows is a ladder)
// Entities: P wake spawn  r rest  n NPC  g gun  k hook  m module  l lever  j lift  u arch hatch
//   i lore plate  S sign  K boss anchor  c salvage crawler  e projectile eye  a suspended carrier
//   p piston worker  t hovering tracker  q choir unit
import { Grid } from '../chapter/grid.mjs';
import { CW, CH, RECTS, roomBox } from '../../js/works/world/layout.js';

export { CW, CH };
export const R = {};

export class RoomGrid extends Grid {
  constructor(id) {
    const b = roomBox(id);
    super(b.cols, b.rows, '#');
    this.id = id;
    this.box = b;
    // cell rectangles in room-local tiles: { c0, r0, c1, r1 } inclusive
    this.cells = RECTS[id].map(([x, y, w, h]) => ({
      c0: (x - b.x) * CW, r0: (y - b.y) * CH, c1: (x - b.x + w) * CW - 1, r1: (y - b.y + h) * CH - 1,
    }));
  }

  // Air everywhere inside cell rectangle i except a `wall`-thick rock border.
  hollow(i = 0, wall = 1) {
    const k = this.cells[i];
    return this.fill(k.c0 + wall, k.r0 + wall, k.c1 - wall, k.r1 - wall, '.');
  }

  air(c0, r0, c1, r1) { return this.fill(c0, r0, c1, r1, '.'); }
  rock(c0, r0, c1, r1) { return this.fill(c0, r0, c1, r1, '#'); }

  // A ladder: rungs (or conditional rungs ':') every 3 rows from r0 (top) down to r1, 2 wide.
  ladder(c, r0, r1, ch = '=', w = 2) {
    for (let r = r0; r <= r1; r += 3) this.fill(c, r, c + w - 1, r, ch);
    return this;
  }

  // undefined off the grid: the door tunnel's depth walk runs until it meets a non-rock tile.
  at(c, r) { return this.g[r]?.[c]; }
}

export const room = id => (R[id] = new RoomGrid(id));
