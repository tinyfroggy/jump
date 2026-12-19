// The door audit's rules for one room, as a pure module: the audit tool (door-audit.mjs,
// part of npm run check) and the map author's editor warnings read the same ones, so the
// check never refuses a door the editors said nothing about.
import { gateComponents, componentRuns } from '../../js/works/world/gate-seal.js';

const SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'H']);

// Connected air (4-neighbour, tile cells) of a map; `shut` makes 'G' solid. Over-approximates the
// player's reach (one-tile gaps, planks and spikes count as passable), which is the safe direction.
function components(map, shut) {
  const rows = map.length, cols = map[0].length, comp = new Int32Array(rows * cols).fill(-1);
  const solid = (c, r) => SOLID.has(map[r][c]) || (shut && map[r][c] === 'G');
  let n = 0;
  const sizes = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (solid(c, r) || comp[r * cols + c] >= 0) continue;
    const stack = [r * cols + c]; comp[stack[0]] = n; let size = 0;
    while (stack.length) {
      const i = stack.pop(), cc = i % cols, rr = (i - cc) / cols; size++;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = cc + dc, nr = rr + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || solid(nc, nr)) continue;
        const j = nr * cols + nc; if (comp[j] < 0) { comp[j] = n; stack.push(j); }
      }
    }
    sizes.push(size); n++;
  }
  return { comp, sizes, cols, rows, at: (c, r) => comp[r * cols + c] };
}
const openingCells = (d, rows, cols) => {
  const out = [];
  for (let k = d.a; k <= d.b; k++) {
    if (d.side === 'L' || d.side === 'R') out.push([d.wall, k]);
    else out.push([k, d.wall]);
  }
  return out;
};
// Closer runs (boss gates G, shutters H), vertical or horizontal:
// vertical { ch, vert:true, c, r0, r1 }, horizontal { ch, vert:false, r, c0, c1 }.
// One connected block is one closer, in its sealing direction (js/works/world/
// gate-seal.js, the rule the checklist, Share and the author warning share): a gate
// painted two tiles thick is judged upright only, not also as a floor gate across
// its own thickness (V6-content-2). A block sealed every way offers both directions'
// runs, so either kind of door can claim it as its guard below.
function closerBlocks(map) {
  return gateComponents(map, 'GH');
}
function closerRunsOf(blocks) {
  return blocks.flatMap(componentRuns);
}
// Which closer guards which door: a run on the interior side of an opening,
// overlapping its span (rows for L/R doors, columns for T/B doors) (D4-3).
// There is no distance window (D5-12): a gate 5+ tiles inside its doorway is
// still the door's guard, and the bypass check below must see it — the old
// 4-tile window silently skipped exactly that case, while a shutter door at
// the same distance was flagged for having no closer. Each run guards only
// its nearest eligible door (full-cover first, then closest to the wall):
// without that, a shutter in the doorway opposite would be claimed as the
// guard of an ordinary door on the far wall (B8/C7 false positives).
function assignGuards(doors, runs) {
  const candidates = d => {
    if (d.side === 'L' || d.side === 'R') return runs
      .filter(g => g.vert && g.r1 >= d.a && g.r0 <= d.b && (d.side === 'L' ? g.c >= d.wall : g.c <= d.wall))
      .map(g => ({ g, full: g.r0 <= d.a && g.r1 >= d.b, dist: Math.abs(g.c - d.wall) }));
    if (d.side === 'T' || d.side === 'B') return runs
      .filter(g => !g.vert && g.c1 >= d.a && g.c0 <= d.b && (d.side === 'T' ? g.r >= d.wall : g.r <= d.wall))
      .map(g => ({ g, full: g.c0 <= d.a && g.c1 >= d.b, dist: Math.abs(g.r - d.wall) }));
    return [];
  };
  const pairs = doors.flatMap((d, di) => candidates(d).map(c => ({ di, ...c })))
    .sort((x, y) => (y.full - x.full) || (x.dist - y.dist));
  const byDoor = new Map(), used = new Set();
  for (const p of pairs) {
    if (byDoor.has(p.di) || used.has(p.g)) continue;
    byDoor.set(p.di, p.g); used.add(p.g);
  }
  return byDoor;
}

