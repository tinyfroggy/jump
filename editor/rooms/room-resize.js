// Resizing a new room on the world map (Room editor › drag a room's right or bottom edge). Pure
// data, no page needed, so the tests run it in node. Sizes are whole screens (cells): one screen
// is CW x CH tiles (see js/works/world/layout.js), and a room may be 1 to 6 screens wide and tall.
//
// Growing adds screens with the same shape createRoom gives a new room: rock on the new outside
// edges (the continuation of the top and left borders included), air inside, and a two-row rock
// ground along the new bottom edge. The old right column and the old bottom two rows stop being
// edges, so plain rock there becomes air again (anything else placed there is kept).
// Shrinking only cuts the map; plain air on the new right or bottom edge becomes rock, so the
// room keeps a border, and anything else on that edge is kept as it was.
//
// One resize remaps EVERYTHING keyed to the room's tiles (RDA-1, BGL-1, BGL-4): each glyph's
// settings list is rebuilt from the glyphs that survive, in reading order, carrying each
// survivor's own setting; arrival spots (entries) and trap machines that fall outside the new
// room are dropped and reported (never left dangling, which failed every later save); art
// items keep the screen position the game draws them at for the same camera (below), and a
// repeating item is re-anchored into the new room instead of deleted for its origin.
import { CW, CH } from '../../js/works/world/layout.js';
import { TRAP_RULES } from '../../js/works/world/traps.js';
import { translatedForResize, itemVisibleInRoom, effectiveRepeat, rawDepth, normalizeFit } from '../../js/works/view/layer-fit.js';
import { wallBetween, worldOfRoomId } from './room-move.js';

export const TILE = 16; // room pixels per tile (the editor's T)
export const MIN_SCREENS = 1, MAX_SCREENS = 6;

// Only plain rock and air may be cut away without the editor asking first.
const PLAIN = new Set(['#', '.']);

// The tiles in the part of `map` that newCols x newRows would cut off and that are more than rock
// or air: [{ c, r, ch }]. Empty when shrinking only loses rock and air.
export function cutOffContent(map, newCols, newRows) {
  const out = [];
  (map || []).forEach((row, r) => { for (let c = 0; c < row.length; c++) if ((c >= newCols || r >= newRows) && !PLAIN.has(row[c])) out.push({ c, r, ch: row[c] }); });
  return out;
}

// --- art items: where an item lands after a resize -------------------------------------------
// The resize maths is single-sourced in js/works/view/layer-fit.js (the backdrops lane's shared
// geometry): translatedForResize moves an item by (newMid-oldMid)*(1-depth) so it draws at the
// same screen spot for the same camera (BGL-1), and itemVisibleInRoom judges the translated
// item's fitted/tiled copies, not its origin (BGL-4, V1-backdrops-1). A kept repeating item's
// anchor folds modulo its spacing (same copies); nothing is clamped back in — a plain picture
// whose translated rect left the new room is gone, counted in the confirm like any cut-off tile.
// This module only supplies pixel sizes (cols*16) and, when no drawing size is known, the
// origin fallback the pure tests use.
export const itemDepth = it => rawDepth(it);

