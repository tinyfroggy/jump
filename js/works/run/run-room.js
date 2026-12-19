// Room parsing, the Works room level and door/entry placement (moved from run.js).
import { TILE } from '../../config.js';
import { RoomLevel } from '../../chapter/room-level.js';
import { ROOMS, DOOR_TABLE } from '../rooms.js';
import { roomBox, SOLID_TILE_SET, wakeSpawn } from '../world/layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED } from '../foes/roles.js';
import { MODULE_IDS } from '../abilities/modules.js';

export const GUN_IDS = ['pistol', 'machinegun', 'rpg', 'sniper'];
export const WEAPON_IDS = new Set(GUN_IDS);
export const MODULE_SET = new Set(MODULE_IDS);

// --- room parsing ------------------------------------------------------------------------
// Doors come from the author tool (DOOR_TABLE): per room { to, side, wall, a, b }. `wall` is the
// local column (L/R) or row (T/B) of the opening tiles; a..b the span along it. Walls can be inside
// an L-shaped room's bounding box, so doors are crossed by position, not by leaving the bounds.
// The shared solid-tile list (js/works/world/layout.js): the editor's door tunnels and the
// author tool's carving use the same set, so no gate accepts a door onto a tile the game
// then collides with (RDA-4).
export const SOLIDS = SOLID_TILE_SET;
// Floor a saved rest may stand on forever: stone, cracked stone, an anchor block, a closed
// shutter (liveMap has already turned 'H' into '#' or '.') or a plank. '%' crumbles away
// 0.45 s after it is stood on (js/chapter/room-level.js CRUMBLE) and 'G' gates open —
// neither can hold a respawn point (S4-2).
export const PERMANENT_FLOOR = new Set(['#', 'X', 'Y', 'A', 'H', '=']);

const parsed = new Map();
export function parseRoom(id) {
  if (parsed.has(id)) return parsed.get(id);
  const def = ROOMS[id];
  if (!def || !def.map) throw new Error(`unknown room ${id}`);
  const map = def.map, rows = map.length, cols = map[0].length;
  const ents = [], counters = {};
  const nth = ch => { counters[ch] = (counters[ch] || 0) + 1; return counters[ch] - 1; };
  const foeNth = ch => { const k = 'foe:' + ch; counters[k] = (counters[k] || 0) + 1; return counters[k] - 1; }; // ENT-7 per-placement index
  const param = ch => { const list = def.params && def.params[ch]; return list ? list[nth(ch)] : undefined; };
  const spawn = wakeSpawn(map); // the last P in reading order — the one helper the door judge shares (V9-COV-1)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = map[r][c], x = c * TILE + TILE / 2, bottom = (r + 1) * TILE, cy = r * TILE + TILE / 2, at = `${id}:${c},${r}`;
    // The Hanged (h) is centred on its glyph tile (bottom = cy + 8, half its 16 px body), so its
    // box top is flush under the ceiling tile above the glyph instead of 3 px inside it. Its
    // chain art probes up to that ceiling (art/actors/claude/hanged.js), so it still reaches.
    if (FOE_OF[ch]) { const fp = def.foeParams && def.foeParams[ch]; const spawn = { kind: FOE_OF[ch], x, bottom: AIR_CENTRED[ch] ? cy + AIR_CENTRED[ch] : ch === 'h' ? cy + 8 : AIR_FOES.has(ch) ? cy + 5 : bottom }; if (fp) { const prm = fp[foeNth(ch)]; if (prm && typeof prm === 'object') spawn.foeParam = prm; } ents.push({ type: 'enemy', spawn }); } // ENT-7
    else if (ch === 'r') ents.push({ type: 'rest', id: `rest:${id}`, x, bottom });
    // A glyph whose params entry is missing (or, for guns/modules, names nothing real)
    // produces no entity at all: kept, a gun/module would be a silent dud that collect()
    // consumes for nothing (S3-10), and the others crash or mislead at use. The param
    // counter still advances per glyph, so later glyphs keep their own params.
    else if (ch === 'n') { const v = param('n'); if (v !== undefined) ents.push({ type: 'npc', npc: v, x, bottom }); }
    else if (ch === 'g') { const w = param('g'); if (WEAPON_IDS.has(w)) ents.push({ type: 'pickup', item: `gun:${w}`, gun: w, id: `gun:${w}`, x, bottom }); }
    else if (ch === 'm') { const m = param('m'); if (MODULE_SET.has(m)) ents.push({ type: 'pickup', item: `module:${m}`, module: m, id: `module:${m}`, x, bottom }); }
    else if (ch === 'k') ents.push({ type: 'pickup', item: 'hook', id: 'hook', x, bottom });
    else if (ch === 'o') ents.push({ type: 'pickup', item: 'vessel', id: `vessel:${id}:${c},${r}`, x, bottom });
    else if (ch === 'l') { const v = param('l'); if (v !== undefined) ents.push({ type: 'lever', flag: v, id: at, x, bottom }); }
    else if (ch === 'j') { const to = (param('j') || {}).to; if (to) ents.push({ type: 'lift', to, x, bottom }); }
    else if (ch === 'u') { const to = (param('u') || {}).to; if (to) ents.push({ type: 'hatch', to, x, bottom }); }
    else if (ch === 'i') { const v = param('i'); if (v !== undefined) ents.push({ type: 'lore', lore: v, x, bottom }); }
    else if (ch === 'F') ents.push({ type: 'goal', x, bottom }); // the finish of a separate map (never in the Works)
    else if (ch === 'S') { const s = param('S'); const text = s && (s.text || s); if (text && String(text).trim()) ents.push({ type: 'sign', text, x, bottom }); }
    else if (ch === 'K') ents.push({ type: 'boss', x, y: cy });
  }
  const doors = (DOOR_TABLE[id] || []).map(d => ({ ...d }));
  const links = Object.fromEntries(doors.map(d => [d.to, d]));
  const box = roomBox(id);
  const info = { id, def, rows, cols, ents, spawn, doors, links, box };
  parsed.set(id, info);
  return info;
}

