// The shared enemy AI engine: four deterministic, zero-dependency systems every
// Works foe (and, in Works mode only, the chapter-borrowed kinds) builds on. It lives
// with the other shared entity systems so chapter code may use it under its Works
// guard without the engine depending on the Works (tests/architecture.test.mjs).
//
//   1. Platform navigation graph (getPlatformNav / nextNavStep / startNavJump):
//      walkable ledges scanned once per level into segments, with validated directed
//      step / gap-leap / drop links. Agile ground foes use it to jump up onto ledges,
//      leap safe gaps and drop down after the player — never into spikes or slag, and
//      never beyond their home territory.
//   2. Utility-scored action selection (scoreAction / pickUtilityAction): weighted
//      scores over distance band, height, airborne/approaching/behind state, line of
//      sight and across-gap state, with anti-repeat decay so duelists vary their moves.
//   3. Context steering + sibling separation for aerial foes (steerAerial): a
//      12-direction interest/danger map (walls, hazards) plus repulsion from nearby
//      flying kin, so flyers glide around platforms and never stack on one pixel.
//   4. Room combat coordination (claimAttackToken), alert memory (updatePerception)
//      and predictive lead aim (leadTarget): caps simultaneous attackers, remembers a
//      briefly lost player, and leads a running player by a subtle clamped amount.
//
// Deterministic: positions, timers and directions only — no randomness anywhere.
import { TILE, MOVE } from '../config.js';
import { T } from '../chapter/room-level.js';
import { moveBody } from '../world/physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const centre = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export const ALERT_TIME = 2.5; // seconds an enemy pursues a remembered position after sight breaks
export const AERIAL_KINDS = new Set(['wk_tracker', 'wk_flayer', 'wk_veil', 'wk_spindle', 'wk_moth', 'wk_lantern', 'drifter']);

// ---------------------------------------------------------------------------
// 1. Platform navigation graph
// ---------------------------------------------------------------------------
const isSolidKind = k => k === T.SOLID || k === T.CRUMBLE || k === T.CRACKED || k === T.ANCHOR || k === T.GATE;
const isHazardKind = k => k === T.SPIKE || k === T.SLAG;

function tileKind(level, c, r) {
  if (typeof level.kindAt === 'function') return level.kindAt(c, r);
  return level.isSolidTile(c, r) ? T.SOLID : T.EMPTY; // base sandbox levels
}
const solidAt = (level, x, y) => (typeof level.isSolidAt === 'function' ? level.isSolidAt(x, y) : false);
const hazardKindIn = (level, c, r) => isHazardKind(tileKind(level, c, r));

// A tile whose top can be stood on: solid stone (% included) or a one-way plank, with
// clear, hazard-free space directly above it. A spike/slag tile on top of a floor
// disqualifies that column (the segment breaks there).
function walkableTop(level, c, r) {
  const k = tileKind(level, c, r);
  const klass = isSolidKind(k) ? 'solid' : k === T.ONEWAY ? 'oneway' : null;
  if (!klass) return null;
  const above = tileKind(level, c, r - 1);
  if (isSolidKind(above) || isHazardKind(above)) return null;
  return klass;
}

const navCache = new WeakMap();

export function getPlatformNav(level) {
  if (!level) return { segments: [], edges: 0 };
  const cached = navCache.get(level);
  if (cached) return cached;
  const cols = level.cols, rows = level.rows;
  const segments = [];
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const klass = walkableTop(level, c, r);
      if (!klass) { c++; continue; }
      let c1 = c;
      while (c1 + 1 < cols && walkableTop(level, c1 + 1, r) === klass) c1++;
      segments.push({
        id: segments.length, c0: c, c1, row: r, topY: r * TILE,
        x0: c * TILE, x1: (c1 + 1) * TILE, klass, edges: [],
      });
      c = c1 + 1;
    }
  }
  // Directed links between nearby segments (validated once here; per-foe limits and
  // body-size checks are applied in nextNavStep / startNavJump).
  for (const a of segments) {
    for (const b of segments) {
      if (a === b) continue;
      const edge = linkSegments(level, a, b);
      if (edge) a.edges.push(edge);
    }
  }
  const nav = { segments, edges: segments.reduce((n, s) => n + s.edges.length, 0) };
  navCache.set(level, nav);
  return nav;
}

