// Live-drawn actor parts: geometry shared by the drawing hooks and the combat hitboxes (row 189,
// R-ART-ACTORS-2, R-DEVX-25). Several foes and bosses draw substantial parts live in world space
// on top of / around their baked sheet frame. This module returns exactly the pixels each part
// draws as a list of plain integer boxes in world space, grouped in draw order:
//
//   part = { id, hurt, attack, fx?, ops: [{ x, y, w, h, color }] }
//
// Classification (owner decision 2026-12-17):
//   - attached body parts and weapons ARE body: hurt:true — the Flayer's spine tail, the
//     Piston's retracting rod (also attack:true while it strikes), and the Oculist's astrolabe
//     ring and lens;
//   - long ceiling tethers are NOT body: hurt:false, attack:false — the Carrier's ceiling
//     cable, the Hanged's ceiling chain, the Spindle Weaver's silk rigging, the Counterweight's
//     tendons and the Registrar/Clerk ceiling chains are drawn live (their ops stay intact for
//     the drawing hooks and geometry tests) but never enter a combat shape.
//
// `paintParts(g, parts)` replays the boxes with the caller's palette; `liveShapeRects(parts,
// 'hurt' | 'attack')` turns the boxes of the matching parts into compact opaque-only world
// rectangles (horizontal-run merge, then vertical merge: every rect is 100% drawn pixels, never
// a transparent corner). Pure data and arithmetic: no DOM, no canvas, no simulation state.
//
// Excluded from hurt/attack shapes here (they stay drawn by their own hooks and are classified
// in the live-part inventory): telegraphs, warnings, sparks, trails, beams, thrown hazards,
// flames and steam (pure FX or separate hazards with their own collision).

// Test-only deterministic work probe (never set by the game). It counts the boxes a geometry
// build pushes and the raster cells/rows a shape build touches so a cost guard can bound the
// per-query work deterministically instead of timing the wall clock under host load (R-ANIM-18).
let workProbe = null;
export function setLiveWorkProbe(probe) { workProbe = probe || null; }

// ---- drawing / shape helpers -------------------------------------------------------------------
export function pushBox(ops, color, x, y, w = 1, h = 1) {
  x = Math.round(x); y = Math.round(y);
  w = Math.round(w); h = Math.round(h);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return;
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  if (w <= 0 || h <= 0) return;
  if (workProbe) workProbe.boxes++;
  ops.push({ x, y, w, h, color });
}

export function pushCord(ops, color, x, y, u, v, size = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))));
  for (let i = 0; i <= n; i++) pushBox(ops, color, x + ((u - x) * i) / n, y + ((v - y) * i) / n, size, size);
}

// Same pixel walk as the actors' pxLine (oculist): Bresenham thickening each point into size x size.
export function pushPxLine(ops, color, x0, y0, x1, y1, size = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  const half = Math.floor(size / 2);
  for (let guard = 0; guard < 10000; guard++) {
    pushBox(ops, color, x0 - half, y0 - half, size, size);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

// Same pixels as the actors' pxCircle: filled rows (each row is one solid horizontal run).
export function pushPxCircle(ops, color, cx, cy, r) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  if (r < 0) return;
  for (let dy = -r; dy <= r; dy++) {
    let x0 = null, x1 = null;
    for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) { if (x0 === null) x0 = dx; x1 = dx; }
    if (x0 !== null) pushBox(ops, color, cx + x0, cy + dy, x1 - x0 + 1, 1);
  }
}

// Draw the live parts with the caller's colours (ops without a colour are skipped).
export function paintParts(g, parts) {
  if (!parts || !parts.length) return;
  for (const part of parts) {
    for (const op of part.ops) {
      if (op.color == null) continue;
      g.fillStyle = op.color;
      g.fillRect(op.x, op.y, op.w, op.h);
    }
  }
}

