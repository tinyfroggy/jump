// The room editor's data (js/works/custom/custom.js) in the map author tool: new rooms become grids before
// the doors are carved, their doors join DOOR_SPECS, and repainted shipped rooms replace the
// generated grid after the density pass and the Vessels (their doors are carved again on top, so an
// editor can never block a door). Every problem is pushed to `errors` in the author tool's words.
import { room } from './world.mjs';
import { VESSELS } from './secrets.mjs';
import { auditRoom } from './door-rules.mjs';
import { CUSTOM, customRoomIds, customFoes, BLOCK_BASES, FOE_BASES, FOE_GLYPH_POOL, foeHpCap, foeTier, worldOf, WORLD_RE, MAIN_WORLD, GAME_BOSSES } from '../../js/works/custom/custom.js';
import { RECTS, validRects, SOLID_TILE_SET } from '../../js/works/world/layout.js';
import { carveDoor, doorLanding, buriedDoor, landingHazard } from '../../js/works/world/door-carve.js';
import { unsealedGateComponents, gateComponents } from '../../js/works/world/gate-seal.js';
import { roomSoundErrors } from '../../js/works/world/room-sound.js';
import { BOSS_MOVES, BOSS_FIGHT_LIMITS } from '../../js/works/bosses/moves.js';
import { TRAP_RULES } from '../../js/works/world/traps.js';
import { EFFECTS } from '../../js/works/art/astra/library.js';
import { animErrors } from '../../js/works/custom/art-anim.js';
import { drawingKeyErrors, isHexColour } from '../../js/works/custom/drawing-check.js';
import { FIT_MODES, REPEAT_MAX, itemLost, itemShownPx } from '../../js/works/view/layer-fit.js';
import { FOE_OF, AIR_FOES, FOE_NAMES, GAME_FOE_GLYPHS } from '../../js/works/foes/glyphs.js';

// Malformed editor data (a section of the wrong type, a room that is not an object) is a
// named error here, never a stack trace: every consumer below guards its section first.
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Glyphs an editor may place: collision tiles, entities and the editors' own foes (digits).
// The pieces and terrain; every game enemy's glyph comes from js/works/foes/glyphs.js, so a new
// enemy given a glyph there is allowed on every map without touching this file.
const BASE_GLYPHS = '#.%X=^v<>~AGHY:rnoSlgmkjuiKPF' + GAME_FOE_GLYPHS;
export const allowedGlyphs = () => new Set([...BASE_GLYPHS, ...customFoes().map(f => f.glyph)]);

// Aerial foes with a body bigger than one tile: glyph -> [width, height] in pixels. Such a body is
// centred on its tile's middle (AIR_CENTRED in js/works/foes/glyphs.js, which run.js parseRoom uses: the foe's
// bottom is the tile's middle plus half the height), so the whole box must be open air: every tile it
// touches must exist and not be solid.
export const AIR_BODIES = { z: [22, 32], s: [24, 32], M: [26, 26], L: [26, 34], '\u2609': [28, 28] }; // z: wk_veil; s: wk_spindle; M: wk_moth (Ink Nautilus); L: wk_lantern (Spine Lantern); \u2609 wk_oculist
const BODY_SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H']);
const TILE = 16;
export function checkAirBodies(R, errors) {
  for (const [id, g] of Object.entries(R)) for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const glyph = g.at(c, r), body = AIR_BODIES[glyph];
    if (!body) continue;
    const [bw, bh] = body, cx = c * TILE + TILE / 2, cy = r * TILE + TILE / 2;
    const c0 = Math.floor((cx - bw / 2) / TILE), c1 = Math.floor((cx + bw / 2 - 1) / TILE);
    const r0 = Math.floor((cy - bh / 2) / TILE), r1 = Math.floor((cy + bh / 2 - 1) / TILE);
    const blocked = [];
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
      const inside = cc >= 0 && cc < g.w && rr >= 0 && rr < g.h, ch = inside ? g.at(cc, rr) : undefined;
      if (!inside || BODY_SOLID.has(ch)) blocked.push(`${cc},${rr} is ${inside ? `'${ch}'` : 'outside the room'}`);
    }
    if (blocked.length) errors.push(`${id}: ${glyph} at ${c},${r} needs ${bw} x ${bh} px of open air; ${blocked[0]}`);
  }
}

// Grounded foes with a body bigger than one tile: glyph -> [width, height] in pixels. The body stands on
// the floor of its glyph's row: centred on the tile's middle, its bottom on the tile's bottom edge
// (parseRoom in js/works/run.js: bottom = (row + 1) * 16). Its whole box must be open air, and the
// tile row just under it must hold something to stand on beneath the body's centre tile.
export const GROUND_BODIES = { d: [30, 22], b: [24, 40], y: [32, 32], x: [26, 38], R: [26, 38], B: [28, 34], '\u2699': [14, 30], '\u2694': [22, 36], q: [14, 17], w: [16, 26] }; // d: wk_hound; b: wk_cantor; y: wk_mimic; x: wk_censer; R: wk_reaver; B: wk_kiln (Tithe-Bearer); q: wk_choir; w: wk_crier; \u2699 wk_revenant; \u2694 wk_crucible
const FLOOR_UNDER = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H', '=']);
export function checkGroundBodies(R, errors) {
  for (const [id, g] of Object.entries(R)) for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const glyph = g.at(c, r), body = GROUND_BODIES[glyph];
    if (!body) continue;
    const [bw, bh] = body, cx = c * TILE + TILE / 2, bottom = (r + 1) * TILE;
    const c0 = Math.floor((cx - bw / 2) / TILE), c1 = Math.floor((cx + bw / 2 - 1) / TILE);
    const r0 = Math.floor((bottom - bh) / TILE), r1 = r;
    const blocked = [];
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
      if (cc === c && rr === r) continue; // the glyph's own tile
      const inside = cc >= 0 && cc < g.w && rr >= 0 && rr < g.h, ch = inside ? g.at(cc, rr) : undefined;
      if (!inside || BODY_SOLID.has(ch)) blocked.push(`${cc},${rr} is ${inside ? `'${ch}'` : 'outside the room'}`);
    }
    if (blocked.length) { errors.push(`${id}: ${glyph} at ${c},${r} needs ${bw} x ${bh} px of open air; ${blocked[0]}`); continue; }
    const under = r + 1 < g.h ? g.at(c, r + 1) : undefined;
    if (!FLOOR_UNDER.has(under)) errors.push(`${id}: ${glyph} at ${c},${r} needs floor under it; ${c},${r + 1} is ${under === undefined ? 'outside the room' : `'${under}'`}`);
  }
}

// A grounded foe painted into solid rock (the classic beginner click: the enemy brush on
// the top floor row) spawns inside the rock in a one-tile pocket between solid neighbours —
// it can never move, patrol or be reached, and the room saves fine, silently losing the
// encounter (V4-BEG-2: the Wide Hall Cogling painted at 60,15 inside the floor row). Warn
// here with the fix named (the editor also refuses the paint itself); saving is never
// refused for it — `check.mjs`/share/merge refuse it in strict mode. Scoped to rooms the
// editors author (new rooms and repainted shipped rooms): shipped rooms place their foes
// on air by construction, and some shipped bosses straddle floor by design.
// The six bases an editor foe can borrow, as [width, height] px (js/chapter/enemies.js; an
// editor foe's body is its base times its size, js/works/foes/roles.js customFoeDef). Mirrored
// in editor/shared/share.js foeSpotErrors, which judges share files the same way.
const FOE_BASE_DIMS = { crawler: [12, 9], sentry: [10, 10], pod: [12, 12], charger: [16, 12], drifter: [10, 10], bulwark: [14, 17] };