// Where item `it` would sit in a newCols x newRows room, and whether any of it (or any repeat
// copy, or its fitted/tiled fill) would still be inside: { x, y, visible, moved, reanchored }.
// Pure; `sizeOf(it)` may give the drawing's natural {w, h} (the editor has the canvases).
// Visibility judges the TRANSLATED item with the shared geometry (fit modes always fill the
// room; repeats tile it), never a clamped-back-in anchor (V1-backdrops-1); a kept repeating
// item's anchor folds modulo its spacing on the repeating axes only. Without a size the
// translation still applies, fit items are kept (they cover by construction), and visibility
// falls back to the translated origin (the old fallback for non-repeating items).
export function sceneryItemSpot(it, oldCols, oldRows, newCols, newRows, sizeOf = null) {
  const oldW = oldCols * TILE, oldH = oldRows * TILE, newW = newCols * TILE, newH = newRows * TILE;
  const sz = sizeOf ? sizeOf(it) : null;
  const imgW = sz && Number.isFinite(sz.w) && sz.w > 0 ? sz.w : 0;
  const imgH = sz && Number.isFinite(sz.h) && sz.h > 0 ? sz.h : 0;
  const translated = translatedForResize(it, oldW, oldH, newW, newH);
  const fit = normalizeFit(it);
  let placed, visible;
  if (imgW && imgH) {
    visible = itemVisibleInRoom(translated, imgW, imgH, newW, newH);
    placed = { ...translated };
    if (fit === 'once') {
      const rx = effectiveRepeat(it.repeat), ry = effectiveRepeat(it.repeatY);
      if (rx) placed.x = ((placed.x % rx) + rx) % rx; // same copies, anchor folded into the room's first spacing (BGL-4)
      if (ry) placed.y = ((placed.y % ry) + ry) % ry;
    }
    // tile anchors keep the translated phase (only the pattern phase lives there now);
    // stretch/cover anchors are unused. Neither is clamped or folded into visibility.
  } else {
    placed = { ...translated };
    if (fit !== 'once') visible = true;
    else {
      const rx = effectiveRepeat(it.repeat), ry = effectiveRepeat(it.repeatY);
      if (rx) placed.x = ((placed.x % rx) + rx) % rx;
      if (ry) placed.y = ((placed.y % ry) + ry) % ry;
      visible = rx && ry ? true : rx ? placed.y < newH : ry ? placed.x < newW : !(translated.x >= newW || translated.y >= newH);
    }
  }
  return {
    x: placed.x, y: placed.y, visible,
    moved: placed.x !== it.x || placed.y !== it.y,
    reanchored: placed.x !== translated.x || placed.y !== translated.y,
  };
}

// What a resize would do to one room's art layers, without changing anything:
// { tiles, items } lost, plus how many items would move or be re-anchored.
export function sceneryResizePlan(sc, oldCols, oldRows, newCols, newRows, sizeOf = null) {
  const out = { tiles: 0, items: 0, moved: 0, reanchored: 0 };
  if (!sc) return out;
  for (const k of Object.keys(sc.tiles || {})) { const m = /^(\d+),(\d+)$/.exec(k); if (m && (+m[1] >= newCols || +m[2] >= newRows)) out.tiles++; }
  for (const it of sc.items || []) {
    const spot = sceneryItemSpot(it, oldCols, oldRows, newCols, newRows, sizeOf);
    if (!spot.visible) out.items++;
    else { if (spot.moved) out.moved++; if (spot.reanchored) out.reanchored++; }
  }
  return out;
}

// Block skins and pictures that would fall outside a cols x rows room (the editor asks before
// shrinking over them, and resizeRoom removes them). opts: { oldCols, oldRows, sizeOf } — the
// room's size before the resize, for the depth translation; without it, no item moves.
export function outsideScenery(sc, cols, rows, opts = {}) {
  const p = sceneryResizePlan(sc, opts.oldCols ?? cols, opts.oldRows ?? rows, cols, rows, opts.sizeOf || null);
  return { tiles: p.tiles, items: p.items };
}

function pruneScenery(sc, oldCols, oldRows, newCols, newRows, sizeOf = null) {
  const out = { tiles: 0, items: 0, moved: 0, reanchored: 0 };
  if (!sc) return out;
  for (const k of Object.keys(sc.tiles || {})) { const m = /^(\d+),(\d+)$/.exec(k); if (m && (+m[1] >= newCols || +m[2] >= newRows)) { delete sc.tiles[k]; out.tiles++; } }
  const kept = [];
  for (const it of sc.items || []) {
    const spot = sceneryItemSpot(it, oldCols, oldRows, newCols, newRows, sizeOf);
    if (!spot.visible) { out.items++; continue; }
    if (spot.moved) { it.x = spot.x; it.y = spot.y; out.moved++; }
    if (spot.reanchored) out.reanchored++;
    kept.push(it);
  }
  sc.items = kept;
  return out;
}