// Exact opaque-only world rectangles for the selected role ('hurt' | 'attack') of the parts.
// Rasterises the boxes into per-row x intervals, merges them, then joins identical intervals on
// consecutive rows. Every returned rect covers only pixels some box drew (0% transparent).
export function liveShapeRects(parts, role = 'hurt') {
  if (!parts || !parts.length) return [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, any = false;
  for (const part of parts) {
    if (role === 'hurt' ? !part.hurt : !part.attack) continue;
    for (const op of (part.shapeOps || part.ops)) {
      if (!(op.w > 0 && op.h > 0)) continue;
      any = true;
      if (op.x < minX) minX = op.x;
      if (op.y < minY) minY = op.y;
      if (op.x + op.w > maxX) maxX = op.x + op.w;
      if (op.y + op.h > maxY) maxY = op.y + op.h;
    }
  }
  if (!any) return [];
  const W = maxX - minX, H = maxY - minY;
  // Very large bespoke bounds (malformed custom coordinates) fall back to the interval walk.
  if (!Number.isFinite(W * H) || W * H > 4e6) return shapeRectsByRows(parts, role);
  if (workProbe) workProbe.shapeCells += W * H;
  const mask = new Uint8Array(W * H);
  for (const part of parts) {
    if (role === 'hurt' ? !part.hurt : !part.attack) continue;
    for (const op of (part.shapeOps || part.ops)) {
      if (!(op.w > 0 && op.h > 0)) continue;
      if (workProbe) { workProbe.shapeOps++; workProbe.shapeFill += op.w * op.h; }
      const ox = op.x - minX, y0 = op.y - minY;
      for (let y = 0; y < op.h; y++) mask.fill(1, (y0 + y) * W + ox, (y0 + y) * W + ox + op.w);
    }
  }
  const out = [];
  let prev = [];
  for (let ry = 0; ry < H; ry++) {
    if (workProbe) workProbe.shapeRows++;
    const row = ry * W;
    let x = 0;
    const cur = [];
    while (x < W) {
      while (x < W && !mask[row + x]) x++;
      if (x >= W) break;
      const x0 = x;
      while (x < W && mask[row + x]) x++;
      const w = x - x0;
      let rect = null;
      for (const p of prev) if (p.x0 === x0 && p.w === w) { rect = p.rect; break; }
      if (rect) rect.h++;
      else { rect = { x: minX + x0, y: minY + ry, w, h: 1 }; out.push(rect); }
      cur.push({ x0, w, rect });
    }
    prev = cur;
  }
  return out;
}

function shapeRectsByRows(parts, role) {
  const rows = new Map();
  for (const part of parts) {
    if (role === 'hurt' ? !part.hurt : !part.attack) continue;
    for (const op of (part.shapeOps || part.ops)) {
      if (workProbe) { workProbe.shapeOps++; workProbe.shapeFill += op.w * op.h; }
      for (let y = op.y; y < op.y + op.h; y++) {
        if (workProbe) workProbe.shapeRows++;
        let list = rows.get(y);
        if (!list) rows.set(y, list = []);
        list.push(op.x, op.x + op.w);
      }
    }
  }
  if (!rows.size) return [];
  const ys = [...rows.keys()].sort((a, b) => a - b);
  const out = [];
  let prev = new Map(), prevY = NaN;
  for (const y of ys) {
    const flat = rows.get(y);
    const spans = [];
    for (let i = 0; i < flat.length; i += 2) spans.push([flat[i], flat[i + 1]]);
    spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const merged = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s[0] <= last[1]) { if (s[1] > last[1]) last[1] = s[1]; }
      else merged.push([s[0], s[1]]);
    }
    const cur = new Map();
    if (y === prevY + 1) {
      for (const [x0, x1] of merged) {
        const key = `${x0}:${x1}`;
        const r = prev.get(key);
        if (r) { r.h++; cur.set(key, r); }
        else { const nr = { x: x0, y, w: x1 - x0, h: 1 }; out.push(nr); cur.set(key, nr); }
      }
    } else {
      for (const [x0, x1] of merged) {
        const nr = { x: x0, y, w: x1 - x0, h: 1 };
        out.push(nr); cur.set(`${x0}:${x1}`, nr);
      }
    }
    prev = cur;
    prevY = y;
  }
  return out;
}

