// The Vertebrae. Coordinates are local tiles, including the perimeter.
import { room, R } from './world.mjs';

const doors = globalThis.__WORKS_DOOR_OPTS ??= {};
doors['B7-B8'] = { off: 23 };
doors['B1-C13'] = { orient: 'V', off: 10 }; // the spine's west wall, not the lower hall's ceiling
doors['B1-B14'] = { off: 1 }; // the spine's east wall, onto the deck at row 124
doors['B14-B15'] = { off: 8 };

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

  // The broken span leads out of the Intake and up past its high window.
  g.rock(61, 152, 68, 153).rock(61, 154, 64, 155)
    .rock(79, 152, 88, 153).rock(82, 154, 88, 156)
    .rock(85, 157, 88, 168).fill(76, 152, 78, 152, '%')
    .rock(61, 136, 69, 137).rock(61, 138, 65, 140)
    .rock(61, 141, 62, 145).rock(61, 150, 64, 151); // rows 146-149: the door to the Bell Chapel (C13)
  deck(g, 67, 74, 156);
  deck(g, 69, 73, 152);
  deck(g, 70, 76, 148);
  deck(g, 68, 74, 144);
  deck(g, 69, 76, 140);
  deck(g, 70, 79, 136);

  // Cross to the outside of the hoist, then cut back above its shoe.
  g.rock(61, 108, 73, 109).rock(61, 110, 65, 112);
  weight(g, 69, 110, 128, 4);
  weight(g, 64, 113, 121);
  g.rock(82, 124, 88, 125).rock(85, 126, 88, 132)
    .rock(81, 104, 88, 105).rock(85, 106, 88, 109).set(83, 102, 't');
  for (const [row, x] of [[132, 73], [128, 75], [124, 76], [120, 76],
    [116, 73], [112, 74], [108, 74], [104, 72], [100, 70], [96, 69]]) {
    deck(g, x, x + 5, row);
  }

  // Broad halfway landing, with a recessed bench under the canopy.
  g.rock(61, 92, 69, 93).rock(61, 94, 66, 96).rock(61, 97, 63, 100)
    .rock(61, 90, 64, 91).rock(61, 84, 67, 85).set(67, 85, 'A');
  deck(g, 70, 82, 92);
  deck(g, 69, 78, 88);
  deck(g, 70, 77, 84);
  deck(g, 69, 77, 80);

  // The balcony opposite the shutter leaves the whole return bay in view.
  g.rock(78, 72, 88, 73).rock(81, 74, 88, 76).rock(85, 77, 88, 83)
    .rock(61, 67, 70, 68).rock(61, 69, 65, 70);
  deck(g, 71, 79, 76);
  deck(g, 71, 77, 72);
  deck(g, 71, 75, 68);
  deck(g, 68, 73, 64);
  deck(g, 67, 72, 60);

  // The crown splits around two unequal teeth, then opens onto the gallery.
  g.rock(61, 48, 66, 57).rock(67, 51, 68, 55)
    .rock(79, 40, 88, 42).rock(82, 43, 87, 53).rock(84, 54, 85, 57)
    .rock(61, 32, 68, 33).rock(61, 34, 64, 35);
  weight(g, 65, 36, 42);
  for (const [row, x] of [[56, 69], [52, 69], [48, 71], [44, 72], [40, 73],
    [36, 71], [32, 69], [28, 68], [24, 66], [20, 67]]) {
    deck(g, x, x + 5, row);
  }
  g.rock(61, 16, 69, 17).rock(61, 18, 65, 19);
  deck(g, 70, 75, 16);
  weight(g, 78, 1, 9, 3);
}