// Does an editor-made foe painted at (c, r) stand with its body in a boss gate tile? Its body
// is centred on its tile (a grounded foe's bottom on the tile's bottom edge, an air foe centred
// on the tile), so a size-2+ foe painted beside a gate overlaps the gate tile itself
// (V7-content-2) — and a body in the gate can hold the gate open for a whole fight. Shipped
// big foes overlapping a gate are already refused by checkGroundBodies/checkAirBodies above.
function foeBodyInGate(g, c, r, def) {
  const base = FOE_BASE_DIMS[def.base];
  if (!base) return false;
  const size = Math.max(1, Math.min(4, Math.round(def.size) || 1));
  const bw = base[0] * size, bh = base[1] * size;
  const x0 = c * TILE + TILE / 2 - bw / 2, x1 = x0 + bw;
  const y1 = def.air ? r * TILE + TILE / 2 + bh / 2 : (r + 1) * TILE, y0 = y1 - bh;
  const c0 = Math.floor(x0 / TILE), c1 = Math.floor((x1 - 1) / TILE);
  const r0 = Math.floor(y0 / TILE), r1 = Math.floor((y1 - 1) / TILE);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    if (cc >= 0 && rr >= 0 && cc < g.w && rr < g.h && g.at(cc, rr) === 'G') return true;
  }
  return false;
}

// Does a boss-tier foe painted at (c, r) sit between a door and its boss gate (in the
// vestibule)? A gate's arena is past the gate from the door it guards (an L/R door for an
// upright gate, T/B for a flat one — run-gates.js axialArena). A boss whose centre is on that
// nearest such door's side of the gate would have its gates shut in front of the entering
// hero, sealing the empty arena away (V9-coverage-2; the runtime now waits in that case, and
// this names the layout while editing). Mirrored in editor/shared/share.js foeSpotErrors.
function foeInVestibule(g, c, r, def, doors) {
  const base = FOE_BASE_DIMS[def.base];
  if (!base || !doors || !doors.length) return false;
  const size = Math.max(1, Math.min(4, Math.round(def.size) || 1));
  const centre = { x: c + 0.5, y: def.air ? r + 0.5 : r + 1 - (base[1] * size) / 32 };
  for (const comp of gateComponents(g.lines(), 'G')) {
    const axis = comp.gameWay === 'v' ? 'x' : 'y';
    const lo = axis === 'x' ? comp.c0 : comp.r0, hi = (axis === 'x' ? comp.c1 : comp.r1) + 1;
    const m = axis === 'x' ? centre.x : centre.y;
    const bossSide = m < lo ? -1 : m > hi ? 1 : 0;
    if (!bossSide) continue;
    let doorSide = 0, bestD = Infinity;
    for (const d of doors) {
      const axial = axis === 'x' ? (d.side === 'L' || d.side === 'R') : (d.side === 'T' || d.side === 'B');
      if (!axial) continue;
      const dm = d.wall + 0.5;
      const dist = dm < lo ? lo - dm : dm > hi ? dm - hi : 0;
      if (dist < bestD) { bestD = dist; doorSide = dm < lo ? -1 : dm > hi ? 1 : 0; }
    }
    if (doorSide && bossSide === doorSide) return true;
  }
  return false;
}

export function checkFoeSpots(R, errors, warnings = errors, TABLE = null) {
  const ids = [...customRoomIds(), ...Object.keys(isObj(CUSTOM.overrides) ? CUSTOM.overrides : {}).filter(id => R[id] && !customRoomIds().includes(id))];
  const ownFoes = new Map(customFoes().map(f => [f.glyph, f]));
  for (const id of ids) {
    const g = R[id];
    if (!g) continue;
    for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
      const ch = g.at(c, r);
      if (!FOE_OF[ch]) continue;
      // Named as the editors name it, never by raw paint glyph (V5-coverage-6);
      // an unnamed foe keeps its glyph, quoted.
      const own = CUSTOM.foes && isObj(CUSTOM.foes[ch]) ? String(CUSTOM.foes[ch].name || '').trim() : '';
      const label = own || FOE_NAMES[ch] || `'${ch}'`;
      const def = ownFoes.get(ch);
      if (def && foeBodyInGate(g, c, r, def)) {
        warnings.push(`${id}: ${label} at ${c},${r} is standing in a boss gate (its body overlaps a gate tile) — paint it a tile away from the gate, on open air`);
        continue;
      }
      if (def && TABLE && foeTier(def) === 'boss' && foeInVestibule(g, c, r, def, TABLE[id])) {
        warnings.push(`${id}: ${label} at ${c},${r} is between the door and its boss gate (on the door side of the gate) — the gates would shut in front of the player coming through that door; paint it past the gate, on the far side of the gate from the door`);
        continue;
      }
      if (AIR_FOES.has(ch)) continue;
      const solid = (x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && SOLID_TILE_SET.has(g.at(x, y));
      if (solid(c - 1, r) && solid(c + 1, r)) {
        warnings.push(`${id}: ${label} at ${c},${r} is boxed in by solid rock on both sides (it can never move) — paint it on open air with the floor under it`);
      }
    }
  }
}

// A sign painted with no words (or only spaces) never reaches the game: parseRoom drops a sign
// whose text is empty, so the editor's drawn sign simply is not there in play (V6-beginner-4).
// Warn with the fix named, like checkFoeSpots: saving is never refused for it, but --strict
// (check/share/merge) refuses it, and the room editor's live checks show the warning about a
// second after the sign is painted. Scoped to rooms the editors author (new rooms and
// repainted shipped rooms), whose sign texts live in params.S in reading order.
export function checkSigns(R, errors, warnings = errors) {
  const ids = [...customRoomIds(), ...Object.keys(isObj(CUSTOM.overrides) ? CUSTOM.overrides : {}).filter(id => R[id] && !customRoomIds().includes(id))];
  for (const id of ids) {
    const g = R[id];
    if (!g) continue;
    const own = CUSTOM.rooms && CUSTOM.rooms[id];
    const def = own || (isObj(CUSTOM.overrides) && CUSTOM.overrides[id]) || {};
    // A repainted shipped room with no params of its own keeps the shipped room's sign texts
    // (js/works/rooms.js META), so there is nothing to warn about there.
    if (!own && def.params == null) continue;
    const texts = isObj(def.params) && Array.isArray(def.params.S) ? def.params.S : [];
    let n = 0;
    for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
      if (g.at(c, r) !== 'S') continue;
      const entry = texts[n++];
      const text = entry && typeof entry === 'object' ? entry.text : entry;
      if (!(typeof text === 'string' && text.trim()))
        warnings.push(`${id}: the sign at ${c},${r} has no words, so the game leaves it out — type its words in the room's Sign text (or erase the sign)`);
    }
  }
}