function linkSegments(level, a, b) {
  // Horizontal span relationship.
  let gap, dir;
  if (b.x0 >= a.x1) { gap = b.x0 - a.x1; dir = 1; }
  else if (a.x0 >= b.x1) { gap = a.x0 - b.x1; dir = -1; }
  else { gap = 0; dir = (b.x0 + b.x1) >= (a.x0 + a.x1) ? 1 : -1; }
  if (gap > 5 * TILE) return null;
  const rise = a.topY - b.topY; // > 0: b is higher
  let type;
  if (rise > 0) { if (rise > 4 * TILE || gap > 4 * TILE) return null; type = 'step'; }
  else if (rise < 0) { if (-rise > 8 * TILE || gap > 3 * TILE) return null; type = 'drop'; }
  else {
    // Level ledges need air between them — except ledges that TOUCH (gap 0 at a shared
    // edge): a solid run flowing into a one-way plank at the same height is one walkable
    // route split only by tile class, so the graph must connect it or routes dead-end at
    // the seam (e.g. the Bell Hound reaching A7's planks from the east floor).
    const touching = gap === 0 && (b.x0 === a.x1 || a.x0 === b.x1);
    if (gap < TILE && !touching) return null;
    type = 'gap';
  }
  const takeoffX = dir > 0 ? a.x1 - 2 : a.x0 + 2;
  // Side-by-side ledges land just inside the far ledge; overlapping spans (a drop
  // through a shaft, a step onto a ledge overhead) land just past the takeoff edge.
  const landingX = gap > 0
    ? clamp(dir > 0 ? b.x0 + 10 : b.x1 - 10, b.x0 + 4, b.x1 - 4)
    : clamp(takeoffX + dir * 16, b.x0 + 4, b.x1 - 4);
  // No hazard tiles anywhere in the span between the ledges (tops and the shaft below):
  // a leap or drop over spikes/slag is never offered, and neither is a landing on them
  // (segments already exclude hazard-topped columns).
  const gc0 = Math.floor(Math.min(takeoffX, landingX) / TILE), gc1 = Math.floor(Math.max(takeoffX, landingX) / TILE);
  const rTop = Math.min(a.row, b.row) - 1, rBot = Math.max(a.row, b.row);
  for (let c = gc0; c <= gc1; c++) for (let r = rTop; r <= rBot; r++) {
    if (hazardKindIn(level, c, r)) return null;
  }
  if (type === 'drop' && gap === 0) {
    // Straight down through the overlap: refuse if a one-way ledge sits in the shaft
    // (the graph hops through it instead — a body cannot fall through a plank anyway).
    const lc = Math.floor(landingX / TILE);
    for (let r = a.row + 1; r < b.row; r++) if (tileKind(level, lc, r) === T.ONEWAY) return null;
  }
  // Generic 2-tile headroom over the landing column.
  const lc = Math.floor(landingX / TILE);
  if (isSolidKind(tileKind(level, lc, b.row - 2)) || hazardKindIn(level, lc, b.row - 2)) return null;
  if (type !== 'drop') {
    // Arc clearance: a parabola with its apex ~44 px above the higher ledge must keep a
    // body-clearance band free of rock between takeoff and landing.
    const apexY = Math.min(a.topY, b.topY) - 44;
    const cy = 2 * apexY - (a.topY + b.topY) / 2;
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const x = takeoffX + (landingX - takeoffX) * t;
      const y = (1 - t) * (1 - t) * a.topY + 2 * (1 - t) * t * cy + t * t * b.topY;
      if (solidAt(level, x, y - 20) || solidAt(level, x, y - 8)) return null;
    }
  }
  return { from: a.id, to: b.id, type, dir, takeoffX, landingX, gap, rise, fall: -rise };
}

// The segment the body is standing on (feet exactly on its top), or null.
export function segmentAt(nav, x, footY) {
  for (const s of nav.segments) {
    if (x >= s.x0 - 2 && x <= s.x1 + 2 && Math.abs(s.topY - footY) <= 6) return s;
  }
  return null;
}

// The segment under a point (the closest walkable top at or below it, within 4 tiles).
export function segmentUnder(nav, x, y) {
  let best = null, bestDy = Infinity;
  for (const s of nav.segments) {
    if (x < s.x0 - 2 || x > s.x1 + 2) continue;
    const dy = s.topY - y;
    if (dy >= -6 && dy < bestDy) { best = s; bestDy = dy; }
  }
  return bestDy <= 4 * TILE ? best : null;
}

