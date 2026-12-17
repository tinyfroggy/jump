// Duplicating a whole room (Room editor › Duplicate room…): a deep copy of a new room — its
// map, sign texts and piece settings, traps and art layers — under a fresh id at a chosen
// spot, with no doors (the Rooms checklist then prompts to link it). Pure data, no page
// needed, so the tests run it in node like room-move.js / room-resize.js.
import { worldOfRoomId } from './room-move.js';

const clone = v => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// The next free room id in district `d` (first letter of `fromId` by default), or null.
export function nextRoomId(data, district) {
  const d = district || 'A';
  for (let n = 1; n < 100; n++) {
    const id = `${d}${n}`;
    const taken = ['rooms', 'overrides', 'scenery'].some(s => isObj(data && data[s]) && Object.hasOwn(data[s], id));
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
  for (const section of ['rooms', 'overrides', 'scenery'])
    if (isObj(data[section]) && Object.hasOwn(data[section], newId)) return { ok: false, why: `${newId} is already used by another room.` };
  const rects = src.rects || [];
  const x0 = Math.min(...rects.map(r => r[0])), y0 = Math.min(...rects.map(r => r[1]));
  const w = Math.max(...rects.map(r => r[0] + r[2])) - x0, h = Math.max(...rects.map(r => r[1] + r[3])) - y0;
  const srcWorld = worldOfRoomId(data, srcId);
  const targetWorld = world && world !== 'main' ? world : (world === 'main' ? 'main' : srcWorld);
  const room = clone(src);
  room.rects = [[x, y, w, h]];
  if (name != null) room.name = name;
  else if (room.name) room.name = `${room.name} copy`;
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
