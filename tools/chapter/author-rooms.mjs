// Authoring source for The First Trial's room maps. Draws every room with exact geometry and
// writes js/chapter/room-maps.js (generated; do not edit that file by hand).
//
//   node tools/chapter/author-rooms.mjs          write the module
//   node tools/chapter/author-rooms.mjs r03      also print room r03 with row/column numbers
//
// Legend: # stone  % crumble  X cracked (any attack)  Y reinforced (RPG blast only)  = plank
//         ^ v > < spikes  ~ slag  A hook anchor  G gate
//         P start  c crawler  h charger  w bulwark  d drifter  s sentry  o bellows pod
//         B bell  W weapon pedestal  R relic  S sign  E exit  K boss
//
// Measured reach (tools/chapter/measure.mjs, tiles): run jump 5.2 wide / 2.9 high; + double jump
// 8.2 / 5.6; + sword 13.4 wide; pistol + double + sword ~19.8 wide; sniper + double + sword ~40
// wide; double + sword up 10.6; double + pistol + sword up 15.3; RPG floor blast 12.5 high.
// Two walls 5 or fewer tiles apart can be wall-jumped forever; 6+ apart cannot, so required
// climbs never use narrow shafts. Machine gun skims ~10 tiles over 1-deep slag (ground effect
// needs stone within 60 px), but not over deep slag.
import { writeFileSync } from 'node:fs';
import { Grid } from './grid.mjs';

const R = {};
const room = (id, w, h) => (R[id] = new Grid(w, h));

// ---------------------------------------------------------------------------------------
// GATEHOUSE
// r01 Outer Gate: run, jump, double jump, sword dash, pogo off a crawler, pogo off spikes.
{
  const g = room('r01', 64, 17);
  g.fill(0, 15, 63, 16, '#');
  g.fill(0, 1, 63, 2, '#');                 // heavy lintel
  g.set(3, 14, 'P').set(6, 14, 'S');
  g.fill(9, 13, 11, 14, '#');               // knee wall: jump
  g.fill(17, 15, 19, 15, '^');              // 3-wide spike pit: run jump (5.2)
  g.set(22, 14, 'S').set(28, 14, 'c');      // sword sign, first crawler
  g.set(31, 14, 'S');                       // double-jump sign
  g.fill(34, 10, 40, 14, '#');              // 5-high plateau: double jump (5.6)
  g.set(37, 9, 'c');                        // crawler on the plateau: pogo it
  g.set(39, 9, 'S');                        // spike-pogo sign
  g.fill(41, 15, 55, 15, '^');              // 15-wide spike field below the plateau
  g.fill(46, 3, 50, 4, '#');                // low lintel over the field (no free arc)
  g.door('R', 12, 14);
}

// r02 Bell Court: bell, pistol pedestal, exit 12 + 6 tiles up (needs the pistol).
{
  const g = room('r02', 40, 26);
  g.fill(0, 24, 39, 25, '#');
  g.door('L', 21, 23);
  g.set(4, 23, 'B').set(10, 23, 'S').set(14, 23, 'W');
  g.fill(18, 12, 24, 13, '#');              // floating mid ledge: 12 up (> 10.6 without pistol)
  g.set(21, 11, 'S');
  g.fill(32, 6, 38, 7, '#');                // exit ledge, 6 up from the mid ledge
  g.fill(26, 1, 38, 2, '#');
  g.door('R', 3, 5);
}

