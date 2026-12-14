import { TILE } from '../config.js';

// Sandbox: eight compact test stations laid out left to right, separated by walls with a doorway.
// Gap and ledge sizes come from measured reach (reports/jump-movement-evolution/04-movement-benchmark.md):
//   running jump 4.7 tiles · + double jump 7.7 · jump + pistol 10.5-12.4 · pistol + double 19.5
//   jump + sniper ~19 · sniper + double ~37 · jump + pistol down rises 8.4 tiles · + double 11.2
//   jump + sniper down 4.1 · jump + double 5.7 · jump + sword up 7.8 · RPG floor blast ~12.5
const ROWS = 44, FLOOR = 38, BOTTOM = ROWS - 1;
const BAYS = { A: 0, B: 44, C: 108, D: 156, E: 196, F: 240, G: 284, H: 328, I: 390, J: 440, K: 486, L: 559 };
const COLS = 651;

const solids = [[0, 0, COLS - 1, 0], [0, 0, 0, BOTTOM], [COLS - 1, 0, COLS - 1, BOTTOM]];
const enemies = [], signs = [];
const at = (col, row) => ({ x: col * TILE + TILE / 2, bottom: row * TILE });
const block = (c0, r0, c1, r1) => solids.push([c0, r0, c1, r1]);
const floor = (c0, c1, top = FLOOR) => block(c0, top, c1, BOTTOM);
// A pit whose bottom is `depth` tiles below the floor (shallow, so a miss is a quick walk back).
const pit = (c0, c1, depth) => floor(c0, c1, FLOOR + depth);
// Divider between bays with a 4-tile doorway at floor level. The doorway has a floor tile:
// before M2 the divider column had none, leaving a 1-tile hole that dropped the player out
// of the world when walking from one bay to the next.
const divider = col => { block(col, 1, col, FLOOR - 5); block(col, FLOOR, col, BOTTOM); };
const sign = (col, row, text) => signs.push({ ...at(col, row), text });
const dummy = (col, row) => enemies.push({ ...at(col, row), kind: 'dummy' });
// Straw training dummies: `post` stands on the ground, `hang` hangs on a rope from the solid above it.
const post = (col, row) => enemies.push({ ...at(col, row), kind: 'training' });
const hang = (col, row) => enemies.push({ ...at(col, row), kind: 'training_hang' });

for (const [id, col] of Object.entries(BAYS)) if (id !== 'A' && id !== 'I') divider(col);
divider(BAYS.I - 1); // H keeps its full width; I starts behind this doorway
floor(BAYS.I - 2, BAYS.I + 1);

// ---- A · Pistol precision ------------------------------------------------------------------
{
  floor(1, 10);
  pit(11, 19, 2); // 9 tiles: a running double jump falls short (7.7), jump + pistol makes it
  floor(20, 25);
  block(22, FLOOR - 7, 24, FLOOR - 7); // 7 up: double jump reaches 5.7, jump + pistol down 8.4
  block(29, FLOOR - 11, 30, FLOOR - 11); // 4 more up and to the side: a sideways repositioning shot
  pit(26, 33, 2);
  floor(34, 43);
  block(38, FLOOR - 4, 40, FLOOR - 4);
  sign(4, FLOOR, 'A · PISTOL: one round. Fire it and the slot empties, then reloads once you are on the ground');
  sign(21, FLOOR, 'Too high for a double jump: jump, aim down, fire');
}

// ---- B · Sniper distance -------------------------------------------------------------------
{
  const o = BAYS.B;
  floor(o + 1, o + 8);
  pit(o + 9, o + 34, 3); // 26-tile gap: pistol + double jump ~19.5 tiles, sniper + double jump ~37
  for (let c = o + 13; c <= o + 31; c += 6) block(c, FLOOR + 2, c, FLOOR + 2); // distance posts every 6 tiles
  floor(o + 35, o + 63);
  block(o + 44, FLOOR - 7, o + 49, FLOOR - 1); // 7 up: jump + pistol down rises 8.4, jump + sniper down 4.1
  block(o + 56, FLOOR - 7, o + 61, FLOOR - 1);
  sign(o + 3, FLOOR, 'B · SNIPER: huge sideways kick, almost no lift. Jump, aim behind you, fire, then double jump. The gap is 26 tiles, posts every 6');
  sign(o + 7, FLOOR, 'Compare: the pistol + double jump gets about 19 tiles, the sniper + double jump about 37');
  sign(o + 41, FLOOR, 'Straight up: jump and fire the pistol down to climb this block. The sniper cannot lift you that high');
}

