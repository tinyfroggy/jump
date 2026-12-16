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
import { CW, CH } from '../../js/works/world/layout.js';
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

// Block skins and pictures that would fall outside a cols x rows room (the editor asks before
// shrinking over them, and resizeRoom removes them).
export function outsideScenery(sc, cols, rows) {
  const out = { tiles: 0, items: 0 };
  if (!sc) return out;
  for (const k of Object.keys(sc.tiles || {})) { const m = /^(\d+),(\d+)$/.exec(k); if (m && (+m[1] >= cols || +m[2] >= rows)) out.tiles++; }
  for (const it of sc.items || []) if (it.x >= cols * TILE || it.y >= rows * TILE) out.items++;
  return out;
}

function pruneScenery(sc, cols, rows) {
  const out = { tiles: 0, items: 0 };
  if (!sc) return out;
  for (const k of Object.keys(sc.tiles || {})) { const m = /^(\d+),(\d+)$/.exec(k); if (m && (+m[1] >= cols || +m[2] >= rows)) { delete sc.tiles[k]; out.tiles++; } }
  const before = (sc.items || []).length;
  sc.items = (sc.items || []).filter(it => !(it.x >= cols * TILE || it.y >= rows * TILE));
  out.items = before - sc.items.length;
  return out;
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
// resizeMap, pictures and block skins in the cut-off part go, and its doors follow the shared
// walls: a door whose wall is still there is kept (on a changed wall it starts again at the
// default place, its size and shutter kept, as when moving), a door whose wall is gone is dropped.
// Returns { ok: false, why } or { ok: true, dropped, kept, cutOff, removedScenery, oldW, oldH }.
export function resizeRoom(data, shipped, id, newW, newH) {
  const why = resizeWhy(data, shipped, id, newW, newH);
  if (why) return { ok: false, why };
  const room = data.rooms[id], old = bboxOf(room.rects);
  const newCols = newW * CW, newRows = newH * CH;
  const cutOff = cutOffContent(room.map, newCols, newRows);
  const rectsOf = i => (data.rooms[i] ? data.rooms[i].rects : shipped[i]) || [];
  const mineDoor = d => d[0] === id || d[1] === id;
  const before = new Map((data.doors || []).filter(mineDoor).map(d => [d, JSON.stringify(wallBetween(rectsOf(d[0]), rectsOf(d[1])))]));
  room.rects = resizedRects(room.rects, newW, newH);
  room.map = resizeMap(room.map, newCols, newRows);
  const removedScenery = pruneScenery(data.scenery && data.scenery[id], newCols, newRows);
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
  return { ok: true, dropped, kept, cutOff, removedScenery, oldW: old.w, oldH: old.h };
}
