// The Unending Works: room metadata. Maps are generated (./room-maps.js, tools/works/author-works.mjs).
//
// params (per glyph, in reading order: row by row, left to right):
//   g: weapon id   m: module id   n: npc id   l: flag set by the lever   j / u: { to: room } for the
//   lift / arch hatch   i: lore id   S: sign ({ keys, pad } or text)
// cond: { H: flag that opens the room's shutter tiles, ':': flag that lowers its ladder rungs }
// boss: 'counterweight' | 'registrar' | 'clerk' | 'weighmaster' | 'matron' | 'abbess' | 'scrivener' (room is an arena: G tiles close while the fight runs)
// traps: trap machines of the room's own (./traps.js), a new room's own list from custom.js (rooms[id].traps)
// entries: explicit respawn cell [col, row] for a door key (feet stand in that cell)
import { MAPS, DOORS, DOOR_GEOM, DOOR_TABLE } from './room-maps.js';
import { DISTRICTS } from './world/layout.js';
import { CUSTOM, customRoomIds, worldOf, customWorlds, MAIN_WORLD, GAME_BOSSES } from './custom/custom.js';

const k = (keys, pad) => ({ keys, pad });

const META = {
  A1: { name: 'Wake Cradle', params: { i: ['gate'], S: [
    k('A / D to move, SPACE to jump, SPACE again in the air to jump twice', 'Left stick to move, A to jump, A again in the air to jump twice'),
    k('SHIFT: sword dash toward the mouse. Strike down onto a foe or spikes to bounce', 'LT: sword dash toward the right stick. Strike down onto a foe or spikes to bounce'),
  ] } },
  A2: { name: 'Sorting Floor', cond: { ':': 'ladder:A2' }, params: { i: ['sorting'] } },
  A3: { name: 'Split Shaft' },
  A4: { name: "Keeper's Alcove", params: { n: ['keeper'] } },
  A5: { name: 'Proving Lane', params: { g: ['pistol'], S: [
    k('The PISTOL kicks you away from your aim. Aim at the floor and click mid-jump to climb', 'The PISTOL kicks you away from your aim. Aim at the floor and pull RT mid-jump to climb'),
  ] } },
  A6: { name: 'Hopper Gallery', params: { m: ['ring'] } },
  A7: { name: 'Freight Lift', params: { j: [{ to: 'C7' }] } },
  A8: { name: 'Sealed Bin', params: { g: ['sniper'], m: ['sense'] } },
  B1: { name: 'Overlook Spine', cond: { H: 'shutter:B1' } },
  B2: { name: 'Long Gallery' },
  B3: { name: 'Repair Bay', params: { g: ['machinegun'], m: ['gunjam'], u: [{ to: 'C3' }] } },
  B4: { name: 'Vertebral Lift', params: { n: ['attendant'], i: ['spine'] } },
  B5: { name: 'Chute Sluice', entries: { A2: [18, 114] }, params: { l: ['ladder:A2'] } },
  B6: { name: 'Counterweight Pit', boss: 'counterweight', params: { g: ['rpg'] } },
  B7: { name: 'Gear Teeth', params: { m: ['edge'] } },
  B8: { name: 'Shutter Works', cond: { H: 'shutter:B1' }, params: { l: ['shutter:B1'] } },
  C1: { name: 'Rail Window', cond: { ':': 'ladder:C1' } },
  C2: { name: "Technician's Post", cond: { H: 'shutter:C2' }, params: { n: ['technician'] } },
  C3: { name: 'Hook Cradle', params: { u: [{ to: 'B3' }], S: [
    k('The way on is over the pit, to the left. Jump toward a stone ring, RIGHT CLICK to latch, let go at the top of the swing',
      'The way on is over the pit, to the left. Jump toward a stone ring, B to latch, let go at the top of the swing'),
  ] } },
  C4: { name: 'Hanging Rail', params: { m: ['plate'], l: ['ladder:C1'] } },
  C5: { name: 'Ledger Stacks', entries: { C4: [13, 14] }, params: { i: ['registry'] } },
  C6: { name: 'Conduit Throat', params: { n: ['conduit'], m: ['haste'] } },
  C7: { name: 'Archive Gate', cond: { H: 'shutter:C2' }, params: { l: ['lift:C7', 'shutter:C2'], j: [{ to: 'A7' }] } },
  C8: { name: 'Registrar Hall', boss: 'registrar', entries: { C7: [4, 15] } },
  C9: { name: "Clerk's Office", boss: 'clerk', entries: { C6: [2, 23] }, params: { i: ['clerk'] } },
  A13: { name: 'Weighing Hall', boss: 'weighmaster', entries: { A7: [2, 9] } },
  B13: { name: 'Mending Loft', boss: 'matron', entries: { B3: [2, 15] } },
  C13: { name: 'Bell Chapel', boss: 'abbess', entries: { B1: [27, 13] } },
  B14: { name: 'Tolling Walk', entries: { B1: [2, 4], B15: [87, 11] } },
  B15: { name: 'Scriptorium', boss: 'scrivener', entries: { B14: [2, 11] } },
};

// The room editor's additions (./custom.js): new rooms, and new params for repainted shipped rooms.
for (const id of customRoomIds()) if (!META[id]) {
  const c = (CUSTOM.rooms && CUSTOM.rooms[id]) || {};
  META[id] = { name: c.name || id, custom: true, ...(c.params ? { params: c.params } : {}), ...(c.entries ? { entries: c.entries } : {}), ...(c.cond ? { cond: c.cond } : {}),
    ...(Array.isArray(c.traps) && c.traps.length ? { traps: c.traps } : {}),
    ...(GAME_BOSSES.includes(c.boss) ? { boss: c.boss } : {}) };
}
for (const [id, o] of Object.entries(CUSTOM.overrides && typeof CUSTOM.overrides === 'object' ? CUSTOM.overrides : {})) if (META[id] && o && o.params) META[id] = { ...META[id], params: o.params };

// The save flag set when a room's boss is beaten. A shipped room keeps the old 'boss:<name>'; a new
// room holding a game boss gets its own 'boss:<name>@<room>', so the two never stand in for each other.
export const bossFlag = (id, def) => (def && def.boss ? (def.custom ? `boss:${def.boss}@${id}` : `boss:${def.boss}`) : null);

export const ROOMS = {};
for (const [id, m] of Object.entries(META)) {
  const d = DISTRICTS[id[0]];
  ROOMS[id] = { ...m, district: id[0], zone: d.name, zoneId: d.zone, map: MAPS[id], world: worldOf(id) };
}
export { DOORS, DOOR_GEOM, DOOR_TABLE };
export const START_ROOM = 'A1';
export const ROOM_ORDER = Object.keys(META);

// The maps: The Unending Works ('main') and the editors' separate maps (js/works/custom/custom.js), each
// with its start room and its rooms. A run plays one map; its rooms are the only ones it can save.
export const WORLDS = { [MAIN_WORLD]: { id: MAIN_WORLD, name: 'The Unending Works', start: START_ROOM, rooms: ROOM_ORDER.filter(id => worldOf(id) === MAIN_WORLD) } };
for (const w of customWorlds()) if (Object.hasOwn(ROOMS, w.start)) WORLDS[w.id] = { ...w, rooms: ROOM_ORDER.filter(id => worldOf(id) === w.id) };
export const worldIdOf = w => (Object.hasOwn(WORLDS, w) ? w : MAIN_WORLD);

// Rooms with a rest (an 'r' in the map). Read from the maps so authoring can never desync.
export const REST_ROOMS = ROOM_ORDER.filter(id => MAPS[id] && MAPS[id].some(l => l.includes('r')));
