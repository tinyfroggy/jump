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

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const cast = await loadCast();
const sheets = allSheets(cast);
const registered = Object.values(cast.SHEETS);

test('art sheets: every actor file registers at least one sheet', () => {
  const dir = join(ROOT, 'js/works/art/actors');
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.js') && !['index.js', 'kit.js', 'kit2.js', 'warm.js', 'pose-clock.js'].includes(name)) files.push(`js/works/art/actors/${name}`);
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
  if (boxes.length) {
    let ratioW = 0, ratioH = 0, maxOver = { left: -Infinity, right: -Infinity, top: -Infinity, bottom: -Infinity };
    for (const f of r.frames) if (f.stats && f.stats.bbox) {
      ratioW = Math.max(ratioW, +(f.stats.bbox.w / boxes[0].w).toFixed(2));
      ratioH = Math.max(ratioH, +(f.stats.bbox.h / boxes[0].h).toFixed(2));
      for (const k of ['left', 'right', 'top', 'bottom']) maxOver[k] = Math.max(maxOver[k], f.stats.bodyOverflow[k]);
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
        assert.ok(m.hit.overflow[side] <= base.hit.overflow[side], `${id}: ${side} overflow ${m.hit.overflow[side]} > baseline ${base.hit.overflow[side]}`);
      }
    }
  }
});
