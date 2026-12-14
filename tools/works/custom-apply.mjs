// The room editor's data (js/works/custom.js) in the map author tool: new rooms become grids before
// the doors are carved, their doors join DOOR_SPECS, and repainted shipped rooms replace the
// generated grid after the density pass and the Vessels (their doors are carved again on top, so an
// editor can never block a door). Every problem is pushed to `errors` in the author tool's words.
import { room } from './world.mjs';
import { CUSTOM, customRoomIds, customFoes, BLOCK_BASES } from '../../js/works/custom.js';
import { EFFECTS } from '../../js/works/art/astra/library.js';

// Glyphs an editor may place: collision tiles, entities and the editors' own foes (digits).
const BASE_GLYPHS = '#.%X=^v<>~AGHY:rnoSlgmkjuicpeatqhfwzdbyxsRMKP';
export const allowedGlyphs = () => new Set([...BASE_GLYPHS, ...customFoes().map(f => f.glyph)]);

// Aerial foes with a body bigger than one tile: glyph -> [width, height] in pixels. Such a body is
// centred on its tile's middle (AIR_CENTRED in js/works/foes.js, which run.js parseRoom uses: the foe's
// bottom is the tile's middle plus half the height), so the whole box must be open air: every tile it
// touches must exist and not be solid.
export const AIR_BODIES = { z: [22, 32], s: [24, 32], M: [26, 26] }; // z: wk_veil, the Veil Saint; s: wk_spindle, the Spindle Weaver; M: wk_moth, the Ledger Moth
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
export const GROUND_BODIES = { d: [30, 22], b: [24, 40], y: [32, 32], x: [26, 38], R: [26, 38] }; // d: wk_hound, the Bell Hound; b: wk_cantor, the Marrow Cantor; y: wk_mimic, the Ossuary Mimic; x: wk_censer, the Censer Warden; R: wk_reaver, the Ink Reaver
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
  }
}
