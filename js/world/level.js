import { TILE } from '../config.js';
import { ART, makeCanvas } from '../core/art.js';

const COLS = 48, ROWS = 27;

const BLOCKS = [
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
];

export const PLAYER_SPAWN = { x: 4 * TILE, bottom: 24 * TILE };

export const ENEMY_SPAWNS = [
  { cx: 34 * TILE, bottom: 25 * TILE },
  { cx: 19 * TILE, bottom: 25 * TILE },
  { cx: 40 * TILE, bottom: 9 * TILE },
];

const FALL_MARGIN = 64;

export class Level {
  constructor() {
    this.cols = COLS;
    this.rows = ROWS;
    this.width = COLS * TILE;
    this.height = ROWS * TILE;
    this.solid = new Uint8Array(COLS * ROWS);
    for (const block of BLOCKS) this.fill(...block);
    this.canvas = null;
  }

  fill(c0, r0, c1, r1) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.solid[r * COLS + c] = 1;
  }

  isSolidTile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    return this.solid[r * COLS + c] === 1;
  }

  isSolidAt(x, y) {
    return this.isSolidTile(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  rectHitsSolid(x, y, w, h) {
    const c0 = Math.floor(x / TILE), c1 = Math.floor((x + w - 0.001) / TILE);
    const r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.isSolidTile(c, r)) return true;
    return false;
  }

  raycast(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    for (let i = 0; i <= n; i++) {
      const x = x0 + dx * i / n, y = y0 + dy * i / n;
      if (this.isSolidAt(x, y)) return { x, y };
    }
    return null;
  }

  isBelowWorld(y) {
    return y > this.height + FALL_MARGIN;
  }

  bake() {
    this.canvas = makeCanvas(this.width, this.height);
    const g = this.canvas.getContext('2d');
    const wall = ART.tile_wall[0], bg = ART.tile_bg[0];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const solid = this.isSolidTile(c, r);
        g.drawImage(solid ? wall : bg, c * TILE, r * TILE);
        if (!solid && this.isSolidTile(c, r - 1)) {
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.fillRect(c * TILE, r * TILE, TILE, 3);
        }
      }
    }
  }
}