// ---- C · RPG environmental movement --------------------------------------------------------
{
  const o = BAYS.C;
  floor(o + 1, o + 47);
  block(o + 4, FLOOR - 11, o + 8, FLOOR - 11); // floor launch target (~12.5 tiles of lift)
  block(o + 14, FLOOR - 3, o + 16, FLOOR - 1); // side wall: stand next to it and fire into it (double jump clears it)
  block(o + 20, FLOOR - 16, o + 20, FLOOR - 4); // shaft left wall (walk in underneath)
  block(o + 25, FLOOR - 16, o + 25, FLOOR - 1); // shaft right wall
  block(o + 25, FLOOR - 16, o + 40, FLOOR - 16); // ledge over open air
  sign(o + 3, FLOOR, 'C · RPG: blasts only push you off walls, floors and ceilings. Aim at the floor and fire');
  sign(o + 12, FLOOR, 'Stand by the wall and fire into it');
  sign(o + 22, FLOOR, 'Climb the shaft: fire down, then into the walls');
  sign(o + 38, FLOOR - 16, 'Jump off and fire down in mid-air: no surface nearby, so no boost. It only pushes once it hits something close to you');
  enemies.push({ ...at(o + 33, FLOOR) });
}

// ---- D · Machine gun air control -----------------------------------------------------------
{
  const o = BAYS.D;
  floor(o + 1, o + 39);
  block(o + 1, 9, o + 7, 9); // drop-off platform (station spawn)
  block(o + 12, 18, o + 14, 18);
  block(o + 22, 24, o + 24, 24);
  block(o + 32, 15, o + 34, 15);
  block(o + 34, 30, o + 38, 30);
  block(o + 16, 32, o + 18, 32);
  sign(o + 3, 9, 'D · MACHINE GUN: hold fire aiming down to fall slowly (~110 px/s instead of 430). Aim sideways to drift');
  sign(o + 6, 9, 'Drop off once without firing, then again holding fire, and try to land on each platform');
}

// ---- E · Sword directional movement --------------------------------------------------------
{
  const o = BAYS.E;
  floor(o + 1, o + 9);
  block(o + 4, FLOOR - 7, o + 7, FLOOR - 7); // ground-to-air: jump + sword up reaches 7.8 tiles
  pit(o + 10, o + 18, 2); // 9 tiles: jump + sword forward 9.4
  floor(o + 19, o + 43);
  block(o + 22, FLOOR - 6, o + 24, FLOOR - 6); // diagonal target
  block(o + 29, FLOOR - 12, o + 30, FLOOR - 5); // hanging pillar: dash into it, walk under it
  dummy(o + 36, FLOOR - 5);
  dummy(o + 40, FLOOR - 9);
  sign(o + 2, FLOOR, { keys: 'E · SWORD: SHIFT slashes and dashes toward your aim, from the ground too. It works whatever weapon you hold', pad: 'E · SWORD: LT slashes and dashes toward your aim, from the ground too. It works whatever weapon you hold' });
  sign(o + 9, FLOOR, 'Jump, then dash forward across the gap. Press jump during a dash to cancel it into a jump');
  sign(o + 21, FLOOR, 'Dash diagonally up onto the ledge. Dash into the pillar: walls stop you, no sticking');
  sign(o + 33, FLOOR, 'Hit a dummy in mid-air: your dash and double jump come back. Chain dummy to dummy');
}

// ---- F · Pogo chain ------------------------------------------------------------------------
{
  const o = BAYS.F;
  floor(o + 1, o + 5);
  pit(o + 6, o + 37, 4);
  block(o + 6, FLOOR + 2, o + 7, BOTTOM); // step out of the pit on the left
  block(o + 36, FLOOR + 2, o + 37, BOTTOM); // and on the right
  // Spacing found by simulation: a held-right pogo chain hits all seven (tests/engine/levels.test.mjs).
  [[8, 1], [13, 1], [17, 2], [21, 3], [26, 2], [30, 3], [34, 4]].forEach(([c, h]) => dummy(o + c, FLOOR - h));
  floor(o + 38, o + 43);
  block(o + 40, FLOOR - 12, o + 43, FLOOR - 12); // too high from the floor (jump + double + dash = 10.6), easy after a pogo refresh
  sign(o + 2, FLOOR, 'F · POGO: aim down and slash a dummy below you to bounce. Each hit gives back your dash and double jump');
  sign(o + 39, FLOOR, 'Pogo the last dummy, then double jump and dash up onto the high ledge');
}

