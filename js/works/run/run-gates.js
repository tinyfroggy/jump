// Boss gates (G) for a boss of your own: any living boss-tier foe made in the editors, with a
// fight plan or without one. The game's own bosses drive their gates themselves (run.js).
//
// Shut gates belong to the fight that shut them: they open when the bosses the hero was shut in
// with are dead, even while another boss waits behind gates of its own (V6-rooms-2). run._cgc
// holds those bosses.
//
// The gates shut behind the hero, never in front (V5-RM-1 / V5-content-1): they wait until the
// hero is inside the arena with a boss they can get to. setGates refuses while a body stands in a
// gate tile; then every gate with nobody in it shuts and the others are tried again each step
// (V5-coverage-9). Any body that stays in a gate — the boss, a mini-boss, a plain foe or a
// stationary pod whose body overlaps the gate tile (V7-content-2), whatever its centre, even
// spawned inside the gate block (V7-rooms-2) — is stepped clear after a linger: a boss to the
// hero's side, any other foe to the side it was placed on, so one that never moves cannot hold
// its gate open for good. A foe with nowhere clear to stand is shut out anyway: its gate shuts
// without it, never onto the hero.
import { TILE } from '../../config.js';
import { T } from '../../chapter/room-level.js';
import { arenaFoothold, trialLocked } from './run-trials.js';

const LINGER = 1; // seconds a body may stand in a gate before it is stepped out of it

export function tickFoeGates(world, dt) {
  const run = world.works, level = world.level;
  if (run.trial && run.trial.active && trialLocked(run)) return; // a running trial owns the gates
  const bosses = world.enemies.filter(e => !e.dead && e.tier === 'boss');
  if (run._cgc && !run._cgc.some(b => bosses.includes(b))) {
    const next = arenaBosses(world, bosses); // one that is in here too keeps them shut
    run._cgc = next.length ? next : false;
    if (!run._cgc) level.setGates(true);
  }
  if (!bosses.length || !level.gatesOpen || !level.gates.length) return;
  const here = arenaBosses(world, bosses);
  if (!here.length) { run._gateWait = 0; return; }
  const bodies = [world.player, ...world.enemies.filter(e => !e.dead)];
  let shutIn = here;
  const before = shutTiles(level);
  if (level.setGates(false, bodies)) run._gateWait = 0;
  else {
    shutClearGates(level, bodies);
    run._gateWait = (run._gateWait || 0) + dt;
    if (run._gateWait >= LINGER) {
      const foes = [...here, ...world.enemies.filter(e => !e.dead && !here.includes(e))];
      const stuck = stepOutOfGates(world, level, foes);
      // Retry at once, now the blockers are stepped out — a patroller crossing the gate would
      // otherwise step back in each tick before the next try. Only if the hero is still shut in
      // with a boss (stepping a boss inside must not shut the hero out of its arena).
      const now = arenaBosses(world, bosses);
      if (now.length) {
        if (level.setGates(false, bodies)) { run._gateWait = 0; shutIn = now; }
        else shutClearGates(level, bodies);
      }
      for (const g of stuck) shutBlock(level, g, world.player);
    }
    if (shutTiles(level) === before) return;
  }
  run._cgc = shutIn; // these shut gates are ours to open again
  arenaFoothold(world); // a hazard return must never put the hero back outside them
}

const shutTiles = level => level.gates.filter(g => level.solid[g.r * level.cols + g.c]).length;

// Shuts each whole gate that has nobody in it. level.gatesOpen stays true until all of them are.
function shutClearGates(level, bodies) {
  for (const g of gateBlocks(level)) {
    if (!bodies.some(b => cellsOf(level, b).some(i => g.cells.includes(i)))) g.cells.forEach(i => { level.solid[i] = 1; });
  }
}

// Steps every foe standing in a gate clear of it, bosses of the fight first. Returns the gate
// blocks still blocked afterwards — a foe with nowhere clear to stand — for the caller to shut
// anyway (never onto the hero).
function stepOutOfGates(world, level, foes) {
  const hero = world.player, blocks = gateBlocks(level), stuck = new Set();
  const heroCells = new Set(cellsOf(level, hero));
  for (const foe of foes) {
    for (const g of blocks) {
      if (!cellsOf(level, foe).some(i => g.cells.includes(i))) continue;
      const to = findClearSpot(level, foe, g, hero, heroCells);
      if (!to) { stuck.add(g); continue; }
      moveFoe(foe, to);
    }
  }
  return [...stuck];
}

