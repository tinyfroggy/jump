// The Intake
import { room, R } from './world.mjs';

const doors = globalThis.__WORKS_DOOR_OPTS ??= {};
doors['A2-A6'] = { off: 24 };
doors['A6-A8'] = { cell: 1, off: 17 };
doors['A7-A13'] = { off: 6 };

// Wake Cradle. The two signs share a baseline so the jump lesson reads first.
{
  const g = room('A1').hollow();
  g.rock(1, 1, 8, 3).rock(1, 4, 5, 5).rock(1, 6, 2, 9);
  g.rock(12, 1, 15, 2).rock(13, 3, 14, 4);
  g.rock(21, 1, 28, 4).rock(23, 5, 28, 7).rock(26, 8, 28, 10);
  g.rock(1, 13, 2, 15).set(4, 15, 'P').set(7, 15, 'S');
  g.rock(10, 14, 15, 15).rock(12, 12, 14, 13);
  g.set(19, 15, 'S').rock(23, 8, 24, 12).fill(23, 13, 23, 15, 'X');
}

// Sorting Floor. The raised conveyor bounds the crawler patrol. The press bed
// under B5 leaves twelve tiles to the hatch, with no nearby wall to climb.
{
  const g = room('A2').hollow();
  g.rock(1, 1, 7, 6).rock(1, 7, 4, 9);
  for (const c of [9, 16, 23]) {
    g.rock(c, 1, c + 4, 3).rock(c + 1, 4, c + 3, 5).set(c + 2, 6, '#');
  }
  g.rock(8, 14, 20, 15).set(14, 13, 'c');
  g.rock(30, 1, 33, 4).rock(31, 5, 32, 7);
  g.rock(34, 14, 53, 15).rock(39, 12, 49, 13);
  g.ladder(43, 3, 9, ':', 4);
  g.rock(55, 1, 58, 6).rock(57, 7, 58, 10);
}

// Split Shaft. Drop between the jaws for the proving lane or climb the
// alternating lips around the hanging divider toward the keeper.
{
  const g = room('A3').hollow();
  g.rock(1, 1, 9, 5).rock(1, 6, 5, 9).rock(1, 10, 2, 13);
  g.rock(15, 1, 19, 6).rock(16, 7, 18, 9);
  g.rock(25, 1, 28, 7).rock(27, 8, 28, 10);
  g.rock(19, 16, 28, 18).rock(23, 19, 28, 21).rock(26, 22, 28, 25);
  g.rock(1, 19, 8, 21).rock(1, 22, 4, 24);
  g.rock(7, 30, 10, 32).text(11, 27, '=====');
  g.rock(16, 24, 20, 25).text(12, 20, '=====').text(15, 16, '====');
  g.set(8, 13, 'e');
  g.rock(20, 31, 25, 32).rock(23, 29, 25, 30);
}

// Keeper's Alcove. The cracked-open crown frames the path to C1.
{
  const g = room('A4').hollow();
  g.rock(1, 1, 10, 3).rock(1, 4, 7, 5).rock(1, 6, 3, 9);
  g.rock(19, 1, 28, 3).rock(22, 4, 28, 5).rock(26, 6, 28, 9);
  g.set(6, 15, 'r').set(9, 15, 'n');
  g.rock(20, 13, 23, 15).text(16, 10, '=====');
  g.text(11, 7, '=====').text(13, 4, '====');
}

// Proving Lane. The upper test shelf is optional. The low passage under
// the measuring arm stays open in both directions.
{
  const g = room('A5').hollow();
  g.rock(1, 1, 9, 6).rock(1, 7, 5, 9);
  g.text(13, 4, '====').text(16, 8, '====').rock(19, 12, 22, 15);
  g.rock(24, 1, 27, 5).rock(25, 6, 26, 8);
  g.set(27, 15, 'g').set(31, 15, 'S');
  g.rock(39, 7, 45, 8).rock(42, 9, 44, 10).text(36, 7, '===');
  g.rock(46, 14, 50, 15).rock(48, 12, 50, 13);
  g.rock(51, 1, 58, 4).rock(54, 5, 58, 7).rock(57, 8, 58, 10);
}

