// What is shipped, as opposed to what was made here. js/works/room-maps.js is built from the saved
// work, so its tables already hold the repaints and doors made in the editors. The Room editor must
// not take those for the game's own: a door removed or moved here would linger as a locked "shipped"
// door, its hole would stay in the grid, and undoing a paint in a repainted room would read as
// "back to the shipped map" and drop the whole repaint.

// The rooms to paint on: author-works.mjs adds SHIPPED_MAPS for every shipped room that differs
// from its built map.
export const shippedRoomMaps = built => ({ ...built.MAPS, ...built.SHIPPED_MAPS });

// The doors of the game itself in room `id`. Doors made here are `deep` (they come from data.doors).
export const builtInDoors = (table, id) => (table[id] || []).filter(d => !d.deep);
