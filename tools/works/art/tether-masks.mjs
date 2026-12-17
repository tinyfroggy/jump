// Tether footprints in sheet-canvas space for the fit tool (R-ANIM-19, owner rule 2026-12-17).
//
// Long ceiling tethers are drawn live by the actor hooks (js/entities/live-parts.js) but are
// never hittable: the Carrier cable, Hanged chain, Spindle silk rigging, Counterweight tendons,
// and Registrar/Clerk ceiling chains. Where a tether is drawn beside a creature, its pixels can
// fall into the transparent 3% slack of a dense sheet hurt rectangle, making the thread slashable.
//
// This module answers one question for a baked sheet frame: which sheet cells can a tether of
// this sheet ever draw? It runs the same live-parts geometry functions the actors draw with
// (placed at the body centre with a sweep of plausible ceiling, lag, sway and anchor offsets)
// and maps the drawn pixels back into the sheet frame using the same anchors the hitbox code
// uses (js/entities/hitboxes.js part(...) calls). fit-hitboxes.mjs turns those cells into a hard
// "no rectangle may cover this transparent cell" mask on every hurt frame of the sheet. Pixels
// of the sheet that are already opaque are body art and stay coverable as usual; only tether
// pixels landing on transparent sheet cells are forbidden.
import {
  carrierCableParts, counterweightTendonParts, clerkChainParts, registrarChainParts,
  hangedChainParts, spindleWebParts,
} from '../../../js/entities/live-parts.js';

// Offset raster bounds: every sheet is at most 112 px tall/wide around its anchor, so tether
// pixels outside ±120/±150 relative to the body reference point can never land on a sheet.
const OX = 120, OY = 150, OW = 2 * OX + 1, OH = 2 * OY + 1;

function newGrid() { return new Uint8Array(OW * OH); }
function collectParts(parts, grid, cx = 0, cy = 0) {
  for (const part of parts) {
    for (const op of part.ops) {
      const x0 = Math.round(op.x) - cx, y0 = Math.round(op.y) - cy;
      for (let y = y0; y < y0 + op.h; y++) {
        const ky = y + OY;
        if (ky < 0 || ky >= OH) continue;
        for (let x = x0; x < x0 + op.w; x++) {
          const kx = x + OX;
          if (kx >= 0 && kx < OW) grid[ky * OW + kx] = 1;
        }
      }
    }
  }
}
// Grid -> compact pair list, optionally shifted relative to a reference point (the Counterweight
// tendon functions receive the anchor and the part centre in the same st object).
function gridToList(grid, shiftX = 0, shiftY = 0) {
  const out = [];
  for (let ky = 0; ky < OH; ky++) for (let kx = 0; kx < OW; kx++) if (grid[ky * OW + kx]) {
    out.push([kx - OX - shiftX, ky - OY - shiftY]);
  }
  return out;
}

const offsetCache = new Map();

const CEILINGS = [-240, -160, -100, -76, -60, -46, -36, -28, -20, -14];
const levelFor = top => ({ isSolidAt: (x, y) => y <= top });
// The ceiling probes scan downward from a positive world y, so the synthetic bodies sit at
// BASE_Y and the swept ceilings are placed at BASE_Y + relative offset.
const BASE_Y = 400;

function spindleOffsets() {
  let out = offsetCache.get('spindle');
  if (out) return out;
  const grid = newGrid();
  // Only the state family changes the path geometry: 'spent' adds an animT-driven sway, the
  // other states use the same lag-only cord curve. vx maps continuously to the ±18 px lag cap.
  const vxs = [-240, -140, -90, -55, -30, 0, 30, 55, 90, 140, 240];
  const anims = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
  for (const top of CEILINGS) {
    const world = { level: levelFor(BASE_Y + top) };
    for (const state of ['watch', 'spent']) for (const still of [false, true]) for (const vx of vxs) {
      for (const animT of state === 'spent' ? anims : [0]) {
        const e = { x: -12, y: BASE_Y - 16, w: 24, h: 32, vx, animT };
        collectParts(spindleWebParts(e, world, state, still), grid, 0, BASE_Y);
      }
    }
  }
  out = gridToList(grid);
  offsetCache.set('spindle', out);
  return out;
}

function carrierOffsets() {
  let out = offsetCache.get('carrier');
  if (out) return out;
  const grid = newGrid();
  // livePartsOf('wk_carrier') calls carrierCableParts(level, x, y - 9) at the body centre.
  for (const top of [-300, -240, -180, -140, -110, -88, -70, -56, -44, -34, -26]) {
    const level = { isSolidAt: (x, y) => y <= BASE_Y + top };
    collectParts(carrierCableParts(level, 0, BASE_Y - 9), grid, 0, BASE_Y);
  }
  out = gridToList(grid);
  offsetCache.set('carrier', out);
  return out;
}

function hangedOffsets() {
  let out = offsetCache.get('hanged');
  if (out) return out;
  const grid = newGrid();
  const e = { x: -7, y: BASE_Y - 8, w: 14, h: 16 };
  for (const top of [-300, -240, -180, -140, -100, -76, -60, -46, -36, -28, -20]) {
    collectParts(hangedChainParts(e, { level: levelFor(BASE_Y + top) }), grid, 0, BASE_Y);
  }
  out = gridToList(grid);
  offsetCache.set('hanged', out);
  return out;
}