// Shuts one gate block even though a foe stands in it: the foe is pushed clear by the physics
// (or, for an anchored kind pinned to its spawn, stays drawn over the shut tile while the fight
// goes on inside). Never shut onto the hero.
function shutBlock(level, g, hero) {
  if (cellsOf(level, hero).some(i => g.cells.includes(i))) return false;
  g.cells.forEach(i => { level.solid[i] = 1; });
  if (level.gates.every(gt => level.solid[gt.r * level.cols + gt.c])) level.gatesOpen = false;
  return true;
}

// The side of a gate a foe standing in it belongs on: a boss to the hero's side (it is shut in
// with the hero), any other foe to the side it was spawned on. A centre inside the gate block
// is side 0 for both measures, so either falls back to the other side, then to its own centre.
function preferredSide(foe, g, hero) {
  const home = Number.isFinite(foe.spawnX) && Number.isFinite(foe.spawnY) ? { x: foe.spawnX, y: foe.spawnY, w: foe.w, h: foe.h } : foe;
  const spawnSide = sideOf(g, home), heroSide = wholly(g, hero) || sideOf(g, hero);
  const centre = foe[g.axis] + foe[g.size] / 2 < (g.lo + g.hi) / 2 ? -1 : 1;
  return foe.tier === 'boss' ? heroSide || spawnSide || centre : spawnSide || heroSide || centre;
}

// The nearest clear spot beside the gate: flush past it on the foe's own side first, then
// further along that side, then the other side, then with a sideways shift (a foe respawned on
// the floor line may only fit a step up or down). Clear means in bounds, no solid or gate tile,
// and not on top of the hero.
function findClearSpot(level, foe, g, hero, heroCells) {
  const fit = to => to.x >= 0 && to.y >= 0 && to.x + foe.w <= level.cols * TILE && to.y + foe.h <= level.rows * TILE
    && cellsOf(level, to).every(i => !level.solid[i] && level.kind[i] !== T.GATE && !heroCells.has(i));
  const pref = preferredSide(foe, g, hero);
  const at = (side, k, perp) => {
    const to = { x: foe.x, y: foe.y, w: foe.w, h: foe.h };
    to[g.axis] = side > 0 ? g.hi + k * TILE : g.lo - foe[g.size] - k * TILE;
    to[g.axis === 'x' ? 'y' : 'x'] += perp * TILE;
    return to;
  };
  for (const side of [pref, -pref]) {
    for (let k = 0; k <= level.cols + level.rows; k++) { const to = at(side, k, 0); if (fit(to)) return to; }
  }
  for (const side of [pref, -pref]) {
    for (const perp of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      for (let k = 0; k <= 8; k++) { const to = at(side, k, perp); if (fit(to)) return to; }
    }
  }
  return null;
}

// Moves a foe to a clear spot, spawn and home anchors with it: anchored kinds (pods, sentries)
// are pinned to their spawn each step, so leaving the anchor in the gate would snap them back.
function moveFoe(foe, to) {
  const dx = to.x - foe.x, dy = to.y - foe.y;
  foe.x = to.x; foe.y = to.y; foe.vx = 0; foe.vy = 0;
  if (Number.isFinite(foe.spawnX)) foe.spawnX += dx;
  if (Number.isFinite(foe.spawnY)) foe.spawnY += dy;
  if (Number.isFinite(foe.homeX)) foe.homeX += dx;
  if (Number.isFinite(foe.homeY)) foe.homeY += dy;
}

// The tiles of the level a box covers, as indices.
function cellsOf(level, b) {
  const out = [];
  const c0 = Math.max(0, Math.floor(b.x / TILE)), c1 = Math.min(level.cols - 1, Math.floor((b.x + b.w - 0.001) / TILE));
  const r0 = Math.max(0, Math.floor(b.y / TILE)), r1 = Math.min(level.rows - 1, Math.floor((b.y + b.h - 0.001) / TILE));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(r * level.cols + c);
  return out;
}

