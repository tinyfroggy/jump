// Camera comparison course (M2 phase 5): identical scripted inputs replayed under every camera
// mode. Shared by tests/engine/camera.test.mjs and tools/bench/camera.mjs.
//
// The player's inputs and aim are identical in every mode, so the player's trajectory is
// identical and only the camera differs. Mouse aim is measured as a *shadow*: whenever the
// scripted aim changes, a virtual cursor is placed on screen 72 px from the player in that
// direction and then held still in screen space (what a mouse user does while moving). Each
// 60 Hz frame the aim that cursor would produce is compared with the intended aim. The
// difference is how far the camera dragged the cursor off target (correction work for the player).
import { makeSim, defineLevel, TILE, STEP } from './helpers.mjs';
import { CAMERA, BASE_VIEW, WIDE_VIEW, setViewSize } from '../../js/config.js';
import * as config from '../../js/config.js';
import { snapCamera } from '../../js/render/camera.js';
import { weaponPivot } from '../../js/entities/player.js';
import { refillAll } from '../../js/game.js';

// 260 x 100 tiles: floor at row 50, a hook ceiling at row 36 over cols 60-100, and a
// 45-tile drop from col 180 (floor at row 95).
defineLevel('cam_lab', {
  cols: 260, rows: 100,
  solids: [[0, 0, 259, 0], [0, 0, 0, 99], [259, 0, 259, 99], [0, 50, 179, 99], [60, 36, 100, 36], [180, 95, 259, 99]],
  spawn: { x: 20 * TILE, bottom: 50 * TILE },
});

const at = (col) => col * TILE + TILE / 2;

// [time s, op, arg]. ops: hold / release / tap (input actions), aim (degrees, 0 right, 90 down),
// select (weapon id).
export const SCENARIOS = [
  { id: 'run', col: 20, dur: 3, ev: [[0, 'hold', 'right'], [1.8, 'release', 'right']] },
  { id: 'reversals', col: 40, dur: 3.2, ev: [
    [0, 'hold', 'right'], [0.4, 'release', 'right'], [0.4, 'hold', 'left'], [0.8, 'release', 'left'], [0.8, 'hold', 'right'],
    [1.2, 'release', 'right'], [1.2, 'hold', 'left'], [1.6, 'release', 'left'], [1.6, 'hold', 'right'], [2.0, 'release', 'right'],
    [2.0, 'aim', 180], [2.0, 'hold', 'left'], [2.4, 'release', 'left']] },
  { id: 'double-jump', col: 20, dur: 2.8, ev: [[0, 'hold', 'right'], [0.3, 'hold', 'jump'], [0.5, 'release', 'jump'], [0.65, 'hold', 'jump'], [0.85, 'release', 'jump'], [2.0, 'release', 'right']] },
  { id: 'dash', col: 20, dur: 2.6, ev: [[0, 'hold', 'right'], [0.25, 'tap', 'sword'], [0.7, 'hold', 'jump'], [0.85, 'release', 'jump'], [0.85, 'aim', -45], [0.9, 'tap', 'sword'], [1.6, 'release', 'right']] },
  { id: 'sniper', col: 30, dur: 2.6, ev: [[0, 'select', 'sniper'], [0, 'hold', 'jump'], [0.2, 'release', 'jump'], [0.1, 'aim', 165], [0.2, 'tap', 'fire']] },
  { id: 'rpg', col: 30, dur: 2.6, ev: [[0, 'select', 'rpg'], [0, 'aim', 100], [0, 'hold', 'right'], [0.15, 'tap', 'fire'], [1.2, 'release', 'right']] },
  { id: 'hook', col: 57, dur: 2.6, ev: [[0, 'select', 'hook'], [0, 'aim', -60], [0.05, 'tap', 'fire'], [0.9, 'tap', 'release'], [0.9, 'aim', 0]] },
  { id: 'fall', col: 175, dur: 3.5, ev: [[0, 'hold', 'right'], [0.9, 'release', 'right']] },
  { id: 'mg-fall', col: 175, dur: 4.5, ev: [[0, 'select', 'machinegun'], [0, 'hold', 'right'], [0.9, 'release', 'right'], [0.9, 'aim', 90], [1.0, 'hold', 'fire'], [3.4, 'release', 'fire']] },
  { id: 'combo', col: 20, dur: 3, ev: [
    [0, 'select', 'sniper'], [0, 'hold', 'right'], [0.2, 'hold', 'jump'], [0.4, 'release', 'jump'], [0.25, 'aim', 170], [0.35, 'tap', 'fire'],
    [0.6, 'hold', 'jump'], [0.75, 'release', 'jump'], [0.7, 'aim', 0], [0.8, 'tap', 'sword'], [1.1, 'select', 'pistol'], [1.1, 'aim', 90], [1.15, 'tap', 'fire'],
    [2.2, 'release', 'right']] },
];

