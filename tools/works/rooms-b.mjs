// The Vertebrae. Coordinates are local tiles, including the perimeter.
import { room, R } from './world.mjs';

const doors = globalThis.__WORKS_DOOR_OPTS ??= {};
doors['B7-B8'] = { off: 23 };

function deck(g, left, right, row) {
  g.fill(left, row, right, row, '=');
}

// A narrow suspension rod carries a flared iron shoe.
function weight(g, x, top, bottom, radius = 2) {
  g.rock(x, top, x, bottom)
    .rock(x - 1, bottom - 2, x + 1, bottom)
    .rock(x - radius, bottom - 1, x + radius, bottom)
    .set(x, bottom, 'A');
}

{
  const g = room('B1').hollow(0).hollow(1).air(59, 154, 60, 168);
  weight(g, 13, 154, 160);
  weight(g, 42, 154, 158, 3);
  g.rock(20, 167, 33, 168).rock(24, 165, 29, 166)
    .rock(50, 166, 56, 168).rock(54, 164, 56, 165);
  deck(g, 61, 67, 165);
  deck(g, 57, 64, 162);
  deck(g, 64, 70, 159);

  // Opposing ribs frame the climbing line. The outer gaps let a returning
  // player fall past several rungs at once.
  for (let r = 156, i = 0; r >= 20; r -= 4, i++) {
    const x = [69, 73, 76, 73, 69, 67][i % 6];
    deck(g, x, x + 4, r);
    if (i % 3 !== 1) continue;
    if (i % 6 === 1) {
      g.rock(80, r, 88, r + 1).rock(84, r + 2, 88, r + 3).set(80, r + 1, 'A');
    } else {
      g.rock(61, r, 66, r + 1).rock(61, r + 2, 63, r + 3).set(66, r + 1, 'A');
    }
  }
  // Two passing bays break the long ascent. The first skirts a suspended
  // shoe on the right, the second takes the climber over a solid west rib.
  g.air(67, 117, 80, 135);
  weight(g, 69, 116, 127);
  deck(g, 74, 80, 132);
  deck(g, 80, 85, 128);
  deck(g, 77, 82, 124);
  deck(g, 73, 78, 120);
  g.set(83, 102, 't');
  g.air(67, 35, 79, 51).rock(61, 40, 71, 41).rock(61, 42, 65, 43);
  deck(g, 72, 77, 48);
  deck(g, 69, 74, 44);
  deck(g, 72, 76, 40);
  deck(g, 75, 80, 36);
  g.rock(61, 67, 70, 68).rock(61, 69, 65, 70).air(61, 61, 67, 66);
  deck(g, 68, 72, 64);
  g.rock(61, 16, 69, 17).rock(61, 18, 65, 19);
  deck(g, 70, 75, 16);
  weight(g, 78, 1, 9, 3);
}

{
  const g = room('B2').hollow();
  // Wide charge lanes, with raised stops and a broken overhead service rail.
  for (const x of [19, 51, 91, 128, 164, 196]) {
    g.rock(x - 6, 1, x + 6, 2).rock(x - 4, 3, x + 4, 3);
    weight(g, x, 4, x === 128 || x === 51 ? 9 : 7, 3);
  }
  for (const x of [32, 105, 149, 182]) {
    g.rock(x - 4, 14, x + 4, 15).rock(x - 2, 12, x + 2, 13);
    deck(g, x + 4, x + 10, 10);
    deck(g, x - 10, x - 4, 10);
  }
  g.rock(60, 14, 67, 15).rock(79, 14, 86, 15);
  deck(g, 68, 72, 12);
  deck(g, 77, 81, 12);
  g.fill(115, 15, 121, 15, '^').fill(116, 12, 120, 12, '%');
  deck(g, 131, 138, 12);
  g.set(48, 15, 'p').set(97, 8, 'e').set(166, 15, 'p').set(193, 15, 'p');
}

{
  const g = room('B3').hollow();
  g.rock(1, 1, 7, 5).rock(1, 6, 4, 8);
  deck(g, 11, 18, 4);
  deck(g, 8, 13, 8);
  deck(g, 12, 19, 12);
  g.rock(21, 13, 32, 15).rock(24, 11, 29, 12).set(26, 10, 'g');
  weight(g, 34, 1, 7);
  // Break the brace above the workbench for the module.
  g.rock(42, 9, 58, 10).rock(46, 11, 48, 12)
    .rock(43, 1, 58, 3).fill(45, 4, 46, 8, 'X')
    .set(53, 8, 'm').set(54, 15, 'u');
  deck(g, 37, 41, 12);
}

