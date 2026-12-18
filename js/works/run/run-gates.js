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
// (V5-coverage-9). A boss of this fight that stays in a gate is stepped back onto its own side, so
// one that never moves cannot hold its gate open for good.
import { TILE } from '../../config.js';
import { T } from '../../chapter/room-level.js';
import { arenaFoothold, trialLocked } from './run-trials.js';

const LINGER = 1; // seconds a boss may stand in a gate before it is stepped out of it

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
  const before = shutTiles(level);
  if (level.setGates(false, bodies)) run._gateWait = 0;
  else {
    shutClearGates(level, bodies);
    run._gateWait = (run._gateWait || 0) + dt;
    if (run._gateWait >= LINGER) here.forEach(boss => stepOutOfGates(level, boss));
    if (shutTiles(level) === before) return;
  }
  run._cgc = here; // these shut gates are ours to open again
  arenaFoothold(world); // a hazard return must never put the hero back outside them
}

const shutTiles = level => level.gates.filter(g => level.solid[g.r * level.cols + g.c]).length;

// Shuts each whole gate that has nobody in it. level.gatesOpen stays true until all of them are.
function shutClearGates(level, bodies) {
  for (const g of gateBlocks(level)) {
    if (!bodies.some(b => cellsOf(level, b).some(i => g.cells.includes(i)))) g.cells.forEach(i => { level.solid[i] = 1; });
  }
}

// Moves a boss out of the gate it stands in, to the side it was placed on, if there is room there.
function stepOutOfGates(level, boss) {
  const home = { x: boss.spawnX, y: boss.spawnY, w: boss.w, h: boss.h };
  for (const g of gateBlocks(level)) {
    const side = sideOf(g, home);
    if (!side || !cellsOf(level, boss).some(i => g.cells.includes(i))) continue;
    const to = { x: boss.x, y: boss.y, w: boss.w, h: boss.h, [g.axis]: side > 0 ? g.hi : g.lo - boss[g.size] };
    if (cellsOf(level, to).some(i => level.solid[i] || level.kind[i] === T.GATE)) continue;
    boss.x = to.x;
    boss.y = to.y;
  }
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
  const here = bosses.filter(b => cellsOf(level, b).some(i => seen[i]));
  if (!here.length) return here;
  // The walk still reaches a way in when a gap leads past a gate (no rock above it, say), or when
  // the hero is in front of the gates with a boss that ran out. Then the hero must also be on the
  // arena's side (where the boss was placed) of every gate between that way in and the arena.
  const ways = (world.works.info.doors || []).map(d => doorway(level, d)).filter(w => w.cells.some(i => seen[i]));
  if (!ways.length) return here;
  const gates = gateBlocks(level);
  return here.filter(boss => {
    const home = { x: boss.spawnX, y: boss.spawnY, w: boss.w, h: boss.h };
    return gates.every(g => ways.every(w => {
      const arena = sideOf(g, home);
      return sideOf(g, w) * arena >= 0 || wholly(g, p) === arena; // the whole body, not just past halfway
    }));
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
  return { cells, x: (across ? wall : mid) * TILE, y: (across ? mid : wall) * TILE, w: 0, h: 0 };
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

// -1 before the gate block, 1 past it, 0 within its thickness (by the box's middle).
function sideOf(g, box) {
  const m = box[g.axis] + box[g.size] / 2;
  return m < g.lo ? -1 : m > g.hi ? 1 : 0;
}
function wholly(g, box) {
  const from = box[g.axis];
  return from + box[g.size] <= g.lo ? -1 : from >= g.hi ? 1 : 0;
}
