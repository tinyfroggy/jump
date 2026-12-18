#!/usr/bin/env node
// The Unending Works: inventory-aware reachability with the REAL physics.
//
//   node tools/works/reach.mjs              all tables, writes dist/works/reach.json
//   node tools/works/reach.mjs --rooms A2,B5   softlock table for some rooms only
//   node tools/works/reach.mjs --quiet      summary only
//
// How it works
// 1. tools/works/reach-capture.mjs plays ~3,800 movement families once with the real game step
//    (jumps with varied holds and steering, double jumps, wall jumps, sword dashes and up-slashes,
//    pistol / sniper recoil, RPG floor blasts, machine-gun hover, Hook pulls and slingshots, walk-
//    offs, pogo bounces) in an open test level and records the player's box per fixed step. The
//    capture is cached in dist/works/ and redone when a physics source changes.
// 2. Each recording is compiled (mirrored, and from a few sub-tile start offsets) into the tile
//    events it would meet in ANY room: the cells its box enters (horizontally, landing, bumping a
//    ceiling), the hazard glyph boxes its hurt box would touch, the cells a Hook ray or a rocket
//    needs clear / solid, and the consumables it uses (double jump, sword dash, gun charges, the
//    Hook latch). Shared prefixes are merged in tries.
// 3. Per room (and per map variant: shutters 'H', ladders ':', broken cracked walls) the tries are
//    swept from every node: standing cells, wall-cling cells, airborne cells after a ceiling bump
//    or a pogo bounce. A sweep ends where the real body would have collided: that collision is
//    the edge's outcome (landing, wall cling, ceiling bump) or a door, pit or hazard.
// 4. Breadth-first search per gear set and tier inside rooms, and a fixpoint over the world
//    (doors, lift, hatch, levers, pickups, boss flags).
//
// Tiers: COMFORTABLE = what the brief calls comfortable (single jumps up to 4 wide and 2 high,
// double jumps up to 4 high and 6 wide, wall jumps between facing walls, the Hook with jumps, or
// ONE sword dash or gun shot on its own, also counted across a ceiling bump or a wall contact in
// the same airborne chain). ADVANCED = everything the physics allows: combos (double
// jump + dash / shot, several shots), climbing a single wall, pogo off spikes and foes (approximated:
// spike tops and foe spawn cells act as one-bounce platforms), long jumps.
//
// Approximations (documented in the report): nodes snap to tile centers (feet on the tile top;
// a wall contact snaps to the feet row, a ceiling bump to the row under the ceiling);
// a door is taken once the body enters the tile just past the opening (the game: the center
// crosses the opening's middle, 4 px earlier); pickups are touched when the hurt box enters their
// tile; foes are ignored except as advanced pogo platforms; crumbling blocks count as solid; the
// machine gun's ground effect is not modelled; the Hook is captured against isolated blocks.
import { captureAll, B, ITEM_BITS } from './reach-capture.mjs';
import { ROOM_ORDER, START_ROOM, WORLDS, bossFlag } from '../../js/works/rooms.js';
import { parseRoom, liveMap, entrySpawn } from '../../js/works/run.js';
import { guardCli } from './cli.mjs';

// The CLI is Node's; the Room editor's way-back worker imports the analyzer in the browser.
const node = typeof process !== 'undefined' && !!process.versions?.node;
const { writeFileSync, mkdirSync, realpathSync } = node ? await import('node:fs') : {};
const { fileURLToPath } = node ? await import('node:url') : {};
const ROOT = node ? fileURLToPath(new URL('../..', import.meta.url)) : '';
const TILE = 16, PW = 8, PH = 14;
const CONSUME = B.DJ | B.DASH | B.PISTOL | B.RPG | B.SNIPER | B.MG | B.HOOK;
const TECH = B.DASH | B.PISTOL | B.RPG | B.SNIPER | B.MG;
// Two of these in one airborne chain (a ceiling bump, a wall contact between them) = a combo.
const CHAIN = TECH | B.DJ;
export const GUNS = ['pistol', 'machinegun', 'rpg', 'sniper'];
export const ITEMS = ['pistol', 'machinegun', 'rpg', 'sniper', 'hook'];
export const ITEM_BIT = { pistol: B.PISTOL, machinegun: B.MG, rpg: B.RPG, sniper: B.SNIPER, hook: B.HOOK };
export const GEAR_SETS = {
  'sword': [],
  '+pistol': ['pistol'],
  '+hook': ['hook'],
  '+pistol+hook': ['pistol', 'hook'],
  'all guns': GUNS,
  'all guns+hook': [...GUNS, 'hook'],
};
const gearBits = items => items.reduce((b, i) => b | ITEM_BIT[i], 0);
const popcount = x => { let n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };

// --- op compile --------------------------------------------------------------------------------
// Op kinds. (dc, dr) is the tile relative to the start tile; `a` carries extra data.
const USE = 1, REQS = 2, REQA = 3, HX = 4, LAND = 5, BONK = 6, HAZ = 7;
// HAZ mask bits (also the room's per-tile flags)
const G_UP = 1, G_DOWN = 2, G_RIGHT = 4, G_LEFT = 8, G_SLAG = 16, F_FOE = 32, F_PICK = 64, F_DESC = 128;
const GLYPH_BIT = { '^': G_UP, v: G_DOWN, '>': G_RIGHT, '<': G_LEFT, '~': G_SLAG };
const SPIKE_BOX = { [G_UP]: [1, 9, 14, 7], [G_DOWN]: [1, 0, 14, 7], [G_RIGHT]: [0, 1, 7, 14], [G_LEFT]: [9, 1, 7, 14] };
const fl = Math.floor;

