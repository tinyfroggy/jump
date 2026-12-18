// Whether a boss gate (G) or shutter (H) seals its doorway, as one rule for every judge:
// the Room checklist, Share validation, the author gate's warning and the door audit
// (tools/works/door-rules.mjs) all read this module, so they cannot disagree (V6-content-2).
//
// The rule is the game's own (run/run-gates.js gateBlocks, and the tiles' live behaviour):
//   - What counts as a closer: a connected run of touching closer tiles is ONE block,
//     whatever glyphs it mixes. In play a G tile is solid while its fight runs and an H
//     tile is rock until its flag, so `rock, G, G, H, G, rock` seals as surely as plain
//     rock past a pure run (V7-rooms-4: a mixed G/H column was judged unsealed because
//     each glyph's part looked for rock past the other glyph). A closer tile also closes
//     the end of a neighbouring run judged on its own (the G-only judges: H is rock).
//   - Which direction: two questions, two rules, kept apart on purpose (V7-rooms-5).
//     The game's own block direction (run-gates.js gateBlocks — upright when taller than
//     wide, flat when wider, square flat only when rock closes both top sides) is what
//     `orientation` reports, exactly as the game computes it. Whether the block SEALS is
//     the physical question the caps answer: rock past both ends of every column, or of
//     every row — a thick gate across a side door wider than the doorway is tall still
//     plugs the doorway when its columns are capped top and bottom, and holds in play
//     even though the game classifies the block flat for its side tests. Judges therefore
//     follow the caps (componentRuns, the audit's flush report); `orientation` mirrors
//     the game for anything that needs the game's classification.
// A gate painted two tiles thick across a side doorway is therefore judged upright only:
// its short horizontal rows are not also floor gates — and the mirror holds for a thick
// flat gate. A single tile seals in whichever direction rock closes both ends, as it
// always did (that direction is the game's way for a square block, by the same formula).

export const GATE_SEAL_SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'H']);

// The closer blocks in `rows` (strings), one per connected run of `chars` tiles (any mix
// of the closer glyphs touching counts as one block):
// { ch, c0, c1, r0, r1, vertRuns, horizRuns, vertClosed, horizClosed, sealed, orientation, gameWay }
// vertRuns/horizRuns are the block's maximal straight runs in that direction, in the
// shape tools/works/door-rules.mjs has always used ({ ch, vert, c, r0, r1 } vertical,
// { ch, vert:false, r, c0, c1 } horizontal); a run's ch is the first glyph of `chars`
// present in it (pure runs keep their glyph). orientation is the game's block direction
// (gameWay: 'v' upright, 'h' flat — the same value, kept as its own field), or 'both'
// when rock closes the block every way. sealed is closed along either axis (the caps).
export function gateComponents(rows, chars = 'G') {
  const grid = (rows || []).map(r => String(r));
  const H = grid.length;
  if (!H) return [];
  const at = (c, r) => (c < 0 || r < 0 || r >= H || c >= grid[r].length ? '#' : grid[r][c]);
  const closer = new Set([...chars]);
  // A closer tile closes a run's end (an H cap seals a G run for the G-only judges; for a
  // merged GH block the ends are past the whole touching run, so this never fires there).
  const solid = (c, r) => GATE_SEAL_SOLID.has(at(c, r)) || closer.has(at(c, r));
  const seen = new Set();
  const out = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < grid[r].length; c++) {
    const startCh = grid[r][c];
    if (!closer.has(startCh) || seen.has(`${c},${r}`)) continue;
    const cells = [];
    const stack = [[c, r]];
    seen.add(`${c},${r}`);
    while (stack.length) {
      const [cc, rr] = stack.pop();
      cells.push([cc, rr]);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = cc + dc, nr = rr + dr, key = `${nc},${nr}`;
        if (nr < 0 || nr >= H || nc < 0 || nc >= grid[nr].length || seen.has(key) || !closer.has(grid[nr][nc])) continue;
        seen.add(key); stack.push([nc, nr]);
      }
    }
    let c0 = c, c1 = c, r0 = r, r1 = r;
    const present = new Set();
    for (const [cc, rr] of cells) { c0 = Math.min(c0, cc); c1 = Math.max(c1, cc); r0 = Math.min(r0, rr); r1 = Math.max(r1, rr); present.add(grid[rr][cc]); }
    const ch = [...closer].find(x => present.has(x)) || startCh;
    const inBlock = new Set(cells.map(([cc, rr]) => `${cc},${rr}`));
    // Maximal straight runs of this block, column by column and row by row.
    const runsIn = (fixed, lo, hi, vertical) => {
      const runs = [];
      for (let s = lo; s <= hi; s++) {
        if (!inBlock.has(vertical ? `${fixed},${s}` : `${s},${fixed}`)) continue;
        if (s > lo && inBlock.has(vertical ? `${fixed},${s - 1}` : `${s - 1},${fixed}`)) continue;
        let e = s;
        while (e + 1 <= hi && inBlock.has(vertical ? `${fixed},${e + 1}` : `${e + 1},${fixed}`)) e++;
        const runChars = new Set();
        for (let k = s; k <= e; k++) runChars.add(vertical ? grid[k][fixed] : grid[fixed][k]);
        const runCh = [...closer].find(x => runChars.has(x)) || ch;
        runs.push(vertical ? { ch: runCh, vert: true, c: fixed, r0: s, r1: e } : { ch: runCh, vert: false, r: fixed, c0: s, c1: e });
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
    // The game's own block direction (run-gates.js gateBlocks): upright when taller than
    // wide, flat when wider, square flat only when rock closes both its top sides.
    const gameWay = tall > wide || (tall === wide && !(solid(c0 - 1, r0) && solid(c1 + 1, r0))) ? 'v' : 'h';
    const orientation = vertClosed && horizClosed ? 'both' : gameWay;
    const sealed = vertClosed || horizClosed;
    out.push({ ch, c0, c1, r0, r1, vertRuns, horizRuns, vertClosed, horizClosed, sealed, orientation, gameWay });
  }
  return out;
}

// The blocks that do not seal, in reading order.
export function unsealedGateComponents(rows, chars = 'G') {
  return gateComponents(rows, chars).filter(g => !g.sealed);
}

// The straight runs that must be judged (and, for the door audit, may guard a door):
// every direction the caps actually close (both when sealed every way), else the game's
// direction's runs — the runs naming the open ends a player could slip around.
export function componentRuns(g) {
  const runs = [];
  if (g.vertClosed) runs.push(...g.vertRuns);
  if (g.horizClosed) runs.push(...g.horizRuns);
  return runs.length ? runs : g.gameWay === 'v' ? g.vertRuns : g.horizRuns;
}

// Every closer run in `rows` in a direction its caps close (the game's direction when
// nothing closes), as the door audit's guard assignment needs them.
export function gateRuns(rows, chars = 'G') {
  return gateComponents(rows, chars).flatMap(componentRuns);
}