// --- signs, traps and arrival spots ------------------------------------------------------------
// Per-glyph settings (params[ch]) are lists in reading order (the game's parseRoom reads them
// that way), so a resize rebuilds each list from the glyphs that survive: a kept sign keeps
// its own text even when an earlier sign was cut off (RDA-1).
export function remapParams(oldMap, newMap, params) {
  const out = { ...(params || {}) }, dropped = {};
  if (!params || typeof params !== 'object' || Array.isArray(params)) return { params: out, dropped };
  const positions = (map, ch) => { const m = new Map(); let i = 0; (map || []).forEach((row, r) => { for (let c = 0; c < String(row).length; c++) if (row[c] === ch) m.set(`${c},${r}`, i++); }); return m; };
  for (const ch of Object.keys(params)) {
    if (ch.length !== 1) continue;
    const raw = params[ch];
    const list = Array.isArray(raw) ? raw : (typeof raw === 'string' && raw ? [raw] : []);
    const before = positions(oldMap, ch), after = positions(newMap, ch);
    let lost = 0;
    for (const pos of before.keys()) if (!after.has(pos)) lost++;
    if (lost) dropped[ch] = lost;
    if (!after.size) { delete out[ch]; continue; }
    // A survivor with no old setting of its own takes the first old one (or ''); the editor
    // re-syncs the n/g/m/i choices on commit, and a sign's blank is its empty text.
    out[ch] = [...after.keys()].map(pos => {
      const i = before.get(pos);
      return i === undefined ? (list[0] ?? '') : (list[i] ?? '');
    });
  }
  return { params: out, dropped };
}

// Per-placement foe tunings (foeParams[glyph], reading order like params): a resize rebuilds
// each list from the placements that survive, position by position, so a survivor keeps its own
// tuning and a cut placement's tuning goes with it (V2-content-1) — never a stale slot for a
// glyph the smaller room no longer places. New placements from growing start untuned ({}).
export function remapFoeParams(oldMap, newMap, foeParams) {
  const out = { ...(foeParams || {}) }, dropped = {};
  if (!foeParams || typeof foeParams !== 'object' || Array.isArray(foeParams)) return { foeParams: out, dropped };
  const positions = (map, ch) => { const m = new Map(); let i = 0; (map || []).forEach((row, r) => { for (let c = 0; c < String(row).length; c++) if (row[c] === ch) m.set(`${c},${r}`, i++); }); return m; };
  for (const ch of Object.keys(foeParams)) {
    if (ch.length !== 1) continue;
    const list = Array.isArray(foeParams[ch]) ? foeParams[ch] : [];
    const before = positions(oldMap, ch), after = positions(newMap, ch);
    let lost = 0;
    for (const pos of before.keys()) if (!after.has(pos)) lost++;
    if (lost) dropped[ch] = lost;
    if (!after.size) { delete out[ch]; continue; }
    out[ch] = [...after.keys()].map(pos => { const i = before.get(pos); return i === undefined ? {} : (list[i] ?? {}); });
  }
  if (!Object.keys(out).length) return { foeParams: {}, dropped };
  return { foeParams: out, dropped };
}

// Arrival spots (entries[from] = [col, row]) outside the new room go, and are reported: an
// outside spot made the author gate refuse every save, with no editor UI to fix it (RDA-1).
export function pruneEntries(entries, cols, rows) {
  const out = {}, dropped = [];
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return { entries: entries, dropped, valid: false };
  for (const [from, ex] of Object.entries(entries)) {
    if (Array.isArray(ex) && ex.length === 2 && ex.every(Number.isInteger) && ex[0] >= 0 && ex[1] >= 0 && ex[0] < cols && ex[1] < rows) out[from] = ex;
    else dropped.push(from);
  }
  return { entries: out, dropped, valid: true };
}