function edgeAllowed(edge, nav, opts) {
  const to = nav.segments[edge.to];
  if (to.x1 - to.x0 < (opts.minLanding ?? TILE)) return false;
  if (edge.type === 'step' && edge.rise > (opts.upTiles ?? 4) * TILE) return false;
  if (edge.type === 'gap' && edge.gap > (opts.gapTiles ?? 5) * TILE) return false;
  if (edge.type === 'drop' && edge.fall > (opts.dropTiles ?? 8) * TILE) return false;
  if (opts.homeX != null && opts.territory != null && Math.abs(edge.landingX - opts.homeX) > opts.territory) return false;
  return true;
}

// Next hop toward (targetX, targetY) for enemy `e`: walk (same segment, or toward the
// takeoff point), leap (step-up / gap), or drop. Null when no allowed route exists —
// the caller patrols instead of freezing. opts: {upTiles, gapTiles, dropTiles,
// homeX, territory, minLanding}.
export function nextNavStep(nav, e, targetX, targetY, opts = {}) {
  if (!nav || !nav.segments.length || !e) return null;
  const cx = e.x + e.w / 2, footY = e.y + e.h;
  const from = segmentAt(nav, cx, footY);
  if (!from) return null;
  const to = segmentUnder(nav, targetX, targetY);
  if (!to) return null;
  if (to === from) {
    return { action: 'walk', dir: targetX >= cx ? 1 : -1, edge: null, fromSeg: from, toSeg: to, takeoffX: targetX, landingX: targetX };
  }
  // BFS over directed links (fewest hops), filtered by this foe's profile.
  const prev = new Map([[from.id, null]]);
  const queue = [from];
  let hit = null;
  for (let qi = 0; qi < queue.length && !hit; qi++) {
    const seg = queue[qi];
    for (const edge of seg.edges) {
      if (!edgeAllowed(edge, nav, opts)) continue;
      if (prev.has(edge.to)) continue;
      prev.set(edge.to, edge);
      if (edge.to === to.id) { hit = edge; break; }
      queue.push(nav.segments[edge.to]);
    }
  }
  if (!hit) return null;
  // Walk the prev chain back to the first hop out of `from`.
  let first = hit;
  while (first.from !== from.id) first = prev.get(first.from);
  const firstSeg = nav.segments[first.to];
  // At the takeoff when the body's centre is within half a body (plus a step) of the
  // edge point: walking stops a body-width short of a ledge/wall, so a centre-distance
  // tolerance must include the half width or the leap would never trigger.
  if (Math.abs(cx - first.takeoffX) > e.w / 2 + 12) {
    return { action: 'walk', dir: first.takeoffX >= cx ? 1 : -1, edge: first, fromSeg: from, toSeg: firstSeg, takeoffX: first.takeoffX, landingX: first.landingX };
  }
  return {
    action: first.type === 'drop' ? 'drop' : 'leap', dir: first.dir, edge: first,
    fromSeg: from, toSeg: firstSeg, takeoffX: first.takeoffX, landingX: first.landingX,
  };
}

// Ballistic velocity from (fromX, fromY) to (toX, toY) under gravity `grav` (y down).
// The arc's apex sits `apexClear` (default 30px) above the higher ledge; vx is then
// solved from the exact flight time back down to the landing level, so short step-ups
// hop steeply and long gap-leaps stretch flat — both land where asked. opts.speedScale
// (used by startNavJump's validation fan) scales vx around that solution.
export function computeArcVelocity(fromX, fromY, toX, toY, opts = {}) {
  const grav = opts.grav ?? MOVE.gravity;
  const dx = toX - fromX, dy = toY - fromY;
  const apexY = Math.min(fromY, toY) - (opts.apexClear ?? 30);
  const vy = -Math.sqrt(2 * grav * Math.max(4, fromY - apexY));
  const tLand = Math.max(0.18, (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * grav * dy))) / grav);
  let vx = dx / tLand * (opts.speedScale ?? 1);
  vx = clamp(vx, -(opts.maxSpeed ?? 340), opts.maxSpeed ?? 340);
  if (Math.abs(vx) < (opts.minSpeed ?? 55)) vx = (dx >= 0 ? 1 : -1) * (opts.minSpeed ?? 55);
  return { vx, vy, t: tLand };
}