export function setMode(mode) {
  CAMERA.mode = mode;
  const v = mode === 'D' ? WIDE_VIEW : BASE_VIEW;
  setViewSize(v.w, v.h);
}

const CURSOR_R = 72;

// Replays one scenario under `mode`. Returns per-step samples and per-frame mouse samples.
export function runScenario(mode, sc, { level = 'cam_lab', col = sc.col, row = 50 } = {}) {
  setMode(mode);
  const s = makeSim(level);
  s.place(at(col), row * TILE);
  s.settle();
  refillAll(s.world);
  snapCamera(s.world);
  const W = config.VIEW_W, H = config.VIEW_H;
  const steps = [], frames = [], presses = [];
  const ev = sc.ev.map(e => ({ step: Math.round(e[0] / STEP), op: e[1], arg: e[2] }));
  let aimDeg = 0, cursor = null, viewCam = { x: Math.round(s.world.cam.x), y: Math.round(s.world.cam.y) };
  const placeCursor = () => {
    const pv = weaponPivot(s.p), r = aimDeg * Math.PI / 180;
    cursor = { x: pv.x - viewCam.x + Math.cos(r) * CURSOR_R, y: pv.y - viewCam.y + Math.sin(r) * CURSOR_R };
  };
  s.aimDeg(aimDeg);
  placeCursor();
  const total = Math.round(sc.dur / STEP);
  for (let i = 0; i < total; i++) {
    let pressed = false;
    for (const e of ev) if (e.step === i) {
      if (e.op === 'aim') { aimDeg = e.arg; s.aimDeg(aimDeg); placeCursor(); }
      else if (e.op === 'select') s.select(e.arg);
      else if (e.op === 'hold') s.input.hold(e.arg);
      else if (e.op === 'release') s.input.release(e.arg);
      else if (e.op === 'tap') { s.input.tap(e.arg); if (e.arg === 'fire' || e.arg === 'sword') pressed = true; }
      if (e.op === 'hold' && e.arg === 'fire') pressed = true;
    }
    s.aimDeg(aimDeg);
    s.step(1);
    const p = s.p, c = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    steps.push({ t: i * STEP, cx: s.world.cam.x, cy: s.world.cam.y, px: c.x, py: c.y, pw: p.w, ph: p.h, vx: p.vx, vy: p.vy, W, H });
    // 60 Hz display frames: the renderer rounds the camera and the cursor stays put on screen;
    // the game resolves the mouse through the simulation camera of each step (js/main.js).
    if (i % 2 === 1 || pressed) {
      if (i % 2 === 1) viewCam = { x: Math.round(s.world.cam.x), y: Math.round(s.world.cam.y) };
      const pv = weaponPivot(p);
      const mx = s.world.cam.x + cursor.x - pv.x, my = s.world.cam.y + cursor.y - pv.y;
      const shadow = Math.atan2(my, mx) * 180 / Math.PI;
      let err = Math.abs(shadow - aimDeg) % 360;
      if (err > 180) err = 360 - err;
      if (i % 2 === 1) frames.push({ err, vx: viewCam.x, vy: viewCam.y });
      if (pressed) presses.push(err);
    }
  }
  return { steps, frames, presses, world: s.world, sim: s };
}

