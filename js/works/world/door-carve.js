// How a door is cut into a room's tiles. The build (tools/works/author-works.mjs and
// custom-apply.mjs) and the Room editor's checklist both use it, so the editor judges the same
// room the game gets.
import { SOLID_TILE_SET, wakeSpawn } from './layout.js';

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

// A door whose whole opening the build keeps as floor (carveDoor's floor band fills it
// when the painted floor rises to the door's top row): the doorway tiles stay rock, so a
// hero arriving through it lands inside the rock, is stood on top of the floor, and cannot
// walk back through. Judged with the same carve the build uses, on the painted tiles:
// every row of the opening kept as floor, and the doorway tiles themselves still rock
// after the carve. The one buried-door rule, shared by the Room editor's checklist
// (editor/rooms/level-checklist.js) and the author (tools/works/custom-apply.mjs), so the
// guide, the save checks and --strict name the same fault with the same remedy (V8-RM-3).
export function buriedDoor(map, door) {
  if (!door || (door.side !== 'L' && door.side !== 'R')) return false;
  const rows = (map || []).map(r => [...String(r)]);
  const g = { at: (c, r) => rows[r]?.[c], set: (c, r, ch) => { if (rows[r]?.[c] !== undefined) rows[r][c] = ch; } };
  const info = carveDoor(g, door);
  return info.length > 0 && info.every(x => x.floor) && info.every(x => tunnels(g.at(door.wall, x.ir)));
}

// The hazard a side door (L/R) lands the hero on, when there is one: slag ('~') or spikes
// ('^v<>') in the tile the placed hero stands in — the opening's bottom row at the first
// tile inside, where his feet row sits — or in the tile just below his feet, which he
// falls onto. Callers consult this only when doorLanding has already refused the door
// (a spike below can bounce the hero across, and then there is no fault to name): a slag
// floor is not a drop, so "add a ledge" — whose tile below the opening is often plain
// border rock — is a remedy that changes nothing; the fault is the hazard at the landing
// tile, and the fix is to paint rock or air over it (V9-PER-1). One rule, shared by the
// author (tools/works/custom-apply.mjs) and the Room editor's checklist, on the carved
// room either way. Returns { col, row, ch, kind: 'slag' | 'spikes' } or null.
export function landingHazard(lines, door) {
  if (!door || (door.side !== 'L' && door.side !== 'R')) return null;
  const ic = door.wall + (door.side === 'L' ? 1 : -1);
  for (const r of [door.b, door.b + 1]) {
    const ch = lines?.[r]?.[ic];
    if (ch === '~') return { col: ic, row: r, ch, kind: 'slag' };
    if (ch && '^v<>'.includes(ch)) return { col: ic, row: r, ch, kind: 'spikes' };
  }
  return null;
}