// Validates (per this foe's body) and starts a leap/drop from a nextNavStep result.
// The caller then steps the arc with stepNavLeap. Returns false — and changes nothing —
// when the landing is too narrow, lacks headroom, the arc meets rock or a hazard, or
// the flight would overshoot the landing segment.
export function startNavJump(world, e, step, opts = {}) {
  if (!world || !world.level || !e || !step || !step.edge) return false;
  const level = world.level, toSeg = step.toSeg, edge = step.edge;
  const landingX = clamp(step.landingX, toSeg.x0 + 4, toSeg.x1 - 4);
  if (toSeg.x1 - toSeg.x0 < e.w + 2) return false;
  if (typeof level.rectHitsSolid === 'function' && level.rectHitsSolid(landingX - e.w / 2, toSeg.topY - e.h, e.w, e.h)) return false;
  const fromX = e.x + e.w / 2, fromY = e.y + e.h, grav = MOVE.gravity;
  const hazardAt = typeof level.hazardAt === 'function' ? (x, y) => level.hazardAt(x, y, e.w - 4, 7) : null;
  if (step.action === 'drop' || edge.type === 'drop') {
    const vx = step.dir * (opts.dropSpeed ?? 120);
    let ok = false;
    for (let t = 0; t <= 1.2; t += 1 / 60) {
      const x = fromX + vx * t, y = fromY + 0.5 * grav * t * t;
      if (y >= toSeg.topY) { ok = x >= toSeg.x0 - 4 && x <= toSeg.x1 + 4; break; }
      if (t > 0.05) {
        if (typeof level.rectHitsSolid === 'function' && level.rectHitsSolid(x - e.w / 2, y - e.h, e.w, e.h)) return false;
        if (hazardAt && hazardAt(x - e.w / 2 + 2, y - 7)) return false;
      }
    }
    if (!ok) return false;
    e.vx = vx; e.vy = 0; e.dir = step.dir;
    e._navLeap = { mode: 'drop', t: 0, toSeg: toSeg.id, landingX };
    return true;
  }
  // Leap: try a small fan of vx scales, keep the first clean arc that lands on the segment.
  for (const scale of [1, 0.75, 1.3, 0.55, 1.6]) {
    const base = computeArcVelocity(fromX, fromY, landingX, toSeg.topY, { speedScale: scale });
    const { vx, vy } = base;
    let blocked = false, landX = null;
    for (let t = 0; t <= 1.3; t += 1 / 60) {
      const x = fromX + vx * t, y = fromY + vy * t + 0.5 * grav * t * t;
      if (t > 0.03 && vy + grav * t > 0 && y >= toSeg.topY) { landX = x; break; }
      if (t > 0.03) {
        if (typeof level.rectHitsSolid === 'function' && level.rectHitsSolid(x - e.w / 2, y - e.h, e.w, e.h)) { blocked = true; break; }
        if (hazardAt && hazardAt(x - e.w / 2 + 2, y - 7)) { blocked = true; break; }
      }
    }
    if (!blocked && landX != null && landX >= toSeg.x0 - 4 && landX <= toSeg.x1 + 4) {
      e.vx = vx; e.vy = vy; e.dir = step.dir;
      e._navLeap = { mode: 'leap', t: 0, toSeg: toSeg.id, landingX };
      return true;
    }
  }
  return false;
}

// Steps an active nav leap/drop under gravity. Returns 'air' while flying, 'done' when
// it lands (or times out / hits a wall — control returns to the foe either way), or null.
export function stepNavLeap(world, e, dt) {
  const L = e && e._navLeap;
  if (!L || !world || !world.level) return null;
  L.t += dt;
  e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  const beforeX = e.x;
  moveBody(world.level, e, dt);
  // A drop starts by re-landing on the ledge it is walking off (notably a one-way
  // plank edge): grounded only counts as landed once the drop has had time to clear
  // the takeoff segment — by then a short fall has also reached its floor.
  const settled = e.grounded && !(L.mode === 'drop' && L.t < 0.35);
  if (e.dead || settled || L.t > 1.15 || (e.hitX && Math.abs(e.x - beforeX) < Math.abs(e.vx) * dt * 0.3)) {
    e._navLeap = null;
    return 'done';
  }
  return 'air';
}