// ---- the flayer's live spine tail --------------------------------------------------------------
// Attached body part (a chain of vertebrae with a barbed hook at the end): hurt shape only. It
// trails behind the body's motion and never leads a strike, so it is not a contact attack shape.
const FLAYER_W = 40, FLAYER_H = 36, FLAYER_CY = 15;
export function flayerTailParts(e, C) {
  if (!e) return [];
  const t = e.animT || 0;
  const x = e.x + e.w / 2, y = e.y + e.h / 2;
  const sp = Math.hypot(e.vx || 0, e.vy || 0);
  let dx = 0, dy = 1;
  if (sp > 6) { dx = -(e.vx || 0) / sp; dy = -(e.vy || 0) / sp; dy = Math.max(dy, 0.2); const n = Math.hypot(dx, dy); dx /= n; dy /= n; }
  let px = x, py = y + FLAYER_H - FLAYER_CY - 7;
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const sway = Math.sin(t * 5 - i * 0.9) * (0.4 + i * 0.4);
    px += dx * 2.6 - dy * sway * 0.6;
    py += dy * 2.6 + dx * sway * 0.6;
    pts.push([px, py, i < 3 ? 3 : i < 6 ? 2 : 1]);
  }
  const ops = [];
  const c = C || {};
  for (const [bx, by, s] of pts) pushBox(ops, c.ink, bx - 1 - (s >> 1), by - 1 - (s >> 1), s + 2, s + 2);
  pts.forEach(([bx, by, s], i) => {
    pushBox(ops, i & 1 ? c.P && c.P.a : c.P && c.P.r, bx - (s >> 1), by - (s >> 1), s, s);
    if (s > 1) pushBox(ops, c.P && c.P.w, bx - (s >> 1), by - (s >> 1), 1, 1);
  });
  const [ex, ey] = pts[pts.length - 1];
  pushBox(ops, c.P && c.P.c, ex - 1, ey + 1, 1, 2);
  pushBox(ops, c.P && c.P.l, ex, ey + 3, 2, 1);
  return [{ id: 'flayer-tail', hurt: true, attack: false, ops }];
}

// ---- the carrier's ceiling cable ---------------------------------------------------------------
// The cable that hangs the ribcage from the ceiling: a ceiling tether, NOT body -> hurt:false
// (owner decision 2026-12-17). Ops stay for drawing; the Carrier is harmless and has no attack.
export function carrierCableParts(level, x, y, C) {
  let top = y;
  // Same tile probe as the actor: stop on the first solid row above.
  while (top > 0 && !level?.isSolidAt?.(x, top - 1)) top = Math.floor((top - 1) / 16) * 16;
  const ops = [];
  const P = C && C.P;
  pushBox(ops, P && P.x, x - 1, top, 3, y - top);
  pushBox(ops, P && P.b, x, top, 1, y - top);
  for (let j = top; j < y - 3; j += 7) pushBox(ops, P && P.s, x - 1, j, 3, 3);
  pushBox(ops, P && P.b, x - 2, y - 2, 5, 2);
  return [{ id: 'carrier-cable', hurt: false, attack: false, ops }];
}

// ---- the piston's retracting rod ---------------------------------------------------------------
// The rod that runs from the boiler through the mask is the weapon: drawn live while it retracts
// after the upward punch (pistonFx upRec). Attached weapon -> hurt, and it visibly strikes (the
// piston's contact states include 'up') -> attack too.
export const PISTON_JET_LIFE = 0.2;
export function pistonRodParts(e, C) {
  if (!e || e.dead || e.sm !== 'upRec') return [];
  const x = Math.round(e.x + e.w / 2 - (e.dir || 1) * 6), y0 = Math.round(e.y + e.h - 31);
  const len = Math.round(e.jet && !e.jet.dead ? e.rodLen : (e.rodLen || 0) * Math.max(0, 1 - ((e.smT || 0) - PISTON_JET_LIFE) / 0.2));
  if (!(len > 2)) return [];
  const ops = [];
  const c = C || {};
  pushBox(ops, c.ink, x - 2, y0 - len, 5, len);
  pushBox(ops, c.shaft, x - 1, y0 - len, 3, len);
  pushBox(ops, c.milk, x - 1, y0 - len, 1, len);
  pushBox(ops, c.ink, x - 6, y0 - len - 5, 13, 6);
  pushBox(ops, c.head, x - 5, y0 - len - 4, 11, 4);
  pushBox(ops, c.shaft, x - 5, y0 - len - 4, 11, 1);
  return [{ id: 'piston-rod', hurt: true, attack: true, ops }];
}

// ---- the hanged's ceiling chain ----------------------------------------------------------------
// The rail chain that suspends the sack from the ceiling: a ceiling tether, NOT body -> hurt:false
// (owner decision 2026-12-17); ops stay for drawing and geometry checks.
export function hangedChainParts(e, world, C) {
  if (!e) return [];
  const lv = world && world.level;
  if (!lv || !lv.isSolidAt) return [];
  const x = e.x + e.w / 2, y = e.y + e.h / 2;
  const CY = 18;
  const end = Math.round(y) - CY + 1;
  let top = end;
  for (let n = 0; n < 240 && !lv.isSolidAt(x, top - 1); n++) top--;
  const len = end - top;
  if (!(len > 0)) return [];
  const ops = [];
  const c = C || {};
  const P = c.P;
  pushBox(ops, c.ink, x - 1, top, 3, len);
  pushBox(ops, P && P.s, x, top, 1, len);
  for (let j = (Math.round(top) & 3); j < len; j += 4) pushBox(ops, P && P.c, x, top + j, 1, 1);
  pushBox(ops, P && P.s, x - 2, top, 5, 2);
  return [{ id: 'hanged-chain', hurt: false, attack: false, ops }];
}

