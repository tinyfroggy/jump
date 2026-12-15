// The room editor's data (js/works/custom/custom.js) in the map author tool: new rooms become grids before
// the doors are carved, their doors join DOOR_SPECS, and repainted shipped rooms replace the
// generated grid after the density pass and the Vessels (their doors are carved again on top, so an
// editor can never block a door). Every problem is pushed to `errors` in the author tool's words.
import { room } from './world.mjs';
import { CUSTOM, customRoomIds, customFoes, BLOCK_BASES, worldOf, WORLD_RE, MAIN_WORLD, GAME_BOSSES } from '../../js/works/custom/custom.js';
import { RECTS } from '../../js/works/world/layout.js';
import { roomSoundErrors } from '../../js/works/world/room-sound.js';
import { BOSS_MOVES, BOSS_FIGHT_LIMITS } from '../../js/works/bosses/moves.js';
import { TRAP_RULES } from '../../js/works/world/traps.js';
import { EFFECTS } from '../../js/works/art/astra/library.js';
import { animErrors } from '../../js/works/custom/art-anim.js';

// Glyphs an editor may place: collision tiles, entities and the editors' own foes (digits).
const BASE_GLYPHS = '#.%X=^v<>~AGHY:rnoSlgmkjuicpeatqhfwzdbyxsRMBLKPFV';
export const allowedGlyphs = () => new Set([...BASE_GLYPHS, ...customFoes().map(f => f.glyph)]);

// Aerial foes with a body bigger than one tile: glyph -> [width, height] in pixels. Such a body is
// centred on its tile's middle (AIR_CENTRED in js/works/foes/roles.js, which run.js parseRoom uses: the foe's
// bottom is the tile's middle plus half the height), so the whole box must be open air: every tile it
// touches must exist and not be solid.
export const AIR_BODIES = { z: [22, 32], s: [24, 32], M: [26, 26], L: [26, 34] }; // z: wk_veil; s: wk_spindle; M: wk_moth (Ink Nautilus); L: wk_lantern (Spine Lantern)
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
export const GROUND_BODIES = { d: [30, 22], b: [24, 40], y: [32, 32], x: [26, 38], R: [26, 38], B: [28, 34], V: [28, 42] }; // d: wk_hound; b: wk_cantor; y: wk_mimic; x: wk_censer; R: wk_reaver; B: wk_kiln (Tithe-Bearer); V: wk_peacock (Vesper Peacock)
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
const isStart = id => !!(CUSTOM.rooms[id] && CUSTOM.rooms[id].start === true && worldOf(id) !== MAIN_WORLD);

