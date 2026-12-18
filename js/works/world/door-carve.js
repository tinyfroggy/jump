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
// A boss gate painted in the doorway itself stays there. Where a deep side door stands on a floor
// (V5-beginner-1, V6-beginner-2) the floor rows of the opening are left as painted, doorway tiles
// included, so the game has the floor the editor shows: the suffix of the opening that is one
// unbroken band just inside the door (rock at this row and the row below it) and at least as deep
// as the row below it, reaching deeper than the row above the band (the band's surface); a band
// more than one row thick must also reach at least as deep as the row below the opening (the
// floor it sits in — a narrow step block on the floor is shallower than that floor and is
// tunnelled). A floor two or more rows thick is equally deep at every row,
// so judging only the bottom row against the row above carved the whole band and dug a pit. A
// wall block with air below it inside and rock above the opening at the same depth is tunnelled
// whole, as before. Returns one { k, depth, ic, ir, floor } per opening tile: how much rock was
// behind it, the first tile inside, and whether the row was kept as floor.
export function carveDoor(g, door) {
  const { side, wall, a, b } = door, vert = side === 'L' || side === 'R';
  const dc = side === 'L' ? 1 : side === 'R' ? -1 : 0, dr = side === 'T' ? 1 : side === 'B' ? -1 : 0;
  const depthAt = (c, r) => { let n = 0; while (tunnels(g.at(c + dc * (n + 1), r + dr * (n + 1)))) n++; return n; };
  // The floor rows, worked out before anything is carved (carving one row cannot change another
  // row's depth, but the band tests read rows above and below the opening).
  const floorRows = new Set();
  if (door.deep && vert) {
    const ic = wall + dc;
    const depthOf = r => depthAt(wall, r);
    if (depthOf(b) > 0) {
      // The band: from the bottom row up while the tile just inside is rock at this row and the
      // row below it (one unbroken piece of ground, however thick) and this row reaches at least
      // as deep as the row below (a shallower row is a step or wall block the tunnel takes).
      let top = b;
      while (top - 1 >= a && tunnels(g.at(ic, top - 1)) && tunnels(g.at(ic, top)) && depthOf(top - 1) >= depthOf(top)) top--;
      // The band is the floor only when it has a surface: it reaches deeper than the row above
      // it. A band with rock above the opening at the same depth is a wall the door tunnels
      // through, however far down that rock continues (a block sitting on the floor is not the
      // floor itself — the origin-diff annex run showed that case, wave 7). The one exception:
      // the band fills the whole opening at the same depth as the row above it and runs unbroken
      // to the bottom edge — the floor was painted up over the whole door, so the door is buried
      // in the floor and the floor stays as painted.
      let buried = top === a && depthOf(a) > 0 && depthOf(a) === depthOf(a - 1);
      for (let r = a - 1; buried && g.at(ic, r) !== undefined; r++) if (!tunnels(g.at(ic, r))) buried = false;
      if ((top === b || depthOf(b) >= depthOf(b + 1)) && (buried || depthOf(top) > depthOf(top - 1))) for (let r = top; r <= b; r++) floorRows.add(r);
    }
  }
  const rows = [];
  for (let k = a; k <= b; k++) {
    const c = vert ? wall : k, r = vert ? k : wall;
    const depth = depthAt(c, r), floor = floorRows.has(k);
    if (!floor) g.set(c, r, door.shutter ? 'H' : g.at(c, r) === 'G' ? 'G' : '.');
    rows.push({ k, depth, ic: c + dc, ir: r + dr, floor });
    if (door.deep && !floor) for (let s = 1; s <= Math.min(depth, CARVE_DEPTH); s++) g.set(c + dc * s, r + dr * s, '.');
  }
  return rows;
}

// Whether a side door (L/R) has a landing inside it, on the room as built (doors already
// cut in): a standable tile (rock or plank) in the first tile inside the wall at the row
// the hero's feet rest on when placed just inside the opening (row b+1). That is the
// judgement tests/works/world/doors.test.mjs makes with real physics — it places the hero
// there and holds toward the door, no jump — so a door whose inside drops away (a tall
// room's top door over the shaft, V7BEGIN-1) fails there however well the hero could
// jump back in from lower down, and fails in the editor too (the checklist door step and
// the author's door-landing warning both use this). Measured against that crossing
// simulation, every ordinary geometry agrees: a surface at the feet row crosses at any
// width, one row lower never does, and a surface only from the second tile in never does.
// The one divergence the sweep found: a rock slab 1-2 tiles wide whose top is one or two
// rows above the feet row embeds the placed hero and resolves sideways in the physics
// (it fails the crossing) while this rule calls it a landing. Top/bottom doors are not
// judged here (the hero drops or jumps through them by construction). Lines may be
// strings or char arrays; they must already have this door cut in (carvedLines).
export function doorLanding(lines, door) {
  if (!door || (door.side !== 'L' && door.side !== 'R')) return true;
  const ic = door.wall + (door.side === 'L' ? 1 : -1);
  const ch = lines?.[door.b + 1]?.[ic];
  return ch === '=' || tunnels(ch);
}

// A room's painted rows with its doors cut in, as the build makes them.
export function carvedLines(lines, doors) {
  const rows = (lines || []).map(l => [...String(l)]);
  const g = { at: (c, r) => rows[r]?.[c], set: (c, r, ch) => { if (rows[r]?.[c] !== undefined) rows[r][c] = ch; } };
  for (const d of doors || []) carveDoor(g, d);
  return rows.map(r => r.join(''));
}
