// Hero hurtbox fairness (R-GAMEPLAY-4, R-GAMEPLAY-5, R-ART-ACTORS-12): the fitted hero shapes
// must contain opaque drawn pixels only (no transparent corners), include the sheathed sword hilt
// like any other visible pixel, and then be trimmed by one uniform 0.5 px inset in playerHurtBoxes.
// A property generator over real sim steps checks the same rules on the rects the game hands out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast, allArtSheets } from '../../../tools/works/art/cast.mjs';
import { worksSim } from '../../support/works-kit.mjs';
import '../../support/harness.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { sheetHurtBoxes, playerHurtBoxes } from '../../../js/entities/hitboxes.js';
import { MAX_HERO_RECTS } from '../../../tools/works/art/fit-hitboxes.mjs';
import { heroState } from '../../../js/entities/hero-state.js';
import { choose } from '../../../js/entities/hero-pose.js';

const cast = await loadCast();
const sheets = allArtSheets(cast);
const masks = new Map();
function frameMask(id, state, i) {
  const key = `${id}|${state}|${i}`;
  let m = masks.get(key);
  if (!m) {
    const cv = sheets[id].frame(state, i), W = cv.width, H = cv.height, mask = new Uint8Array(W * H);
    let opaque = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cv.data[(y * W + x) * 4 + 3]) { mask[y * W + x] = 1; opaque++; }
    m = { W, H, mask, opaque };
    masks.set(key, m);
  }
  return m;
}
const cellsOf = r => {
  const out = [];
  for (let y = Math.floor(r.y); y < Math.ceil(r.y + r.h); y++) for (let x = Math.floor(r.x); x < Math.ceil(r.x + r.w); x++) out.push([x, y]);
  return out;
};
const touchesCell = (r, x, y) => x >= Math.floor(r.x) && x < Math.ceil(r.x + r.w) && y >= Math.floor(r.y) && y < Math.ceil(r.y + r.h);
const coversCell = (rects, x, y) => rects.some(r => touchesCell(r, x, y));
// Every cell a rect overlaps must be opaque, and every opaque pixel whose 3x3 neighbourhood is
// fully opaque (>=2 px from transparency) must be covered by the inset hurtboxes.
function checkHurtRects(rects, m, label, { minRect = 2 } = {}) {
  assert.ok(rects.length > 0, `${label}: hurtbox is not empty`);
  for (const r of rects) {
    assert.ok(r.w >= minRect && r.h >= minRect, `${label}: rect ${JSON.stringify(r)} is not at least ${minRect}px each side`);
    for (const [x, y] of cellsOf(r)) {
      assert.ok(x >= 0 && y >= 0 && x < m.W && y < m.H, `${label}: rect cell ${x},${y} inside the frame`);
      assert.equal(m.mask[y * m.W + x], 1, `${label}: rect ${JSON.stringify(r)} covers transparent pixel ${x},${y}`);
    }
  }
  for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
    if (!m.mask[y * m.W + x]) continue;
    let interior = x > 0 && y > 0 && x < m.W - 1 && y < m.H - 1;
    for (let dy = -1; dy <= 1 && interior; dy++) for (let dx = -1; dx <= 1; dx++) if (!m.mask[(y + dy) * m.W + (x + dx)]) { interior = false; break; }
    if (!interior) continue;
    assert.ok(coversCell(rects, x, y), `${label}: interior opaque pixel ${x},${y} (>=2 px from transparency) is not covered`);
  }
}
const uniformInset = rects => rects.map(r => ({ x: r.x + 0.5, y: r.y + 0.5, w: r.w - 1, h: r.h - 1 })).filter(r => r.w > 0 && r.h > 0);
const keyBoxes = boxes => JSON.stringify(boxes.map(b => [+b.x.toFixed(3), +b.y.toFixed(3), +b.w.toFixed(3), +b.h.toFixed(3)]));

