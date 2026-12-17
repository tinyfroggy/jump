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
import { sheetHurtBoxes, sheetDenseHurtBoxes, sheetAttackBoxes, clipAttackRects } from '../../js/entities/hitboxes.js';
import { MAX_RECTS, MAX_HERO_RECTS, MAX_TRANSPARENT } from '../../tools/works/art/fit-hitboxes.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const cast = await loadCast();
const sheets = { ...allSheets(cast), ...cast.b3Sheets };
const registered = Object.values(cast.SHEETS);

test('art sheets: every actor file registers at least one sheet', () => {
  const dir = join(ROOT, 'js/works/art/actors');
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.js') && !['index.js', 'kit.js', 'kit2.js', 'warm.js', 'pose-clock.js', 'boss-pose.js', 'crucible-effects.js'].includes(name)) files.push(`js/works/art/actors/${name}`);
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
// not cover transparent space (R-ART-ACTORS-14, R-GAMEPLAY-8, owner's rule). Every rectangle is
// at most 3% transparent cells (the fit's MAX_TRANSPARENT / 97% opaque density, the same limit
// the tool enforces), every opaque pixel at least 2 px from transparency (its 3x3 neighbourhood
// fully opaque) is covered, every opaque pixel of every foe/boss frame is covered (100% cover;
// R-GAMEPLAY-8), the frame's hurtbox union stays tight, and the rect count stays within the
// tool's MAX_RECTS bound. Shapes hug the silhouette (wings, limbs, weapons included), not one
// enlarged box over empty space. The hero keeps its opaque-only >=2 px fit from R-GAMEPLAY-4/5
// (1 px slivers collapse under its uniform 0.5 px inset), so its coverage floor is unchanged.
test('art sheets: every body frame hurtbox hugs the visible pixels and stays opaque-only (R-ART-ACTORS-14, R-GAMEPLAY-8)', () => {
  for (const [id, sh] of Object.entries(sheets)) {
    if (!['foe', 'boss', 'hero'].includes(sh.group)) continue;
    for (const [state, count] of Object.entries(sh.states)) {
      for (let i = 0; i < count; i++) {
        const cv = sh.frame(state, i);
        const rects = sheetHurtBoxes(id, state, i);
        // The hero keeps its opaque-only fit (rect bound MAX_HERO_RECTS, raised in round 6 so
        // every opaque 2x2 body part is covered); foes/bosses use the tool's complete dense cover
        // (rect bound = the tool's MAX_RECTS, transparent ceiling = 3%).
        const heroSheet = id === 'hero' || id === 'hero-armed';
        const maxRects = heroSheet ? MAX_HERO_RECTS : MAX_RECTS;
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
          assert.ok(rectTp <= MAX_TRANSPARENT + 1e-9, `${id}.${state}[${i}]: rect ${JSON.stringify(r)} has ${(rectTp * 100).toFixed(1)}% transparent cells (max ${(MAX_TRANSPARENT * 100).toFixed(0)}%)`);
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
        if (heroSheet) {
          // Every opaque pixel that belongs to an opaque 2x2 body block (hands, hair, hilt,
          // cape, feet; not a single-pixel ink protrusion) is covered; the uniform 0.5 px inset
          // trims the rest. The overall floor stays well above the old 88%.
          assert.ok(coverage >= 0.90, `${id}.${state}[${i}]: hurtbox covers ${(coverage * 100).toFixed(2)}% of opaque pixels (min 90%)`);
          let bodyPx = 0, bodyCovered = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!mask[y * W + x]) continue;
            let in2 = false;
            for (let dy = -1; dy <= 0 && !in2; dy++) for (let dx = -1; dx <= 0; dx++) {
              const ax = x + dx, ay = y + dy;
              if (ax < 0 || ay < 0 || ax + 1 >= W || ay + 1 >= H) continue;
              if (mask[ay * W + ax] && mask[ay * W + ax + 1] && mask[(ay + 1) * W + ax] && mask[(ay + 1) * W + ax + 1]) { in2 = true; break; }
            }
            if (!in2) continue;
            bodyPx++;
            if (inRect(x, y)) bodyCovered++;
          }
          assert.equal(bodyCovered, bodyPx, `${id}.${state}[${i}]: covers every opaque pixel in an opaque 2x2 body block (${bodyCovered}/${bodyPx})`);
        } else {
          // R-GAMEPLAY-8: every visible (opaque) pixel of every built-in foe/boss frame is covered.
          assert.equal(covered, opaque, `${id}.${state}[${i}]: hurtbox covers every opaque pixel (${covered}/${opaque})`);
        }
        assert.ok(transparency <= 0.10 + 1e-9, `${id}.${state}[${i}]: hurtbox has ${(transparency * 100).toFixed(1)}% transparent cells inside (max 10%)`);
        assert.equal(interiorCovered, interior, `${id}.${state}[${i}]: every opaque pixel >=2 px from transparency is covered (${interiorCovered}/${interior})`);
      }
    }
  }
});