// Separate maps: a valid id, exactly one start room each with exactly one P, and no two rooms of
// one map on the same cells. (Rooms of different maps may share cells: each map has its own grid.)
function checkWorlds(errors) {
  const starts = {};
  for (const id of customRoomIds()) {
    const r = CUSTOM.rooms[id];
    if (r.world !== undefined && (typeof r.world !== 'string' || !WORLD_RE.test(r.world))) errors.push(`${id}: map id '${r.world}' must be lower-case letters, digits and dashes`);
    if (r.start === true && worldOf(id) === MAIN_WORLD) errors.push(`${id}: only a separate map has a start room (The Unending Works starts in A1)`);
    if (r.start === true && worldOf(id) !== MAIN_WORLD) (starts[worldOf(id)] || (starts[worldOf(id)] = [])).push(id);
  }
  const worlds = new Set(customRoomIds().map(worldOf).filter(w => w !== MAIN_WORLD));
  for (const w of worlds) {
    const list = starts[w] || [];
    if (list.length !== 1) { errors.push(`map ${w}: it needs exactly one start room (has ${list.length ? list.join(', ') : 'none'})`); continue; }
    const map = CUSTOM.rooms[list[0]].map || [];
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
  checkWorlds(errors);
  for (const id of customRoomIds()) {
    if (R[id]) { errors.push(`${id}: a shipped room already has this id`); continue; }
    copyMap(id, room(id), CUSTOM.rooms[id].map, errors);
  }
  for (const id of Object.keys(CUSTOM.rooms)) if (!customRoomIds().includes(id)) errors.push(`${id}: a new room id is a district letter A, B or C and a number (A9, B12)`);
}

// Extra doors: [a, b, opts], appended to the author tool's DOOR_SPECS.
export function customDoors(R, errors) {
  const out = [];
  for (const d of CUSTOM.doors || []) {
    const [a, b, o] = d || [];
    if (!R[a] || !R[b]) { errors.push(`door ${a}-${b}: unknown room`); continue; }
    if (worldOf(a) !== worldOf(b)) { errors.push(`door ${a}-${b}: the rooms are on different maps`); continue; }
    out.push([a, b, { ...(o && typeof o === 'object' ? { cell: o.cell, off: o.off, size: o.size } : {}), deep: true }]);
  }
  return out;
}

// Repainted shipped rooms. Call after the density pass and stampVessels, before validation.
export function applyOverrides(R, table, errors) {
  for (const [id, o] of Object.entries(CUSTOM.overrides || {})) {
    if (!R[id] || customRoomIds().includes(id)) { errors.push(`${id}: an override needs a shipped room`); continue; }
    const g = R[id];
    if (!copyMap(id, g, o.map, errors)) continue;
    for (const t of table[id] || []) for (let k = t.a; k <= t.b; k++) {
      const vert = t.side === 'L' || t.side === 'R';
      const c = vert ? t.wall : k, r = vert ? k : t.wall;
      g.set(c, r, t.shutter ? 'H' : '.');
      const ic = c + (t.side === 'L' ? 1 : t.side === 'R' ? -1 : 0), ir = r + (t.side === 'T' ? 1 : t.side === 'B' ? -1 : 0);
      if ('#%XAG'.includes(g.at(ic, ir))) errors.push(`${id}: rock behind door ${t.side}->${t.to} at ${ic},${ir}`);
    }
  }
}

// The art side: scenery, blocks and reskins only change pictures, so these checks only make sure
// every name they use exists (a missing drawing would be silently invisible in the game).
const LAYERS = ['sky', 'back', 'front'];
export function checkArt(R, errors) {
  const art = CUSTOM.sprites || {};
  const sprite = (where, name) => { if (!art[name]) errors.push(`${where}: no drawing called '${name}'`); };
  // Animation tags and frame times (editor/art/, js/works/custom/art-anim.js).
  for (const [name, s] of Object.entries(art)) errors.push(...animErrors(name, s));
  for (const [name, b] of Object.entries(CUSTOM.blocks || {})) {
    if (!b || typeof b !== 'object') { errors.push(`block ${name}: not a block`); continue; }
    sprite(`block ${name}`, b.art);
    if (!BLOCK_BASES.includes(b.base)) errors.push(`block ${name}: unknown behaviour '${b.base}'`);
  }
  for (const [id, s] of Object.entries(CUSTOM.scenery || {})) {
    if (!R[id]) { errors.push(`scenery ${id}: unknown room`); continue; }
    if (!s || typeof s !== 'object') { errors.push(`scenery ${id}: not an object`); continue; }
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
    });
    if (s.edgeShadows != null && typeof s.edgeShadows !== 'boolean') errors.push(`scenery ${id}: edgeShadows must be true or false`);
    for (const [at, name] of Object.entries(s.tiles || {})) {
      const m = /^(\d+),(\d+)$/.exec(at);
      if (!m || +m[1] >= R[id].w || +m[2] >= R[id].h) errors.push(`scenery ${id}: block '${name}' outside the room at ${at}`);
      if (!(CUSTOM.blocks || {})[name]) errors.push(`scenery ${id}: no block called '${name}' at ${at}`);
    }
  }
  for (const [target, name] of Object.entries(CUSTOM.reskins || {})) {
    if (!/^[a-z][a-z0-9_]*$/i.test(target)) errors.push(`reskin ${target}: not a sprite or enemy name`);
    sprite(`reskin ${target}`, name);
  }
  for (const f of customFoes()) {
    if (f.size != null && !(Number.isInteger(f.size) && f.size >= 1 && f.size <= 4)) errors.push(`enemy ${f.glyph}: size must be 1 to 4`);
    if (f.hp != null && !(Number.isFinite(f.hp) && f.hp >= 1 && f.hp <= 999)) errors.push(`enemy ${f.glyph}: health must be 1 to 999`);
    if (f.speed != null && !(Number.isFinite(f.speed) && f.speed >= 0.5 && f.speed <= 2)) errors.push(`enemy ${f.glyph}: speed must be 0.5 to 2`);
    if (f.damage != null && !(Number.isInteger(f.damage) && f.damage >= 1 && f.damage <= 3)) errors.push(`enemy ${f.glyph}: damage must be 1 to 3`);
    if (f.fight != null) checkFight(f, errors);
  }
  // A new room's own music and ambience (the editor's Sound section): known game tracks and
  // room sounds only, so a typo can never reach the game as a silent or wrong room.
  for (const [id, def] of Object.entries(CUSTOM.rooms || {})) {
    errors.push(...roomSoundErrors(id, def));
    // One of the game's bosses in a new room (the Room editor's Boss setting).
    if (def && def.boss != null && !GAME_BOSSES.includes(def.boss)) errors.push(`${id}: unknown boss '${def.boss}'`);
    if (def && def.traps != null) errors.push(...trapErrors(id, def.traps, R[id]));
  }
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
// sane counts and pauses. Only a boss may carry one.
export function checkFight(f, errors) {
  const where = `enemy ${f.glyph}: boss fight`;
  const fight = f.fight;
  if (!f.boss) { errors.push(`${where}: only a boss can have a fight plan (tick Boss)`); return; }
  if (!fight || typeof fight !== 'object' || Array.isArray(fight) || !Array.isArray(fight.phases)) {
    errors.push(`${where}: needs phases, a list of 1 to ${BOSS_FIGHT_LIMITS.maxPhases}`); return;
  }
  if (fight.phases.length < 1 || fight.phases.length > BOSS_FIGHT_LIMITS.maxPhases) {
    errors.push(`${where}: phase count must be 1 to ${BOSS_FIGHT_LIMITS.maxPhases}`); return;
  }
  let prev = Infinity;
  fight.phases.forEach((p, i) => {
    const at = `${where}, phase ${i + 1}`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) { errors.push(`${at}: not a phase`); return; }
    if (!Number.isFinite(p.from)) errors.push(`${at}: needs a start health fraction (from)`);
    else {
      if (i === 0 && p.from !== 1) errors.push(`${at}: the first phase starts at full health (from 1)`);
      if (i > 0 && !(p.from >= BOSS_FIGHT_LIMITS.minFrom && p.from <= BOSS_FIGHT_LIMITS.maxFrom)) errors.push(`${at}: start health must be ${BOSS_FIGHT_LIMITS.minFrom} to ${BOSS_FIGHT_LIMITS.maxFrom}`);
      if (!(p.from < prev)) errors.push(`${at}: phases must start at lower health each time`);
      prev = p.from;
    }
    if (!Array.isArray(p.moves) || !p.moves.length) { errors.push(`${at}: needs moves`); return; }
    if (p.moves.length > BOSS_FIGHT_LIMITS.maxMoves) errors.push(`${at}: at most ${BOSS_FIGHT_LIMITS.maxMoves} moves per phase`);
    p.moves.forEach((mv, j) => {
      const mat = `${at}, move ${j + 1}`;
      if (!mv || typeof mv !== 'object' || Array.isArray(mv)) { errors.push(`${mat}: not a move`); return; }
      const spec = BOSS_MOVES[mv.move];
      if (!spec) { errors.push(`${mat}: unknown move '${mv.move}'`); return; }
      if (spec.nLabel) {
        if (mv.n != null) {
          const okN = spec.integer ? Number.isInteger(mv.n) : Number.isFinite(mv.n);
          if (!okN || mv.n < spec.min || mv.n > spec.max) errors.push(`${mat}: ${spec.nLabel.toLowerCase()} must be ${spec.min} to ${spec.max}`);
        }
      } else if (mv.n != null) errors.push(`${mat}: '${spec.label}' takes no count`);
      if (mv.wait != null && !(Number.isFinite(mv.wait) && mv.wait >= 0 && mv.wait <= BOSS_FIGHT_LIMITS.maxPause)) {
        errors.push(`${mat}: pause after must be 0 to ${BOSS_FIGHT_LIMITS.maxPause} seconds`);
      }
    });
  });
}
