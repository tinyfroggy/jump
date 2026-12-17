// The hitbox fitter (R-ART-ACTORS-14, R-GAMEPLAY-8, owner's rule: hurt rects are the visible
// body, not transparent area). Property tests over generated sprites and fragmented masks: every
// fitted rectangle is at most 3% transparent cells, every opaque pixel is covered (100% cover),
// the four silhouette extremes are touched, the output is deterministic, and the rect limit is
// never exceeded silently (R-DEVX-14: named FitLimitError instead of a partial or over-limit
// cover). These are the same rules tests/editor/art-sheets.test.mjs checks on the generated
// SHAPE_DATA of every real sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitDenseRects, FitLimitError, MAX_RECTS, MAX_TRANSPARENT } from '../../tools/works/art/fit-hitboxes.mjs';

function checkMask(mask, W, H, label, rects = fitDenseRects(mask, W, H)) {
  assert.ok(rects.length > 0, `${label}: non-empty cover`);
  assert.ok(rects.length <= MAX_RECTS, `${label}: ${rects.length} rects <= tool MAX_RECTS ${MAX_RECTS}`);
  const cov = new Uint8Array(W * H);
  let area = 0, inside = 0;
  for (const r of rects) {
    assert.ok(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h), `${label}: integer rect`);
    assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, `${label}: rect inside frame`);
    let rectArea = 0, rectOp = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const k = y * W + x;
      rectArea++;
      if (mask[k]) rectOp++;
      if (!cov[k]) { cov[k] = 1; area++; if (mask[k]) inside++; }
    }
    const tp = (rectArea - rectOp) / rectArea;
    assert.ok(tp <= MAX_TRANSPARENT + 1e-9, `${label}: rect ${JSON.stringify(r)} has ${(tp * 100).toFixed(1)}% transparent cells (max ${(MAX_TRANSPARENT * 100).toFixed(0)}%)`);
  }
  let opaque = 0, covered = 0, interior = 0, interiorCovered = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x;
    if (!mask[k]) continue;
    opaque++;
    if (cov[k]) covered++;
    let int = x > 0 && y > 0 && x < W - 1 && y < H - 1;
    for (let dy = -1; dy <= 1 && int; dy++) for (let dx = -1; dx <= 1; dx++) if (!mask[(y + dy) * W + (x + dx)]) { int = false; break; }
    if (!int) continue;
    interior++;
    if (cov[k]) interiorCovered++;
  }
  assert.equal(interiorCovered, interior, `${label}: every opaque pixel >=2 px from transparency is covered (${interiorCovered}/${interior})`);
  assert.equal(covered, opaque, `${label}: every opaque pixel is covered (${covered}/${opaque})`);
  const frameTp = area ? (area - inside) / area : 0;
  assert.ok(frameTp <= 0.10 + 1e-9, `${label}: frame union has ${(frameTp * 100).toFixed(1)}% transparent cells (max 10%)`);
  return { rects, cov, opaque };
}

