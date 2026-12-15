// Jump guides for the room editor: pure logic, no DOM.
//
// Simulates the hero's real movement (js/entities/player.js run/brake, gravity,
// jump, air jump and wall jump, js/abilities/sword.js dash, and the body
// collision in js/world/physics.js on a RoomLevel tile grid) step by step at
// the game's own STEP, using the same constants (js/config.js MOVE, js/tuning.js
// SWORD). The node tests (tests/editor/jump-guides.test.mjs) prove these arcs
// land where the real game simulation lands, within one tile.
//
// Grid rows may be strings or arrays of characters (editor grids). Solid
// glyphs are the same set the Works game treats as solid ('#%XYAGH', see
// js/works/run.js SOLIDS); '=' is a jump-through plank (land on top, pass up
// through); everything else is air to collision.
import { MOVE, TILE, STEP, MAX_SPEED } from '../../js/config.js';
import { SWORD } from '../../js/tuning.js';

export const SOLID_GLYPHS = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H']);
export const HERO = { w: 8, h: 14 }; // js/entities/player.js createPlayer

export function buildGuideGrid(rows) {
  const rowCount = rows.length;
  const cols = rowCount ? rows[0].length : 0;
  const solid = new Uint8Array(cols * rowCount);
  const oneway = new Uint8Array(cols * rowCount);
  let oneways = 0;
  for (let r = 0; r < rowCount; r++) {
    const row = rows[r];
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (SOLID_GLYPHS.has(ch)) solid[r * cols + c] = 1;
      else if (ch === '=') { oneway[r * cols + c] = 1; oneways++; }
    }
  }
  const grid = {
    cols, rows: rowCount, solid, oneway, oneways,
    // Outside the room is solid, like the editor's solidAt (undefined = solid).
    isSolidTile(c, r) {
      if (c < 0 || r < 0 || c >= cols || r >= rowCount) return true;
      return solid[r * cols + c] === 1;
    },
    kindAt(c, r) { // 1 solid, 2 oneway, 0 air (for the plank helpers below)
      if (c < 0 || r < 0 || c >= cols || r >= rowCount) return 0;
      const i = r * cols + c;
      return solid[i] ? 1 : oneway[i] ? 2 : 0;
    },
    rectHitsSolid(x, y, w, h) {
      const c0 = Math.floor(x / TILE), c1 = Math.floor((x + w - 0.001) / TILE);
      const r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 0.001) / TILE);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (grid.isSolidTile(c, r)) return true;
      return false;
    },
  };
  return grid;
}

// Can the hero stand on top of tile (c, r)? The tile is solid or a plank, and
// the hero's body above it fits without hitting anything.
export function canStandOn(grid, c, r) {
  if (grid.kindAt(c, r) === 0) return false;
  const x = c * TILE + (TILE - HERO.w) / 2, bottom = r * TILE;
  return !grid.rectHitsSolid(x, bottom - HERO.h, HERO.w, HERO.h);
}

// --- movement replica (mirrors js/entities/player.js + sword.js + physics.js) ---

function landOneway(grid, b, prevBottom) {
  if (!grid.oneways || b.vy < 0) return false;
  const bottom = b.y + b.h;
  const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
  const r0 = Math.floor((prevBottom - 0.01) / TILE) + 1, r1 = Math.floor(bottom / TILE);
  for (let r = Math.max(0, r0); r <= r1; r++) {
    const top = r * TILE;
    if (prevBottom > top + 0.01 || bottom < top) continue;
    for (let c = c0; c <= c1; c++) {
      if (grid.kindAt(c, r) !== 2) continue;
      b.y = top - b.h;
      return true;
    }
  }
  return false;
}

function standingOnOneway(grid, b) {
  if (!grid.oneways) return false;
  const bottom = b.y + b.h, r = Math.round(bottom / TILE);
  if (Math.abs(bottom - r * TILE) > 0.6) return false;
  const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
  for (let c = c0; c <= c1; c++) if (grid.kindAt(c, r) === 2) return true;
  return false;
}

