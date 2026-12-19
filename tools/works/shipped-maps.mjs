// The shipped rooms without anything made in the editors. room-maps.js is built from the saved
// work, so its MAPS hold repainted rooms and the openings carved for editor doors. The Room editor
// has to know what an untouched room looks like: otherwise a removed door leaves its hole in the
// grid, and undoing a paint in a repainted room reads as "nothing changed" and drops the repaint.
// author-works.mjs writes the rooms that differ as SHIPPED_MAPS. Rows are arrays of strings.

// Right after the doors are carved: { id: [[c, r, was]] }, the tiles only editor (deep) doors
// changed. Openings of the built-in doors are part of the shipped room.
export function editorCarves(before, now, table) {
  const out = {};
  for (const [id, rows] of Object.entries(before)) {
    const builtIn = (table[id] || []).filter(d => !d.deep);
    const inBuiltIn = (c, r) => builtIn.some(d => (d.side === 'L' || d.side === 'R') ? c === d.wall && r >= d.a && r <= d.b : r === d.wall && c >= d.a && c <= d.b);
    const after = now(id), cells = [];
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] !== after[r][c] && !inBuiltIn(c, r)) cells.push([c, r, row[c]]);
    });
    if (cells.length) out[id] = cells;
  }
  return out;
}

// The rows with those tiles put back.
export function uncarve(rows, cells = []) {
  const out = rows.map(row => [...row]);
  for (const [c, r, was] of cells) out[r][c] = was;
  return out.map(row => row.join(''));
}

// Only the rooms whose shipped rows are not what the build ended up with.
export function differingRooms(shipped, built) {
  return Object.fromEntries(Object.entries(shipped).filter(([id, rows]) => rows.join('\n') !== built(id).join('\n')));
}
