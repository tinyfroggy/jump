// Builds The Unending Works' room maps: runs the district authoring files, carves every door at
// the shared wall of its two rooms (same world rows/cols on both sides), validates the geometry
// and writes js/works/room-maps.js (generated; do not edit by hand).
//
//   node tools/works/author-works.mjs            write the module
//   node tools/works/author-works.mjs A3 B5      also print those rooms with row/column numbers
//   node tools/works/author-works.mjs --check    validate only (the editors' Validate button)
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { R, CW, CH } from './world.mjs';
import { RECTS, SOLID_TILE_SET } from '../../js/works/world/layout.js';
import { carveDoor } from '../../js/works/world/door-carve.js';
import './rooms-a.mjs';
import './rooms-b.mjs';
import './rooms-c.mjs';
import { ADDED } from './foes-added.mjs';
import { stampVessels } from './secrets.mjs';
import { CUSTOM, worldOf, MAIN_WORLD, customRoomIds } from '../../js/works/custom/custom.js';
import { editorCarves, uncarve, differingRooms } from './shipped-maps.mjs';
import { buildCustomRooms, customDoors, applyOverrides, checkArt, checkAirBodies, checkGroundBodies, checkFoeSpots, checkSigns, checkDoorLandings, checkHearts, checkClosers } from './custom-apply.mjs';

const CHECK = process.argv.includes('--check'); // validate only: do not write the module
// --strict promotes quality warnings (unsealed gates, boxed foes, over-cap health,
// deep-door pockets, trap pockets and unfair arrivals…) to errors: used by `npm run check`'s author step and the merge
// tool's validation copy. Everywhere else (editor saves, live checks, server-start
// work reload) warnings print and the build proceeds — a design-quality rule must
// never refuse a save or make editors open on shipped data instead of the person's
// work (LEAD-2). Hard rules (the game cannot be built or played correctly without
// them) stay errors in every mode.
const STRICT = process.argv.includes('--strict');
// Time budget for the playability simulation child (below, --check/--strict only): under the
// dev server's 150 s builder cap, so a stopped builder never leaves it running (V7-persistence-5).
const SHARE_CHECK_TIMEOUT_MS = 120000;
// Unknown flags are a usage error before anything is built or written — a
// typo beside --check used to run the check (or, without it, write the maps)
// and exit 0 (D6-3). Positional room names are validated below.
for (const a of process.argv.slice(2)) {
  if (a === '--check' || a === '--strict' || !a.startsWith('-')) continue;
  console.error(`author-works: unknown option "${a}" (usage: author-works [--check] [--strict] [room ...])`);
  process.exit(2);
}

// An unexpected throw below is one clean named line, not a stack trace with absolute paths
// (the dev server also strips paths from whatever reaches the editor).
process.on('uncaughtException', e => { console.error((e && e.message) || String(e)); process.exit(1); });

// [roomA, roomB, opts]. opts.cell: which overlapping cell along the shared wall (default: L/R the
// lowest, T/B the first); opts.off: tile offset of the opening inside that cell (L/R: top row of
// the opening, default CH - 5; T/B: first column, default 13); opts.size (default 4);
// opts.shutter: put shutter tiles 'H' in the opening on both sides (flag named in the room defs).
// opts.orient: 'V' or 'H', when the two rooms share both a side wall and a floor/ceiling (default:
// the first found).
export const DOOR_SPECS = [
  ['A1', 'A2'], ['A2', 'A3'], ['A3', 'A4'], ['A4', 'A7'], ['A3', 'A5'], ['A5', 'A7'],
  ['A2', 'A6'], ['A6', 'A5'], ['A6', 'A8'], ['A4', 'C1'], ['A7', 'B1'], ['A2', 'B5'],
  ['B1', 'B2'], ['B2', 'B4'], ['B2', 'B3'], ['B3', 'B4'], ['B4', 'B6'], ['B4', 'B7'], ['B4', 'B5'],
  ['B7', 'B8'], ['B5', 'B8'], ['B8', 'B1', { shutter: true }], ['B8', 'C5'],
  ['C1', 'C2'], ['C2', 'C3'], ['C3', 'C4'], ['C4', 'C5'], ['C5', 'C7'], ['C7', 'C8'], ['C5', 'C6'],
  ['C6', 'C7'], ['C1', 'C4'], ['C2', 'C7', { shutter: true }], ['C6', 'C9'],
  ['A7', 'A13'],
  ['B3', 'B13'],
  ['B1', 'C13'],
  ['B1', 'B14'],
  ['B14', 'B15'],
];
// Per-door overrides authored by the district files (key 'A1-A2'), merged into the specs.
export const DOOR_OPTS = globalThis.__WORKS_DOOR_OPTS || (globalThis.__WORKS_DOOR_OPTS = {});

