// JUMP room editor: ready-made room shapes ("templates").
//
// Pure logic, no DOM: buildTemplate(id, { cols, rows, cells, doors }) returns the map as an
// array of strings. `cols`/`rows` are the room size in tiles (each screen is CW x CH tiles,
// see js/works/world/layout.js); `cells` is the room shape from cellsOf in editor/rooms/rooms.js
// ([{ c0, r0, c1, r1 }] in tile coordinates, tiles outside every cell stay solid rock);
// `doors` is doorsOf in the same shape ({ side: 'L'|'R'|'T'|'B', wall, a, b }).
//
// Every template keeps the room buildable by the game's own checks
// (tools/works/author-works.mjs): the outer ring of the room's cells stays rock except at
// the given door spans, the tiles just inside each door are clear air, and each door has a
// floor to land on (see finishDoors). Tested in tests/editor/room-templates.test.mjs.
import { CW, CH } from '../../js/works/world/layout.js';

export const TEMPLATES = [
  { id: 'corridor', name: 'Corridor', desc: 'A flat floor with a gap, and planks to cross it.' },
  { id: 'tall-shaft', name: 'Tall shaft', desc: 'Planks zig-zag up. Works in short rooms too.' },
  { id: 'boss-arena', name: 'Boss arena', desc: 'A wide flat floor, ledges at the sides, a high ceiling.' },
  { id: 'hub', name: 'Hub', desc: 'A platform in the middle, with room to go out on every side.' },
  { id: 'hook-climb', name: 'Climb with a hook', desc: 'Hook rings over a spike pit, with planks to help.' },
  { id: 'hazard-run', name: 'Hazard run', desc: 'Spikes and hot slag, with planks over the dangers.' },
  { id: 'terraces', name: 'Terraces', desc: 'Steps climb up to a middle plateau.' },
  { id: 'islands', name: 'Islands', desc: 'Rock islands float over a pit. Hop between them.' },
];

// Tiles a route between doors may not go through: solid rock and hazards.
export const ROUTE_BLOCKED = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H', '^', 'v', '<', '>', '~']);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// The [start, end] tile columns of a `width`-wide run centred in `cols` tiles.
const centred = (width, cols) => { const c0 = Math.round((cols - width) / 2); return [c0, c0 + width - 1]; };

// --- the drawing kit ---------------------------------------------------------------------------
// Painters only ever set interior tiles (inside the room's cells and not on its outer ring),
// so no template can break the rock border or paint outside the room's shape. finishDoors
// then puts the border back, opens the doors and gives each door its landing floor.
function makeCtx(cols, rows, cells) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill('#'));
  const own = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1);
  const touchesOutside = (c, r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => !own(c + dc, r + dr));
  const isBorder = (c, r) => own(c, r) && touchesOutside(c, r);
  const interior = (c, r) => own(c, r) && !isBorder(c, r);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (interior(c, r)) grid[r][c] = '.';
  const set = (c, r, ch) => { if (interior(c, r)) grid[r][c] = ch; };
  const fill = (c0, r0, c1, r1, ch) => {
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) set(c, r, ch);
  };
  const hline = (r, c0, c1, ch) => fill(c0, r, c1, r, ch);
  // The lowest interior row in a column (-1 when the column has no interior).
  const bottom = c => { for (let r = rows - 1; r >= 0; r--) if (interior(c, r)) return r; return -1; };
  // A solid floor tile in every column's lowest interior row, except in gap ranges [a, b].
  const floor = (gaps = []) => {
    for (let c = 0; c < cols; c++) {
      if (gaps.some(([a, b]) => c >= a && c <= b)) continue;
      const r = bottom(c); if (r >= 0) grid[r][c] = '#';
    }
  };
  // Runs of interior columns in a row: [[c0, c1], ...]
  const rowRuns = r => {
    const out = []; let s = -1;
    for (let c = 0; c <= cols; c++) {
      if (c < cols && interior(c, r)) { if (s < 0) s = c; }
      else if (s >= 0) { out.push([s, c - 1]); s = -1; }
    }
    return out;
  };
  // A shelf across the row, leaving a gap at one end of every run in that row, so a shelf can
  // never seal off a whole leg of an L-shaped room.
  const shelf = (r, ch = '#', gapW = 6, gapLeft = false) => {
    for (const [c0, c1] of rowRuns(r))
      for (let c = c0; c <= c1; c++) if (gapLeft ? c > c0 + gapW - 1 : c < c1 - gapW + 1) set(c, r, ch);
  };
  return { cols, rows, grid, own, isBorder, interior, set, fill, hline, bottom, floor, shelf };
}