function counterweightOffsets(which) {
  const key = 'cw-' + which;
  let out = offsetCache.get(key);
  if (out) return out;
  const grid = newGrid();
  // Sweep the ceiling anchor around the weight / foreman in a full upper cone (the weight can
  // hang anywhere under the fixed home anchor). The anchor is the tendon's start point; live
  // parts offset y by -18 from st.home and end at the part's centre - 10.
  const positions = [];
  for (let dx = -96; dx <= 96; dx += 16) for (let dy = -144; dy <= 16; dy += 16) positions.push([dx, dy]);
  // Exact rest anchor used in the B6 room and nearby swing offsets (home relative to weight).
  for (let dx = -72; dx <= -56; dx += 4) for (let dy = -42; dy <= -26; dy += 4) positions.push([dx, dy]);
  for (const [dx, dy] of positions) {
    const st = { state: 'rest', home: { x: dx, y: dy }, bx: 0, by: 0, wx: 0, wy: 0 };
    collectParts(counterweightTendonParts(st, which), grid);
  }
  out = gridToList(grid);
  offsetCache.set(key, out);
  return out;
}

function bossOffsets(kind) {
  let out = offsetCache.get(kind);
  if (out) return out;
  const grid = newGrid();
  const A = { floorY: 600, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
  for (const top of CEILINGS) for (const phase of [1, 2, 3]) {
    if (kind === 'clerk') {
      const st = {
        name: 'clerk', A, cx: 0, cy: 0, ceilY: top, phase, state: 'rest',
        active: true, t: 0, flash: 0, open: false, windowDmg: 0,
      };
      collectParts(clerkChainParts(st, 0.3), grid);
    } else {
      const st = {
        name: 'registrar', A, cx: 0, cy: 0, ceilY: top, phase, state: 'rest',
        active: true, t: 0, flash: 0, open: false, levels: [], windowDmg: 0,
      };
      collectParts(registrarChainParts(st, 0.3), grid);
    }
  }
  out = gridToList(grid);
  offsetCache.set(kind, out);
  return out;
}

// Dilate a cell mask by one cell in every direction (covers raster rounding between swept
// configurations without ever touching already-opaque cells in the fit tool).
function dilate(mask, W, H) {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!mask[y * W + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H) out[ny * W + nx] = 1;
    }
  }
  return out;
}

const sheetCache = new Map();

// Tether cell mask (1 = a tether pixel can land on this sheet cell) for one sheet state frame
// size. Returns null when the sheet has no live ceiling tether.
export function tetherMask(sheetId, state, W, H) {
  const key = `${sheetId}|${state}|${W}|${H}`;
  if (sheetCache.has(key)) return sheetCache.get(key);
  let mask = null;
  const put = (offsets, mapper) => {
    if (!mask) mask = new Uint8Array(W * H);
    for (const [dx, dy] of offsets) {
      const maps = mapper(dx, dy);
      for (let i = 0; i < maps.length; i++) {
        const sx = maps[i][0], sy = maps[i][1];
        if (sx >= 0 && sy >= 0 && sx < W && sy < H) mask[sy * W + sx] = 1;
      }
    }
  };
  const translate = (tx, ty) => (dx, dy) => [[dx + tx, dy + ty]];
  switch (sheetId) {
    case 'wk_carrier': put(carrierOffsets(), translate(16, 16)); break;
    case 'wk_hanged': put(hangedOffsets(), translate(14, 20)); break;
    case 'wk_spindle': put(spindleOffsets(), translate(48, 44)); break;
    case 'counterweight-body': put(counterweightOffsets('body'), translate(18, 21)); break;
    case 'counterweight-weight': put(counterweightOffsets('weight'), translate(22, 16)); break;
    case 'clerk': {
      // phase1..3 draw the core at anchor (50, 50) with the chains at ±20 columns; the quill
      // sheet state is placed by a different anchor and never overlaps a chain; dead draws none.
      if (state === 'quill' || state === 'dead') break;
      put(bossOffsets('clerk'), translate(50, 50));
      break;
    }
    case 'registrar': {
      const offs = bossOffsets('registrar');
      if (state === 'core') break; // chains end above the core frame's top edge
      if (state.startsWith('wings')) {
        // Wing anchors: (q.x ± spread, q.y), ox=0, oy=54; right wing plain, left wing flipped.
        // The chain hangs at q.x ± (21+spread): relative offsets cancel spread, and the rest
        // offsets (spread 0) map right side sx=dx, left side sx=dx+41.
        put(offs, (dx, dy) => [[dx < 0 ? dx + 41 : dx, dy + 54]]);
        break;
      }
      if (state === 'faces') {
        // Face anchors: at the chain column (q.x ± (21+spread)) and crown+flex+1; ox=11, oy=0;
        // right side flips. Map both sides over the pose parameters (phase 1..3, flex 1..3).
        put(offs, (dx, dy) => {
          const out = [];
          const sx = dx > 0 ? 31 - dx : -10 - dx;
          for (const ph of [1, 2, 3]) for (const flex of [1, 2, 3]) {
            const crown = -33 - (ph - 1) * 2;
            out.push([sx, dy - (crown + flex + 1)]);
          }
          return out;
        });
        break;
      }
      break;
    }
    default: break;
  }
  // Dilate the geometric masks so raster/rounding differences between swept configs cannot
  // leave a single uncovered tether cell; the fit still only blocks transparent sheet cells.
  if (mask) mask = dilate(mask, W, H);
  sheetCache.set(key, mask);
  return mask;
}
