// JUMP room editor: what counts as an unsaved change (ROOMDATA-2). Pure data, no DOM, so the
// tests run it in Node like the other editor helpers.
//
// Painting a shipped room stores its map in data.overrides[id].map. Painting it back to the
// shipped map leaves nothing changed: the map claim is dropped instead of storing a copy of the
// shipped map, while any other override field (params) stays in a params-only entry. The current
// grid is only written back on pointer-up (commit), so "unsaved" compares both the saved data
// sections and the open room's grid.

const canonical = v => (Array.isArray(v)
  ? v.map(canonical)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]))
    : v);

const sections = data => ({
  rooms: data && data.rooms || {},
  overrides: data && data.overrides || {},
  doors: data && data.doors || [],
  scenery: data && data.scenery || {},
});

// A stable string of the sections the Room editor owns (key order never counts as a change).
export function roomDataSnapshot(data) {
  return JSON.stringify(canonical(sections(data)));
}

export const sameMapRows = (a, b) => Array.isArray(a) && Array.isArray(b) && a.join('\n') === b.join('\n');

// Sets (or clears) the map part of a shipped room's override, leaving any other fields alone.
export function setOverrideMap(overrides, id, map, shippedMap) {
  const prev = overrides && Object.hasOwn(overrides, id) && overrides[id] && typeof overrides[id] === 'object' ? overrides[id] : null;
  if (sameMapRows(map, shippedMap)) {
    if (!prev || !Object.hasOwn(prev, 'map')) return;
    const rest = { ...prev };
    delete rest.map;
    if (Object.keys(rest).length) overrides[id] = rest;
    else delete overrides[id];
  } else {
    overrides[id] = { ...(prev || {}), map: Array.isArray(map) ? map.slice() : map };
  }
}

// Whether the editor's room sections (including what is painted in the open room, not yet
// committed on pointer-up) differ from the snapshot taken at the last load or save.
export function roomContentDirty(saved, data, current, shippedMaps = {}) {
  if (roomDataSnapshot(data) !== saved) return true;
  if (!current || !current.id || !Array.isArray(current.grid)) return false;
  const id = current.id;
  const stored = (current.isNew
    ? data && data.rooms && data.rooms[id] && data.rooms[id].map
    : ((data && data.overrides && data.overrides[id] && data.overrides[id].map) || (shippedMaps && shippedMaps[id]))) || [];
  const grid = current.grid.map(row => (Array.isArray(row) ? row.join('') : String(row)));
  return !sameMapRows(grid, stored);
}