// --- doors: clear openings and landing floors ---------------------------------------------------
function finishDoors(ctx, doors) {
  const { cols, rows, grid, own, isBorder, interior } = ctx;
  const doorTile = (c, r) => doors.some(d => (d.side === 'L' || d.side === 'R') ? c === d.wall && r >= d.a && r <= d.b : r === d.wall && c >= d.a && c <= d.b);
  // The tile `depth` tiles inside a door, at span position `k` along the door.
  const insidePos = (d, k, depth) => {
    if (d.side === 'L') return [d.wall + depth, k];
    if (d.side === 'R') return [d.wall - depth, k];
    if (d.side === 'T') return [k, d.wall + depth];
    return [k, d.wall - depth]; // B
  };
  const entryTile = (c, r) => doors.some(d => {
    for (let depth = 1; depth <= 3; depth++) for (let k = d.a; k <= d.b; k++) { const [cc, rr] = insidePos(d, k, depth); if (cc === c && rr === r) return true; }
    return false;
  });
  // Rock border and out-of-cells rock, back everywhere.
  const restoreBorder = () => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!own(c, r) || isBorder(c, r)) grid[r][c] = '#';
  };
  const openDoors = () => {
    for (const d of doors) for (let k = d.a; k <= d.b; k++) { const [c, r] = insidePos(d, k, 0); if (own(c, r)) grid[r][c] = '.'; }
  };
  // Clear air just inside every door (only where that cannot open a leak in the border).
  const clearEntry = () => {
    for (const d of doors) for (let depth = 1; depth <= 3; depth++) for (let k = d.a; k <= d.b; k++) {
      const [c, r] = insidePos(d, k, depth);
      if (interior(c, r)) grid[r][c] = '.';
    }
  };
  const solid = (c, r) => { if (own(c, r) && !doorTile(c, r) && !entryTile(c, r)) grid[r][c] = '#'; };

  restoreBorder();
  // Carve each door's lane inwards until it meets air that the template itself drew. A plain
  // template feature (a terrace block, a floor) can sit right behind a door; this keeps a
  // doorway tunnel through it instead of a sealed pocket. The snapshot stops the carving at
  // the template's own air, and lanes never carve the rock border.
  const beforeShafts = grid.map(r => r.slice());
  const carveShafts = () => {
    const limit = Math.max(cols, rows);
    // Side doors carve their body lanes only: the bottom lane of the span is the walking
    // surface row, and carving along it would erase the template's floor (clearEntry still
    // opens the first three tiles of that lane, over the landing floor below).
    for (const d of doors) for (let k = d.a; k <= (d.side === 'L' || d.side === 'R' ? d.b - 1 : d.b); k++) {
      for (let depth = 1; depth <= limit; depth++) {
        const [c, r] = insidePos(d, k, depth);
        if (!own(c, r) || isBorder(c, r)) break;
        if (beforeShafts[r][c] === '.') break;
        grid[r][c] = '.';
      }
    }
  };
  openDoors();
  carveShafts();
  clearEntry();
  for (const d of doors) {
    if (d.side === 'L' || d.side === 'R') {
      // Floor under the door: a solid landing strip one row below the opening's bottom,
      // running in from the wall (the wall tile below the span is border rock already).
      for (let depth = 0; depth <= 4; depth++) { const [c, r] = insidePos(d, d.b + 1, depth); solid(c, r); }
    } else if (d.side === 'T') {
      // Floor under a top door: a landing step a few tiles below the opening, the width of
      // the door. The player drops onto it and steps off sideways.
      for (let c = d.a; c <= d.b; c++) solid(c, d.wall + 4);
    } else {
      // A bottom door opens in the floor slab: keep the slab solid on both sides of the
      // opening, so the player arriving from below can land beside it. The clearEntry
      // above has already cleared the air just above the opening.
      for (const c of [d.a - 2, d.a - 1, d.b + 1, d.b + 2]) solid(c, d.wall);
    }
  }
  restoreBorder();
  openDoors();
  carveShafts();
  clearEntry();
  // Last-resort route repair. The templates above are drawn open, so this should never run
  // for a plain rectangular room; but a feature can seal a leg of an odd-shaped room (or sit
  // across a doorway lane). If a door's inside tile cannot be reached from an earlier door's,
  // carve the cheapest connecting path (through as little solid as possible, hazards last)
  // through interior tiles only. The rock border is never carved.
  const repairRoutes = () => {
    if (doors.length < 2) return;
    const key = (c, r) => r * cols + c;
    const passable = (c, r) => own(c, r) && !ROUTE_BLOCKED.has(grid[r][c]);
    const entries = doors.map(d => insidePos(d, Math.floor((d.a + d.b) / 2), 1));
    if (entries.some(([c, r]) => !own(c, r))) return;
    const reachedSet = () => {
      const seen = new Set([key(...entries[0])]), queue = [entries[0]];
      while (queue.length) {
        const [c, r] = queue.pop();
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc, nr = r + dr;
          if (passable(nc, nr) && !seen.has(key(nc, nr))) { seen.add(key(nc, nr)); queue.push([nc, nr]); }
        }
      }
      return seen;
    };
    let reached = reachedSet();
    for (let i = 1; i < entries.length; i++) {
      const target = key(...entries[i]);
      if (reached.has(target)) continue;
      const dist = new Map(), prev = new Map(), pq = [];
      for (const k of reached) { dist.set(k, 0); pq.push([0, k]); }
      let found = false;
      while (pq.length) {
        let best = 0;
        for (let j = 1; j < pq.length; j++) if (pq[j][0] < pq[best][0]) best = j;
        const [cost, k] = pq.splice(best, 1)[0];
        if (dist.get(k) !== cost) continue;
        if (k === target) { found = true; break; }
        const c = k % cols, r = Math.floor(k / cols);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc, nr = r + dr;
          if (!own(nc, nr) || (isBorder(nc, nr) && !doorTile(nc, nr))) continue;
          const ch = grid[nr][nc];
          const step = passable(nc, nr) ? 0 : ('^v<>~'.includes(ch) ? 10 : 1);
          const nk = key(nc, nr), nd = cost + step;
          if (nd < (dist.get(nk) ?? Infinity)) { dist.set(nk, nd); prev.set(nk, k); pq.push([nd, nk]); }
        }
      }
      if (!found) return;
      for (let k = target; k !== undefined; k = prev.get(k)) {
        const c = k % cols, r = Math.floor(k / cols);
        if (interior(c, r)) grid[r][c] = '.';
        if (reached.has(k)) break;
      }
      reached = reachedSet();
    }
  };
  repairRoutes();
}

