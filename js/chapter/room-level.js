// A chapter room: a Level built from an ASCII map, with chapter-only tile kinds.
// The base Level (sandbox/tutorial) is untouched; this subclass only exists inside
// The First Trial (js/chapter/).
//
// Map characters (tiles):
//   #  solid stone           %  crumbling block (solid until stood on, then breaks, then returns)
//   X  cracked wall (solid; any player attack breaks it for good: secret passages)
//   Y  reinforced wall (solid; only an RPG blast breaks it: sequence-break shortcuts)
//   =  one-way plank (land on it from above, jump up through it)
//   ^ v > <  spikes pointing up / down / right / left (not solid; touching = fail; pogo-able)
//   ~  slag (not solid; touching = fail; not pogo-able)
//   A  hook anchor ring (solid; the hook latches to it like any terrain)
//   G  foundry gate (solid while closed; opened and closed by the room's rule)
// Anything else is empty for collision; entity characters are read by js/chapter/rooms.js.
import { TILE } from '../config.js';
import { Level } from '../world/level.js';

export const T = { EMPTY: 0, SOLID: 1, ONEWAY: 2, CRUMBLE: 3, CRACKED: 4, SPIKE: 5, SLAG: 6, ANCHOR: 7, GATE: 8 };
const TILE_OF = { '#': T.SOLID, '=': T.ONEWAY, '%': T.CRUMBLE, X: T.CRACKED, '^': T.SPIKE, v: T.SPIKE, '>': T.SPIKE, '<': T.SPIKE, '~': T.SLAG, A: T.ANCHOR, G: T.GATE, Y: T.CRACKED };
const SOLID_KINDS = new Set([T.SOLID, T.CRUMBLE, T.CRACKED, T.ANCHOR, T.GATE]);
export const isSolidChar = ch => SOLID_KINDS.has(TILE_OF[ch]);
// Spike danger boxes inside their tile (px, relative to the tile's top-left): the pointed half.
const SPIKE_BOX = {
  '^': [1, 9, 14, 7], v: [1, 0, 14, 7], '>': [0, 1, 7, 14], '<': [9, 1, 7, 14],
};
export const CRUMBLE = { delay: 0.45, gone: 2.2 };

export class RoomLevel extends Level {
  // def.map: array of equal-length strings. `edges` = { L:Set(rows), R:Set(rows), T:Set(cols) }:
  // the edge rows/cols that open into a neighbouring room (all others are walls).
  constructor(def, edges) {
    const map = def.map, rows = map.length, cols = map[0].length;
    super({ ...def, cols, rows, solids: [] });
    this.kind = new Uint8Array(cols * rows);
    this.glyph = map;
    this.spikes = [];
    this.crumbles = new Map();
    this.cracked = [];
    this.gates = [];
    this.gatesOpen = false;
    this.oneways = 0;
    for (let r = 0; r < rows; r++) {
      if (map[r].length !== cols) throw new Error(`room ${def.id}: row ${r} has ${map[r].length} columns, expected ${cols}`);
      for (let c = 0; c < cols; c++) {
        const ch = map[r][c], k = TILE_OF[ch] || T.EMPTY, i = r * cols + c;
        this.kind[i] = k;
        this.solid[i] = SOLID_KINDS.has(k) ? 1 : 0;
        if (k === T.GATE) this.gates.push({ c, r });
        if (k === T.SPIKE) {
          const [x, y, w, h] = SPIKE_BOX[ch];
          this.spikes.push({ c, r, ch, x: c * TILE + x, y: r * TILE + y, w, h });
        }
        if (k === T.CRUMBLE) this.crumbles.set(i, { c, r, state: 'idle', t: 0 });
        if (k === T.CRACKED) this.cracked.push({ c, r, broken: false, reinforced: ch === 'Y' });
        if (k === T.ONEWAY) this.oneways++;
      }
    }
    this.edges = edges || { L: new Set(), R: new Set(), T: new Set() };
    this.dirty = true;
  }

  isSolidTile(c, r) {
    if (r >= this.rows) return false;
    if (c < 0) return !(this.edges.L.has(r));
    if (c >= this.cols) return !(this.edges.R.has(r));
    if (r < 0) return !(this.edges.T.has(c));
    return this.solid[r * this.cols + c] === 1;
  }

  kindAt(c, r) {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return T.EMPTY;
    return this.kind[r * this.cols + c];
  }

  isOnewayTile(c, r) {
    return this.kindAt(c, r) === T.ONEWAY;
  }

