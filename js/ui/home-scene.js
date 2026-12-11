// M4.1 home screen as a hero scene. The hero stands on an industrial overlook above the foundry,
// facing the menu; steam rises from the stacks below; the Spire stands on the horizon. Painted with
// the room-scene system (js/env/scene.js) on a screen-sized "room", so the title shares the game's
// light, value and palette rules. Competition variants (COMPETITION.md): threshold (selected:
// an overlook of the foundry from the gatehouse arch), overlook, gantry. ?home=<variant> picks one
// for comparison (never saved).
//
// Eye path: the hero is the only full-contrast figure (cool sky behind, warm rim from below) and
// faces left, so the gaze runs hero -> logo -> menu. The selection cue itself is the menu's
// arrow + bar (works without colour). With reduced motion nothing moves (steam and embers freeze,
// the hero holds frame 0); with parallax off the layers do not drift.
import { VIEW_W, VIEW_H } from '../config.js';
import { I, R, H } from '../env/paint.js';
import * as A from '../env/arch.js';
import { buildScene, PARALLAX_MARGIN as M } from '../env/scene.js';
import { direction } from '../env/direction.js';

export const HOME_OPTS = { variant: null };

// Hero feet position (view px) per variant; the menu panel occupies x 24..190, y 66..150.
const overlook = {
  name: 'Overlook', hero: { x: 396, y: 206, flip: true },
  pitch: 'A stone balcony on the right above the foundry; stacks steam below; the Spire across the gulf.',
  k: { far: [0, 0], mid: [0, 0] },
  steam: [[150, 214], [262, 206], [318, 222]],
  paint(S) {
    const f = S.far;
    A.sky(f, f.x0, f.y0, f.x1 - f.x0, 230 - f.y0, { ramp: [H[0], H[0], H[1], H[2], H[3], H[4], H[5], H[6]] });
    A.skyline(f, f.x0, f.x1, 214, { seed: 7, tone: 2, spireX: 236, spireH: 176, groundH: 80, smoke: false });
    const m = S.mid;
    A.furnace(m, 150, 300, 64, 120, { v: 2, dim: true });
    A.furnace(m, 318, 300, 52, 104, { v: 2, dim: true });
    A.column(m, 262, 206, 10, 120, { v: 2 });
    A.loadingLine(m, -40, 520, 238, { v: 2, groundY: 300, gap: 70 });
    S.midLight({ shape: 'rise', x: m.x0, w: m.x1 - m.x0, y: 290, len: 110, k: 0.9, kind: 'warm' });
    // Overlook: balcony mass, balustrade, the pier that frames the right edge, a lantern.
    const p = S.wall;
    A.surface(p, 350, 206, 140, 70, { v: 2, style: 'ashlar', bw: 16, bh: 8, quiet: true, seed: 3 });
    p.rect(344, 204, 146, 3, R[5]); p.rect(344, 207, 146, 1, R[1]);
    for (let x = 352; x < 480; x += 9) { p.rect(x, 190, 4, 14, R[3]); p.rect(x, 190, 1, 14, R[5]); }
    p.rect(348, 186, 140, 4, R[4]); p.rect(348, 186, 140, 1, R[6]);
    A.pier(p, 452, -10, 30, 196, { v: 2, ls: -1, style: 'ashlar', bw: 30, bh: 12, seed: 5 });
    A.opening(p, 356, -40, 120, 100, { shape: 'gothic', v: 1, ring: 0, fill: 0 });
    A.lantern(p, 440, -2, 60);
    S.light({ shape: 'grad', x: 0, y: 270, dir: [0, -1], len: 120, k: 0.9, kind: 'warm' });
    S.light({ shape: 'cone', x: 440, y: 60, r: 150, k: 0.7, kind: 'warm', spread: 0.6 });
  },
};