{
  const g = room('B4').hollow();
  // The left hoist overlooks the quiet station. A second flight follows
  // the right-hand buttress to the repair bay.
  g.ladder(13, 4, 28, '=', 4);
  deck(g, 10, 18, 30);
  g.rock(1, 9, 10, 10).rock(1, 11, 6, 13)
    .rock(20, 16, 27, 17).rock(23, 18, 25, 20)
    .rock(1, 23, 11, 24).rock(1, 25, 5, 26);
  weight(g, 24, 1, 9, 3);
  weight(g, 36, 1, 19, 4);
  g.rock(48, 16, 58, 17).rock(52, 18, 58, 20)
    .rock(55, 21, 58, 23).rock(50, 1, 58, 5)
    .rock(54, 6, 58, 8);
  deck(g, 42, 49, 29);
  deck(g, 46, 52, 25);
  deck(g, 42, 47, 21);
  deck(g, 44, 48, 17);
  g.rock(21, 31, 36, 32).set(27, 30, 'r').set(31, 30, 'n');
}

{
  const g = room('B5').hollow();
  // A straight drop beside three staggered baffles. The ascent hugs the
  // west wall so a missed jump needn't send the player back down the sluice.
  deck(g, 12, 18, 4);
  deck(g, 9, 14, 8);
  deck(g, 6, 11, 12);
  g.rock(20, 16, 28, 17).rock(24, 18, 28, 20);
  deck(g, 10, 19, 16);
  for (let r = 20; r <= 112; r += 4) {
    const x = [6, 9, 11, 8][(r / 4) % 4];
    deck(g, x, x + 4, r);
  }
  for (const r of [30, 62, 94]) {
    g.rock(1, r, 6, r + 1).rock(1, r + 2, 3, r + 4)
      .rock(21, r + 8, 28, r + 9).rock(25, r + 10, 28, r + 12)
      .set(21, r + 9, 'A');
    weight(g, 25, r + 13, r + 20);
  }
  g.rock(1, 115, 9, 117).set(6, 114, 'l');
  deck(g, 17, 22, 115);
}

{
  const g = room('B6').hollow();
  for (const x of [8, 51]) {
    g.rock(x - 6, 1, x + 6, 3).rock(x - 4, 4, x + 4, 5);
    weight(g, x, 6, 11, 3);
  }
  g.rock(23, 1, 36, 2).rock(26, 3, 33, 4)
    .set(30, 8, 'K').fill(56, 29, 56, 32, 'G').set(30, 32, 'g');
}

{
  const g = room('B7').hollow();
  // The return duct opens twelve tiles above the approach. Its underside
  // bounds the pogo line, leaving room for a double jump between teeth.
  g.rock(30, 4, 135, 4).rock(1, 1, 12, 5).rock(1, 6, 7, 8);
  g.fill(36, 15, 134, 15, '^');
  for (const [x, y, width] of [[44, 12, 2], [55, 10, 2], [67, 13, 4],
    [83, 11, 2], [96, 13, 3], [109, 10, 2], [123, 12, 2]]) {
    g.rock(x, y, x + width - 1, 15);
  }
  for (const x of [51, 75, 101, 118, 130]) weight(g, x, 5, 7, 1);
  g.fill(60, 12, 61, 12, '%').fill(88, 12, 89, 12, '%')
    .set(76, 12, 'a').set(115, 12, 'a');
  g.rock(140, 13, 148, 15).set(145, 12, 'm');
  deck(g, 136, 141, 10);
  deck(g, 140, 145, 7);
  deck(g, 136, 140, 4);
}

{
  const g = room('B8').hollow();
  deck(g, 21, 28, 4);
  deck(g, 18, 23, 8);
  deck(g, 20, 26, 12);
  g.rock(32, 14, 46, 15).rock(36, 12, 42, 13).set(39, 7, 't');
  weight(g, 52, 1, 9, 3);
  g.rock(61, 13, 68, 15).rock(64, 11, 67, 12);
  deck(g, 69, 77, 10);
  g.rock(78, 10, 84, 11).rock(80, 12, 82, 15);
  deck(g, 85, 91, 13);
  weight(g, 96, 1, 8);
  weight(g, 108, 1, 6, 3);
  g.rock(104, 14, 116, 15).set(110, 13, 'p')
    .rock(123, 13, 137, 15).rock(127, 11, 133, 12).set(130, 10, 'l');
}

// Lore plates (lead, after authoring).
R.B4.set(23, 30, 'i');