// ---------------------------------------------------------------------------
// 2. Utility-scored action selection (with anti-repeat decay)
// ---------------------------------------------------------------------------
export function utilityContext(world, e, opts = {}) {
  const p = world && world.player;
  if (!p || !e) return { dist: 0, adx: 0, heightDelta: 0, playerAirborne: false, approaching: false, behind: false, los: false, acrossGap: !!opts.acrossGap, inBand: false, pinned: !!opts.pinned, gapBand: !!opts.gapBand };
  const c = centre(e), pc = centre(p);
  const dx = pc.x - c.x;
  const pvx = p.vx || 0;
  const atkMin = opts.atkMin ?? 44, atkMax = opts.atkMax ?? 150;
  const dist = Math.hypot(dx, pc.y - c.y);
  return {
    dist, adx: Math.abs(dx), heightDelta: pc.y - c.y,
    playerAirborne: !p.grounded,
    approaching: pvx !== 0 && Math.sign(c.x - pc.x) === Math.sign(pvx),
    behind: dx * (e.dir || 1) < 0,
    los: opts.los ?? true,
    acrossGap: !!opts.acrossGap,
    inBand: dist >= atkMin && dist <= atkMax,
    pinned: !!opts.pinned,
    gapBand: !!opts.gapBand,
    atkMin, atkMax,
  };
}

// Weighted score for one candidate action {action, base?, ranged?, antiAir?, canCross?,
// minD?, maxD?} in context `ctx` (from utilityContext). Anti-repeat: repeating the foe's
// last action costs 16 points per consecutive repeat (capped at 3 repeats).
export function scoreAction(e, cand, ctx) {
  let s = cand.base || 0;
  const lo = cand.minD ?? ctx.atkMin ?? 44, hi = cand.maxD ?? ctx.atkMax ?? 150;
  const mid = (lo + hi) / 2, half = Math.max(1, (hi - lo) / 2);
  if (ctx.dist >= lo && ctx.dist <= hi) s += 55 - 30 * Math.abs(ctx.dist - mid) / half;
  else if (ctx.dist < lo) s -= (lo - ctx.dist) * 0.8;
  else s -= (ctx.dist - hi) * 0.35;
  const a = cand.action;
  if (a === 'attack') {
    if (ctx.acrossGap && !cand.ranged) s -= 70;
    if (ctx.acrossGap && cand.ranged) s += 25;
    if (ctx.gapBand && cand.ranged) s += 30;
    if (ctx.playerAirborne && cand.antiAir) s += 30;
    if (ctx.playerAirborne && !cand.antiAir && !cand.ranged) s -= 35;
    if (ctx.pinned) s += 45;
    if (ctx.behind) s -= 20;
    if (!ctx.los) s -= 80;
  } else if (a === 'advance') {
    if (ctx.dist > hi) s += 30;
    if (ctx.acrossGap && !cand.canCross) s -= 45;
    if (ctx.behind) s += 10;
  } else if (a === 'backoff') {
    if (ctx.dist < lo) s += 45;
    if (ctx.approaching) s += 18;
    if (ctx.pinned) s -= 35;
  } else if (a === 'flank') {
    if (ctx.behind) s += 35;
    if (ctx.playerAirborne) s += 12;
    if (ctx.dist < lo && ctx.dist > 8) s -= 8;
  } else if (a === 'patrol' || a === 'wait') {
    s += 8;
    if (ctx.acrossGap) s += 15;
  }
  if (e && cand.action === e._lastAct) s -= 16 * Math.min(3, e._actRepeat || 0);
  return s;
}

export function recordUtilityAction(e, action) {
  if (!e || !action) return;
  if (e._lastAct === action) e._actRepeat = (e._actRepeat || 0) + 1;
  else { e._lastAct = action; e._actRepeat = 1; }
}

// Highest-scoring candidate (deterministic: earliest wins ties). Records the pick on
// the foe unless opts.record === false.
export function pickUtilityAction(e, candidates, ctx, opts = {}) {
  let best = null, bestScore = -Infinity;
  for (const cand of candidates) {
    const s = scoreAction(e, cand, ctx);
    if (s > bestScore) { bestScore = s; best = cand; }
  }
  if (best && opts.record !== false) recordUtilityAction(e, best.action);
  return best;
}

