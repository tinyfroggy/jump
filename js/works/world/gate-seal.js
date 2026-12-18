// Whether a boss gate (G) or shutter (H) seals its doorway, as one rule for every judge:
// the Room checklist, Share validation, the author gate's warning and the door audit
// (tools/works/door-rules.mjs) all read this module, so they cannot disagree (V6-content-2).
//
// A connected block of closer tiles is ONE gate, however thick it is painted. It seals
// when rock (or the room's edge) closes it at both ends in one direction: past the top
// and bottom of every column of the block (an upright gate), or past the left and right
// of every row (a flat gate). A gate painted two tiles thick across a side doorway is
// therefore judged upright only: its short horizontal rows are not also floor gates
// needing rock at their own ends — and the mirror holds for a thick flat gate. A single
// tile seals in whichever direction rock closes both ends, as it always did. This is the
// game's own block view (run/run-gates.js gateBlocks: each touching run is one block),
// without its square-block tie-break, which cannot change sealed-or-not here.

export const GATE_SEAL_SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'H']);

// The closer blocks in `rows` (strings), one per connected run of `chars` tiles:
// { ch, c0, c1, r0, r1, vertRuns, horizRuns, vertClosed, horizClosed, sealed, orientation }
// vertRuns/horizRuns are the block's maximal straight runs in that direction, in the
// shape tools/works/door-rules.mjs has always used ({ ch, vert, c, r0, r1 } vertical,
// { ch, vert:false, r, c0, c1 } horizontal). orientation is 'v' or 'h' when exactly one
// direction seals (or, when neither seals, the direction the game would treat the block
// as: the long way, with a square block flat only when rock closes both its top sides),
// and 'both' when rock closes it every way.
export function gateComponents(rows, chars = 'G') {
  const grid = (rows || []).map(r => String(r));
  const H = grid.length;
  if (!H) return [];
  const at = (c, r) => (c < 0 || r < 0 || r >= H || c >= grid[r].length ? '#' : grid[r][c]);
  const solid = (c, r) => GATE_SEAL_SOLID.has(at(c, r));
  const closer = new Set([...chars]);
  const seen = new Set();
  const out = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < grid[r].length; c++) {
    const ch = grid[r][c];
    if (!closer.has(ch) || seen.has(`${c},${r}`)) continue;
    const cells = [];
    const stack = [[c, r]];
    seen.add(`${c},${r}`);
    while (stack.length) {
      const [cc, rr] = stack.pop();
      cells.push([cc, rr]);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = cc + dc, nr = rr + dr, key = `${nc},${nr}`;
        if (nr < 0 || nr >= H || nc < 0 || nc >= grid[nr].length || seen.has(key) || grid[nr][nc] !== ch) continue;
        seen.add(key); stack.push([nc, nr]);
      }
    }
    let c0 = c, c1 = c, r0 = r, r1 = r;
    for (const [cc, rr] of cells) { c0 = Math.min(c0, cc); c1 = Math.max(c1, cc); r0 = Math.min(r0, rr); r1 = Math.max(r1, rr); }
    const inBlock = new Set(cells.map(([cc, rr]) => `${cc},${rr}`));
    // Maximal straight runs of this block, column by column and row by row.
    const runsIn = (fixed, lo, hi, vertical) => {
      const runs = [];
      for (let s = lo; s <= hi; s++) {
        if (!inBlock.has(vertical ? `${fixed},${s}` : `${s},${fixed}`)) continue;
        if (s > lo && inBlock.has(vertical ? `${fixed},${s - 1}` : `${s - 1},${fixed}`)) continue;
        let e = s;
        while (e + 1 <= hi && inBlock.has(vertical ? `${fixed},${e + 1}` : `${e + 1},${fixed}`)) e++;
        runs.push(vertical ? { ch, vert: true, c: fixed, r0: s, r1: e } : { ch, vert: false, r: fixed, c0: s, c1: e });
      }
      return runs;
    };
    const vertRuns = [];
    for (let cc = c0; cc <= c1; cc++) vertRuns.push(...runsIn(cc, r0, r1, true));
    const horizRuns = [];
    for (let rr = r0; rr <= r1; rr++) horizRuns.push(...runsIn(rr, c0, c1, false));
    const vertClosed = vertRuns.every(g => solid(g.c, g.r0 - 1) && solid(g.c, g.r1 + 1));
    const horizClosed = horizRuns.every(g => solid(g.c0 - 1, g.r) && solid(g.c1 + 1, g.r));
    const tall = r1 - r0, wide = c1 - c0;
    // The direction the game treats a square block as (run-gates.js): flat only when
    // rock closes both its top sides, upright otherwise.
    const gameWay = tall > wide || (tall === wide && !(solid(c0 - 1, r0) && solid(c1 + 1, r0))) ? 'v' : 'h';
    const orientation = vertClosed && horizClosed ? 'both'
      : vertClosed ? 'v' : horizClosed ? 'h' : gameWay;
    out.push({ ch, c0, c1, r0, r1, vertRuns, horizRuns, vertClosed, horizClosed, sealed: vertClosed || horizClosed, orientation, gameWay });
  }
  return out;
}

// The blocks that do not seal, in reading order.
export function unsealedGateComponents(rows, chars = 'G') {
  return gateComponents(rows, chars).filter(g => !g.sealed);
}

// The straight runs that must be judged (and, for the door audit, may guard a door):
// the sealing direction's runs, both directions when the block seals every way, and
// the game-way direction's runs when it does not seal at all.
export function componentRuns(g) {
  if (g.orientation === 'both') return [...g.vertRuns, ...g.horizRuns];
  return g.orientation === 'v' ? g.vertRuns : g.horizRuns;
}

// Every closer run in `rows` that belongs to the block's one direction (both, when a
// block seals every way), as the door audit's guard assignment needs them.
export function gateRuns(rows, chars = 'G') {
  return gateComponents(rows, chars).flatMap(componentRuns);
}
