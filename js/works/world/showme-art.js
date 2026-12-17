// Pictures for the 1v1 picker: each target drawn by the game's own Works art hooks into a small
// trimmed canvas, cached once per session. Nothing here touches the simulation; when the canvas
// cannot read pixels (the Node test stubs) it returns null and the menu simply leaves the tile empty.
import { makeCanvas } from '../../core/art.js';
import { createEnemy, enemyKindDef } from '../../entities/enemy.js';
import { FOES, BOSSES, initActors } from '../art/actors.js';
import '../art/actors/index.js';
import * as B3 from '../b3/b3.js';
import { drawCustomFoe } from '../custom/art.js';
import { renderVesper } from '../art/actors/vesper.js';

const SIZE = 240, FLOOR = 200, CX = 120;
const thumbs = new Map();
let ready = false;

function ensureArt() {
  if (ready) return;
  ready = true;
  initActors();
  B3.init();
}

function foePicture(g, item) {
  const def = enemyKindDef(item.kind);
  if (!def) return false;
  const e = createEnemy({ kind: item.kind, x: CX, bottom: FLOOR });
  e.dir = 1;
  e.animT = 0.4;
  e.hurtT = 0;
  e.t = 0.2;
  // A fake ceiling just above the figure keeps hanging art (the Carrier's cable, the Spindle's
  // web, the Hanged's chain) short in its tile instead of stretching to a room top.
  const ceil = item.kind === 'wk_carrier' || item.kind === 'wk_hanged' ? FLOOR - 30 : FLOOR - 52;
  const level = { isSolidAt: (x, y) => y <= ceil, kindAt: () => 0, height: FLOOR + 40 };
  const world = { t: 0.7, level, player: { x: CX + 180, y: FLOOR - 120, w: 12, h: 16, grounded: true } };
  if (drawCustomFoe(g, e, item.kind, !!def.air)) return true;
  const hook = (B3.foes && B3.foes[item.kind]) || FOES[item.kind];
  if (hook) return !!hook(g, e, world, 0.7);
  if (def.render) { def.render(g, e, world); return true; }
  return false;
}

function counterweightPicture(g) {
  const A = { floorY: FLOOR, left: 0, right: SIZE, width: SIZE, kx: CX, ky: 92 };
  const st = {
    state: 'dormant', phase: 1, bx: 100, by: 112, wx: 158, wy: 150, home: { x: 108, y: 72 },
    flash: 0, open: false, hot: false, t: 0.2, A, target: 0, locked: false, sweepDir: 1,
  };
  return B3.drawBoss(g, { t: 0.6, player: null }, st, 0.6);
}

function bossPicture(g, item) {
  const A = { floorY: FLOOR, left: 0, right: SIZE, width: SIZE, kx: CX, ky: 70 };
  const world = { t: 0.6, player: { x: CX + 90, y: FLOOR - 80, w: 12, h: 16, grounded: true } };
  if (item.boss === 'counterweight') return counterweightPicture(g);
  if (item.boss === 'vesper') {
    renderVesper(g, world, {
      state: 'dormant', phase: 1, x: CX, y: 120, bank: 0, facing: 0, time: 0, t: 0, flash: 0,
    });
    return true;
  }
  if (item.boss === 'registrar' || item.boss === 'clerk') {
    const st = {
      name: item.boss, active: false, defeated: false, phase: 1, state: 'dormant', t: 0.2, open: false, flash: 0,
      cx: CX, cy: 92, ceilY: 18, A, levels: [], mark: null, safe: null, shots: 0, facesWithCurtain: false,
      windowDmg: 0, core: { x: CX - 17, y: 76, w: 34, h: 32 }, beamX: 0, beamDir: 1, tierKind: null,
    };
    return BOSSES[item.boss](g, world, st, 0.6);
  }
  const st = {
    name: item.boss, active: false, defeated: false, phase: 1, state: 'dormant', t: 0.2, bx: CX, face: 1,
    flash: 0, open: false, body: { x: CX - 16, y: FLOOR - 92, w: 32, h: 92 }, head: { x: CX - 14, y: FLOOR - 112, w: 28, h: 28 },
    waves: [], shock: 0, censer: 0, saw: null, lance: 0, seams: [], rec: null, echo: null, blotT: undefined, A, aim: null, mark: null,
  };
  const f = BOSSES[item.boss];
  return !!f && !!f(g, world, st, 0.6);
}

function trim(cv) {
  const g = cv.getContext('2d');
  if (!g || typeof g.getImageData !== 'function') return null;
  const w = cv.width, h = cv.height, im = g.getImageData(0, 0, w, h);
  if (!im || !im.data || im.data.length < w * h * 4) return null;
  const d = im.data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3]) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < x0 || y1 < y0) return null;
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1);
  x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1);
  const out = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
  const og = out.getContext('2d');
  if (!og || typeof og.drawImage !== 'function') return null;
  og.imageSmoothingEnabled = false;
  og.drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// A trimmed canvas of the target's picture, or null outside a real browser canvas.
export function showMeThumb(item) {
  if (!item || !item.key) return null;
  if (thumbs.has(item.key)) return thumbs.get(item.key);
  let pic = null;
  try {
    if (typeof document === 'undefined' || !document.createElement) { thumbs.set(item.key, null); return null; }
    const probe = makeCanvas(1, 1).getContext && makeCanvas(1, 1).getContext('2d');
    const pim = probe && typeof probe.getImageData === 'function' ? probe.getImageData(0, 0, 1, 1) : null;
    if (!pim || !pim.data || pim.data.length !== 4) { thumbs.set(item.key, null); return null; }
    ensureArt();
    const cv = makeCanvas(SIZE, SIZE);
    const g = cv.getContext && cv.getContext('2d');
    if (!g || typeof g.getImageData !== 'function') { thumbs.set(item.key, null); return null; }
    const ok = item.boss ? bossPicture(g, item) : foePicture(g, item);
    pic = ok ? trim(cv) : null;
  } catch {
    pic = null;
  }
  thumbs.set(item.key, pic);
  return pic;
}

export function forgetShowMeThumbs() { thumbs.clear(); }