  // --- one-way planks ---------------------------------------------------------------------
  // Lands a body moving down whose feet crossed a plank top this step. Returns true if landed.
  // Under flipped gravity (gravSign -1, the Gravity Bell) the mirror holds: a body moving
  // up whose head crossed a plank's underside lands hanging from it.
  landOneway(b, prevBottom) {
    if (!this.oneways) return false;
    const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
    if (b.gravSign === -1) {
      if (b.vy >= 0) return false;
      const top = b.y, prevTop = prevBottom - b.h;
      const r1 = Math.floor(prevTop / TILE), r0 = Math.floor(top / TILE) - 1;
      for (let r = r1; r >= r0; r--) {
        const underside = (r + 1) * TILE;
        if (prevTop < underside - 0.01 || top > underside) continue;
        for (let c = c0; c <= c1; c++) {
          if (this.kindAt(c, r) !== T.ONEWAY) continue;
          b.y = underside;
          return true;
        }
      }
      return false;
    }
    if (b.vy < 0) return false;
    const bottom = b.y + b.h;
    const r0 = Math.floor((prevBottom - 0.01) / TILE) + 1, r1 = Math.floor(bottom / TILE);
    for (let r = Math.max(0, r0); r <= r1; r++) {
      const top = r * TILE;
      if (prevBottom > top + 0.01 || bottom < top) continue;
      for (let c = c0; c <= c1; c++) {
        if (this.kindAt(c, r) !== T.ONEWAY) continue;
        b.y = top - b.h;
        return true;
      }
    }
    return false;
  }

  // The feet line of the plank the body stands on (within 0.6 px of its top, or of its
  // underside under flipped gravity), or null. moveBody snaps the body onto it whenever it
  // reports grounded, so grounded always means feet on the plank (GAMEPLAY-4).
  onewaySurface(b) {
    if (!this.oneways) return null;
    const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
    if (b.gravSign === -1) {
      const r = Math.round(b.y / TILE) - 1;
      if (Math.abs(b.y - (r + 1) * TILE) > 0.6) return null;
      for (let c = c0; c <= c1; c++) if (this.kindAt(c, r) === T.ONEWAY) return (r + 1) * TILE;
      return null;
    }
    const bottom = b.y + b.h, r = Math.round(bottom / TILE);
    if (Math.abs(bottom - r * TILE) > 0.6) return null;
    for (let c = c0; c <= c1; c++) if (this.kindAt(c, r) === T.ONEWAY) return r * TILE;
    return null;
  }

  standingOnOneway(b) {
    return this.onewaySurface(b) !== null;
  }

