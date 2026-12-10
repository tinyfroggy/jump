import { TILE } from '../config.js';

const COLS = 137, ROWS = 32;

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
    [121, 11, 135, 31],
  ],
  spawn: at(3, 30),
  enemies: [at(77, 11), at(129, 11), at(132, 11)],
  weapons: [],
  showHelp: false,
  signs: [
    sign(6, 30, { keys: 'Move with A / D (or the arrow keys)', pad: 'Move with the left stick or the D-pad' }),
    sign(11, 30, { keys: 'SPACE to jump. Hold it to jump higher', pad: 'A to jump. Hold it to jump higher' }),
    sign(20, 28, 'Too high? Press jump again in the air to double jump'),
    sign(37, 30, 'Wall jump: press jump while touching a wall. Bounce between the walls to climb the shaft'),
    sign(50, 18, {
      keys: 'RPG: stand by the wall, aim straight down (mouse) and click. The blast launches you up. Fire down again in the air for a second boost',
      pad: 'RPG: stand by the wall, aim straight down (right stick) and pull RT. The blast launches you up. Fire down again in the air for a second boost',
    }),
    sign(57, 8, {
      keys: 'HOOK: click on the far ledge to pull yourself over. Press jump mid-pull to let go and fling. Right-click drops the hook',
      pad: 'HOOK: aim at the far ledge and pull RT to get pulled over. Press A mid-pull to let go and fling. LT drops the hook',
    }),
    sign(73, 11, {
      keys: 'Swap weapons with 1-4, Q / E or the mouse wheel',
      pad: 'Swap weapons with LB / RB',
    }),
    sign(75, 11, 'The hook also grabs enemies: hit that imp to yank it over to you'),
    sign(78, 11, 'PISTOL: the recoil shoves you away from your shot. Jump, aim behind you and fire to dash across. One shot per jump, and it recharges on the ground'),
    sign(104, 11, 'SWORD: slash in the air to dash toward your aim. On the ground it lunges forward'),
    sign(124, 11, 'Hit an imp in mid-air to refill your dash and double jump. Slash down onto it to bounce'),
    sign(127, 11, {
      keys: 'Press TAB (or ESC) for the menu. In LOADOUT you can rearrange your weapon slots',
      pad: 'Press START for the menu. In LOADOUT you can rearrange your weapon slots',
    }),
  ],
  checkpoints: [at(30, 24), at(45, 18), at(53, 8), at(71, 11), at(99, 11), at(122, 11)],
  pickups: [
    { ...at(48, 18), weapon: 'rpg' },
    { ...at(55, 8), weapon: 'hook' },
    { ...at(80, 11), weapon: 'pistol' },
    { ...at(101, 11), weapon: 'sword' },
  ],
  exit: at(134, 11),
  next: 'test',
};