// --- the shapes ---------------------------------------------------------------------------------
const PAINTERS = {
  'corridor': ctx => {
    const { cols, rows, set, hline, bottom, floor, shelf } = ctx;
    const [p0, p1] = centred(clamp(Math.round(cols * 0.16), 4, 8), cols);
    floor([[p0, p1]]);
    for (let c = p0 - 2; c <= p1 + 2; c++) set(c, bottom(c) - 1, '=');
    // A plank shelf in each screen band, alternating sides.
    const bands = Math.max(1, Math.round(rows / CH));
    for (let s = 0; s < bands; s++) {
      const y = s * CH + 6;
      if (s % 2 === 0) hline(y, 2, 8, '='); else hline(y, cols - 9, cols - 3, '=');
    }
    // In tall rooms, a shelf at each screen join with a plank over its gap.
    for (let join = CH, i = 0; join < rows; join += CH, i++) {
      shelf(join - 2, '#', 6, i % 2 === 0);
      hline(join - 4, i % 2 === 0 ? 2 : cols - 9, i % 2 === 0 ? 8 : cols - 3, '=');
    }
  },

  'tall-shaft': ctx => {
    const { cols, rows, hline, floor } = ctx;
    floor();
    const len = clamp(Math.round(cols * 0.5), 10, 18);
    let row = rows - 6, side = 0;
    while (row > 2) {
      const centre = Math.round(cols * (side % 2 ? 0.66 : 0.34));
      hline(row, centre - (len >> 1), centre - (len >> 1) + len - 1, '=');
      row -= 4; side++;
    }
  },

  'boss-arena': ctx => {
    const { cols, rows, set, hline, bottom, floor } = ctx;
    floor();
    // Raised ledges at both sides, set a little in from the walls so a side door stays clear.
    const ledgeW = clamp(Math.round(cols * 0.16), 5, 10), margin = 5;
    for (let c = 1 + margin; c < 1 + margin + ledgeW; c++) for (let k = 0; k <= 2; k++) set(c, bottom(c) - k, '#');
    for (let c = cols - 2 - margin; c > cols - 2 - margin - ledgeW; c--) for (let k = 0; k <= 2; k++) set(c, bottom(c) - k, '#');
    // One high plank in the middle; the ceiling stays high everywhere else.
    const [c0, c1] = centred(clamp(Math.round(cols * 0.34), 8, 20), cols);
    hline(Math.max(3, Math.round(rows * 0.22)), c0, c1, '=');
  },

  'hub': ctx => {
    const { cols, rows, set, fill, hline, bottom, floor } = ctx;
    const pitW = clamp(Math.round(cols * 0.2), 5, 10);
    const [p0, p1] = centred(pitW, cols);
    floor([[p0, p1]]);
    // The middle platform, on two short legs where there is room for them. In a narrow room
    // the planks over the pit would reach the legs and close a box under the platform that the
    // player can jump up into and never leave, so it stands without legs there.
    const [m0, m1] = centred(clamp(Math.round(cols * 0.36), 8, 22), cols);
    const mid = Math.floor(rows / 2);
    fill(m0, mid, m1, mid + 1, '#');
    if (p0 - 2 > m0 + 2) {
      fill(m0, mid + 2, m0 + 1, mid + 4, '#');
      fill(m1 - 1, mid + 2, m1, mid + 4, '#');
    }
    // Planks over the pit and in the corners, so every side is easy to reach.
    for (let c = p0 - 2; c <= p1 + 2; c++) set(c, bottom(c) - 3, '=');
    hline(3, 2, 7, '='); hline(3, cols - 9, cols - 3, '=');
    hline(rows - 6, 2, 7, '='); hline(rows - 6, cols - 9, cols - 3, '=');
    if (rows >= 2 * CH) fill(m0 + 2, Math.floor(rows * 0.25), m1 - 2, Math.floor(rows * 0.25) + 1, '#');
  },

  'hook-climb': ctx => {
    const { cols, set, hline, bottom, floor } = ctx;
    const [p0, p1] = centred(clamp(Math.round(cols * 0.42), 10, 28), cols);
    floor([[p0, p1]]);
    for (let c = p0; c <= p1; c++) set(c, bottom(c), '^');
    const [s0, s1] = centred(clamp(Math.round((p1 - p0 + 1) / 3), 3, 8), cols);
    for (let c = s0; c <= s1; c++) set(c, bottom(c), '~');
    // Stepping-stone planks over the pit, and hook rings above them.
    const anchorRow = bottom(Math.floor(cols / 2)) - 5;
    for (let c = p0 + 1; c <= p1; c += 5) for (let k = 0; k < 3; k++) set(c + k, bottom(c + k) - 1, '=');
    for (let c = p0 + 2; c <= p1; c += 5) set(c, anchorRow, 'A');
    hline(anchorRow, 2, 8, '='); hline(anchorRow, cols - 9, cols - 3, '=');
  },

  'hazard-run': ctx => {
    const { cols, rows, set, hline, bottom, floor, shelf } = ctx;
    const [s0, s1] = centred(clamp(Math.round(cols * 0.24), 6, 12), cols);
    floor();
    for (let c = s0; c <= s1; c++) set(c, bottom(c), '~');
    const spikes = (centre, w) => {
      const c0 = Math.round(centre - w / 2);
      for (let c = c0; c < c0 + w; c++) set(c, bottom(c), '^');
      for (let c = c0 - 1; c < c0 + w + 1; c++) set(c, bottom(c) - 1, '=');
    };
    spikes(cols * 0.22, 4); spikes(cols * 0.78, 4);
    for (let c = s0 - 2; c <= s1 + 2; c++) set(c, bottom(c) - 3, '=');
    // Teeth hanging from the ceiling over the left stretch.
    const t0 = Math.round(cols * 0.38);
    hline(3, t0, t0 + 4, '#'); hline(4, t0, t0 + 4, 'v');
    if (cols >= 60) { hline(3, t0 + 18, t0 + 22, '#'); hline(4, t0 + 18, t0 + 22, 'v'); }
    hline(rows - 7, 2, 8, '='); hline(rows - 10, cols - 9, cols - 3, '=');
    // Tall rooms: a shelf at each screen join, with spikes on it and a plank over them.
    for (let join = CH; join < rows; join += CH) {
      shelf(join - 2, '#', 6, false);
      const c0 = Math.round(cols * 0.4);
      for (let c = c0; c < c0 + 4; c++) set(c, join - 3, '^');
      hline(join - 5, c0 - 1, c0 + 4, '=');
    }
  },

  'terraces': ctx => {
    const { cols, set, bottom, interior } = ctx;
    const maxLevel = clamp(Math.floor((bottom(Math.floor(cols / 2)) - 4) / 3), 1, 5);
    // Steps measured from each end of each run of floor, so the climb follows the room's shape.
    let c = 0;
    while (c < cols) {
      const b = bottom(c);
      if (b < 0) { c++; continue; }
      let end = c;
      while (end + 1 < cols && interior(end + 1, b) && bottom(end + 1) === b) end++;
      for (let x = c; x <= end; x++) {
        const lvl = clamp(Math.floor(Math.min(x - c, end - x) / 5), 0, maxLevel);
        for (let r = b - lvl * 3; r <= b; r++) set(x, r, '#');
      }
      c = end + 1;
    }
    const mid = Math.floor(cols / 2), topRow = bottom(mid) - maxLevel * 3;
    for (let x = mid - 3; x <= mid + 2; x++) set(x, topRow - 2, '=');
  },

  'islands': ctx => {
    const { cols, rows, set, fill, hline, bottom } = ctx;
    const sideW = clamp(Math.round(cols * 0.18), 5, 9);
    const p0 = sideW + 1, p1 = cols - 2 - sideW;
    for (let c = 0; c < cols; c++) { const b = bottom(c); if (b >= 0 && (c < p0 || c > p1)) set(c, b, '#'); }
    for (let c = p0; c <= p1; c++) set(c, bottom(c), '^');
    const floorRow = rows - 2;
    const isl = [];
    for (const [frac, dy] of [[0.32, 4], [0.5, 7], [0.68, 4]]) {
      const w = clamp(Math.round(cols * 0.16), 4, 7), c0 = Math.round(cols * frac - w / 2);
      fill(c0, floorRow - dy, c0 + w - 1, floorRow - dy, '#');
      isl.push([c0, c0 + w - 1, floorRow - dy]);
    }
    if (rows >= 2 * CH) { const [c0, c1] = centred(6, cols); fill(c0, floorRow - CH - 3, c1, floorRow - CH - 3, '#'); }
    for (let i = 0; i + 1 < isl.length; i++) hline(Math.max(isl[i][2], isl[i + 1][2]), isl[i][1] + 1, isl[i + 1][0] - 1, '=');
    for (let c = p0 + 1; c <= p1; c += 6) for (let k = 0; k < 3; k++) set(c + k, bottom(c + k) - 1, '=');
  },
};