// A side door with nothing to land on just inside it (V7BEGIN-1: a tall room's top door
// over the shaft, first plank several rows below): arriving, the hero falls in fine, but
// placed just inside the opening — how doors.test.mjs crosses every door, no jump — the
// hero falls past the opening and can never walk back through, so `npm run check` fails
// the room while the editor used to say "No problems". Warn with the fix named, like
// checkSigns: saving is never refused, --strict (check/share/merge) refuses it, and the
// room editor's live checks show it. Judged on the built (carved) grids by the one rule
// in door-carve.js, scoped to editor-authored rooms (new + repainted), like the checks
// above: shipped rooms cross by construction. TABLE doors carry the destination room.
export function checkDoorLandings(R, TABLE, errors, warnings = errors) {
  const ids = [...customRoomIds(), ...Object.keys(isObj(CUSTOM.overrides) ? CUSTOM.overrides : {}).filter(id => R[id] && !customRoomIds().includes(id))];
  for (const id of ids) {
    const g = R[id];
    if (!g) continue;
    const lines = g.lines();
    // The room as painted (before the build carved it): a buried door is judged on the
    // painted tiles by the one buriedDoor rule (door-carve.js), exactly as the editor
    // checklist judges it, so save/Checks and --strict say "the floor covers this door"
    // with its remedy — never "add a ledge" under a floor that already covers the door
    // (V8-RM-3). Buried wins over the drop wording, as in the checklist.
    const own = CUSTOM.rooms && CUSTOM.rooms[id];
    const painted = (own && own.map) || (isObj(CUSTOM.overrides) && CUSTOM.overrides[id] && CUSTOM.overrides[id].map) || null;
    for (const d of TABLE[id] || []) {
      if (d.side !== 'L' && d.side !== 'R') continue;
      if (Array.isArray(painted) && buriedDoor(painted, d)) {
        warnings.push(`${id}: the door to ${d.to} (${d.side}) is covered by the floor — clear the tiles in front of it or move the door`);
        continue;
      }
      if (doorLanding(lines, d)) continue;
      // A landing refused because the hero meets slag/spikes at the landing tile is a hazard
      // fault, not a drop: name the hazard and its tile (painting rock at the ledge tile
      // below the opening changes nothing when that tile is already border rock and the
      // slag floor above it throws the hero back — V9-PER-1). One rule (landingHazard in
      // door-carve.js), the same wording the editor's checklist and live Checks use.
      const hz = landingHazard(lines, d);
      if (hz) {
        warnings.push(`${id}: the door to ${d.to} (${d.side}) lands on ${hz.kind} at ${hz.col},${hz.row} — paint rock or air over the ${hz.kind} just inside the door, or move the door`);
        continue;
      }
      const ic = d.wall + (d.side === 'L' ? 1 : -1);
      warnings.push(`${id}: the door to ${d.to} (${d.side}) opens over a drop — add a ledge under this door (paint rock or a plank at ${ic},${d.b + 1}), or move the door down`);
    }
  }
}

function copyMap(id, g, map, errors) {
  if (!Array.isArray(map) || map.length !== g.h || map.some(l => typeof l !== 'string' || l.length !== g.w)) {
    errors.push(`${id}: the map must be ${g.w} x ${g.h} tiles (${g.w / 30} x ${g.h / 17} cells)`);
    return false;
  }
  const ok = allowedGlyphs();
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const ch = map[r][c];
    if (!ok.has(ch)) { errors.push(`${id}: unknown tile '${ch}' at ${c},${r}`); return false; }
    if (ch === 'P' && id !== 'A1' && !isStart(id)) { errors.push(`${id}: the wake spawn P belongs to A1 only (or to the start room of a separate map)`); return false; }
    if (ch === 'F' && worldOf(id) === MAIN_WORLD) { errors.push(`${id}: the Goal tile F can only go in a room of your own map, not in The Unending Works`); return false; }
    g.set(c, r, ch);
  }
  return true;
}

// The start room of a separate map (js/works/custom/custom.js): the player wakes at its P.
const isStart = id => !!(CUSTOM.rooms && CUSTOM.rooms[id] && CUSTOM.rooms[id].start === true && worldOf(id) !== MAIN_WORLD);

// Separate maps: a valid id, exactly one start room each with exactly one P, and no two rooms of
// one map on the same cells. (Rooms of different maps may share cells: each map has its own grid.)
function checkWorlds(errors) {
  const starts = {};
  for (const id of customRoomIds()) {
    const r = CUSTOM.rooms[id];
    if (!isObj(r)) continue; // buildCustomRooms names it ("not a room")
    if (r.world !== undefined && (typeof r.world !== 'string' || !WORLD_RE.test(r.world))) errors.push(`${id}: map id '${r.world}' must be lower-case letters, digits and dashes`);
    if (r.start === true && worldOf(id) === MAIN_WORLD) errors.push(`${id}: only a separate map has a start room (The Unending Works starts in A1)`);
    if (r.start === true && worldOf(id) !== MAIN_WORLD) (starts[worldOf(id)] || (starts[worldOf(id)] = [])).push(id);
  }
  const worlds = new Set(customRoomIds().map(worldOf).filter(w => w !== MAIN_WORLD));
  for (const w of worlds) {
    const list = starts[w] || [];
    if (list.length !== 1) { errors.push(`map ${w}: it needs exactly one start room (has ${list.length ? list.join(', ') : 'none'})`); continue; }
    const rawMap = CUSTOM.rooms[list[0]].map;
    const map = Array.isArray(rawMap) ? rawMap : [];
    const ps = map.reduce((n, l) => n + (typeof l === 'string' ? l.split('P').length - 1 : 0), 0);
    if (ps !== 1) errors.push(`${list[0]}: the start room of map ${w} needs exactly one player start P (has ${ps})`);
  }
  const ids = Object.keys(RECTS);
  for (const a of customRoomIds()) for (const b of ids) {
    if (a === b || worldOf(a) !== worldOf(b) || (customRoomIds().includes(b) && b < a)) continue;
    const hit = (RECTS[a] || []).some(([x, y, w, h]) => (RECTS[b] || []).some(([X, Y, W, H]) => x < X + W && x + w > X && y < Y + H && y + h > Y));
    if (hit) errors.push(`${a}: it overlaps ${b} on the map`);
  }
}

// New rooms: a grid per room from its painted map. Call before the doors are carved.
export function buildCustomRooms(R, errors) {
  if (!isObj(CUSTOM.rooms)) { errors.push('rooms: must be an object of rooms'); return; }
  checkWorlds(errors);
  for (const id of customRoomIds()) {
    if (R[id]) { errors.push(`${id}: a shipped room already has this id`); continue; }
    const def = CUSTOM.rooms[id];
    if (!isObj(def)) { errors.push(`${id}: not a room`); continue; }
    if (!validRects(def.rects)) { errors.push(`${id}: its place on the map (rects) must be one or more whole map cells like [[1, 11, 1, 1]]`); continue; }
    copyMap(id, room(id), def.map, errors);
  }
  for (const id of Object.keys(CUSTOM.rooms)) if (!customRoomIds().includes(id)) errors.push(`${id}: a new room id is a district letter A, B or C and a number (A9, B12)`);
}

