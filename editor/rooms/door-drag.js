// JUMP room editor: draggable doors — pure geometry and canvas drawing for door frames.
//
// The rules mirror the game build (tools/works/author-works.mjs): a door is
// { cell, off, size } on the wall two rooms share. `cell` is the index into the shared wall's
// cells (which screen along the wall), `off` is the tile offset of the opening inside that
// cell, and `size` is how many tiles wide the opening is. The build defaults are: size 4,
// a vertical door (left/right wall) in the last cell with off = CH - 5, a horizontal door
// (top/bottom wall) in the first cell with off = 13. An editor door also tunnels through up
// to 6 tiles of rock behind the wall on both sides (the build's `deep` carving).
//
// This module has no DOM or editor state, so tests/editor/door-drag.test.mjs can check it
// against the real author tool on real rooms.
import { SOLID_TILE_SET } from '../../js/works/world/layout.js';
import { tunnels } from '../../js/works/world/door-carve.js';

export const CELL_W = 30; // tiles per screen across (CW in js/works/world/layout.js)
export const CELL_H = 17; // tiles per screen down (CH in js/works/world/layout.js)
export const MIN_SIZE = 2; // the Doors panel's limits, kept here so canvas and panel agree
export const MAX_SIZE = 8;
export const DEFAULT_SIZE = 4;
export const TUNNEL_DEPTH = 6; // tiles of rock behind the wall an editor door can tunnel through
// Solid rock a tunnel must carve or stop at: the one shared list in js/works/world/layout.js
// (SOLID_TILE_SET), which the game collides with and the author tool carves with, so editor,
// author and runtime can never disagree about which tiles are rock (RDA-4).
export const ROCK_TILES = SOLID_TILE_SET;

export const isRockTile = ch => ROCK_TILES.has(ch);
export const cellLen = orient => (orient === 'V' ? CELL_H : CELL_W);
export const defaultOff = orient => (orient === 'V' ? CELL_H - 5 : 13);
export const defaultCell = (orient, cellCount) => (orient === 'V' ? cellCount - 1 : 0);
// Largest allowed off for a size: at least one rock tile stays at each end of the cell.
export const maxOff = (orient, size) => cellLen(orient) - size - 1;
export const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));

// A door's stored opts made safe: integers, size 2..8, a real cell, and off kept inside the
// cell with a rock tile to spare at both ends. Missing values take the build defaults.
export function normalizeDoor(raw, wall) {
  const size = clampInt(Number.isFinite(+raw?.size) ? +raw.size : DEFAULT_SIZE, MIN_SIZE, MAX_SIZE);
  const count = Math.max(1, wall?.cells?.length || 1);
  const wantCell = Number.isFinite(+raw?.cell) ? +raw.cell : defaultCell(wall?.orient, count);
  const cell = clampInt(wantCell, 0, count - 1);
  const wantOff = Number.isFinite(+raw?.off) ? +raw.off : defaultOff(wall?.orient);
  const off = clampInt(wantOff, 1, maxOff(wall?.orient, size));
  return { cell, off, size };
}

// The options of a door that starts again at the usual place (a move or resize changed its
// wall), keeping its width and shutter. The usual place on a side wall only holds 4 tiles, so
// a wider door is given the lowest place that holds it; otherwise nothing could be saved.
export function startAgain(o, orient) {
  const keep = {};
  if (o?.size) keep.size = o.size;
  if (o?.shutter) keep.shutter = o.shutter;
  const lowest = maxOff(orient, o?.size || DEFAULT_SIZE);
  if (defaultOff(orient) > lowest) keep.off = lowest;
  return keep;
}

// World tile along the wall (row for a vertical wall, column for a horizontal one) of a
// door's opening: { start, end } inclusive. `i` picks a tile inside the opening.
export function doorWorldSpan(door, wall, i = 0) {
  const cellWorld = wall.cells[door.cell];
  const start = cellWorld * cellLen(wall.orient) + door.off + i;
  return { start, end: start + door.size - 1 };
}

