// Row 204 / R-ANIM-19: ceiling tethers are never hittable (owner decision 2026-12-17). Every
// tether pixel that lands on a transparent sheet cell must stay outside every hurt rectangle;
// the fit masks the tether footprints out of the sheet hurt fit for every frame, and the real
// rooms plus every frame of the affected sheets are checked here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast, allArtSheets } from '../../tools/works/art/cast.mjs';
import { sheetHurtBoxes, hurtBoxes, shapeParts } from '../../js/entities/hitboxes.js';
import { tetherMask } from '../../tools/works/art/tether-masks.mjs';
import {
  livePartsOf, spindleWebParts, counterweightTendonParts, clerkChainParts,
} from '../../js/entities/live-parts.js';
import { worksSim, works, REAL_ROOMS } from '../support/works-kit.mjs';

const cast = await loadCast();
const sheets = allArtSheets(cast);

const TETHER_SHEETS = ['wk_spindle', 'counterweight-body', 'counterweight-weight', 'clerk', 'registrar', 'wk_carrier', 'wk_hanged'];
const pixHit = (rects, x, y) => rects.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

test('tether mask: no hurt rect covers a masked transparent tether cell on every frame of every tether sheet (R-ANIM-19)', () => {
  let checkedFrames = 0, checkedForbidden = 0, expectedFrames = 0;
  for (const id of TETHER_SHEETS) {
    const sh = sheets[id];
    assert.ok(sh, `${id} sheet exists`);
    for (const [state, count] of Object.entries(sh.states)) {
      expectedFrames += count;
      for (let i = 0; i < count; i++) {
        const cv = sh.frame(state, i);
        const W = cv.width, H = cv.height;
        const mask = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cv.data[(y * W + x) * 4 + 3]) mask[y * W + x] = 1;
        const tm = tetherMask(id, state, W, H);
        const rects = sheetHurtBoxes(id, state, i);
        if (tm) {
          let forbidden = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!tm[y * W + x] || mask[y * W + x]) continue;
            forbidden++;
            assert.ok(!pixHit(rects, x, y), `${id}.${state}[${i}]: hurt rect covers transparent tether cell ${x},${y}`);
          }
          checkedForbidden += forbidden;
        }
        checkedFrames++;
      }
    }
  }
  assert.equal(checkedFrames, expectedFrames, `checked every tether sheet frame (${checkedFrames}/${expectedFrames})`);
  assert.ok(checkedForbidden > 0, `checked real forbidden tether slack cells (${checkedForbidden})`);
});

// Independent geometry checks (the test builds the world offsets from the live tether functions
// itself, not from tether-masks.mjs) for every frame of the four sheet families whose slack had
// tether pixels beside the body in the audit: Spindle silk, Counterweight weight + body tendon,
// Clerk chains.
function offsetsFrom(parts, cx = 0, cy = 0, set = new Set()) {
  for (const part of parts) for (const op of part.ops) {
    for (let y = Math.round(op.y) - cy; y < Math.round(op.y) - cy + op.h; y++) {
      for (let x = Math.round(op.x) - cx; x < Math.round(op.x) - cx + op.w; x++) set.add(x + ',' + y);
    }
  }
  return set;
}
function checkFrames(sheetId, offsetSet, tx, ty, onlyStates = null) {
  const offsets = [...offsetSet].map(k => k.split(',').map(Number));
  const sh = sheets[sheetId];
  let checked = 0, uncovered = 0;
  for (const [state, count] of Object.entries(sh.states)) {
    if (onlyStates && !onlyStates.includes(state)) continue;
    for (let i = 0; i < count; i++) {
      const cv = sh.frame(state, i);
      const W = cv.width, H = cv.height;
      const opaque = (x, y) => cv.data[(y * W + x) * 4 + 3] > 0;
      const rects = sheetHurtBoxes(sheetId, state, i);
      for (const [dx, dy] of offsets) {
        const x = dx + tx, y = dy + ty;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        if (opaque(x, y)) continue;
        uncovered++;
        assert.ok(!pixHit(rects, x, y), `${sheetId}.${state}[${i}]: tether pixel at sheet ${x},${y} is inside a hurt rect`);
      }
      checked++;
    }
  }
  assert.ok(checked > 0 && uncovered > 0, `${sheetId}: checked ${checked} frames and ${uncovered} tether-only cells`);
}

