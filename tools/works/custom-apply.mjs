// The room editor's data (js/works/custom.js) in the map author tool: new rooms become grids before
// the doors are carved, their doors join DOOR_SPECS, and repainted shipped rooms replace the
// generated grid after the density pass and the Vessels (their doors are carved again on top, so an
// editor can never block a door). Every problem is pushed to `errors` in the author tool's words.
import { room } from './world.mjs';
import { CUSTOM, customRoomIds, customFoes, BLOCK_BASES } from '../../js/works/custom.js';
import { BOSS_MOVES, BOSS_FIGHT_LIMITS } from '../../js/works/boss-moves.js';

// Glyphs an editor may place: collision tiles, entities and the editors' own foes (digits).
const BASE_GLYPHS = '#.%X=^v<>~AGHY:rnoSlgmkjuicpeatqhfwKP';
export const allowedGlyphs = () => new Set([...BASE_GLYPHS, ...customFoes().map(f => f.glyph)]);

function copyMap(id, g, map, errors) {
  if (!Array.isArray(map) || map.length !== g.h || map.some(l => typeof l !== 'string' || l.length !== g.w)) {
    errors.push(`${id}: the map must be ${g.w} x ${g.h} tiles (${g.w / 30} x ${g.h / 17} cells)`);
    return false;
  }
  const ok = allowedGlyphs();
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const ch = map[r][c];
    if (!ok.has(ch)) { errors.push(`${id}: unknown tile '${ch}' at ${c},${r}`); return false; }
    if (ch === 'P' && id !== 'A1') { errors.push(`${id}: the wake spawn P belongs to A1 only`); return false; }
    g.set(c, r, ch);
  }
  return true;
}

// New rooms: a grid per room from its painted map. Call before the doors are carved.
export function buildCustomRooms(R, errors) {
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
      sprite(`scenery ${id} #${i + 1}`, it.art);
      if (!LAYERS.includes(it.layer)) errors.push(`scenery ${id} #${i + 1}: layer must be sky, back or front`);
      if (!Number.isFinite(it.x) || !Number.isFinite(it.y)) errors.push(`scenery ${id} #${i + 1}: needs a position`);
    });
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
    if (f.fight != null) checkFight(f, errors);
  }
}

// A boss's fight plan (editor/bosses.html): 1-3 phases, each starting at a health fraction
// (1, then falling), each with 1-12 moves from the catalogue in js/works/boss-moves.js, with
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
