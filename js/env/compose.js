// Room composition (M4): decides, once per room, where the back wall stands, which structures,
// machines, story props, lights and ambient emitters decorate it. Pure and deterministic: the same
// room, zone and art direction always give the same composition (seeded cosmetic RNG, js/env/rng.js),
// and nothing here reads or writes simulation state. Runs in Node for tests (no canvas needed).
//
// grid: { cols, rows, solid(c, r), glyph(c, r), id }
//   solid  true for terrain (out of bounds counts as solid)
//   glyph  the map character (' ' if unknown); used to keep decoration clear of gameplay objects
//
// Planes: 'deep' (big background structures), 'back' (props on the back wall), 'front' (low floor
// details, full colour). Nothing is ever placed in front of the play space.
import { TILE } from '../config.js';
import { makeRng, strSeed, hash01 } from './rng.js';
import { ROOM_ART } from './room-art.js';

// Map characters that are gameplay objects: decoration keeps clear of them (and of exits).
export const GAMEPLAY = new Set(['%', 'X', 'Y', '=', '^', 'v', '>', '<', '~', 'A', 'G', 'P', 'c', 'h', 'w', 'd', 's', 'o', 'B', 'W', 'R', 'S', 'E', 'K']);

// Per-zone kit: what grows where, and how much.
const KITS = {
  intake: { struct: 'pipe_v', wall: ['pr_vent', 'pr_tally'], hang: ['pr_chain', 'pr_crucible', 'pr_lamp'], light: 'pr_lamp', floor: ['pr_ingots', 'pr_rubble_a'], machine: null, pipes: true, gears: false, truss: true, openHall: true },
  vertebrae: { struct: 'pipe_v', wall: ['pr_gauge'], hang: ['pr_chain', 'pr_cage', 'pr_lamp'], light: 'pr_lamp', floor: ['pr_rubble_b', 'pr_helm'], machine: null, pipes: false, gears: true, truss: true, openHall: true },
  registry: { struct: 'pillar', wall: ['pr_tally', 'pr_vent'], hang: ['pr_cables', 'pr_lamp'], light: 'pr_lamp', floor: ['pr_notes', 'pr_rubble_a'], machine: null, pipes: false, gears: false, truss: false, openHall: true },
  gate: { struct: 'pillar', wall: ['pr_window', 'pr_tally'], hang: ['pr_banner', 'pr_chain'], light: 'pr_torch', floor: ['pr_rubble_a', 'pr_rubble_b', 'pr_helm'], machine: null, pipes: false, gears: false, truss: false },
  bellows: { struct: 'pipe_v', wall: ['pr_vent', 'pr_pipe_valve'], hang: ['pr_chain', 'pr_cage', 'pr_lamp'], light: 'pr_lamp', floor: ['pr_ingots', 'pr_rubble_a', 'pr_rubble_b'], machine: 'pr_bellows', pipes: true, gears: true, truss: true },
  forge: { struct: 'pillar', wall: ['pr_rack', 'pr_vent'], hang: ['pr_chain', 'pr_crucible', 'pr_lamp'], light: 'pr_lamp', floor: ['pr_ingots', 'pr_rubble_a'], machine: 'pr_furnace', pipes: true, gears: false, truss: false },
  slag: { struct: 'smokestack', wall: ['pr_vent'], hang: ['pr_chain', 'pr_cables'], light: 'pr_lamp', floor: ['pr_rubble_a', 'pr_rubble_b', 'pr_helm', 'pr_ingots'], machine: null, pipes: true, gears: false, truss: true },
  spire: { struct: 'pillar', wall: ['pr_glass', 'pr_window'], hang: ['pr_banner', 'pr_lamp', 'pr_chain'], light: 'pr_lamp', floor: ['pr_rubble_a', 'pr_helm'], machine: null, pipes: false, gears: false, truss: false },
  heart: { struct: 'pillar', wall: ['pr_tally'], hang: ['pr_banner', 'pr_chain'], light: 'pr_torch', floor: ['pr_rubble_b', 'pr_helm'], machine: null, pipes: false, gears: false, truss: false },
};

