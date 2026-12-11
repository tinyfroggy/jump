// M4.1 room scenes: one authored composition per room (purpose, dominant shape, secondary rhythm,
// quiet space, key light). See js/env/scene.js for the planes and reports/m4.1-artistic-excellence/
// ROOMS.md for the room-by-room intent. All coordinates are world pixels unless a layer says
// otherwise (far/mid/fg: use layer.lx()/ly() to place a structure where the camera will meet it).
import { I, R, H } from './paint.js';
import * as A from './arch.js';
import { farPlane, wallMass, falloff, tx, ty, fgGirders } from './scene-kit.js';
import { ROOM_SCENES } from './scenes-rooms.js';

// ==========================================================================================
// R08: the quench hall (Forge Halls). Long hall over a slag lake, two stone pillars in the slag.
// ==========================================================================================
const r08Monolith = {
  name: 'Monolith', pitch: 'One colossal working furnace seen through the open middle of the hall; compressed brick at both ends.',
  k: { far: [0.12, 0.08], mid: [0.4, 0.3] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.82, tone: 1, seed: 8 });
    // MID: the great furnace, centred on the middle of the lake, leaving the top of the frame.
    const m = S.mid, cx = m.lx(tx(40)), base = m.ly(ty(20)) + 6;
    A.furnace(m, cx, base, 150, base - m.y0 + 10, { v: 2, hoop: 30 });
    // Gantry bridge across the furnace (gives it a scale reference: a walkway for people).
    A.beam(m, cx - 190, cx + 190, base - 150, { v: 2, depth: 5, braces: [cx - 120, cx + 120] });
    for (let x = cx - 186; x < cx + 186; x += 6) m.rect(x, base - 158, 1, 8, R[2]);
    m.rect(cx - 190, base - 159, 380, 1, R[3]);
    S.midLight({ x: cx, y: base - 30, r: 170, k: 0.9, kind: 'warm', flat: 0.7 });
    // WALL: brick at both ends, a broken-open middle that frames the furnace.
    wallMass(S, { seed: 81 });
    A.opening(S.wall, tx(14), ty(3), tx(38), ty(17), { shape: 'breach', v: 1, seed: 4, bw: 16, bh: 8 });
    for (const c of [9, 58]) A.pier(S.wall, tx(c), ty(1), 24, ty(19), { v: 3, ls: c < 30 ? 1 : -1, style: 'brick', bw: 8, bh: 4, seed: c });
    falloff(S, { top: 0.35, bottom: 0.1 });
    S.light({ x: tx(40), y: ty(19), r: 330, k: 0.85, kind: 'warm', flat: 0.6 });
    S.rimLight({ x: tx(40), y: ty(17), r: 360, k: 0.8, kind: 'warm' });
    // FG: heavy dark girders sliding across the ceiling and the slag floor mass.
    fgGirders(S, [ty(0) + 2, ty(22) + 4]);
  },
};

const r08Vista = {
  name: 'Vista', pitch: 'The hall roof is open trusswork and the back wall is gone: the forge complex glows below the horizon.',
  k: { far: [0.18, 0.12], mid: [0.48, 0.4] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.66, tone: 2, seed: 12, spireX: tx(52), spireH: 170 });
    // MID: roof trusses of the hall and a far furnace row (silhouettes against the glow).
    const m = S.mid;
    for (let x = m.x0; x < m.x1; x += 120) A.column(m, x, m.ly(ty(2)), 6, m.y1 - m.ly(ty(2)), { v: 1 });
    A.truss(m, m.x0, m.x1, m.ly(ty(1)), 18, { v: 1, step: 18 });
    // WALL: only a low parapet and the stumps of the old wall.
    const p = S.wall;
    wallMass(S, { y: ty(15), h: S.H - ty(15), seed: 3 });
    for (const [c, top] of [[2, 4], [21, 9], [33, 12], [47, 7], [63, 3]]) {
      A.pier(p, tx(c), ty(top), 20, ty(16 - top) + 8, { v: 3, ls: 1, style: 'brick', bw: 8, bh: 4, seed: c });
    }
    S.light({ x: tx(35), y: ty(22), r: 420, k: 0.7, kind: 'warm', flat: 0.4 });
    S.rimLight({ x: tx(35), y: ty(25), r: 480, k: 0.7, kind: 'warm' });
  },
};