// ---- the Spindle Weaver's silk suspension rigging ---------------------------------------------
// Main braided lifeline + two diagonal guy-lines bolted to the ceiling: ceiling tethers, NOT body
// -> hurt:false (owner decision 2026-12-17); ops stay for drawing and geometry checks (the
// weaver's contact is off and its needles are separate projectiles).
function ceilingY(world, x, startY) {
  const lv = world && world.level;
  if (!lv) return Math.max(0, startY - 120);
  if (typeof lv.isSolidAt !== 'function') return Math.max(0, startY - 120);
  for (let y = Math.round(startY); y >= 0; y -= 4) if (lv.isSolidAt(x, y)) return y + 4;
  return 0;
}
export function spindleWebParts(e, world, state, still, C) {
  if (!e) return [];
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h / 2);
  const hot = state === 'aim' || state === 'volley';
  const spent = state === 'spent';
  const lag = still ? 0 : Math.max(-18, Math.min(18, -(e.vx || 0) * 0.16));
  const topX = Math.round(x + lag * 0.35);
  const topY = ceilingY(world, topX, y - 24);
  const haloY = y - 25;
  const ops = [], shapeOps = [];
  const c = C || {};
  const ink = c.ink || '', P = c.P || {}, gold = c.gold, brass = c.brass, crimson = c.crimson, umber = c.umber, gilt = c.gilt;
  // Add a box to the draw list; the dark ink layers also cover every coloured pixel, so they
  // are the exact shape layers (less work for the hitbox raster).
  const addBox = (col, bx, by, bw, bh, dark = false) => {
    const n = ops.length; pushBox(ops, col, bx, by, bw, bh);
    if (dark) for (let i = n; i < ops.length; i++) shapeOps.push(ops[i]);
  };
  const addCord = (col, x0, y0, u, v, size = 1, dark = false) => {
    const n = ops.length; pushCord(ops, col, x0, y0, u, v, size);
    if (dark) for (let i = n; i < ops.length; i++) shapeOps.push(ops[i]);
  };

  // 1. Two diagonal stabilizing silk guy-lines from the Weaver's upper legs up to ceiling knots.
  for (const d of [-1, 1]) {
    const lx = x + d * 19;
    const ly = y - 16;
    const ax = Math.round(x + d * 46 + lag);
    const ay = ceilingY(world, ax, ly);
    addCord(ink + '99', lx, ly, ax, ay, 2, true);
    addCord(hot ? '#f1b74ebb' : '#6b3d33bb', lx, ly, ax, ay, 1);
    addCord(ink + 'aa', ax - 5, ay, ax + 5, ay, 2, true);
    addBox(ink, ax - 2, ay - 1, 5, 3, true);
    addBox(hot ? gold : brass, ax - 1, ay, 3, 1);
  }
  // 2. Main braided silk suspension cord from the ceiling anchor down to the brass halo.
  const segs = Math.max(3, Math.ceil((haloY - topY) / 14));
  let px = topX, py = topY;
  for (let s = 1; s <= segs; s++) {
    const f = s / segs;
    const sway = still ? 0 : Math.sin(f * Math.PI) * (spent ? Math.sin((e.animT || 0) * 5 + f * 3) * 3.5 : lag * 0.25);
    const nx = Math.round(topX + (x - topX) * f + sway);
    const ny = Math.round(topY + (haloY - topY) * f);
    addCord(ink + 'cc', px, py, nx, ny, 3, true);
    addCord(hot ? P.f : spent ? umber : brass, px, py, nx, ny, 1);
    if (s < segs && s % 2 === 1) {
      addBox(ink, nx - 1, ny - 1, 3, 3, true);
      addBox(hot ? P.m : gilt, nx, ny, 1, 1);
    }
    px = nx; py = ny;
  }
  // Ceiling web clutch where the main lifeline bolts into the rock.
  for (const d of [-1, 1]) {
    addCord(ink + 'cc', topX, topY + 5, topX + d * 8, topY, 3, true);
    addCord(hot ? gold : brass, topX, topY + 5, topX + d * 8, topY, 1);
  }
  addBox(ink, topX - 3, topY - 1, 7, 4, true);
  addBox(hot ? P.f : crimson, topX - 2, topY, 5, 2);
  addBox(hot ? P.m : gilt, topX - 1, topY, 3, 1);
  return [{ id: 'spindle-web', hurt: false, attack: false, ops, shapeOps }];
}