function compile(t, s, ox, out) {
  const xs = t.xs, ys = t.ys, n = xs.length;
  const X0 = 8 + ox, Y0 = 16;
  const ops = out || [];
  ops.length = 0;
  const push = (k, dc, dr, a) => ops.push(k, dc, dr, a);
  // requirements first (Hook ray / rocket path need clear tiles, the anchor / floor solid)
  const solid = new Set(), air = new Set();
  let used = 0;
  for (const [, , reqs] of t.ev) for (const [k, x, y] of reqs) {
    const key = `${fl((X0 + s * x) / TILE)},${fl((Y0 + y) / TILE)}`;
    (k === 'solid' ? solid : air).add(key);
  }
  for (const key of solid) { const [c, r] = key.split(',').map(Number); push(REQS, c, r, 0); }
  for (const key of air) { if (solid.has(key)) continue; const [c, r] = key.split(',').map(Number); push(REQA, c, r, 0); }
  const evAt = new Map();
  for (const e of t.ev) if (e[1]) evAt.set(e[0], (evAt.get(e[0]) || 0) | e[1]);
  const hseen = new Map();
  const colsOf = cx => [fl((cx - PW / 2) / TILE), fl((cx + PW / 2 - 0.001) / TILE)];
  const rowsOf = fy => [fl((fy - PH) / TILE), fl((fy - 0.001) / TILE)];
  for (let i = 1; i < n; i++) {
    const bits = evAt.get(i);
    if (bits) { used |= bits; push(USE, 0, 0, bits); }
    const px = X0 + s * xs[i - 1], py = Y0 + ys[i - 1], nx = X0 + s * xs[i], ny = Y0 + ys[i];
    // x phase: box (nx, py)
    if (nx !== px) {
      const [a0, a1] = colsOf(px), [b0, b1] = colsOf(nx), [r0, r1] = rowsOf(py);
      const side = nx > px ? 1 : -1;
      for (let c = b0; c <= b1; c++) {
        if (c >= a0 && c <= a1) continue;
        // a = side * (1 + rows from this row down to the feet row): a wall contact snaps the body
        // to its FEET row (conservative; the top row would lift it up to a tile)
        for (let r = r0; r <= r1; r++) push(HX, c, r, side * (1 + r1 - r));
      }
    }
    // y phase: box (nx, ny)
    const [c0, c1] = colsOf(nx), cc = fl(nx / TILE);
    const order = c0 === c1 ? [c0] : cc === c0 ? [c0, c1] : [c1, c0];
    if (ny > py) {
      for (let R = Math.ceil((py - 0.01) / TILE); R * TILE < ny; R++) for (const c of order) push(LAND, c, R, 0);
    } else if (ny < py) {
      const t0 = fl((py - PH) / TILE), t1 = fl((ny - PH) / TILE);
      for (let R = t0 - 1; R >= t1; R--) for (const c of order) push(BONK, c, R, cc);
    }
    // hurt box (inset 1 px sides, 2 px top) against hazard boxes, foes and pickups
    const ix = nx - PW / 2 + 1, iy = ny - PH + 2, iw = PW - 2, ih = PH - 2;
    for (let r = fl(iy / TILE); r <= fl((iy + ih - 0.001) / TILE); r++) for (let c = fl(ix / TILE); c <= fl((ix + iw - 0.001) / TILE); c++) {
      const lx = ix - c * TILE, ly = iy - r * TILE;
      let m = F_FOE | F_PICK;
      for (const g of [G_UP, G_DOWN, G_RIGHT, G_LEFT]) {
        const [gx, gy, gw, gh] = SPIKE_BOX[g];
        if (lx < gx + gw && lx + iw > gx && ly < gy + gh && ly + ih > gy) m |= g;
      }
      if (ny > r * TILE + 4) m |= G_SLAG;
      if (ny > py) m |= F_DESC;
      const key = c * 4096 + r, seen = hseen.get(key) || 0;
      if (m & ~seen) { hseen.set(key, seen | m); push(HAZ, c, r, m | ((cc + 2048) << 8)); }
    }
  }
  return used;
}

// --- tries --------------------------------------------------------------------------------------
class Trie {
  constructor(cap = 1 << 20) {
    this.n = 1;
    this.k = new Uint8Array(cap); this.dc = new Int16Array(cap); this.dr = new Int16Array(cap); this.a = new Int32Array(cap);
    this.child = new Int32Array(cap).fill(-1); this.next = new Int32Array(cap).fill(-1); this.tag = new Int32Array(cap).fill(-1);
  }
  grow() {
    const cap = this.k.length * 2, g = (A, fill) => { const b = new A.constructor(cap); if (fill !== undefined) b.fill(fill); b.set(A); return b; };
    this.k = g(this.k); this.dc = g(this.dc); this.dr = g(this.dr); this.a = g(this.a); this.child = g(this.child, -1); this.next = g(this.next, -1); this.tag = g(this.tag, -1);
  }
  insert(ops, tag) {
    let cur = 0;
    for (let i = 0; i < ops.length; i += 4) {
      const k = ops[i], dc = ops[i + 1], dr = ops[i + 2], a = ops[i + 3];
      let ch = this.child[cur], found = -1;
      while (ch >= 0) {
        if (this.k[ch] === k && this.dc[ch] === dc && this.dr[ch] === dr && this.a[ch] === a) { found = ch; break; }
        ch = this.next[ch];
      }
      if (found < 0) {
        if (this.n >= this.k.length) this.grow();
        found = this.n++;
        this.k[found] = k; this.dc[found] = dc; this.dr[found] = dr; this.a[found] = a; this.tag[found] = tag;
        this.next[found] = this.child[cur]; this.child[cur] = found;
      }
      cur = found;
    }
  }
}

