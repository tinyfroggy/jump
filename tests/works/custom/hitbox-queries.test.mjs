// Hitbox query helpers: pointInBoxes / boxesOverlap must agree exactly with the rectangle list
// they are given, for every pad (negative included). Raster custom-foe box arrays carry a hidden
// opaque-mask grid fast path; that fast path is only valid for pad >= 0 (dilation distributes over
// the union of exact cells, but a negative pad erodes each merged rectangle as a whole). R-ART-11.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineCustomFoeShapes, hurtBoxes, pointInBoxes, boxesOverlap } from '../../../js/entities/hitboxes.js';

const world = { player: null, t: 0 };
const alphaOf = col => {
  if (typeof col !== 'string') return 0;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(col);
  if (!m) return 0;
  const h = m[1];
  return h.length === 4 ? parseInt(h[3] + h[3], 16) : h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
};
const brutePoint = (boxes, x, y, pad) =>
  boxes.some(b => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad);
const bruteOverlap = (a, b, pad) =>
  a.some(p => b.some(q => p.x - pad < q.x + q.w && p.x + p.w + pad > q.x && p.y - pad < q.y + q.h && p.y + p.h + pad > q.y));

test('hitbox queries: negative pad on a merged rect matches the rect list (R-ART-11 minimal repro)', () => {
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [['aa']], fps: 6 }; // one 2x1 merged rect
  defineCustomFoeShapes('r4_pad_repro', { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
  const e = { kind: 'r4_pad_repro', x: 100, y: 200, w: 10, h: 10, dir: 1 };
  const boxes = hurtBoxes(e, world);
  assert.equal(boxes.length, 1, 'a 2x1 bar is one merged rectangle');

  const x = 105.1, y = 211, pad = -0.25;
  const wantPoint = brutePoint(boxes, x, y, pad);
  assert.equal(wantPoint, true, 'the point lies inside the shrunk 2x1 rectangle');
  assert.equal(pointInBoxes(boxes, x, y, pad), wantPoint,
    'pointInBoxes with a negative pad agrees with the returned rect list');

  const probe = [{ x: 105.1, y: 211, w: 0.01, h: 0.01 }];
  const wantOverlap = bruteOverlap(boxes, probe, pad);
  assert.equal(wantOverlap, true, 'the probe overlaps the shrunk 2x1 rectangle');
  assert.equal(boxesOverlap(boxes, probe, pad), wantOverlap,
    'boxesOverlap(grid, plain) with a negative pad agrees with the returned rect list');
  assert.equal(boxesOverlap(probe, boxes, pad), wantOverlap,
    'boxesOverlap(plain, grid) with a negative pad agrees with the returned rect list');

  // Two raster grids with a negative pad as well.
  const sprite2 = { palette: { '.': null, a: '#ffca42' }, frames: [['aa']], fps: 6 };
  defineCustomFoeShapes('r4_pad_repro_b', { sprite: sprite2, size: 1, air: false, frame: () => 0, threat: () => true });
  const e2 = { kind: 'r4_pad_repro_b', x: 100, y: 200, w: 10, h: 10, dir: 1 };
  const boxes2 = hurtBoxes(e2, world);
  assert.equal(boxesOverlap(boxes, boxes2, pad), bruteOverlap(boxes, boxes2, pad),
    'boxesOverlap(grid, grid) with a negative pad agrees with the returned rect lists');
});

test('hitbox queries: grid fast paths equal brute force over the rect list for every pad (R-ART-11)', () => {
  let seed = 20261217;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
  const pads = [-1.5, -0.4, -0.01, 0, 0.25, 1, 2.75];
  let cases = 0, points = 0, overlaps = 0;
  for (let t = 0; t < 60; t++) {
    const W = 1 + Math.floor(rnd() * 12), H = 1 + Math.floor(rnd() * 12);
    const density = 0.1 + rnd() * 0.8;
    const palette = { '.': null, a: '#ffca42', b: '#88fffa80', c: '#ff4c2600' };
    const chars = ['a', 'b', 'c'];
    const rows = Array.from({ length: H }, () => Array.from({ length: W }, () => rnd() < density ? chars[Math.floor(rnd() * chars.length)] : '.').join(''));
    if (!rows.some(r => [...r].some(ch => alphaOf(palette[ch]) > 0))) { t--; continue; }
    const size = 1 + Math.floor(rnd() * 3);
    const facesLeft = rnd() < 0.5, air = rnd() < 0.3;
    const sprite = { palette, frames: [rows], fps: 6, facesLeft };
    const kind = `r4_pad_query_${t}`;
    defineCustomFoeShapes(kind, { sprite, size, air, frame: () => 0, threat: () => true });
    const e = {
      kind, x: 80 + rnd() * 60, y: 150 + rnd() * 60,
      w: 6 + Math.floor(rnd() * 14), h: 6 + Math.floor(rnd() * 14),
      dir: rnd() < 0.5 ? 1 : -1,
    };
    const boxes = hurtBoxes(e, world);
    if (!boxes.length) continue;
    const plain = boxes.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
    const imgW = W * size, imgH = H * size;
    const ax = Math.round(e.x + e.w / 2);
    const ay = Math.round(air ? e.y + e.h / 2 : e.y + e.h - imgH / 2 + 1);
    const left = ax - imgW / 2, top = ay - imgH / 2;
    const probes = Array.from({ length: 8 }, () => ({
      x: left - 4 + rnd() * (imgW + 8), y: top - 4 + rnd() * (imgH + 8),
      w: 0.2 + rnd() * 6, h: 0.2 + rnd() * 6,
    }));
    for (const pad of pads) {
      for (let q = 0; q < 25; q++) {
        const px = left - 4 + rnd() * (imgW + 8), py = top - 4 + rnd() * (imgH + 8);
        assert.equal(pointInBoxes(boxes, px, py, pad), brutePoint(plain, px, py, pad),
          `case ${t} pad ${pad}: point (${px.toFixed(2)},${py.toFixed(2)}) grid != rect list`);
        points++;
      }
      // Points exactly on a rect corner/edge and its shrunken corner (the negative-pad case).
      const b = boxes[t % boxes.length];
      for (const [px, py] of [[b.x, b.y], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]]) {
        assert.equal(pointInBoxes(boxes, px, py, pad), brutePoint(plain, px, py, pad),
          `case ${t} pad ${pad}: boundary point (${px},${py}) grid != rect list`);
        points++;
      }
      for (const probe of probes) {
        const want = bruteOverlap(plain, [probe], pad);
        assert.equal(boxesOverlap(boxes, [probe], pad), want,
          `case ${t} pad ${pad}: boxesOverlap(grid, plain) != rect list`);
        assert.equal(boxesOverlap([probe], boxes, pad), want,
          `case ${t} pad ${pad}: boxesOverlap(plain, grid) != rect list`);
        overlaps += 2;
      }
    }
    // Grid-grid vs brute force.
    const e2 = { ...e, x: e.x + Math.round((rnd() - 0.5) * imgW), y: e.y + Math.round((rnd() - 0.5) * imgH), dir: -e.dir };
    const boxes2 = hurtBoxes(e2, world);
    const plain2 = boxes2.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
    for (const pad of pads) {
      const want = bruteOverlap(plain, plain2, pad);
      assert.equal(boxesOverlap(boxes, boxes2, pad), want, `case ${t} pad ${pad}: grid-grid overlap != brute force`);
      overlaps++;
    }
    cases++;
  }
  assert.ok(cases >= 40, `checked enough random drawings (got ${cases})`);
  assert.ok(points > 500 && overlaps > 500, `checked enough queries (${points} points, ${overlaps} overlaps)`);
});
