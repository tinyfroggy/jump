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
// cut in), judged the way tests/works/world/doors.test.mjs judges it with real physics:
// the hero (8x14 px, js/entities/player.js) is placed just inside the opening, centred in
// the first tile in, feet on the opening's bottom row boundary (b+1), and held toward the
// door — no jump. This mirrors that placement, the physics push-out for a body that starts
// embedded in rock (ejectFromSolid in js/world/physics.js: the smallest Manhattan exit
// that leaves the box free, in bounds first, diagonals only when nearer than the best
// pure-axis exit), and the held walk/fall to the wall at tile granularity (the box always
// sits inside one tile after the eject, so the walk is exact). A door whose inside drops
// away (a tall room's top door over the shaft, V7BEGIN-1) fails here however well the hero
// could jump back in from lower down, and so does a thin rock slab at the opening's bottom
// rows: the placed hero embeds in it and the push-out throws him sideways off the ledge
// (V7-BEG-1b). Full-solid tiles are the shared SOLID_TILE_SET minus 'G' (gates stand open
// outside a fight; 'H' shutters are rock until their flag, liveMap in run-room.js), planks
// '=' are standable one-ways. Top/bottom doors are not judged here (the hero drops or jumps
// through them by construction). Lines may be strings or char arrays; they must already
// have this door cut in (carvedLines).
export function doorLanding(lines, door) {
  if (!door || (door.side !== 'L' && door.side !== 'R')) return true;
  const rows = lines?.length || 0, cols = lines[0]?.length || 0;
  if (!rows || !cols) return false;
  const TILE = 16, HW = 8, HH = 14;
  const { wall, a, b, side } = door;
  const glyph = (c, r) => lines[r]?.[c];
  const fullSolidCh = ch => SOLID_TILE_SET.has(ch) && ch !== 'G';
  const standableCh = ch => fullSolidCh(ch) || ch === '=';
  // Level solidity (RoomLevel.isSolidTile): below the room is open, beyond the door's own
  // edge the opening span is open, everything else outside the grid is solid.
  const solidTile = (c, r) => {
    if (r >= rows) return false;
    if (r < 0) return true;
    if (c < 0) return !(side === 'L' && wall === 0 && r >= a && r <= b);
    if (c >= cols) return !(side === 'R' && wall === cols - 1 && r >= a && r <= b);
    return fullSolidCh(glyph(c, r));
  };
  const hitsSolid = (x, y) => {
    const c0 = Math.floor(x / TILE), c1 = Math.floor((x + HW - 0.001) / TILE);
    const r0 = Math.floor(y / TILE), r1 = Math.floor((y + HH - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solidTile(c, r)) return true;
    return false;
  };
  const ic = wall + (side === 'L' ? 1 : -1);
  if (ic < 0 || ic >= cols) return false;
  let x = ic * TILE + (TILE - HW) / 2, y = (b + 1) * TILE - HH;
  // The push-out (ejectFromSolid, js/world/physics.js), same candidate order: pure-axis
  // exits extended tile by tile, nearest first; a diagonal only when strictly nearer than
  // the best in-bounds pure exit; out-of-bounds exits only as a last resort. (Diagonals
  // are generated to a 96px cap instead of the engine's lazy heap walk; placement boxes
  // overlap at most the one tile at (ic, b), so the nearest exits are always within it.)
  if (hitsSolid(x, y)) {
    const c0 = Math.floor(x / TILE), c1 = Math.floor((x + HW - 0.001) / TILE);
    const r0 = Math.floor(y / TILE), r1 = Math.floor((y + HH - 0.001) / TILE);
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solidTile(c, r)) {
      if (c < minC) minC = c; if (c > maxC) maxC = c;
      if (r < minR) minR = r; if (r > maxR) maxR = r;
    }
    if (minC !== Infinity) {
      const inBounds = (dx, dy) => x + dx >= 0 && y + dy >= 0 && x + dx + HW <= cols * TILE && y + dy + HH <= rows * TILE;
      const free = (dx, dy, inside) => (!inside || inBounds(dx, dy)) && !hitsSolid(x + dx, y + dy);
      const reach = Math.max(32, cols + rows + 2);
      const pure = [];
      for (let k = 0; k <= reach; k++) for (const [bx, by] of [
        [minC * TILE - (x + HW), 0], [(maxC + 1) * TILE - x, 0],
        [0, minR * TILE - (y + HH)], [0, (maxR + 1) * TILE - y],
      ]) {
        const dx = bx !== 0 ? bx + Math.sign(bx) * k * TILE : 0;
        const dy = by !== 0 ? by + Math.sign(by) * k * TILE : 0;
        pure.push({ dx, dy, d: Math.abs(dx) + Math.abs(dy) });
      }
      pure.sort((p, q) => p.d - q.d); // stable: generation order (k, then L/R/U/D) breaks ties, as the engine
      const pureBest = pure.find(e => free(e.dx, e.dy, true)) || null;
      const pureAny = pure.find(e => free(e.dx, e.dy, false)) || null;
      const axisOpts = bases => {
        const opts = [], seen = new Set();
        for (let k = 0; k <= reach; k++) for (let s = 0; s < 2; s++) {
          const v0 = bases[s], v = v0 !== 0 ? v0 + Math.sign(v0) * k * TILE : 0;
          if (v === 0 || seen.has(v)) continue;
          seen.add(v); opts.push({ v, d: Math.abs(v), k, s });
        }
        opts.sort((p, q) => p.d - q.d || p.k - q.k || p.s - q.s);
        return opts;
      };
      const dxOpts = axisOpts([maxC * TILE - (x + HW), (minC + 1) * TILE - x]);
      const dyOpts = axisOpts([maxR * TILE - (y + HH), (minR + 1) * TILE - y]);
      const pairGen = (xo, yo) => ((xo.k * 2 + xo.s) * (reach + 1) + yo.k) * 2 + yo.s;
      const diagFirst = (inside, maxDist) => {
        const pairs = [];
        for (const xo of dxOpts) { if (xo.d >= maxDist) continue; for (const yo of dyOpts) { const d = xo.d + yo.d; if (d < maxDist) pairs.push({ dx: xo.v, dy: yo.v, d, g: pairGen(xo, yo) }); } }
        pairs.sort((p, q) => p.d - q.d || p.g - q.g);
        for (const p of pairs.slice(0, 2048)) if (free(p.dx, p.dy, inside)) return p;
        return null;
      };
      const applied = diagFirst(true, pureBest ? pureBest.d : (pureAny ? pureAny.d : 96)) || pureBest || pureAny || diagFirst(false, 96);
      if (applied) { x += applied.dx; y += applied.dy; }
    }
  }
  // The held walk/fall at tile granularity: after the eject the box sits inside exactly
  // one tile (x offset 4 or 8 mod 16, y offset 0 or 2), so this walk is the physics walk.
  let c = Math.floor(x / TILE), r = Math.floor(y / TILE);
  const standableTile = (cc, rr) => cc >= 0 && cc < cols && rr >= 0 && rr < rows && standableCh(glyph(cc, rr));
  const surfaceBelow = (cc, from) => { for (let s = Math.max(from, 0); s < rows; s++) if (standableTile(cc, s)) return s; return null; };
  for (let guard = 0; guard < 4 * (cols + rows + 4); guard++) {
    if (c < 0 || c >= cols) return r >= a && r <= b; // pushed out through the room's edge: crossed iff within the span
    if (fullSolidCh(glyph(c, r)) && !(c === wall && glyph(c, r) === 'H' && door.shutter)) return false; // still embedded after the eject: wedged, never crosses (a shutter door's own H at the wall opens for its flag, as doors.test grants)
    const grounded = standableTile(c, r + 1);
    if (c === wall) {
      if (r >= a && r <= b) return true; // in the doorway span: crossing
      if (grounded) return false; // standing in the wall column outside the span: outward is solid edge
      const s = surfaceBelow(c, r + 1);
      if (s == null) return false;
      if (s - 1 >= a && r + 1 <= b) return true; // falls through the opening span
      r = s - 1; continue;
    }
    if (!grounded) {
      const s = surfaceBelow(c, r + 1);
      if (s == null || s - 1 > b) return false; // falls below the opening's bottom row: misses the crossing
      r = s - 1; continue; // lands (pushed sideways onto a ledge) and walks on
    }
    const nc = c + Math.sign(wall - c);
    const blockedCh = glyph(nc, r);
    if (fullSolidCh(blockedCh) && !(blockedCh === 'H' && door.shutter)) return false; // rock at body row blocks the walk (a shutter door's own H opens for its flag, as doors.test grants)
    c = nc;
  }
  return false;
}

// A room's painted rows with its doors cut in, as the build makes them.
export function carvedLines(lines, doors) {
  const rows = (lines || []).map(l => [...String(l)]);
  const g = { at: (c, r) => rows[r]?.[c], set: (c, r, ch) => { if (rows[r]?.[c] !== undefined) rows[r][c] = ch; } };
  for (const d of doors || []) carveDoor(g, d);
  return rows.map(r => r.join(''));
}
