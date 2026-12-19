// JUMP developer editors: the room editor's brush palette, as pure data in, data out (also used
// by tests in Node, like editor/shared/merge.js).
//
//   filterBrushGroups(groups, query) -> groups with only the brushes matching the query
//   glyphSpriteName(ch, customSprite) -> the game/custom sprite a glyph is drawn with, or null
//   shortBrushLabel(name)             -> the short word shown under a brush tile
//   parseCollapsedGroups(text) / serializeCollapsedGroups(set)
//   bossBrushItems(ids, info)          -> the Bosses group: one brush per game boss and mini boss
//   bossOfBrush(ch, ids)               -> the boss a boss:<id> brush places, or null
//
// A brush item is { ch, glyph, name, label, key }: ch is the value setBrush() takes (a glyph,
// blk:<block> or boss:<boss>), name the full text searched and shown in the tooltip, label the short tile text.

import { GLYPHS } from '../shared/common.js';

// Sprites the game draws these glyphs with, where common.js GLYPHS has no sprite name for them:
// enemies under their aliases in js/sprites/works.js (wk_hanged is drawn as a Carrier, and so
// on), the pickups and props from js/works/view/render.js, and the NPC Keeper as the generic NPC.
// G (boss gate), H (shutter) and : (ladder) are on the list for their brush pictures only: the
// room canvas paints those tiles itself by the row, as the game does.
export const EXTRA_GLYPH_SPRITES = {
  h: 'wk_hanged', f: 'wk_flayer', w: 'wk_crier',
  o: 'ch_heart_full', r: 'wk_rest', S: 'obj_sign',
  G: 'ch_gate', H: 'wk_shutter', ':': 'wk_ladder',
  n: 'wk_keeper', g: 'wk_pickup', m: 'wk_module', k: 'wk_hook_pickup', l: 'wk_lever', j: 'wk_lift',
};

// The sprite a glyph should be drawn with: a custom enemy's own drawing first, then the game's
// sprite for the glyph (GLYPHS, plus the ones above), else null (the letter fallback is drawn).
export function glyphSpriteName(ch, customSprite = null) {
  if (customSprite) return customSprite;
  return EXTRA_GLYPH_SPRITES[ch] || (GLYPHS[ch] || {}).sprite || null;
}

// How many tiles one brush stamp covers: terrain and hazards stamp brushSize x brushSize,
// everything else (enemies, items, specials, your own enemies) exactly one tile. stamp() in
// rooms.js paints with this and the hover outline is drawn with it, so the outline never
// promises more than a click will place (RUX-8). `foes` is the custom-enemy table (or a Set
// of glyphs); a custom enemy is always one tile.
export function brushFootprint(ch, brushSize = 1, foes = null) {
  const foe = foes ? (foes instanceof Set ? foes.has(ch) : Object.hasOwn(foes, ch)) : false;
  if (foe) return 1;
  const g = GLYPHS[ch];
  if (g && g.group !== 'terrain' && g.group !== 'hazard') return 1;
  return Math.max(1, brushSize | 0);
}

const norm = q => String(q ?? '').trim().toLowerCase();

// Does a brush match the search text? By its name, its glyph and its keyboard key. An empty
// search matches everything.
export function brushMatches(item, query) {
  const q = norm(query);
  if (!q) return true;
  const hay = [item.name, item.label, item.glyph, item.ch, item.key]
    .filter(v => v !== undefined && v !== null).join(' ').toLowerCase();
  return hay.includes(q);
}

// Groups with only the matching brushes. With a search, groups with nothing left drop out;
// without one every group stays (including empty ones, which show their hint instead).
export function filterBrushGroups(groups, query) {
  const q = norm(query);
  return (groups || [])
    .map(g => ({ ...g, items: (g.items || []).filter(it => brushMatches(it, q)) }))
    .filter(g => !q || g.items.length > 0);
}

