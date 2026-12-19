// Duplicating a whole room (Room editor › Duplicate room…): a deep copy of a new room — its
// map, sign texts and piece settings, traps and art layers — under a fresh id at a chosen
// spot, with no doors (the Rooms checklist then prompts to link it), keeping the source's
// rect shape and without start-room glyphs (P, and F on the main map) the copy must not carry.
// Pure data, no page needed, so the tests run it in node like room-move.js / room-resize.js.
import { worldOfRoomId, shiftedRects } from './room-move.js';
import { RECTS } from '../../js/works/world/layout.js';
import { freeCopyName } from '../shared/foe-core.js'; // the one first-free copy-name rule (V6-content-3)

// The first free display name for a copy of a room called `base`: "Base copy",
// "Base copy 2", … (the shared foe rule), so duplicating the same room twice never
// leaves two rooms sharing one name by default (V6-content-3).
export function roomCopyName(data, base) {
  const taken = Object.values((data && data.rooms) || {}).map(r => r && r.name);
  return freeCopyName(base, taken);
}

const clone = v => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// The next free room id in district `d` (first letter of `fromId` by default), or null.
export function nextRoomId(data, district) {
  const d = district || 'A';
  for (let n = 1; n < 100; n++) {
    const id = `${d}${n}`;
    // Shipped ids (RECTS) are taken even though they appear in no editor-data section
    // (V1-rooms-world-1: nextRoomId used to offer A1 first on empty data).
    const taken = Object.hasOwn(RECTS, id) || ['rooms', 'overrides', 'scenery'].some(s => isObj(data && data[s]) && Object.hasOwn(data[s], id));
    if (!taken) return id;
  }
  return null;
}

// Deep-copies room `srcId` in `data` to `newId` at world cell (x, y) on map `world` (default:
// the source room's map), changing `data`. The copy keeps the source's size; it is never a
// start room and carries no arrival spots (entries name the rooms around the original) and,
// when it lands on a different map, no lift/hatch/lever settings (they name rooms of the old
// map). Doors are never copied. Returns { ok: true, id, room, scenery } or { ok: false, why }.
export function duplicateRoomData(data, srcId, newId, { x = 0, y = 0, world = null, name = null } = {}) {
  const src = data && data.rooms && data.rooms[srcId];
  if (!src) return { ok: false, why: 'Only your new rooms can be duplicated.' };
  if (!/^[ABC][0-9]{1,2}$/.test(newId || '')) return { ok: false, why: 'A room id is a letter A, B or C and a number, like A9.' };
  if (newId === srcId) return { ok: false, why: 'Pick a different id for the copy.' };
  if (Object.hasOwn(RECTS, newId)) return { ok: false, why: `${newId} is already used by a room in the game.` };
  for (const section of ['rooms', 'overrides', 'scenery'])
    if (isObj(data[section]) && Object.hasOwn(data[section], newId)) return { ok: false, why: `${newId} is already used by another room.` };
  const srcWorld = worldOfRoomId(data, srcId);
  const targetWorld = world && world !== 'main' ? world : (world === 'main' ? 'main' : srcWorld);
  const room = clone(src);
  // Keep the source's shape (V1-rooms-world-4): an L-shaped room's copy stays L-shaped,
  // shifted whole to the new spot, instead of filling its bounding box.
  room.rects = Array.isArray(src.rects) && src.rects.length ? shiftedRects(src.rects, x, y) : [[x, y, 1, 1]];
  // The copy is never a start room, so it must not carry start-room glyphs (V1-rooms-world-2):
  // a P copied from a start room made every save fail (`P belongs only in A1 or a start room`),
  // and an F copied into the main map is refused there too. Both were air with something under
  // them, so they become plain air.
  if (Array.isArray(room.map)) room.map = room.map.map(l => (typeof l === 'string' ? l.replaceAll('P', '.') : l));
  if (targetWorld === 'main' && Array.isArray(room.map)) room.map = room.map.map(l => (typeof l === 'string' ? l.replaceAll('F', '.') : l));
  if (name != null) room.name = name;
  else if (room.name) room.name = roomCopyName(data, room.name);
  delete room.start;
  delete room.worldName; // the copy never carries the map's start-room name
  delete room.entries; // arrival spots belong to the rooms around the original
  if (targetWorld !== srcWorld) {
    for (const g of ['j', 'u', 'l']) if (room.params) delete room.params[g]; // lifts/hatches/levers name rooms of the old map
  }
  if (targetWorld === 'main') delete room.world; else room.world = targetWorld;
  data.rooms[newId] = room;
  let scenery = null;
  if (isObj(data.scenery) && isObj(data.scenery[srcId])) {
    scenery = clone(data.scenery[srcId]);
    data.scenery[newId] = scenery;
  }
  return { ok: true, id: newId, room, scenery };
}