// r03 Rampart Walk: pillars over spikes, drifter pogo chain, sentry deflection.
// Secret: the cracked cap of pillar D drops into the Undercroft (S1).
{
  const g = room('r03', 72, 20);
  g.door('L', 10, 12);
  g.fill(1, 13, 6, 18, '#');
  g.fill(7, 18, 70, 18, '^');
  g.fill(13, 12, 15, 18, '#');              // pillar A (gap 6)
  g.set(19, 9, 'd').set(24, 7, 'd').set(28, 9, 'd'); // drifters over the 15-wide gap
  g.fill(31, 12, 33, 18, '#');              // pillar B
  g.fill(40, 11, 42, 18, '#');              // pillar C (gap 6)
  g.fill(46, 2, 48, 2, '#').set(47, 3, 's'); // sentry
  g.fill(51, 12, 55, 18, '#');              // pillar D (gap 8)
  g.set(53, 12, 'X').fill(53, 13, 53, 19, '.'); // cracked cap and hidden shaft
  g.fill(60, 13, 70, 18, '#');
  g.door('R', 10, 12);
}

// S1 The Undercroft: secret below the ramparts. A relic 11 up from a crumbling step (pistol).
// Exits into the Chain Gallery's lower passage (skips the Bellows Shaft).
{
  const g = room('s1', 36, 22);
  g.door('T', 6, 6);
  g.fill(0, 20, 35, 21, '#');
  g.fill(9, 17, 12, 17, '%');               // crumbling step, 3 up
  g.fill(16, 6, 21, 6, '#').set(18, 5, 'R'); // relic shelf, 11 up from the step
  g.fill(15, 1, 22, 2, 'v');                // spikes over the shelf: no free overshoot
  g.fill(14, 1, 23, 1, '#');
  g.set(4, 19, 'S');
  g.set(27, 19, 'c');
  g.door('R', 17, 19);
}

// ---------------------------------------------------------------------------------------
// BELLOWS SHAFTS
// r04 Bellows Shaft: a 35-tile climb. Sword up (A), quick hop off crumbling stone (B), pistol
// boost (C), sword up (D), then pop a bellows pod from above to be thrown up to the exit ledge.
// Dash charges refill only after ~0.9 s on the ground, so each step needs a different tool.
{
  const g = room('r04', 34, 44);
  g.fill(0, 41, 33, 42, '#');
  g.door('L', 38, 40);
  g.set(4, 40, 'S');
  g.set(11, 37, 'o');                       // practice pod near the floor (pop it from above)
  g.fill(20, 35, 25, 35, '#');              // A: 6 up (needs the sword)
  g.fill(10, 31, 15, 31, '%');              // B: 4 up, crumbles (jump + double, no time to wait)
  g.fill(17, 24, 22, 24, '#');              // C: 7 up from B (pistol: the dash is still spent)
  g.set(29, 27, 's');
  g.set(12, 20, 'd');
  g.fill(6, 17, 11, 17, '=');               // D: plank, 7 up (sword again)
  g.set(16, 14, 'o');                       // pod above-right of D: pop it from above
  g.fill(27, 6, 32, 7, '#');                // exit ledge, 11 up from D
  g.door('R', 3, 5);
}

// r05 Chain Gallery: hook pedestal, then anchors over a spike gallery under an unreachable
// ceiling. Lower-left passage from the Undercroft.
{
  const g = room('r05', 70, 30);
  g.fill(0, 28, 69, 29, '#');
  g.door('L', 21, 23);                      // from the Bellows Shaft
  g.fill(1, 24, 12, 24, '#');               // start ledge (passage below)
  g.set(5, 23, 'S').set(9, 23, 'W');
  g.door('L', 25, 27);                      // from the Undercroft
  g.set(3, 27, 'S');
  g.fill(17, 28, 63, 28, '^');
  g.set(22, 14, 'A');
  g.set(38, 11, 'A');
  g.set(54, 14, 'A');
  g.set(30, 17, 'd').set(47, 17, 'd');
  g.fill(63, 22, 69, 28, '#');
  g.set(60, 7, 's').fill(59, 6, 61, 6, '#');
  g.door('R', 19, 21);
}