// Extra doors: [a, b, opts], appended to the author tool's DOOR_SPECS. The option values are
// checked here for shape (whole numbers, size at least 1) and in author-works.mjs against the
// shared wall itself (cell index, opening inside its screen), so a bad door can never carve
// null or fractional geometry into the generated maps (E3).
export function customDoors(R, errors) {
  const out = [];
  if (!Array.isArray(CUSTOM.doors)) { errors.push('doors: must be a list of doors'); return out; }
  CUSTOM.doors.forEach((d, i) => {
    if (!Array.isArray(d) || d.length < 2 || typeof d[0] !== 'string' || typeof d[1] !== 'string') {
      errors.push(`door ${i + 1}: not a door (must be [room, room, options])`); return;
    }
    const [a, b, o] = d;
    if (o != null && !isObj(o)) { errors.push(`door ${a}-${b}: options must be an object`); return; }
    let bad = false;
    for (const k of ['cell', 'off', 'size']) {
      const v = o && o[k];
      if (v == null) continue;
      if (!Number.isInteger(v)) { errors.push(`door ${a}-${b}: ${k} must be a whole number`); bad = true; }
      else if (k === 'size' && v < 1) { errors.push(`door ${a}-${b}: size must be at least 1 tile`); bad = true; }
      else if (k === 'cell' && v < 0) { errors.push(`door ${a}-${b}: cell must be 0 or more`); bad = true; }
      else if (k === 'off' && v < 0) { errors.push(`door ${a}-${b}: off must be 0 or more`); bad = true; }
    }
    if (bad) return;
    if (a === b) { errors.push(`door ${a}-${b}: a room cannot have a door to itself`); return; }
    if (!R[a] || !R[b]) { errors.push(`door ${a}-${b}: unknown room`); return; }
    if (worldOf(a) !== worldOf(b)) { errors.push(`door ${a}-${b}: the rooms are on different maps`); return; }
    // orient ('V'/'H') chooses which shared wall is carved when the rooms share both a side
    // wall and a floor/ceiling: the editor preview honours it (editor/rooms/rooms.js,
    // editor/shared/share.js), so the author tool must keep it too (E6-6) or the same door
    // is refused here — or carved in the other wall than the one shown.
    out.push([a, b, { ...(o ? { cell: o.cell, off: o.off, size: o.size, ...(o.orient === 'V' || o.orient === 'H' ? { orient: o.orient } : {}) } : {}), deep: true }]);
  });
  return out;
}

// Heart pieces nobody can ever pick up: cut off from every door opening and the start P by stone
// ('#') and anchor blocks ('A'). Everything else opens in the game (cracked and reinforced walls
// break, gates and shutters open), so it does not count. A room with no way in at all (a copy still
// waiting for its doors) is left alone.
export function sealedHearts(map, doors) {
  const rows = map.map(String), H = rows.length, W = H ? rows[0].length : 0;
  const starts = [];
  for (const d of doors || []) for (let k = d.a; k <= d.b; k++) starts.push(d.side === 'L' || d.side === 'R' ? [d.wall, k] : [k, d.wall]);
  rows.forEach((l, r) => { const c = l.indexOf('P'); if (c >= 0) starts.push([c, r]); });
  if (!starts.length) return [];
  const seen = new Set();
  while (starts.length) {
    const [c, r] = starts.pop(), ch = c >= 0 && r >= 0 && c < W && r < H ? rows[r][c] : '#';
    if (ch === '#' || ch === 'A' || seen.has(r * W + c)) continue;
    seen.add(r * W + c);
    starts.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
  const out = [];
  rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'o' && !seen.has(r * W + c)) out.push([c, r]); }));
  return out;
}

// The hidden Vessels of one room: heart pieces shut in behind a cracked wall ('X') on their row.
export function hiddenHearts(map) {
  let n = 0;
  for (const row of map.map(String)) for (let c = 0; c < row.length; c++) {
    if (row[c] !== 'o') continue;
    const side = d => { for (let k = 1; k < 5; k++) { const ch = row[c + d * k]; if (ch !== '.') return ch; } return '.'; };
    const a = side(1), b = side(-1);
    if ((a === 'X' || b === 'X') && a !== '.' && b !== '.') n++;
  }
  return n;
}

// Heart pieces in rooms the editors author (new rooms and repainted shipped rooms): warnings.
export function checkHearts(R, table, warnings) {
  const custom = customRoomIds(), repainted = Object.keys(isObj(CUSTOM.overrides) ? CUSTOM.overrides : {}).filter(id => R[id] && !custom.includes(id));
  for (const id of [...custom, ...repainted]) {
    if (!R[id]) continue;
    for (const [c, r] of sealedHearts(R[id].lines(), table[id])) warnings.push(`${id}: the heart piece at ${c},${r} is sealed in stone, so nobody can ever pick it up — open a way to it (air, or a cracked wall)`);
  }
  for (const id of repainted) {
    const listed = VESSELS.filter(v => v.room === id).length;
    if (listed && hiddenHearts(R[id].lines()) < listed) warnings.push(`${id}: this room's hidden heart piece is gone or uncovered — keep a heart piece here, behind a cracked wall`);
  }
}

// Repainted shipped rooms. Call after the density pass and stampVessels, before validation.
export function applyOverrides(R, table, errors, warnings = errors) {
  if (!isObj(CUSTOM.overrides)) { errors.push('overrides: must be an object of repainted rooms'); return; }
  for (const [id, o] of Object.entries(CUSTOM.overrides)) {
    if (!isObj(o)) { errors.push(`${id}: not a repainted room`); continue; }
    if (!R[id] || customRoomIds().includes(id)) { errors.push(`${id}: an override needs a shipped room`); continue; }
    const g = R[id];
    if (!copyMap(id, g, o.map, errors)) continue;
    for (const t of table[id] || []) {
      const vert = t.side === 'L' || t.side === 'R';
      // The override map was just copied over the main pass's carved grid, which wiped any
      // tunnel an editor (deep) door had carved into this room. Carve it again here, exactly
      // like the main pass (door-carve.js), so a door the editor promised (checkDoor allows
      // ≤6) is the door the author builds — repainting a shipped room must not refuse every
      // save over its border rock (V4-ROOMS-1).
      const rowsInfo = carveDoor(g, t);
      // Shipped (non-deep) doors keep the plain behind-door rock check. The shared solid list
      // (layout.js SOLID_TILE_SET): reinforced Y and shutter H behind a door block the player
      // exactly like plain rock (RDA-4). Both break or open in the game, and a repaint with
      // one behind a door saved before they counted as rock: warn, never refuse.
      if (!t.deep) for (const { ic, ir } of rowsInfo) if (SOLID_TILE_SET.has(g.at(ic, ir))) ('YH'.includes(g.at(ic, ir)) ? warnings : errors).push(`${id}: rock behind door ${t.side}->${t.to} at ${ic},${ir}`);
      // Rock thicker than the tunnel: a warning (--strict refuses it), like the main pass.
      if (t.deep) for (const x of rowsInfo) if (x.depth > 6 && !x.floor && !(vert && x.k === t.b))
        warnings.push(`${id}: rock behind door ${t.side}->${t.to} at ${x.ic},${x.ir} is ${x.depth} tiles thick; a door tunnels through at most 6`);
    }
  }
}

