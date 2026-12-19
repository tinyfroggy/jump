import { TILE, MAX_SPEED } from '../config.js';

// The diagonal eject walk stops after this many heap pops (P6-3); exported so tests can pin the
// algorithmic bound instead of a wall-clock time.
export const EJECT_DIAG_POP_LIMIT = 2048;

// A body that starts this step already overlapping solid (a pane lit, a gate
// shut or a crumble returned onto it) would otherwise be snapped to the far
// side of the tile it overlaps and wedged inside it. Push it out first, along
// the smallest displacement that leaves it free: the exits that clear the
// overlapped tiles, extended tile by tile while the wall continues that way.
// The nearest free exit in bounds wins, whether it is pure-axis or diagonal
// (P7-1: a corner wedge freed 4px diagonally must not be teleported 28px down
// through the wall arm just because a pure-axis exit exists), then any exit at
// all as a last resort.
// A body that starts free is untouched, so no normal trajectory changes.
function ejectFromSolid(level, b, stats) {
  const bump = (k, n = 1) => { if (stats) stats[k] = (stats[k] || 0) + n; };
  if (!level.rectHitsSolid(b.x, b.y, b.w, b.h) || typeof level.isSolidTile !== 'function') return;
  bump('ejectCalls');
  const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
  const r0 = Math.floor(b.y / TILE), r1 = Math.floor((b.y + b.h - 0.001) / TILE);
  let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (!level.isSolidTile(c, r)) continue;
    if (c < minC) minC = c;
    if (c > maxC) maxC = c;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  if (minC === Infinity) return;
  const exits = [
    { dx: minC * TILE - (b.x + b.w), dy: 0 },
    { dx: (maxC + 1) * TILE - b.x, dy: 0 },
    { dx: 0, dy: minR * TILE - (b.y + b.h) },
    { dx: 0, dy: (maxR + 1) * TILE - b.y },
  ];
  // Each exit is extended along its own axis, tile by tile while the wall continues
  // that way. The search runs far enough that a free spot is always reached (the
  // level's own extent is the bound: past the far edge a body is never in solid).
  const reach = Math.max(32, (level.cols || 0) + (level.rows || 0) + 2);
  const byDist = (a, c) => a.d - c.d;
  const pure = [];
  for (let k = 0; k <= reach; k++) for (const e of exits) {
    const grow = k * TILE;
    const dx = e.dx !== 0 ? e.dx + Math.sign(e.dx) * grow : 0;
    const dy = e.dy !== 0 ? e.dy + Math.sign(e.dy) * grow : 0;
    pure.push({ dx, dy, d: Math.abs(dx) + Math.abs(dy) });
  }
  pure.sort(byDist);
  const firstFree = (list, insideOnly) => {
    for (const cand of list) {
      if (insideOnly && !(b.x + cand.dx >= 0 && b.y + cand.dy >= 0 && b.x + cand.dx + b.w <= width && b.y + cand.dy + b.h <= height)) continue;
      bump('rectChecks');
      if (!level.rectHitsSolid(b.x + cand.dx, b.y + cand.dy, b.w, b.h)) return cand;
    }
    return null;
  };
  const tryList = (list, insideOnly) => {
    const cand = firstFree(list, insideOnly);
    if (!cand) return false;
    b.x += cand.dx; b.y += cand.dy; return true;
  };
  // In-bounds exits first: the shortest exit must never be the one out through the
  // level's bottom (or another wall face), which is how a body fully inside a floor
  // tile near its bottom edge used to be teleported below the level. Out-of-bounds
  // candidates stay as a last resort for a level with no free in-bounds spot (and
  // for bodies legitimately straddling an open door edge).
  const width = level.width > 0 ? level.width : (level.cols > 0 ? level.cols * TILE : Infinity);
  const height = level.height > 0 ? level.height : (level.rows > 0 ? level.rows * TILE : Infinity);
  // The nearest free pure-axis exit in bounds, held back until the diagonal
  // search below has had the chance to beat it (P7-1). At equal distance the
  // pure exit keeps winning, as before.
  const pureBest = firstFree(pure, true);
  // Diagonal combinations of the horizontal and vertical exits, nearest first,
  // still inside the level. They cover the corner wedge no single axis can
  // clear, and (P7-1) any diagonal nearer than the best pure-axis exit.
  // The combinations are walked lazily in increasing |dx|+|dy| order (a heap over
  // the sorted horizontal/vertical options) instead of building and sorting every
  // combination up front: reach is O(cols+rows), so the full list is O(reach^2)
  // (~200k candidates in the widest rooms) and cost ~120ms before the nearest —
  // often only 32px away — exit was even tried (P5-3). The nearest free exit is
  // the same; ties keep the original generation order. Pure candidates above are
  // unaffected (they are O(reach)).
  // Diagonal axis options start from the NEAREST alignment that clears one
  // overlapped tile, then step tile by tile outward (P7-1): e.g. A8's body
  // overlaps tiles in rows 11-12, so dy=-6 (clearing row 12 alone) is an
  // option, not only the bounding-box exit dy=-22. Stepping from the nearest
  // alignment still reaches every farther tile-boundary alignment on that
  // side, including the bounding-box exits used for the pure list.
  const axisOpts = bases => {
    const opts = [], seen = new Set();
    for (let k = 0; k <= reach; k++) for (let side = 0; side < 2; side++) {
      const d0 = bases[side];
      const v = d0 !== 0 ? d0 + Math.sign(d0) * k * TILE : 0;
      if (v === 0 || seen.has(v)) continue;
      seen.add(v);
      opts.push({ v, d: Math.abs(v), k, side });
    }
    opts.sort((a, b) => a.d - b.d || a.k - b.k || a.side - b.side);
    return opts;
  };
  const dxOpts = axisOpts([maxC * TILE - (b.x + b.w), (minC + 1) * TILE - b.x]);
  const dyOpts = axisOpts([maxR * TILE - (b.y + b.h), (minR + 1) * TILE - b.y]);
  // Bound the diagonal walk (P6-3): when no in-bounds free spot exists at all
  // (a body embedded in a fully solid region), every pair is a miss and the
  // heap would enumerate the whole pair space (~200k pops, tens of ms — many
  // 120Hz steps) before the last-resort exits below are tried. Real wedges
  // (a body caught where two borders meet) free within a few tiles of the
  // overlapped tiles, i.e. the nearest diagonal pairs; once the walk passes
  // this many candidates, fall through so the eject stays inside a step or two.
  // Pair generation order index, exactly as the old nested kx/hx/ky/hy loops
  // enumerated combinations, for stable tie-breaking at equal distance.
  const pairGen = (xo, yo) => ((xo.k * 2 + xo.side) * (reach + 1) + yo.k) * 2 + yo.side;
  const heapLess = (a, b) => a.s < b.s || (a.s === b.s && a.g < b.g);
  const tryDiag = (insideOnly, maxDist = Infinity) => {
    const heap = [], visited = new Set();
    let pops = 0;
    const push = (i, j) => {
      if (i >= dxOpts.length || j >= dyOpts.length) return;
      const key = i * dyOpts.length + j;
      if (visited.has(key)) return;
      visited.add(key);
      const node = { i, j, s: dxOpts[i].d + dyOpts[j].d, g: pairGen(dxOpts[i], dyOpts[j]) };
      heap.push(node);
      for (let n = heap.length - 1; n > 0;) {
        const parent = (n - 1) >> 1;
        if (!heapLess(heap[n], heap[parent])) break;
        [heap[n], heap[parent]] = [heap[parent], heap[n]];
        n = parent;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let n = 0;;) {
          const l = 2 * n + 1, r = l + 1;
          let m = n;
          if (l < heap.length && heapLess(heap[l], heap[m])) m = l;
          if (r < heap.length && heapLess(heap[r], heap[m])) m = r;
          if (m === n) break;
          [heap[n], heap[m]] = [heap[m], heap[n]];
          n = m;
        }
      }
      return top;
    };
    push(0, 0);
    while (heap.length) {
      // P7-1: the heap yields pairs in increasing |dx|+|dy|, so once the nearest
      // remaining pair cannot beat the best pure-axis exit, none can. Stop
      // there instead of accepting a farther diagonal over that pure exit.
      if (heap[0].s >= maxDist) { bump('diagPops', pops); return false; }
      if (++pops > EJECT_DIAG_POP_LIMIT) { bump('diagPops', pops - 1); return false; }
      const { i, j } = pop();
      push(i + 1, j); push(i, j + 1);
      const dx = dxOpts[i].v, dy = dyOpts[j].v;
      if (insideOnly && !(b.x + dx >= 0 && b.y + dy >= 0 && b.x + dx + b.w <= width && b.y + dy + b.h <= height)) continue;
      bump('rectChecks');
      if (!level.rectHitsSolid(b.x + dx, b.y + dy, b.w, b.h)) { bump('diagPops', pops); b.x += dx; b.y += dy; return true; }
    }
    bump('diagPops', pops);
    return false;
  };
  if (tryDiag(true, pureBest ? pureBest.d : Infinity)) return;
  // No diagonal beat the nearest pure-axis exit: take that exit (P7-1), still
  // in bounds. Only when there is none do the out-of-bounds last resorts run.
  if (pureBest) { b.x += pureBest.dx; b.y += pureBest.dy; return; }
  if (tryList(pure, false)) return;
  tryDiag(false);
}