export function auditRoom(id, rawMap, doors) {
  const map = rawMap.map(l => l.replace(/:/g, '.')); // ladders: rungs are planks at most
  const issues = [], checks = [];
  const hasGate = map.some(l => l.includes('G')), hasShutter = map.some(l => l.includes('H'));
  // A shutter door must be reported even when its closer tiles were repainted
  // away entirely: with no G/H anywhere the early return used to skip the
  // room and the unclosable door was never flagged (D6-11).
  if (!hasGate && !hasShutter && !(doors || []).some(d => d.shutter)) return null;
  const shut = components(map, true), open = components(map.map(l => l.replace(/H/g, '.')), false);
  // The room's main space while shut: the component holding the boss anchor K, else the largest.
  let main = -1;
  for (let r = 0; r < map.length && main < 0; r++) { const c = map[r].indexOf('K'); if (c >= 0) main = shut.at(c, r); }
  if (main < 0) main = shut.sizes.indexOf(Math.max(...shut.sizes));
  // The same space once the closers open (opening them only joins more air to it).
  const mainOpen = main < 0 ? -1 : open.comp[shut.comp.indexOf(main)];
  const blocks = closerBlocks(map);
  const runs = closerRunsOf(blocks);
  const guards = assignGuards(doors, runs);
  for (const [di, d] of doors.entries()) {
    const cells = openingCells(d, map.length, map[0].length);
    // Which closer guards this opening: a closed door (G/H) must separate it from the main space.
    const guard = guards.get(di) || null, guarded = !!guard;
    const reach = cells.filter(([c, r]) => shut.at(c, r) === main);
    const guardName = guard ? (guard.vert ? `col ${guard.c}` : `row ${guard.r}`) : '';
    if (guarded && reach.length) issues.push({ door: `${id}->${d.to}`, what: 'closed door can be bypassed: the opening is reachable from the room with the closer shut', cells: reach });
    if (guarded) checks.push(`${id}->${d.to} (${guard.ch === 'G' ? 'boss gate' : 'shutter'} ${guardName}): ${reach.length ? 'BYPASS while shut' : 'sealed while shut'}`);
    else if (d.shutter) issues.push({ door: `${id}->${d.to}`, what: 'a shutter door with no closer in its opening' });
    // Opened, the door leads into the room: open air just inside the closer, anywhere across the
    // door's span (a room's floor may sit a step above the door's), joins both the opening and the
    // main space. Air that only reaches the opening is a dead end behind the gate (V5-tests-1).
    if (guarded) {
      const inside = [];
      for (let k = d.a; k <= d.b; k++) inside.push(guard.vert ? [guard.c + (d.side === 'L' ? 1 : -1), k] : [k, guard.r + (d.side === 'T' ? 1 : -1)]);
      const joined = mainOpen >= 0 && cells.some(([c, r]) => open.at(c, r) === mainOpen)
        && inside.some(([inC, inR]) => inC >= 0 && inR >= 0 && inC < open.cols && inR < open.rows && open.at(inC, inR) === mainOpen);
      if (!joined) issues.push({ door: `${id}->${d.to}`, what: 'opened door is not traversable' });
    }
  }
  // A closed door fills its opening wall to wall: solid directly past both ends
  // of its block in the direction its caps close (above/below for a column-capped
  // block, left/right for a row-capped one; a block sealed every way is reported in
  // the direction the game treats it as, and an unsealed block in that direction too,
  // naming the ends a player could slip around). The game's block direction
  // (gate-seal `orientation`/`gameWay`, by shape alone) and the sealing direction
  // can differ — a thick gate wider than tall across a side door is capped top and
  // bottom and holds in play though the game classes it flat — so the flush report
  // follows the caps, never the shape alone (V7-rooms-5). One connected block is
  // one closer however thick it is painted, so a thick gate is reported once per
  // column/row run in that direction, never again across its own thickness
  // (V6-content-2).
  for (const block of blocks) {
    const report = block.orientation === 'both' || !block.sealed
      ? (block.gameWay === 'v' ? block.vertRuns : block.horizRuns)
      : (block.vertClosed ? block.vertRuns : block.horizRuns);
    for (const g of report) {
      const kind = g.ch === 'G' ? 'gate' : 'shutter';
      if (g.vert) {
        const above = g.r0 > 0 ? map[g.r0 - 1][g.c] : '#', below = g.r1 + 1 < map.length ? map[g.r1 + 1][g.c] : '#';
        const flush = SOLID.has(above) && SOLID.has(below);
        checks.push(`${id} ${kind} col ${g.c} rows ${g.r0}-${g.r1}: ${flush ? 'flush wall to wall' : `open ${SOLID.has(above) ? 'below' : 'above'}`}`);
        if (!flush) issues.push({ door: `${id} ${kind} col ${g.c}`, what: 'a closed door with air above or below: a fence to jump over or stand on, not a door', cell: [g.c, SOLID.has(above) ? g.r1 + 1 : g.r0 - 1] });
      } else {
        const left = g.c0 > 0 ? map[g.r][g.c0 - 1] : '#', right = g.c1 + 1 < map[0].length ? map[g.r][g.c1 + 1] : '#';
        const flush = SOLID.has(left) && SOLID.has(right);
        checks.push(`${id} ${kind} row ${g.r} cols ${g.c0}-${g.c1}: ${flush ? 'flush wall to wall' : `open ${SOLID.has(left) ? 'right' : 'left'}`}`);
        if (!flush) issues.push({ door: `${id} ${kind} row ${g.r}`, what: 'a closed door with air left or right: a fence to jump over or stand on, not a door', cell: [SOLID.has(left) ? g.c1 + 1 : g.c0 - 1, g.r] });
      }
    }
  }
  return { id, checks, issues };
}