// The art side: scenery, blocks and reskins only change pictures, so these checks only make sure
// every name they use exists (a missing drawing would be silently invisible in the game).
const LAYERS = ['sky', 'back', 'front'];
// A drawing/export name the editors accept, and a hex colour (E3-12): a name outside this
// cannot be linked to, searched or saved back by the editors, and a non-hex palette or sky
// colour silently misdraws (or, for sky stops, throws every frame — E3-2).
const DRAWING_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const isHex = isHexColour;
// Frames must be paintable grids (E3-3): non-empty, one non-zero row length per frame, one
// size for the whole drawing.
const framesBad = frames => !Array.isArray(frames) || !frames.length
  || frames.some(f => !Array.isArray(f) || !f.length || f.some(r => typeof r !== 'string' || !r.length || r.length !== f[0].length))
  || frames.some(f => f[0].length !== frames[0][0].length || f.length !== frames[0].length);
// The documented 512 x 512 drawing limit (E6-8), on well-formed frames only.
const MAX_DRAWING_PX = 512;
const framesTooBig = frames => Array.isArray(frames) && frames.length > 0
  && frames.every(f => Array.isArray(f) && f.length > 0 && typeof f[0] === 'string' && f[0].length > 0)
  && frames.some(f => f.length > MAX_DRAWING_PX || f[0].length > MAX_DRAWING_PX);
