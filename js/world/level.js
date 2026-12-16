import { TILE } from '../config.js';
import { ART, makeCanvas } from '../core/art.js';

const FALL_MARGIN = 64;

// The swept solid test for anything that flies (shots, hostile shots, the Hook): the level's
// shotHit (below the room counts as solid, GAMEPLAY-1), falling back to segmentHit or a point
// sample for levels that lack it.
export function shotHit(level, x0, y0, x1, y1) {
  if (typeof level.shotHit === 'function') return level.shotHit(x0, y0, x1, y1);
  if (typeof level.segmentHit === 'function') return level.segmentHit(x0, y0, x1, y1);
  return level.isSolidAt(x1, y1) ? { x: x1, y: y1 } : null;
}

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
    if (r >= this.rows) return false;
    if (c < 0 || r < 0 || c >= this.cols) return true;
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

  // The first solid tile the segment (x0,y0)->(x1,y1) enters, as a point on
  // the segment (or the start point when the start tile itself is solid), or
  // null. Grid traversal (DDA): every tile the segment passes through is
  // tested, so a shot that clips a tile for a fraction of a pixel still hits.
  // Crossing a grid corner - the vertical and horizontal boundaries within
  // 1px of path travel - also tests the two side tiles: a segment through a
  // convex corner touches those tiles at a point, which point sampling
  // straddles (P3-2).
  //
  // Below the last row is open for bodies (a hero falls out through a pit and is recalled),
  // but nothing lives there, so a flying thing must not travel under the room (GAMEPLAY-1):
  // shotHit is the same sweep with every tile below the room solid. Shots, hostile shots
  // and the Hook use it; a hit there carries below: true.
  segmentHit(x0, y0, x1, y1, solidBelow = false) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    let cx = Math.floor(x0 / TILE), cy = Math.floor(y0 / TILE);
    const rows = solidBelow ? this.rows : Infinity;
    if (this.isSolidTile(cx, cy)) return { x: x0, y: y0 };
    if (cy >= rows) return this.belowHit(x0, y0);
    if (len === 0) return null;
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(TILE / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(TILE / dy) : Infinity;
    let tMaxX = dx !== 0 ? (((dx > 0 ? (cx + 1) * TILE : cx * TILE) - x0) / dx) : Infinity;
    let tMaxY = dy !== 0 ? (((dy > 0 ? (cy + 1) * TILE : cy * TILE) - y0) / dy) : Infinity;
    const tolT = 1 / len; // t is a 0..1 fraction: path distance = t * len
    const maxSteps = Math.ceil(Math.abs(dx) / TILE) + Math.ceil(Math.abs(dy) / TILE) + 4;
    for (let s = 0; s < maxSteps; s++) {
      if (Math.min(tMaxX, tMaxY) > 1) return null;
      if (Math.abs(tMaxX - tMaxY) <= tolT) {
        const bx = dx > 0 ? (cx + 1) * TILE : cx * TILE;
        const by = dy > 0 ? (cy + 1) * TILE : cy * TILE;
        if (this.isSolidTile(cx + stepX, cy) || this.isSolidTile(cx, cy + stepY) || this.isSolidTile(cx + stepX, cy + stepY)) return { x: bx, y: by };
        if (cy + stepY >= rows) return this.belowHit(bx, by);
        cx += stepX; cy += stepY; tMaxX += tDeltaX; tMaxY += tDeltaY;
        continue;
      }
      let t;
      if (tMaxX < tMaxY) { t = tMaxX; cx += stepX; tMaxX += tDeltaX; }
      else { t = tMaxY; cy += stepY; tMaxY += tDeltaY; }
      if (t > 1) return null;
      if (this.isSolidTile(cx, cy)) return { x: x0 + dx * t, y: y0 + dy * t };
      if (cy >= rows) return this.belowHit(x0 + dx * t, y0 + dy * t);
    }
    return null;
  }

  belowHit(x, y) {
    return { x, y: Math.min(y, this.height), below: true };
  }

  shotHit(x0, y0, x1, y1) {
    return this.segmentHit(x0, y0, x1, y1, true);
  }

  raycast(x0, y0, x1, y1) {
    return this.segmentHit(x0, y0, x1, y1);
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
