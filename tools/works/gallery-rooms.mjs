// Pure room-compose logic of the gallery capture (tools/works/gallery.mjs), kept importable for
// tests without launching a browser.
import { MAPS } from '../../js/works/room-maps.js';
import { RECTS, CW, CH, roomBox } from '../../js/works/world/layout.js';
import { DOOR_TABLE } from '../../js/works/room-maps.js';
import { FOE_OF } from '../../js/works/foes/roles.js';

export const SOLID = new Set(['#', 'X', 'Y', 'H', 'G']);
export const FLOOR = new Set(['#', '=', 'X', 'Y']);
export const HAZ = new Set(['^', 'v', '>', '<', '~']);
export const ITEM = new Set(['g', 'm', 'k', 'i']);
// Every foe glyph the game registers (built-in and editor-made), never a hand-kept list:
// a new foe is avoided as a placement hazard the moment it joins FOE_OF (R-DEVX-1).
export const FOE = new Set(Object.keys(FOE_OF));
export const INTEREST = { K: 6, g: 3, m: 3, k: 3, n: 3, r: 3, l: 2, j: 2, u: 2, i: 1 };

export function cellsOf(id) {
  const box = roomBox(id), cells = [];
  for (const [rx, ry, rw, rh] of RECTS[id]) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) cells.push({ cx: (x - box.x) * CW, cy: (y - box.y) * CH, gx: x, gy: y });
  return cells;
}
// A standing spot (feet on the top of floor row r, column c) in the cell, and the cell's interest.
export function composeCell(id, cell) {
  const map = MAPS[id], rows = map.length, cols = map[0].length;
  const at = (c, r) => (r < 0 || r >= rows || c < 0 || c >= cols ? '#' : map[r][c]);
  const ents = [];
  for (let r = cell.cy; r < cell.cy + CH; r++) for (let c = cell.cx; c < cell.cx + CW; c++) { const ch = at(c, r); if (INTEREST[ch] || FOE.has(ch)) ents.push({ ch, c, r }); }
  const interest = ents.reduce((s, e) => s + (INTEREST[e.ch] || 0.3), 0);
  const focus = ents.filter(e => INTEREST[e.ch]).sort((a, b) => INTEREST[b.ch] - INTEREST[a.ch])[0];
  const target = focus ? { c: focus.c + (focus.c < cell.cx + CW / 2 ? 3 : -3), r: focus.r + 1 } : { c: cell.cx + CW / 2, r: cell.cy + CH - 3 };
  const doors = DOOR_TABLE[id] || [];
  const nearDoor = (c, r) => doors.some(d => (d.side === 'L' || d.side === 'R') ? Math.abs(c - d.wall) <= 2 && r >= d.a - 1 && r <= d.b + 2 : Math.abs(r - d.wall) <= 3 && c >= d.a - 1 && c <= d.b + 1);
  let best = null;
  for (let r = cell.cy + 3; r < cell.cy + CH; r++) for (let c = cell.cx + 2; c < cell.cx + CW - 2; c++) {
    if (!FLOOR.has(at(c, r))) continue;
    const clear = [1, 2, 3].every(k => { const ch = at(c, r - k); return !SOLID.has(ch) && !HAZ.has(ch) && ch !== '%' && ch !== '=' && ch !== 'A' && ch !== ':'; })
      && !SOLID.has(at(c - 1, r - 1)) && !SOLID.has(at(c + 1, r - 1));
    if (!clear || nearDoor(c, r - 1)) continue;
    let bad = false;
    for (let dr = -3; dr <= 2 && !bad; dr++) for (let dc = -2; dc <= 2; dc++) { const ch = at(c + dc, r + dr); if (HAZ.has(ch) && Math.abs(dc) <= 1) bad = true; if (ITEM.has(ch) && Math.abs(dc) <= 1 && dr < 0) bad = true; }
    for (const e of ents) if (FOE.has(e.ch) && Math.abs(e.c - c) < 6 && Math.abs(e.r - r) < 6) bad = true;
    if (bad) continue;
    const score = Math.abs(c - target.c) + 0.5 * Math.abs(r - target.r);
    if (!best || score < best.score) best = { c, r, score };
  }
  return { ...cell, interest, focus: focus && focus.ch, spot: best };
}


// ROOMDATA-4: the only cells whose composition finds no safe standing tile are hazard/boss-arena
// cells with no clear 3-tile headroom, or cells so full of foes that every standing tile is within
// the no-foe placement radius (checked when the gallery runs). Like the reachability exceptions in
// the work kit, list them here instead of letting them fluctuate as problems; a new no-spot cell
// fails tests/editor/gallery-rooms.test.mjs until it is understood.
export const KNOWN_NO_SPOT = new Set([
  'A6:2,11', // Hopper Gallery cell: every floor tile is within 6 tiles of the Tithe-Bearer (B) or a Hermit (a)
  'A8:3,12', // boss arena cell of A8: no clear 3-tile headroom tile
  'C4:4,6',  // Hanging Rail cell: five foes spread across the cell cover every standing tile within 6 tiles
  'C8:8,6',  // Registar hall cell: the centre tiers leave no clear floor tile
  'C9:8,4',  // Clerk hall cell: the arena layout leaves no clear floor tile
]);