export function checkArt(R, errors, warnings = errors) {
  // Version 1 is the only custom-data file version this copy understands; anything else is
  // a named error here too, so a hand-edited version can never be stamped into the maps (D3-3).
  if (CUSTOM.version !== 1) errors.push(`version: this copy understands version 1 (got ${JSON.stringify(CUSTOM.version)})`);
  // Each section must be the map the editors write; a wrong-typed section is named once here
  // and read as empty, instead of throwing or silently dropping the entries it should hold.
  const section = (name, v) => { if (!isObj(v)) { errors.push(`${name}: must be an object`); return {}; } return v; };
  const art = section('sprites', CUSTOM.sprites);
  const blocks = section('blocks', CUSTOM.blocks);
  const scenery = section('scenery', CUSTOM.scenery);
  const reskins = section('reskins', CUSTOM.reskins);
  const foes = section('foes', CUSTOM.foes);
  const sprite = (where, name) => { if (!art[name]) errors.push(`${where}: no drawing called '${name}'`); };
  // A boss gate (G) that does not seal is a fence a player can jump over or stand on.
  // It is a warning here, never a refusal: this gate runs on every editor save, live
  // check and server-start work reload, and refusing a design-quality rule there
  // would strand work-in-progress in the draft and make editors open on shipped data
  // for legacy work files that contain one. Sharing refuses it instead (share
  // validation, the export gate, the merge tool and `npm run check`'s strict author
  // step, which promotes warnings to errors). The flush rule is the one shared block
  // rule in js/works/world/gate-seal.js — the same rule the checklist shows and the
  // door audit gates on — so a gate painted two tiles thick warns in none of them
  // (V6-content-2).
  for (const [id, g] of Object.entries(R)) {
    // Direct callers in tests pass bare {w, h} stand-ins with no painted grid:
    // there is no gate to judge there, and the rest of checkArt reads only w/h.
    const rows = typeof g.lines === 'function' ? g.lines() : Array.isArray(g.map) ? g.map : [];
    if (!rows.length) continue;
    // A touching G/H run is one closer block in the game: judge blocks containing a G whole.
    for (const block of unsealedGateComponents(rows, 'GH')) {
      if (block.ch !== 'G') continue;
      const runs = block.orientation === 'v' ? block.vertRuns : block.horizRuns;
      for (const run of runs) {
        const [c, r] = run.vert ? [run.c, run.r0] : [run.c0, run.r];
        warnings.push(`${id}: a boss gate at ${c},${r} does not seal — paint rock directly past both ends of the gate so nobody can jump over it or stand on it`);
      }
    }
  }
  // Animation tags and frame times (editor/art/, js/works/custom/art-anim.js).
  for (const [name, s] of Object.entries(art)) {
    if (!DRAWING_NAME_RE.test(name)) errors.push(`drawing ${name}: name must be lower-case letters, digits and _ (starting with a letter, at most 32 characters)`);
    if (!isObj(s)) errors.push(`drawing ${name}: not a drawing`);
    else {
      if (framesTooBig(s.frames)) errors.push(`drawing ${name}: pictures must be at most ${MAX_DRAWING_PX} x ${MAX_DRAWING_PX}`);
      else if (framesBad(s.frames)) errors.push(`drawing ${name}: needs frames of one size, every row the same non-zero length`);
      if (!isObj(s.palette) || Object.values(s.palette).some(v => v !== null && !isHex(v))) errors.push(`drawing ${name}: palette colours must be null (transparent) or hex colours`);
      if (s.fps != null && !(Number.isFinite(s.fps) && s.fps > 0)) errors.push(`drawing ${name}: fps must be a number`);
      // One-character palette keys, a see-through '.', no pixel without a colour (ART-2).
      errors.push(...drawingKeyErrors(name, s));
    }
    errors.push(...animErrors(name, s));
  }
  for (const [name, b] of Object.entries(blocks)) {
    if (!DRAWING_NAME_RE.test(name)) errors.push(`block ${name}: name must be lower-case letters, digits and _ (starting with a letter, at most 32 characters)`);
    if (!b || typeof b !== 'object') { errors.push(`block ${name}: not a block`); continue; }
    sprite(`block ${name}`, b.art);
    if (!BLOCK_BASES.includes(b.base)) errors.push(`block ${name}: unknown behaviour '${b.base}'`);
  }
  for (const [id, s] of Object.entries(scenery)) {
    if (!R[id]) { errors.push(`scenery ${id}: unknown room`); continue; }
    if (!s || typeof s !== 'object') { errors.push(`scenery ${id}: not an object`); continue; }
    // Sky stops reach canvas addColorStop unchecked in the game (E3-2): a bogus colour saved
    // here threw every frame, so the stops must be hex colours (one or two) at this gate.
    if (s.sky != null && !(Array.isArray(s.sky) && s.sky.length >= 1 && s.sky.length <= 2 && s.sky.every(isHex)))
      errors.push(`scenery ${id}: sky must be one or two hex colours like ['#0b0d1e', '#2a2140']`);
    // A borrowed back wall (likeWall, BGL-5 wave 4) names another room by reference: it must
    // be a room id that exists, or the game would silently draw this room's own bare wall.
    if (s.likeWall != null) {
      if (typeof s.likeWall !== 'string' || !s.likeWall) warnings.push(`scenery ${id}: likeWall must be a room id like 'A2'`);
      else if (!R[s.likeWall]) warnings.push(`scenery ${id}: likeWall '${s.likeWall}' is not a room`);
    }
    if (s.likeWallFit != null && !FIT_MODES.includes(s.likeWallFit)) warnings.push(`scenery ${id}: likeWallFit must be once, stretch, cover or tile`);
    // A non-list items/tiles section used to read as empty here while the preview gate
    // refused it, so art layers vanished at save with no error (E6-7).
    if (s.items !== undefined && !Array.isArray(s.items)) errors.push(`scenery ${id}: items must be a list of pictures`);
    (Array.isArray(s.items) ? s.items : []).forEach((it, i) => {
      if (!it || typeof it !== 'object') { errors.push(`scenery ${id} #${i + 1}: not an item`); return; }
      const where = `scenery ${id} #${i + 1}`;
      if (it.effect != null) {
        if (typeof it.effect !== 'string' || !Object.hasOwn(EFFECTS, it.effect)) errors.push(`${where}: unknown effect '${it.effect}'`);
        if (it.tint != null && (typeof it.tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(it.tint))) errors.push(`${where}: tint must be a six digit hex colour`);
        if (it.art != null) sprite(where, it.art);
      } else sprite(where, it.art);
      if (!LAYERS.includes(it.layer)) errors.push(`scenery ${id} #${i + 1}: layer must be sky, back or front`);
      if (!Number.isFinite(it.x) || !Number.isFinite(it.y)) errors.push(`scenery ${id} #${i + 1}: needs a position`);
      // An item's own fps reaches the frame maths unchecked (E3-4: a string indexed frames[NaN]
      // and threw every frame); the other numeric settings are "must be a number" for the same reason.
      // The downward spacing was never checked before the game read anything unusable as
      // "only once", so it stays a warning; `npm run check` and sharing still refuse it.
      if (it.repeatY !== undefined && !Number.isFinite(it.repeatY)) warnings.push(`${where}: repeatY must be a number`);
      for (const k of ['fps', 'scale', 'alpha', 'depth', 'repeat'])
        if (it[k] != null && !Number.isFinite(it[k])) errors.push(`${where}: ${k} must be a number`);
      // Repeat spacing has one floor everywhere (BGL-7: 0 = only once, otherwise 1..4096 px);
      // below 1 the editor and the game stamped at different spacings and tiny values flooded
      // the frame. The fit mode is an enum for the same reason (BGL-2).
      if (it.fit != null && !FIT_MODES.includes(it.fit)) warnings.push(`${where}: fit must be once, stretch, cover or tile`);
      for (const k of ['repeat', 'repeatY']) {
        const v = it[k];
        if (v != null && Number.isFinite(v) && (v < 0 || (v > 0 && v < 1) || v > REPEAT_MAX))
          warnings.push(`${where}: ${k} must be 0 (only once) or between 1 and ${REPEAT_MAX}`);
      }
      // A picture the game never shows is as good as lost (BGL-8): outside the room, or in it but
      // never on screen at its depth (itemLost: the same rule the editor uses, so overhang,
      // repeats and room-fitting pictures stay legal). Only when the size is known.
      if (Number.isFinite(it.x) && Number.isFinite(it.y) && R[id]) {
        let iw = 0, ih = 0;
        if (typeof it.effect === 'string' && Object.hasOwn(EFFECTS, it.effect)) { iw = EFFECTS[it.effect].w; ih = EFFECTS[it.effect].h; }
        else if (typeof it.art === 'string' && art[it.art] && !framesBad(art[it.art].frames)) { iw = art[it.art].frames[0][0].length; ih = art[it.art].frames[0].length; }
        const lost = itemLost(it, iw, ih, R[id].w * TILE, R[id].h * TILE);
        // A sliver still reaches the screen (under MIN_SHOWN_PX of it), so only the truly
        // unseen get "never"/"outside" — the words must stay true (V6-backdrops-3).
        const shownPx = lost ? itemShownPx(it, iw, ih, R[id].w * TILE, R[id].h * TILE) : 0;
        if (lost === 'outside') warnings.push(shownPx > 0
          ? `${where}: the picture at ${it.x},${it.y} shows at most ${shownPx} px on screen — bring it in to show it properly`
          : `${where}: the picture at ${it.x},${it.y} is outside the room — bring it inside or remove it`);
        if (lost === 'unseen') warnings.push(shownPx > 0
          ? `${where}: the picture at ${it.x},${it.y} shows at most ${shownPx} px on screen at its depth — bring it in, or set its Depth to "Moves with the room"`
          : `${where}: the picture at ${it.x},${it.y} never shows on screen at its depth — bring it in, or set its Depth to "Moves with the room"`);
      }
    });
    // All three look flags are booleans at both gates (E7-7: the preview gate already refused
    // non-boolean hideSky/hideWall, but this gate let "yes"/1 through, so an author-valid
    // shared file was refused at preview for a file the save accepted).
    for (const flag of ['hideSky', 'hideWall', 'edgeShadows'])
      if (s[flag] !== undefined && typeof s[flag] !== 'boolean') errors.push(`scenery ${id}: ${flag} must be true or false`);
    if (s.tiles !== undefined && !isObj(s.tiles)) errors.push(`scenery ${id}: tiles must be a list of named blocks`);
    for (const [at, name] of Object.entries(isObj(s.tiles) ? s.tiles : {})) {
      const m = /^(\d+),(\d+)$/.exec(at);
      if (!m || +m[1] >= R[id].w || +m[2] >= R[id].h) errors.push(`scenery ${id}: block '${name}' outside the room at ${at}`);
      if (!blocks[name]) errors.push(`scenery ${id}: no block called '${name}' at ${at}`);
    }
  }
  for (const [target, name] of Object.entries(reskins)) {
    // Lower-case only (no /i): the game looks reskins up by exact lower-case key (E6-9).
    if (!/^[a-z][a-z0-9_]*$/.test(target)) errors.push(`reskin ${target}: not a sprite or enemy name`);
    sprite(`reskin ${target}`, name);
  }
  // Every raw foe entry must be usable by the game (customFoes() silently drops the rest):
  // a glyph from the shared pool (digits 1-9, then spare letters; ENT-4), a proven behaviour,
  // and a drawing that exists when one is named. A foe with no drawing named keeps the base
  // behaviour's art, exactly as the Enemy editor saves it.
  for (const [glyph, f] of Object.entries(foes)) {
    if (!FOE_GLYPH_POOL.includes(glyph) || glyph.length !== 1) { errors.push(`enemy ${glyph}: glyph must be one of ${FOE_GLYPH_POOL.split('').join(' ')}`); continue; }
    if (!isObj(f)) { errors.push(`enemy ${glyph}: not an enemy`); continue; }
    if (f.name != null && typeof f.name !== 'string') errors.push(`enemy ${glyph}: name must be text`);
    if (!FOE_BASES.includes(f.base)) errors.push(`enemy ${glyph}: unknown behaviour '${f.base}' (${FOE_BASES.join(', ')})`);
    if (f.sprite != null && f.sprite !== '' && (typeof f.sprite !== 'string' || !art[f.sprite])) errors.push(`enemy ${glyph}: no drawing called '${f.sprite}'`);
  }
  for (const f of customFoes()) {
    if (f.size != null && !(Number.isInteger(f.size) && f.size >= 1 && f.size <= 4)) errors.push(`enemy ${f.glyph}: size must be 1 to 4`);
    // Health by tier (ENT-1): the same cap the editors offer and the game plays.
    const cap = foeHpCap(f);
    if (f.hp != null && !(Number.isFinite(f.hp) && f.hp >= 1 && f.hp <= cap)) (cap === 999 ? errors : warnings).push(`enemy ${f.glyph}: health must be 1 to ${cap}${cap === 99 ? ' for an enemy (a mini-boss or boss can have 1 to 999)' : ''}`);
    if (f.tier != null && !['enemy', 'mini', 'boss'].includes(f.tier)) warnings.push(`enemy ${f.glyph}: kind must be enemy, mini or boss`);
    if (f.reward != null && f.reward !== 'vessel') warnings.push(`enemy ${f.glyph}: reward must be a heart piece (vessel)`);
    // A vessel reward on a non-mini is dormant data (V1-entities-2): kept, unused until mini.
    if (f.hpDormant != null && !(Number.isInteger(f.hpDormant) && f.hpDormant >= 1 && f.hpDormant <= 999)) warnings.push(`enemy ${f.glyph}: dormant health must be 1 to 999`);
    if (f.speed != null && !(Number.isFinite(f.speed) && f.speed >= 0.5 && f.speed <= 2)) errors.push(`enemy ${f.glyph}: speed must be 0.5 to 2`);
    if (f.damage != null && !(Number.isInteger(f.damage) && f.damage >= 1 && f.damage <= 3)) errors.push(`enemy ${f.glyph}: damage must be 1 to 3`);
    if (f.fight != null) checkFight(f, errors, warnings);
  }
  // A new room's own music and ambience (the editor's Sound section): known game tracks and
  // room sounds only, so a typo can never reach the game as a silent or wrong room.
  for (const [id, def] of Object.entries(isObj(CUSTOM.rooms) ? CUSTOM.rooms : {})) {
    errors.push(...roomSoundErrors(id, def));
    // One of the game's bosses in a new room (the Room editor's Boss setting).
    if (def && def.boss != null && !GAME_BOSSES.includes(def.boss)) errors.push(`${id}: unknown boss '${def.boss}'`);
    if (def && def.traps != null) errors.push(...trapErrors(id, def.traps, R[id]));
    if (def && def.entries != null) errors.push(...entryErrors(id, def, R));
    if (def && def.foeParams != null) warnings.push(...foeParamErrors(id, def, R[id]));
    if (def) errors.push(...paramErrors(id, def), ...travelErrors(id, def, R));
  }
  for (const [id, def] of Object.entries(isObj(CUSTOM.overrides) ? CUSTOM.overrides : {})) {
    if (def) errors.push(...paramErrors(id, def), ...travelErrors(id, def, R));
    if (def && def.foeParams != null) warnings.push(...foeParamErrors(id, def, R[id]));
  }
}