// Which cell and offset a world tile along the wall belongs to, or null past the wall's ends
// (or in a gap between separate shared segments).
export function alongToCell(worldAlong, wall) {
  const len = cellLen(wall.orient);
  const cellWorld = Math.floor(worldAlong / len);
  const idx = wall.cells.indexOf(cellWorld);
  if (idx < 0) return null;
  return { cell: idx, off: worldAlong - cellWorld * len };
}

export const spansOverlap = (a, b) => a.cell === b.cell && a.off <= b.off + b.size - 1 && b.off <= a.off + a.size - 1;

// Consecutive rock tiles inward from the wall for opening tile `i`, using `at(step, i)`:
// step 1 is the tile just inside the wall. Returns { depth, edge } where edge means the ray
// left the room's tiles before finding open space.
export function tunnelDepth(at, i) {
  let depth = 0;
  for (let step = 1; ; step++) {
    const ch = at(step, i);
    if (ch === undefined) return { depth, edge: true };
    if (!tunnels(ch)) return { depth, edge: false };
    depth = step;
    if (depth > TUNNEL_DEPTH) return { depth, edge: false };
  }
}

// Can the build carve this door here? `others` are doors already on the same wall
// ({cell, off, size}); `inward` holds one at(step, i) getter per side of the wall.
// Returns { ok: true } or { ok: false, code, reason, ... } where reason names the spot as
// far as the geometry allows and says what to do instead (V3-coverage-3: a refusal that
// only says "too thick there" leaves a beginner with nowhere to go). Call sites prefix the
// room/side/rows via doorSpotText + doorRefusalText below.
export function checkDoor(door, wall, { others = [], inward = [] } = {}) {
  const no = (code, reason, extra = {}) => ({ ok: false, code, reason, ...extra });
  if (!wall || !wall.cells?.length) return no('cell', 'Those rooms do not share a wall, so no door can go there. Move the rooms next to each other on the world map first.');
  const { cell, off, size } = door || {};
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE)
    return no('size', `A door must be ${MIN_SIZE} to ${MAX_SIZE} tiles wide${Number.isFinite(size) ? ` (this one is ${size} tiles wide)` : ''} — make it ${MIN_SIZE} to ${MAX_SIZE} tiles wide.`, { size });
  if (!Number.isInteger(cell) || cell < 0 || cell >= wall.cells.length)
    return no('cell', `${Number.isInteger(cell) ? `Screen ${cell + 1} has` : 'That screen has'} no shared wall for a door${Number.isInteger(cell) ? ` (the rooms touch along ${wall.cells.length} screen${wall.cells.length === 1 ? '' : 's'})` : ''} — pick a screen where the rooms touch.`, { cell });
  const screenNo = cell + 1;
  if (!Number.isInteger(off) || off < 1)
    return no('off', wall.orient === 'V'
      ? `Too close to the top edge of screen ${screenNo} for a door — move it down at least 1 tile from the top.`
      : `Too close to the left edge of screen ${screenNo} for a door — move it right at least 1 tile from the left.`, { off, cell });
  if (off > maxOff(wall.orient, size)) {
    const over = off - maxOff(wall.orient, size);
    return no('off', wall.orient === 'V'
      ? `Too close to the bottom edge of screen ${screenNo} for a door — move it up at least ${over} tile${over === 1 ? '' : 's'}.`
      : `Too close to the right edge of screen ${screenNo} for a door — move it left at least ${over} tile${over === 1 ? '' : 's'}.`, { off, cell });
  }
  if (others.some(o => spansOverlap(door, o)))
    return no('overlap', 'Another door is already there, overlapping this spot — drag that door aside, make this one smaller, or pick a clear part of the wall.');
  for (let sIdx = 0; sIdx < inward.length; sIdx++) for (let i = 0; i < size; i++) {
    // The bottom lane of a side (vertical-wall) door is the walking surface: the floor row
    // runs under the whole room, so counting it as tunnel rock would refuse every door at
    // floor level (including the build's own default placement). The lanes the player's
    // body passes through are the ones with a tunnel limit (templates carve the same way).
    if (wall.orient === 'V' && i === size - 1) continue;
    const t = tunnelDepth(inward[sIdx], i);
    if (t.edge) return no('edge', `There is no room behind tile ${i + 1} of the opening (the wall ends before the room does) — pick a spot with room behind it, or make the room bigger there.`, { lane: i, sideIndex: sIdx });
    if (t.depth > TUNNEL_DEPTH) {
      // tunnelDepth stops counting at TUNNEL_DEPTH+1; count the full thickness for the message,
      // honestly past any bound (V4-ROOMS-2: the old 64-step cap understated thicker rock).
      let full = t.depth, capped = false;
      for (let step = t.depth + 1; ; step++) {
        if (step > 8192) { capped = true; break; }
        const ch = inward[sIdx](step, i);
        if (ch === undefined || !tunnels(ch)) break;
        full = step;
      }
      const depthText = capped ? 'more than 8192 tiles' : `${full} tiles`;
      return no('rock', `Rock behind the wall is too thick there (${depthText} ${wall.orient === 'V' ? 'at this height' : 'at this column'}): a door tunnels through at most ${TUNNEL_DEPTH} tiles. Clear the rock just inside the door to air (within ${TUNNEL_DEPTH} tiles), or pick a thinner part of the wall.`, { depth: full, lane: i, sideIndex: sIdx });
    }
  }
  return { ok: true };
}