// --- keeping a room's obligations ---------------------------------------------------------------
// A template replaces the whole grid, and the painters above emit no P, F, K or G. On some
// rooms that silently deletes something the game then refuses every save over (a separate
// map's start room holds the only P, RDA-3) or makes a map unfinishable (its only Goal F).
// preserveTemplateObligations re-plants what the old map had and the new one lacks: the wake
// spawn P, the Goal F, and in a boss room the anchor K and the gates G (each at its old tile
// where the template left air there, else at the nearest good landing spot). Returns
// { map, planted: [glyphs] }.
export function preserveTemplateObligations(oldMap, newMap, { boss = false } = {}) {
  const rows = (newMap || []).length, cols = rows ? newMap[0].length : 0;
  if (!rows || !cols) return { map: newMap, planted: [] };
  const grid = (newMap || []).map(l => [...l]);
  const spots = (map, ch) => { const out = []; (map || []).forEach((row, r) => { for (let c = 0; c < String(row).length; c++) if (row[c] === ch) out.push([c, r]); }); return out; };
  const solidBelow = (c, r) => r + 1 < rows && (ROUTE_BLOCKED.has(grid[r + 1][c]) && !'^v<>~'.includes(grid[r + 1][c]) || grid[r + 1][c] === '=');
  // A tile these glyphs can sit on: air (or a plank) with something to stand on under it.
  const plantable = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && (grid[r][c] === '.' || grid[r][c] === '=') && solidBelow(c, r);
  const findSpot = oldSpots => {
    for (const [c, r] of oldSpots) if (plantable(c, r)) return [c, r];
    for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < cols; c++) if (plantable(c, r)) return [c, r];
    for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < cols; c++) if (grid[r][c] === '.' || grid[r][c] === '=') return [c, r];
    return null;
  };
  const planted = [];
  const sure = (ch, { search = true } = {}) => {
    const before = spots(oldMap, ch), now = spots(grid, ch);
    if (!before.length || now.length) return;
    const spot = search ? findSpot(before) : (before.find(([c, r]) => c < cols && r < rows && (grid[r][c] === '.' || grid[r][c] === '=')) || null);
    if (!spot) return;
    grid[spot[1]][spot[0]] = ch; planted.push(ch);
  };
  sure('P'); // the start room's wake spawn: exactly one, or no save ever passes
  sure('F'); // the map's Goal, if this room held it
  if (boss) { sure('K'); // each old gate that still has air at its old tile goes back there
    for (const [c, r] of spots(oldMap, 'G')) if (c < cols && r < rows && (grid[r][c] === '.' || grid[r][c] === '=')) { grid[r][c] = 'G'; planted.push('G'); }
  }
  return { map: grid.map(l => l.join('')), planted };
}