test('hero hurt shapes cover only opaque pixels, include the sheathed hilt and leave the visible interior covered after the uniform inset (R-GAMEPLAY-4/5, R-ART-ACTORS-12)', () => {
  for (const id of ['hero', 'hero-armed']) {
    const sh = sheets[id];
    assert.ok(sh, `${id} sheet exists`);
    for (const [state, count] of Object.entries(sh.states)) {
      for (let i = 0; i < count; i++) {
        const m = frameMask(id, state, i);
        const label = `${id}.${state}[${i}]`;
        const raw = sheetHurtBoxes(id, state, i);
        assert.ok(raw.length >= 1 && raw.length <= MAX_HERO_RECTS, `${label}: 1..${MAX_HERO_RECTS} fitted rects (got ${raw.length})`);
        // Raw fitted rects are opaque-only: no transparent corner cells (R-GAMEPLAY-5).
        for (const r of raw) {
          assert.ok(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h), `${label}: integer fitted rect`);
          for (const [x, y] of cellsOf(r)) {
            assert.ok(x >= 0 && y >= 0 && x < m.W && y < m.H, `${label}: fitted rect inside the frame`);
            assert.equal(m.mask[y * m.W + x], 1, `${label}: fitted rect ${JSON.stringify(r)} includes transparent pixel ${x},${y}`);
          }
        }
        // The sheathed sword hilt is a visible pixel like any other: the shapes reach the drawn top.
        let minY = m.H;
        for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) if (m.mask[y * m.W + x] && y < minY) minY = y;
        assert.equal(Math.min(...raw.map(r => r.y)), minY, `${label}: fitted shapes include the topmost visible pixel (the sheathed hilt)`);
        // After the one uniform 0.5 px inset every remaining part is still opaque-only, and every
        // opaque pixel at least 2 px from transparency is covered.
        const inset = uniformInset(raw);
        checkHurtRects(inset, m, `${label} inset`, { minRect: 1 });
      }
    }
  }
});

test('hero hurtbox over random sim steps keeps the drawn frame, uniform inset, opaque-only rects and interior coverage (R-GAMEPLAY-4/5)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    let s = 0x5eed1234;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    const pick = list => list[Math.floor(rnd() * list.length) % list.length];
    const sim = worksSim('ZF'); sim.at(4);
    for (let step = 0; step < 120; step++) {
      if (rnd() < .25) { const k = pick(['right', 'left']); if (sim.input.down.has(k)) sim.input.release(k); else { for (const x of ['left', 'right']) sim.input.release(x); sim.input.hold(k); } }
      if (rnd() < .12) sim.input.hold('jump'); else if (rnd() < .3) sim.input.release('jump');
      if (rnd() < .08) sim.aim(1, 0);
      if (rnd() < .06) sim.input.tap('sword');
      if (rnd() < .05) sim.input.tap('dash');
      if (rnd() < .15) ENV_OPTS.reduceMotion = !ENV_OPTS.reduceMotion;
      if (rnd() < .15) ENV_OPTS.reduceFlashes = !ENV_OPTS.reduceFlashes;
      sim.step(1);
      const h = heroState(sim.world), [pose, i] = choose(sim.world, h);
      const run = sim.world.works || {};
      const flip = pose === 'rest' && run.rest ? run.rest.x < h.x : h.flip;
      const armed = !!(h.slash && h.slash.ang != null);
      const id = armed ? 'hero-armed' : 'hero';
      const label = `step ${step} ${id}.${pose}[${i}] flip=${flip}`;
      const raw = sheetHurtBoxes(id, pose, i);
      // playerHurtBoxes is exactly the placed shapes with the one uniform 0.5 px inset.
      const ax = Math.round(h.x), ay = Math.round(h.bottom), ox = 15, oy = 26;
      const expected = raw.map(r => {
        const x0 = r.x - ox, x1 = r.x + r.w - ox, y0 = r.y - oy, y1 = r.y + r.h - oy;
        const b = { x: flip ? ax - x1 : ax + x0, y: ay + y0, w: x1 - x0, h: y1 - y0 };
        return { x: b.x + 0.5, y: b.y + 0.5, w: b.w - 1, h: b.h - 1 };
      }).filter(r => r.w > 0 && r.h > 0);
      const got = playerHurtBoxes(sim.p, sim.world);
      assert.equal(keyBoxes(got), keyBoxes(expected), `${label}: uniform 0.5 px inset on the drawn frame`);
      // Map the actual world boxes back onto the drawn sheet frame and check the pixels.
      const m = frameMask(id, pose, i);
      const inSheet = got.map(r => ({
        x: ox + (flip ? ax - (r.x + r.w) : r.x - ax),
        y: oy + (r.y - ay), w: r.w, h: r.h,
      }));
      checkHurtRects(inSheet, m, label, { minRect: 1 });
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});