// ---- the Registrar / Clerk ceiling chains ------------------------------------------------------
// Two chains from the top of the hall down to the crown of the book (drawn live in their
// drawCore hooks): ceiling tethers, NOT body -> hurt:false (owner decision 2026-12-17); ops stay
// for drawing and geometry checks. The Registrar's beams, presses, scan hazard and the Clerk's
// curtain beams are separate hazards/telegraphs with their own logic.
import { registrarPose, clerkPose } from './boss-pose.js';

export function registrarChainParts(st, t, C, onlySide = 0) {
  if (!st || !Number.isFinite(st.ceilY)) return [];
  const q = registrarPose(st, t);
  if (q.fallen) return [];
  const ops = [];
  const c = C || {};
  const P = c.P;
  for (const side of [-1, 1]) {
    if (onlySide && side !== onlySide) continue;
    const h = q.x + side * (21 + q.spread), crown = q.y - 33 - (q.p - 1) * 2;
    pushBox(ops, c.ink, h - 2, st.ceilY, 5, crown - st.ceilY + 6);
    pushBox(ops, P && P.b, h - 1, st.ceilY, 2, crown - st.ceilY + 6);
    for (let j = crown; j > st.ceilY; j -= 11) pushBox(ops, P && P.o, h - 2, j, 5, 3);
  }
  return [{ id: 'registrar-chains', hurt: false, attack: false, ops }];
}

export function clerkChainParts(st, t, C) {
  if (!st || !Number.isFinite(st.ceilY)) return [];
  const q = clerkPose(st, t);
  if (q.s === 'dead' || q.s === 'dying') return [];
  const ops = [];
  const c = C || {};
  const P = c.P;
  const CY = 50;
  for (const u of [-1, 1]) {
    const cx = q.x + u * 20, top = Math.min(st.ceilY || 0, q.y - CY + 7), y1 = q.y - CY + 7;
    if (y1 > top) {
      pushBox(ops, c.ink, cx - 1, top, 3, y1 - top);
      pushBox(ops, P && P.s, cx, top, 1, y1 - top);
      for (let j = (top & 3); j < y1 - top; j += 4) pushBox(ops, P && P.c, cx, top + j, 1, 1);
    }
  }
  return [{ id: 'clerk-chains', hurt: false, attack: false, ops }];
}

// ---- the Counterweight's tendons ---------------------------------------------------------------
// Two cords from the ceiling anchor to the foreman and to the hanging weight: ceiling tethers,
// NOT body -> hurt:false (owner decision 2026-12-17); ops stay for drawing and geometry checks
// (the sweep/crush tells and open brackets are FX).
export function counterweightTendonParts(st, which, C) {
  if (!st || !st.home || st.state === 'dead') return [];
  const x = st.home.x, y = st.home.y - 18;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
  const u = which === 'weight' ? st.wx : st.bx;
  const v = (which === 'weight' ? st.wy : st.by) - 10;
  if (!Number.isFinite(u) || !Number.isFinite(v)) return [];
  const ops = [];
  const c = C || {};
  pushCord(ops, c.ink, x - 1, y, u - 1, v, 3);
  const n = Math.ceil(Math.hypot(u - x, v - y) / 7);
  for (let i = 0; i < n; i++) pushBox(ops, '#ce8e65', x + ((u - x) * i) / n, y + ((v - y) * i) / n, 2, 2);
  return [{ id: `counterweight-${which}-tendon`, hurt: false, attack: false, ops }];
}

// ---- the Oculist's live astrolabe ring and lens ------------------------------------------------
// The bronze astrolabe halo around the construct and the central recessed lens/eye are attached
// body parts (hurt). The furnace vent flames, cooling steam, dash afterimages and the lens flare
// crosses (telegraphs for the predicted lance/volley/pulse lines) are FX and stay out of the
// shapes; the attack beams/volleys/pulses are separate hazards with their own collision.
import { oculistPose, spindlePose } from './actor-poses.js';