// The map as the player meets it now: shutters 'H' are rock until their flag, rungs ':' are planks
// after theirs. Entity glyphs stay (they are air to collision).
export function liveMap(info, flags) {
  const cond = info.def.cond || {};
  const hOpen = cond.H && flags.has(cond.H), rungs = cond[':'] && flags.has(cond[':']);
  return info.def.map.map(l => l.replace(/H/g, hOpen ? '.' : '#').replace(/:/g, rungs ? '=' : '.'));
}

export class WorksLevel extends RoomLevel {
  // A stable walkable landing (the Hook refresh and safe footholds): stone or plank under the feet.
  // Under flipped gravity the walkable surface is overhead, so stone above the head counts
  // instead of stone below the feet (standingOnOneway is already gravSign-aware).
  standingFirm(p) {
    if (!p.grounded) return false;
    return p.gravSign === -1
      ? (this.firmOver(p) || this.standingOnOneway(p))
      : (this.firmUnder(p) || this.standingOnOneway(p));
  }
}

// The door in `dst` that pairs with the door `srcDoor` crossed in `src`: two rooms may share
// more than one door (in different screens along their wall), and the entry landing must be
// worked out from the door actually crossed, not whichever door to that room happens to be
// last in the table (RDA-6). Matched by world span along the wall; falls back to the first
// door to `src` (the old links lookup) when none matches.
export function matchingDoor(dst, src, srcDoor) {
  if (!dst || !srcDoor) return null;
  const vert = srcDoor.side === 'L' || srcDoor.side === 'R';
  const span = (info, d) => {
    const o = info.box.ox, oo = info.box.oy;
    return { a: (vert ? oo : o) + d.a, b: (vert ? oo : o) + d.b };
  };
  const want = span(src, srcDoor);
  const found = (dst.doors || []).find(d => {
    if (d.to !== src.id) return false;
    const s = span(dst, d);
    return s.a === want.a && s.b === want.b;
  });
  return found || (dst.links && dst.links[src.id]) || null;
}