// A trap machine wholly inside a cols x rows room, with the author's own rules
// (tools/works/custom-apply.mjs trapErrors): place within the room, spike row and bands and
// lantern panes inside it. A machine that no longer fits whole is dropped on resize.
export const trapInside = (t, cols, rows) => {
  if (!t || typeof t !== 'object' || Array.isArray(t) || !TRAP_RULES[t.kind]) return false;
  const place = Number.isFinite(t.c) && Number.isFinite(t.r) && t.c >= 0 && t.c <= cols && t.r >= 0 && t.r <= rows;
  if (!place) return false;
  if (t.kind === 'metronome') {
    if (!Number.isInteger(t.row) || t.row < 0 || t.row >= rows) return false;
    if (!Array.isArray(t.bands) || !t.bands.length) return false;
    return t.bands.every(b => Array.isArray(b) && b.length === 2 && Number.isInteger(b[0]) && Number.isInteger(b[1]) && b[0] >= 0 && b[1] < cols && b[1] > b[0]);
  }
  if (t.kind === 'lantern') {
    const p = t.panes || {};
    return [p.c0, p.c1, p.r, p.w].every(Number.isInteger) && p.c0 >= 0 && p.c1 < cols && p.c1 >= p.c0 && p.r >= 0 && p.r < rows && p.w >= 1;
  }
  return true;
};

export function pruneTraps(traps, cols, rows) {
  if (!Array.isArray(traps)) return { traps, dropped: 0 };
  const kept = traps.filter(t => trapInside(t, cols, rows));
  return { traps: kept, dropped: traps.length - kept.length };
}

// Everything a resize of room `id` to newW x newH screens would cut, drop or move, computed
// without changing `data` (the editor's confirm dialog lists these before asking).
export function resizeImpact(data, shipped, id, newW, newH, sizeOf = null) {
  const room = data && data.rooms && data.rooms[id];
  if (!room || !Array.isArray(room.map) || !room.map.length || !room.map[0]) return null;
  const why = resizeWhy(data, shipped || {}, id, newW, newH);
  if (why) return { why };
  const oldCols = room.map[0].length, oldRows = room.map.length;
  const newCols = newW * CW, newRows = newH * CH;
  const newMap = resizeMap(room.map, newCols, newRows);
  const sc = data.scenery && data.scenery[id];
  return {
    cutOff: cutOffContent(room.map, newCols, newRows),
    droppedParams: remapParams(room.map, newMap, room.params || {}).dropped,
    droppedFoeTunings: remapFoeParams(room.map, newMap, room.foeParams || {}).dropped,
    droppedEntries: pruneEntries(room.entries, newCols, newRows).dropped,
    droppedTraps: pruneTraps(room.traps, newCols, newRows).dropped,
    scenery: sceneryResizePlan(sc, oldCols, oldRows, newCols, newRows, sizeOf),
    oldCols, oldRows, newCols, newRows,
  };
}