export const SIDE_EDGE_WORD = { L: 'left', R: 'right', T: 'top', B: 'bottom' };
// Where a door spot is, in plain words: the room, which edge, and the tiles along it (rows
// for a side wall, columns for a top/bottom wall), plus the room it leads to when known.
// e.g. "the right edge of C4, rows 12–15 (door to A9)".
export function doorSpotText({ room, side, to, a, b } = {}) {
  const edge = SIDE_EDGE_WORD[side] ? `the ${SIDE_EDGE_WORD[side]} edge${room ? ` of ${room}` : ''}` : null;
  const vert = side === 'L' || side === 'R';
  const along = Number.isFinite(a) ? (vert ? `row${a === b ? ` ${a}` : `s ${a}–${b}`}` : `column${a === b ? ` ${a}` : `s ${a}–${b}`}`) : null;
  return [edge, along].filter(Boolean).join(', ') + (to ? ` (door to ${to})` : '');
}
// A refusal with its spot prefixed: "the right edge of C4, rows 12–15 (door to A9): Rock
// behind the wall is too thick there … Clear the rock …". Empty for an accepted door.
export function doorRefusalText(res, spot) {
  if (!res || res.ok) return '';
  return spot ? `${spot}: ${res.reason}` : res.reason;
}

// --- canvas geometry (tile units; a tile (c, r) spans [c, c+1) x [r, r+1)) -------------------
// A door opening is { side, wall, a, b }: wall is the room-local wall column (L/R) or row
// (T/B), a..b the opening tiles along it. The drawn frame is two tiles wide: the wall tile
// plus one tile inside the room, so the door reads clearly against the rock border.
export function doorFrameRect(d) {
  const vert = d.side === 'L' || d.side === 'R';
  if (vert) { const x0 = d.side === 'R' ? d.wall - 1 : d.wall; return { vert, x0, y0: d.a, x1: x0 + 2, y1: d.b + 1 }; }
  const y0 = d.side === 'B' ? d.wall - 1 : d.wall; return { vert, x0: d.a, y0, x1: d.b + 1, y1: y0 + 2 };
}
// The door's own tile: the wall tile of the opening (not the tile just
// inside the room that the frame also covers). With a paint tool active this
// marker is the part that grabs the door; the inside tile paints like any
// other tile (V7BEGIN-4, see editor/rooms/tool-state.js).
export function doorMarkerRect(d) {
  const vert = d.side === 'L' || d.side === 'R';
  return vert
    ? { vert, x0: d.wall, y0: d.a, x1: d.wall + 1, y1: d.b + 1 }
    : { vert, x0: d.a, y0: d.wall, x1: d.b + 1, y1: d.wall + 1 };
}
const rectAround = (cx, cy, half) => ({ x0: cx - half, y0: cy - half, x1: cx + half, y1: cy + half });
export function doorHandleRect(d, end, half) {
  const f = doorFrameRect(d), along = (end === 'b' ? d.b : d.a) + 0.5;
  return f.vert ? rectAround((f.x0 + f.x1) / 2, along, half) : rectAround(along, (f.y0 + f.y1) / 2, half);
}
// The small x box sits just before the door's first tile, on the frame's centre line.
export function doorXRect(d, half) {
  const f = doorFrameRect(d);
  return f.vert ? rectAround((f.x0 + f.x1) / 2, d.a - 0.55, half) : rectAround(d.a - 0.55, (f.y0 + f.y1) / 2, half);
}
export function doorLabelPos(d) {
  const mid = (d.a + d.b + 1) / 2;
  if (d.side === 'R') return { x: d.wall - 1.7, y: mid };
  if (d.side === 'L') return { x: d.wall + 2.7, y: mid };
  if (d.side === 'B') return { x: mid, y: d.wall - 1.7 };
  return { x: mid, y: d.wall + 2.7 };
}
export function doorOpeningCentre(d) {
  const mid = (d.a + d.b + 1) / 2;
  return (d.side === 'L' || d.side === 'R') ? { x: d.wall + 0.5, y: mid } : { x: mid, y: d.wall + 0.5 };
}
const cssRect = (r, view, tilePx) => ({ x: view.x + r.x0 * tilePx, y: view.y + r.y0 * tilePx, w: (r.x1 - r.x0) * tilePx, h: (r.y1 - r.y0) * tilePx });
// Hit boxes in stage (CSS) pixels for a door, matching what drawDoorFrames paints.
export function doorHitRects(d, view, tilePx, halfHandle, halfX) {
  return {
    door: d, k: d.k ?? -1, to: d.to, shipped: !!d.shipped,
    body: cssRect(doorFrameRect(d), view, tilePx),
    marker: cssRect(doorMarkerRect(d), view, tilePx),
    a: cssRect(doorHandleRect(d, 'a', halfHandle), view, tilePx),
    b: cssRect(doorHandleRect(d, 'b', halfHandle), view, tilePx),
    x: d.shipped ? null : cssRect(doorXRect(d, halfX), view, tilePx),
  };
}