// Hopper Gallery. The ring is in the west dead end. Permanent teeth below
// the carriers support repeat trips even if both carriers are gone.
{
  const g = room('A6').hollow();
  g.rock(1, 1, 6, 4).rock(1, 5, 3, 7);
  g.rock(1, 12, 5, 15).set(3, 11, 'm');
  g.fill(6, 15, 20, 15, '^').set(10, 11, 'a').set(16, 10, 'a');
  g.rock(21, 12, 30, 15).rock(31, 14, 34, 15);
  g.text(23, 8, '=====').text(24, 4, '====');
  for (const c of [31, 41, 51]) {
    g.rock(c, 1, c + 6, 3).rock(c + 1, 4, c + 5, 5).rock(c + 2, 6, c + 4, 7);
  }
  g.rock(38, 13, 42, 15).rock(39, 11, 41, 12);
  g.rock(46, 8, 51, 10).fill(46, 11, 46, 15, 'X');
}

// Freight Lift. Paired guide shoes alternate around an open drop. The
// loading bridge connects the keeper and the Spine above the entire climb.
{
  const g = room('A7').hollow();
  g.rock(1, 1, 8, 5).rock(1, 6, 4, 9);
  g.rock(21, 1, 28, 5).rock(25, 6, 28, 9);
  g.rock(12, 1, 17, 2).rock(13, 3, 16, 5);
  g.rock(1, 16, 10, 18).rock(19, 16, 28, 18).text(11, 16, '=====');
  g.set(7, 15, 'j');
  for (const r of [23, 37]) {
    g.rock(1, r, 10, r + 1).rock(1, r + 2, 6, r + 3);
    g.rock(19, r + 7, 28, r + 8).rock(23, r + 9, 28, r + 10);
    g.text(13, r - 3, '=====').text(10, r + 4, '======');
  }
  g.rock(7, 47, 12, 49).text(13, 47, '====');
  g.rock(25, 47, 28, 49);
}

// Sealed Bin. From the east, pogo across the comb, reset on the anvil,
// then dash across the slag. The return uses the same two launch faces.
{
  const g = room('A8').hollow();
  g.rock(1, 1, 8, 4).rock(1, 5, 4, 7);
  g.rock(1, 12, 8, 15).set(3, 11, 'g').set(7, 11, 'm');
  g.fill(9, 15, 18, 15, '~').rock(19, 12, 23, 15);
  g.rock(17, 1, 25, 2).rock(19, 3, 23, 4);
  g.fill(24, 15, 42, 15, '^');
  g.rock(43, 12, 58, 15).rock(54, 9, 58, 11);
  g.rock(53, 1, 58, 5).rock(56, 6, 58, 8);
  g.text(46, 8, '=====').text(47, 4, '====');
  g.rock(43, 1, 44, 8).fill(44, 9, 44, 11, 'X').fill(43, 9, 43, 11, 'G'); // the trial's gate (js/works/run.js TRIALS)
}

// Weighing Hall (optional mini boss, the Weighmaster: js/works/bosses/weighmaster.js). A side
// arena off the bottom of the Freight Lift. The doorway is a short tunnel high in the west wall
// (a double jump from the floor); its gate shuts behind the player once the fight starts. No
// planks: the whole floor is his. The hook anchor over the middle lets a hooked player swing over
// a tithe wave. The east floor corner holds a cracked closet (secrets.mjs) whose Vessel appears
// after the victory.
{
  const g = room('A13').hollow();
  g.rock(1, 1, 3, 5).rock(1, 10, 3, 15).rock(4, 14, 28, 15);
  g.fill(3, 6, 3, 9, 'G');
  g.rock(4, 1, 9, 2).rock(20, 1, 28, 2).rock(24, 3, 28, 3);
  g.set(14, 4, 'K');
}

// Lore plates (lead, after authoring).
R.A1.set(21, 15, 'i');
R.A2.set(5, 15, 'i');