// R-GAMEPLAY-8 / row 158: attack boxes are derived from the ROUND-3 DENSE PREFIX of the hurt
// shapes only (never the completion rects that bring the hurt cover to 100%), clipped by the
// attack rules as before. Every attack rect must stay on drawn pixels, be at most 3% transparent,
// be contained in the hurt union, and cover exactly the opaque pixels the dense-prefix attack
// shapes covered (no larger area). This fails if sheetAttackBoxes ever uses the completion rects.
test('art sheets: enemy attack boxes use the dense prefix only and stay on drawn pixels (R-GAMEPLAY-8)', () => {
  let attackFrames = 0, attackRects = 0, atkArea = 0, atkOpaque = 0, missingCompletion = 0;
  for (const [id, sh] of Object.entries(sheets)) {
    if (!['foe', 'boss'].includes(sh.group)) continue;
    for (const [state, count] of Object.entries(sh.states)) {
      for (let i = 0; i < count; i++) {
        const atk = sheetAttackBoxes(id, state, i);
        const denseRaw = clipAttackRects(id, state, sheetDenseHurtBoxes(id, state, i));
        if (!atk.length) {
          assert.equal(denseRaw.length, 0, `${id}.${state}[${i}]: no attack boxes when the dense attack rules give none`);
          continue;
        }
        assert.ok(denseRaw.length > 0, `${id}.${state}[${i}]: attack boxes exist only when the dense prefix attacks`);
        const cv = sh.frame(state, i), W = cv.width, H = cv.height;
        const opaque = (x, y) => !!cv.data[(y * W + x) * 4 + 3];
        const hurt = sheetHurtBoxes(id, state, i);
        const hurtCov = new Uint8Array(W * H);
        for (const r of hurt) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) hurtCov[y * W + x] = 1;
        const rawCov = new Uint8Array(W * H), atkCov = new Uint8Array(W * H);
        for (const r of denseRaw) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) rawCov[y * W + x] = 1;
        attackFrames++;
        for (const r of atk) {
          attackRects++;
          assert.ok(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h), `${id}.${state}[${i}]: integer attack rect`);
          assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, `${id}.${state}[${i}]: attack rect inside the frame ${JSON.stringify(r)}`);
          let op = 0, area = 0;
          for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
            area++;
            if (opaque(x, y)) op++;
            assert.ok(hurtCov[y * W + x], `${id}.${state}[${i}]: attack cell (${x},${y}) lies outside the hurt shape`);
            atkCov[y * W + x] = 1;
          }
          assert.ok(op > 0, `${id}.${state}[${i}]: attack rect ${JSON.stringify(r)} is on transparent pixels only`);
          const tp = (area - op) / area;
          assert.ok(tp <= MAX_TRANSPARENT + 1e-9, `${id}.${state}[${i}]: attack rect ${JSON.stringify(r)} has ${(tp * 100).toFixed(1)}% transparent cells (max ${(MAX_TRANSPARENT * 100).toFixed(0)}%)`);
          assert.equal(op, area, `${id}.${state}[${i}]: attack rect ${JSON.stringify(r)} covers drawn pixels only (${op}/${area} opaque)`);
          atkArea += area; atkOpaque += op;
        }
        // Opaque pixels covered by the attack boxes must equal the opaque pixels the clipped
        // dense prefix covered (if the completion rects were used, extra opaque pixels appear).
        let rawOpaque = 0, atkOpaquePx = 0, overlapOpaque = 0, rawArea = 0, atkAreaPx = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const k = y * W + x;
          if (rawCov[k]) { rawArea++; if (opaque(x, y)) rawOpaque++; }
          if (atkCov[k]) { atkAreaPx++; if (opaque(x, y)) atkOpaquePx++; }
          if (rawCov[k] && atkCov[k] && opaque(x, y)) overlapOpaque++;
        }
        assert.equal(atkOpaquePx, rawOpaque, `${id}.${state}[${i}]: attack boxes cover the same opaque pixels as the clipped dense prefix (${atkOpaquePx} vs ${rawOpaque}); completion rects must not be used`);
        assert.equal(overlapOpaque, rawOpaque, `${id}.${state}[${i}]: attack opaque pixels lie inside the clipped dense prefix`);
        assert.ok(atkAreaPx <= rawArea, `${id}.${state}[${i}]: attack union area ${atkAreaPx} is no larger than the clipped dense prefix area ${rawArea}`);
        // Count frames where the attack boxes deliberately miss opaque pixels the completion
        // rects added (proves attack boxes are not the full hurt cover).
        let hurtOpaque = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (opaque(x, y) && hurtCov[y * W + x]) hurtOpaque++;
        if (atkOpaquePx < hurtOpaque) missingCompletion++;
      }
    }
  }
  assert.ok(attackFrames > 0 && attackRects > 0, 'the cast has attack shapes');
  assert.ok(missingCompletion > 0, 'attack boxes exclude completion-only opaque pixels (dense prefix only)');
  assert.ok((atkArea - atkOpaque) / atkArea <= MAX_TRANSPARENT + 1e-9, `attack boxes overall ${(((atkArea - atkOpaque) / atkArea) * 100).toFixed(2)}% transparent (max ${(MAX_TRANSPARENT * 100).toFixed(0)}%)`);
});
