// The Foe Lab: a developer test room for the smarter Salvager, Tracker and Hanged
// (js/works/foes/smart.js) and the Lookout, Piston, Flayer and Carrier (smart2.js). Open it with ?foelab (http://127.0.0.1:8080/?foelab). Like the
// Bestiary it exists only for that run: added to the room tables when the run starts, in no door,
// no world map and no ROOM_ORDER, and the run is a dev run (never saved, every gun and the Hook).
// Reload the page to bring every foe back.
//
//   1. SALVAGERS  a floor with a high shelf: stand on the shelf (out of lunge reach) and they spit
//                 slag that leaves burning puddles; on the floor they lunge; shoot them and they hop back.
//   2. TRACKERS   an open hall with planks: they keep their distance, listen, then shriek crescents
//                 at where you will be; stand right next to one for the ring of echoes; shoot to see them jink.
//   3. HANGED     two low perches over the floor (they land and send shock waves, then slam again if you
//                 stay), and one long chain in the open (it bursts bile mid-air). Stand beside a perch to
//                 be spat at; run under one to see it drop ahead of you.
import { ROOMS } from '../rooms.js';
import { RECTS } from './layout.js';
import { ROOMS as AMBIENCE_ROOMS } from '../audio/ambience.js';
import { FOE_OF } from '../foes/roles.js';
import { REVENANT_GLYPH as REVENANT } from '../foes/revenant.js';

export const FOE_LAB = 'ZL';
const H = 17, COLS = 210, CELL = 30, FLOOR = H - 2;

export function installFoeLab() {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(COLS) : `#${'.'.repeat(COLS - 2)}#`).split(''));
  const fill = (r0, r1, c0, c1, ch = '#') => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch; };
  const signs = [];
  const sign = (c, text) => { g[FLOOR][c] = 'S'; signs.push(text); };

  // Start: spawn, a rest lamp, the room's note.
  g[FLOOR][3] = 'P'; g[FLOOR][5] = 'r';
  sign(7, 'THE FOE LAB: the smarter Salvager, Tracker and Hanged. Jump the low walls to move on. Reload the page to bring every foe back.');

  // 1. Salvagers: a floor arena and a high shelf (out of lunge reach) with a plank up to it.
  sign(10, '1. SALVAGERS. On the floor they lunge (watch the bite mark). Up on the shelf they spit slag at you: follow the dotted arc. Shoot them and they hop back.');
  fill(12, 12, 13, 15, '=');          // plank step
  fill(9, 9, 17, 21, '=');            // the shelf (a plank: jump up through it)
  g[FLOOR][19] = 'c'; g[FLOOR][26] = 'c';
  fill(FLOOR - 2, FLOOR, 30, 30);     // low wall

  // 2. Trackers: an open hall with two planks to fight from.
  sign(33, '2. TRACKERS. They keep their distance, listen (closing rings), then shriek at where you will be. Hug one for the ring of echoes. Shoot one and it jinks aside. The sword sends shrieks back.');
  fill(11, 11, 37, 41, '=');
  fill(9, 9, 50, 54, '=');
  g[6][44] = 't'; g[5][53] = 't';
  g[FLOOR][45] = 'r';
  fill(FLOOR - 2, FLOOR, 60, 60);     // low wall

  // 3. Hanged: two low perches over the floor and one long chain in the open.
  sign(63, '3. HANGED. Run under a perch and it drops ahead of you (red bracket = where it lands). Stay under: it slams again. Stand beside it: it spits bile. The far one hangs in the open and bursts mid-air.');
  g[FLOOR][65] = 'r';
  fill(1, 8, 68, 72); g[9][70] = 'h';
  fill(1, 8, 76, 80); g[9][78] = 'h';
  g[1][85] = 'h';
  fill(FLOOR - 2, FLOOR, 89, 89);     // low wall

  // 4. Lookout: a floor with a plank to jump from (airborne = it fans its shot).
  sign(92, '4. LOOKOUT. It tracks you with a dotted red sight, then the line goes solid and blinks: move! Every third shot (or when you jump) it fans five orbs. The sword sends the lance back.');
  g[FLOOR][94] = 'r';
  fill(11, 11, 98, 101, '=');
  g[FLOOR - 5][106] = 'e';
  fill(FLOOR - 2, FLOOR, 112, 112);   // low wall

  // 5. Piston: a floor run and a plank above it.
  sign(115, '5. PISTON. It charges along the floor and brakes if you jump over it. Stand on the plank above it and it rams its rod straight up (watch the fire column). A charge ends with steam waves.');
  fill(11, 11, 122, 127, '=');
  g[FLOOR][130] = 'p';
  fill(FLOOR - 2, FLOOR, 137, 137);   // low wall

  // 6. Flayer: open air.
  sign(140, '6. FLAYER. It stares, then lunges at where you will be. Dodge it close and it strikes again. From afar it throws four needles (marked before they fly).');
  g[FLOOR][142] = 'r';
  g[FLOOR - 6][150] = 'f';
  fill(FLOOR - 2, FLOOR, 157, 157);   // low wall

  // 7. Carrier: the hanging heart that throws you up. Kill it to see it burst.
  sign(160, '7. CARRIER. Touch the caged heart and it throws you up. Hit it to see it burst; it grows back.');
  g[FLOOR - 4][168] = 'a';
  fill(FLOOR - 2, FLOOR, 174, 174);   // low wall

  // 8. The Revenant Engine: a long floor and a plank, room to blink behind you.
  FOE_OF[REVENANT] = 'wk_revenant';
  sign(177, '8. THE REVENANT ENGINE (new). Five sword moves: the cleave, the rising cut (jump and it cuts up at you), the thrust (back off and it lunges), the spin (get behind it and it turns), the ground rend (jump the fire wave). Its ghost outline shows where it will land behind you, even in the air. At range it locks a beam: get off the line. At half health it overclocks.');
  g[FLOOR][179] = 'r';
  fill(11, 11, 186, 190, '=');
  g[FLOOR][198] = REVENANT;

  ROOMS[FOE_LAB] = {
    name: 'The Foe Lab', district: 'A', zone: 'Test', zoneId: 'wk_intake',
    map: g.map(row => row.join('')), params: { S: signs },
  };
  // The ambience table is built at import time, before this runtime room exists (see bestiary.js).
  if (!AMBIENCE_ROOMS[FOE_LAB]) AMBIENCE_ROOMS[FOE_LAB] = AMBIENCE_ROOMS.A2;
  RECTS[FOE_LAB] = [[200, 220, COLS / CELL, 1]];
  return FOE_LAB;
}