test('every frame: real tether geometry never lands inside a hurt rect on transparent sheet cells (R-ANIM-19)', () => {
  // Spindle silk: body centre at (0, 300), sweep lag / spent sway / ceiling heights.
  {
    const offsets = new Set();
    const vxs = [-200, -120, -60, 0, 60, 120, 200];
    for (const top of [-220, -140, -90, -60, -40, -26]) {
      const world = { level: { isSolidAt: (x, y) => y <= 300 + top } };
      for (const vx of vxs) for (const animT of [0, 0.2, 0.4, 0.6, 0.8]) {
        const e = { x: -12, y: 284, w: 24, h: 32, vx, animT };
        offsetsFrom(spindleWebParts(e, world, 'watch', false), 0, 300, offsets);
        offsetsFrom(spindleWebParts(e, world, 'spent', false), 0, 300, offsets);
      }
    }
    checkFrames('wk_spindle', offsets, 48, 44);
  }
  // Counterweight tendon/weight line: real B6 geometry plus a sweep of ceiling-anchor offsets.
  {
    const weightOff = new Set(), bodyOff = new Set();
    const homes = [[-64, -34], [-72, -42], [-56, -26], [-128, -50], [-32, -80], [0, 0], [0, -60], [64, -60], [96, -96], [-96, -96]];
    for (const [dx, dy] of homes) {
      const stW = { state: 'rest', home: { x: dx, y: dy }, bx: 0, by: 0, wx: 0, wy: 0 };
      offsetsFrom(counterweightTendonParts(stW, 'weight'), 0, 0, weightOff);
      const stB = { state: 'rest', home: { x: dx, y: dy }, bx: 0, by: 0, wx: 0, wy: 0 };
      offsetsFrom(counterweightTendonParts(stB, 'body'), 0, 0, bodyOff);
    }
    checkFrames('counterweight-weight', weightOff, 22, 16);
    checkFrames('counterweight-body', bodyOff, 18, 21);
  }
  // Clerk chains: every phase frame, C9-like ceiling plus nearer/farther ceiling values.
  {
    const A = { floorY: 400, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    const offs = new Set();
    for (const top of [-300, -220, -120, -60, -44]) for (const phase of [1, 2, 3]) {
      const st = { name: 'clerk', A, cx: 0, cy: 0, ceilY: top, phase, state: 'rest', active: true, t: 0, flash: 0, open: false, windowDmg: 0 };
      offsetsFrom(clerkChainParts(st, 0.3), 0, 0, offs);
    }
    checkFrames('clerk', offs, 50, 50, ['phase1', 'phase2', 'phase3']);
  }
});

test('real rooms: every live tether pixel not covered by sheet body art is outside every hurt rect (R-ANIM-19)', () => {
  const bodyPixels = (e, world) => {
    const set = new Set();
    for (const p of shapeParts(e, world)) {
      if (!p || !p.sheet) continue;
      const sh = sheets[p.sheet];
      if (!sh) continue;
      const cv = sh.frame(p.state, p.frame);
      if (!cv || !cv.data) continue;
      const s = p.scale || 1;
      for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
        if (!cv.data[(y * cv.width + x) * 4 + 3]) continue;
        const wx = p.flip ? p.ax - (x + 1 - p.ox) * s : p.ax + (x - p.ox) * s;
        const wy = p.ay + (y - p.oy) * s;
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) set.add(`${wx + dx},${wy + dy}`);
      }
    }
    return set;
  };
  const kinds = new Set(['wk_carrier', 'wk_hanged', 'wk_spindle', 'cw_body', 'cw_weight', 'reg_core']);
  let entities = 0, tetherPixels = 0, outsideBody = 0;
  for (const id of REAL_ROOMS) {
    let s;
    try { s = worksSim(id); } catch { continue; }
    try {
      const w = s.world;
      for (const e of w.enemies) {
        if (!kinds.has(e.kind)) continue;
        entities++;
        const parts = livePartsOf(e.kind, e, w, { still: false, reduceFlashes: false }) || [];
        const body = bodyPixels(e, w);
        const boxes = hurtBoxes(e, w);
        assert.ok(boxes.length > 0, `${id} ${e.kind}: the creature body stays hittable`);
        for (const p of parts) for (const op of p.ops) {
          for (let y = op.y; y < op.y + (op.h || 1); y++) for (let x = op.x; x < op.x + (op.w || 1); x++) {
            tetherPixels++;
            if (body.has(`${x},${y}`)) continue;
            outsideBody++;
            assert.ok(!pixHit(boxes, x, y), `${id} ${e.kind}: tether pixel ${x},${y} is inside a hurt rect`);
          }
        }
      }
    } finally { try { works.leaveWorks(s.world); } catch {} }
  }
  assert.ok(entities >= 12, `scanned tether entities in the real rooms (${entities})`);
  assert.ok(tetherPixels > 0 && outsideBody > 0, `checked tether pixels outside body art (${outsideBody}/${tetherPixels})`);
});