function moveBody(grid, b, dt) {
  b.hitX = 0; b.hitY = 0;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > MAX_SPEED) { b.vx *= MAX_SPEED / speed; b.vy *= MAX_SPEED / speed; }
  const dx = b.vx * dt;
  b.x += dx;
  if (dx !== 0 && grid.rectHitsSolid(b.x, b.y, b.w, b.h)) {
    b.x = dx > 0 ? Math.floor((b.x + b.w) / TILE) * TILE - b.w : (Math.floor(b.x / TILE) + 1) * TILE;
    b.hitX = Math.sign(dx); b.vx = 0;
  }
  const dy = b.vy * dt, prevBottom = b.y + b.h;
  b.y += dy;
  if (dy !== 0 && grid.rectHitsSolid(b.x, b.y, b.w, b.h)) {
    b.y = dy > 0 ? Math.floor((b.y + b.h) / TILE) * TILE - b.h : (Math.floor(b.y / TILE) + 1) * TILE;
    b.hitY = Math.sign(dy); b.vy = 0;
  }
  if (grid.oneways && dy > 0 && !b.hitY && landOneway(grid, b, prevBottom)) { b.hitY = 1; b.vy = 0; }
  b.grounded = b.vy >= 0 && (grid.rectHitsSolid(b.x, b.y + 0.5, b.w, b.h) || (grid.oneways > 0 && standingOnOneway(grid, b)));
}

const approach = (x, y, d) => x < y ? Math.min(x + d, y) : Math.max(x - d, y);

function runAndBrake(p, ix, dt) {
  const accel = p.grounded ? MOVE.accelGround : MOVE.accelAir;
  if (ix !== 0) {
    if (Math.sign(p.vx) !== ix || Math.abs(p.vx) < MOVE.maxRun) {
      const before = p.vx;
      p.vx += ix * accel * dt;
      if (Math.abs(before) <= MOVE.maxRun && Math.abs(p.vx) > MOVE.maxRun && Math.sign(p.vx) === ix) p.vx = ix * MOVE.maxRun;
    } else p.vx = approach(p.vx, ix * MOVE.maxRun, (p.grounded ? MOVE.overspeedGround : MOVE.overspeedAir) * dt);
  } else if (p.wallLockT <= 0) {
    const over = Math.abs(p.vx) > MOVE.maxRun;
    const friction = p.grounded ? (over ? MOVE.overspeedGround : MOVE.frictionGround) : (over ? MOVE.overspeedAir : MOVE.frictionAir);
    p.vx = approach(p.vx, 0, friction * dt);
  }
}