const SIZES = {
  pr_pillar: [16, 64], pr_arch: [48, 32], pr_window: [24, 40], pr_girder: [32, 8], pr_truss: [32, 32],
  pr_pipe_h: [16, 8], pr_pipe_v: [8, 16], pr_pipe_elbow: [8, 8], pr_pipe_valve: [16, 12], pr_gear_l: [32, 32], pr_gear_s: [16, 16],
  pr_chain: [8, 16], pr_chain_hook: [8, 12], pr_cage: [16, 24], pr_bellows: [32, 24], pr_furnace: [32, 32], pr_crucible: [32, 24],
  pr_vent: [16, 8], pr_gauge: [8, 8], pr_cables: [32, 16], pr_grate: [32, 16], pr_smokestack: [16, 48], pr_cart: [24, 16],
  pr_banner: [12, 32], pr_torch: [8, 16], pr_lamp: [8, 12], pr_anvil: [24, 12], pr_mould: [24, 8], pr_rack: [24, 24], pr_helm: [10, 8],
  pr_rubble_a: [16, 8], pr_rubble_b: [24, 8], pr_ingots: [16, 8], pr_crate: [16, 16], pr_tally: [16, 16], pr_eye: [16, 16],
  pr_statue: [24, 48], pr_candles: [12, 8], pr_notes: [12, 10], pr_glass: [24, 40], pr_runes: [32, 32], pr_throne: [48, 48], pr_shrine: [32, 40],
};
export const PROP_SIZE = SIZES;

// Animated props: frames per second and the light they cast (radius px, strength 0..1).
const ANIM = {
  pr_gear_l: { fps: 5 }, pr_gear_s: { fps: 8 }, pr_bellows: { fps: 3 }, pr_banner: { fps: 2 },
  pr_torch: { fps: 9, light: [44, 0.85] }, pr_lamp: { fps: 7, light: [34, 0.7] }, pr_furnace: { fps: 8, light: [64, 1] },
  pr_grate: { fps: 4, light: [40, 0.6] }, pr_window: { fps: 0.6, light: [34, 0.35] }, pr_glass: { fps: 0.5, light: [40, 0.45] },
  pr_candles: { fps: 6, light: [22, 0.5] }, pr_gauge: { fps: 1.3 }, pr_runes: { fps: 0.8, light: [36, 0.4] }, pr_eye: { fps: 0.25 },
};
export const ANIMATED = ANIM;

// Nothing box-like stands on floors (crates and carts would read as solid obstacles).
const FLOOR_PLANE = { pr_anvil: 'back' };

// --- analysis ---------------------------------------------------------------------------------
const WORKS_GAMEPLAY = new Set([...GAMEPLAY, ...'eaptqrngmkljui']);

function analyse(grid, gameplay) {
  const { cols, rows } = grid, n = cols * rows;
  const solid = new Uint8Array(n), busy = new Uint8Array(n), dist = new Uint8Array(n).fill(255);
  const queue = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (grid.solid(c, r)) { solid[i] = 1; dist[i] = 0; queue.push(i); }
    if (gameplay.has(grid.glyph(c, r))) {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr;
        if (cc >= 0 && rr >= 0 && cc < cols && rr < rows) busy[rr * cols + cc] = 1;
      }
    }
  }
  // Chebyshev distance to terrain (room edges count as terrain).
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    const edge = Math.min(c + 1, r + 1, cols - c, rows - r);
    if (edge < dist[i]) dist[i] = edge;
  }
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h], c = i % cols, r = (i / cols) | 0, d = dist[i] + 1;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (dist[j] > d) { dist[j] = d; queue.push(j); }
    }
  }
  const S = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? true : solid[r * cols + c] === 1;
  const B = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? true : busy[r * cols + c] === 1;
  return { cols, rows, solid, busy, dist, S, B };
}

// Empty rectangle of cells, none solid.
function clear(A, c0, r0, w, h, allowBusy = true) {
  for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) {
    if (A.S(c, r)) return false;
    if (!allowBusy && A.B(c, r)) return false;
  }
  return true;
}

