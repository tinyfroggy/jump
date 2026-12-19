// The two playability rules `npm run check` refuses on but the editors' quality
// rules used to miss (V5-coverage-3), judged for editor-made rooms with the SAME
// code the check runs, on the room as the author builds it:
//   - reach (tests/works/world/reach.test.mjs (b)): from every way in (each door,
//     the wake spot P of a separate map's start room, lift/hatch arrivals) the
//     hero must be able to leave again, and no reachable spot may be a pocket
//     with no way back out. Judged sword-only/comfortable via reach.leaveCheck —
//     exactly the Room editor's way-back check (editor/rooms/way-back.js) and
//     the weakest row of (b); pockets and no-way-outs only shrink with more gear
//     or the advanced tier, so this row's verdict is (b)'s verdict.
//   - entry fairness (tests/works/world/entry-fairness.test.mjs): an idle hero
//     who just arrived (door, rest lamp, wake spot, lift/hatch) takes no damage
//     for 2.0 s, simulated step for step the way that test does it.
// The map author runs this only under --check/--strict, as a child process
// (share-rules-run.mjs from author-works.mjs), so a plain save never pays for
// the headless capture and the builder never imports room-maps.js; sharing
// (merge --strict, the dev server's check, hence Share export) refuses what
// it finds (LEAD-2).
// Node-only by construction (the headless harness + reach capture); in the
// browser the Room checklist's way-back step already warns about pockets, and
// Share without a dev server falls back to the grid rules in share.js.
import { makeSim, TILE } from './headless.mjs';
import * as reach from './reach.mjs';
import { ROOMS, DOOR_TABLE } from '../../js/works/rooms.js';
import { RECTS } from '../../js/works/world/layout.js';
import { CUSTOM, customRoomIds, worldOf, MAIN_WORLD } from '../../js/works/custom/custom.js';

const works = await import('../../js/works/run.js');

let seq = 0;
let reachReady = false;
const STEPS = 240; // 2.0 s at STEP = 1/120 (js/config.js), as entry-fairness.test.mjs
// The shipped shutter flags the fairness test grants (its rooms' shutter doors
// behave as in the test); an editor shutter door's own flag joins them per room.
const SHUTTER_FLAGS = ['shutter:B1', 'shutter:C2'];

// Whether the game wakes a player at this room's P (reach.mjs wakesAtP): the main
// map's start room, or a separate map's start room once there is somewhere to get
// to (another room on that map, or a Goal). A one-room map with neither is not
// judged from P, exactly as the reach test leaves it.
function wakesAtP(id, lines) {
  if (!lines.join('').includes('P')) return false;
  if (id === 'A1') return true;
  const def = (CUSTOM.rooms || {})[id];
  if (!def || def.start !== true || worldOf(id) === MAIN_WORLD) return false;
  const world = worldOf(id);
  const siblings = customRoomIds().filter(r => worldOf(r) === world).length;
  return siblings > 1 || lines.join('').includes('F');
}

const defOf = id => (CUSTOM.rooms && CUSTOM.rooms[id]) || ROOMS[id] || {};

