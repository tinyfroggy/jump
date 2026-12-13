// Placeholder room geometry: every cell hollow (1-tile rock border), seams between a room's own
// cells opened, a floor of planks every 4 rows so any door is reachable. Used until a district is
// authored; never shipped as a final room.
export function blank(g) {
  for (let i = 0; i < g.cells.length; i++) g.hollow(i, 1);
  // open seams between this room's cells
  for (let r = 1; r < g.h - 1; r++) for (let c = 1; c < g.w - 1; c++) {
    const inside = (cc, rr) => g.cells.some(k => cc >= k.c0 + 1 && cc <= k.c1 - 1 && rr >= k.r0 + 1 && rr <= k.r1 - 1);
    if (g.at(c, r) === '#' && ((inside(c - 1, r) && inside(c + 1, r)) || (inside(c, r - 1) && inside(c, r + 1)))) g.set(c, r, '.');
  }
  for (let r = 4; r < g.h - 2; r += 4) for (let c = 1; c < g.w - 1; c++) if (g.at(c, r) === '.' && (c % 10) < 6) g.set(c, r, '=');
  if (g.id === 'A1') g.set(4, g.h - 2, 'P');
}