// ---- G · Projectile deflection -------------------------------------------------------------
{
  const o = BAYS.G;
  floor(o + 1, o + 43);
  enemies.push({ ...at(o + 37, FLOOR), kind: 'turret', angle: 180, interval: 1.4, range: 400 });
  block(o + 14, FLOOR - 9, o + 18, FLOOR - 9);
  enemies.push({ ...at(o + 16, FLOOR - 9), kind: 'turret', aim: 'player', interval: 2, range: 200, phase: 0.7 });
  sign(o + 3, FLOOR, 'G · DEFLECT: slash an orb just before it reaches you, facing it, and it flies back faster. Top right counts hits, deflects and dodges');
  sign(o + 24, FLOOR, 'Swing early or late, or face away: it hits you. A dash through it is only a dodge, not a deflect');
  sign(o + 28, FLOOR, 'Dash once, then deflect again right away: no dash left, the slash still deflects');
}

// ---- H · Combined movement -----------------------------------------------------------------
{
  const o = BAYS.H;
  floor(o + 1, o + 6);
  pit(o + 7, o + 24, 3);
  dummy(o + 15, FLOOR - 3);
  floor(o + 25, o + 29);
  block(o + 30, FLOOR - 10, o + 32, FLOOR - 1); // wall: RPG, hook, wall jump
  floor(o + 33, o + 60);
  block(o + 39, FLOOR - 14, o + 43, FLOOR - 14);
  dummy(o + 48, FLOOR - 12);
  block(o + 53, FLOOR - 18, o + 60, FLOOR - 18);
  enemies.push({ ...at(o + 45, FLOOR) });
  sign(o + 2, FLOOR, 'H · COMBINED: no set route. Try pistol into sword, RPG off the wall into sniper, hook into sword into pogo');
  sign(o + 34, FLOOR, 'Reach the top-right ledge any way you like. A dummy hit mid-air refreshes your dash and double jump');
}

// ---- I · Training dummies ------------------------------------------------------------------
// Stationary straw targets: never move, never die, no AI. Every weapon, the sword, pogo and
// reflected orbs register on them; the hook latches to them like an anchor.
{
  const o = BAYS.I;
  floor(o + 1, o + 30);
  floor(o + 42, o + 49);
  post(o + 7, FLOOR);
  block(o + 12, FLOOR - 13, o + 28, FLOOR - 13); // rigging beam for the suspended dummies
  hang(o + 14, FLOOR - 2);
  hang(o + 18, FLOOR - 4);
  hang(o + 22, FLOOR - 7);
  hang(o + 26, FLOOR - 10);
  pit(o + 31, o + 41, 3);
  block(o + 31, FLOOR - 12, o + 41, FLOOR - 12); // beam over the pogo pit
  // Rising steps, spacing found by simulation (tests/engine/dummy.test.mjs): a held-right chain hits all three.
  hang(o + 33, FLOOR);
  hang(o + 36, FLOOR - 1);
  hang(o + 40, FLOOR - 2);
  block(o + 44, FLOOR - 3, o + 48, FLOOR - 1);
  enemies.push({ ...at(o + 46, FLOOR - 3), kind: 'turret', angle: 180, interval: 1.6, range: 260 });
  sign(o + 2, FLOOR, 'I · TRAINING DUMMIES: they never move or break. Try every weapon, the sword, the hook (it anchors) and reflected orbs');
  sign(o + 10, FLOOR, 'Suspended dummies at four heights: hit one in mid-air to refresh your dash and double jump');
  sign(o + 29, FLOOR, 'Pogo across the pit: aim down and slash each dummy. T toggles the turret, ` then Y resets the counters');
}

// ---- J · Machine-gun ground effect lab ------------------------------------------------------
// Flat run, uneven steps, a gap and narrow pillars to test hovering near terrain, edges and
// terrain disappearing below. GROUND is the default air mode (M2.1); ` then N compares it with
// current/support.
{
  const o = BAYS.J;
  block(o + 1, 26, o + 6, 26); // drop-off ledge (station spawn)
  floor(o + 1, o + 14);
  block(o + 15, FLOOR - 1, o + 17, FLOOR - 1); // +1
  block(o + 18, FLOOR - 2, o + 20, FLOOR - 1); // +2
  block(o + 21, FLOOR - 1, o + 23, FLOOR - 1); // +1
  floor(o + 15, o + 26);
  pit(o + 27, o + 43, 5); // deep pit: terrain disappears below
  block(o + 31, FLOOR, o + 32, FLOOR + 4); // narrow pillar
  block(o + 38, FLOOR - 2, o + 39, FLOOR + 4); // taller pillar
  block(o + 42, FLOOR + 2, o + 43, BOTTOM); // step out on the right
  floor(o + 44, o + 45); // up to the doorway into K
  sign(o + 3, 26, 'J · MG GROUND EFFECT (default): drop off and hold fire aiming down. Debug overlay (`) then N compares CURRENT / SUPPORT / GROUND');
  sign(o + 9, FLOOR, 'The gun cushions you ~2 tiles above the floor while the magazine lasts. Drift over the steps and off the edge');
}

