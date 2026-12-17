// The Unending Works: door-and-lock progress logic for the Progress editor page
// (editor/progress/). Pure and light: no run.js, no physics, no DOM, so node tests
// and the browser editor share this one module.
//
// What it models is the game's own gate rules, taken from the code that enforces them:
//   - doors and their paired openings: DOOR_TABLE (js/works/room-maps.js, built by
//     tools/works/author-works.mjs), including shutter doors (`shutter: true`);
//   - a shutter door opens when its flag (`cond.H` of either room) is set: liveMap in
//     js/works/run.js, and the lever that sets it (a 'l' glyph, params.l);
//   - the lift (A7<->C7) runs only with the 'lift:C7' flag (run.js interact, and
//     tools/works/reach.mjs worldReach); the arch hatch (B3<->C3) needs nothing;
//   - reaching a boss room grants `boss:<name>` (reach.mjs worldReach) and opens the
//     way on; a gun pickup in a boss room is locked until then (run.js afterStep),
//     as are a trial room's gun/module until `trial:<room>` (TRIALS in run.js, A8);
//   - levers set their flag when their room is reached (reach.mjs worldReach pulls a
//     lever whose cell is reached; here a reached room's levers are pulled).
//
// Item gates on single directed doors come from the physics analyzer's named bypasses
// (tools/works/reach.mjs tableD, comfortable tier): sword, pistol and all-guns FAIL and
// only +hook passes for C3->C4, A2->B5 (without the B5 ladder lever), C1->C4 (without
// the C4 ladder lever) and reaching the A8 sniper pickup from the A6 entrance. The same
// sweep (leaveCheck, comfortable) shows crossing C6 to a different exit needs the hook,
// while going back out the door you entered by is sword-easy: those three gates carry
// `backOut: true`, and analyze() tracks which door each room was entered by. Every other shipped door exit is
// sword-easy comfortably, so no other door item gates are claimed. Guns gate no doors
// in this model: they help with jumps, which this page does not check.
//
// This is a door-level model on purpose. It does not check jumps or climbs inside a
// room; the reach tool (tools/works/reach.mjs) and Play-test do that.
import { ROOMS, DOOR_TABLE, START_ROOM, WORLDS, bossFlag } from '../rooms.js';
import { RECTS } from './layout.js';
import { MODULES } from '../abilities/modules.js';

export const GUN_LABELS = { pistol: 'Pistol', machinegun: 'Machine gun', rpg: 'RPG', sniper: 'Sniper' };
export const HOOK_LABEL = 'The hook';
// The flag the lift needs, hard-coded in run.js and reach.mjs alike.
export const LIFT_FLAG = 'lift:C7';
// Trial rooms (TRIALS in js/works/run.js): their gun/module appear after the trial.
export const TRIAL_ROOMS = new Set(['A8']);

// Directed door gates: `${from}>${to}` needs any one of these { item } / { flag }.
// Sources: reach.mjs tableD bypasses + leaveCheck (comfortable), run.js cond levers.
export const DOOR_NEEDS = {
  'C3>C4': [{ item: 'hook' }],
  'A2>B5': [{ item: 'hook' }, { flag: 'ladder:A2' }],
  'C1>C4': [{ item: 'hook' }, { flag: 'ladder:C1' }],
  // backOut: the need is waived when heading straight back out the door this room was
  // entered by (C6 physics, leaveCheck). Crossing C6 to a different exit still needs it.
  'C6>C5': [{ item: 'hook', backOut: true }],
  'C6>C7': [{ item: 'hook', backOut: true }],
  'C6>C9': [{ item: 'hook', backOut: true }],
};
// Pickups that additionally need an item to reach inside their room (any entry).
export const PICKUP_NEEDS = {
  'A8:gun:sniper': 'hook',
  'A8:module:sense': 'hook',
};

const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const itemLabel = id => id === 'hook' ? HOOK_LABEL : GUN_LABELS[id] || (MODULES[id] && MODULES[id].name) || cap(String(id || ''));