// The room editor's new rooms and their doors (js/works/custom/custom.js).
const customErrors = [];
buildCustomRooms(R, customErrors);
const editorDoorSpecs = customDoors(R, customErrors); // the editor's doors: both ends gained/changed a door
DOOR_SPECS.push(...editorDoorSpecs);
if (customErrors.length) { console.error(customErrors.join('\n')); console.error(`${customErrors.length} errors`); process.exit(1); }

function sharedWall(a, b, orient) {
  // Returns { orient: 'V' (a left|right of b) | 'H' (a above|below b), first + count: the world
  // cell indices along the wall are first .. first+count-1, line } — length arithmetic only,
  // never a materialised range (E7-9, as in editor/shared/share.js).
  // orient: only consider walls of that kind (two rooms can share both a side wall and a floor).
  for (const ra of RECTS[a]) for (const rb of RECTS[b]) {
    const [ax, ay, aw, ah] = ra, [bx, by, bw, bh] = rb;
    if (orient !== 'H' && (ax + aw === bx || bx + bw === ax)) {
      const y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
      if (y1 > y0) return { orient: 'V', line: ax + aw === bx ? bx : ax, aLeft: ax + aw === bx, first: y0, count: y1 - y0 };
    }
    if (orient !== 'V' && (ay + ah === by || by + bh === ay)) {
      const x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw);
      if (x1 > x0) return { orient: 'H', line: ay + ah === by ? by : ay, aTop: ay + ah === by, first: x0, count: x1 - x0 };
    }
  }
  return null;
}

const doors = []; // { a, b, sideA, sideB, from (world tile), to (world tile, inclusive) }
const doorErrors = [];
for (const [a, b, o0] of DOOR_SPECS) {
  const o = { ...(o0 || {}), ...(DOOR_OPTS[`${a}-${b}`] || {}) };
  const w = sharedWall(a, b, o.orient);
  if (!w) { doorErrors.push(`door ${a}-${b}: rooms do not share a wall`); continue; }
  // The opening must lie inside its screen along the shared wall (the Room editor's own rule,
  // editor/rooms/door-drag.js checkDoor): a whole-number size of at least 1, a cell that is one
  // of the wall's screens, and off keeping the opening inside that screen. Anything else is a
  // named door error here instead of null geometry in the generated tables (E3).
  const vert = w.orient === 'V';
  const size = o.size != null ? o.size : 4;
  const cellIdx = o.cell != null ? o.cell : (vert ? w.count - 1 : 0);
  const off = o.off != null ? o.off : (vert ? CH - 5 : 13);
  const cellLen = vert ? CH : CW;
  if (!Number.isInteger(size) || size < 1) { doorErrors.push(`door ${a}-${b}: size must be a whole number of at least 1 tile`); continue; }
  if (!Number.isInteger(cellIdx) || cellIdx < 0 || cellIdx >= w.count) { doorErrors.push(`door ${a}-${b}: cell ${cellIdx} is not a screen along the shared wall (0 to ${w.count - 1})`); continue; }
  if (!Number.isInteger(off) || off < 1 || off > cellLen - size - 1) { doorErrors.push(`door ${a}-${b}: off ${off} with size ${size} puts the opening outside its screen along the wall`); continue; }
  const from = (w.first + cellIdx) * cellLen + off;
  doors.push({
    a, b,
    sideA: vert ? (w.aLeft ? 'R' : 'L') : (w.aTop ? 'B' : 'T'),
    sideB: vert ? (w.aLeft ? 'L' : 'R') : (w.aTop ? 'T' : 'B'),
    from, to: from + size - 1,
    line: w.line * (vert ? CW : CH), shutter: !!o.shutter, orient: w.orient, deep: !!o.deep,
  });
}
if (doorErrors.length) { console.error(doorErrors.join('\n')); console.error(`${doorErrors.length} errors`); process.exit(1); }

