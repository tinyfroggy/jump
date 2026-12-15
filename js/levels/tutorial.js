import { TILE } from '../config.js';

const COLS = 212, ROWS = 32;
// Machine gun landing: 15 tiles out and 13 down from the ledge at col 146. A plain running jump + double jump
// falls ~4 tiles short; jump -> machine gun glide -> double jump lands (tests/engine/levels.test.mjs).
const MG_LAND = 161;
// Sniper pit (24 tiles, at the lower level): pistol + double jump ~19.5 tiles falls short, sniper + double ~37.
const SNIPER_PIT = [176, 199];

const at = (col, row) => ({ x: col * TILE + TILE / 2, bottom: row * TILE });

const sign = (col, row, text) => ({ ...at(col, row), text });

export default {
  id: 'tutorial',
  name: 'Tutorial',
  cols: COLS,
  rows: ROWS,
  solids: [
    [0, 0, COLS - 1, 0],
    [0, 0, 0, ROWS - 1],
    [COLS - 1, 0, COLS - 1, ROWS - 1],
    [0, 30, 43, 31],
    [14, 28, 23, 29],
    [24, 24, 33, 29],
    [40, 14, 40, 27],
    [44, 18, 51, 31],
    [52, 8, 57, 31],
    [70, 11, 81, 31],
    [91, 11, 110, 31],
    // pogo pit 111-125 (falling in = back to the checkpoint): run + double jump falls short, pogo + double jump makes it
    [126, 11, 146, 31],
    // machine gun drop: open void below the ledge, landing platform far below
    [MG_LAND, 24, SNIPER_PIT[0] - 1, 31],
    // sniper pit, then the exit platform
    [SNIPER_PIT[1] + 1, 24, COLS - 1, 31],
  ],
  spawn: at(3, 30),
  enemies: [
    at(77, 11),
    { ...at(100, 9), kind: 'dummy' },
    { ...at(114, 11), kind: 'dummy' },
    { ...at(119, 11), kind: 'dummy' },
    { ...at(140, 11), kind: 'turret', angle: 180, interval: 1.6, range: 170 },
  ],
  weapons: [],
  showHelp: false,
  signs: [
    sign(6, 30, { keys: 'Move with A / D (or the arrow keys)', pad: 'Move with the left stick or the D-pad' }),
    sign(11, 30, { keys: 'SPACE to jump. Hold it to jump higher', pad: 'A to jump. Hold it to jump higher' }),
    sign(20, 28, 'Too high? Press jump again in the air to double jump'),
    sign(37, 30, 'Wall jump: press jump while touching a wall. Bounce between the walls to climb the shaft'),
    sign(50, 18, {
      keys: 'RPG: rockets push you off whatever they hit nearby. Stand by the wall, aim straight down (mouse) and click',
      pad: 'RPG: rockets push you off whatever they hit nearby. Stand by the wall, aim straight down (right stick) and pull RT',
    }),
    sign(57, 8, {
      keys: 'HOOK: click on the far ledge to pull yourself over. Press jump mid-pull to let go and fling. Right-click drops the hook',
      pad: 'HOOK: aim at the far ledge and pull RT to get pulled over. Press A mid-pull to let go and fling. B drops the hook',
    }),
    sign(73, 11, {
      keys: 'Swap weapons any time with 1-5, Q / E or the mouse wheel. Each weapon has its own cooldown',
      pad: 'Swap weapons any time with LB / RB. Each weapon has its own cooldown',
    }),
    sign(75, 11, 'The hook also grabs enemies: hit that imp to yank it over to you'),
    sign(78, 11, 'PISTOL: one round. Its recoil shoves you away from the shot. Jump, aim behind you and fire. It reloads on the ground'),
    sign(94, 11, {
      keys: 'SWORD: always with you, whatever you hold. SHIFT slashes toward your aim and dashes that way, on the ground or in the air',
      pad: 'SWORD: always with you, whatever you hold. LT slashes toward your aim and dashes that way, on the ground or in the air',
    }),
    sign(97, 11, 'Aim up and slash to dash up. Try it on the dummy'),
    sign(106, 11, 'Hit something in mid-air and your dash and double jump come back. Aim down onto a dummy to bounce off it (pogo)'),
    sign(129, 11, 'Orbs! Slash one just before it reaches you, facing it, and it flies back. Dashing through only dodges it'),
    sign(141, 11, 'MACHINE GUN: hold fire aiming down to fall slowly. Jump off, glide, and double jump when the gun runs dry'),
    sign(144, 11, {
      keys: 'When a weapon runs dry you can switch by hand, or turn on auto-swap in the menu (TAB) to jump to the next loaded one',
      pad: 'When a weapon runs dry you can switch by hand, or turn on auto-swap in the menu (START) to jump to the next loaded one',
    }),
    sign(MG_LAND + 3, 24, {
      keys: 'SNIPER: a huge sideways kick with almost no lift. Jump, aim behind you, fire, then double jump',
      pad: 'SNIPER: a huge sideways kick with almost no lift. Jump, aim behind you, pull RT, then double jump',
    }),
    sign(SNIPER_PIT[1] + 3, 24, {
      keys: 'Nice! TAB opens the menu: LOADOUT rearranges your weapon slots, STATIONS in the sandbox',
      pad: 'Nice! START opens the menu: LOADOUT rearranges your weapon slots, STATIONS in the sandbox',
    }),
  ],
  checkpoints: [at(30, 24), at(45, 18), at(53, 8), at(71, 11), at(92, 11), at(128, 11), at(MG_LAND + 1, 24)],
  pickups: [
    { ...at(48, 18), weapon: 'rpg' },
    { ...at(55, 8), weapon: 'hook' },
    { ...at(80, 11), weapon: 'pistol' },
    { ...at(143, 11), weapon: 'machinegun' },
    { ...at(MG_LAND + 6, 24), weapon: 'sniper' },
  ],
  exit: at(COLS - 4, 24),
  next: 'test',
};