// r06 Pressure Lift: vertical, hook + pods + pistol between sentries. Left wall is spiked.
{
  const g = room('r06', 36, 44);
  g.fill(0, 41, 35, 42, '#');
  g.door('L', 38, 40);
  g.fill(1, 12, 1, 36, '>');                // spiked left wall
  g.set(18, 32, 'A').set(10, 24, 'A').set(24, 17, 'A').set(14, 10, 'A');
  g.set(26, 34, 'o').set(30, 21, 'o');      // pods: the right-hand plank route
  g.set(31, 26, 's').set(5, 8, 's');
  g.fill(26, 30, 30, 30, '=');
  g.fill(29, 6, 34, 7, '#');
  g.door('R', 3, 5);
}

// ---------------------------------------------------------------------------------------
// FORGE HALLS
// r07 Forge Floor: machine gun pedestal, shallow slag skims, chargers that smash cracked walls.
// Secret: a high shelf and a long hover to a cracked wall hiding the Forgotten Mortar (S2).
{
  const g = room('r07', 72, 24);
  g.fill(0, 20, 71, 22, '#');
  g.door('L', 17, 19);
  g.set(4, 19, 'S').set(8, 19, 'W');
  g.fill(13, 20, 22, 20, '~');              // 10-wide shallow slag: MG skim (or a big jump)
  g.fill(13, 13, 22, 14, '#').fill(13, 15, 22, 15, 'v'); // spike ceiling: a single hop clears, a double jump does not
  g.set(36, 19, 'h').set(47, 19, 'h');
  g.fill(51, 17, 51, 19, 'X');              // cracked barrier: a charger (or you) breaks it
  g.fill(51, 10, 51, 16, '#');             // wall below the far ledge only: the secret gap stays open above it
  g.fill(54, 20, 63, 20, '~');              // second skim
  g.fill(54, 13, 63, 14, '#').fill(54, 15, 63, 15, 'v');
  g.door('R', 17, 19);
  // secret shelf route (upper)
  g.fill(26, 9, 34, 9, '#');                // shelf: 11 up from the floor
  g.set(30, 8, 'S');
  g.fill(52, 9, 70, 9, '#');                // far ledge across a 17-wide gap
  g.fill(64, 6, 64, 8, 'X');
  g.door('R', 6, 8);
}

// S2 The Forgotten Mortar: early rocket launcher and a relic 17 up (rocket jump).
{
  const g = room('s2', 34, 22);
  g.fill(0, 20, 33, 21, '#');
  g.door('L', 17, 19);
  g.set(6, 19, 'S').set(14, 19, 'W');
  g.fill(22, 3, 27, 3, '#').set(24, 2, 'R');
  g.fill(21, 4, 28, 4, '#');
  g.fill(28, 12, 32, 12, '#');
}

// r08 Quench Pools: slag basin with crumbling islands, pods and a drifter; exit high right.
{
  const g = room('r08', 70, 24);
  g.fill(0, 20, 69, 22, '#');
  g.door('L', 17, 19);
  g.fill(9, 20, 62, 21, '~');               // deep slag basin
  g.fill(13, 17, 15, 17, '%');
  g.fill(24, 16, 26, 21, '#');              // stone pillar
  g.set(31, 14, 'o');
  g.fill(39, 15, 41, 15, '%');
  g.set(47, 13, 'o');
  g.fill(54, 14, 56, 21, '#');
  g.fill(57, 21, 62, 21, '#').fill(57, 20, 62, 20, '~'); // shallow tail: MG skim
  g.fill(60, 12, 68, 12, '#');
  g.set(28, 10, 'd');
  g.fill(35, 2, 37, 2, '#').set(36, 3, 's');     // sentry high over the first pod jump (clear of the jump arcs)
  g.door('R', 9, 11);
}