// Start kinds: ground (standing), run (standing with a run-up), walkoff (leaving a ledge),
// wall (clinging), pogo (just bounced), drop (airborne at rest after a ceiling bump).
let TRIES = null, TRAJ_COUNT = 0, SWORD_ONLY = false;
export const TRAJS = [], TRIE_META = [];
function buildTries(log, swordOnly) {
  const trajs = captureAll({ log, swordOnly });
  SWORD_ONLY = swordOnly;
  TRIE_META.length = 0;
  VARIANTS.clear();
  TRAJ_COUNT = trajs.length;
  TRAJS.length = 0; TRAJS.push(...trajs);
  const t0 = Date.now();
  const tries = {};
  const get = key => {
    if (!tries[key]) { const [kind, s, o] = key.split('|'); tries[key] = new Trie(1 << 16); tries[key].id = TRIE_META.length; TRIE_META.push({ key, kind, s: +s, o: +o }); }
    return tries[key];
  };
  const ops = [];
  for (const [ti, t] of trajs.entries()) {
    const sym = !t.xs.some(v => Math.abs(v) > 0.01);
    for (const s of sym ? [1] : [1, -1]) {
      const base = (t.kind === 'wall' || t.kind === 'walkoff') ? t.ox * s : 0;
      const oxs = (t.kind === 'ground' && !(t.items & B.HOOK)) ? [0, 4, 7] : t.kind === 'run' ? [0, 7] : [0];
      for (const o of oxs) {
        compile(t, s, base + o * s, ops);
        get(`${t.kind}|${s}|${o}`).insert(ops, ti);
        if (sym) get(`${t.kind}|-1|${o}`).insert(ops, ti);
      }
    }
  }
  let nodes = 0;
  for (const tr of Object.values(tries)) nodes += tr.n;
  log(`tries: ${Object.keys(tries).length}, ${nodes} op nodes, built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  TRIES = tries;
  return tries;
}

// --- rooms --------------------------------------------------------------------------------------
const AIR = 0, SOLID = 1, PLANK = 2, EXIT = 3, PIT = 4;
const SOLID_CH = new Set(['#', '%', 'X', 'Y', 'A', 'H']);
const FOES = new Set(['c', 'e', 'a', 'p', 't', 'q']);

// A room variant: the live map for a flag set plus broken cracked walls.
class RoomGrid {
  constructor(id, flags, broken = new Set()) {
    const info = parseRoom(id);
    this.id = id; this.info = info;
    const map = liveMap(info, flags);
    const cols = info.cols, rows = info.rows;
    this.cols = cols; this.rows = rows;
    this.map = map;
    this.kind = new Uint8Array(cols * rows);
    this.flags = new Uint8Array(cols * rows);
    this.door = new Int16Array(cols * rows).fill(-1);
    this.broken = broken;
    this.pickAt = new Map();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const ch = map[r][c], i = r * cols + c;
      if (SOLID_CH.has(ch) && !(ch === 'X' && broken.has(i))) this.kind[i] = SOLID;
      else if (ch === '=') this.kind[i] = PLANK;
      if (GLYPH_BIT[ch]) this.flags[i] |= GLYPH_BIT[ch];
      if (FOES.has(ch)) this.flags[i] |= F_FOE;
    }
    // A separate map's Goal is touched like a pickup, in the air too: touching it ends the map.
    this.pickups = info.ents.filter(e => e.type === 'pickup' || e.type === 'goal').map(e => ({ id: e.id || `goal:${e.x},${e.bottom}`, item: e.type === 'goal' ? 'goal' : e.item, gun: e.gun, c: fl(e.x / TILE), r: e.bottom / TILE - 1 }));
    this.pickups.forEach((p, pi) => { const i = p.r * cols + p.c; this.flags[i] |= F_PICK; this.pickAt.set(i, pi); });
    // door exits: the tiles just past each opening
    this.oob = new Map();
    info.doors.forEach((d, di) => {
      for (let k = d.a; k <= d.b; k++) {
        const [c, r] = d.side === 'L' ? [d.wall - 1, k] : d.side === 'R' ? [d.wall + 1, k] : d.side === 'T' ? [k, d.wall - 1] : [k, d.wall + 1];
        if (c >= 0 && r >= 0 && c < cols && r < rows) { const i = r * cols + c; this.kind[i] = EXIT; this.door[i] = di; } else this.oob.set(c * 8192 + r, di);
      }
    });
    this.memo = new Map();
  }
  k(c, r) {
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) {
      if (this.oob.has(c * 8192 + r)) return EXIT;
      return r >= this.rows ? PIT : r < 0 && c >= 0 && c < this.cols ? SOLID : SOLID;
    }
    return this.kind[r * this.cols + c];
  }
  doorAt(c, r) {
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return this.oob.get(c * 8192 + r);
    return this.door[r * this.cols + c];
  }
  f(c, r) { return (c < 0 || c >= this.cols || r < 0 || r >= this.rows) ? 0 : this.flags[r * this.cols + c]; }
  solid(c, r) { const k = this.k(c, r); return k === SOLID; }
  support(c, r) { const k = this.k(c, r); return k === SOLID || k === PLANK; }
  free(c, r) { const k = this.k(c, r); return k === AIR || k === PLANK; }
  // hurt box of a body centered in tile c, feet on the bottom of row r, against glyph boxes
  hazardStanding(c, r, ox = 0) {
    const cx = c * TILE + 8 + ox, fy = (r + 1) * TILE, ix = cx - PW / 2 + 1, iy = fy - PH + 2, iw = PW - 2, ih = PH - 2;
    for (let rr = fl(iy / TILE); rr <= fl((iy + ih - 0.001) / TILE); rr++) for (let cc = fl(ix / TILE); cc <= fl((ix + iw - 0.001) / TILE); cc++) {
      const f = this.f(cc, rr);
      if (!(f & 31)) continue;
      const lx = ix - cc * TILE, ly = iy - rr * TILE;
      for (const g of [G_UP, G_DOWN, G_RIGHT, G_LEFT]) {
        if (!(f & g)) continue;
        const [gx, gy, gw, gh] = SPIKE_BOX[g];
        if (lx < gx + gw && lx + iw > gx && ly < gy + gh && ly + ih > gy) return true;
      }
      if ((f & G_SLAG) && fy > rr * TILE + 4) return true;
    }
    return false;
  }
  standable(c, r) { return this.free(c, r) && this.k(c, r) !== EXIT && this.support(c, r + 1) && c >= 0 && c < this.cols && r >= 0 && r < this.rows && !this.hazardStanding(c, r); }
}

// --- node / state encoding -----------------------------------------------------------------------
// node kinds: 0 ground, 1 wall-left (wall on the left), 2 wall-right, 3 drop (air at rest), 4 pogo
const NG = 0, NWL = 1, NWR = 2, ND = 3, NP = 4;
const nodeKey = (k, c, r) => (k * 4096 + (r + 64)) * 4096 + (c + 64);
const unNode = key => { const c = key % 4096 - 64, q = Math.floor(key / 4096), r = q % 4096 - 64, k = Math.floor(q / 4096); return [k, c, r]; };
const stKey = (node, mask) => node * 256 + (mask & 255);
// CONSUME bits fit in 7 bits (DJ 1, DASH 2, PISTOL 4, RPG 8, SNIPER 16, MG 32, HOOK 64)

// Edge outcome kinds
const O_NODE = 0, O_EXIT = 1, O_TOUCH = 2;

function advOf(startKind, c0, r0, used, outKind, c, r, sameWall) {
  if (startKind === 'pogo' || outKind === NP) return true;
  const tech = used & TECH, assist = tech | (used & B.DJ);
  if (popcount(tech) >= 2) return true;                 // several tools chained
  if (tech && (used & (B.DJ | B.WJ | B.HOOK))) return true;
  if (used & B.WJ) return !!((used & B.DJ) || sameWall); // climbing one wall is advanced
  if (used & B.HOOK) return false;                       // the Hook (with jumps) is meant to be easy
  if (startKind === 'wall') return false;                // letting go of a wall
  const rise = r0 - r, dx = Math.abs(c - c0), slack = rise < 0 ? Math.floor(-rise / 2) : 0;
  if (assist) return rise > 4 || dx > 6 + slack;         // one double jump, dash or shot
  return rise > 2 || dx > 4 + slack;                     // single jumps
}

// Sweep all tries of a start kind from a node; returns a deduped edge list.
function sweepFrom(G, kind, s, oxs, c0, r0, edges, seen, startKind, side0) {
  for (const o of oxs) {
    const tr = TRIES[`${kind}|${s}|${o}`];
    if (!tr) continue;
    const K = tr.k, DC = tr.dc, DR = tr.dr, A = tr.a, CH = tr.child, NX = tr.next, TG = tr.tag;
    PROV_T = tr.id;
    const stack = [];
    let top = CH[0];
    if (top >= 0) stack.push(top, 0);
    while (stack.length) {
      const bits0 = stack.pop(), n = stack.pop();
      if (NX[n] >= 0) stack.push(NX[n], bits0);
      let bits = bits0, go = true;
      const k = K[n], c = c0 + DC[n], r = r0 + DR[n];
      PROV_J = TG[n];
      switch (k) {
        case USE: bits |= A[n]; break;
        case REQS: go = G.solid(c, r); break;
        case REQA: go = !G.solid(c, r); break;
        case HX: {
          const t = G.k(c, r);
          if (t === SOLID) {
            go = false;
            const side = Math.sign(A[n]), fr = r + Math.abs(A[n]) - 1, oc = c - side;
            if (G.free(oc, r) && G.free(oc, fr) && G.k(oc, fr) !== EXIT) {
              // feet on a floor: a stand node, unless the cell is not standable (spikes: a hazard
              // respawn, handled by the HAZ entries of this sweep)
              if (G.support(oc, fr + 1)) { if (G.standable(oc, fr)) emit(G, edges, seen, O_NODE, NG, oc, fr, bits, startKind, c0, r0, false); }
              else emit(G, edges, seen, O_NODE, side > 0 ? NWR : NWL, oc, fr, bits, startKind, c0, r0, side0 !== 0 && side0 === side);
            }
          } else if (t === EXIT) { go = false; emit(G, edges, seen, O_EXIT, G.doorAt(c, r), c, r, bits, startKind, c0, r0, false); }
          break;
        }
        case LAND: {
          const t = G.k(c, r);
          if (t === SOLID || t === PLANK) {
            go = false;
            if (G.standable(c, r - 1)) emit(G, edges, seen, O_NODE, NG, c, r - 1, bits, startKind, c0, r0, false);
          } else if (t === EXIT) { go = false; emit(G, edges, seen, O_EXIT, G.doorAt(c, r), c, r, bits, startKind, c0, r0, false); }
          else if (t === PIT) go = false;
          break;
        }
        case BONK: {
          const t = G.k(c, r);
          if (t === SOLID) {
            go = false;
            const oc = c0 + A[n];
            if (G.free(oc, r + 1) && G.k(oc, r + 1) !== EXIT) {
              if (G.support(oc, r + 2)) { if (G.standable(oc, r + 1)) emit(G, edges, seen, O_NODE, NG, oc, r + 1, bits, startKind, c0, r0, false); }
              else emit(G, edges, seen, O_NODE, ND, oc, r + 1, bits, startKind, c0, r0, false);
            }
          } else if (t === EXIT) { go = false; emit(G, edges, seen, O_EXIT, G.doorAt(c, r), c, r, bits, startKind, c0, r0, false); }
          break;
        }
        case HAZ: {
          const f = G.f(c, r), m = A[n] & 255;
          if (!f) break;
          if (f & m & F_PICK) emit(G, edges, seen, O_TOUCH, G.pickAt.get(r * G.cols + c), c, r, bits, startKind, c0, r0, false);
          const desc = m & F_DESC, oc = c0 + (A[n] >> 8) - 2048;
          if ((f & m & F_FOE) && desc && G.free(oc, r - 1)) emit(G, edges, seen, O_NODE, NP, oc, r - 1, bits | B.POGO, startKind, c0, r0, false);
          if (f & m & 31) {
            go = false;
            if ((f & m & G_UP) && desc && G.free(oc, r - 1)) emit(G, edges, seen, O_NODE, NP, oc, r - 1, bits | B.POGO, startKind, c0, r0, false);
          }
          break;
        }
      }
      if (go && CH[n] >= 0) stack.push(CH[n], bits);
    }
  }
}

let PROV_T = -1, PROV_J = -1; // provenance of the edge being emitted: trie id, trajectory index
export const EDGE = 8;           // ints per edge: outcome, a, c, r, used bits, advanced, trie id, trajectory
function emit(G, edges, seen, ok, a, c, r, used, startKind, c0, r0, sameWall) {
  const adv = advOf(startKind, c0, r0, used, ok === O_NODE ? a : -1, c, r, sameWall) ? 1 : 0;
  const key = `${ok}|${a}|${c}|${r}|${used}|${adv}`;
  if (seen.has(key)) return;
  seen.add(key);
  const walk = startKind === 'walk';
  edges.push(ok, a, c, r, used, adv, walk ? -1 : PROV_T, walk ? -1 : PROV_J);
}

// Edges of a node (memoized per room variant).
function nodeEdges(G, node) {
  let e = G.memo.get(node);
  if (e) return e;
  const [k, c, r] = unNode(node);
  const edges = [], seen = new Set();
  if (k === NG) {
    for (const s of [1, -1]) {
      const ahead = G.k(c + s, r);
      const fwd = ahead === SOLID ? 4 : 7;
      sweepFrom(G, 'ground', s, [0, fwd], c, r, edges, seen, 'ground', 0);
      if (ahead !== SOLID) sweepFrom(G, 'run', s, [0, 7], c, r, edges, seen, 'run', 0);
      if (G.free(c + s, r) && !G.support(c + s, r + 1)) sweepFrom(G, 'walkoff', s, [0], c, r, edges, seen, 'walkoff', 0);
      // walking
      if (ahead === EXIT) emit(G, edges, seen, O_EXIT, G.doorAt(c + s, r), c + s, r, 0, 'walk', c, r, false);
      else if (G.standable(c + s, r)) emit(G, edges, seen, O_NODE, NG, c + s, r, 0, 'walk', c, r, false);
    }
    const pk = G.pickAt.get(r * G.cols + c);
    if (pk !== undefined) emit(G, edges, seen, O_TOUCH, pk, c, r, 0, 'walk', c, r, false);
  } else if (k === NWL || k === NWR) {
    const side = k === NWR ? 1 : -1;
    sweepFrom(G, 'wall', side, [0], c, r, edges, seen, 'wall', side);
  } else if (k === ND || k === NP) {
    for (const s of [1, -1]) sweepFrom(G, k === ND ? 'drop' : 'pogo', s, [0], c, r, edges, seen, k === ND ? 'drop' : 'pogo', 0);
  }
  e = Int32Array.from(edges);
  G.memo.set(node, e);
  return e;
}

// --- room search ----------------------------------------------------------------------------------
const VARIANTS = new Map();
function grid(id, flags, broken) {
  const info = parseRoom(id), cond = info.def.cond || {};
  const fs = new Set([cond.H, cond[':']].filter(f => f && flags.has(f)));
  const key = `${id}|${[...fs].sort().join(',')}|${[...broken].sort((a, b) => a - b).join(',')}`;
  let G = VARIANTS.get(key);
  if (!G) { G = new RoomGrid(id, fs, broken); VARIANTS.set(key, G); }
  return G;
}

// BFS inside one room. sources: node keys (ground nodes). Returns reached states and what they touch.
function searchRoom(G, sources, gear, adv, wantGraph = false) {
  const seen = new Map(); // state -> index
  const states = [], queue = [];
  const exits = new Map(), touches = new Map(); // door index -> {used} ; pickup id -> 1
  const succ = wantGraph ? [] : null, exitOf = wantGraph ? [] : null, goalOf = new Set(); // states whose next move touches a Goal
  const parent = [], how = [];
  const add = (st, from, e) => { if (!seen.has(st)) { seen.set(st, states.length); states.push(st); queue.push(st); parent.push(from); how.push(e); if (wantGraph) { succ.push([]); exitOf.push(false); } } if (wantGraph && from >= 0) succ[from].push(seen.get(st)); };
  for (const s of sources) add(stKey(s, 0), -1, null);
  for (let qi = 0; qi < queue.length; qi++) {
    const st = queue[qi], node = Math.floor(st / 256), mask = st % 256, si = qi;
    const e = nodeEdges(G, node);
    for (let i = 0; i < e.length; i += EDGE) {
      const ok = e[i], a = e[i + 1], c = e[i + 2], r = e[i + 3], used = e[i + 4];
      const eadv = e[i + 5] || ((mask & CHAIN) && (used & CHAIN)) ? 1 : 0;
      if (eadv && !adv) continue;
      if ((used & ITEM_BITS) & ~gear) continue;
      if (used & CONSUME & mask) continue;
      if (ok === O_EXIT) { if (!exits.has(a)) exits.set(a, { at: [c, r], from: si, used, adv: eadv }); if (wantGraph) exitOf[si] = true; continue; }
      if (ok === O_TOUCH) { const id = G.pickups[a].id; if (G.pickups[a].item === 'goal') goalOf.add(si); if (!touches.has(id)) touches.set(id, { at: [c, r], from: si, used, adv: eadv }); continue; }
      let m2;
      if (a === NG) m2 = 0;
      else if (a === NP) m2 = (mask | used) & CONSUME & ~(B.DJ | B.DASH);
      else m2 = (mask | used) & CONSUME;
      add(stKey(nodeKey(a, c, r), m2), si, [used, eadv]);
    }
  }
  return { states, exits, touches, succ, exitOf, goalOf, seen, parent, how };
}

// Ground cells reached (for levers / lifts / hatches / cracked walls).
function reachedCells(res) {
  const out = [];
  for (const st of res.states) { const [k, c, r] = unNode(Math.floor(st / 256)); out.push([k, c, r]); }
  return out;
}

const BIT_NAMES = Object.entries(B);
export const bitsText = u => BIT_NAMES.filter(([, b]) => u & b).map(([n]) => n.toLowerCase()).join('+') || 'move';
const KIND_NAME = ['stand', 'cling(wall left)', 'cling(wall right)', 'air', 'pogo'];
// The chain of moves that reached a state index: [{ kind, c, r, used, adv }]
export function chainTo(res, i) {
  const out = [];
  while (i >= 0) {
    const [k, c, r] = unNode(Math.floor(res.states[i] / 256));
    const h = res.how[i];
    out.unshift({ at: `${KIND_NAME[k]} ${c},${r}`, by: h ? bitsText(h[0]) + (h[1] ? ' (adv)' : '') : 'entry' });
    i = res.parent[i];
  }
  return out;
}

// Why can the player leave room `id` (entered from `from`) towards `to`? The move chain, or null.
export function explain(id, from, items, adv, flags = [], to = null, pick = null) {
  init();
  const info = parseRoom(id), cell = entryCell(id, from);
  const { res } = roomReach(id, new Set(flags), [cell], gearBits(items), adv);
  if (pick) { const t = res.touches.get(pick); return t ? [...chainTo(res, t.from), { at: `touch ${pick} ${t.at}`, by: bitsText(t.used) + (t.adv ? ' (adv)' : '') }] : null; }
  for (const [di, x] of res.exits) if (!to || info.doors[di].to === to) return [...chainTo(res, x.from), { at: `exit to ${info.doors[di].to} via ${x.at}`, by: bitsText(x.used) + (x.adv ? ' (adv)' : '') }];
  return null;
}

const nearEnt = (c, r, e, rad = 18) => Math.abs(c * TILE + 8 - e.x) <= rad && (r + 1) * TILE > e.bottom - 30 && (r + 1) * TILE - PH < e.bottom + 2;

// Room fixpoint for cracked walls: break X walls next to any reached cell, search again.
function roomReach(id, flags, sources, gear, adv, wantGraph = false) {
  let broken = new Set(), G, res;
  for (let it = 0; it < 8; it++) {
    G = grid(id, flags, broken);
    const srcs = sources.map(([c, r]) => nodeKey(NG, c, r)).filter(n => { const [, c, r] = unNode(n); return G.standable(c, r); });
    res = searchRoom(G, srcs, gear, adv, wantGraph);
    const info = G.info, cols = info.cols, map = info.def.map;
    if (!map.some(l => l.includes('X'))) break;
    const nb = new Set(broken);
    for (const [, c, r] of reachedCells(res)) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= info.rows || map[rr][cc] !== 'X') continue;
      // connected cracked tiles break together
      const st = [[cc, rr]];
      while (st.length) {
        const [x, y] = st.pop(), i = y * cols + x;
        if (nb.has(i)) continue;
        nb.add(i);
        for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + ex, Y = y + ey; if (X >= 0 && Y >= 0 && X < cols && Y < info.rows && map[Y][X] === 'X') st.push([X, Y]); }
      }
    }
    if (nb.size === broken.size) break;
    broken = nb;
  }
  return { G, res };
}

function entryCell(id, from) {
  const info = parseRoom(id);
  const sp = from === 'P' ? info.spawn : from === 'lift' ? info.ents.find(e => e.type === 'lift') : from === 'hatch' ? info.ents.find(e => e.type === 'hatch') : entrySpawn(info, from);
  if (!sp) return null;
  return [fl(sp.x / TILE), Math.round(sp.bottom / TILE) - 1];
}

// --- world fixpoint ---------------------------------------------------------------------------------
// opts: gear (item ids owned from the start), allowPick (item ids that may be picked up and then
// used; null = none), rooms (allowed room ids; null = all), flags (initial), adv (tier).
export function worldReach({ gear = [], allowPick = [], rooms = null, flags = [], adv = false } = {}) {
  let g = gearBits(gear);
  const F = new Set(flags);
  const sources = new Map([[START_ROOM, new Set(['P'])]]);
  const picked = new Map(), levers = new Map(), roomsSeen = new Set([START_ROOM]), via = new Map();
  let changed = true, passes = 0;
  while (changed && passes++ < 40) {
    changed = false;
    for (const [id, srcSet] of [...sources]) {
      const info = parseRoom(id);
      const bf = bossFlag(info.id, info.def);
      if (bf && !F.has(bf)) { F.add(bf); changed = true; }
      const cells = [...srcSet].map(s => entryCell(id, s)).filter(Boolean);
      const { G, res } = roomReach(id, F, cells, g, adv);
      for (const [di] of res.exits) {
        const d = info.doors[di];
        if (rooms && !rooms.includes(d.to)) continue;
        if (!sources.has(d.to)) sources.set(d.to, new Set());
        if (!sources.get(d.to).has(id)) { sources.get(d.to).add(id); changed = true; roomsSeen.add(d.to); if (!via.has(d.to) && d.to !== START_ROOM) via.set(d.to, id); }
      }
      for (const [pid, t] of res.touches) {
        if (!picked.has(pid)) { picked.set(pid, `${id}:${t.at[0]},${t.at[1]}`); changed = true; }
        const pk = G.pickups.find(p => p.id === pid);
        const item = pk && (pk.gun || (pk.item === 'hook' ? 'hook' : null));
        if (item && allowPick && allowPick.includes(item) && !(g & ITEM_BIT[item])) { g |= ITEM_BIT[item]; changed = true; }
      }
      const cellsR = reachedCells(res).filter(([k]) => k === NG);
      for (const e of info.ents) {
        if (e.type === 'lever' && !levers.has(e.id) && cellsR.some(([, c, r]) => nearEnt(c, r, e))) {
          levers.set(e.id, e.flag); changed = true;
          F.add(e.flag);
          // C7: two flags on one lever spot
          for (const o of info.ents) if (o.type === 'lever' && o !== e && Math.abs(o.x - e.x) < 24 && Math.abs(o.bottom - e.bottom) < 4) { F.add(o.flag); levers.set(o.id, o.flag); }
        }
        if ((e.type === 'lift' || e.type === 'hatch') && e.to && (e.type === 'hatch' || F.has('lift:C7')) && (!rooms || rooms.includes(e.to)) && cellsR.some(([, c, r]) => nearEnt(c, r, e, e.type === 'lift' ? 22 : 18))) {
          if (!sources.has(e.to)) sources.set(e.to, new Set());
          if (!sources.get(e.to).has(e.type)) { sources.get(e.to).add(e.type); changed = true; roomsSeen.add(e.to); if (!via.has(e.to) && e.to !== START_ROOM) via.set(e.to, `${id} (${e.type})`); }
        }
      }
    }
  }
  return { rooms: roomsSeen, picked, levers, flags: F, gear: g, via, sources };
}

// --- planner (for the route bot) ---------------------------------------------------------------------
export const NODE_KINDS = { NG, NWL, NWR, ND, NP };
export { O_NODE, O_EXIT, O_TOUCH, nodeKey, unNode, grid as roomGrid, roomReach, nodeEdges };

// Cheapest move chain inside room `id` from standing cell `cell` to a goal. goal(edge, G) -> true
// for a finishing edge ({ ok, a, c, r, used, adv, tid, traj }). `broken`: the cracked walls already
// broken (Set of map indices r * cols + c); omitted, the planner breaks every wall it can reach,
// like the analyzer. Returns { steps: [{ edge, from: [kind, c, r] }], grid } or null.
export function planPath(id, flags, cell, goal, items, { adv = false, broken = null, cost = defaultCost, maxCost = Infinity } = {}) {
  init();
  const gear = gearBits(items);
  let G;
  if (broken) {
    const cond = parseRoom(id).def.cond || {};
    G = grid(id, new Set([cond.H, cond[':']].filter(f => f && flags.has(f))), broken);
  } else G = roomReach(id, flags, [cell], gear, adv).G;
  const start = stKey(nodeKey(NG, cell[0], cell[1]), 0);
  const dist = new Map([[start, 0]]), prev = new Map(), heap = [[0, start]];
  const push = (d, st) => { heap.push([d, st]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let best = null;
  while (heap.length) {
    const [d, st] = pop();
    if (d > (dist.get(st) ?? Infinity)) continue;
    if ((best && d >= best.d) || d > maxCost) break;
    const node = Math.floor(st / 256), mask = st % 256, [k, c0, r0] = unNode(node);
    const e = nodeEdges(G, node);
    for (let i = 0; i < e.length; i += EDGE) {
      const ok = e[i], a = e[i + 1], c = e[i + 2], r = e[i + 3], used = e[i + 4];
      const eadv = e[i + 5] || ((mask & CHAIN) && (used & CHAIN)) ? 1 : 0;
      if (eadv && !adv) continue;
      if ((used & ITEM_BITS) & ~gear) continue;
      if (used & CONSUME & mask) continue;
      const edge = { ok, a, c, r, used, adv: eadv, tid: e[i + 6], traj: e[i + 7] };
      const nd = d + cost(edge, k, c0, r0);
      if (goal(edge, G)) { if (!best || nd < best.d) best = { d: nd, st, edge }; continue; }
      if (ok !== O_NODE) continue;
      const m2 = a === NG ? 0 : a === NP ? (mask | used) & CONSUME & ~(B.DJ | B.DASH) : (mask | used) & CONSUME;
      const ns = stKey(nodeKey(a, c, r), m2);
      if (nd < (dist.get(ns) ?? Infinity)) { dist.set(ns, nd); prev.set(ns, { st, edge }); push(nd, ns); }
    }
  }
  if (!best) return null;
  const steps = [{ edge: best.edge, from: unNode(Math.floor(best.st / 256)) }];
  let st = best.st;
  while (prev.has(st)) { const p = prev.get(st); steps.unshift({ edge: p.edge, from: unNode(Math.floor(p.st / 256)) }); st = p.st; }
  return { steps, grid: G, cost: best.d };
}
export { nearEnt };

// Walking is cheap, a jump costs more, leaving the ground for a wall or a ceiling more, tools more.
function defaultCost(e, k, c0) {
  if (e.tid < 0) return 0.25 + (e.ok === O_NODE ? 0 : 0);
  let x = 3;
  if (e.adv) x += 20;
  if (e.ok === O_NODE && e.a !== NG) x += 4;
  if (e.used & (B.DASH | B.PISTOL | B.RPG | B.SNIPER | B.MG)) x += 3;
  if (e.used & B.HOOK) x += 2;
  if (e.used & B.DJ) x += 1;
  if (e.ok === O_NODE && e.a === NG && e.c === c0 && k === NG) x += 50; // jumping in place
  return x;
}

// --- reports ----------------------------------------------------------------------------------------
const PICK_IDS = () => {
  const out = [];
  for (const id of ROOM_ORDER) for (const e of parseRoom(id).ents) if (e.type === 'pickup') out.push({ room: id, id: e.id, at: [fl(e.x / TILE), e.bottom / TILE - 1] });
  return out;
};
const LEVER_IDS = () => {
  const out = [];
  for (const id of ROOM_ORDER) for (const e of parseRoom(id).ents) if (e.type === 'lever') out.push({ room: id, id: e.id, flag: e.flag });
  return out;
};

// (a) reachable rooms / pickups / levers per fixed gear set and tier
export function tableA() {
  const out = {};
  for (const [name, items] of Object.entries(GEAR_SETS)) for (const adv of [false, true]) {
    const w = worldReach({ gear: items, allowPick: [], adv });
    out[`${name}|${adv ? 'advanced' : 'comfortable'}`] = { rooms: ROOM_ORDER.filter(r => w.rooms.has(r)), pickups: [...w.picked.keys()], levers: [...w.levers.values()] };
  }
  return out;
}

// Exits of a room for a gear set, entering from `from`, with minimal flags (+ the entry's shutter
// flag, + levers in the room that are reachable).
export function leaveCheck(id, from, items, adv) {
  const info = parseRoom(id), cond = info.def.cond || {};
  const flags = new Set();
  const d = info.links[from];
  if (d && d.shutter && cond.H) flags.add(cond.H);
  if (info.def.boss) flags.add(bossFlag(info.id, info.def));
  const cell = entryCell(id, from);
  if (!cell) return { ok: false, why: 'no entry spot', entry: null };
  // An arrival cell with air below it is where the hero is placed, not where they land:
  // a start P painted above the floor, or a spot over an open gate (entrySpawn already
  // lands beside/through gates; this is the same fall for any arrival). Drop to support.
  { const at = grid(id, flags, new Set()); while (!at.support(cell[0], cell[1] + 1) && at.free(cell[0], cell[1] + 1)) cell[1]++; }
  let res, G;
  for (let it = 0; it < 4; it++) {
    ({ G, res } = roomReach(id, flags, [cell], gearBits(items), adv, true));
    const ground = reachedCells(res).filter(([k]) => k === NG);
    let more = false;
    for (const e of info.ents) if (e.type === 'lever' && !flags.has(e.flag) && ground.some(([, c, r]) => nearEnt(c, r, e))) { flags.add(e.flag); more = true; }
    if (!more) break;
  }
  if (!G.standable(cell[0], cell[1])) return { ok: false, why: `entry spot ${cell} is not standable`, entry: cell };
  // ways out: doors, the lift (with its key) and the hatch
  const ground = reachedCells(res).filter(([k]) => k === NG);
  const outs = [...res.exits.keys()].map(di => info.doors[di].to);
  for (const e of info.ents) if ((e.type === 'lift' && flags.has('lift:C7')) || e.type === 'hatch') if (ground.some(([, c, r]) => nearEnt(c, r, e, 22))) outs.push(`${e.type}:${e.to}`);
  // pockets: reached states that can no longer reach a way out
  const n = res.states.length, can = new Uint8Array(n), pred = Array.from({ length: n }, () => []);
  res.succ.forEach((l, i) => { for (const j of l) pred[j].push(i); });
  const stack = [];
  const exitNode = new Uint8Array(n);
  res.states.forEach((st, i) => {
    if (res.exitOf[i]) exitNode[i] = 1;
    const [k, c, r] = unNode(Math.floor(st / 256));
    if (k === NG) for (const e of info.ents) if (((e.type === 'lift' && flags.has('lift:C7')) || e.type === 'hatch') && nearEnt(c, r, e, 22)) exitNode[i] = 1;
  });
  // Waking at P, reaching the map's Goal is a way out too: a one-room level has no door to leave by.
  if (from === 'P' && res.goalOf.size) { outs.push('goal'); for (const i of res.goalOf) exitNode[i] = 1; }
  for (let i = 0; i < n; i++) if (exitNode[i]) { can[i] = 1; stack.push(i); }
  while (stack.length) { const j = stack.pop(); for (const i of pred[j]) if (!can[i]) { can[i] = 1; stack.push(i); } }
  const pockets = new Map();
  res.states.forEach((st, i) => {
    if (can[i]) return;
    const [k, c, r] = unNode(Math.floor(st / 256));
    if (k === NG) pockets.set(`${c},${r}`, [c, r]);
  });
  return { ok: outs.length > 0, outs: [...new Set(outs)], pockets: [...pockets.values()], entry: cell, flags: [...flags], states: n };
}

// The rooms the player wakes in at P: the game's start room, and each separate map's, as soon as
// there is somewhere to get to from it (another room of that map, or a Goal).
const wakesAtP = id => id === START_ROOM || Object.values(WORLDS).some(w => w.id !== 'main' && w.start === id
  && (w.rooms.length > 1 || parseRoom(id).ents.some(e => e.type === 'goal')));

// (b) every entrance (doors, lift, hatch, and P in a start room) x gear set x tier
export function tableB(roomIds = ROOM_ORDER) {
  const out = [];
  for (const id of roomIds) {
    const info = parseRoom(id);
    const froms = [...info.doors.map(d => d.to), ...info.ents.filter(e => e.type === 'lift' || e.type === 'hatch').map(e => e.type), ...(wakesAtP(id) ? ['P'] : [])];
    for (const from of froms) for (const [name, items] of Object.entries(GEAR_SETS)) for (const adv of [false, true]) {
      const r = leaveCheck(id, from, items, adv);
      out.push({ room: id, from, gear: name, tier: adv ? 'advanced' : 'comfortable', ...r });
    }
  }
  return out;
}

export const ROUTES = {
  'C-first': { rooms: ['A1', 'A2', 'A3', 'A4', 'C1', 'C2', 'C3', 'C4', 'C5', 'C7', 'C8'], pick: ['hook'], gear: [] },
  'B-first': { rooms: ['A1', 'A2', 'A3', 'A5', 'A7', 'B1', 'B2', 'B4', 'B7', 'B5', 'B8', 'C5', 'C7', 'C8'], pick: ['pistol'], gear: [] },
};

// (c) the required routes, plus completions that skip each optional gun
export function tableC() {
  const out = {};
  for (const [name, R] of Object.entries(ROUTES)) for (const adv of [false, true]) {
    const w = worldReach({ gear: R.gear, allowPick: R.pick, rooms: R.rooms, adv });
    const missing = R.rooms.filter(r => !w.rooms.has(r));
    out[`${name}|${adv ? 'advanced' : 'comfortable'}`] = { reachesC8: w.rooms.has('C8'), missing, gear: ITEMS.filter(i => w.gear & ITEM_BIT[i]), path: pathTo(w, 'C8') };
  }
  for (const skip of GUNS) for (const adv of [false, true]) {
    const allow = ITEMS.filter(i => i !== skip);
    const w = worldReach({ allowPick: allow, adv });
    out[`complete without ${skip}|${adv ? 'advanced' : 'comfortable'}`] = { reachesC8: w.rooms.has('C8'), gear: ITEMS.filter(i => w.gear & ITEM_BIT[i]), path: pathTo(w, 'C8') };
  }
  return out;
}

function pathTo(w, id) {
  const p = [];
  let cur = id, guard = 0;
  while (cur && guard++ < 40) { const v = w.via.get(cur); p.unshift(cur + (v && v.includes('(') ? `(${v.split('(')[1]}` : '')); cur = v ? v.split(' ')[0] : null; }
  return p[0] === START_ROOM ? p.join('-') : null;
}

// (d) minimal pickups (subset-minimal) to reach each room, pickup and lever; named bypasses
export function tableD() {
  const subsets = [];
  for (let m = 0; m < 32; m++) subsets.push(ITEMS.filter((_, i) => m & (1 << i)));
  const minimal = {};
  for (const adv of [false, true]) {
    const tier = adv ? 'advanced' : 'comfortable';
    const reach = subsets.map(s => ({ s, w: worldReach({ allowPick: s, adv }) }));
    const targets = [...ROOM_ORDER.map(r => ['room', r]), ...PICK_IDS().map(p => ['pickup', p.id]), ...LEVER_IDS().map(l => ['lever', l.flag])];
    for (const [kind, t] of targets) {
      const ok = reach.filter(({ w }) => kind === 'room' ? w.rooms.has(t) : kind === 'pickup' ? w.picked.has(t) : [...w.levers.values()].includes(t)).map(({ s }) => s);
      const mins = ok.filter(s => !ok.some(o => o.length < s.length && o.every(i => s.includes(i))));
      (minimal[`${kind}:${t}`] ||= {})[tier] = mins.map(s => s.length ? s.join('+') : 'sword');
    }
  }
  const one = (id, from, items, adv, flags, exitTo, pick) => {
    const info = parseRoom(id), cell = entryCell(id, from);
    const { res } = roomReach(id, new Set(flags), [cell], gearBits(items), adv);
    if (pick) return [...res.touches.keys()].includes(pick);
    return [...res.exits.keys()].some(di => info.doors[di].to === exitTo);
  };
  const bypass = {};
  const sets = { 'sword': [], '+pistol': ['pistol'], 'all guns': GUNS, '+hook': ['hook'] };
  for (const [name, items] of Object.entries(sets)) for (const adv of [false, true]) {
    const tier = `${name}|${adv ? 'advanced' : 'comfortable'}`;
    (bypass['C3→C4 (no ladder, from C2)'] ||= {})[tier] = one('C3', 'C2', items, adv, [], 'C4');
    (bypass['A2→B5 without the B5 lever (from A1)'] ||= {})[tier] = one('A2', 'A1', items, adv, [], 'B5');
    (bypass['C1→C4 high route without the C4 lever (from A4)'] ||= {})[tier] = one('C1', 'A4', items, adv, [], 'C4');
    (bypass['A8 sniper from A6 entrance'] ||= {})[tier] = one('A8', 'A6', items, adv, [], null, 'gun:sniper');
    (bypass['A8 back out to A6 (after the sniper)'] ||= {})[tier] = one('A8', 'A6', items, adv, [], 'A6');
  }
  return { minimal, bypass };
}

// --- main ---------------------------------------------------------------------------------------------
// swordOnly: build from the moves that need no gear alone (much faster; answers only for an
// empty gear set, as the Room editor's way-back check asks).
export function init(log = () => {}, { swordOnly = false } = {}) { if (!TRIES || (SWORD_ONLY && !swordOnly)) buildTries(log, swordOnly); }
// Drop a room's cached grids (the editor checks a fresh room after every change).
export function forgetRoom(id) { for (const key of VARIANTS.keys()) if (key.startsWith(`${id}|`)) VARIANTS.delete(key); }

export function analyze({ log = () => {}, rooms = ROOM_ORDER, parts = ['a', 'b', 'c', 'd'] } = {}) {
  const t0 = Date.now();
  init(log);
  const out = { trajectories: TRAJ_COUNT };
  if (parts.includes('a')) { out.a = tableA(); log(`(a) done ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  if (parts.includes('b')) { out.b = tableB(rooms); log(`(b) done ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  if (parts.includes('c')) { out.c = tableC(); log(`(c) done ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  if (parts.includes('d')) { out.d = tableD(); log(`(d) done ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
  return out;
}

export function printReport(R, quiet) {
  const P = s => console.log(s);
  if (R.a) {
    P('\n(a) Reachable from A1 with a FIXED gear set (pickups touched are listed, not used)');
    for (const [k, v] of Object.entries(R.a)) {
      const missing = ROOM_ORDER.filter(r => !v.rooms.includes(r));
      P(`  ${k.padEnd(30)} rooms ${String(v.rooms.length).padStart(2)}/${ROOM_ORDER.length}  missing: ${missing.join(' ') || '-'}`);
      if (!quiet) P(`  ${''.padEnd(30)} pickups: ${v.pickups.join(' ') || '-'}   levers: ${v.levers.join(' ') || '-'}`);
    }
  }
  if (R.b) {
    P('\n(b) Can the player leave again? (every door entrance x gear x tier)');
    const bad = R.b.filter(x => !x.ok), pk = R.b.filter(x => x.ok && x.pockets.length);
    P(`  ${R.b.length} checks, ${bad.length} with NO way out, ${pk.length} with stuck pockets`);
    const sum = new Map();
    for (const x of bad) { const k = `${x.room} from ${x.from} [${x.tier}]`; (sum.get(k) || sum.set(k, []).get(k)).push(x.gear); }
    for (const [k, g] of sum) { const x = bad.find(b => `${b.room} from ${b.from} [${b.tier}]` === k); P(`  NO EXIT  ${k.padEnd(34)} gear: ${g.join(', ')}  entry cell ${x.entry}${x.why ? '  ' + x.why : ''}`); }
    const psum = new Map();
    for (const x of pk) { const k = `${x.room} from ${x.from} [${x.tier}]`; if (!psum.has(k)) psum.set(k, { gear: [], cells: x.pockets }); psum.get(k).gear.push(x.gear); }
    for (const [k, v] of psum) P(`  POCKET   ${k.padEnd(34)} gear: ${v.gear.join(', ')}  cells (col,row): ${v.cells.slice(0, 8).map(c => c.join(',')).join(' ')}${v.cells.length > 8 ? ` +${v.cells.length - 8}` : ''}`);
    if (!quiet) {
      P('  Ways out with the SWORD ONLY, comfortable tier (entry cell -> exits):');
      for (const x of R.b.filter(b => b.gear === 'sword' && b.tier === 'comfortable')) P(`    ${x.room} from ${String(x.from).padEnd(5)} entry ${String(x.entry).padEnd(6)} -> ${x.outs ? x.outs.join(' ') : x.why}`);
    }
  }
  if (R.c) {
    P('\n(c) Required routes (rooms restricted to the route, only the listed pickup) and completions');
    for (const [k, v] of Object.entries(R.c)) P(`  ${k.padEnd(40)} ${v.reachesC8 ? 'REACHES C8' : 'FAILS     '}  ${v.path || ''}${v.missing && v.missing.length ? '  unreached: ' + v.missing.join(' ') : ''}`);
  }
  if (R.d) {
    P('\n(d) Minimal pickups needed (sword = nothing), comfortable / advanced');
    for (const [k, v] of Object.entries(R.d.minimal)) {
      const f = a => (a && a.length ? a.join(' | ') : 'UNREACHABLE');
      if (quiet && f(v.comfortable) === 'sword') continue;
      P(`  ${k.padEnd(26)} ${f(v.comfortable).padEnd(30)} ${f(v.advanced)}`);
    }
    P('\n    Named bypasses (true = possible)');
    for (const [k, v] of Object.entries(R.d.bypass)) P(`  ${k.padEnd(48)} ${Object.entries(v).map(([g, b]) => `${g}:${b ? 'yes' : 'no'}`).join('  ')}`);
  }
  P(`\n${R.trajectories} captured trajectories, analysis ${R.seconds} s`);
}

// Real paths on both sides: a symlink or an encoded path must still run (D3-1).
const isMain = node && (() => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  guardCli('reach', ROOT);
  const args = process.argv.slice(2);
  // --flag=value reaches the spaced form (D6-2), never silently the default/all rooms.
  for (let i = args.length - 1; i >= 0; i--) {
    const a = args[i], eq = a.indexOf('=');
    if (eq > 0 && ['--rooms', '--parts'].includes(a.slice(0, eq))) args.splice(i, 1, a.slice(0, eq), a.slice(eq + 1));
  }
  // Unknown flags and stray positionals are a usage error, never a silent full-world analysis (D6-3 sibling).
  {
    const valued = new Set(['--rooms', '--parts']);
    const seen = new Set();
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (valued.has(a)) {
        if (seen.has(a)) {
          console.error(`reach: ${a} given more than once (usage: reach [--rooms A1,A2] [--parts abcd] [--quiet])`);
          process.exit(2);
        }
        seen.add(a);
        i++; continue;
      }
      if (a === '--quiet') continue;
      console.error(`reach: unknown option "${a}" (usage: reach [--rooms A1,A2] [--parts abcd] [--quiet])`);
      process.exit(2); // unknown option is the usage-error code (D6-3); reach's valued-flag errors stay exit 1
    }
  }
  const quiet = args.includes('--quiet');
  // A valued flag at the end (or before another flag) has no value: name it instead of
  // crashing on undefined.split or silently analysing every room (D3-11).
  const valueOf = k => {
    const i = args.indexOf(k);
    if (i < 0) return undefined;
    const v = args[i + 1];
    if (v === undefined || v === '' || v.startsWith('--')) { console.error(`reach: ${k} needs a value (for example ${k} ${k === '--parts' ? 'abcd' : 'A1,A2'})`); process.exit(1); }
    return v;
  };
  const roomsRaw = valueOf('--rooms');
  const roomIds = roomsRaw !== undefined ? roomsRaw.split(',').map(s => s.trim()).filter(Boolean) : ROOM_ORDER;
  // An empty selection (`--rooms ,`) must not write a vacuous report over the whole world (D6-2).
  if (!roomIds.length) { console.error('reach: --rooms needs at least one room (for example --rooms A1,A2)'); process.exit(1); }
  for (const id of roomIds) if (!ROOM_ORDER.includes(id)) { console.error(`reach: unknown room ${id} (rooms: ${ROOM_ORDER.join(' ')})`); process.exit(1); }
  const partsRaw = valueOf('--parts') ?? 'abcd';
  if (!/^[a-d]+$/.test(partsRaw)) { console.error(`reach: --parts "${partsRaw}" must be a combination of a, b, c, d (for example --parts abcd)`); process.exit(1); }
  const parts = partsRaw.split('');
  const R = analyze({ log: m => console.error(m), rooms: roomIds, parts });
  printReport(R, quiet);
  mkdirSync(ROOT + 'dist/works', { recursive: true });
  writeFileSync(ROOT + 'dist/works/reach.json', JSON.stringify(R, null, 1));
  console.log('wrote dist/works/reach.json');
}