// Lifts and hatches (params j / u, { to: room }) must go to a room that exists, on the same map:
// the game parses the target when the player rides it, and an unknown room threw there
// (NEW-rooms-data-4). These are the `to` fields editor/shared/room-refs.js lists as room
// references in params (tests/editor/room-refs.test.mjs keeps the two lists equal; the author
// tool runs in sandboxes holding only js/ and tools/, so it cannot import that file).
export const TRAVEL_GLYPHS = { j: 'lift', u: 'hatch' };
export function travelErrors(id, def, R) {
  const out = [];
  if (!isObj(def) || !isObj(def.params)) return out;
  for (const glyph of Object.keys(TRAVEL_GLYPHS)) {
    if (!Array.isArray(def.params[glyph])) continue;
    def.params[glyph].forEach((p, i) => {
      if (!isObj(p) || p.to === undefined) return;
      const where = `${id}: params.${glyph}[${i}] (${TRAVEL_GLYPHS[glyph]})`;
      if (typeof p.to !== 'string' || !R[p.to]) out.push(`${where} goes to unknown room '${p.to}'`);
      else if (worldOf(p.to) !== worldOf(id)) out.push(`${where} goes to ${p.to}, on a different map`);
    });
  }
  return out;
}

// A room's params lists (one setting per glyph in reading order, js/works/run.js): every
// named value is a list. A bare string or object here made the game's spawn/read code and
// the Text editor read it as characters or keys instead of entries (E4-7).
export function paramErrors(id, def) {
  const out = [];
  if (def.params == null) return out;
  if (!isObj(def.params)) return [`${id}: params must be an object of named lists`];
  for (const [k, v] of Object.entries(def.params))
    if (k.length === 1 && v !== undefined && !Array.isArray(v)) out.push(`${id}: params.${k} must be a list (one setting per ${k} in reading order)`);
  return out;
}

// A new room's entries (where the player lands entering from another room): [col, row] of
// whole tiles inside the room, keyed by a room on the same map (E4-5). Anything else was
// stored unchecked and spawned the player outside the room (or at NaN).
export function entryErrors(id, def, R) {
  const out = [];
  if (!isObj(def.entries)) return [`${id}: entries must be an object like { A2: [18, 114] }`];
  const g = R && R[id];
  for (const [from, ex] of Object.entries(def.entries)) {
    const where = `${id}: entries[${from}]`;
    if (!RECTS[from]) { out.push(`${where}: unknown room '${from}'`); continue; }
    if (worldOf(from) !== worldOf(id)) { out.push(`${where}: '${from}' is on a different map`); continue; }
    if (!Array.isArray(ex) || ex.length !== 2 || !ex.every(Number.isInteger)) { out.push(`${where}: must be [col, row] whole tiles`); continue; }
    if (g && (ex[0] < 0 || ex[1] < 0 || ex[0] >= g.w || ex[1] >= g.h)) out.push(`${where}: [${ex[0]}, ${ex[1]}] is outside the room (${g.w} x ${g.h})`);
  }
  return out;
}

// A new room's trap machines (the Room editor's Traps settings; js/works/world/traps.js reads this
// exact shape): known kinds, every number in room tiles and inside the room, spike bands and
// lantern panes well-formed. c may be a half tile (B14's bells hang at 68.5), the rest are tiles.
export function trapErrors(id, traps, rect) {
  const out = [];
  if (!Array.isArray(traps)) return [`${id} traps: must be a list of trap machines`];
  const cols = rect ? rect.w : Infinity, rows = rect ? rect.h : Infinity;
  const inRoom = (v, max) => Number.isFinite(v) && v >= 0 && v <= max;
  traps.forEach((t, i) => {
    const at = `${id} trap ${i + 1}`;
    if (!t || typeof t !== 'object' || Array.isArray(t)) { out.push(`${at}: not a trap machine`); return; }
    if (!TRAP_RULES[t.kind]) { out.push(`${at}: unknown trap kind '${t.kind}' (metronome, lantern or bell)`); return; }
    if (!inRoom(t.c, cols) || !inRoom(t.r, rows)) out.push(`${at}: its place (${t.c}, ${t.r}) is outside the room`);
    if (t.kind === 'metronome') {
      if (!Number.isInteger(t.row) || t.row < 0 || t.row >= rows) out.push(`${at}: the spike row must be a row of the room`);
      if (!Array.isArray(t.bands) || !t.bands.length) out.push(`${at}: needs spike bands like [[8, 12], [15, 19]]`);
      else for (const b of t.bands) {
        if (!Array.isArray(b) || b.length !== 2 || !Number.isInteger(b[0]) || !Number.isInteger(b[1]) || b[0] < 0 || b[1] >= cols || b[1] <= b[0])
          out.push(`${at}: bad spike band ${JSON.stringify(b)} (two tile columns inside the room, like [8, 12])`);
      }
    }
    if (t.kind === 'lantern') {
      const p = t.panes || {};
      if (!Number.isInteger(p.c0) || !Number.isInteger(p.c1) || !Number.isInteger(p.r) || !Number.isInteger(p.w)
        || p.c0 < 0 || p.c1 >= cols || p.c1 < p.c0 || p.r < 0 || p.r >= rows || p.w < 1)
        out.push(`${at}: its panes need a start and end column, a row and a width in tiles (like B14's panes over the slag pit)`);
    }
  });
  return out;
}