export function oculistRingParts({ cx, cy, angle, tiltY, state, crackT = 0, hot = false, now = 0 }, C) {
  const c = C || {};
  const rx = state === 'pulseWind' ? 25
    : state === 'warn' ? 27
    : state === 'dash' ? 29
    : state === 'pulse' ? 38
    : state === 'volleyWind' || state === 'volley' ? 36
    : state === 'recover' ? 35
    : 33;
  const ry = Math.round(rx * (tiltY || 0.72));
  const hotPulse = hot && state !== 'recover' && Math.sin(now * 14) > 0;
  const colDark = c.ink;
  const colMain = state === 'recover' ? c.brz1 : hot ? c.brz2 : c.brz1;
  const colMid = state === 'recover' ? '#8a5a4e' : hot ? c.brz3 : c.brz2;
  const colLit = state === 'recover' ? '#c49058' : hot ? (hotPulse ? c.milk : c.gold) : c.brz3;
  const colHi = state === 'recover' ? c.brz4
    : hot ? (hotPulse ? c.milk : c.gold)
    : (state === 'warn' || state === 'pulseWind' || state === 'volleyWind' || state === 'pulse' ? c.gold : c.brz4);
  const segs = 28;
  const pt = (i, extraR) => {
    const a = (i / segs) * Math.PI * 2 + angle;
    return [Math.round(cx + Math.cos(a) * (rx + extraR)), Math.round(cy + Math.sin(a) * (ry + extraR * 0.72)), a];
  };
  const ops = [], shapeOps = [];
  const dark = (fn) => { const n = ops.length; fn(); for (let i = n; i < ops.length; i++) shapeOps.push(ops[i]); };
  for (let i = 0; i < segs; i++) {
    if (crackT > 0 && (i % 7 === 0 || i % 7 === 1)) continue;
    const exp = crackT > 0 ? crackT * 18 : 0;
    const [x0, y0] = pt(i, exp), [x1, y1] = pt(i + 1, exp);
    dark(() => pushPxLine(ops, colDark, x0, y0, x1, y1, 4));
  }
  for (let i = 0; i < segs; i++) {
    if (crackT > 0 && (i % 7 === 0 || i % 7 === 1)) continue;
    const exp = crackT > 0 ? crackT * 18 : 0;
    const [x0, y0, a0] = pt(i, exp), [x1, y1] = pt(i + 1, exp);
    const col = Math.sin(a0) < -0.2 ? colLit : Math.sin(a0) < 0.4 ? colMid : colMain;
    pushPxLine(ops, col, x0, y0, x1, y1, 2);
    if (Math.sin(a0) < (hot && state !== 'recover' ? 0.15 : -0.45)) pushPxLine(ops, colHi, x0, y0 - 1, x1, y1 - 1, 1);
  }
  for (let k = 0; k < 4; k++) {
    const idx = k * (segs / 4);
    const exp = crackT > 0 ? crackT * 20 : 0;
    const [mx, my] = pt(idx, exp);
    dark(() => pushBox(ops, colDark, mx - 2, my - 2, 5, 5));
    pushBox(ops, hot && state !== 'recover' ? (hotPulse ? c.milk : c.fire) : colLit, mx - 1, my - 1, 3, 3);
    pushBox(ops, hot && state !== 'recover' ? c.milk : colHi, mx, my - 1, 1, 1);
  }
  return [{ id: 'oculist-ring', hurt: true, attack: false, ops, shapeOps }];
}

