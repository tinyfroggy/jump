import { room, R } from './world.mjs';

globalThis.__WORKS_DOOR_OPTS ||= {};
globalThis.__WORKS_DOOR_OPTS['C1-C4'] = { off: 1 };
globalThis.__WORKS_DOOR_OPTS['C1-C2'] = { off: 23 };
globalThis.__WORKS_DOOR_OPTS['C2-C3'] = { off: 26, size: 3 };
// C6's right wall, onto the ledge above the Voice (C6 rows 20-23, standing on row 24).
globalThis.__WORKS_DOOR_OPTS['C6-C9'] = { cell: 1, off: 3 };

function shelf(g, c, r, width) {
  g.fill(c, r, c + width - 1, r, '=');
}

// Rail Window. The hanging divider keeps the public stair separate from the rail.
{
  const g = room('C1').hollow();
  g.rock(1, 5, 4, 6).rock(1, 7, 2, 8).set(6, 1, 'A');
  g.rock(11, 1, 14, 9).rock(10, 1, 16, 3).rock(12, 10, 13, 10);
  g.ladder(6, 5, 14, ':', 3);
  shelf(g, 12, 15, 3);
  g.rock(27, 11, 28, 15).rock(25, 14, 26, 15);
  shelf(g, 19, 12, 5);
  shelf(g, 23, 8, 5);
  shelf(g, 19, 5, 5);
  shelf(g, 24, 3, 3);
}

// Technician's Post. A recessed desk below the shutter's long inspection counter.
{
  const g = room('C2').hollow();
  g.rock(1, 1, 5, 6).rock(1, 7, 2, 10).rock(20, 1, 21, 2);
  g.rock(1, 16, 4, 22).rock(1, 23, 2, 25);
  g.rock(19, 16, 28, 17).rock(23, 18, 28, 20).rock(26, 21, 28, 23);
  g.rock(1, 28, 13, 32).rock(14, 30, 17, 32);
  g.set(6, 27, 'n').set(10, 27, 'r');
  shelf(g, 21, 32, 4);
  shelf(g, 17, 29, 5);
  shelf(g, 11, 25, 5);
  shelf(g, 6, 22, 5);
  shelf(g, 10, 19, 6);
  shelf(g, 14, 16, 5);
  shelf(g, 10, 12, 5);
  shelf(g, 15, 9, 6);
  shelf(g, 18, 6, 9);
  shelf(g, 25, 3, 3);
}

// Hook Cradle. The right bay has a catch floor. Both launching lips are level
// so a late second jump and a horizontal sword dash work in either direction.
{
  const g = room('C3').hollow();
  g.rock(1, 1, 4, 4).rock(9, 1, 10, 4).rock(8, 5, 11, 5).set(8, 5, 'A');
  g.rock(17, 1, 17, 4).set(17, 5, 'A');
  g.rock(21, 1, 22, 3).fill(21, 4, 22, 4, 'A').set(24, 6, 'A');
  g.fill(7, 15, 18, 15, '^');
  g.rock(5, 14, 6, 15).rock(19, 14, 20, 15);
  shelf(g, 23, 15, 4);
  g.set(25, 14, 'k').set(22, 15, 'u').set(20, 13, 'S');
}

// Hanging Rail. Staggered sorting trays surround a clear vertical pull line.
// Each landing resets the Hook. The outer shelves also form a two-way stair.
{
  const g = room('C4').hollow();
  g.rock(1, 1, 6, 5).rock(23, 1, 28, 6).rock(26, 7, 28, 8);
  g.rock(21, 16, 28, 17).rock(25, 18, 28, 21);
  g.rock(1, 12, 6, 13).rock(1, 14, 3, 17).set(4, 11, 'm');
  shelf(g, 13, 3, 4);
  shelf(g, 9, 6, 5);
  shelf(g, 12, 9, 6);
  shelf(g, 8, 12, 5);
  shelf(g, 15, 13, 6);
  shelf(g, 16, 16, 5);
  for (const [r, left] of [[20, true], [32, false], [44, true]]) {
    const x = left ? 1 : 21;
    g.rock(x, r + 4, x + 7, r + 5);
    g.rock(left ? 1 : 25, r + 6, left ? 4 : 28, r + 8);
    shelf(g, left ? 9 : 16, r + 4, 5);
    shelf(g, 12, r, 6);
    shelf(g, 12, r + 8, 6);
  }
  for (const r of [6, 18, 30, 42, 54]) {
    g.rock(19, r - 1, 20, r).set(19, r, 'A');
  }
  g.set(6, 20, 'e').set(23, 31, 't').set(5, 44, 'a');
  g.rock(21, 56, 28, 57).rock(25, 58, 28, 60).set(25, 55, 'l');
  shelf(g, 16, 56, 5);
  shelf(g, 12, 59, 6);
  shelf(g, 7, 63, 6);
  g.rock(1, 59, 4, 66).rock(5, 65, 7, 66);
}

// Ledger Stacks. The aisle alternates between open folios and hanging presses.
// A guarded clerk owns the central desk, with a bypass along its top shelf.
{
  const g = room('C5').hollow();
  g.rock(1, 1, 5, 9).rock(6, 1, 8, 5).rock(1, 14, 7, 15);
  shelf(g, 11, 15, 4);
  shelf(g, 16, 12, 6);
  shelf(g, 10, 9, 6);
  shelf(g, 15, 6, 5);
  shelf(g, 12, 3, 4);
  for (const c of [24, 59]) {
    g.rock(c, 1, c + 6, 4).rock(c + 2, 5, c + 4, 7).set(c + 3, 7, 'A');
    g.rock(c, 14, c + 6, 15).rock(c + 2, 12, c + 4, 13);
    shelf(g, c - 3, 11, 4);
    shelf(g, c + 6, 11, 4);
  }
  g.rock(36, 14, 53, 15).rock(40, 12, 49, 13).set(45, 11, 'q');
  g.rock(35, 1, 37, 6).rock(52, 1, 54, 6);
  shelf(g, 37, 9, 5);
  shelf(g, 44, 7, 4);
  shelf(g, 49, 9, 5);
  g.rock(71, 1, 77, 5).rock(73, 6, 75, 7).rock(83, 1, 88, 9);
  shelf(g, 71, 15, 4);
  shelf(g, 77, 12, 5);
}