// --- composition --------------------------------------------------------------------------------
export function composeRoom(grid, zone, dir = { id: 'A', density: 1 }) {
  const rng = makeRng(strSeed(`${grid.id}|${zone}|${dir.id}`));
  const kit = KITS[zone] || KITS.gate, dens = dir.density;
  const A = analyse(grid, kit.openHall ? WORKS_GAMEPLAY : GAMEPLAY), { cols, rows } = A;
  const out = { zone, cols, rows, backReach: new Uint8Array(cols * rows), items: [], anim: [], lights: [], emitters: [], counts: {} };
  if (kit.openHall) out.hallOffset = strSeed(grid.id.replace(/^works:/, ''));
  const taken = new Uint8Array(cols * rows); // cells already decorated (back plane)
  const take = (c0, r0, w, h) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (c >= 0 && r >= 0 && c < cols && r < rows) taken[r * cols + c] = 1; };
  const free = (c0, r0, w, h) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (c < 0 || r < 0 || c >= cols || r >= rows || taken[r * cols + c]) return false; return true; };
  const count = k => { out.counts[k] = (out.counts[k] || 0) + 1; };
  const place = (key, x, y, plane, extra = {}) => {
    const a = ANIM[key];
    const item = { key, x: Math.round(x), y: Math.round(y), plane, ...extra };
    if (a && a.fps && !extra.still) out.anim.push({ ...item, fps: a.fps * (0.85 + hash01(item.x, item.y) * 0.3), phase: hash01(item.y, item.x) * 10 });
    else out.items.push(item);
    if (a && a.light && !extra.dark) {
      const [w, h] = SIZES[key];
      const deep = plane === 'deep' ? 0.45 : 1; // far machines glow, they do not blaze
      out.lights.push({ x: Math.round(x + w / 2), y: Math.round(y + (key === 'pr_torch' ? 3 : key === 'pr_furnace' ? h * 0.62 : h / 2)), r: Math.round(a.light[0] * (deep < 1 ? 0.8 : 1)), k: a.light[1] * deep, seed: (item.x * 31 + item.y) | 0, kind: key });
    }
    count(key);
    return item;
  };

  // 1. Back wall reach: a ruined back wall stands close to the terrain and breaks off toward the
  //    open middle of the room, where the deep hall (parallax) shows through. Per cell: 1 = wall.
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    // Behind terrain the wall always stands (it shows where a cracked wall is broken open).
    if (A.solid[i]) { out.backReach[i] = 1; continue; }
    const reach = kit.openHall ? Math.floor(hash01(c, r, 7) * 1.5) : 2 + Math.floor(hash01(c >> 1, r >> 1, 7) * 2.4) + (r > rows * 0.55 ? 1 : 0);
    out.backReach[i] = A.dist[i] <= reach ? 1 : 0;
  }

  // 2. Vertical runs (floor -> ceiling) for structures.
  const runAt = c => {
    const runs = [];
    let r = rows - 1;
    while (r >= 0) {
      while (r >= 0 && A.S(c, r)) r--;
      const bottom = r;
      while (r >= 0 && !A.S(c, r)) r--;
      const top = r + 1;
      if (bottom >= top) runs.push({ top, bottom, floored: A.S(c, bottom + 1), ceiled: top > 0 && A.S(c, top - 1) });
    }
    return runs;
  };

  // M4.1: in a room with an authored scene the scene paints the structure, the ceiling work, the
  // wall features and the machines; the composer only adds small props, hangings and lights.
  const scene = !!dir.scene;
  // Structures: pillars / vertical pipes / smokestacks at an irregular rhythm.
  if (!scene) {
    let c = 3 + rng.int(0, 4);
    while (c < cols - 2) {
      for (const run of runAt(c)) {
        const len = run.bottom - run.top + 1;
        if (len < 5 || !run.floored) continue;
        if (kit.struct === 'pillar') {
          const h = Math.min(len, run.ceiled ? len : 6 + rng.int(0, 3));
          out.items.push({ key: 'pr_pillar', x: c * TILE, y: (run.bottom + 1 - h) * TILE, plane: 'deep', slice: { h: h * TILE, capped: run.ceiled } });
          count('pr_pillar');
          take(c, run.bottom + 1 - h, 1, h);
        } else if (kit.struct === 'smokestack') {
          if (len >= 4) { place('pr_smokestack', c * TILE, (run.bottom + 1) * TILE - 48, 'deep'); take(c, run.bottom - 2, 1, 3); }
        } else if (kit.struct === 'pipe_v') {
          if (!run.ceiled || !A.S(c, run.top - 2)) continue;
          const plen = Math.max(2, Math.floor(len * 0.45));
          out.items.push({ key: 'pr_pipe_v', x: c * TILE + 4, y: run.top * TILE, plane: 'back', tone: 'deep', tile: { h: plen * TILE } });
          count('pr_pipe_v');
          take(c, run.top, 1, plen);
        }
      }
      c += Math.max(6, Math.round((8 + rng.int(0, 6)) / Math.max(0.5, dens)));
    }
  }

  // 3. Ceiling lines: pipes, trusses, cables under long ceilings.
  for (let r = 1; r < rows - 3 && !scene; r++) {
    let c = 0;
    while (c < cols) {
      // Only under thick ceilings: a pipe under a thin platform would read as a second ledge.
      const ceil = cc => A.S(cc, r - 1) && A.S(cc, r - 2) && !A.S(cc, r);
      if (!ceil(c)) { c++; continue; }
      const c0 = c;
      while (c < cols && ceil(c)) c++;
      const len = c - c0;
      if (len < 6) continue;
      if (kit.pipes && rng.chance(0.55 * dens)) {
        const y = r * TILE + 2 + rng.int(0, 4), segs = Math.floor((len * TILE - 8) / 16);
        out.items.push({ key: 'pr_pipe_h', x: c0 * TILE + 4, y, plane: 'back', tile: { w: segs * 16 } });
        count('pr_pipe_h');
        if (segs > 4 && rng.chance(0.6)) place('pr_pipe_valve', c0 * TILE + 4 + rng.int(1, segs - 2) * 16, y - 2, 'back');
      } else if (kit.truss && len >= 8 && rng.chance(0.5 * dens)) {
        out.items.push({ key: 'pr_truss', x: c0 * TILE, y: r * TILE - 6, plane: 'deep', tile: { w: Math.floor(len * TILE / 32) * 32 } });
        count('pr_truss');
      } else if (kit.hang.includes('pr_cables') && rng.chance(0.5)) {
        out.items.push({ key: 'pr_cables', x: c0 * TILE, y: r * TILE, plane: 'back', tile: { w: Math.floor(len * TILE / 32) * 32 } });
        count('pr_cables');
      }
    }
  }

  // 4. Hanging things from ceilings: chains (ending in hooks, cages, lanterns, crucibles), banners.
  {
    let c = 2 + rng.int(0, 3);
    while (c < cols - 2) {
      for (let r = 1; r < rows - 4; r++) {
        if (!(A.S(c, r - 1) && !A.S(c, r))) continue;
        let drop = 0;
        while (r + drop < rows && !A.S(c, r + drop)) drop++;
        if (drop < 5) continue;
        if (nearGlyph(grid, c, r, 2, 'A')) continue; // never next to a hook ring (no false hook cues)
        const pick = rng.pick(kit.hang);
        const x = c * TILE + 4;
        if (pick === 'pr_banner' && free(c, r, 1, 2)) {
          place('pr_banner', c * TILE + 2, r * TILE, 'back');
          take(c, r, 1, 2);
        } else if (pick !== 'pr_cables') {
          const links = Math.min(drop - 4, 1 + rng.int(0, 3));
          out.items.push({ key: 'pr_chain', x, y: r * TILE, plane: 'back', tile: { h: links * 16 } });
          count('pr_chain');
          const endY = r * TILE + links * 16;
          if (pick === 'pr_cage') place('pr_cage', x - 4, endY, 'back');
          else if (pick === 'pr_lamp') place('pr_lamp', x, endY, 'back');
          else if (pick === 'pr_crucible') place('pr_crucible', x - 12, endY, 'back');
          else place('pr_chain_hook', x, endY, 'back');
          take(c, r, 1, links + 2);
        }
        break;
      }
      c += Math.max(4, Math.round((5 + rng.int(0, 7)) / Math.max(0.5, dens))) * (scene ? 3 : 1);
    }
  }

  // 5. Back-wall features in open wall areas: windows, glass, grates, gears, plaques, machines.
  const wallSpots = [];
  for (let r = 2; r < rows - 3; r++) for (let c = 1; c < cols - 2; c++) {
    if (clear(A, c, r, 2, 3) && free(c, r, 2, 3) && A.S(c, r + 3) === false && hash01(c, r, 3) < 0.5) wallSpots.push([c, r]);
  }
  const wallBudget = scene ? 0 : kit.openHall ? Math.round(2 * dens) : Math.round(Math.min(14, 2 + cols * rows / 140) * dens);
  for (let i = 0; i < wallBudget && wallSpots.length; i++) {
    const [c, r] = wallSpots.splice(rng.int(0, wallSpots.length - 1), 1)[0];
    if (!free(c, r, 2, 3)) { i--; continue; }
    const key = kit.gears && rng.chance(0.45) ? 'gears' : rng.pick(kit.wall);
    if ((key === 'pr_window' || key === 'pr_glass') && r % 5 !== 2) { i--; continue; }
    if (key === 'gears') {
      if (!free(c - 1, r, 4, 3)) continue;
      place('pr_gear_l', c * TILE - 8, r * TILE + 4, 'deep');
      place('pr_gear_s', c * TILE + 21, r * TILE + 2, 'deep', { reverse: true });
      take(c - 1, r, 4, 3);
    } else {
      const [w, h] = SIZES[key];
      const x = c * TILE + Math.round((32 - w) / 2), y = r * TILE + Math.round((48 - h) / 2) - 4;
      place(key, x, y, 'back');
      take(c, r, 2, 3);
    }
  }

  // 6. Floors: walkable tops get machines (back plane) and low details (front plane).
  const floorRuns = [];
  for (let r = 1; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      if (!(A.S(c, r) && !A.S(c, r - 1))) { c++; continue; }
      const c0 = c;
      while (c < cols && A.S(c, r) && !A.S(c, r - 1)) c++;
      floorRuns.push({ r, c0, c1: c - 1 });
    }
  }
  let machines = 0;
  for (const run of floorRuns) {
    const len = run.c1 - run.c0 + 1, y = run.r * TILE;
    // Machines (back plane) on long floors.
    // Only on ground floors (a lit furnace or a bellows wedge on a platform reads as a hazard or a
    // ramp), in the deep plane, and never near slag or a gameplay object.
    if (kit.machine && !scene && len >= 6 && run.r >= rows - 3 && machines < 2 && rng.chance(0.5 * dens)) {
      const [w, h] = SIZES[kit.machine], cw = Math.ceil(w / TILE), ch = Math.ceil(h / TILE);
      const c = run.c0 + 1 + rng.int(0, Math.max(0, len - cw - 2));
      if (clear(A, c, run.r - ch, cw, ch, false) && free(c, run.r - ch, cw, ch) && !nearAny(grid, c - 4, run.r - ch - 1, cw + 8, ch + 3)) {
        machines++;
        place(kit.machine, c * TILE, y - h, 'deep');
        take(c, run.r - ch, cw, ch);
      }
    }
    // Low details: roughly one per 5 cells, never on gameplay objects or doorways.
    for (let c = run.c0 + 1; c < run.c1; c++) {
      if (hash01(c, run.r, 11) > 0.14 * dens) continue;
      const key = rng.pick(kit.floor), [w, h] = SIZES[key], cw = Math.ceil(w / TILE);
      if (c + cw - 1 > run.c1 - 1 || c <= 1 || c + cw >= cols - 1) continue;
      if (!clear(A, c, run.r - 1, cw, 1, false) || !free(c, run.r - 1, cw, 1)) continue;
      // Floor litter is drawn in front of the terrain but toned down, so it never reads as a step.
      place(key, c * TILE + Math.floor((cw * TILE - w) / 2), y - h, FLOOR_PLANE[key] || 'front', { tone: 'mid' });
      take(c, run.r - 1, cw, 1);
      c += cw + 1;
    }
    // Wall lights a little above long floors.
    if (len >= 5 && rng.chance(0.75 * dens)) {
      const c = run.c0 + 1 + rng.int(0, len - 3), rr = run.r - 3;
      if (rr > 0 && clear(A, c, rr, 1, 2) && free(c, rr, 1, 1) && kit.light === 'pr_torch') {
        place('pr_torch', c * TILE + 4, rr * TILE + 6, 'back');
        take(c, rr, 1, 1);
      }
    }
  }

  // 7. Weapon shrines stand behind every pedestal ('W').
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (grid.glyph(c, r) !== 'W') continue;
    let fr = r;
    while (fr < rows && !A.S(c, fr + 1)) fr++;
    place('pr_shrine', c * TILE + 8 - 16, (fr + 1) * TILE - 40, 'back');
    out.lights.push({ x: c * TILE + 8, y: (fr + 1) * TILE - 30, r: 30, k: 0.45, seed: c * 7 + r, kind: 'shrine' });
  }

  // 8. Landmarks for this room (js/env/room-art.js), on the best free spot of their kind.
  for (const lm of (ROOM_ART[grid.id] && ROOM_ART[grid.id].landmarks) || []) {
    // Scene rooms keep the small story props (helms, banners, candles); the scene owns the wall and
    // the deep plane, so M4's wall/deep landmarks would compete with its one landmark.
    if (scene && (lm.on === 'wall' || lm.plane === 'deep')) continue;
    const [w, h] = SIZES[lm.key], cw = Math.ceil(w / TILE), ch = Math.ceil(h / TILE);
    let best = null;
    if (lm.on === 'floor') {
      for (const run of floorRuns) {
        if (lm.ground && run.r < rows - 3) continue;
        for (let c = run.c0 + 1; c + cw - 1 <= run.c1 - 1; c++) {
          if (!clear(A, c, run.r - ch, cw, ch, false) || !free(c, run.r - ch, cw, ch)) continue;
          if (lm.ground && nearAny(grid, c - 4, run.r - ch - 1, cw + 8, ch + 3)) continue;
          const mid = (run.c0 + run.c1) / 2, score = (lm.where === 'center' ? -Math.abs(c + cw / 2 - cols / 2) : -Math.abs(c + cw / 2 - mid)) + (run.c1 - run.c0) * 0.25;
          if (!best || score > best.s) best = { s: score, x: c * TILE + Math.floor((cw * TILE - w) / 2), y: run.r * TILE - h, c, r: run.r - ch };
        }
      }
    } else if (lm.on === 'ceiling') {
      for (let r = 1; r < rows - ch - 2; r++) for (let c = 1; c < cols - cw - 1; c++) {
        if (!(A.S(c, r - 1) && !A.S(c, r)) || nearGlyph(grid, c, r, 2, 'A')) continue;
        if (!clear(A, c, r, cw, ch + 2, false) || !free(c, r, cw, ch)) continue;
        const score = -Math.abs(c - cols / 2) * 0.5 + hash01(c, r, 5);
        if (!best || score > best.s) best = { s: score, x: c * TILE + Math.floor((cw * TILE - w) / 2), y: r * TILE + 4, c, r };
      }
    } else {
      for (let r = 1; r < rows - ch - 1; r++) for (let c = 1; c < cols - cw - 1; c++) {
        if (!clear(A, c, r, cw, ch + 1, false) || !free(c, r, cw, ch)) continue;
        const score = -Math.abs(c + cw / 2 - cols / 2) * 0.3 - Math.abs(r - rows * 0.35) * 0.5 + hash01(c, r, 9);
        if (!best || score > best.s) best = { s: score, x: c * TILE + Math.floor((cw * TILE - w) / 2), y: r * TILE + Math.floor((ch * TILE - h) / 2), c, r };
      }
    }
    if (!best) continue;
    place(lm.key, best.x, best.y, lm.plane || 'back', { landmark: true, ...(lm.plane === 'front' ? { tone: 'mid' } : {}), ...(lm.dark ? { dark: true } : {}), ...(lm.still ? { still: true } : {}) });
    take(best.c, best.r, cw, ch);
  }

  // 8b. Molten glow: slag pools light the walls above them (the hazard itself is drawn unchanged).
  if (zone === 'slag' || zone === 'forge' || zone === 'heart') {
    for (let r = 1; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        if (grid.glyph(c, r) !== '~' || grid.glyph(c, r - 1) === '~') { c++; continue; }
        const c0 = c;
        while (c < cols && grid.glyph(c, r) === '~' && grid.glyph(c, r - 1) !== '~') c++;
        for (let x = c0; x < c; x += 4) out.lights.push({ x: Math.round((x + Math.min(2, (c - x) / 2)) * TILE), y: r * TILE, r: 80, k: 0.6, seed: x * 13 + r, kind: 'slag' });
      }
    }
  }

  // 9. Ambient emitters: zone atmosphere over the whole room, plus local sources.
  const area = cols * rows;
  out.emitters.push({ kind: 'zone', n: Math.round(Math.min(90, area / 14) * Math.min(1.2, dens)) });
  for (const a of out.anim) {
    if (a.key === 'pr_furnace') out.emitters.push({ kind: 'embers', x: a.x + 16, y: a.y + 14, n: a.plane === 'deep' ? 3 : 7 });
    if (a.key === 'pr_grate') out.emitters.push({ kind: 'embers', x: a.x + 16, y: a.y + 4, n: 3 });
  }
  for (const it of out.items) if (it.key === 'pr_vent') out.emitters.push({ kind: 'steam', x: it.x + 8, y: it.y, n: 4 });
  return out;
}

// Any gameplay object (or slag) in the box?
function nearAny(grid, c0, r0, w, h) {
  for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (GAMEPLAY.has(grid.glyph(c, r))) return true;
  return false;
}

function nearGlyph(grid, c, r, d, ch) {
  for (let rr = r - d; rr <= r + d + 4; rr++) for (let cc = c - d; cc <= c + d; cc++) if (grid.glyph(cc, rr) === ch) return true;
  return false;
}
