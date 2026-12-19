// Row 212 / NEW-lead-r6-1: the hero hurtbox must cover every real body part (hands, hair, the
// sheathed sword hilt, cape, feet), stay opaque-only (0% transparent cells), and keep the one
// uniform 0.5 px forgiveness inset. Only single-pixel ink outline protrusions that cannot fit
// inside any opaque 2x2 rectangle remain uncovered; they are classified and counted here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast, allArtSheets } from '../../../tools/works/art/cast.mjs';
import { sheetHurtBoxes } from '../../../js/entities/hitboxes.js';
import { MAX_HERO_RECTS } from '../../../tools/works/art/fit-hitboxes.mjs';

const cast = await loadCast();
const sheets = allArtSheets(cast);
const INK = [23, 25, 49, 255];

for (const id of ['hero', 'hero-armed']) {
  test(`hero coverage: ${id} covers every opaque 2x2 body pixel and trims only 1 px ink outline`, () => {
    const sh = sheets[id];
    let frames = 0, opaqueTotal = 0, uncoveredTotal = 0, inkOutlineTotal = 0;
    for (const [state, count] of Object.entries(sh.states)) {
      for (let i = 0; i < count; i++) {
        const cv = sh.frame(state, i);
        const W = cv.width, H = cv.height;
        const rects = sheetHurtBoxes(id, state, i);
        const label = `${id}.${state}[${i}]`;
        assert.ok(rects.length >= 1 && rects.length <= MAX_HERO_RECTS,
          `${label}: 1..${MAX_HERO_RECTS} fitted rects (got ${rects.length})`);
        const opaque = (x, y) => cv.data[(y * W + x) * 4 + 3] > 0;
        const covered = new Uint8Array(W * H);
        for (const r of rects) {
          assert.ok(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h), `${label}: integer rect`);
          assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, `${label}: rect inside the frame`);
          // Opaque-only: no transparent corner or slack cell in any fitted rectangle.
          for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
            assert.ok(opaque(x, y), `${label}: rect ${JSON.stringify(r)} covers transparent pixel ${x},${y}`);
            covered[y * W + x] = 1;
          }
        }
        const in2x2 = (x, y) => {
          for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) {
            const ax = x + dx, ay = y + dy;
            if (ax < 0 || ay < 0 || ax + 1 >= W || ay + 1 >= H) continue;
            if (opaque(ax, ay) && opaque(ax + 1, ay) && opaque(ax, ay + 1) && opaque(ax + 1, ay + 1)) return true;
          }
          return false;
        };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!opaque(x, y)) continue;
          opaqueTotal++;
          if (covered[y * W + x]) continue;
          uncoveredTotal++;
          // Every opaque pixel belonging to a real body part (an opaque 2x2 block: hands, hair,
          // hilt, cape, feet) must be covered by an opaque rectangle that survives the inset.
          assert.equal(in2x2(x, y), false, `${label}: visible body pixel ${x},${y} (opaque 2x2 block) is outside the hurtbox`);
          // Remaining uncovered pixels are only single-pixel ink outline protrusions, which the
          // uniform 0.5 px forgiveness inset trims on purpose (R-GAMEPLAY-4).
          const px = [...cv.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];
          assert.deepEqual(px, INK, `${label}: uncovered pixel ${x},${y} must be 1 px ink outline, got rgba ${px.join(',')}`);
          inkOutlineTotal++;
        }
        frames++;
      }
    }
    assert.equal(uncoveredTotal, inkOutlineTotal);
    assert.ok(uncoveredTotal / opaqueTotal < 0.035,
      `${id}: uncovered ink outline ${uncoveredTotal}/${opaqueTotal} (${(100 * uncoveredTotal / opaqueTotal).toFixed(2)}%) stays under 3.5%`);
    // Every frame the sheet bakes is checked; the exact reachable pose list is pinned by
    // tests/works/art/dead-frames.test.mjs (row 218 removed the spare armed poses), so this is a
    // floor against losing the sheet, not a pinned total.
    const sheetFrames = Object.values(sh.states).reduce((a, n) => a + n, 0);
    assert.equal(frames, sheetFrames, `${id}: every sheet frame checked`);
    assert.ok(frames >= { hero: 42, 'hero-armed': 11 }[id], `${id}: every pose frame checked (${frames})`);
  });
}