// Conduit Throat. The two mouths share a spine. Cross the lower teeth to the
// voice, climb around the baffle, then pogo back under the upper comb for haste.
{
  const g = room('C6').hollow();
  g.rock(1, 16, 19, 18).rock(1, 19, 4, 22);
  g.rock(1, 1, 4, 5).rock(1, 8, 7, 9).set(3, 7, 'm');
  g.rock(5, 10, 6, 11);
  g.fill(8, 15, 19, 15, '^').fill(8, 32, 22, 32, '^');
  g.rock(11, 1, 13, 5).fill(11, 6, 13, 6, 'v');
  g.rock(18, 1, 20, 4).fill(18, 5, 20, 5, 'v');
  g.rock(13, 19, 15, 21).fill(13, 22, 15, 22, 'v');
  g.rock(22, 12, 28, 13).rock(26, 14, 28, 16);
  g.rock(23, 29, 28, 32).rock(27, 24, 28, 28).set(25, 28, 'n');
  shelf(g, 22, 25, 2);
  shelf(g, 25, 21, 2);
  shelf(g, 21, 17, 2);
  shelf(g, 19, 13, 2);
  shelf(g, 9, 11, 1);
  g.set(17, 26, 't').set(16, 10, 't').set(10, 28, 'a');
}

// Archive Gate. A lift balcony above a quiet, uninterrupted walk to the seal.
{
  const g = room('C7').hollow();
  g.rock(1, 1, 7, 9).rock(8, 1, 10, 5).rock(23, 1, 28, 7);
  g.rock(1, 13, 10, 15).rock(1, 16, 5, 19).set(4, 12, 'j').set(8, 12, 'l');
  g.rock(20, 16, 28, 18).rock(24, 19, 28, 22);
  g.rock(1, 25, 8, 26).set(5, 24, 'l');
  shelf(g, 13, 3, 4);
  shelf(g, 17, 6, 5);
  shelf(g, 12, 10, 5);
  shelf(g, 15, 14, 5);
  shelf(g, 12, 18, 5);
  shelf(g, 8, 21, 5);
  shelf(g, 10, 25, 5);
  shelf(g, 14, 29, 6);
  g.set(22, 32, 'r');
}

// Registrar Hall. Leave vertical lanes between the three offset ranks for
// dropping out of a scan. The west return step sits outside the fighting tiers.
{
  const g = room('C8').hollow();
  g.rock(1, 1, 6, 8).rock(7, 1, 10, 4).rock(52, 1, 58, 8).rock(49, 1, 51, 4);
  for (const c of [15, 23, 35, 43]) {
    g.rock(c, 1, c + 1, 3).rock(c - 1, 4, c + 2, 4);
  }
  g.rock(1, 16, 5, 17).rock(1, 10, 2, 11).fill(2, 12, 2, 15, 'G');
  g.set(30, 11, 'K');
  shelf(g, 5, 18, 4);
  for (const c of [9, 26, 43]) shelf(g, c, 21, 8);
  for (const c of [5, 18, 34, 49]) shelf(g, c, 25, 7);
  for (const c of [10, 25, 42]) shelf(g, c, 29, 9);
}

// Clerk's Office (MV-04, optional). A smaller copy of the Registrar Hall: the Clerk hangs over a
// floor and three staggered plank tiers. The door is a raised step on the west wall; the gate
// stands flush under solid wall, as C8's does, and the plate waits on the step outside it.
{
  const g = room('C9').hollow();
  g.rock(1, 1, 3, 19).rock(1, 24, 3, 32).rock(4, 30, 28, 32);
  g.rock(4, 1, 6, 3).rock(26, 1, 28, 5).rock(13, 1, 18, 2).rock(14, 3, 17, 3);
  g.fill(3, 20, 3, 23, 'G');
  g.set(16, 9, 'K');
  for (const c of [6, 20]) shelf(g, c, 26, 5);
  for (const c of [12, 24]) shelf(g, c, 22, 5);
  for (const c of [5, 17]) shelf(g, c, 18, 6);
}

// Bell Chapel (optional mini boss: the Cog Abbess). Under the Registrar Hall, entered through
// the west wall of B1's spine; a short tunnel with a gate drops onto a bare chapel floor.
{
  const g = room('C13').hollow();
  g.rock(26, 1, 28, 9).rock(26, 14, 28, 15);
  g.fill(26, 10, 26, 13, 'G');
  g.rock(1, 1, 5, 2).rock(1, 3, 2, 4).rock(20, 1, 25, 2).rock(23, 3, 25, 3);
  g.set(14, 15, 'K');
}

// Lore plates (lead, after authoring).
R.C5.set(20, 15, 'i');
R.C9.set(1, 23, 'i');

// MV-04 extra foes (see rooms-b.mjs).
R.C5.set(80, 2, 'f').set(51, 8, 'w'); // the east-shaft Flayer homes at the shaft top (cols 78-82 x rows 1-8 are open air)
R.C7.set(26, 23, 'h');