// The short label under a tile: the first word of the name, with an arrow when the name says
// which way a spike points ("Spikes (up)" -> "Spikes↑"), so the four spikes stay apart.
const ARROWS = { up: '↑', down: '↓', left: '←', right: '→' };
export function shortBrushLabel(name) {
  const raw = String(name ?? '').trim();
  const arrow = /^\((up|down|left|right)\)\s*$/.exec(raw.split(/\s+/).pop() || '');
  const first = raw.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/)[0] || raw;
  return arrow ? `${first}${ARROWS[arrow[1]]}` : first;
}

// Collapsible brush groups, remembered between visits (the room editor keeps the set in
// localStorage under COLLAPSED_GROUPS_KEY).
export const COLLAPSED_GROUPS_KEY = 'jump-editor:brush-groups-collapsed';
export function parseCollapsedGroups(text) {
  try {
    const v = JSON.parse(text);
    return new Set(Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
  } catch { return new Set(); }
}
export function serializeCollapsedGroups(set) {
  return JSON.stringify([...(set || [])].sort());
}

// The Bosses group (every game boss and mini boss, GAME_BOSSES with GAME_BOSS_INFO): a brush per
// boss, painted where it should stand. Built from the list itself, so a boss added to the game's
// list is a brush here with no other registration.
export const BOSS_BRUSH = 'boss:';
// `mini`: true lists only the mini bosses, false only the bosses, undefined both.
export function bossBrushItems(ids, info, mini) {
  return ids.filter(k => info[k] && (mini === undefined || !!info[k].mini === mini)).map(k => {
    const b = info[k];
    return { ch: BOSS_BRUSH + k, glyph: 'K', name: b.name, label: b.name.replace(/^The /, ''), key: '',
      title: `${b.name} · ${b.mini ? 'mini boss' : 'boss'} · ${b.hp} hp — click where it should fight, in a room of your own. ${b.blurb || ''}`.trim() };
  });
}
export function bossOfBrush(ch, ids) {
  const k = typeof ch === 'string' && ch.startsWith(BOSS_BRUSH) ? ch.slice(BOSS_BRUSH.length) : null;
  return k && ids.includes(k) ? k : null;
}

// The kind chips over the brush panel (the Library's kinds, for what a room takes). `groups` are
// the brush group ids each chip shows; 'all' shows every group, 'pieces' the saved pieces.
export const BRUSH_CATS = [
  { id: 'all', label: 'All', groups: null },
  { id: 'terrain', label: 'Terrain', groups: ['terrain'] },
  { id: 'hazard', label: 'Hazards', groups: ['hazard'] },
  { id: 'foe', label: 'Enemies', groups: ['foe'] },
  { id: 'mini', label: 'Mini bosses', groups: ['mini'] },
  { id: 'boss', label: 'Bosses', groups: ['boss'] },
  { id: 'item', label: 'Items', groups: ['item'] },
  { id: 'special', label: 'Game pieces', groups: ['special'] },
  { id: 'yours', label: 'Yours', groups: ['blocks', 'custom'] },
  { id: 'pieces', label: 'Pieces', groups: [] },
];
export const BRUSH_CAT_KEY = 'jump-editor:brush-cat';
export const brushCatOk = id => BRUSH_CATS.some(c => c.id === id);
// The groups a chip shows (all of them for 'all').
export function groupsInCat(groups, cat) {
  const c = BRUSH_CATS.find(x => x.id === cat);
  return !c || !c.groups ? groups : groups.filter(g => c.groups.includes(g.id));
}
// The chip a brush group belongs to ('all' for none).
export const catOfGroup = grp => (BRUSH_CATS.find(c => c.groups && c.groups.includes(grp)) || { id: 'all' }).id;
// How many brushes each chip holds: { all, terrain, … } (pieces are counted by the caller).
export function countByCat(groups) {
  const n = { all: 0 };
  for (const c of BRUSH_CATS) if (c.groups) n[c.id] = groupsInCat(groups, c.id).reduce((s, g) => s + g.items.length, 0);
  n.all = groups.reduce((s, g) => s + g.items.length, 0);
  return n;
}