// ---------------------------------------------------------------------------
// 3. Context steering + separation for aerial foes
// ---------------------------------------------------------------------------
// Desired velocity toward (goalX, goalY) at `speed`, bent away from rock and hazards
// probed in 12 directions and away from sibling flyers crowding this one. opts:
// {speed, sepR (separation radius, default 56), flankSide (-1/0/1, tangential orbit
// bias when close to the goal), probe (probe distance, default body + 22)}.
export function steerAerial(world, e, goalX, goalY, opts = {}) {
  const level = world && world.level;
  const speed = opts.speed ?? 90;
  const c = centre(e);
  const dx = goalX - c.x, dy = goalY - c.y;
  const dist = Math.hypot(dx, dy);
  const arrive = clamp(dist / 12, 0, 1);
  let vx = dist > 0.5 ? dx / dist * speed * arrive : 0;
  let vy = dist > 0.5 ? dy / dist * speed * arrive : 0;
  if (opts.flankSide && dist > 4 && dist < 80) {
    const px = -dy / (dist || 1), py = dx / (dist || 1);
    vx += px * opts.flankSide * speed * 0.22;
    vy += py * opts.flankSide * speed * 0.22;
  }
  if (level) {
    const probe = opts.probe ?? (Math.max(e.w, e.h) + 22);
    let dvx = 0, dvy = 0;
    for (let k = 0; k < 12; k++) {
      const ang = k * Math.PI / 6;
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const px = c.x + ux * probe, py = c.y + uy * probe;
      let danger = 0;
      if (typeof level.rectHitsSolid === 'function' && level.rectHitsSolid(px - e.w / 2, py - e.h / 2, e.w, e.h)) danger += 1;
      if (typeof level.hazardAt === 'function' && level.hazardAt(px - 4, py - 4, 8, 8)) danger += 0.8;
      if (danger) { dvx -= ux * speed * 0.4 * danger; dvy -= uy * speed * 0.4 * danger; }
    }
    // Cap total avoidance below full speed: it bends the course around rock without
    // shoving a foe that legitimately hovers near a wall off its own perch/home.
    const dLen = Math.hypot(dvx, dvy), dCap = speed * 0.75;
    if (dLen > dCap) { dvx *= dCap / dLen; dvy *= dCap / dLen; }
    vx += dvx; vy += dvy;
  }
  // Sibling separation: other airborne foes push this one out of their personal space.
  const sepR = opts.sepR ?? 56;
  const foes = (world && world.enemies) || [];
  for (const o of foes) {
    if (!o || o === e || o.dead) continue;
    if (!AERIAL_KINDS.has(o.kind) && o.kind !== e.kind) continue;
    const ox = (o.x + o.w / 2) - c.x, oy = (o.y + o.h / 2) - c.y;
    const od = Math.hypot(ox, oy);
    if (od < sepR && od > 0.01) {
      const w = (1 - od / sepR) * speed * 1.15;
      vx -= ox / od * w; vy -= oy / od * w;
    } else if (od <= 0.01) {
      vx += speed * 0.4; // exactly stacked: deterministic tie-break sideways
    }
  }
  const mag = Math.hypot(vx, vy), cap = speed * 1.4;
  if (mag > cap) { vx *= cap / mag; vy *= cap / mag; }
  return { vx, vy };
}

// ---------------------------------------------------------------------------
// 4. Attack tokens, alert memory, predictive lead aim
// ---------------------------------------------------------------------------
const TOKEN_CAPS = { melee: 2, ranged: 3 };

// The room combat director lives on the world and resets whenever the level object
// changes (a new room, or a lever rebuild). Tokens expire on world.t.
export function getDirector(world) {
  if (!world) return { tokens: new Map(), level: null, levelId: null };
  let dir = world._aiDir;
  if (!dir || dir.level !== world.level || dir.levelId !== world.levelId) {
    dir = world._aiDir = { tokens: new Map(), level: world.level || null, levelId: world.levelId ?? null };
  }
  return dir;
}

function purgeTokens(world) {
  const dir = getDirector(world);
  const now = world.t || 0;
  for (const [holder, tok] of dir.tokens) {
    if (holder.dead || tok.exp <= now) dir.tokens.delete(holder);
  }
  return dir;
}