const gantry = {
  name: 'Gantry', hero: { x: 372, y: 196, flip: true },
  pitch: 'An iron gantry crosses the whole frame; a colossal furnace stack rises behind it out of view.',
  k: { far: [0, 0], mid: [0, 0] },
  steam: [[240, 120], [90, 220]],
  paint(S) {
    const f = S.far;
    A.sky(f, f.x0, f.y0, f.x1 - f.x0, 230 - f.y0, { ramp: [H[0], H[1], H[2], H[3], H[4], H[5]] });
    A.skyline(f, f.x0, f.x1, 220, { seed: 9, tone: 2, spireX: 420, spireH: 150, groundH: 80 });
    const m = S.mid;
    A.furnace(m, 240, 300, 150, 340, { v: 2, dim: true, hoop: 30 });
    S.midLight({ shape: 'rise', x: m.x0, w: m.x1 - m.x0, y: 300, len: 160, k: 0.9, kind: 'warm' });
    const p = S.wall;
    A.beam(p, -10, 490, 196, { v: 3, depth: 10 });
    A.truss(p, -10, 490, 206, 24, { v: 2, step: 24 });
    for (const x of [60, 300]) A.column(p, x, 230, 10, 60, { v: 2 });
    S.light({ shape: 'grad', x: 0, y: 270, dir: [0, -1], len: 140, k: 0.85, kind: 'warm' });
  },
};

const threshold = {
  name: 'Threshold', hero: { x: 330, y: 214, flip: true },
  pitch: 'Inside the gatehouse: a great arch frames the steaming foundry and the Spire; the hero on its sill, against the lit sky.',
  k: { far: [0, 0], mid: [0, 0] },
  steam: [[262, 206], [408, 196], [348, 214]],
  paint(S) {
    const f = S.far;
    A.sky(f, f.x0, f.y0, f.x1 - f.x0, 220 - f.y0, { ramp: [H[0], H[1], H[2], H[3], H[4], H[5], H[6]] });
    A.skyline(f, f.x0, f.x1, 210, { seed: 5, tone: 2, spireX: 300, spireH: 170, groundH: 80 });
    // The foundry below the gatehouse: two furnace stacks and the loading line, steaming.
    const m = S.mid;
    A.furnace(m, 262, 300, 46, 100, { v: 2, dim: true });
    A.furnace(m, 408, 300, 38, 110, { v: 2, dim: true });
    A.loadingLine(m, 180, 520, 226, { v: 2, groundY: 300, gap: 60 });
    S.midLight({ shape: 'rise', x: m.x0, w: m.x1 - m.x0, y: 290, len: 90, k: 0.8, kind: 'warm' });
    const p = S.wall;
    A.surface(p, -M, -M, VIEW_W + 2 * M, VIEW_H + 2 * M, { v: 1, style: 'ashlar', bw: 16, bh: 8, quiet: true, seed: 8 });
    A.opening(p, 210, 30, 250, 184, { shape: 'gothic', v: 2, ring: 8 });
    A.surface(p, 196, 214, 290, 60, { v: 2, style: 'ashlar', bw: 24, bh: 10, quiet: true, seed: 9 }); p.rect(196, 214, 290, 2, R[5]); p.rect(196, 216, 290, 1, R[1]);
    A.portcullis(p, 210, 22, 250, 60, 0.0, { v: 2 });
    S.light({ shape: 'shaft', x: 210, y: 120, w: 250, dir: [-0.5, 1], len: 160, k: 0.6, kind: 'cool' });
  },
};

export const HOME_SCENES = { overlook, gantry, threshold };

const cache = new Map();
export function homeScene(opts) {
  const v = HOME_SCENES[HOME_OPTS.variant] ? HOME_OPTS.variant : 'threshold';
  const key = `${v}|${opts.highContrast ? 1 : 0}|${direction().id}`;
  let s = cache.get(key);
  if (!s) {
    const grid = { cols: VIEW_W / 16, rows: Math.ceil(VIEW_H / 16), solid: () => false, glyph: () => '.' };
    const built = buildScene(HOME_SCENES[v], grid, 'gate', direction(), { parallax: 'off', highContrast: !!opts.highContrast });
    s = { built, def: HOME_SCENES[v] };
    cache.set(key, s);
  }
  return s;
}
export function clearHomeScene() { cache.clear(); }