export function oculistLensParts({ cx, cy, state, fNorm, bankOffX, hot = false, hit = false }, C) {
  const c = C || {};
  const lx = Math.round(cx + bankOffX);
  const ly = Math.round(cy - 2);
  const disc = [];
  if (hit) {
    pushPxCircle(disc, c.milk, lx, ly, 5);
    return [{ id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: disc }];
  }
  if (state === 'recover') {
    pushPxCircle(disc, c.ink, lx, ly, 8);
    pushPxCircle(disc, c.ice0, lx, ly, 6);
    pushPxCircle(disc, c.ice1, lx, ly, 4);
    const pulse = Math.sin(fNorm * Math.PI * 4) * 0.5 + 0.5;
    pushPxCircle(disc, c.ice2, lx, ly, pulse > 0.4 ? 3 : 2);
    pushBox(disc, c.ice3, lx - 1, ly - 1, 2, 2);
    pushBox(disc, c.ink, lx - 6, ly - 3, 12, 1);
    pushBox(disc, c.ink, lx - 6, ly + 3, 12, 1);
    const sh = []; pushPxCircle(sh, c.ink, lx, ly, 8);
    return [{ id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: sh }];
  }
  if (state === 'warn' || state === 'pulseWind') {
    pushPxCircle(disc, c.ink, lx, ly, 7);
    pushPxCircle(disc, c.tissue0, lx, ly, 5);
    pushPxCircle(disc, c.fire, lx, ly, 4);
    pushPxCircle(disc, c.gold, lx, ly, 2);
    pushBox(disc, c.milk, lx - 1, ly - 1, 2, 2);
    const flare = [];
    const fl = Math.round(4 + fNorm * (state === 'pulseWind' ? 9 : 7));
    pushPxLine(flare, c.ink, lx - fl, ly, lx + fl, ly, 3);
    pushPxLine(flare, c.ink, lx, ly - fl, lx, ly + fl, 3);
    pushPxLine(flare, state === 'pulseWind' ? c.fire : c.gold, lx - fl, ly, lx + fl, ly, 1);
    pushPxLine(flare, state === 'pulseWind' ? c.fire : c.gold, lx, ly - fl, lx, ly + fl, 1);
    if (state === 'pulseWind') {
      const d = Math.round(fl * 0.7);
      pushPxLine(flare, c.gold, lx - d, ly - d, lx + d, ly + d, 1);
      pushPxLine(flare, c.gold, lx - d, ly + d, lx + d, ly - d, 1);
    }
    const cap = [];
    pushBox(cap, c.milk, lx - 1, ly - 1, 2, 2);
    const sh = []; pushPxCircle(sh, c.ink, lx, ly, 7);
    return [
      { id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: sh },
      { id: 'oculist-lens-flare', hurt: false, attack: false, fx: true, ops: flare },
      { id: 'oculist-lens', hurt: true, attack: false, ops: cap, shapeOps: [] },
    ];
  }
  if (state === 'attack' || state === 'pulse' || state === 'volley') {
    pushPxCircle(disc, c.ink, lx, ly, 8);
    pushPxCircle(disc, c.fire, lx, ly, 6);
    pushPxCircle(disc, c.gold, lx, ly, 4);
    pushPxCircle(disc, c.milk, lx, ly, 2);
    const sh = []; pushPxCircle(sh, c.ink, lx, ly, 8);
    return [{ id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: sh }];
  }
  if (state === 'volleyWind') {
    pushPxCircle(disc, c.ink, lx, ly, 7);
    pushPxCircle(disc, c.fire, lx, ly, 5);
    pushPxCircle(disc, c.gold, lx, ly, 3);
    pushBox(disc, c.milk, lx - 1, ly - 1, 2, 2);
    const flare = [];
    const fl = Math.round(5 + fNorm * 6);
    pushPxLine(flare, c.ink, lx - fl, ly, lx + fl, ly, 3);
    pushPxLine(flare, c.gold, lx - fl, ly, lx + fl, ly, 1);
    const cap = [];
    pushBox(cap, c.milk, lx - 1, ly - 1, 2, 2);
    const sh = []; pushPxCircle(sh, c.ink, lx, ly, 7);
    return [
      { id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: sh },
      { id: 'oculist-lens-flare', hurt: false, attack: false, fx: true, ops: flare },
      { id: 'oculist-lens', hurt: true, attack: false, ops: cap, shapeOps: [] },
    ];
  }
  if (state === 'dash') {
    pushPxCircle(disc, c.ink, lx, ly, 6);
    pushPxCircle(disc, c.fire, lx, ly, 4);
    pushPxCircle(disc, c.milk, lx, ly, 2);
    pushPxLine(disc, c.gold, lx - 7, ly, lx + 7, ly, 1);
    const sh = []; pushPxCircle(sh, c.ink, lx, ly, 6); pushPxLine(sh, c.gold, lx - 7, ly, lx + 7, ly, 1);
    return [{ id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: sh }];
  }
  pushPxCircle(disc, c.ink, lx, ly, 6);
  pushPxCircle(disc, hot ? c.fire : c.brz1, lx, ly, 4);
  pushPxCircle(disc, hot ? c.gold : c.brz2, lx, ly, 3);
  const pulse = Math.sin(fNorm * Math.PI * 2) * 0.5 + 0.5;
  pushBox(disc, hot ? c.milk : c.gold, lx - 1, ly - 2, 2, 4);
  if (pulse > 0.35) pushBox(disc, c.milk, lx, ly - 1, 1, 2);
  pushPxLine(disc, hot ? c.gold : c.brz3, lx - 5, ly - 5, lx + 5, ly - 5, 1);
  const sh = []; pushPxCircle(sh, c.ink, lx, ly, 6); pushPxLine(sh, c.gold, lx - 5, ly - 5, lx + 5, ly - 5, 1);
  return [{ id: 'oculist-lens', hurt: true, attack: false, ops: disc, shapeOps: sh }];
}