export function attackTokenCount(world, kind = 'melee') {
  const dir = purgeTokens(world);
  let n = 0;
  for (const tok of dir.tokens.values()) if ((TOKEN_CAPS[tok.kind] ? tok.kind : 'melee') === (TOKEN_CAPS[kind] ? kind : 'melee')) n++;
  return n;
}

// Claims an attack token for foe `e` ('melee' caps at 2 simultaneous, 'ranged' at 3).
// A lone foe always gets one immediately (count 0 < cap). Re-claiming refreshes expiry.
export function claimAttackToken(world, e, kind = 'melee', duration = 2.5) {
  if (!world || !e || e.dead) return false;
  const dir = purgeTokens(world);
  const k = TOKEN_CAPS[kind] ? kind : 'melee';
  const now = world.t || 0;
  const held = dir.tokens.get(e);
  if (held) {
    // A same-kind re-claim just refreshes expiry (the Bulwark's every-frame hold). Changing kind
    // is a new claim on that kind's pool, so it is cap-checked too (W4-2): refused while that
    // pool is full, and the held token keeps its old kind until a slot frees.
    const heldKind = TOKEN_CAPS[held.kind] ? held.kind : 'melee';
    if (heldKind !== k) {
      let n = 0;
      for (const tok of dir.tokens.values()) if (tok !== held && (TOKEN_CAPS[tok.kind] ? tok.kind : 'melee') === k) n++;
      if (n >= TOKEN_CAPS[k]) return false;
    }
    held.kind = k; held.exp = now + duration; return true;
  }
  let n = 0;
  for (const tok of dir.tokens.values()) if (tok.kind === k) n++;
  if (n >= TOKEN_CAPS[k]) return false;
  dir.tokens.set(e, { kind: k, exp: now + duration });
  return true;
}

export function releaseAttackToken(world, e) {
  if (!world || !e) return;
  getDirector(world).tokens.delete(e);
}

export function hasAttackToken(world, e) {
  if (!world || !e) return false;
  purgeTokens(world);
  return getDirector(world).tokens.has(e);
}

function losBetween(level, a, b) {
  if (!level || typeof level.isSolidAt !== 'function') return true;
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
  for (let i = 1; i < n; i++) if (level.isSolidAt(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
}

// Alert memory: when the player is seen inside `range`, remember the spot and top up
// e.alertT (2.5 s); when sight breaks, alertT drains instead of the foe forgetting
// instantly. Returns the point to pursue (the player when seen, else the memory).
export function updatePerception(world, e, dt, range = 240) {
  const p = world && world.player;
  if (!p || !e) return { seen: false, alertT: 0, x: e ? e.x : 0, y: e ? e.y : 0, dist: 0 };
  const c = centre(e), pc = centre(p);
  const dist = Math.hypot(pc.x - c.x, pc.y - c.y);
  const seen = dist <= range && losBetween(world.level, c, pc);
  if (seen) {
    e.lastSeenX = pc.x; e.lastSeenY = pc.y;
    e.alertT = ALERT_TIME;
  } else {
    e.alertT = Math.max(0, (e.alertT || 0) - dt);
  }
  const alert = !seen && (e.alertT || 0) > 0;
  return {
    seen, alertT: e.alertT || 0, dist,
    x: seen ? pc.x : (e.lastSeenX ?? pc.x),
    y: seen ? pc.y : (e.lastSeenY ?? pc.y),
    alert,
  };
}

// Subtle predictive aim: the player's centre led by factor (default 0.28) of the
// projectile's travel time, clamped so it stays fair and dodgeable. Accepts boxes
// (centre computed) or {x, y} points for the shooter.
export function leadTarget(shooter, player, projSpeed, factor = 0.28) {
  const s = shooter && shooter.w != null ? centre(shooter) : { x: shooter.x, y: shooter.y };
  const pc = player && player.w != null ? centre(player) : { x: player.x, y: player.y };
  const dist = Math.hypot(pc.x - s.x, pc.y - s.y);
  const travel = clamp(dist / Math.max(1, projSpeed), 0, 2) * factor;
  const dx = clamp((player.vx || 0) * travel, -48, 48);
  const dy = clamp((player.vy || 0) * travel, -36, 36);
  return { x: pc.x + dx, y: pc.y + dy };
}
