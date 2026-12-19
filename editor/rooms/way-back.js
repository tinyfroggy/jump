// Is there a spot in this room the hero can reach and never leave? The same real-physics check
// the repo's reach test runs (tools/works/reach.mjs leaveCheck: sword and jumps, no gear), on
// the room as the build would make it. Pure: the worker (way-back-worker.js) and tests pass the
// game in.
import { carvedLines } from '../../js/works/world/door-carve.js';

let seq = 0;

// game  { reach, ROOMS, DOOR_TABLE, RECTS }, reach already init()-ed
// room  { map: painted rows, doorways: [{ side, wall, a, b, shutter, deep }], def: { boss, cond, params },
//         wakes: false when the game would not start a player at this room's P }
// -> { pockets: [[c, r]], entrances: how many ways in were judged, goal: a Goal counted as a way out }
export function roomWayBack({ reach, ROOMS, DOOR_TABLE, RECTS }, { map, doorways = [], def = {}, wakes = true }) {
  if (!map?.length) return { pockets: [], entrances: 0 };
  const id = `ZWB${++seq}`;
  const doors = doorways.map((d, i) => ({ side: d.side, wall: d.wall, a: d.a, b: d.b, shutter: !!d.shutter, deep: !!d.deep, to: `ZWB-door-${i}` }));
  const lines = carvedLines(map, doors);
  ROOMS[id] = { ...def, name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: lines };
  DOOR_TABLE[id] = doors;
  RECTS[id] = [[0, 0, Math.ceil(lines[0].length / 30), Math.ceil(lines.length / 17)]];
  try {
    // Ways in, the same the game's check judges: every door, the wake spot P when a player wakes
    // there, and lift or hatch arrivals. Only a player waking at P can leave by the Goal.
    const glyphs = lines.join(''), atP = wakes && glyphs.includes('P');
    const froms = [...doors.map(d => d.to), ...(atP ? ['P'] : []), ...(glyphs.includes('j') ? ['lift'] : []), ...(glyphs.includes('u') ? ['hatch'] : [])];
    const pockets = new Map();
    let entrances = 0;
    for (const from of froms) {
      const r = reach.leaveCheck(id, from, [], false);
      if (r.why || !r.entry) continue; // no spot to arrive on: nothing to judge from here
      entrances++;
      for (const p of r.pockets) pockets.set(`${p}`, p);
    }
    return { pockets: [...pockets.values()], entrances, goal: atP && glyphs.includes('F') };
  } finally {
    delete ROOMS[id]; delete DOOR_TABLE[id]; delete RECTS[id];
    reach.forgetRoom(id);
  }
}

// The game and the analyzer, loaded headless (tests/support/harness.mjs is the headless game).
export async function loadWayBackGame() {
  await import('../../tests/support/harness.mjs');
  const [{ ROOMS, DOOR_TABLE }, { RECTS }, reach] = await Promise.all([
    import('../../js/works/rooms.js'), import('../../js/works/world/layout.js'), import('../../tools/works/reach.mjs'),
  ]);
  reach.init(() => {}, { swordOnly: true });
  return { reach, ROOMS, DOOR_TABLE, RECTS };
}

// The editor's side: one worker, one question at a time, the newest waiting one kept.
// ask(room) -> the result, 'checking' (onResult is called when it is in), or null if the check
// cannot run here.
export function createWayBack(onResult, makeWorker = () => new Worker(new URL('./way-back-worker.js', import.meta.url), { type: 'module' })) {
  const done = new Map();
  let worker = null, broken = false, asking = null, next = null;
  const send = q => { asking = q; worker.postMessage({ room: q.room }); };
  const settle = result => {
    if (!asking) return;
    done.set(asking.key, result);
    if (done.size > 20) done.delete(done.keys().next().value);
    asking = null;
    if (next && !done.has(next.key)) send(next);
    next = null;
    onResult();
  };
  const fail = why => { broken = true; asking = next = null; console.warn(`way-back check unavailable: ${why}`); onResult(); };
  return {
    ask(room) {
      const key = JSON.stringify(room);
      if (done.has(key)) { next = null; return done.get(key); }
      if (broken) return null;
      if (!worker) {
        try {
          worker = makeWorker();
          worker.onmessage = e => {
            if (e.data.unavailable) return fail(e.data.unavailable);
            if (e.data.error) console.warn(`way-back check failed on this room: ${e.data.error}`);
            settle(e.data.result);
          };
          worker.onerror = e => fail(e.message || 'the worker did not start');
        } catch (e) { broken = true; return null; }
      }
      if (!asking) send({ key, room });
      else if (asking.key !== key) next = { key, room };
      else next = null;
      return 'checking';
    },
  };
}
