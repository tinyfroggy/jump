// The cast's sheets: every actor file and every FOES/BOSSES hook is registered in SHEETS, every
// frame bakes, and the art metrics (ink, dark outline, edge clipping, palette, feet drift,
// sprite-vs-hitbox size) stay within the recorded current baseline. Wave 2 tightens the baseline
// numbers in tests/support/art-cast-baseline.mjs toward zero; this test fails on any regression.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCast, allSheets, sheetFile, sheetBoxes } from '../../tools/works/art/cast.mjs';
import { lintSheet } from '../../tools/works/art/lint.mjs';
import { BASELINE } from '../support/art-cast-baseline.mjs';
import { sheetHurtBoxes } from '../../js/entities/hitboxes.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const cast = await loadCast();
const sheets = { ...allSheets(cast), ...cast.b3Sheets };
const registered = Object.values(cast.SHEETS);

test('art sheets: every actor file registers at least one sheet', () => {
  const dir = join(ROOT, 'js/works/art/actors');
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.js') && !['index.js', 'kit.js', 'kit2.js', 'warm.js', 'pose-clock.js', 'boss-pose.js'].includes(name)) files.push(`js/works/art/actors/${name}`);
  }
  for (const name of fs.readdirSync(join(dir, 'claude'))) {
    if (name.endsWith('.js')) files.push(`js/works/art/actors/claude/${name}`);
  }
  assert.ok(files.length > 0);
  const covered = new Set(registered.map(sheetFile));
  const missing = files.filter(f => !covered.has(f));
  assert.deepEqual(missing, [], 'actor modules without a sheet() registration');
});

test('art sheets: every FOES and BOSSES art hook has a sheet, and every sheet loads its frames', () => {
  for (const hook of Object.keys(cast.FOES)) {
    assert.ok(registered.some(s => s.group === 'foe' && s.hook === hook), `FOES.${hook} has no registered sheet`);
  }
  for (const hook of Object.keys(cast.BOSSES)) {
    assert.ok(registered.some(s => s.group === 'boss' && s.hook === hook), `BOSSES.${hook} has no registered sheet`);
  }
  for (const [id, sh] of Object.entries(sheets)) {
    const states = Object.keys(sh.states);
    assert.ok(states.length > 0, `${id}: has at least one state`);
    for (const [state, n] of Object.entries(sh.states)) {
      assert.ok(Number.isInteger(n) && n > 0, `${id}.${state}: frame count ${n}`);
      for (let i = 0; i < n; i++) {
        const cv = sh.frame(state, i);
        assert.ok(cv && cv.width > 0 && cv.height > 0 && cv.data && cv.data.length === cv.width * cv.height * 4,
          `${id}.${state}[${i}] bakes a non-empty frame`);
      }
    }
  }
});

// Measure one sheet against the baseline in the same units as tests/support/art-cast-baseline.mjs.
function metrics(id, sh) {
  const r = lintSheet(sh, { file: sheetFile(sh), cast });
  assert.equal(r.counts.error, 0, `${id}: no lint errors`);
  const rules = {};
  for (const f of r.frames) for (const p of f.problems) rules[p.rule] = (rules[p.rule] || 0) + 1;
  let maxColours = 0, maxSemi = 0, maxNonInk = 0, maxBright = 0, edgeFrames = 0, groundDrift = 0;
  for (const f of r.frames) {
    if (!f.stats) continue;
    maxColours = Math.max(maxColours, f.stats.colours.size);
    maxSemi = Math.max(maxSemi, f.stats.semi);
    maxNonInk = Math.max(maxNonInk, f.stats.outline - f.stats.outlineInk);
    maxBright = Math.max(maxBright, f.stats.outline - f.stats.outlineDark);
    if (f.stats.edges.top || f.stats.edges.left || f.stats.edges.right) edgeFrames++;
  }
  for (const g of Object.values(r.ground)) groundDrift = Math.max(groundDrift, g.drift);
  const boxes = sheetBoxes(cast, sh);
  let hit = null;
  if (boxes.length && ['foe', 'boss', 'hero'].includes(sh.group)) {
    let ratioW = 0, ratioH = 0, maxOver = { left: -Infinity, right: -Infinity, top: -Infinity, bottom: -Infinity };
    for (const f of r.frames) if (f.stats && f.stats.bbox) {
      const rects = sheetHurtBoxes(id, f.state, f.i);
      assert.ok(rects.length > 0, `${id}.${f.state}[${f.i}]: a hurtbox shape`);
      const x0 = Math.min(...rects.map(b => b.x)), y0 = Math.min(...rects.map(b => b.y));
      const x1 = Math.max(...rects.map(b => b.x + b.w)), y1 = Math.max(...rects.map(b => b.y + b.h));
      const hurt = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, bb = f.stats.bbox;
      ratioW = Math.max(ratioW, +(bb.w / hurt.w).toFixed(2));
      ratioH = Math.max(ratioH, +(bb.h / hurt.h).toFixed(2));
      maxOver.left = Math.max(maxOver.left, hurt.x - bb.x);
      maxOver.right = Math.max(maxOver.right, (bb.x + bb.w) - (hurt.x + hurt.w));
      maxOver.top = Math.max(maxOver.top, hurt.y - bb.y);
      maxOver.bottom = Math.max(maxOver.bottom, (bb.y + bb.h) - (hurt.y + hurt.h));
    }
    hit = { ratioW, ratioH, overflow: maxOver };
  }
  return { rules, maxColours, maxSemi, maxNonInk, maxBright, edgeFrames, groundDrift, hit };
}