test('fitDenseRects: generated silhouettes stay dense, cover every opaque pixel and touch the extremes (R-ART-ACTORS-14, R-GAMEPLAY-8)', () => {
  let seed = 0x51ed7b2;
  const rnd = () => {
    seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  function silhouette(W, H) {
    const mask = new Uint8Array(W * H);
    const blobs = 1 + Math.floor(rnd() * 3);
    for (let b = 0; b < blobs; b++) {
      const cx = W * (0.2 + rnd() * 0.6), cy = H * (0.2 + rnd() * 0.6);
      const rx = 1 + rnd() * W * 0.35, ry = 1 + rnd() * H * 0.35;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) mask[y * W + x] = 1;
      }
    }
    // Carve a few transparent holes (non-convex body) and add a thin tendril (1 px outline pixels).
    const holes = Math.floor(rnd() * 4);
    for (let n = 0; n < holes; n++) {
      const hx = 1 + Math.floor(rnd() * (W - 2)), hy = 1 + Math.floor(rnd() * (H - 2));
      const hw = 1 + Math.floor(rnd() * 3), hh = 1 + Math.floor(rnd() * 3);
      for (let y = hy; y < Math.min(H - 1, hy + hh); y++) for (let x = hx; x < Math.min(W - 1, hx + hw); x++) mask[y * W + x] = 0;
    }
    const ty = 1 + Math.floor(rnd() * (H - 2));
    for (let x = 0; x < Math.min(W, 2 + Math.floor(rnd() * 5)); x++) mask[ty * W + x] = 1;
    return mask;
  }
  for (const [W, H] of [[16, 14], [24, 20], [32, 28]]) {
    for (let n = 0; n < 6; n++) {
      const mask = silhouette(W, H);
      const label = `${W}x${H} #${n}`;
      const { rects } = checkMask(mask, W, H, label);
      let minX = W, maxX = -1, minY = H, maxY = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      let loX = W, hiX = -1, loY = H, hiY = -1;
      for (const r of rects) {
        if (r.x < loX) loX = r.x; if (r.x + r.w - 1 > hiX) hiX = r.x + r.w - 1;
        if (r.y < loY) loY = r.y; if (r.y + r.h - 1 > hiY) hiY = r.y + r.h - 1;
      }
      assert.ok(loX <= minX && hiX >= maxX && loY <= minY && hiY >= maxY, `${label}: cover touches all four silhouette extremes`);
      assert.deepEqual(rects, fitDenseRects(mask, W, H), `${label}: deterministic`);
    }
  }
});

test('fitDenseRects: fragmented masks get a complete cover and the rect limit is never exceeded silently (R-DEVX-14, R-GAMEPLAY-8)', () => {
  // The reaudit4-devx counterexamples: an 8x23 checker (no dense rect >1 cell) and a 60x60
  // 4x4-block pattern with 1 px gaps (old fallback emitted 336 rects / 25% coverage).
  const checker = new Uint8Array(8 * 23);
  for (let y = 0; y < 23; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2 === 0) checker[y * 8 + x] = 1;
  const cr = fitDenseRects(checker, 8, 23);
  checkMask(checker, 8, 23, 'checker 8x23', cr);
  assert.equal(cr.length, 92, 'checker 8x23 needs one 1x1 rect per opaque pixel');
  // An explicit cap that cannot complete the cover throws a named error and never exceeds the
  // cap or returns a partial cover.
  assert.throws(() => fitDenseRects(checker, 8, 23, 91), err => {
    assert.ok(err instanceof FitLimitError, 'named FitLimitError');
    assert.equal(err.name, 'FitLimitError');
    assert.equal(err.maxRects, 91);
    assert.match(err.message, /rect limit 91 reached/);
    return true;
  }, 'checker 8x23 with MAXK 91 throws FitLimitError');
  assert.equal(fitDenseRects(checker, 8, 23, 92).length, 92, 'checker 8x23 fits exactly at the cap');

  const blocks = new Uint8Array(60 * 60);
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (x % 5 !== 4 && y % 5 !== 4) blocks[y * 60 + x] = 1;
  const br = fitDenseRects(blocks, 60, 60);
  checkMask(blocks, 60, 60, 'blocks 4x4 in 60x60', br);
  assert.ok(br.length <= MAX_RECTS, `blocks rect count ${br.length} <= ${MAX_RECTS}`);

  // Random fragmented masks (noise, checker, 2x2-block patterns) all get a complete cover.
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  for (const kind of ['noise', 'checker', 'blocks']) {
    for (let n = 0; n < 10; n++) {
      const W = 3 + Math.floor(rnd() * 22), H = 3 + Math.floor(rnd() * 22);
      const density = Math.floor(rnd() * 101);
      const mask = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let on;
        if (kind === 'checker') on = (x + y) % 2 === 0;
        else if (kind === 'blocks') on = x % 3 !== 2 && y % 3 !== 2;
        else on = rnd() * 100 < density;
        if (on) mask[y * W + x] = 1;
      }
      if (!mask.some(Boolean)) continue;
      const label = `${kind} #${n} ${W}x${H} d${density}`;
      const rects = fitDenseRects(mask, W, H);
      checkMask(mask, W, H, label, rects);
      assert.deepEqual(rects, fitDenseRects(mask, W, H), `${label}: deterministic`);
    }
  }
});