// Every tile the hero can get to with the gates taken as rock. The hero fits in one tile, gravity
// is ignored, and a crumbling block counts as open (it goes once stood on).
function walkFrom(level, start) {
  const { cols, rows } = level;
  const open = i => level.kind[i] !== T.GATE && (!level.solid[i] || level.kind[i] === T.CRUMBLE);
  const seen = new Uint8Array(cols * rows), stack = [];
  const visit = i => { if (!seen[i] && open(i)) { seen[i] = 1; stack.push(i); } };
  start.forEach(visit);
  while (stack.length) {
    const i = stack.pop(), c = i % cols, r = (i - c) / cols;
    if (c > 0) visit(i - 1);
    if (c < cols - 1) visit(i + 1);
    if (r > 0) visit(i - cols);
    if (r < rows - 1) visit(i + cols);
  }
  return seen;
}

// The bosses the hero is shut in with, or would be if the gates shut now; none while the hero
// is outside their arena.
function arenaBosses(world, bosses) {
  const level = world.level, p = world.player;
  const hero = cellsOf(level, p);
  if (hero.some(i => level.kind[i] === T.GATE)) return []; // standing in a gate
  const seen = walkFrom(level, hero);
  // A boss standing in a gate has no cell the walk can reach (gate tiles are walls to it), yet
  // it is in this fight when its body touches the gate tiles next to the hero's region — a boss
  // spawned in the middle of a thick gate may end inside the block without reaching past it.
  const near = new Uint8Array(seen);
  for (let changed = true; changed;) {
    changed = false;
    for (const gt of level.gates) {
      const i = gt.r * level.cols + gt.c;
      if (near[i]) continue;
      const touches = (gt.c > 0 && near[i - 1]) || (gt.c < level.cols - 1 && near[i + 1]) || (gt.r > 0 && near[i - level.cols]) || (gt.r < level.rows - 1 && near[i + level.cols]);
      if (touches) { near[i] = 1; changed = true; }
    }
  }
  const here = bosses.filter(b => cellsOf(level, b).some(i => near[i]));
  if (!here.length) return here;
  // The walk still reaches a way in when a gap leads past a gate (no rock above it, say), or when
  // the hero is in front of the gates with a boss that ran out. Then the hero must also be on the
  // arena's side (where the boss was placed) of every gate between that way in and the arena.
  const doors = (world.works.info.doors || []).map(d => doorway(level, d));
  const ways = doors.filter(w => w.cells.some(i => seen[i]));
  const gates = gateBlocks(level);
  // The arena side of a gate: the side away from the way in this gate guards. Fixed per gate
  // (not per reachable way, or a second door beyond the arena would argue the arena is behind
  // the hero and the gates would never shut). A door in from the direction the gate is crossed
  // (L/R for an upright gate, T/B for a flat one) is that way in — the gate plugs the corridor
  // from it, wherever along its wall it sits — so the arena is away from the nearest such door.
  // That side wins even over where the boss was placed: a boss painted between that door and
  // the gate (in the vestibule) must not redefine the vestibule as its arena, or the gates
  // shut in front of the entering hero, sealing the empty arena away (V9-coverage-2). When the
  // room has no such door, the gate guards a pocket beside the main room (a ceiling door
  // beside an upright gate, a side door below a flat gate) and the nearest door overall may
  // lie in the arena itself: taking the side away from it flipped the arena to the pocket, so
  // the gates never shut (V9-content-1). Then a placed boss's side defines the arena, and for
  // a boss placed with its centre inside the gate block (home side 0) the gate's larger side
  // does.
  const nearest = (g, list) => {
    let best = null, bestD = Infinity;
    for (const w of list) {
      const m = w[g.axis], d = m < g.lo ? g.lo - m : m > g.hi ? m - g.hi : 0;
      if (d < bestD) { bestD = d; best = w; }
    }
    return best;
  };
  const axialArena = g => {
    const axial = doors.filter(w => g.axis === 'x' ? (w.side === 'L' || w.side === 'R') : (w.side === 'T' || w.side === 'B'));
    if (!axial.length) return 0;
    const s = sideOf(g, nearest(g, axial));
    return s ? -s : 0;
  };
  const arenaOf = g => {
    const a = axialArena(g);
    if (a) return a;
    const [minus, plus] = sideCounts(level, g);
    if (minus !== plus) return minus > plus ? -1 : 1;
    const near = nearest(g, doors), s = near ? sideOf(g, near) : 0;
    return s || wholly(g, p);
  };
  return here.filter(boss => {
    const home = { x: boss.spawnX, y: boss.spawnY, w: boss.w, h: boss.h };
    return gates.every(g => {
      const homeSide = sideOf(g, home), bossSide = wholly(g, boss), heroSide = wholly(g, p);
      // The boss itself must be on the hero's side of the gate, not just placed there: a boss
      // spawned with its centre inside the gate block (home side 0, only reachable through
      // imported/legacy data — the editor refuses creating it) walks out through the open gate
      // before the linger steps it clear, and shutting now would seal it in the vestibule with
      // the hero inside the arena (V8-rooms-2). A boss straddling the gate (side 0) still
      // counts — the step-out places it on the hero's side. A boss that broke into the hero's
      // chamber from its own side (judged by where it is now, not where it was placed) counts
      // too: it is on the hero's side of every gate here.
      if (bossSide && heroSide && bossSide !== heroSide) return false;
      if (!ways.length) return true;
      const arena = axialArena(g) || homeSide || arenaOf(g);
      return ways.every(w => !arena || sideOf(g, w) * arena >= 0 || heroSide === arena); // the whole body, not just past halfway
    });
  });
}