// --- world building (same glyph scan as parseRoom in run.js / spoiler-map.mjs) ----------
// One map at a time (RDA-7): `world` is the map id ('main' for The Unending Works, or a
// separate map of your own); only that map's rooms are in the model, its start room is the
// walk's start (A1 for the Works, the map's start room for a separate map), and its finish
// is the Registrar room for the Works or the room holding a Goal tile (F) for a separate
// map. Rooms of other maps used to be mixed into the main graph and reported unreachable.
export function worldFromGame({ rooms = ROOMS, doorTable = DOOR_TABLE, rects = RECTS, world: worldId = 'main', start = null, finalRoom = null } = {}) {
  const inWorld = Object.entries(rooms).filter(([, def]) => def && def.map && (def.world || 'main') === worldId);
  const idsHere = new Set(inWorld.map(([id]) => id));
  // An explicit start counts only inside the requested map (V1-rooms-world-5): a start from
  // another map is not in this model at all, so the walk would reach nothing.
  const startId = start && idsHere.has(start) ? start
    : worldId !== 'main' && WORLDS[worldId] && idsHere.has(WORLDS[worldId].start) ? WORLDS[worldId].start
    : (inWorld.find(([, def]) => def.start === true) || [])[0]
    || (worldId === 'main' && rooms[START_ROOM] ? START_ROOM : (inWorld[0] || [])[0]);
  const world = { id: worldId, world: worldId, start: startId, finalRoom: null, rooms: {} };
  for (const [id, def] of inWorld) {
    const params = def.params || {}, used = {}, pickups = [], levers = [], links = [];
    const param = ch => { const k = (used[ch] = (used[ch] || 0) + 1) - 1; const list = params[ch]; return list ? list[k] : undefined; };
    const cols = def.map[0] ? def.map[0].length : 0;
    def.map.forEach((line, r) => [...line].forEach((ch, c) => {
      const at = { c, r, fx: cols ? (c + 0.5) / cols : 0.5, fy: def.map.length ? (r + 0.5) / def.map.length : 0.5 };
      if (ch === 'g') { const item = param('g'); pickups.push({ ...at, id: `gun:${item}`, kind: 'gun', item: item || null, label: itemLabel(item) }); }
      else if (ch === 'm') { const item = param('m'); pickups.push({ ...at, id: `module:${item}`, kind: 'module', item: item || null, label: itemLabel(item) }); }
      else if (ch === 'k') pickups.push({ ...at, id: 'hook', kind: 'hook', item: 'hook', label: HOOK_LABEL });
      else if (ch === 'o') pickups.push({ ...at, id: `vessel:${id}:${c},${r}`, kind: 'vessel', item: null, label: 'Heart piece (3 make a heart)' });
      else if (ch === 'l') { const flag = param('l'); if (flag) levers.push({ ...at, flag }); }
      else if (ch === 'j') { const to = (param('j') || {}).to; if (to) links.push({ to, kind: 'lift' }); }
      else if (ch === 'u') { const to = (param('u') || {}).to; if (to) links.push({ to, kind: 'hatch' }); }
    }));
    for (const pk of pickups) { const need = PICKUP_NEEDS[`${id}:${pk.id}`]; if (need) pk.needsItem = need; }
    for (const d of doorTable[id] || []) {
      const link = { to: d.to, kind: 'door', side: d.side, wall: d.wall, a: d.a, b: d.b };
      if (d.shutter) link.shutterFlag = (def.cond && def.cond.H) || (rooms[d.to] && rooms[d.to].cond && rooms[d.to].cond.H) || null;
      const needs = DOOR_NEEDS[`${id}>${d.to}`];
      if (needs) link.needsAny = needs.map(n => ({ ...n }));
      links.push(link);
    }
    world.rooms[id] = {
      id, name: def.name || id, district: id[0], custom: !!def.custom, world: def.world || 'main',
      rects: rects[id] || [], boss: def.boss || null, bossFlag: bossFlag(id, def), trial: TRIAL_ROOMS.has(id),
      cond: def.cond || {}, pickups, levers, links,
    };
    if (worldId === 'main' && def.boss === 'registrar' && !def.custom) world.finalRoom = id;
    // A separate map's finish is its Goal tile (F): the first room holding one (author order).
    if (worldId !== 'main' && !world.finalRoom && def.map.some(l => typeof l === 'string' && l.includes('F'))) world.finalRoom = id;
  }
  if (worldId === 'main' && !world.finalRoom && world.rooms.C8) world.finalRoom = 'C8';
  if (finalRoom && idsHere.has(finalRoom)) world.finalRoom = finalRoom;
  // No link leaves this map's model (a lift/hatch to another map is the author's error to
  // name; here it simply is not a way anywhere in this map).
  for (const room of Object.values(world.rooms)) room.links = room.links.filter(l => idsHere.has(l.to));
  return world;
}