  // --- hazards ----------------------------------------------------------------------------
  // The first hazard overlapping the box, with its tile and centre (for knockback away from
  // it), or null. Spikes win over slag, as they always have.
  hazardHit(x, y, w, h) {
    for (const s of this.spikes) {
      if (x < s.x + s.w && x + w > s.x && y < s.y + s.h && y + h > s.y) {
        return { cause: 'spikes', ch: s.ch, x: s.x, y: s.y, w: s.w, h: s.h, cx: s.x + s.w / 2, cy: s.y + s.h / 2 };
      }
    }
    const c0 = Math.floor(x / TILE), c1 = Math.floor((x + w - 0.001) / TILE);
    const r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      // Slag: the top 4 px of a slag tile are its glowing surface (forgiving by 4 px).
      if (this.kindAt(c, r) === T.SLAG && y + h > r * TILE + 4) {
        return { cause: 'slag', ch: '~', x: c * TILE, y: r * TILE, w: TILE, h: TILE, cx: c * TILE + TILE / 2, cy: r * TILE + TILE / 2 };
      }
    }
    return null;
  }

  hazardAt(x, y, w, h) {
    const hit = this.hazardHit(x, y, w, h);
    return hit ? hit.cause : null;
  }

  // A spike tile directly under a downward slash (pogo off hazards, like enemies).
  spikeNear(x, y, reach) {
    let best = null, bestD = Infinity;
    for (const s of this.spikes) {
      const cx = Math.max(s.x, Math.min(x, s.x + s.w)), cy = Math.max(s.y, Math.min(y, s.y + s.h));
      const d = Math.hypot(cx - x, cy - y);
      if (d <= reach && d < bestD && cy >= y - 2) { best = s; bestD = d; }
    }
    return best;
  }

  // --- crumbling blocks -------------------------------------------------------------------
  // Touch (standing on it, or clinging to its side) starts the crack; it is solid for
  // CRUMBLE.delay s, gone for CRUMBLE.gone s, then returns (only when nothing overlaps it).
  touchCrumbles(b) {
    if (!this.crumbles.size) return;
    const c0 = Math.floor((b.x - 1) / TILE), c1 = Math.floor((b.x + b.w + 1) / TILE);
    // The 1px probe reaches toward the gravity surface: below the feet normally,
    // above the head when gravity is flipped (the ceiling crumble, P5-1) — the
    // mirror of firmUnder/firmOver.
    const flipped = b.gravSign === -1;
    const r0 = Math.floor((flipped ? b.y - 1 : b.y) / TILE);
    const r1 = Math.floor((flipped ? b.y + b.h - 0.001 : b.y + b.h + 1) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const cr = this.crumbles.get(r * this.cols + c);
      if (cr && cr.state === 'idle') { cr.state = 'cracking'; cr.t = CRUMBLE.delay; }
    }
  }

  updateCrumbles(dt, bodies) {
    for (const [i, cr] of this.crumbles) {
      if (cr.state === 'idle') continue;
      cr.t -= dt;
      if (cr.t > 0) continue;
      if (cr.state === 'cracking') { cr.state = 'gone'; cr.t = CRUMBLE.gone; this.solid[i] = 0; continue; }
      const x = cr.c * TILE, y = cr.r * TILE;
      if (bodies.some(b => b.x < x + TILE && b.x + b.w > x && b.y < y + TILE && b.y + b.h > y)) { cr.t = 0.1; continue; }
      cr.state = 'idle';
      this.solid[i] = 1;
    }
  }

  // Gates: `open` true removes every gate tile, false restores them (never onto a body).
  // The tiles are (re)synced even when `open` already equals gatesOpen: a level
  // rebuilt and handed this state must not keep stale solid tiles behind a
  // gatesOpen boolean that claims the opposite (and then early-return forever).
  setGates(open, bodies = []) {
    const blocked = !open && this.gates.some(g => bodies.some(b => b.x < g.c * TILE + TILE && b.x + b.w > g.c * TILE && b.y < g.r * TILE + TILE && b.y + b.h > g.r * TILE));
    if (blocked) return false;
    this.gatesOpen = open;
    for (const g of this.gates) this.solid[g.r * this.cols + g.c] = open ? 0 : 1;
    return true;
  }

  // Whether the gate tile at (c, r) is open to see: a boss fight may have shut only some gates.
  gateOpenAt(c, r) {
    return this.gatesOpen && !this.solid[r * this.cols + c];
  }

  // Safe ground for hazard recovery: both feet on plain stone (not crumble / plank / gate).
  firmUnder(b) {
    const r = Math.round((b.y + b.h) / TILE);
    if (Math.abs(b.y + b.h - r * TILE) > 0.6) return false;
    const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
    for (let c = c0; c <= c1; c++) if (this.kindAt(c, r) !== T.SOLID) return false;
    return true;
  }

  // The flipped-gravity mirror of firmUnder: head flush against plain stone overhead
  // (the ceiling is the walkable surface when gravSign is -1).
  firmOver(b) {
    const r = Math.round(b.y / TILE);
    if (Math.abs(b.y - r * TILE) > 0.6) return false;
    const c0 = Math.floor(b.x / TILE), c1 = Math.floor((b.x + b.w - 0.001) / TILE);
    for (let c = c0; c <= c1; c++) if (this.kindAt(c, r - 1) !== T.SOLID) return false;
    return true;
  }

  resetDynamic() {
    for (const [i, cr] of this.crumbles) { cr.state = 'idle'; cr.t = 0; this.solid[i] = 1; }
  }

  // --- cracked walls ----------------------------------------------------------------------
  // A player attack at (x, y) with radius `r` breaks every cracked tile it touches; reinforced
  // tiles need power 'blast' (the RPG). Returns the number broken. Broken walls stay broken
  // (they are remembered by the chapter).
  strike(x, y, r = 2, power = 'hit') {
    let n = 0;
    for (const w of this.cracked) {
      if (w.broken || (w.reinforced && power !== 'blast')) continue;
      const tx = w.c * TILE, ty = w.r * TILE;
      const cx = Math.max(tx, Math.min(x, tx + TILE)), cy = Math.max(ty, Math.min(y, ty + TILE));
      if (Math.hypot(cx - x, cy - y) > r) continue;
      this.breakWall(w);
      n++;
    }
    return n;
  }

  breakWall(w) {
    w.broken = true;
    const i = w.r * this.cols + w.c;
    this.solid[i] = 0;
    this.kind[i] = T.EMPTY;
    this.dirty = true;
    // Connected cracked tiles break together (a whole false wall opens at once).
    for (const o of this.cracked) {
      if (!o.broken && o.reinforced === w.reinforced && Math.abs(o.c - w.c) + Math.abs(o.r - w.r) === 1) this.breakWall(o);
    }
    if (this.onBreak) this.onBreak(w);
  }

  bake() {
    // Chapter rooms are drawn by js/chapter/render.js (bakeRoom); keep a canvas for the renderer.
    if (this.bakeWith) this.bakeWith(this);
    else super.bake();
    this.dirty = false;
  }
}