// Whether a side door (L/R) has a landing inside it, on the room as built (doors already
// cut in), judged exactly the way tests/works/world/doors.test.mjs judges it with real
// physics: the hero (8x14 px, js/entities/player.js) is placed just inside the opening,
// centred in the first tile in, feet on the opening's bottom row boundary (b+1), and held
// toward the door for 240 steps at 1/120 s — no jump. "Lands" therefore means the real
// crossing happens, hazards and crumbles included, step for step as the engine plays it:
// runAndBrake/gravity/wall-slide (player.js, MOVE in config.js), moveBody with its
// push-out eject (physics.js), then afterMove's order (run.js): the crossing check first
// (centre past the wall tile's middle while the feet row is within the span), then the
// hazard hit on the shrunk box — spikes knock the hero away with i-frames and hitstop
// (a spike below the opening can bounce him back up into the span and across), slag and
// pit falls return him to his last firm foothold at the cost of a heart, death respawns
// him at the entry spot with the room rebuilt — then crumble contact (a '%' under his
// feet or pressed at his side cracks in 0.45 s and is gone 2.2 s, which can open a
// crumble plug in his walk path or drop the floor from under him). A crumble floor he
// crosses before it cracks, a spike he takes a knockback from and still crosses, and a
// slag surface he must step onto (hazard return) are therefore judged as the game plays
// them, not by tile kind alone (V8-RM-1). Gates stand open outside a fight ('G' is air);
// 'H' is rock except the shutter tiles of this door itself, which open for its flag, as
// doors.test grants. Foes, traps and boss fights are not simulated (the placement is
// beside the door and the crossing is decided within it, as before). Top/bottom doors
// are not judged here (the hero drops or jumps through them by construction). Lines may
// be strings or char arrays; they must already have this door cut in (carvedLines).
export function doorLanding(lines, door) {
  if (!door || (door.side !== 'L' && door.side !== 'R')) return true;
  const rows = lines?.length || 0, cols = lines[0]?.length || 0;
  if (!rows || !cols) return false;
  const TILE = 16, HW = 8, HH = 14, DT = 1 / 120, STEPS = 240;
  const { wall, a, b, side } = door;
  const glyph = (c, r) => lines[r]?.[c];
  const heldDir = side === 'L' ? -1 : 1;
  // Dynamic tiles: crumbles start idle (solid); the rest of the level's solidity is the
  // shared SOLID_TILE_SET minus 'G' (see above) — '%' overrides by its live state.
  const crumbles = new Map();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (glyph(c, r) === '%') crumbles.set(r * cols + c, { c, r, state: 'idle', t: 0 });
  const solidGlyph = (c, r, ch) => {
    if (ch === '%') { const cr = crumbles.get(r * cols + c); return !cr || cr.state !== 'gone'; }
    if (ch === 'H') return !(door.shutter && c === wall && r >= a && r <= b);
    return SOLID_TILE_SET.has(ch) && ch !== 'G';
  };
  // Level solidity (RoomLevel.isSolidTile): below the room is open, beyond the door's own
  // edge the opening span is open, everything else outside the grid is solid.
  const solidTile = (c, r) => {
    if (r >= rows) return false;
    if (r < 0) return true;
    if (c < 0) return !(side === 'L' && wall === 0 && r >= a && r <= b);
    if (c >= cols) return !(side === 'R' && wall === cols - 1 && r >= a && r <= b);
    return solidGlyph(c, r, glyph(c, r));
  };
  const hitsSolid = (bx, by, bw = HW, bh = HH) => {
    const c0 = Math.floor(bx / TILE), c1 = Math.floor((bx + bw - 0.001) / TILE);
    const r0 = Math.floor(by / TILE), r1 = Math.floor((by + bh - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solidTile(c, r)) return true;
    return false;
  };
  const ic = wall + (side === 'L' ? 1 : -1);
  if (ic < 0 || ic >= cols) return false;
  // The push-out (ejectFromSolid, js/world/physics.js), same candidate order: pure-axis
  // exits extended tile by tile, nearest first; a diagonal only when strictly nearer than
  // the best in-bounds pure exit; out-of-bounds exits only as a last resort. (Diagonals
  // are generated to a 96px cap instead of the engine's lazy heap walk; placement boxes
  // overlap at most the one tile at (ic, b), so the nearest exits are always within it.)
  const ejectFrom = (x0, y0) => {
    let ex = x0, ey = y0;
    if (!hitsSolid(ex, ey)) return [ex, ey];
    const c0 = Math.floor(ex / TILE), c1 = Math.floor((ex + HW - 0.001) / TILE);
    const r0 = Math.floor(ey / TILE), r1 = Math.floor((ey + HH - 0.001) / TILE);
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solidTile(c, r)) {
      if (c < minC) minC = c; if (c > maxC) maxC = c;
      if (r < minR) minR = r; if (r > maxR) maxR = r;
    }
    if (minC === Infinity) return [ex, ey];
    const inBounds = (dx, dy) => ex + dx >= 0 && ey + dy >= 0 && ex + dx + HW <= cols * TILE && ey + dy + HH <= rows * TILE;
    const free = (dx, dy, inside) => (!inside || inBounds(dx, dy)) && !hitsSolid(ex + dx, ey + dy);
    const reach = Math.max(32, cols + rows + 2);
    const pure = [];
    for (let k = 0; k <= reach; k++) for (const [bx, by] of [
      [minC * TILE - (ex + HW), 0], [(maxC + 1) * TILE - ex, 0],
      [0, minR * TILE - (ey + HH)], [0, (maxR + 1) * TILE - ey],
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
    const dxOpts = axisOpts([maxC * TILE - (ex + HW), (minC + 1) * TILE - ex]);
    const dyOpts = axisOpts([maxR * TILE - (ey + HH), (minR + 1) * TILE - ey]);
    const pairGen = (xo, yo) => ((xo.k * 2 + xo.s) * (reach + 1) + yo.k) * 2 + yo.s;
    const diagFirst = (inside, maxDist) => {
      const pairs = [];
      for (const xo of dxOpts) { if (xo.d >= maxDist) continue; for (const yo of dyOpts) { const d = xo.d + yo.d; if (d < maxDist) pairs.push({ dx: xo.v, dy: yo.v, d, g: pairGen(xo, yo) }); } }
      pairs.sort((p, q) => p.d - q.d || p.g - q.g);
      for (const p of pairs.slice(0, 2048)) if (free(p.dx, p.dy, inside)) return p;
      return null;
    };
    const applied = diagFirst(true, pureBest ? pureBest.d : (pureAny ? pureAny.d : 96)) || pureBest || pureAny || diagFirst(false, 96);
    if (applied) { ex += applied.dx; ey += applied.dy; }
    return [ex, ey];
  };
  let [x, y] = ejectFrom(ic * TILE + (TILE - HW) / 2, (b + 1) * TILE - HH);
  // Hazards (RoomLevel.hazardHit): spike danger boxes are the pointed half of their tile;
  // slag bites when the box's feet pass the tile's top 4 px. Spikes win over slag.
  const SPIKE_BOX = { '^': [1, 9, 14, 7], v: [1, 0, 14, 7], '>': [0, 1, 7, 14], '<': [9, 1, 7, 14] };
  const spikes = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const sb = SPIKE_BOX[glyph(c, r)]; if (sb) spikes.push({ ch: glyph(c, r), x: c * TILE + sb[0], y: r * TILE + sb[1], w: sb[2], h: sb[3] }); }
  const hazardHitBox = (bx, by, bw, bh) => {
    for (const s of spikes) if (bx < s.x + s.w && bx + bw > s.x && by < s.y + s.h && by + bh > s.y) return { cause: 'spikes', ch: s.ch, cx: s.x + s.w / 2, cy: s.y + s.h / 2 };
    const c0 = Math.floor(bx / TILE), c1 = Math.floor((bx + bw - 0.001) / TILE);
    const r0 = Math.floor(by / TILE), r1 = Math.floor((by + bh - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (glyph(c, r) === '~' && by + bh > r * TILE + 4) return { cause: 'slag', ch: '~', cx: c * TILE + TILE / 2, cy: r * TILE + TILE / 2 };
    return null;
  };
  // Where a hazard return or a death respawn puts the hero, in the game's own order
  // (devEnterRoom in run.js, which doors.test's placement uses: entrySpawn for the door
  // crossed first, then the room's P, then the room's centre floor). The scan-before-P
  // order matters in wake rooms (a repainted A1, a separate map's start room): a working
  // door there returns the hero to the scan spot inside its own opening, not to P far
  // away — preferring P refused such doors outright (V9-RM-1). Saved arrival entries
  // (def.entries, entrySpawn's first choice in the game) are not carried by this judge's
  // (lines, door) inputs, as before; the scan below is entrySpawn's door scan verbatim.
  // The P fallback is wakeSpawn (layout.js) — the same helper parseRoom uses, so with
  // two or more P tiles the LAST one in reading order is the spot, exactly as in the
  // game (V9-COV-1; keeping the first P flipped verdicts in scan-null 2-P rooms).
  const entrySpot = () => {
    const scanSolid = (c, r) => r < 0 || c < 0 || r >= rows || c >= cols || (SOLID_TILE_SET.has(glyph(c, r)) && glyph(c, r) !== 'G') || '^v<>~'.includes(glyph(c, r) || '');
    const floorBelow = (c, r0) => {
      for (let r = Math.max(0, r0); r < rows - 1; r++) {
        if (scanSolid(c, r)) return null;
        const below = glyph(c, r + 1);
        if ((scanSolid(c, r + 1) && !'^v<>~'.includes(below || '')) || below === '=') return r;
      }
      return null;
    };
    const dirC = side === 'L' ? 1 : -1;
    for (let k = 1; k <= 5; k++) { const r = floorBelow(wall + dirC * k, a); if (r !== null) return { x: (wall + dirC * k) * TILE + TILE / 2, bottom: (r + 1) * TILE }; }
    const p = wakeSpawn(lines); if (p) return p;
    return { x: cols * TILE / 2, bottom: (rows - 1) * TILE };
  };
  const rest = entrySpot();
  let safe = { ...rest };
  let hp = 3, iframeT = 0, hurtT = 0, wallLockT = 0, hitstop = 0, fade = null;
  let vx = 0, vy = 0, grounded = false, facing = heldDir, touchL = false, touchR = false;
  const placeAt = pt => { x = pt.x - HW / 2; y = pt.bottom - HH; vx = 0; vy = 0; grounded = false; };
  const dieFade = () => {
    fade = { t: 0, mid: 0.3, end: 0.5, done: false, act: () => { hp = 3; for (const cr of crumbles.values()) { cr.state = 'idle'; cr.t = 0; } safe = { ...rest }; placeAt(rest); facing = 1; iframeT = 0.35; hurtT = 0; } };
  };
  const hazardReturnFade = () => {
    fade = { t: 0, mid: 0.3, end: 0.44, done: false, act: () => { placeAt(safe); iframeT = 1.0; hurtT = 0; } };
  };
  // run.js hazard(): spikes cost a heart with knockback + i-frames (never while i-framed);
  // slag and pit falls cost a heart and return to the foothold. Returns true when the hit
  // landed, which ends this step's afterMove exactly as in the game.
  const applyHazard = hz => {
    if (hz.cause === 'spikes') {
      if (iframeT > 0) return false;
      hp = Math.max(0, hp - 1); iframeT = 1.0; hurtT = 1.0; wallLockT = 0.1;
      hitstop = Math.min(0.06, Math.max(hitstop, 0.06));
      const dir = Math.sign(x + HW / 2 - hz.cx) || -facing;
      vx = dir * 150;
      if (hz.ch === '^' || hz.ch === 'v') {
        const dy = y + HH / 2 - hz.cy;
        vy = dy !== 0 ? Math.sign(dy) * 170 : hz.ch === 'v' ? 170 : -170;
      } else vy = -170;
      if (hp <= 0) dieFade();
      return true;
    }
    hp = Math.max(0, hp - 1);
    if (hp <= 0) { dieFade(); return true; }
    hazardReturnFade();
    return true;
  };
  const approach = (v, target, maxDelta) => v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target);
  const runAndBrake = ix => {
    const accel = grounded ? 1400 : 900, maxRun = 110;
    if (ix !== 0) {
      if (Math.sign(vx) !== ix || Math.abs(vx) < maxRun) {
        const before = vx;
        vx += ix * accel * DT;
        if (Math.abs(before) <= maxRun && Math.abs(vx) > maxRun && Math.sign(vx) === ix) vx = ix * maxRun;
      } else vx = approach(vx, ix * maxRun, (grounded ? 700 : 90) * DT);
    } else if (wallLockT <= 0) {
      const over = Math.abs(vx) > maxRun;
      vx = approach(vx, 0, (grounded ? (over ? 700 : 1600) : (over ? 90 : 450)) * DT);
    }
  };
  const onewaySurfaceAt = () => {
    const bottom = y + HH, r = Math.round(bottom / TILE);
    if (Math.abs(bottom - r * TILE) > 0.6) return null;
    const c0 = Math.floor(x / TILE), c1 = Math.floor((x + HW - 0.001) / TILE);
    for (let c = c0; c <= c1; c++) if (glyph(c, r) === '=') return r * TILE;
    return null;
  };
  const landOneway = prevBottom => {
    if (vy < 0) return false;
    const bottom = y + HH;
    const r0 = Math.floor((prevBottom - 0.01) / TILE) + 1, r1 = Math.floor(bottom / TILE);
    const c0 = Math.floor(x / TILE), c1 = Math.floor((x + HW - 0.001) / TILE);
    for (let r = Math.max(0, r0); r <= r1; r++) {
      const top = r * TILE;
      if (prevBottom > top + 0.01 || bottom < top) continue;
      for (let c = c0; c <= c1; c++) if (glyph(c, r) === '=') { y = top - HH; return true; }
    }
    return false;
  };
  const settleNow = () => {
    if (vy < 0) return false;
    if (hitsSolid(x, y + 0.5)) {
      const ny = Math.ceil((y + HH - 1e-6) / TILE) * TILE - HH;
      if (ny !== y && Math.abs(ny - y) <= 0.5 && !hitsSolid(x, ny)) y = ny;
      return true;
    }
    const surf = onewaySurfaceAt();
    if (surf === null) return false;
    const ny = surf - HH;
    if (ny !== y && !hitsSolid(x, ny)) y = ny;
    return true;
  };
  const moveNow = () => {
    const [ex, ey] = ejectFrom(x, y);
    x = ex; y = ey;
    const speed = Math.hypot(vx, vy);
    if (speed > 900) { vx *= 900 / speed; vy *= 900 / speed; }
    const biggest = Math.max(Math.abs(vx * DT), Math.abs(vy * DT));
    const subs = biggest > TILE / 2 ? Math.ceil(biggest / (TILE / 2)) : 1, sdt = DT / subs;
    for (let i = 0; i < subs; i++) {
      const dx = vx * sdt;
      x += dx;
      if (dx !== 0 && hitsSolid(x, y)) { x = dx > 0 ? Math.floor((x + HW) / TILE) * TILE - HW : (Math.floor(x / TILE) + 1) * TILE; vx = 0; }
      const dy = vy * sdt, prevBottom = y + HH;
      y += dy;
      let hitY = 0;
      if (dy !== 0 && hitsSolid(x, y)) { y = dy > 0 ? Math.floor((y + HH) / TILE) * TILE - HH : (Math.floor(y / TILE) + 1) * TILE; hitY = Math.sign(dy); vy = 0; }
      if (!hitY && dy !== 0 && landOneway(prevBottom)) vy = 0;
    }
    grounded = settleNow();
  };
  // run.js's stable-foothold test (firmUnder over both feet plus FOOT_MARGIN of plain
  // stone, no hazard in the wider box): where a slag/pit return sends the hero next.
  const firmUnderAt = bx => {
    const bottom = y + HH, r = Math.round(bottom / TILE);
    if (Math.abs(bottom - r * TILE) > 0.6) return false;
    const c0 = Math.floor(bx / TILE), c1 = Math.floor((bx + HW + 12 - 0.001) / TILE);
    for (let c = c0; c <= c1; c++) if (glyph(c, r) !== '#') return false;
    return true;
  };
  // crossedDoor (run.js): centre past the wall tile's middle while the feet row is within
  // the span. The hero always steers into the door in this judge, so a hurt hero is never
  // held at the threshold.
  const crossedNow = () => {
    const along = (y + HH - 1) / TILE;
    if (along < a - 0.5 || along > b + 1.5) return false;
    const mid = (wall + 0.5) * TILE, cx = x + HW / 2;
    return side === 'L' ? cx < mid : cx > mid;
  };
  for (let step = 0; step < STEPS; step++) {
    // A fade (hazard return / death) holds the whole simulation, crumble timers included;
    // hitstop freezes it likewise (game.js stepSim, run.js hold).
    if (fade) {
      fade.t += DT;
      if (!fade.done && fade.t >= fade.mid) { fade.done = true; fade.act(); }
      if (fade.t >= fade.end) fade = null;
      continue;
    }
    if (hitstop > 0) { hitstop = Math.max(0, hitstop - DT); continue; }
    // updatePlayer: no jump is ever pressed in this judge, so the jump buffer stays empty.
    facing = heldDir;
    wallLockT -= DT; hurtT -= DT;
    touchL = hitsSolid(x - 1, y + 2, HW, HH - 4);
    touchR = hitsSolid(x + 1, y + 2, HW, HH - 4);
    runAndBrake(wallLockT > 0 ? 0 : heldDir);
    vy += 900 * DT;
    const sliding = !grounded && vy > 0 && ((touchL && heldDir < 0) || (touchR && heldDir > 0));
    vy = Math.min(vy, sliding ? 70 : 430);
    moveNow();
    // afterMove, in the game's order.
    iframeT = Math.max(0, iframeT - DT);
    if (crossedNow()) return true;
    if (y > rows * TILE + 8) {
      hp = Math.max(0, hp - 1);
      if (hp <= 0) dieFade(); else hazardReturnFade();
      continue;
    }
    const hz = hazardHitBox(x + 1, y + 2, HW - 2, HH - 2);
    if (hz && applyHazard(hz)) continue;
    if (grounded || touchL || touchR) {
      const c0 = Math.floor((x - 1) / TILE), c1 = Math.floor((x + HW + 1) / TILE);
      const r0 = Math.floor(y / TILE), r1 = Math.floor((y + HH + 1) / TILE);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const cr = crumbles.get(r * cols + c);
        if (cr && cr.state === 'idle') { cr.state = 'cracking'; cr.t = 0.45; }
      }
    }
    for (const cr of crumbles.values()) {
      if (cr.state === 'idle') continue;
      cr.t -= DT;
      if (cr.t > 0) continue;
      if (cr.state === 'cracking') { cr.state = 'gone'; cr.t = 2.2; continue; }
      const tx = cr.c * TILE, ty = cr.r * TILE;
      if (x < tx + TILE && x + HW > tx && y < ty + TILE && y + HH > ty) { cr.t = 0.1; continue; }
      cr.state = 'idle';
    }
    if (grounded && firmUnderAt(x - 6) && !hazardHitBox(x - 8, y - 4, HW + 16, HH + 10)) safe = { x: x + HW / 2, bottom: y + HH };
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