// --- needs ------------------------------------------------------------------------------
export function leverForFlag(world, flag) {
  for (const room of Object.values(world.rooms)) { const lever = room.levers.find(l => l.flag === flag); if (lever) return { room: room.id, ...lever }; }
  return null;
}
export function flagNeedText(world, flag) {
  const lever = leverForFlag(world, flag);
  const where = lever ? ` in ${lever.room}` : '';
  if (flag && flag.startsWith('shutter:')) return `the shutter lever${where}`;
  if (flag && flag.startsWith('lift:')) return `the lift lever${where}`;
  if (flag && flag.startsWith('ladder:')) return `the ladder lever${where}`;
  return `a lever${where} (sets ${flag})`;
}
export function needText(world, need) {
  return need.item ? `the ${itemLabel(need.item).replace(/^The /, '').toLowerCase()}` : flagNeedText(world, need.flag);
}
// Plain words for one link: what opens it.
export function linkNeedText(world, fromId, link) {
  if (link.needsAny && link.needsAny.length) return `Needs ${link.needsAny.map(n => needText(world, n)).join(' or ')}${link.needsAny.some(n => n.backOut) ? ' (unless heading straight back out)' : ''}`;
  if (link.shutterFlag) return `Opens after ${flagNeedText(world, link.shutterFlag)}`;
  if (link.kind === 'lift') return `Lift needs ${flagNeedText(world, LIFT_FLAG)}`;
  if (link.kind === 'hatch') return 'Arch hatch (no key needed)';
  return 'Open door';
}
function needOk(need, items, flags, backOut = false) {
  if (backOut && need.backOut) return true;
  return need.item ? items.has(need.item) : flags.has(need.flag);
}
// `entrances`: room id -> the rooms it was entered from (door traversals the walk has made).
// A backOut need is met when `to` is one of `from`'s entrances.
const isBackOut = (entrances, from, to) => !!(entrances && entrances.get(from) && entrances.get(from).has(to));
function linkOk(link, items, flags, entrances, from, to) {
  const back = isBackOut(entrances, from, to);
  if (link.needsAny && link.needsAny.length && !link.needsAny.some(n => needOk(n, items, flags, back))) return false;
  if (link.shutterFlag && !flags.has(link.shutterFlag)) return false;
  if (link.kind === 'lift' && !flags.has(LIFT_FLAG)) return false;
  return true;
}
function linkMissing(link, items, flags, entrances, from, to) {
  const out = [];
  const back = isBackOut(entrances, from, to);
  if (link.needsAny && link.needsAny.length && !link.needsAny.some(n => needOk(n, items, flags, back))) out.push(...link.needsAny);
  if (link.shutterFlag && !flags.has(link.shutterFlag)) out.push({ flag: link.shutterFlag });
  if (link.kind === 'lift' && !flags.has(LIFT_FLAG)) out.push({ flag: LIFT_FLAG });
  return out;
}
function pickupLocked(room, pk, items, flags) {
  if (pk.needsItem && !items.has(pk.needsItem)) return `needs ${itemLabel(pk.needsItem).toLowerCase()}`;
  if (room.boss && pk.kind === 'gun' && !flags.has(room.bossFlag)) return 'locked until the boss is beaten';
  if (room.trial && (pk.kind === 'gun' || pk.kind === 'module') && !flags.has(`trial:${room.id}`)) return 'locked until the trial is cleared';
  return null;
}