test('art sheets: the cast matches its recorded art baseline and never drifts backwards', () => {
  for (const [id, sh] of Object.entries(sheets)) {
    const base = BASELINE[id];
    assert.ok(base, `${id}: add its current metrics to tests/support/art-cast-baseline.mjs`);
    const m = metrics(id, sh);
    assert.deepEqual(Object.keys(m.rules).every(k => Object.hasOwn(base.rules, k)), true,
      `${id}: new lint rule fired (${Object.keys(m.rules).filter(k => !Object.hasOwn(base.rules, k)).join(', ')})`);
    for (const [rule, n] of Object.entries(m.rules)) {
      assert.ok(n <= (base.rules[rule] || 0), `${id}: ${rule} frames ${n} > baseline ${base.rules[rule] || 0}`);
    }
    for (const k of ['maxColours', 'maxSemi', 'maxNonInk', 'maxBright', 'edgeFrames', 'groundDrift']) {
      assert.ok(m[k] <= base[k], `${id}: ${k} ${m[k]} > baseline ${base[k]}`);
    }
    if (['foe', 'boss', 'hero'].includes(sh.group)) {
      assert.ok(sheetBoxes(cast, sh).length > 0, `${id}: a body box from the sim`);
      assert.ok(base.hit && m.hit, `${id}: baseline has hitbox metrics`);
      assert.ok(m.hit.ratioW <= base.hit.ratioW, `${id}: sprite/body width ratio ${m.hit.ratioW} > baseline ${base.hit.ratioW}`);
      assert.ok(m.hit.ratioH <= base.hit.ratioH, `${id}: sprite/body height ratio ${m.hit.ratioH} > baseline ${base.hit.ratioH}`);
      for (const side of ['left', 'right', 'top', 'bottom']) {
        assert.ok(Math.abs(m.hit.overflow[side]) <= Math.abs(base.hit.overflow[side]), `${id}: ${side} overflow ${m.hit.overflow[side]} > baseline ${base.hit.overflow[side]}`);
      }
    }
  }
});


// The shared hurtbox cover: every body frame's hurt rectangles cover the visible body and do
// not cover transparent space (R-ART-ACTORS-14, owner's rule). Every rectangle is at most 10%
// transparent cells (the fit uses a 97% opaque density), every opaque pixel at least 2 px from
// transparency (its 3x3 neighbourhood fully opaque) is covered, the frame's hurtbox union has
// at most 10% transparent cells, and most opaque pixels stay covered. Shapes hug the visible
// silhouette (wings, limbs, weapons included), not one enlarged box over empty space.
test('art sheets: every body frame hurtbox hugs the visible pixels and stays opaque-only (R-ART-ACTORS-14)', () => {
  for (const [id, sh] of Object.entries(sheets)) {
    if (!['foe', 'boss', 'hero'].includes(sh.group)) continue;
    for (const [state, count] of Object.entries(sh.states)) {
      for (let i = 0; i < count; i++) {
        const cv = sh.frame(state, i);
        const rects = sheetHurtBoxes(id, state, i);
        // The hero keeps its opaque-only fit (max 16 parts); foes/bosses use the denser cover
        // which needs more small rectangles to keep every rectangle <=10% transparent.
        const maxRects = id === 'hero' || id === 'hero-armed' ? 16 : 80;
        assert.ok(rects.length > 0 && rects.length <= maxRects, `${id}.${state}[${i}]: 1..${maxRects} hurt rectangles (got ${rects.length})`);
        const W = cv.width, H = cv.height;
        for (const r of rects) {
          assert.ok(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h), `${id}.${state}[${i}]: integer hurt rect`);
          assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, `${id}.${state}[${i}]: hurt rect inside the frame`);
        }
        let opaque = 0, covered = 0, inside = 0;
        const mask = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const at = y * W + x;
          mask[at] = cv.data[at * 4 + 3] ? 1 : 0;
          if (mask[at]) opaque++;
        }
        const inRect = (x, y) => rects.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
        for (const r of rects) {
          let rectArea = 0, rectOp = 0;
          for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
            rectArea++;
            if (mask[y * W + x]) rectOp++;
          }
          const rectTp = (rectArea - rectOp) / rectArea;
          assert.ok(rectTp <= 0.10 + 1e-9, `${id}.${state}[${i}]: rect ${JSON.stringify(r)} has ${(rectTp * 100).toFixed(1)}% transparent cells (max 10%)`);
        }
        let area = 0, interior = 0, interiorCovered = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const insideRect = inRect(x, y);
          if (insideRect) { area++; if (mask[y * W + x]) inside++; }
          if (mask[y * W + x] && insideRect) covered++;
          if (!mask[y * W + x]) continue;
          // Interior: the opaque pixel and all eight neighbours are drawn (>=2 px from transparency).
          let int = x > 0 && y > 0 && x < W - 1 && y < H - 1;
          for (let dy = -1; dy <= 1 && int; dy++) for (let dx = -1; dx <= 1; dx++) if (!mask[(y + dy) * W + (x + dx)]) { int = false; break; }
          if (!int) continue;
          interior++;
          if (insideRect) interiorCovered++;
        }
        const coverage = covered / opaque, transparency = (area - inside) / area;
        assert.ok(coverage >= 0.88, `${id}.${state}[${i}]: hurtbox covers ${(coverage * 100).toFixed(1)}% of opaque pixels (min 88%)`);
        assert.ok(transparency <= 0.10 + 1e-9, `${id}.${state}[${i}]: hurtbox has ${(transparency * 100).toFixed(1)}% transparent cells inside (max 10%)`);
        assert.equal(interiorCovered, interior, `${id}.${state}[${i}]: every opaque pixel >=2 px from transparency is covered (${interiorCovered}/${interior})`);
      }
    }
  }
});