export function moveBody(level, b, dt, stats = null) {
  b.hitX = 0;
  b.hitY = 0;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > MAX_SPEED) { b.vx *= MAX_SPEED / speed; b.vy *= MAX_SPEED / speed; }

  ejectFromSolid(level, b, stats);

  // Substep a large dt so no substep moves more than half a tile: the axis
  // resolution assumes the destination tile is the one entered. At the game's
  // fixed 1/120 step the largest displacement is 900/120 = 7.5px, so this is
  // always one substep and trajectories are unchanged.
  const biggest = Math.max(Math.abs(b.vx * dt), Math.abs(b.vy * dt));
  const steps = biggest > TILE / 2 ? Math.ceil(biggest / (TILE / 2)) : 1;
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) {
    const dx = b.vx * sdt;
    b.x += dx;
    if (dx !== 0 && level.rectHitsSolid(b.x, b.y, b.w, b.h)) {
      b.x = dx > 0 ? Math.floor((b.x + b.w) / TILE) * TILE - b.w : (Math.floor(b.x / TILE) + 1) * TILE;
      b.hitX = Math.sign(dx);
      b.vx = 0;
    }

    const dy = b.vy * sdt, prevBottom = b.y + b.h;
    b.y += dy;
    if (dy !== 0 && level.rectHitsSolid(b.x, b.y, b.w, b.h)) {
      b.y = dy > 0 ? Math.floor((b.y + b.h) / TILE) * TILE - b.h : (Math.floor(b.y / TILE) + 1) * TILE;
      b.hitY = Math.sign(dy);
      b.vy = 0;
    }
    // Chapter rooms only (js/chapter/room-level.js): one-way planks catch a body
    // arriving from the gravity side (above normally, below when flipped).
    if (level.oneways && !b.hitY && dy !== 0 && level.landOneway(b, prevBottom)) {
      b.hitY = Math.sign(dy);
      b.vy = 0;
    }
  }

  b.grounded = settle(level, b);
}