// A boss's fight plan (editor/bosses/): 1-3 phases, each starting at a health fraction
// (1, then falling), each with 1-12 moves from the catalogue in js/works/bosses/moves.js, with
// sane counts and pauses. A plan on an enemy/mini-boss is dormant (ENT-2): kept in the data,
// unused by the game until the kind is boss again — its shape is still checked here.
export function checkFight(f, errors, warnings = errors) {
  const where = `enemy ${f.glyph}: boss fight`;
  const fight = f.fight;
  if (!fight || typeof fight !== 'object' || Array.isArray(fight) || !Array.isArray(fight.phases)) {
    warnings.push(`${where}: needs phases, a list of 1 to ${BOSS_FIGHT_LIMITS.maxPhases}`); return;
  }
  if (fight.phases.length < 1 || fight.phases.length > BOSS_FIGHT_LIMITS.maxPhases) {
    warnings.push(`${where}: phase count must be 1 to ${BOSS_FIGHT_LIMITS.maxPhases}`); return;
  }
  let prev = Infinity;
  fight.phases.forEach((p, i) => {
    const at = `${where}, phase ${i + 1}`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) { warnings.push(`${at}: not a phase`); return; }
    if (!Number.isFinite(p.from)) warnings.push(`${at}: needs a start health fraction (from)`);
    else {
      if (i === 0 && p.from !== 1) warnings.push(`${at}: the first phase starts at full health (from 1)`);
      if (i > 0 && !(p.from >= BOSS_FIGHT_LIMITS.minFrom && p.from <= BOSS_FIGHT_LIMITS.maxFrom)) warnings.push(`${at}: start health must be ${BOSS_FIGHT_LIMITS.minFrom} to ${BOSS_FIGHT_LIMITS.maxFrom}`);
      if (!(p.from < prev)) warnings.push(`${at}: phases must start at lower health each time`);
      prev = p.from;
    }
    if (!Array.isArray(p.moves) || !p.moves.length) { warnings.push(`${at}: needs moves`); return; }
    if (p.moves.length > BOSS_FIGHT_LIMITS.maxMoves) warnings.push(`${at}: at most ${BOSS_FIGHT_LIMITS.maxMoves} moves per phase`);
    p.moves.forEach((mv, j) => {
      const mat = `${at}, move ${j + 1}`;
      if (!mv || typeof mv !== 'object' || Array.isArray(mv)) { warnings.push(`${mat}: not a move`); return; }
      const spec = BOSS_MOVES[mv.move];
      if (!spec) { warnings.push(`${mat}: unknown move '${mv.move}'`); return; }
      if (spec.nLabel) {
        if (mv.n != null) {
          const okN = spec.integer ? Number.isInteger(mv.n) : Number.isFinite(mv.n);
          if (!okN || mv.n < spec.min || mv.n > spec.max) warnings.push(`${mat}: ${spec.nLabel.toLowerCase()} must be ${spec.min} to ${spec.max}`);
        }
      } else if (mv.n != null) warnings.push(`${mat}: '${spec.label}' takes no count`);
      if (mv.wait != null && !(Number.isFinite(mv.wait) && mv.wait >= 0 && mv.wait <= BOSS_FIGHT_LIMITS.maxPause)) {
        warnings.push(`${mat}: pause after must be 0 to ${BOSS_FIGHT_LIMITS.maxPause} seconds`);
      }
    });
  });
}

// Per-placement foe tunings (ENT-7 data half): rooms[id].foeParams[glyph] is a list with one
// {hp?, speed?, damage?} per placement of that glyph in reading order. Shape and ranges are the
// runtime's (roles.js applies only valid fields); the list length is checked against the room's
// painted placements when the grid is known.
export function foeParamErrors(id, def, grid) {
  const out = [];
  if (!isObj(def) || def.foeParams == null) return out;
  if (!isObj(def.foeParams)) return [`${id}: foeParams must be an object of per-enemy settings lists`];
  for (const [glyph, list] of Object.entries(def.foeParams)) {
    const where = `${id}: foeParams.${glyph}`;
    if (!FOE_GLYPH_POOL.includes(glyph) || glyph.length !== 1) { out.push(`${where}: not an editor enemy glyph`); continue; }
    // (Whether the glyph's foe is defined is the map check's job — allowedGlyphs/copyMap.)
    if (!Array.isArray(list)) { out.push(`${where}: must be a list (one setting per ${glyph} in reading order)`); continue; }
    list.forEach((p, i) => {
      if (!isObj(p)) { out.push(`${where}[${i}]: must be a settings object like {hp: 10, speed: 1.5}`); return; }
      for (const k of Object.keys(p)) if (!['hp', 'speed', 'damage'].includes(k)) out.push(`${where}[${i}]: unknown setting '${k}' (hp, speed, damage)`);
      if (p.hp != null && !(Number.isInteger(p.hp) && p.hp >= 1 && p.hp <= 999)) out.push(`${where}[${i}]: health must be 1 to 999`);
      if (p.speed != null && !(Number.isFinite(p.speed) && p.speed >= 0.5 && p.speed <= 2)) out.push(`${where}[${i}]: speed must be 0.5 to 2`);
      if (p.damage != null && !(Number.isInteger(p.damage) && p.damage >= 1 && p.damage <= 3)) out.push(`${where}[${i}]: damage must be 1 to 3`);
    });
    if (grid) {
      let placed = 0;
      for (let r = 0; r < grid.h; r++) for (let c = 0; c < grid.w; c++) if (grid.at(c, r) === glyph) placed++;
      if (placed === 0) out.push(`${where}: the room places no ${glyph} to tune`);
      else if (list.length !== placed) out.push(`${where}: has ${list.length} settings for ${placed} placed ${glyph} (one per placement, in reading order)`);
    }
  }
  return out;
}

// The door audit (door-rules.mjs, part of npm run check) on every room made or repainted in
// the editors, said in plain words while the person can still fix it. A gate with air past its
// ends already has its own warning in checkArt.
export function checkClosers(R, table, warnings) {
  const custom = customRoomIds(), repainted = Object.keys(isObj(CUSTOM.overrides) ? CUSTOM.overrides : {}).filter(id => R[id] && !custom.includes(id));
  for (const id of [...custom, ...repainted]) {
    const g = R[id];
    if (!g || !g.lines) continue;
    const found = auditRoom(id, g.lines(), table[id] || []);
    for (const { door, what } of found ? found.issues : []) {
      const to = door.split('->')[1];
      if (what.startsWith('closed door can be bypassed')) warnings.push(`${id}: the boss gate or shutter does not close off the door to ${to}, you can get around it — paint rock so the only way to that door goes through it`);
      else if (what.startsWith('a shutter door with no closer')) warnings.push(`${id}: the shutter door to ${to} has no shutter tiles in its doorway — paint them there, or make it an ordinary door`);
      else if (what === 'opened door is not traversable') warnings.push(`${id}: the door to ${to} stays blocked even with its gate open — clear the rock just behind the gate`);
      else if (door.includes(' shutter ')) warnings.push(`${id}: a shutter does not seal — paint rock directly past both ends of it`);
    }
  }
}