const r08Bays = {
  name: 'Bays', pitch: 'Structural bays rise from the two stone pillars in the slag; each bay does something different: windows, a furnace niche, a breach.',
  k: { far: [0.14, 0.1], mid: [0.42, 0.34] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.75, tone: 2, seed: 5, spireX: tx(48) });
    const m = S.mid;
    A.loadingLine(m, m.lx(tx(36)), m.lx(tx(70)), m.ly(ty(8)), { v: 2, groundY: m.ly(ty(19)) });
    const p = S.wall;
    wallMass(S, { seed: 21 });
    A.course(p, 0, S.W, ty(9), { v: 4, dentils: true });
    for (const c of [5, 12, 19]) {
      A.window_(p, tx(c), ty(3), 26, ty(6) - 8, { v: 3, glaze: 'dark', shape: 'gothic' });
      S.light({ shape: 'shaft', x: tx(c), y: ty(3) + 6, w: 26, dir: [0.55, 1], len: 210, k: 0.55, kind: 'cool' });
    }
    A.opening(p, tx(33), ty(11), tx(14), ty(9), { shape: 'round', v: 3, ring: 6 });
    A.surface(p, tx(33), ty(11) + 40, tx(14), ty(9) - 40, { v: 1, style: 'brick', seed: 9 });
    A.furnace(p, tx(40), ty(20), 110, ty(9) - 4, { v: 2 });
    A.opening(p, tx(58), ty(2), tx(10), ty(9), { shape: 'breach', v: 1, seed: 7, bw: 16, bh: 8 });
    for (const c of [24, 54]) {
      A.pier(p, tx(c) + 4, ty(0), 40, ty(20), { v: 3, ls: c < 40 ? 1 : -1, style: 'ashlar', bw: 40, bh: 12, seed: c });
      A.castShadow(p, tx(c) + 4, ty(0), 40, ty(20), c < 40 ? -6 : 6, 0);
      S.occlude({ x: tx(c) + 4, y: 0, w: 40, h: ty(20) });
    }
    falloff(S, { top: 0.2, bottom: 0.08 });
    S.light({ x: tx(40), y: ty(18), r: 260, k: 0.95, kind: 'warm', flat: 0.8 });
    S.rimLight({ x: tx(40), y: ty(17), r: 300, k: 0.85, kind: 'warm' });
    S.rimLight({ shape: 'shaft', x: tx(5), y: ty(3), w: tx(17), dir: [0.55, 1], len: 300, k: 0.5, kind: 'cool' });
    fgGirders(S, [ty(22) + 6]);
  },
};

