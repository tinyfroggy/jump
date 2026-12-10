import { TILE } from '../config.js';

const COLS = 48, ROWS = 27;

export default {
  id: 'test',
  name: 'Test room',
  cols: COLS,
  rows: ROWS,
  solids: [
    [0, 0, COLS - 1, 0],
    [0, 0, 0, ROWS - 1],
    [COLS - 1, 0, COLS - 1, ROWS - 1],
    [0, ROWS - 2, COLS - 1, ROWS - 1],
    [6, 20, 11, 20],
    [14, 16, 18, 16],
    [8, 6, 15, 6],
    [23, 11, 24, 24],
    [31, 9, COLS - 2, 9],
    [36, 18, 38, 19],
    [42, 21, 45, 24],
  ],
  spawn: { x: 4 * TILE + 4, bottom: 24 * TILE },
  enemies: [
    { x: 34 * TILE, bottom: 25 * TILE },
    { x: 19 * TILE, bottom: 25 * TILE },
    { x: 40 * TILE, bottom: 9 * TILE },
  ],
  weapons: 'all',
  showHelp: true,
};
