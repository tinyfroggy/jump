// The room editor's data (js/works/custom.js) in the map author tool: new rooms become grids before
// the doors are carved, their doors join DOOR_SPECS, and repainted shipped rooms replace the
// generated grid after the density pass and the Vessels (their doors are carved again on top, so an
// editor can never block a door). Every problem is pushed to `errors` in the author tool's words.
import { room } from './world.mjs';
import { CUSTOM, customRoomIds, customFoes } from '../../js/works/custom.js';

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