// Selected R08 (competition result, see reports/m4.1-artistic-excellence/COMPETITION.md): the Bays
// structure with the Monolith's idea moved into the wall plane at full scale. One huge working
// furnace between the two slag pillars, world-anchored (it cannot float under vertical parallax),
// taller than the screen; cool window bay on the left as the counter-light; the right bay is a
// low dark arch (the way on), so the room has one landmark and one direction.
const r08Hall = {
  name: 'Furnace hall', landmark: 'One huge working furnace rising out of the slag lake between the stone pillars, taller than the screen.',
  pitch: 'One huge working furnace rising out of the slag lake between the stone pillars, taller than the screen.',
  k: { far: [0.1, 0.08], mid: [0.4, 0.32] },
  farDepth: 0.35,
  paint(S) {
    // Interior: the far plane is only dark roof haze (Dead Cells: indoors feels confined).
    const f = S.far; A.sky(f, f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, { ramp: [H[0], H[0], H[1], H[1], H[2]] });
    // MID: roof trusses and hanging chains deep in the hall, a second, smaller furnace far behind.
    const m = S.mid;
    A.truss(m, m.x0, m.x1, m.ly(ty(1)), 20, { v: 1, step: 20 });
    for (let x = m.lx(tx(4)); x < m.x1; x += 150) A.column(m, x, m.ly(ty(2)), 8, m.y1 - m.ly(ty(2)), { v: 1 });
    for (const c of [14, 62]) A.chain(m, m.lx(tx(c)), m.ly(ty(2)), m.ly(ty(9)), { v: 2 });
    const p = S.wall;
    wallMass(S, { seed: 21 });
    // (string courses at row 9 read as a walkable ledge in the review pass: removed)
    // Bay A: tall windows, cool counter-light.
    for (const c of [5, 12, 19]) {
      // Review pass 2: taller lancets (ty 2..12) so the cool bay is in the walk-in camera. Taking
      // them to the floor was tried and rejected: the pale strips read as columns.
      A.window_(p, tx(c), ty(2) + 8, 26, ty(10) - 8, { v: 3, glaze: 'sky', shape: 'gothic', transom: 0.45, peak: 1 }); // panes capped below the pickups
      S.light({ shape: 'shaft', x: tx(c), y: ty(3), w: 26, dir: [0.5, 1], len: 230, k: 0.6, kind: 'cool' });
    }
    // Bay B: the furnace. A deep recess (darker brick) with the stack rising out of frame.
    A.surface(p, tx(28), 0, tx(26), ty(20), { v: 0, style: 'brick', seed: 9, bw: 16, bh: 8, quiet: true });
    // Its base sinks 24 px into the slag lake: a lit hearth step above the lake read as a walkway
    // over the hazard. Mouth at the dimmer cap (dim 2): peak contrast stays with gameplay.
    A.furnace(p, tx(41), ty(20) + 24, tx(13), ty(20) + 36, { v: 2, hoop: 34, dim: 2 });
    // Bay C: a low arch into the dark (the exit side).
    A.opening(p, tx(60), ty(4), tx(6), ty(5), { shape: 'round', v: 2, ring: 5, fill: I.K, sill: false });
    for (const c of [24, 54]) {
      // Recessed and dark (review pass 2: at full value the pier continued the real pillar to the
      // ceiling and the way over it looked walled off).
      A.pier(p, tx(c) + 4, ty(0), 40, ty(20), { v: 1, ls: 0, style: 'ashlar', bw: 40, bh: 12, seed: c, base: 0 });
      A.castShadow(p, tx(c) + (c < 40 ? -2 : 44), ty(0), 6, ty(20), 0, 0);
      S.occlude({ x: tx(c) + 4, y: 0, w: 40, h: ty(20) });
    }
    falloff(S, { top: 0.25, bottom: 0.06 });
    // Key light: the slag lake lights the hall from below (strata), the furnace mouth adds a hot core.
    S.light({ shape: 'rise', x: tx(9), w: tx(53), y: ty(20), len: ty(13), k: 0.95, kind: 'warm' });
    S.light({ x: tx(41), y: ty(19), r: 90, k: 0.7, kind: 'warm', flat: 0.6 });
    S.rimLight({ x: tx(41), y: ty(17), r: 340, k: 0.9, kind: 'warm' });
    S.rimLight({ shape: 'shaft', x: tx(5), y: ty(3), w: tx(17), dir: [0.5, 1], len: 300, k: 0.5, kind: 'cool' });
  },
};

export const SCENES = {
  ...ROOM_SCENES,
  r08: { ...r08Hall, variants: { monolith: r08Monolith, vista: r08Vista, bays: r08Bays, hall: r08Hall } },
};
export const SCENE_IDS = Object.keys(SCENES);