// ---- K · Camera rooms ----------------------------------------------------------------------
// Three rooms for the fixed-room camera demo (camera mode E: ` then V). Rooms 1 and 2 are
// exactly one view wide and are framed whole; room 3 is a tall shaft the camera scrolls inside.
// In every other camera mode this is just an ordinary stretch of level.
const cameraRooms = [];
{
  const o = BAYS.K;
  floor(o + 1, o + 72);
  block(o + 1, 25, o + 47, 25); // low ceiling over rooms 1-2
  divider(o + 24);
  divider(o + 48);
  cameraRooms.push([o + 1, 26, o + 24, 38], [o + 25, 26, o + 48, 38], [o + 49, 10, o + 72, 38]);
  // Room 1: steps
  block(o + 8, FLOOR - 2, o + 11, FLOOR - 1);
  block(o + 14, FLOOR - 5, o + 18, FLOOR - 5);
  // Room 2: a pit and a dummy
  pit(o + 29, o + 38, 2);
  block(o + 32, FLOOR - 4, o + 35, FLOOR - 4);
  post(o + 44, FLOOR);
  // Room 3: a climb to the top of the shaft
  block(o + 49, 9, o + 72, 9);
  for (const [c0, c1, r] of [[52, 56, 34], [60, 64, 30], [53, 57, 26], [62, 66, 22], [55, 60, 18], [66, 71, 14]]) block(o + c0, r, o + c1, r);
  sign(o + 3, FLOOR, 'K · CAMERA ROOMS: the default camera is D. Debug overlay (`) then V compares modes A-E; in E each room is framed whole');
  sign(o + 51, FLOOR, 'Tall room: in mode E the camera scrolls inside the room and stops at its edges');
}

// ---- L · Switching course -------------------------------------------------------------------
// M2 phase 7.5: one short standardized course for comparing the weapon switching modes
// (Weapon switching in the menu, or ` then O). Four obstacles, each one solvable by several
// weapons and by none of the movement-only moves (jump, double jump, sword dash):
//   1 a 12-tile step · 2 a 22-tile gap down to a lower landing · 3 a 15-tile pit · 4 a 16-tile wall.
// A miss always leaves a way back: the start floor, a ladder of steps out of gap 2, a shallow pit.
{
  const o = BAYS.L;
  floor(o + 1, o + 12); // start
  block(o + 13, 26, o + 22, BOTTOM); // 1: 12-tile step
  floor(o + 23, o + 44); // floor of gap 2 (12 tiles below the step)
  block(o + 23, 35, o + 24, 35); // ladder back up to the step after a miss
  block(o + 26, 32, o + 27, 32);
  block(o + 23, 29, o + 24, 29);
  block(o + 45, 32, o + 52, BOTTOM); // 2: landing, 6 tiles lower than the step
  floor(o + 53, o + 60);
  pit(o + 61, o + 75, 2); // 3: 15-tile pit
  floor(o + 76, o + 80);
  block(o + 81, 22, o + 90, BOTTOM); // 4: 16-tile wall, the finish on top
  post(o + 87, 22);
  sign(o + 2, FLOOR, 'L · SWITCHING COURSE: compare MANUAL / ASSISTED / SEQUENCE (menu: Weapon switching, or ` then O)');
  sign(o + 6, FLOOR, 'Four obstacles, each needs a weapon and each has several answers. Reach the dummy on top');
}

const stationNames = {
  A: 'Pistol precision', B: 'Sniper distance', C: 'RPG surfaces', D: 'Machine gun air control',
  E: 'Sword directions', F: 'Pogo chain', G: 'Deflection', H: 'Combined route',
  I: 'Training dummies', J: 'MG ground effect', K: 'Camera rooms', L: 'Switching course',
};
const stationSpawn = { A: [4, FLOOR], B: [BAYS.B + 4, FLOOR], C: [BAYS.C + 2, FLOOR], D: [BAYS.D + 4, 9], E: [BAYS.E + 3, FLOOR], F: [BAYS.F + 3, FLOOR], G: [BAYS.G + 6, FLOOR], H: [BAYS.H + 3, FLOOR], I: [BAYS.I + 3, FLOOR], J: [BAYS.J + 3, 26], K: [BAYS.K + 3, FLOOR], L: [BAYS.L + 3, FLOOR] };

export const SANDBOX = { ROWS, FLOOR, BAYS, COLS };

export default {
  id: 'test',
  name: 'Sandbox',
  cols: COLS,
  rows: ROWS,
  solids,
  spawn: at(...stationSpawn.A),
  stations: Object.entries(stationSpawn).map(([id, [c, r]]) => ({ id, name: stationNames[id], ...at(c, r) })),
  enemies,
  signs,
  cameraRooms,
  weapons: 'all',
  showHelp: false,
};