// r09 Anvil Hall: arena. The exit gate opens when the bulwarks, sentry and crawler fall.
// Shortcut: a reinforced wall high right (rocket only) leads straight to the Slag Sluice.
{
  const g = room('r09', 52, 22);
  g.fill(0, 18, 51, 20, '#');
  g.door('L', 15, 17);
  g.fill(10, 12, 15, 12, '=').fill(36, 12, 41, 12, '=');
  g.fill(24, 11, 28, 11, '#');
  g.set(20, 17, 'w').set(34, 17, 'w').set(40, 17, 'c');
  g.set(26, 12, 's');                       // sentry slung under the central platform: deflect or jump-slash it
  g.fill(49, 15, 49, 17, 'G');
  g.fill(44, 7, 50, 7, '#');
  g.fill(48, 4, 48, 6, 'Y');
  g.door('R', 4, 6);
  g.door('R', 15, 17);
}

// ---------------------------------------------------------------------------------------
// SLAG WORKS
// r10 Ash Vault: rocket pedestal; a 14-high step (rocket jump) and a reinforced exit wall.
{
  const g = room('r10', 40, 32);
  g.fill(0, 28, 39, 30, '#');
  g.door('L', 25, 27);
  g.set(5, 27, 'S').set(10, 27, 'W');
  g.fill(18, 14, 25, 27, '#');              // the step: 14 up
  g.set(21, 13, 'S');
  g.set(35, 13, 's');
  g.fill(30, 6, 38, 7, '#');                // exit ledge, 8 up from the step
  g.fill(30, 1, 38, 2, '#');
  g.fill(34, 3, 34, 5, 'Y');
  g.door('R', 3, 5);
}

// r11 Kiln Chimney: rocket climb up a 14-wide chimney with reinforced floors, over slag.
{
  const g = room('r11', 36, 46);
  g.fill(0, 43, 35, 44, '#');
  g.door('L', 40, 42);
  g.fill(9, 43, 34, 43, '~');
  g.fill(10, 8, 10, 38, '#').fill(25, 8, 25, 38, '#');
  g.fill(14, 36, 20, 36, '#');
  g.fill(11, 29, 24, 29, 'Y');
  g.fill(19, 24, 24, 24, '#');
  g.fill(11, 18, 16, 18, '#');
  g.fill(11, 13, 24, 13, 'Y');
  g.set(22, 20, 'd');
  g.fill(26, 5, 34, 5, '#');
  g.door('R', 2, 4);
}

// r12 Slag Sluice: everything so far. Upper entry from the chimney, lower entry from the
// Anvil Hall shortcut. Exit right.
{
  const g = room('r12', 76, 26);
  g.fill(0, 23, 75, 24, '#');
  g.door('L', 7, 9);
  g.fill(1, 10, 9, 10, '#');
  g.door('L', 19, 21);
  g.fill(1, 22, 9, 22, '#');
  g.fill(10, 22, 70, 22, '~');
  g.set(18, 12, 'A').set(30, 8, 'A');
  g.fill(36, 16, 46, 16, '#').set(40, 15, 'h');
  g.fill(46, 13, 46, 15, 'X');
  g.fill(52, 18, 60, 18, '#').fill(52, 19, 60, 21, '#');
  g.fill(52, 17, 60, 17, '~');
  g.fill(52, 12, 60, 13, '#').fill(52, 14, 60, 14, 'v');
  g.set(64, 10, 'o');
  g.fill(61, 19, 74, 22, '#');              // exit ledge runs back to the block (no slag pocket)
  g.set(56, 5, 's').fill(55, 4, 57, 4, '#');
  g.door('R', 16, 18);
}

// ---------------------------------------------------------------------------------------
// CRUCIBLE SPIRE
// r13 Sight Line: sniper pedestal; gaps too long for anything but the sniper's recoil.
{
  const g = room('r13', 84, 22);
  g.fill(0, 19, 83, 20, '#');
  g.door('L', 16, 18);
  g.set(4, 18, 'S').set(9, 18, 'W');
  g.fill(14, 19, 76, 19, '^');
  g.fill(1, 1, 82, 2, '#');
  g.fill(36, 14, 40, 19, '#');
  g.set(38, 9, 's');                        // sentry over the pillar
  g.fill(70, 14, 82, 19, '#');
  g.set(74, 8, 's').fill(73, 7, 75, 7, '#');
  g.door('R', 11, 13);
}