// One shared computation for the Oculist's live FX parameters and its physical parts.
export function oculistLive(e, world, opts, C) {
  const still = !!(opts && opts.still);
  const reduceFlashes = !!(opts && opts.reduceFlashes);
  const pose = oculistPose(e);
  const rawState = pose.rawState, poseState = pose.state, bank = pose.bank, bankIdx = pose.frame;
  const now = still ? 0 : (opts && Number.isFinite(opts.now) ? opts.now : ((world && world.t) || 0));
  const hot = !!e.hot;
  const bankOffX = (bankIdx - 3) * 1.2;
  const cx = Math.round(e.x + e.w / 2);
  const cy = Math.round(e.y + e.h / 2);
  const baseRingSpeed = rawState === 'dash' ? 4.4
    : rawState === 'pulseWind' || rawState === 'pulse' ? 4.0
    : rawState === 'attack' || rawState === 'volley' ? 3.2
    : rawState === 'volleyWind' ? 2.6
    : rawState === 'warn' ? 2.1
    : rawState === 'recover' ? 0.35
    : 0.95;
  const ringSpeed = baseRingSpeed * (hot && rawState !== 'recover' ? 1.55 : 1);
  const tiltY = rawState === 'dash' ? 0.50
    : rawState === 'warn' || rawState === 'pulseWind' ? 0.58
    : rawState === 'recover' ? 0.86
    : 0.72;
  const hit = e.hurtT > 0 && !reduceFlashes;
  const stT = e.stateT || 0;
  const fNorm = rawState === 'warn'
    ? clamp01(stT / (hot ? 0.50 : 0.64))
    : rawState === 'attack'
      ? clamp01(stT / 0.34)
      : rawState === 'volleyWind'
        ? clamp01(stT / (hot ? 0.28 : 0.36))
        : rawState === 'pulseWind'
          ? clamp01(stT / (hot ? 0.26 : 0.32))
          : rawState === 'pulse'
            ? clamp01(stT / 0.26)
            : rawState === 'recover'
              ? (still ? 0.4 : (stT * 0.9) % 1)
              : (still ? 0.25 : (now * (hot ? 0.9 : 0.5)) % 1);
  const ringParts = oculistRingParts({ cx, cy, angle: now * ringSpeed, tiltY, state: rawState, crackT: 0, hot, now }, C);
  const lensParts = oculistLensParts({ cx, cy, state: rawState, fNorm, bankOffX, hot, hit }, C);
  return { pose, rawState, poseState, bank, bankIdx, hot, still, now, bankOffX, cx, cy, hit, fNorm, ringParts, lensParts };
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

// ---- one entry point for the hitbox plumbing ----------------------------------------------------
// Returns the live parts for a built-in foe/boss kind in world space (null when the kind has no
// live physical parts). `role` is resolved by liveShapeRects; callers only need the part list.
export function livePartsOf(kind, e, world, opts) {
  if (!e) return null;
  switch (kind) {
    case 'wk_flayer': return flayerTailParts(e);
    case 'wk_carrier': {
      const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h / 2);
      return carrierCableParts(world && world.level, x, y - 9);
    }
    case 'wk_piston': return pistonRodParts(e);
    case 'wk_hanged': return hangedChainParts(e, world);
    case 'wk_spindle': {
      const state = (opts && opts.state) || spindlePose(e).state;
      return spindleWebParts(e, world, state, !!(opts && opts.still));
    }
    case 'wk_oculist': {
      const live = oculistLive(e, world, opts);
      return [...live.ringParts, ...live.lensParts];
    }
    case 'cw_body': return counterweightTendonParts(e.boss, 'body');
    case 'cw_weight': return counterweightTendonParts(e.boss, 'weight');
    case 'reg_core': {
      const st = e.boss;
      if (!st) return [];
      if (st.name === 'clerk') return clerkChainParts(st, (world && world.t) || 0);
      return registrarChainParts(st, (world && world.t) || 0);
    }
    default: return null;
  }
}
