// Undo and redo only ever put one room back, but the other rooms may have changed since the step
// was taken: a new room sits where this one was, or a door now joins it to a room it is about to
// leave. Undo must never leave a map that cannot be saved (V6-rooms-1). Pure data, no page.
//   undoBlocked  why a step cannot be taken at all (it would put this room on top of another)
//   brokenDoors  this room's doors that no longer fit (remember them BEFORE the step)
//   fitDoors     after the step: the doors it broke are reset on their wall, or left out

import { roomsUnder, wallBetween, worldOfRoomId } from './room-move.js';
import { CELL_W, CELL_H, startAgain } from './door-drag.js';

const rectsOf = (data, shipped, id) => (data.rooms[id] ? data.rooms[id].rects : shipped[id]) || null;

// `parts` is the room as the step would leave it. Only a room the step would newly cover counts:
// an overlap that is already there is not this step's doing and never blocks it.
export function undoBlocked(data, shipped, id, parts, changed, redo = false) {
  if (!changed.includes('room') || !data.rooms[id] || !parts.room || !parts.room.rects) return null;
  const already = new Set(roomsUnder(data, shipped, id, data.rooms[id].rects));
  const hit = roomsUnder(data, shipped, id, parts.room.rects).find(o => !already.has(o));
  if (!hit) return null;
  const word = redo ? 'Redo' : 'Undo';
  return `Can't ${word.toLowerCase()} yet: it would put ${id} on top of ${hit}. Move or delete ${hit} first, then ${word} again.`;
}

// null when door [a, b, options] fits; 'wall' when the two rooms share no wall for it; 'spot'
// when they do but its screen or place along the wall is off it. The same limits the build
// uses (tools/works/author-works.mjs).
function doorFault(data, shipped, [a, b, o = {}]) {
  const ra = rectsOf(data, shipped, a), rb = rectsOf(data, shipped, b);
  if (!ra || !rb || worldOfRoomId(data, a) !== worldOfRoomId(data, b)) return 'wall';
  const w = wallBetween(ra, rb, o.orient);
  if (!w) return 'wall';
  const vert = w.orient === 'V', len = vert ? CELL_H : CELL_W;
  const size = o.size != null ? o.size : 4;
  const cell = o.cell != null ? o.cell : (vert ? w.cells.length - 1 : 0);
  const off = o.off != null ? o.off : (vert ? CELL_H - 5 : 13);
  return cell < 0 || cell >= w.cells.length || off < 1 || off > len - size - 1 ? 'spot' : null;
}

const touching = (data, id) => (data.doors || []).filter(d => d[0] === id || d[1] === id);

export function brokenDoors(data, shipped, id) {
  return new Set(touching(data, id).filter(d => doorFault(data, shipped, d)).map(d => JSON.stringify(d)));
}

// Changes data.doors. Returns { left: [rooms whose door to `id` went], reset: [rooms whose door
// went back to the usual place on the wall] }.
export function fitDoors(data, shipped, id, before) {
  const left = [], reset = [];
  data.doors = (data.doors || []).filter(d => {
    if (d[0] !== id && d[1] !== id) return true;
    const fault = doorFault(data, shipped, d);
    if (!fault || before.has(JSON.stringify(d))) return true;
    const other = d[0] === id ? d[1] : d[0];
    if (fault === 'wall') { left.push(other); return false; }
    // As a move does: the door starts again at the usual place, keeping its width and shutter.
    d[2] = startAgain(d[2], wallBetween(rectsOf(data, shipped, d[0]), rectsOf(data, shipped, d[1]), (d[2] || {}).orient).orient);
    reset.push(other);
    return true;
  });
  return { left, reset };
}

// One line for the toast after a step that had to adjust doors, or '' when it did not.
export function doorFitText({ left = [], reset = [] } = {}, redo = false) {
  const bits = [
    left.length ? `the door to ${left.join(', ')} was left out (the rooms no longer touch there)` : '',
    reset.length ? `the door to ${reset.join(', ')} moved to the usual place on the wall` : '',
  ].filter(Boolean);
  if (!bits.length) return '';
  return `${redo ? 'Redone' : 'Undone'}; ${bits.join('; ')}. ${redo ? 'Undo' : 'Redo'} brings it back.`;
}