// A side door's floor can be a tile higher in this room than in the one left behind: the
// arriving player, kept at the same height, is stood on it instead of left inside it.
export function standOnDoorFloor(level, p) {
  if (!level.rectHitsSolid(p.x, p.y, p.w, p.h)) return;
  const up = Math.floor((p.y + p.h - 0.01) / TILE) * TILE - p.h;
  if (!level.rectHitsSolid(p.x, up, p.w, p.h)) { p.y = up; p.vy = Math.min(p.vy, 0); }
}

// Where a player who came through the door from room `from` stands safely: explicit
// def.entries[from] = [col, row] (the feet cell), else the first floor just inside the opening.
// `door` is the destination-side door actually crossed (matchingDoor); without it, the links
// lookup (last door to `from`) is used, as before.
export function entrySpawn(info, from, door = null) {
  const d = door || info.links[from], map = info.def.map;
  // Gates are OPEN on entry (enterRoom calls setGates(true) before any placement), and the
  // real door crossing keeps the hero's world position and falls through — so a 'G' tile is
  // air to an arriving hero, never a floor to stand on (V7-content-1: a flat gate painted
  // across a ceiling/floor doorway, the placement the checklist teaches). The landing scan
  // therefore passes through gate tiles to the real floor below or beside the hole the hero
  // actually lands on; every judge (reach, entry fairness, Share) reads this one spot.
  const solid = (c, r) => r < 0 || c < 0 || r >= info.rows || c >= info.cols
    || (SOLIDS.has(map[r][c]) && map[r][c] !== 'G') || '^v<>~'.includes(map[r][c]);
  const floorBelow = (c, r0) => {
    for (let r = Math.max(0, r0); r < info.rows - 1; r++) {
      if (solid(c, r)) return null;
      if ((solid(c, r + 1) && !'^v<>~'.includes(map[r + 1][c])) || map[r + 1][c] === '=') return r;
    }
    return null;
  };
  const ex = info.def.entries && info.def.entries[from];
  // A saved entry is [col, row] of whole tiles inside the room; anything else (hand-saved
  // data the gates did not see) falls through to the door's own landing instead of
  // spawning the player outside the room or at NaN (E4-5). An entry standing on an open
  // gate falls through it to the landing below, exactly as the placed hero does.
  if (Array.isArray(ex) && ex.length >= 2 && Number.isInteger(ex[0]) && Number.isInteger(ex[1])
    && ex[0] >= 0 && ex[1] >= 0 && ex[0] < info.cols && ex[1] < info.rows) {
    if (map[ex[1]][ex[0]] === 'G' || map[ex[1] + 1]?.[ex[0]] === 'G') {
      const r = floorBelow(ex[0], ex[1]);
      if (r !== null) return { x: ex[0] * TILE + TILE / 2, bottom: (r + 1) * TILE };
    } else return { x: ex[0] * TILE + TILE / 2, bottom: (ex[1] + 1) * TILE };
  }
  if (!d) return null;
  if (d.side === 'L' || d.side === 'R') {
    const dir = d.side === 'L' ? 1 : -1;
    for (let k = 1; k <= 5; k++) {
      const r = floorBelow(d.wall + dir * k, d.a);
      if (r !== null) return { x: (d.wall + dir * k) * TILE + TILE / 2, bottom: (r + 1) * TILE };
    }
    return null;
  }
  for (let k = 0; k < 10; k++) for (const c of [d.a - k, d.b + k]) {
    if (c < 1 || c >= info.cols - 1) continue;
    const r = floorBelow(c, d.side === 'T' ? d.wall + 1 : Math.max(0, d.wall - 8));
    if (r !== null && (d.side === 'T' || r < d.wall)) return { x: c * TILE + TILE / 2, bottom: (r + 1) * TILE };
  }
  return null;
}