// Grounded means the feet are ON the surface (GAMEPLAY-4). The probe reaches a little past
// the feet (0.5 px for stone, 0.6 px for a plank); a falling body whose feet stopped inside
// that band used to report grounded a step before the landing snap, still a fraction of a
// pixel in the air. It is now snapped onto the surface it found, so grounded and the
// landing position always agree. gravSign -1 (the Gravity Bell, js/works/world/traps.js):
// the body stands on the ceiling, so the probe and the snap mirror upward.
function settle(level, b) {
  const flip = b.gravSign === -1;
  if (flip ? b.vy > 0 : b.vy < 0) return false;
  if (flip ? level.rectHitsSolid(b.x, b.y - 0.5, b.w, b.h) : level.rectHitsSolid(b.x, b.y + 0.5, b.w, b.h)) {
    const y = flip ? Math.floor((b.y + 1e-6) / TILE) * TILE : Math.ceil((b.y + b.h - 1e-6) / TILE) * TILE - b.h;
    if (y !== b.y && Math.abs(y - b.y) <= 0.5 && !level.rectHitsSolid(b.x, y, b.w, b.h)) b.y = y;
    return true;
  }
  if (!(level.oneways > 0)) return false;
  if (typeof level.onewaySurface !== 'function') return level.standingOnOneway(b);
  const surface = level.onewaySurface(b);
  if (surface === null) return false;
  const y = flip ? surface : surface - b.h;
  if (y !== b.y && !level.rectHitsSolid(b.x, y, b.w, b.h)) b.y = y;
  return true;
}