{
  const g = room('B2').hollow();
  // From B1 the first worker has a clear charge lane between two loading bays.
  g.rock(176, 1, 188, 4).rock(179, 5, 185, 7)
    .rock(176, 14, 188, 15).rock(180, 12, 184, 13);
  deck(g, 170, 178, 11);
  deck(g, 186, 193, 11);
  g.set(193, 15, 'p').set(166, 15, 'p');

  // Sheared walkway. The low side is a permanent takeoff in either direction.
  g.rock(148, 14, 157, 15).rock(148, 12, 153, 13)
    .fill(139, 15, 145, 15, '^').fill(140, 12, 144, 12, '%')
    .rock(130, 14, 136, 15).rock(133, 12, 136, 13);
  weight(g, 161, 1, 6);
  weight(g, 125, 1, 7, 3);

  // Quiet central vault with paired alcoves and an uninterrupted seating step.
  g.rock(83, 1, 94, 5).rock(86, 6, 91, 8)
    .rock(114, 1, 121, 5).rock(116, 6, 119, 8)
    .rock(92, 14, 116, 15).rock(99, 13, 109, 13);
  deck(g, 84, 92, 11);
  deck(g, 115, 122, 11);

  // Split the upper walk at the hatch so either lip leads down to B3.
  g.rock(60, 14, 67, 15).rock(79, 14, 86, 15);
  deck(g, 54, 72, 12);
  deck(g, 77, 81, 12);
  g.rock(25, 14, 39, 15).rock(30, 12, 34, 13);
  deck(g, 34, 43, 10);
  deck(g, 21, 29, 10);
  weight(g, 19, 1, 7, 3);
  weight(g, 51, 1, 8, 3);
  g.set(39, 6, 'e');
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
  // Step off the east lip at 17..19 for a clear drop to the foot of the sluice.
  deck(g, 12, 18, 4);
  deck(g, 9, 14, 8);
  deck(g, 6, 11, 12);
  g.rock(20, 16, 28, 17).rock(24, 18, 28, 20);
  deck(g, 10, 16, 16);

  // Ore breaks away from the right-hand hoppers. Each pocket has a solid lip.
  for (const [row, nose] of [[32, 21], [57, 20], [77, 23], [103, 20]]) {
    g.rock(nose, row, 28, row + 1).rock(nose + 2, row + 2, 28, row + 3)
      .rock(27, row + 4, 28, row + 6).set(nose, row + 1, 'A')
      .fill(nose + 3, row - 2, 28, row - 1, 'X')
      .fill(20, row - 4, 23, row - 4, '%');
  }

  // West service stairs curl around the baffles. The long landings catch
  // players steering out of the drop without blocking the chute itself.
  for (const [row, tip] of [[28, 8], [48, 10], [64, 6], [88, 10], [108, 7]]) {
    g.rock(1, row, tip, row + 1).rock(1, row + 2, tip - 3, row + 4);
    deck(g, tip + 1, 16, row);
  }
  for (const [row, x] of [[20, 7], [24, 8], [32, 10], [36, 7], [40, 4], [44, 8],
    [52, 11], [56, 8], [60, 5], [68, 8], [72, 6], [76, 3], [80, 6], [84, 9],
    [92, 11], [96, 8], [100, 5], [104, 7], [112, 11]]) {
    deck(g, x, x + 5, row);
  }
  g.rock(1, 115, 11, 117).set(6, 114, 'l');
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
  // The wall above the boss gate is solid down to it (0ae9f2e), so the shut gate seals the door.
  g.rock(56, 12, 58, 28);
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

// Mending Loft (optional mini boss: the Stitch Matron). A plain sewing floor off the east end of
// the Repair Bay: the gate shuts the door tunnel behind you, the floor stays flat so her lunge has
// to be jumped and her seams sidestepped, and the cracked closet in the east corner holds a Vessel
// that only appears after the victory.
{
  const g = room('B13').hollow();
  g.rock(1, 1, 3, 11);
  g.fill(3, 12, 3, 15, 'G');
  g.rock(4, 1, 8, 2).rock(4, 3, 5, 3).rock(19, 1, 28, 2).rock(23, 3, 28, 4);
  g.set(17, 15, 'K');
}

// Tolling Walk (the trap gallery; the machines are js/works/world/traps.js TRAPS.B14, not glyphs).
// From the spine's east deck down a stair of planks, then three machines in a row, each a new rule:
// the METRONOME's spike bands under a low ceiling (walk in step behind the rising wave), the
// swinging LANTERN whose light makes the glass bridge over the slag solid, and the GRAVITY BELL
// (strike it, walk the ceiling over the spike pit, mind the ceiling spikes). A second bell on the
// far side brings you back. The door at the east end leads to the Scriptorium.
{
  const g = room('B14').hollow();
  g.rock(1, 12, 88, 15); // the gallery floor (row 12)
  g.rock(1, 5, 4, 11); // the landing under the spine door
  g.fill(5, 7, 7, 7, '=').fill(7, 9, 10, 9, '=');
  g.rock(16, 1, 43, 8); // the metronome corridor's low ceiling (rows 9-11 open)
  g.air(46, 12, 63, 14).fill(46, 15, 63, 15, '~'); // the lantern's slag pit (the glass panes are row 12)
  g.rock(66, 1, 88, 5); // the bell hall's ceiling (walked upside down)
  g.air(71, 12, 84, 14).fill(71, 15, 84, 15, '^');
  g.fill(77, 6, 78, 6, 'v');
}

// Scriptorium (optional mini boss: the Scrivener). A bare reading floor at the end of the Tolling
// Walk; the gate shuts the door tunnel, and the cracked closet in the east corner holds a Vessel.
{
  const g = room('B15').hollow();
  g.rock(1, 1, 3, 7).rock(1, 12, 3, 15);
  g.fill(3, 8, 3, 11, 'G');
  g.rock(4, 1, 9, 2).rock(4, 3, 5, 3).rock(21, 1, 28, 2).rock(25, 3, 28, 3);
  g.set(17, 15, 'K');
}

// Lore plates (lead, after authoring).
R.B4.set(23, 30, 'i');

// MV-04 extra foes (js/works/foes/extra.js), placed after authoring: h THE HANGED (on a chain under
// the ceiling), f THE FLAYER (drifts, stares, lunges), w THE CRIER (a turret that shouts three shots).
R.B2.set(104, 5, 'h').set(40, 1, 'h');
R.B8.set(56, 6, 'f').set(66, 10, 'w'); // the flayer guards the mid-room gap, clear of the B7 entry plank (it used to drift up under it and hit an idle player)