// `map` (array of strings) resized to newCols x newRows tiles. See the header for the rules.
export function resizeMap(map, newCols, newRows) {
  if (!Array.isArray(map) || !map.length || typeof map[0] !== 'string' || !map[0].length) throw new Error('resizeMap: the map is empty');
  if (!Number.isInteger(newCols) || !Number.isInteger(newRows) || newCols < 1 || newRows < 1) throw new Error('resizeMap: the new size must be whole tiles');
  const oldCols = map[0].length, oldRows = map.length;
  const grid = Array.from({ length: newRows }, () => Array(newCols).fill('.'));
  for (let r = 0; r < Math.min(oldRows, newRows); r++) for (let c = 0; c < Math.min(oldCols, newCols); c++) grid[r][c] = map[r][c] ?? '.';
  const growW = newCols > oldCols, growH = newRows > oldRows;
  if (growW) { // the old right column is inside now (except the top border and the two ground rows)
    const fr = oldCols - 1;
    for (let r = 1; r < Math.min(oldRows, newRows); r++) if (r < newRows - 2 && grid[r][fr] === '#') grid[r][fr] = '.';
  }
  if (growH) { // the old two ground rows are inside now (the side walls stay rock)
    for (let c = 1; c < Math.min(oldCols, newCols); c++) {
      if (!growW && c === newCols - 1) continue;
      for (const r of [oldRows - 2, oldRows - 1]) if (r >= 0 && r < newRows && grid[r][c] === '#') grid[r][c] = '.';
    }
  }
  // Rock border on the new outside edges of the added screens, and two rows of ground at the new
  // bottom; the continuation of the top and left borders comes with it.
  for (let r = 0; r < newRows; r++) for (let c = 0; c < newCols; c++)
    if ((c >= oldCols || r >= oldRows) && (c === 0 || r === 0 || c === newCols - 1 || r >= newRows - 2)) grid[r][c] = '#';
  // Growing the height by as little as one row: the old ground rows were cleared to air above
  // and the border pass only covers tiles in the NEW area, so the new second-from-bottom row
  // (the old bottom row) would stay air and the room would have no ground row (RDA-10).
  // Re-rock plain air in the new bottom two rows; anything placed there is kept.
  if (growH) for (let c = 0; c < newCols; c++) for (let r = Math.max(0, newRows - 2); r < newRows; r++) if (grid[r][c] === '.') grid[r][c] = '#';
  // Shrinking: plain air on the new right edge or the new ground becomes rock.
  if (newCols < oldCols) for (let r = 0; r < newRows; r++) if (grid[r][newCols - 1] === '.') grid[r][newCols - 1] = '#';
  if (newRows < oldRows) for (let c = 0; c < newCols; c++) for (let r = Math.max(0, newRows - 2); r < newRows; r++) if (grid[r][c] === '.') grid[r][c] = '#';
  return grid.map(row => row.join(''));
}

const bboxOf = rects => {
  const x0 = Math.min(...rects.map(r => r[0])), y0 = Math.min(...rects.map(r => r[1]));
  return { x: x0, y: y0, w: Math.max(...rects.map(r => r[0] + r[2])) - x0, h: Math.max(...rects.map(r => r[1] + r[3])) - y0 };
};

// The room's rectangles made newW x newH screens: clipped where they stick out, stretched where
// they touched the old right or bottom edge that is moving out. A plain one-rectangle room (what
// the editor makes) stays one rectangle.
export function resizedRects(rects, newW, newH) {
  const b = bboxOf(rects), x1 = b.x + b.w, y1 = b.y + b.h;
  const out = [];
  for (const [rx, ry, rw, rh] of rects) {
    const nx1 = rx + rw === x1 && newW > b.w ? b.x + newW : Math.min(rx + rw, b.x + newW);
    const ny1 = ry + rh === y1 && newH > b.h ? b.y + newH : Math.min(ry + rh, b.y + newH);
    if (nx1 > rx && ny1 > ry) out.push([rx, ry, nx1 - rx, ny1 - ry]);
  }
  return out.length ? out : [[b.x, b.y, newW, newH]];
}

const overlap = ([ax, ay, aw, ah], [bx, by, bw, bh]) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

// Can room `id` become newW x newH screens? Returns null when it can, else why not (plain words).
export function resizeWhy(data, shipped, id, newW, newH) {
  if (!data.rooms[id]) return 'Only your new rooms can be resized. A shipped room keeps its size in the game.';
  if (!Number.isInteger(newW) || !Number.isInteger(newH) || newW < MIN_SCREENS || newH < MIN_SCREENS || newW > MAX_SCREENS || newH > MAX_SCREENS)
    return `A room can be ${MIN_SCREENS} to ${MAX_SCREENS} screens wide and tall.`;
  const mine = resizedRects(data.rooms[id].rects, newW, newH);
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const w = worldOfRoomId(data, id);
  const hit = [...Object.keys(shipped || {}).filter(i => !data.rooms[i]), ...Object.keys(data.rooms)]
    .filter(o => worldOfRoomId(data, o) === w)
    .find(o => o !== id && rectsOf(o).some(r => mine.some(m => overlap(m, r))));
  return hit ? `That would overlap ${hit}.` : null;
}