// --- build --------------------------------------------------------------------------------------
// opts: { cols, rows } in tiles, or { w, h } in screens; `cells` and `doors` as described above.
export function buildTemplate(id, opts = {}) {
  if (!PAINTERS[id]) throw new Error(`unknown room template '${id}'`);
  const cols = Math.round(opts.cols ?? (opts.w ?? 1) * CW);
  const rows = Math.round(opts.rows ?? (opts.h ?? 1) * CH);
  if (!(cols > 0) || !(rows > 0)) throw new Error('a room template needs a positive size');
  const cells = (opts.cells && opts.cells.length ? opts.cells : [{ c0: 0, r0: 0, c1: cols - 1, r1: rows - 1 }])
    .map(k => ({ c0: k.c0, r0: k.r0, c1: k.c1, r1: k.r1 }));
  const doors = (opts.doors || [])
    .filter(d => d && ['L', 'R', 'T', 'B'].includes(d.side) && Number.isFinite(d.wall) && Number.isFinite(d.a) && Number.isFinite(d.b))
    .map(d => ({ side: d.side, wall: d.wall, a: Math.min(d.a, d.b), b: Math.max(d.a, d.b) }));
  const ctx = makeCtx(cols, rows, cells);
  PAINTERS[id](ctx);
  finishDoors(ctx, doors);
  return ctx.grid.map(r => r.join(''));
}

// True when every door's inside tile can be reached from every other door's, moving tile to
// tile through air and planks (not through rock or hazards). With fewer than two doors the
// room is trivially connected; a door whose inside tile is blocked fails.
export function hasDoorRoute(map, doors = []) {
  if (!doors.length) return true;
  const rows = map.length, cols = rows ? map[0].length : 0;
  const open = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && !ROUTE_BLOCKED.has(map[r][c]);
  const inside = d => {
    const mid = Math.floor((d.a + d.b) / 2);
    if (d.side === 'L') return [d.wall + 1, mid];
    if (d.side === 'R') return [d.wall - 1, mid];
    if (d.side === 'T') return [mid, d.wall + 1];
    return [mid, d.wall - 1];
  };
  const starts = doors.map(inside);
  if (starts.some(([c, r]) => !open(c, r))) return false;
  const seen = new Set([starts[0].join(',')]), queue = [starts[0]];
  while (queue.length) {
    const [c, r] = queue.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr, key = `${nc},${nr}`;
      if (open(nc, nr) && !seen.has(key)) { seen.add(key); queue.push([nc, nr]); }
    }
  }
  return starts.every(([c, r]) => seen.has(`${c},${r}`));
}