// Carve each opening in the wall tiles of both rooms (the wall may be inside an L-shaped room's
// bounding box). Door records per room: { to, side, wall (local col for L/R, row for T/B), a, b }.
const missing = Object.keys(RECTS).filter(id => !R[id]);
if (missing.length) { console.error(`rooms not authored: ${missing.join(' ')}`); process.exit(1); }
const TABLE = {};
// The shipped rooms before any door, for SHIPPED_MAPS (shipped-maps.mjs).
const shippedIds = Object.keys(R).filter(id => !customRoomIds().includes(id));
const linesOf = id => R[id].lines();
const beforeDoors = Object.fromEntries(shippedIds.map(id => [id, linesOf(id)]));
// The one shared solid-tile list (js/works/world/layout.js), for what is rock behind a door.
// What a deep door tunnels through (all of it but G and H) is js/works/world/door-carve.js.
const ROCKY = SOLID_TILE_SET;
const errors = [];
const warnings = [];
function wallOf(id, side, line) {
  const bx = R[id].box;
  if (side === 'R') return line - bx.ox - 1;
  if (side === 'L') return line - bx.ox;
  if (side === 'B') return line - bx.oy - 1;
  return line - bx.oy;
}
for (const d of doors) {
  for (const [id, side, other] of [[d.a, d.sideA, d.b], [d.b, d.sideB, d.a]]) {
    const g = R[id], bx = g.box, wall = wallOf(id, side, d.line);
    const vert = side === 'L' || side === 'R';
    const a = d.from - (vert ? bx.oy : bx.ox), b = d.to - (vert ? bx.oy : bx.ox);
    // An editor door (deep) tunnels in up to 6 tiles until it meets air; a shipped one must
    // not need to. Rock thicker than the tunnel leaves a dead-end pocket behind the opening
    // (RDA-5): a warning, which --strict makes an error. Older work holds such walls, so it
    // must still build (V5-persistence-2). The bottom lane of a side door is the walking
    // surface (checkDoor exempts it too): the floor row under the whole room is not tunnel
    // rock, or no floor-level door — not even the default placement — could ever pass.
    const rowsInfo = carveDoor(g, { side, wall, a, b, shutter: d.shutter, deep: d.deep });
    // Reinforced rock and shutters break or open in the game, so they only warn (LEAD-2).
    if (!d.deep) for (const { ic, ir } of rowsInfo) if (ROCKY.has(g.at(ic, ir))) ('YH'.includes(g.at(ic, ir)) ? warnings : errors).push(`${id}: rock behind door ${side}->${other} at ${ic},${ir}`);
    if (d.deep) for (const x of rowsInfo) if (x.depth > 6 && !x.floor && !(vert && x.k === b))
      warnings.push(`${id}: rock behind door ${side}->${other} at ${x.ic},${x.ir} is ${x.depth} tiles thick; a door tunnels through at most 6`);
    (TABLE[id] || (TABLE[id] = [])).push({ to: other, side, wall, a, b, shutter: d.shutter, deep: d.deep });
  }
}
const carves = editorCarves(beforeDoors, linesOf, TABLE);
// The density pass's extra foes (tools/works/foes-plan.mjs): each must land on open air.
for (const [id, list] of Object.entries(ADDED)) for (const [c, r, ch] of list) {
  if (!R[id] || R[id].at(c, r) !== '.') errors.push(`${id}: added foe ${ch} at ${c},${r} is not on air`);
  else R[id].set(c, r, ch);
}
// Hand-placed foes, on open air after the density pass's: [col, row, glyph] in room tiles.
//   z  wk_veil, the Veil Saint: an aerial foe with a 22 x 32 body (checked by checkAirBodies).
//   d  wk_hound, the Bell Hound: a grounded foe with a 30 x 22 body (checked by checkGroundBodies).
//   b  wk_cantor, the Marrow Cantor: a grounded mage with a 24 x 40 body (checked by checkGroundBodies).
//   y  wk_mimic, the Ossuary Mimic: a grounded foe with a 32 x 32 body (checked by checkGroundBodies).
//   x  wk_censer, the Censer Warden: a grounded knight with a 26 x 38 body (checked by checkGroundBodies).
//   s  wk_spindle, the Spindle Weaver: an aerial skirmisher with a 24 x 32 body (checked by checkAirBodies).
//   R  wk_reaver, the Ink Reaver: a grounded Registry duelist with a 26 x 38 body (checked by checkGroundBodies).
//   M  wk_moth, the Ink Nautilus: a buoyant Registry cephalopod with a 26 x 26 body (checked by checkAirBodies).
//   B  wk_kiln, the Kiln Beetle: a grounded Intake furnace-scarab with a 34 x 26 body (checked by checkGroundBodies).
//   L  wk_lantern, the Spine Lantern: a floating Vertebrae catacomb lantern with a 26 x 34 body (checked by checkAirBodies).
const AUTHORED = {
  A5: [[34, 3, 'z']], // upper gallery, open air (cols 28-50 x rows 1-5 are free of rock)
  A6: [[27, 11, 'B']], // the Kiln Beetle on the solid industrial dais (cols 21-30, row 12 solid stone)
  A7: [[27, 29, 'd']], // the Bell Hound on the row-30 ledge (cols 19-29, row 30 solid stone), guarding the east descent, open air above it
  B2: [[55, 11, 'b']], // the Marrow Cantor on the west end of the plank run at row 12 (cols 54-72), open air above it
  B3: [[28, 9, 's']], // the Spindle Weaver in the open left cavern over the machine-gun shelf (cols 27-29 x rows 8-10 are open air)
  B4: [[25, 11, 'L']], // the Spine Lantern in the upper ribcage shaft (cols 12-34 x rows 9-14 open air, clear of the Rest bench and the top-door diagonal)
  B7: [[33, 15, 'y']], // the Ossuary Mimic on the rock floor at y 256 (row 16, cols 27-34), east of the door gap at cols 23-26, clear of the spikes at col 36
  B8: [[24, 15, 'x']], // the Censer Warden on the rock floor at y 256 (row 16, cols 17-31), open air up to the plank at row 12
  C2: [[11, 7, 'M']], // the Ink Nautilus in the vaulted horn chamber's west air (cols 10-12 x rows 6-8 are open air)
  C5: [[42, 11, 'R']], // the Ink Reaver on the Registry's grand central dais (cols 40-49, row 12 solid stone)
};
for (const [id, list] of Object.entries(AUTHORED)) for (const [c, r, ch] of list) {
  if (!R[id] || R[id].at(c, r) !== '.') errors.push(`${id}: authored foe ${ch} at ${c},${r} is not on air`);
  else R[id].set(c, r, ch);
}
// Secrets: the Vessels' pockets and cracked closets (tools/works/secrets.mjs).
stampVessels(R, errors);
const shippedRows = Object.fromEntries(shippedIds.map(id => [id, uncarve(linesOf(id), carves[id])]));
// Shipped rooms repainted in the room editor replace the generated grid (doors carved again).
applyOverrides(R, TABLE, errors, warnings);
checkArt(R, errors, warnings);
// Aerial foes with big bodies (the Veil Saint) must have their whole body in open air.
checkAirBodies(R, errors);
// Grounded foes with big bodies (the Bell Hound) need open air above their floor and a floor to stand on.
checkGroundBodies(R, errors);
// Grounded foes in rooms of your own must not be boxed into solid rock (painted into a floor row).
checkFoeSpots(R, errors, warnings, TABLE);
// Signs with no words in rooms of your own (the game leaves them out; V6-beginner-4).
checkSigns(R, errors, warnings);
// Side doors with no landing just inside (the hero falls past and cannot walk back
// through; V7BEGIN-1 — the editor's checklist warns the same way).
checkDoorLandings(R, TABLE, errors, warnings);
checkHearts(R, TABLE, warnings);
checkClosers(R, TABLE, warnings);
// Playability (V5-coverage-3): a trap pocket with no way back, or an arrival hurt
// standing still — the rules reach.test/entry-fairness.test refuse in `npm run
// check`, judged here with the same code (tools/works/share-rules.mjs) on the
// built editor rooms AND on every room that gained or changed a door — both ends
// of an editor door, including a shipped room that merely gained a door to a new
// editor room, whose new arrival the check judges from the shipped side too
// (V7-persistence-1). Only under --check/--strict: the headless capture costs
// seconds, and a plain save (which maps these warnings into the editors via the
// live --check) must stay fast and never refused (LEAD-2). --strict promotes
// them, so merge and the server's share check refuse exactly what check refuses.
// Run as a child process: the simulation imports js/works/rooms.js (and with it
// room-maps.js, the file this builder writes), which must never enter the
// builder's own import graph, or a broken maps file could not be rebuilt here.
// Skipped when the build already has errors: the refusal is already decided.
if (CHECK || STRICT) {
  const overrides = CUSTOM.overrides && typeof CUSTOM.overrides === 'object' && !Array.isArray(CUSTOM.overrides) ? CUSTOM.overrides : {};
  const editorIds = [...customRoomIds(), ...Object.keys(overrides).filter(id => R[id] && !customRoomIds().includes(id))];
  // Both ends of every editor door gained or changed a door: judge the shipped side of a
  // new door into a shipped room too, or Share passes an arrival `npm run check` refuses
  // (V7-persistence-1). TABLE holds both sides of every door, so an editor room's doors
  // name their shipped neighbours as well.
  const judged = new Set(editorIds);
  for (const [a, b] of editorDoorSpecs) { judged.add(a); judged.add(b); }
  for (const id of editorIds) for (const d of TABLE[id] || []) judged.add(d.to);
  if (judged.size && !errors.length) {
    const runner = join(dirname(fileURLToPath(import.meta.url)), 'share-rules-run.mjs');
    const rooms = [...judged].filter(id => R[id]).map(id => ({ id, lines: R[id].lines(), doors: TABLE[id] || [] }));
    try {
      // The child's cap sits BELOW the dev server's 150 s builder cap (tools/serve.mjs):
      // when the server stops this builder, the simulation child must already be gone or
      // on its way out with it, never running on alone (V7-persistence-5). The runner
      // also watches for this builder vanishing and stops itself (share-rules-run.mjs);
      // it is handed this pid as argv[2] at spawn, so a builder stopped while the child
      // is still loading modules cannot strand it watching the reaper's pid (V8-PER-3).
      const out = execFileSync(process.execPath, ['--no-warnings', runner, String(process.pid)], { input: JSON.stringify({ rooms }), encoding: 'utf8', timeout: SHARE_CHECK_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
      // One fault, once (V8-RM-3): checkDoorLandings already reported a buried, dropped
      // or hazard-landing door by name above; the playability child's "no spot/arrival" line
      // for that same door (room + neighbour) is the same fault, so it is not repeated.
      // (The child already dedupes its own reach/fairness pair; this covers the third
      // report, and the shipped side of a new door keeps its single line.)
      const doorFaults = new Set();
      for (const w of warnings) { const m = /^(.+?): the door to (\S+) \((?:L|R)\) (?:is covered by the floor|opens over a drop|lands on (?:slag|spikes))/.exec(w); if (m) doorFaults.add(`${m[1]}|${m[2]}`); }
      for (const w of JSON.parse(out)) {
        const m = /^(.+?): no (?:spot to arrive on|arrival spot) from the door from (\S+)/.exec(w);
        if (m && doorFaults.has(`${m[1]}|${m[2]}`)) continue;
        warnings.push(w);
      }
    } catch (e) {
      const detail = String((e && e.stderr) || (e && e.message) || e).split('\n').map(l => l.trim()).find(l => l && !l.startsWith('(node:') && !/Reparsing|eliminate|trace-warnings|MODULE_TYPELESS/.test(l));
      const clean = (detail || 'could not run').replace(/file:\/\/[^\s)]+/g, '').replace(/ZSR[\w-]*/g, 'the room beyond the door').replace(/\s{2,}/g, ' ').trim().slice(0, 200);
      warnings.push(`the trap and unfair-arrival check could not run here (${clean}) — the Room editor checklist still warns about pockets`);
    }
  }
}
// Every non-rock tile on a cell rectangle's outer ring (not shared with another of the room's own
// cells) must be part of a door: no accidental openings into rock or another room. Hazards seal the
// edge like rock: slag and spikes fail the player on touch (back to the last foothold), and beyond
// the room's edge the game has solid rock on the sides and top and a pit below. So lava or spikes
// can replace a room's floor, walls or ceiling right to the edge.
const SEALS = new Set([...ROCKY, '~', '^', 'v', '<', '>']);
for (const [id, g] of Object.entries(R)) {
  const own = (c, r) => g.cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1);
  const inDoor = (c, r) => (TABLE[id] || []).some(t => (t.side === 'L' || t.side === 'R') ? c === t.wall && r >= t.a && r <= t.b : r === t.wall && c >= t.a && c <= t.b);
  for (const k of g.cells) {
    for (let r = k.r0; r <= k.r1; r++) for (let c = k.c0; c <= k.c1; c++) {
      const ring = r === k.r0 || r === k.r1 || c === k.c0 || c === k.c1;
      if (!ring || SEALS.has(g.at(c, r)) || inDoor(c, r)) continue;
      const dirs = [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]];
      const leaks = dirs.some(([cc, rr]) => !own(cc, rr));
      if (leaks) { errors.push(`${id}: opening at ${c},${r} is not a door (fill the room's edge with rock, lava or spikes, or add a door there)`); }
    }
  }
}
// Spawn sanity: exactly one P in The Unending Works (in A1). A separate map's start room has its
// own P (checked with the maps in custom-apply.mjs).
const P = Object.entries(R).filter(([id, g]) => worldOf(id) === MAIN_WORLD && g.lines().some(l => l.includes('P'))).map(([id]) => id);
if (P.join() !== 'A1') errors.push(`spawn P must be only in A1 (found in ${P.join(',') || 'none'})`);
if (R.A1) {
  const n = R.A1.lines().join('').split('P').length - 1;
  if (n !== 1) errors.push(`A1: exactly one player start P (has ${n})`);
}
for (const [id, g] of Object.entries(R)) {
  const L = g.lines();
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const inside = g.cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1);
    if (!inside && L[r][c] !== '#') { errors.push(`${id}: non-rock outside its cells at ${c},${r}`); r = g.h; break; }
  }
}
// Quality warnings always print (stdout `warning:` lines — the dev server parses
// them into the save/boot/live-check warnings the editors show); under --strict
// they become errors instead (npm run check's author step, the merge tool).
if (!STRICT) for (const w of warnings) console.log(`warning: ${w}`);
if (STRICT) errors.push(...warnings);
if (errors.length) { console.error(errors.slice(0, 60).join('\n')); console.error(`${errors.length} errors`); process.exit(1); }
const DOORS = doors.map(d => [d.a, d.b]);

