// JUMP developer editors: the Art editor's picture searches (editor/art/art.js).
//
// Names there are snake_case (`wk_salvager`, `my_hero_frame`), so a search treats `_`, `-` and
// spaces as the same separator and does not care about case or word order: typing `WK SALV`,
// `salv wk` or `wk_salvager` all find the Salvager. Pure data in, data out (also used by tests
// in Node, like editor/shared/merge.js).

export function normalizeSearch(text) {
  return String(text ?? '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Does `name` match `query`? Every word of the query must appear in the name; an empty query
// matches everything (the unfiltered list).
export function matchesName(name, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  const n = normalizeSearch(name);
  return q.split(' ').every(word => n.includes(word));
}

export function filterNames(names, query) {
  return (names || []).filter(n => matchesName(n, query));
}

// Groups as [label, names] pairs (or a { label: names } object): keeps the order, drops the
// groups a search leaves empty.
export function filterGroups(groups, query) {
  const entries = Array.isArray(groups) ? groups : Object.entries(groups || {});
  return entries.map(([label, names]) => [label, filterNames(names, query)]).filter(([, names]) => names.length);
}

// An example picture from the game for each new-drawing kind (KINDS in editor/shared/common.js), shown
// on the kind cards in the New drawing dialog. Names are keys of loadGameSprites() (common.js).
// Scenery/backdrop use the bright machine and the wide title mark: the game's far-background
// pattern (ch_bg_far) is near-black and unreadable at card size.
export const KIND_EXAMPLES = {
  character: 'player_idle',
  enemy: 'wk_salvager',
  boss: 'boss_head',
  block: 'tile_wall',
  item: 'wk_pickup',
  weapon: 'weapon_pistol',
  scenery: 'wk_cw_body',
  backdrop: 'wk_title_mark',
  other: 'fx_sparkle',
};