const pct = (arr, q) => {
  if (!arr.length) return 0;
  const a = [...arr].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const mean = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

// Edge margins for "near the edge": a quarter of the base view from either side.
export const EDGE_X = 64, EDGE_Y = 40;

export function metrics(runs) {
  const offX = [], offY = [], ahead = [], below = [], vel = [], acc = [], err = [], shot = [], slip = [];
  let near = 0, n = 0, dirChanges = 0, shimmer = 0, outside = 0, outOfBounds = 0;
  for (const r of runs) {
    const st = r.steps;
    let lastSign = 0, pvx = null;
    for (let i = 0; i < st.length; i++) {
      const s = st[i];
      const sx = s.px - s.cx, sy = s.py - s.cy;
      offX.push(Math.abs(sx - s.W / 2));
      offY.push(Math.abs(sy - s.H / 2));
      if (sx < EDGE_X || sx > s.W - EDGE_X || sy < EDGE_Y || sy > s.H - EDGE_Y) near++;
      if (sx - s.pw / 2 < 0 || sx + s.pw / 2 > s.W || sy - s.ph / 2 < 0 || sy + s.ph / 2 > s.H) outside++;
      n++;
      if (Math.abs(s.vx) > 100) ahead.push(s.vx > 0 ? s.W - sx : sx);
      if (s.vy > 250) below.push(s.H - sy);
      if (i > 0) {
        const vx = (s.cx - st[i - 1].cx) / STEP, vy = (s.cy - st[i - 1].cy) / STEP;
        vel.push(Math.hypot(vx, vy));
        if (pvx) acc.push(Math.hypot(vx - pvx.x, vy - pvx.y) / STEP);
        pvx = { x: vx, y: vy };
        if (Math.abs(vx) > 10) {
          const sg = Math.sign(vx);
          if (lastSign && sg !== lastSign) dirChanges++;
          lastSign = sg;
        }
      }
    }
    for (let i = 0; i < r.frames.length; i++) {
      err.push(r.frames[i].err);
      if (i > 0) slip.push(Math.hypot(r.frames[i].vx - r.frames[i - 1].vx, r.frames[i].vy - r.frames[i - 1].vy));
      // Rounded view stepping back and forth by a pixel within 3 frames = visible shimmer.
      if (i > 1) {
        const a = r.frames[i].vx - r.frames[i - 1].vx, b = r.frames[i - 1].vx - r.frames[i - 2].vx;
        if (a && b && Math.sign(a) !== Math.sign(b) && Math.abs(a) <= 1 && Math.abs(b) <= 1) shimmer++;
      }
    }
    shot.push(...r.presses);
    outOfBounds += r.outOfBounds || 0;
  }
  return {
    meanOffX: mean(offX), maxOffX: Math.max(...offX), meanOffY: mean(offY), maxOffY: Math.max(...offY),
    nearEdgePct: 100 * near / n, outsidePct: 100 * outside / n,
    aheadMean: mean(ahead), aheadMin: ahead.length ? Math.min(...ahead) : 0,
    belowMean: mean(below), belowMin: below.length ? Math.min(...below) : 0,
    velMean: mean(vel), velMax: Math.max(...vel), accP95: pct(acc, 0.95), accMax: Math.max(...acc),
    dirChanges, shimmer, slipMean: mean(slip), slipP95: pct(slip, 0.95),
    aimErrMean: mean(err), aimErrP95: pct(err, 0.95), shotErrMean: mean(shot), shotErrMax: shot.length ? Math.max(...shot) : 0,
  };
}

// Checks a sample against the level bounds (camera never shows outside the level).
export function inBounds(world, s) {
  const L = world.level;
  return s.cx >= -1e-6 && s.cy >= -1e-6 && s.cx <= L.width - s.W + 1e-6 && s.cy <= L.height - s.H + 1e-6;
}