// Resizes room `id` to newW x newH screens (changes `data`): its map grows or shrinks as in
// resizeMap; per-glyph settings, arrival spots and trap machines are remapped to the new map
// (see the header: survivors keep their own settings, what falls outside goes and is
// reported); art items are translated/re-anchored as in sceneryItemSpot and only ones with
// nothing left inside the new room go; and its doors follow the shared walls: a door whose
// wall is still there is kept (on a changed wall it starts again at the default place, its
// size and shutter kept, as when moving), a door whose wall is gone is dropped.
// `opts.sizeOf(it)` may give a drawing's natural size for the item visibility test.
// Returns { ok: false, why } or { ok: true, dropped, kept, cutOff, removedScenery,
//   droppedParams, droppedEntries, droppedTraps, movedItems, reanchoredItems, oldW, oldH }.
export function resizeRoom(data, shipped, id, newW, newH, opts = {}) {
  const why = resizeWhy(data, shipped, id, newW, newH);
  if (why) return { ok: false, why };
  const room = data.rooms[id], old = bboxOf(room.rects);
  const oldCols = room.map[0].length, oldRows = room.map.length;
  const newCols = newW * CW, newRows = newH * CH;
  const cutOff = cutOffContent(room.map, newCols, newRows);
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const mineDoor = d => d[0] === id || d[1] === id;
  const before = new Map((data.doors || []).filter(mineDoor).map(d => [d, JSON.stringify(wallBetween(rectsOf(d[0]), rectsOf(d[1])))]));
  room.rects = resizedRects(room.rects, newW, newH);
  const newMap = resizeMap(room.map, newCols, newRows);
  const paramsRemap = (room.params && typeof room.params === 'object' && !Array.isArray(room.params))
    ? remapParams(room.map, newMap, room.params) : { params: room.params, dropped: {} };
  if (room.params && typeof room.params === 'object' && !Array.isArray(room.params)) room.params = paramsRemap.params;
  const foeParamsRemap = (room.foeParams && typeof room.foeParams === 'object' && !Array.isArray(room.foeParams))
    ? remapFoeParams(room.map, newMap, room.foeParams) : null; // before room.map is replaced (V2-content-1)
  room.map = newMap;
  const droppedParams = paramsRemap.dropped;
  if (foeParamsRemap) { if (Object.keys(foeParamsRemap.foeParams).length) room.foeParams = foeParamsRemap.foeParams; else delete room.foeParams; }
  const entriesPlan = pruneEntries(room.entries, newCols, newRows);
  if (entriesPlan.valid) { if (Object.keys(entriesPlan.entries).length) room.entries = entriesPlan.entries; else delete room.entries; }
  const trapsPlan = pruneTraps(room.traps, newCols, newRows);
  if (Array.isArray(room.traps)) { if (trapsPlan.traps.length) room.traps = trapsPlan.traps; else delete room.traps; }
  const removedScenery = pruneScenery(data.scenery && data.scenery[id], oldCols, oldRows, newCols, newRows, opts.sizeOf || null);
  const dropped = [], kept = [];
  data.doors = (data.doors || []).filter(d => {
    if (!mineDoor(d)) return true;
    const other = d[0] === id ? d[1] : d[0];
    if (worldOfRoomId(data, other) !== worldOfRoomId(data, id)) { dropped.push(other); return false; }
    const wall = wallBetween(rectsOf(d[0]), rectsOf(d[1]));
    if (!wall) { dropped.push(other); return false; }
    if (JSON.stringify(wall) !== before.get(d)) {
      const o = d[2] || {}, keep = {};
      if (o.size) keep.size = o.size;
      if (o.shutter) keep.shutter = o.shutter;
      d[2] = keep;
    }
    kept.push(other);
    return true;
  });
  return {
    ok: true, dropped, kept, cutOff, removedScenery,
    droppedParams, droppedFoeTunings: foeParamsRemap ? foeParamsRemap.dropped : {}, droppedEntries: entriesPlan.dropped, droppedTraps: trapsPlan.dropped,
    movedItems: removedScenery.moved || 0, reanchoredItems: removedScenery.reanchored || 0,
    oldW: old.w, oldH: old.h,
  };
}