// A door's opening as tiles and as a point-sized box at its middle.
function doorway(level, d) {
  const across = d.side === 'L' || d.side === 'R', cells = [];
  for (let i = d.a; i <= d.b; i++) {
    const c = across ? d.wall : i, r = across ? i : d.wall;
    if (c >= 0 && r >= 0 && c < level.cols && r < level.rows) cells.push(r * level.cols + c);
  }
  const mid = (d.a + d.b + 1) / 2, wall = d.wall + 0.5;
  return { cells, side: d.side, x: (across ? wall : mid) * TILE, y: (across ? mid : wall) * TILE, w: 0, h: 0 };
}

// Each run of touching gate tiles as one block: upright (crossed left to right) or flat (crossed
// up and down). A square block is flat when rock closes both its sides, as a floor hatch.
function gateBlocks(level) {
  const { cols } = level;
  const left = new Set(level.gates.map(g => g.r * cols + g.c)), blocks = [];
  for (const g of level.gates) {
    if (!left.delete(g.r * cols + g.c)) continue;
    let c0 = g.c, c1 = g.c, r0 = g.r, r1 = g.r;
    const stack = [[g.c, g.r]], cells = [g.r * cols + g.c];
    while (stack.length) {
      const [c, r] = stack.pop();
      c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r);
      for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
        if (nc >= 0 && nc < cols && left.delete(nr * cols + nc)) { stack.push([nc, nr]); cells.push(nr * cols + nc); }
      }
    }
    const tall = r1 - r0, wide = c1 - c0;
    const upright = tall > wide || (tall === wide && !(level.isSolidTile(c0 - 1, r0) && level.isSolidTile(c1 + 1, r0)));
    blocks.push(upright ? { cells, axis: 'x', size: 'w', lo: c0 * TILE, hi: (c1 + 1) * TILE } : { cells, axis: 'y', size: 'h', lo: r0 * TILE, hi: (r1 + 1) * TILE });
  }
  return blocks;
}

// Open tiles on each side of a gate block, by tile middles on the gate axis (the walk's
// notion of open: crumbling blocks count, gate tiles never do).
function sideCounts(level, g) {
  const { cols, rows } = level;
  const open = i => level.kind[i] !== T.GATE && (!level.solid[i] || level.kind[i] === T.CRUMBLE);
  let minus = 0, plus = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (!open(i)) continue;
    const m = (g.axis === 'x' ? c : r) * TILE + TILE / 2;
    if (m < g.lo) minus++; else if (m > g.hi) plus++;
  }
  return [minus, plus];
}

// -1 before the gate block, 1 past it, 0 within its thickness (by the box's middle).
function sideOf(g, box) {
  const m = box[g.axis] + box[g.size] / 2;
  return m < g.lo ? -1 : m > g.hi ? 1 : 0;
}
function wholly(g, box) {
  const from = box[g.axis];
  return from + box[g.size] <= g.lo ? -1 : from >= g.hi ? 1 : 0;
}