// Judge one built editor room (author lines, doors already carved). Returns plain
// warning strings naming the room; the author promotes them under --strict.
export function playabilityWarningsForRoom({ id, lines, doors = [] }) {
  const warnings = [];
  if (!lines || !lines.length) return warnings;
  const syn = `ZSR${++seq}`;
  const fakeDoors = doors.map((d, i) => ({ side: d.side, wall: d.wall, a: d.a, b: d.b, shutter: !!d.shutter, deep: !!d.deep, to: `${syn}-door-${i}` }));
  ROOMS[syn] = { ...defOf(id), name: syn, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: lines };
  DOOR_TABLE[syn] = fakeDoors;
  RECTS[syn] = [[0, 0, Math.ceil(lines[0].length / 30), Math.ceil(lines.length / 17)]];
  // A stub room beyond each fake door (the same painted room, dooring back here): an idle
  // arrival that falls back out through its door crosses into it instead of throwing on an
  // unregistered id, so the fairness sim ends with the plain bounce verdict naming the
  // user's room and door — never a synthetic judge id (V7-content-3).
  const stubs = fakeDoors.map(d => d.to);
  for (const stub of stubs) {
    ROOMS[stub] = { ...defOf(id), name: stub, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: lines, boss: undefined, cond: {} };
    DOOR_TABLE[stub] = [{ ...fakeDoors.find(d => d.to === stub), to: syn }];
    RECTS[stub] = RECTS[syn];
  }
  try {
    // --- reach: no way out, no pocket (sword row of reach.test (b)) ---
    const glyphs = lines.join('');
    const entrances = [
      ...fakeDoors.map((d, i) => ({ from: d.to, label: `the door from ${doors[i].to}` })),
      ...(wakesAtP(id, lines) ? [{ from: 'P', label: 'waking at the start spot' }] : []),
      ...(glyphs.includes('j') ? [{ from: 'lift', label: 'the lift' }] : []),
      ...(glyphs.includes('u') ? [{ from: 'hatch', label: 'the hatch' }] : []),
    ];
    // Reach and entry fairness both report a missing arrival spot for the same entrance
    // ("no spot to arrive on…" / "no arrival spot…"): one fault, reported once (V8-RM-3).
    const noArrivalSeen = new Set();
    const pushNoArrival = (key, msg) => { if (noArrivalSeen.has(key)) return; noArrivalSeen.add(key); warnings.push(msg); };
    for (const { from, label } of entrances) {
      const r = reach.leaveCheck(syn, from, [], false);
      if (!r.ok) {
        if (r.why === 'no entry spot') pushNoArrival(from, `${id}: no spot to arrive on from ${label} — clear the doorway so the hero lands inside the room`);
        else warnings.push(`${id}: no way out — from ${label} there is no door or Goal you can reach${r.why ? ` (${r.why})` : ''}; carve a way out or open the rock`);
      } else if (r.pockets && r.pockets.length) {
        const [c, row] = r.pockets[0];
        warnings.push(`${id}: a trap with no way back — from ${label} the hero can reach ${c},${row} but never climb out; add steps or platforms there, or fill the pit`);
      }
    }
    // --- entry fairness: idle arrival hurt inside 2.0 s (entry-fairness.test) ---
    const info = works.parseRoom(syn);
    const flags = [...SHUTTER_FLAGS, ...((info.def && info.def.cond && info.def.cond.H) ? [info.def.cond.H] : [])];
    const grant = { flags };
    const arrivals = [];
    for (let i = 0; i < fakeDoors.length; i++) {
      const d = doors[i];
      arrivals.push({ how: `the door from ${d.to}`, doorFrom: fakeDoors[i].to, pt: works.entrySpawn(info, fakeDoors[i].to), grace: true });
    }
    for (const e of info.ents.filter(x => x.type === 'rest'))
      arrivals.push({ how: 'the rest lamp', pt: { x: e.x, bottom: e.bottom }, grace: true });
    if (info.spawn) arrivals.push({ how: 'waking at the start spot', pt: info.spawn, grace: false });
    for (const e of info.ents.filter(x => x.type === 'lift' || x.type === 'hatch'))
      arrivals.push({ how: `${e.type} from ${e.to}`, pt: { x: e.x, bottom: e.bottom }, grace: false });
    for (const a of arrivals) {
      if (!a.pt) {
        const key = a.doorFrom || (a.how === 'waking at the start spot' ? 'P' : a.how.startsWith('the lift from') ? 'lift' : a.how.startsWith('the hatch from') ? 'hatch' : a.how);
        pushNoArrival(key, `${id}: no arrival spot from ${a.how} — clear the doorway so the hero lands inside the room`);
        continue;
      }
      const s = makeSim('flat');
      works.startWorks(s.world, 'new', { skipScene: true });
      works.devEnterRoom(s.world, syn, null, grant);
      if (a.doorFrom) works.devEnterRoom(s.world, syn, a.doorFrom, grant);
      else { s.place(a.pt.x, a.pt.bottom); s.p.grounded = false; }
      s.world.works.dev = false;
      s.run = s.world.works;
      if (a.grace) s.p.iframeT = Math.max(s.p.iframeT || 0, works.HEALTH.entryIframes);
      const hp0 = s.run.hp;
      let leftRoom = false;
      for (let i = 0; i < STEPS; i++) {
        s.step(1);
        if (s.run.hp < hp0) break;
        if (s.run.roomId !== syn) { leftRoom = true; break; }
      }
      if (leftRoom)
        warnings.push(`${id}: coming in by ${a.how} bounces the hero straight back out — clear the arrival so they land inside the room`);
      else if (s.run.hp < hp0)
        warnings.push(`${id}: unfair arrival — coming in by ${a.how} the hero is hurt within 2 seconds standing still (at tile ${Math.floor(a.pt.x / TILE)},${Math.floor((a.pt.bottom - 1) / TILE)}); move the enemy there away from where you arrive`);
    }
  } finally {
    delete ROOMS[syn]; delete DOOR_TABLE[syn]; delete RECTS[syn];
    for (const stub of stubs) { delete ROOMS[stub]; delete DOOR_TABLE[stub]; delete RECTS[stub]; reach.forgetRoom(stub); }
    reach.forgetRoom(syn);
  }
  return warnings;
}

// Every editor-made room in `rooms` ([{ id, lines, doors }]): pocket/no-way-out
// and unfair-arrival warnings. Empty when nothing is judged or all is fair.
export function playabilityWarnings(rooms) {
  if (!rooms || !rooms.length) return [];
  if (!reachReady) { reach.init(() => {}, { swordOnly: true }); reachReady = true; }
  const warnings = [];
  for (const room of rooms) {
    try {
      warnings.push(...playabilityWarningsForRoom(room));
    } catch (e) {
      // A room the simulator itself cannot judge must not pass strict silently:
      // name it, so the sharing refusal is plain and fixable in the editor. Synthetic
      // judge ids (the ZSR rooms above) never reach the person: say where, plainly.
      const detail = String((e && e.message) || e).replace(/ZSR[\w-]*/g, 'the room beyond the door');
      warnings.push(`${room.id}: this room could not be checked for traps or unfair arrivals (${detail})`);
    }
  }
  return warnings;
}
