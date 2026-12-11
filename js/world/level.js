import { TILE } from '../config.js';
import { ART, makeCanvas } from '../core/art.js';

const FALL_MARGIN = 64;

export class Level {
  constructor(def) {
    this.def = def;
    this.cols = def.cols;
    this.rows = def.rows;
    this.width = def.cols * TILE;
    this.height = def.rows * TILE;
    this.solid = new Uint8Array(def.cols * def.rows);
    for (const block of def.solids) this.fill(...block);
    this.canvas = null;
  }

  fill(c0, r0, c1, r1) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.solid[r * this.cols + c] = 1;
  }

  isSolidTile(c, r) {
    if (c < 0 || r < 0 || c >= this.cols) return true;
    if (r >= this.rows) return false;
    return this.solid[r * this.cols + c] === 1;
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
    // M4: an optional presentation hook (js/env/env.js bakeBase) draws the zone terrain kit.
    if (this.bakeWith && this.bakeWith(this)) return;
    this.canvas = makeCanvas(this.width, this.height);
    const g = this.canvas.getContext('2d');
    const wall = ART.tile_wall[0], bg = ART.tile_bg[0];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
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