// --- the fixpoint ------------------------------------------------------------------------
// items: the item ids the player has (fixed set), or, with collect, the starting set the
// walk grows by picking up everything it can reach. Flags (levers, bosses, trials) are
// granted by reaching rooms in both modes, as in reach.mjs worldReach.
export function analyze(world, { items = ['sword'], collect = false } = {}) {
  const owned = new Set(items);
  const flags = new Set(), seen = new Set(), picked = new Map();
  const entrances = new Map(); // room id -> rooms it was entered from (for backOut needs)
  const noteEntrance = (from, to) => {
    let set = entrances.get(to);
    if (!set) entrances.set(to, set = new Set());
    if (!set.has(from)) { set.add(from); return true; }
    return false;
  };
  if (world.rooms[world.start]) seen.add(world.start);
  let changed = true, guard = 0;
  while (changed && guard++ < 200) {
    changed = false;
    for (const id of [...seen]) {
      const room = world.rooms[id];
      if (!room) continue;
      const grant = f => { if (!flags.has(f)) { flags.add(f); changed = true; } };
      if (room.boss) grant(room.bossFlag);
      if (room.trial) grant(`trial:${room.id}`);
      for (const l of room.levers) grant(l.flag);
      for (const pk of room.pickups) {
        if (picked.has(pk.id) || pickupLocked(room, pk, owned, flags)) continue;
        picked.set(pk.id, id); changed = true;
        if (collect && pk.item && !owned.has(pk.item)) owned.add(pk.item);
      }
      for (const link of room.links) {
        if (!world.rooms[link.to] || !linkOk(link, owned, flags, entrances, id, link.to)) continue;
        // Traversing this link is an entrance to its room, even if the room was already
        // seen by another way: a new entrance can open that room's back-out exit.
        if (noteEntrance(id, link.to)) changed = true;
        if (!seen.has(link.to)) { seen.add(link.to); changed = true; }
      }
    }
  }
  const blockedDoors = [];
  for (const id of seen) {
    const room = world.rooms[id];
    if (!room) continue;
    for (const link of room.links) {
      if (!world.rooms[link.to] || linkOk(link, owned, flags, entrances, id, link.to)) continue;
      blockedDoors.push({ from: id, to: link.to, kind: link.kind, missing: linkMissing(link, owned, flags, entrances, id, link.to), text: linkNeedText(world, id, link) });
    }
  }
  return {
    rooms: seen, items: owned, flags, pickups: picked, blockedDoors, entrances,
    finishable: world.finalRoom ? seen.has(world.finalRoom) : null,
  };
}

// Walk from the start collecting every reachable item until nothing changes, then say
// plainly what is stuck and which items can never be picked up.
export function finishCheck(world) {
  const res = analyze(world, { items: ['sword'], collect: true });
  const allRooms = Object.keys(world.rooms);
  const unreachableRooms = allRooms.filter(id => !res.rooms.has(id));
  const unreachableItems = [];
  for (const room of Object.values(world.rooms)) for (const pk of room.pickups) {
    if (res.pickups.has(pk.id)) continue;
    const why = !res.rooms.has(room.id) ? 'its room cannot be reached'
      : pk.needsItem ? `${itemLabel(pk.needsItem).toLowerCase()} is needed to reach it` : 'locked';
    unreachableItems.push({ room: room.id, pickup: pk, label: pk.label, why });
  }
  const stuck = [];
  if (world.finalRoom && !res.rooms.has(world.finalRoom)) {
    const frontier = res.blockedDoors.filter(b => !res.rooms.has(b.to));
    const seenText = new Set();
    for (const b of frontier) {
      const itemNeed = b.missing.find(n => n.item);
      let text;
      if (itemNeed) text = `Nothing in reach gives ${needText(world, itemNeed)}, but the door ${b.from} → ${b.to} needs it`;
      else if (b.missing.length) text = `Nobody in reach pulls ${flagNeedText(world, b.missing[0].flag)}, but the door ${b.from} → ${b.to} needs it`;
      else text = `The door ${b.from} → ${b.to} is shut`;
      if (!seenText.has(text)) { seenText.add(text); stuck.push(text); }
    }
    if (!frontier.length) stuck.push(`No reachable door leads to ${world.finalRoom} (${world.rooms[world.finalRoom] ? world.rooms[world.finalRoom].name : ''}).`);
  }
  // Locked doors that still matter even when the end is reached (a side room or a
  // pickup is behind them): they name what is missing, e.g. the hook gates.
  const warnings = [];
  for (const b of res.blockedDoors) {
    const itemNeed = b.missing.find(n => n.item);
    warnings.push(itemNeed
      ? `The door ${b.from} → ${b.to} needs ${needText(world, itemNeed)}, but nothing in reach gives it`
      : `The door ${b.from} → ${b.to} needs ${b.missing.map(n => needText(world, n)).join(' or ')}`);
  }
  return {
    ...res, allRooms, unreachableRooms, unreachableItems, stuck, warnings,
    finishable: world.finalRoom ? res.rooms.has(world.finalRoom) : null,
  };
}