// --- drawing ----------------------------------------------------------------------------------
// Paints every door of the open room: your doors in gold with resize handles and an x,
// shipped doors muted with a lock (they are part of the built game and cannot be moved).
// The context transform must already place tile (0,0) at the view origin; `s` is the device
// pixel size of one tile. Colors follow editor/shared/theme.css and the Works accents.
export function drawDoorFrames(g, doors, { s, selectedK = -1, halfHandle = 0.35, halfX = 0.4 } = {}) {
  const gold = '#ffca42', ink = '#171931', muted = '#9a94a8';
  for (const d of doors) {
    const f = doorFrameRect(d), sel = !d.shipped && d.k === selectedK;
    const col = d.shipped ? muted : gold;
    const x = f.x0 * s, y = f.y0 * s, w = (f.x1 - f.x0) * s, hh = (f.y1 - f.y0) * s;
    g.save();
    g.fillStyle = d.shipped ? '#9a94a81f' : sel ? '#ffca4238' : '#ffca4221';
    g.fillRect(x, y, w, hh);
    g.strokeStyle = sel ? '#fffbd5' : col;
    g.lineWidth = Math.max(2, s * 0.09);
    if (d.shipped) g.setLineDash([s * 0.35, s * 0.22]);
    g.strokeRect(x + g.lineWidth / 2, y + g.lineWidth / 2, w - g.lineWidth, hh - g.lineWidth);
    g.setLineDash([]);
    // label: arrow and the room it leads to, just inside the room from the frame
    const lp = doorLabelPos(d);
    g.fillStyle = d.shipped ? muted : gold;
    g.font = `bold ${Math.max(10, Math.min(17, s * 0.8))}px monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`→ ${d.to}`, lp.x * s, lp.y * s);
    if (d.shipped) {
      // a small lock in the opening: body and shackle
      const c = doorOpeningCentre(d), cx = c.x * s, cy = c.y * s, lw = Math.max(7, s * 0.5), lh = Math.max(6, s * 0.42);
      g.strokeStyle = '#b8b2c4'; g.lineWidth = Math.max(1.5, s * 0.07);
      g.beginPath(); g.arc(cx, cy - lh * 0.28, lw * 0.34, Math.PI, 0); g.stroke();
      g.fillStyle = '#b8b2c4'; g.fillRect(cx - lw / 2, cy - lh * 0.28, lw, lh);
      g.fillStyle = ink; g.beginPath(); g.arc(cx, cy + lh * 0.18, Math.max(1.5, s * 0.07), 0, 7); g.fill();
    } else {
      // resize handles at both ends of the opening
      for (const end of ['a', 'b']) {
        const r = doorHandleRect(d, end, halfHandle);
        g.fillStyle = gold; g.strokeStyle = ink; g.lineWidth = 2;
        g.fillRect(r.x0 * s, r.y0 * s, (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
        g.strokeRect(r.x0 * s + 1, r.y0 * s + 1, (r.x1 - r.x0) * s - 2, (r.y1 - r.y0) * s - 2);
      }
      // the remove x, just before the first tile of the opening
      const r = doorXRect(d, halfX), bw = (r.x1 - r.x0) * s, bh = (r.y1 - r.y0) * s;
      g.fillStyle = '#171931e8'; g.strokeStyle = '#ff4c26'; g.lineWidth = 1.5;
      g.fillRect(r.x0 * s, r.y0 * s, bw, bh); g.strokeRect(r.x0 * s + 1, r.y0 * s + 1, bw - 2, bh - 2);
      g.fillStyle = '#ff8a70'; g.font = `bold ${Math.max(10, bw * 0.95)}px monospace`;
      g.fillText('×', (r.x0 + r.x1) / 2 * s, (r.y0 + r.y1) / 2 * s + 1);
    }
    g.restore();
  }
}

// A candidate door that is not (yet) real: gold dashed where the build would accept it,
// red where it would not. `ghost` is a door opening {side, wall, a, b} plus ok and label.
export function drawDoorGhost(g, ghost, s) {
  if (!ghost || ghost.b < ghost.a) return;
  const d = { side: ghost.side, wall: ghost.wall, a: ghost.a, b: ghost.b };
  const f = doorFrameRect(d), col = ghost.ok ? '#ffca42' : '#ff4c26';
  const x = f.x0 * s, y = f.y0 * s, w = (f.x1 - f.x0) * s, hh = (f.y1 - f.y0) * s;
  g.save();
  g.fillStyle = ghost.ok ? '#ffca4226' : '#ff4c2633'; g.fillRect(x, y, w, hh);
  g.strokeStyle = col; g.lineWidth = Math.max(2, s * 0.09); g.setLineDash([s * 0.3, s * 0.18]);
  g.strokeRect(x + g.lineWidth / 2, y + g.lineWidth / 2, w - g.lineWidth, hh - g.lineWidth);
  g.setLineDash([]);
  if (ghost.label) {
    const lp = doorLabelPos(d);
    g.fillStyle = col; g.font = `bold ${Math.max(10, Math.min(17, s * 0.8))}px monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ghost.label, lp.x * s, lp.y * s);
  }
  g.restore();
}
