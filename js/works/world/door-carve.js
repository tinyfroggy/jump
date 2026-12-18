// How a door is cut into a room's tiles. The build (tools/works/author-works.mjs and
// custom-apply.mjs) and the Room editor's checklist both use it, so the editor judges the same
// room the game gets.
import { SOLID_TILE_SET } from './layout.js';

export const CARVE_DEPTH = 6; // tiles of rock a deep door tunnels through

// The rock a deep (editor) door tunnels through. A boss gate (G) or a shutter (H) ends the
// tunnel: it was painted there to close the passage, so it is never carved away (V5-RM-2).
export const tunnels = ch => SOLID_TILE_SET.has(ch) && ch !== 'G' && ch !== 'H';

// Opens one doorway and, for a deep door, the tunnel behind it.
//   g     { at(c, r), set(c, r, ch) }; at() answers undefined off the grid
//   door  { side, wall, a, b, shutter, deep }
// A boss gate painted in the doorway itself stays there. Returns one { k, depth, ic, ir } per
// opening tile: how much rock was behind it and the first tile inside.
export function carveDoor(g, door) {
  const { side, wall, a, b } = door, vert = side === 'L' || side === 'R';
  const dc = side === 'L' ? 1 : side === 'R' ? -1 : 0, dr = side === 'T' ? 1 : side === 'B' ? -1 : 0;
  const rows = [];
  for (let k = a; k <= b; k++) {
    const c = vert ? wall : k, r = vert ? k : wall;
    g.set(c, r, door.shutter ? 'H' : g.at(c, r) === 'G' ? 'G' : '.');
    let depth = 0;
    while (tunnels(g.at(c + dc * (depth + 1), r + dr * (depth + 1)))) depth++;
    rows.push({ k, depth, ic: c + dc, ir: r + dr });
    if (door.deep) for (let s = 1; s <= Math.min(depth, CARVE_DEPTH); s++) g.set(c + dc * s, r + dr * s, '.');
  }
  return rows;
}

// A room's painted rows with its doors cut in, as the build makes them.
export function carvedLines(lines, doors) {
  const rows = (lines || []).map(l => [...String(l)]);
  const g = { at: (c, r) => rows[r]?.[c], set: (c, r, ch) => { if (rows[r]?.[c] !== undefined) rows[r][c] = ch; } };
  for (const d of doors || []) carveDoor(g, d);
  return rows.map(r => r.join(''));
}
