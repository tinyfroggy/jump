// The hitbox fitter (R-ART-ACTORS-14, owner's rule: hurt rects are the visible body, not
// transparent area). Property test over generated sprites: every fitted rectangle is at most 10%
// transparent cells, every opaque pixel at least 2 px from transparency is covered, the four
// silhouette extremes are touched, and the output is deterministic. These are the same rules
// tests/editor/art-sheets.test.mjs checks on the generated SHAPE_DATA of every real sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitDenseRects } from '../../tools/works/art/fit-hitboxes.mjs';

function checkMask(mask, W, H, label) {
  const rects = fitDenseRects(mask, W, H);
  assert.ok(rects.length > 0, `${label}: non-empty cover`);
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
    assert.ok(tp <= 0.10 + 1e-9, `${label}: rect ${JSON.stringify(r)} has ${(tp * 100).toFixed(1)}% transparent cells (max 10%)`);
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
  assert.ok(covered / opaque >= 0.88, `${label}: overall opaque coverage ${(covered / opaque * 100).toFixed(1)}% >= 88%`);
  const frameTp = area ? (area - inside) / area : 0;
  assert.ok(frameTp <= 0.10 + 1e-9, `${label}: frame union has ${(frameTp * 100).toFixed(1)}% transparent cells (max 10%)`);
  assert.deepEqual(rects, fitDenseRects(mask, W, H), `${label}: deterministic`);
}

test('fitDenseRects: generated silhouettes stay opaque-only, cover the interior and touch the extremes (R-ART-ACTORS-14)', () => {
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
      checkMask(mask, W, H, label);
      const rects = fitDenseRects(mask, W, H);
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
    }
  }
});