const out = ['// GENERATED by tools/works/author-works.mjs. Do not edit by hand.', 'export const MAPS = {'];
for (const id of Object.keys(RECTS)) {
  out.push(`  ${id}: [`);
  for (const l of R[id].lines()) out.push(`    '${l}',`);
  out.push('  ],');
}
out.push('};');
out.push(`export const DOORS = ${JSON.stringify(DOORS)};`);
out.push(`export const DOOR_TABLE = ${JSON.stringify(TABLE)};`);
out.push(`export const DOOR_GEOM = ${JSON.stringify(doors.map(d => ({ a: d.a, b: d.b, orient: d.orient, line: d.line, from: d.from, to: d.to, shutter: d.shutter })))};`, '');
const untouched = differingRooms(shippedRows, linesOf);
if (Object.keys(untouched).length) out.splice(out.length - 1, 0, `export const SHIPPED_MAPS = ${JSON.stringify(untouched)};`);
// A positional that is not a room was silently skipped after writing (D6-3): name it first.
for (const id of process.argv.slice(2)) {
  if (id === '--check' || id === '--strict') continue;
  if (!R[id]) { console.error(`author-works: unknown room "${id}" (usage: author-works [--check] [room ...])`); process.exit(2); }
}
if (CHECK) { console.log(`check ok: ${Object.keys(R).length} rooms, ${DOORS.length} doors`); process.exit(0); }
writeFileSync(new URL('../../js/works/room-maps.js', import.meta.url), out.join('\n'));
for (const id of process.argv.slice(2)) if (R[id]) console.log(`${id} (origin ${R[id].box.ox},${R[id].box.oy})\n${R[id].print()}\n`);
console.log(`wrote ${Object.keys(R).length} rooms, ${DOORS.length} doors`);