function applyGravity(p, ix, jumpHeld, dt) {
  let g = MOVE.gravity;
  if (jumpHeld && p.jumping && Math.abs(p.vy) < MOVE.apexBand) g *= MOVE.apexGravity;
  p.vy += g * dt;
  const sliding = !p.grounded && p.vy > 0 && ((p.touchL && ix < 0) || (p.touchR && ix > 0));
  p.vy = Math.min(p.vy, sliding ? MOVE.wallSlide : MOVE.maxFall);
  if (!jumpHeld && p.jumping && p.vy < 0) { p.vy *= MOVE.jumpCut; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;
}

function tryJump(grid, p, dt) {
  if (p.grounded) p.coyoteT = MOVE.coyote; else p.coyoteT -= dt;
  if (p.bufferT <= 0) return;
  if (p.coyoteT > 0) {
    p.vy = -MOVE.jumpV; p.jumping = true; p.bufferT = 0; p.coyoteT = 0;
  } else if (p.touchL || p.touchR) { // wall jump, as in player.js
    const side = p.touchL ? -1 : 1;
    p.vx = -side * MOVE.wallJumpVX; p.vy = -MOVE.wallJumpVY;
    p.wallLockT = MOVE.wallLock; p.jumping = false; p.bufferT = 0;
  } else if (p.airJumps > 0) {
    p.airJumps--; p.vy = -MOVE.airJumpV; p.jumping = true; p.bufferT = 0;
  }
}

// One game step for the hero alone: sword first (js/game.js order), then movement.
function stepHero(grid, p, input, dt) {
  // updateSword
  p.swordCd = Math.max(0, p.swordCd - dt);
  if (input.swordPressed) p.swordBufferT = SWORD.buffer;
  if (p.swordBufferT > 0 && p.swordCd <= 1e-9) {
    p.swordCd = SWORD.cooldown; p.swordBufferT = 0;
    const aim = input.aim;
    let dir = aim, scale = 1, dash = true;
    if (p.grounded && aim.y > 0 && SWORD.groundDownProject) { // sword.js dashVector
      if (Math.abs(aim.x) < 0.05) dash = false;
      else { dir = { x: Math.sign(aim.x), y: 0 }; scale = Math.abs(aim.x); }
    }
    const available = p.grounded && !SWORD.groundDashUsesCharge ? true : p.swordCharges > 0;
    if (dash && available) {
      if (!(p.grounded && !SWORD.groundDashUsesCharge)) { p.swordCharges--; p.swordChargeT = -SWORD.rechargeDelay; }
      const base = SWORD.dashSpeed * scale;
      const along = p.vx * dir.x + p.vy * dir.y;
      const carry = SWORD.momentumMode === 'aware' && along > base;
      p.dash = { dir, speed: carry ? along : base, carry, t: SWORD.dashTime, age: 0 };
      p.jumping = false; p.bufferT = 0;
    }
  }
  p.swordBufferT = Math.max(0, p.swordBufferT - dt);

  // updatePlayer
  const ix = input.ix;
  if (ix !== 0) p.facing = ix;
  if (input.jumpPressed) p.bufferT = MOVE.buffer;
  p.bufferT -= dt; p.wallLockT -= dt;
  p.touchL = grid.rectHitsSolid(p.x - 1, p.y + 2, p.w, p.h - 4);
  p.touchR = grid.rectHitsSolid(p.x + 1, p.y + 2, p.w, p.h - 4);

  if (p.dash) {
    const d = p.dash;
    const exit = () => { if (d.carry) { p.vx = d.dir.x * d.speed; p.vy = d.dir.y * d.speed; } else { p.vx *= SWORD.dashKeep; p.vy *= SWORD.dashKeep; } };
    if (d.age > 0 && p.bufferT > 0) { exit(); p.dash = null; }
    else {
      d.age++; d.t -= dt;
      p.vx = d.dir.x * d.speed; p.vy = d.dir.y * d.speed;
      if (d.t <= 1e-9) exit();
      moveBody(grid, p, dt);
      // Mirror player.js (P5-2): coyote time decays while the dash owns the hero
      // and is airborne, instead of freezing until the dash ends.
      if (p.grounded) p.coyoteT = MOVE.coyote; else p.coyoteT -= dt;
      const blocked = (p.hitX && Math.sign(p.hitX) === Math.sign(d.dir.x)) || (p.hitY && Math.sign(p.hitY) === Math.sign(d.dir.y));
      if (d.t <= 1e-9 || blocked) p.dash = null;
      return;
    }
  }

  runAndBrake(p, p.wallLockT > 0 ? 0 : ix, dt);
  applyGravity(p, ix, input.jumpHeld, dt);
  tryJump(grid, p, dt);
  const wasGrounded = p.grounded;
  p.wasGrounded = wasGrounded;
  moveBody(grid, p, dt);
  if (p.grounded) p.airJumps = MOVE.airJumps; // land()
  // sword charge recharge (player.js rechargeAirCharges, sword charge only)
  if (p.grounded && p.swordCharges < SWORD.dashCharges) {
    let t = p.swordChargeT + dt;
    while (t >= SWORD.recharge && p.swordCharges < SWORD.dashCharges) { p.swordCharges++; t -= SWORD.recharge; }
    p.swordChargeT = p.swordCharges < SWORD.dashCharges ? t : 0;
  }
}

// --- the guided moves ---------------------------------------------------------

export const GUIDE_KINDS = {
  jump: { label: 'Jump' },
  run: { label: 'Running jump' },
  double: { label: 'Jump + double jump' },
  dash: { label: 'Jump + sword dash' },
};

const DASH_AT_STEP = 18; // sword pressed 18 steps (0.15 s) after take-off, like the sandbox checks
const MAX_STEPS = 720;   // 6 s at STEP: more than any fall in a room needs

function simulate(grid, startCx, startBottom, spec) {
  const p = {
    x: startCx - HERO.w / 2, y: startBottom - HERO.h, w: HERO.w, h: HERO.h,
    vx: spec.startVx, vy: 0, hitX: 0, hitY: 0, grounded: true, wasGrounded: true,
    touchL: false, touchR: false, coyoteT: 0, bufferT: 0, wallLockT: 0, jumping: false,
    airJumps: MOVE.airJumps, facing: spec.dir || 1,
    swordCd: 0, swordBufferT: 0, swordCharges: SWORD.dashCharges, swordChargeT: 0, dash: null,
  };
  const points = [{ x: startCx, y: startBottom }];
  const tileSet = new Set();
  const addTiles = () => {
    const c0 = Math.floor(p.x / TILE), c1 = Math.floor((p.x + p.w - 0.001) / TILE);
    const r0 = Math.floor(p.y / TILE), r1 = Math.floor((p.y + p.h - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows) tileSet.add(r * grid.cols + c);
  };
  addTiles();
  let wasAir = false, doubleDone = false, landing = null, apexBottom = startBottom, apexPoint = points[0];
  for (let step = 0; step < MAX_STEPS; step++) {
    const jumpPressed = step === 0 || (spec.doubleJump && !doubleDone && step > 0 && !p.grounded && p.vy > 0);
    if (jumpPressed && step > 0) doubleDone = true;
    stepHero(grid, p, {
      ix: spec.dir, jumpHeld: true, jumpPressed,
      swordPressed: spec.dashAt !== undefined && step === spec.dashAt,
      aim: { x: spec.dir || 1, y: 0 },
    }, STEP);
    addTiles();
    const cx = p.x + p.w / 2, bottom = p.y + p.h;
    if (bottom < apexBottom) { apexBottom = bottom; apexPoint = { x: cx, y: bottom }; }
    if (step % 2 === 0 || step === MAX_STEPS - 1) points.push({ x: cx, y: bottom });
    if (!p.grounded) wasAir = true;
    if (step > 2 && p.grounded && wasAir) {
      landing = { x: cx, y: bottom, c: Math.floor(cx / TILE), r: Math.floor((bottom + 0.5) / TILE) };
      points.push({ x: cx, y: bottom });
      break;
    }
    if (bottom > grid.rows * TILE + 64 || cx < -64 || cx > grid.cols * TILE + 64) { points.push({ x: cx, y: bottom }); break; }
  }
  const tiles = [...tileSet].map(i => [i % grid.cols, Math.floor(i / grid.cols)]);
  return { points, tiles, landing, apexBottom, apexPoint, start: { x: startCx, y: startBottom } };
}

// All guided moves from standing on tile (c, r), or null when the hero cannot
// stand there. Points and tiles are in room pixels / tiles.
export function guideMoves(grid, c, r) {
  if (!canStandOn(grid, c, r)) return null;
  const cx = c * TILE + TILE / 2, bottom = r * TILE;
  const specs = [
    { kind: 'jump', dir: 0, startVx: 0 },
    { kind: 'run', dir: -1, startVx: -MOVE.maxRun },
    { kind: 'run', dir: 1, startVx: MOVE.maxRun },
    { kind: 'double', dir: -1, startVx: -MOVE.maxRun, doubleJump: true },
    { kind: 'double', dir: 1, startVx: MOVE.maxRun, doubleJump: true },
    { kind: 'dash', dir: -1, startVx: -MOVE.maxRun, dashAt: DASH_AT_STEP },
    { kind: 'dash', dir: 1, startVx: MOVE.maxRun, dashAt: DASH_AT_STEP },
  ];
  return {
    c, r, start: { x: cx, y: bottom },
    moves: specs.map(spec => {
      const sim = simulate(grid, cx, bottom, spec);
      return {
        kind: spec.kind, dir: spec.dir,
        label: spec.dir < 0 && spec.kind !== 'jump' ? `${GUIDE_KINDS[spec.kind].label} left` : spec.dir > 0 ? `${GUIDE_KINDS[spec.kind].label} right` : GUIDE_KINDS[spec.kind].label,
        points: sim.points, tiles: sim.tiles, landing: sim.landing,
        apexBottom: sim.apexBottom, apexPoint: sim.apexPoint,
        reachTiles: sim.landing ? (sim.landing.x - cx) / TILE : null,
      };
    }),
  };
}
