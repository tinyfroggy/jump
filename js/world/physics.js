import { TILE, MAX_SPEED } from '../config.js';

// A body that starts this step already overlapping solid (a pane lit, a gate
// shut or a crumble returned onto it) would otherwise be snapped to the far
// side of the tile it overlaps and wedged inside it. Push it out first, along
// the smallest displacement that leaves it free: the exits that clear the
// overlapped tiles, extended tile by tile while the wall continues that way.
// In-bounds pure-axis exits win first, then in-bounds diagonals (a corner wedge
// no single axis can clear), then any exit at all as a last resort.
// A body that starts free is untouched, so no normal trajectory changes.
function ejectFromSolid(level, b) {
  if (!level.rectHitsSolid(b.x, b.y, b.w, b.h) || typeof level.isSolidTile !== 'function') return;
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
  const tryList = (list, insideOnly) => {
    for (const cand of list) {
      if (insideOnly && !(b.x + cand.dx >= 0 && b.y + cand.dy >= 0 && b.x + cand.dx + b.w <= width && b.y + cand.dy + b.h <= height)) continue;
      if (!level.rectHitsSolid(b.x + cand.dx, b.y + cand.dy, b.w, b.h)) { b.x += cand.dx; b.y += cand.dy; return true; }
    }
    return false;
  };
  // In-bounds exits first: the shortest exit must never be the one out through the
  // level's bottom (or another wall face), which is how a body fully inside a floor
  // tile near its bottom edge used to be teleported below the level. Out-of-bounds
  // candidates stay as a last resort for a level with no free in-bounds spot (and
  // for bodies legitimately straddling an open door edge).
  const width = level.width > 0 ? level.width : (level.cols > 0 ? level.cols * TILE : Infinity);
  const height = level.height > 0 ? level.height : (level.rows > 0 ? level.rows * TILE : Infinity);
  if (tryList(pure, true)) return;
  // No pure-axis exit is free in bounds (a body wedged where a horizontal and a
  // vertical border meet): try diagonal combinations of the horizontal and
  // vertical exits, nearest first, still inside the level.
  const diag = [];
  const seen = new Set();
  for (let kx = 0; kx <= reach; kx++) for (const e of exits.slice(0, 2)) {
    const dx = e.dx !== 0 ? e.dx + Math.sign(e.dx) * kx * TILE : 0;
    for (let ky = 0; ky <= reach; ky++) for (const f of exits.slice(2)) {
      const dy = f.dy !== 0 ? f.dy + Math.sign(f.dy) * ky * TILE : 0;
      if (dx === 0 || dy === 0) continue;
      const key = `${dx},${dy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diag.push({ dx, dy, d: Math.abs(dx) + Math.abs(dy) });
    }
  }
  diag.sort(byDist);
  if (tryList(diag, true)) return;
  if (tryList(pure, false)) return;
  tryList(diag, false);
}

export function moveBody(level, b, dt) {
  b.hitX = 0;
  b.hitY = 0;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > MAX_SPEED) { b.vx *= MAX_SPEED / speed; b.vy *= MAX_SPEED / speed; }

  ejectFromSolid(level, b);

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

  // gravSign -1 (the Gravity Bell, js/works/world/traps.js): the body stands on the ceiling.
  if (b.gravSign === -1) b.grounded = b.vy <= 0 && (level.rectHitsSolid(b.x, b.y - 0.5, b.w, b.h) || (level.oneways > 0 && level.standingOnOneway(b)));
  else b.grounded = b.vy >= 0 && (level.rectHitsSolid(b.x, b.y + 0.5, b.w, b.h) || (level.oneways > 0 && level.standingOnOneway(b)));
}