// r14 The Gauntlet: one long climb over a spike floor that asks for every tool in turn:
// double jump to the first step, hook and slingshot, a drifter pogo chain, a bulwark on the
// last ledge, a reinforced wall only a rocket opens, and a long gap to the exit ledge.
// Secret: the cracked floor just inside the entrance drops into the Examiner's Notes (S3).
{
  const g = room('r14', 90, 30);
  g.fill(0, 27, 89, 28, '#');
  g.door('L', 24, 26);
  g.fill(10, 27, 80, 27, '^');
  g.fill(1, 1, 88, 2, '#');
  g.fill(5, 27, 5, 28, 'X').door('B', 5, 5);   // secret: strike the floor, fall through
  g.fill(14, 23, 17, 23, '#');              // A: 4 up, 4 across (double jump)
  g.set(29, 13, 'A');                       // B: hook, slingshot
  g.fill(36, 20, 40, 20, '#');
  g.set(46, 17, 'd').set(52, 15, 'd');      // C: drifter pogo chain
  g.fill(57, 16, 66, 16, '#');              // D: bulwark ledge
  g.set(60, 15, 'w');
  g.fill(66, 3, 66, 15, 'Y');               // E: reinforced wall, rocket only
  g.set(76, 3, 's');                        // sentry under the ceiling, over the last gap
  g.fill(82, 11, 88, 11, '#');              // F: exit ledge, 15 across and 5 up from D
  g.door('R', 8, 10);
}

// S3 The Examiner's Notes: relic and lore. Leads into the Examiner's Door, beside the bell.
{
  const g = room('s3', 34, 18);
  g.fill(0, 16, 33, 16, '#');
  g.door('T', 5, 5);                        // dropped in from the Gauntlet's cracked floor
  g.set(10, 15, 'S').set(16, 15, 'S').set(22, 15, 'S').set(27, 11, 'R');
  g.fill(25, 12, 29, 12, '#');
  g.door('R', 13, 15);
}

// r15 The Examiner's Door: bell, lore, the arena door.
{
  const g = room('r15', 40, 20);
  g.fill(0, 17, 39, 19, '#');
  g.door('L', 14, 16);
  g.door('L', 6, 8);
  g.fill(1, 9, 8, 9, '#');
  g.set(14, 16, 'B').set(20, 16, 'S');
  g.door('R', 14, 16);
}

// ---------------------------------------------------------------------------------------
// The Crucible Heart: boss arena (40 x 22). The gate behind you shuts while the Examiner lives.
{
  const g = room('arena', 40, 22);
  g.fill(0, 19, 39, 21, '#');
  g.door('L', 16, 18);
  g.fill(2, 16, 2, 18, 'G');
  g.set(20, 7, 'K');
  g.fill(7, 14, 11, 14, '#').fill(28, 14, 32, 14, '#'); // stone ledges: safe ground above the flood
  g.fill(37, 16, 38, 18, '.').set(37, 18, 'E');
}

const out = ['// GENERATED by tools/chapter/author-rooms.mjs. Do not edit by hand.', 'export const MAPS = {'];
for (const [id, g] of Object.entries(R)) {
  out.push(`  ${id}: [`);
  for (const l of g.lines()) out.push(`    '${l}',`);
  out.push('  ],');
}
out.push('};', '');
writeFileSync(new URL('../../js/chapter/room-maps.js', import.meta.url), out.join('\n'));
for (const id of process.argv.slice(2)) if (R[id]) console.log(`${id}\n${R[id].print()}\n`);
console.log(`wrote ${Object.keys(R).length} rooms`);
