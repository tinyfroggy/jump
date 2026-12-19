// The shared art-layer geometry (js/works/view/layer-fit.js): fit modes, the repeat floor,
// stamp cap, screen placement at every depth, and the resize anchoring rooms-world uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIEW_W, VIEW_H, MAX_ITEM_STAMPS, MAX_SCREEN_STAMPS, effectiveRepeat, effectiveDepth, rawDepth,
  roomRects, screenRects, stampInfo, itemVisibleInRoom, itemOutsideRoom,
  clampedPos, resizeDelta, translatedForResize, anchoredForRoom,
  itemContainsPoint, stampGridPlan,
} from '../../../js/works/view/layer-fit.js';

const covers = (rects, W, H) => {
  // Every point of [0,W]x[0,H] on a coarse grid sits in some rect (a coverage smoke check).
  for (let y = 1; y < H; y += 7) for (let x = 1; x < W; x += 7)
    if (!rects.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) return false;
  return true;
};

test('layer-fit: stretch fills the room at any size, cover fills it keeping shape, tile fills it with copies', () => {
  for (const [W, H] of [[480, 272], [960, 272], [480, 544], [2880, 272], [480, 1904], [5760, 3264]]) {
    const stretch = roomRects({ layer: 'back', fit: 'stretch', x: 40, y: 90 }, 20, 10, W, H);
    assert.deepEqual(stretch, [{ x: 0, y: 0, w: W, h: H }], `stretch ${W}x${H}`);
    const cover = roomRects({ layer: 'sky', fit: 'cover', x: 0, y: 0 }, 480, 270, W, H);
    assert.equal(cover.length, 1);
    assert.ok(cover[0].w >= W && cover[0].h >= H, `cover ${W}x${H} covers: ${JSON.stringify(cover[0])}`);
    assert.ok(Math.abs(cover[0].w / cover[0].h - 480 / 270) < 1e-9, 'cover keeps the drawing aspect');
    assert.ok(Math.abs(cover[0].x - (W - cover[0].w) / 2) < 1e-9 && Math.abs(cover[0].y - (H - cover[0].h) / 2) < 1e-9, 'cover is centred');
    const [tw, th] = W > 2000 ? [240, 120] : [20, 10];
    const tile = roomRects({ layer: 'back', fit: 'tile', x: 13, y: 7 }, tw, th, W, H);
    assert.ok(covers(tile, W, H), `tile ${W}x${H} leaves no gap`);
    assert.ok(tile.every(r => r.w === tw && r.h === th), 'tile keeps the drawn size');
  }
});

test('layer-fit: a stretched/covered/tiled room item covers the screen at every camera corner (BGL-2)', () => {
  for (const fit of ['stretch', 'cover', 'tile']) for (const depth of [0, 0.2, 0.5, 1]) {
    for (const [W, H] of [[480, 272], [960, 544], [2880, 272]]) {
      const it = { layer: depth < 1 ? 'sky' : 'back', fit, x: 30, y: 20, depth };
      const maxCam = { x: Math.max(0, W - VIEW_W), y: Math.max(0, H - VIEW_H) };
      for (const cam of [{ x: 0, y: 0 }, { x: maxCam.x, y: 0 }, { x: 0, y: maxCam.y }, { x: maxCam.x, y: maxCam.y }, { x: maxCam.x / 2, y: maxCam.y / 2 }]) {
        const rects = screenRects(it, 480, 270, W, H, cam);
        assert.ok(covers(rects, VIEW_W, VIEW_H), `${fit} depth ${depth} room ${W}x${H} cam ${cam.x},${cam.y} leaves a screen gap (${rects.length} rects)`);
      }
    }
  }
});

test('layer-fit: once keeps the old placement and mid-camera contract; repeat floors at 1 (BGL-7)', () => {
  assert.deepEqual(roomRects({ layer: 'back', x: 100, y: 50 }, 20, 10, 960, 272), [{ x: 100, y: 50, w: 20, h: 10 }]);
  // Mid camera: every depth lands at it.x - mid.x (the editor/runtime agreement, P1).
  const mid = { x: 240, y: 1 };
  for (const depth of [0, 0.1, 0.2, 0.5, 1, 1.3]) {
    const r = screenRects({ layer: 'sky', x: 700, y: 100, depth }, 20, 10, 960, 272, mid);
    assert.deepEqual([r[0].x, r[0].y], [700 - mid.x, 100 - mid.y], `depth ${depth} at mid camera`);
  }
  // The repeat floor: spacing below 1 stamps every 1 px in both views; 0 is "only once".
  assert.equal(effectiveRepeat(0.5), 1);
  assert.equal(effectiveRepeat(0), 0);
  assert.equal(effectiveRepeat(undefined), 0);
  assert.equal(effectiveRepeat(99999), 4096);
  const roomCopies = roomRects({ layer: 'back', x: 100, y: 20, repeat: 0.5 }, 20, 10, 480, 272);
  const xs = [...new Set(roomCopies.map(r => r.x))].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.equal(xs[i] - xs[i - 1], 1, 'editor spacing floors at 1');
  const screenCopies = screenRects({ layer: 'back', x: 100, y: 20, repeat: 0.5 }, 20, 10, 480, 272, { x: 0, y: 0 });
  const sxs = [...new Set(screenCopies.map(r => r.x))].sort((a, b) => a - b);
  assert.ok(sxs.length > 100, 'screen tiling fills the view');
  for (let i = 1; i < sxs.length; i++) assert.equal(sxs[i] - sxs[i - 1], 1, 'game spacing floors at 1');
  assert.equal(screenRects({ layer: 'back', x: 100, y: 20, repeat: 0 }, 20, 10, 480, 272, { x: 0, y: 0 }).length, 1);
});

test('layer-fit: repeatY tiles downward as its own spacing, and stamp counts cap the flood', () => {
  const grid = roomRects({ layer: 'back', x: 10, y: 10, repeat: 30, repeatY: 25 }, 20, 10, 90, 70);
  assert.ok(grid.length > 4 && grid.every(r => r.w === 20), 'sideways and down copies');
  assert.ok(new Set(grid.map(r => r.y)).size > 1, 'copies go down the room');
  const flood = { layer: 'back', x: 0, y: 0, repeat: 1, repeatY: 1 };
  const info = stampInfo(flood, 20, 10, 5760, 3264);
  assert.ok(info.capped && info.count > MAX_ITEM_STAMPS, `stampInfo flags the flood: ${JSON.stringify(info)}`);
  assert.equal(roomRects(flood, 20, 10, 5760, 3264).length, MAX_ITEM_STAMPS, 'the room view stops at the cap');
  assert.equal(screenRects(flood, 20, 10, 5760, 3264, { x: 100, y: 100 }).length, MAX_SCREEN_STAMPS, 'the once-repeat screen grid stops at the named screen cap (V2-BG-4)');
  // V1-backdrops-5: a tiny tile is never truncated on screen — every visible copy draws.
  const tiny = screenRects({ layer: 'back', fit: 'tile', x: 0, y: 0, depth: 1, scale: 0.25 }, 20, 10, 480, 272, { x: 0, y: 0 });
  const need = Math.ceil(480 / 5) * Math.ceil(270 / 2.5);
  assert.ok(tiny.length >= need - 4 && tiny.length > MAX_ITEM_STAMPS, `tiny tiles draw every visible copy (${tiny.length} ≥ ${need})`);
});

test('layer-fit: resize keeps the top-left camera view and round-trips (BGL-1 helper)', () => {
  const screenAtOrigin = (it, W, H) => {
    const r = screenRects(it, 20, 10, W, H, { x: 0, y: 0 })[0];
    return r ? [r.x, r.y] : null;
  };
  for (const depth of [0, 0.1, 0.2, 0.5, 1, 1.3]) for (const layer of ['sky', 'back']) {
    const it = { layer, x: 300, y: 130, depth };
    assert.deepEqual(
      screenAtOrigin(translatedForResize(it, 480, 272, 960, 544), 960, 544),
      screenAtOrigin(it, 480, 272),
      `${layer} depth ${depth}: the entry-camera screen position survives growing`);
    assert.deepEqual(
      translatedForResize(translatedForResize(it, 480, 272, 960, 544), 960, 544, 480, 272),
      it, `${layer} depth ${depth}: grow then shrink back is the identity`);
    assert.equal(resizeDelta({ layer: 'back', depth: 1 }, 480, 272, 960, 272).dx, 0, 'a depth-1 picture keeps its room x');
    assert.equal(resizeDelta({ layer: 'sky', depth: 0 }, 480, 272, 960, 272).dx, 240, 'a depth-0 picture moves with the middle');
    assert.equal(it.x, 300, 'translation does not touch the input');
  }
  assert.equal(rawDepth({ layer: 'sky' }), 0.2);
  assert.equal(effectiveDepth({ layer: 'sky', depth: 0.2 }, 'off'), 0);
  assert.equal(effectiveDepth({ layer: 'sky', depth: 0.2 }, 'reduced'), 0.6);
});

test('layer-fit: visibility and anchoring judge copies, not origins (BGL-4/BGL-8 helpers)', () => {
  // A repeating picture whose origin is right of the shrunken room still tiles it.
  const rep = { layer: 'back', art: 'pic', x: 900, y: 10, repeat: 80 };
  assert.ok(itemVisibleInRoom(rep, 20, 10, 480, 272), 'copies inside the new room keep it alive');
  assert.ok(!itemOutsideRoom(rep, 20, 10, 480, 272));
  const anchored = anchoredForRoom(rep, 20, 10, 960, 272, 480, 272);
  assert.ok(anchored.x >= 0 && anchored.x < 480 && itemVisibleInRoom(anchored, 20, 10, 480, 272), 'anchored back inside');
  assert.equal(((900 - anchored.x) % 80 + 80) % 80, 0, 'same copies, folded anchor');
  // A lone picture dragged far outside is outside, and clamping pulls it to at most one
  // picture-width of overhang.
  const lost = { layer: 'back', x: 5000, y: -4000 };
  assert.ok(itemOutsideRoom(lost, 20, 10, 480, 272));
  const back = clampedPos(lost, 20, 10, 480, 272);
  assert.ok(back.x <= 479 && back.x >= -19 && back.y <= 271 && back.y >= -9, `clamped into reach: ${JSON.stringify(back)}`);
  assert.ok(itemVisibleInRoom({ ...lost, ...back }, 20, 10, 480, 272));
  // A shrunk sky picture keeps a copy in the room after anchoring.
  const sky = anchoredForRoom({ layer: 'sky', x: 690, y: 10, depth: 0 }, 20, 10, 960, 272, 480, 272);
  assert.ok(itemVisibleInRoom(sky, 20, 10, 480, 272), `depth-0 marker survived: ${JSON.stringify(sky)}`);
});

test('V1-backdrops-6: the editor hint states the scoped guarantee (depth<=1), the cover zoom-out and the real cap', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  assert.ok(src.includes('At depth 1 or slower (0 to 1 in Depth below) it also covers the screen at every camera'), 'fit hint scoped to depth<=1');
  assert.ok(!src.includes('at any room size and every camera.'), 'the unscoped claim is gone');
  assert.match(src, /Size is below 1, so the cover is zoomed out/, 'cover below size 1 warns');
  assert.match(src, /whole-room view draws at most that many/, 'cap hint names the room view only');
  assert.match(src, /at most 32768 on-screen copies/, 'cap hint names the screen cap for twice-repeating pictures (V2-BG-4)');
  assert.match(src, /tiled pictures draw every copy on screen/, 'cap hint states tiles draw fully');
});

test('V2-BG-3: clampedPos never strands a repeating picture when spacing exceeds the room', () => {
  // Verifier minimal cases: spacing wider than the room can phase-strand a folded anchor.
  const cases = [
    [{ layer: 'front', x: -20, y: 0, repeat: 2000 }, 480, 272],
    [{ layer: 'front', x: 0, y: 9999, repeatY: 286 }, 480, 272],
    [{ layer: 'front', x: 0, y: 1416, repeat: 1, repeatY: 286 }, 480, 272],
    [{ layer: 'front', x: 5000, y: 5000, repeat: 4096, repeatY: 4096 }, 960, 544],
  ];
  for (const [it, W, H] of cases) {
    const moved = { ...it, ...clampedPos(it, 20, 10, W, H) };
    assert.ok(itemVisibleInRoom(moved, 20, 10, W, H), `still outside ${W}x${H} after clamp: ${JSON.stringify(moved)} (from ${JSON.stringify(it)})`);
  }
  // Small spacings still fold phase-preservingly (the BGL-8/Q4 contract unchanged):
  const folded = clampedPos({ layer: 'back', x: 900, y: 10, repeat: 80 }, 20, 10, 480, 272);
  assert.equal(((900 - folded.x) % 80 + 80) % 80, 0, 'ordinary fold keeps the copy phase');
});

// --- perf-editor-made: arithmetic hit/visibility must equal the rect-materialising forms ---

// Deterministic pseudo-random source (no Math.random: the equivalence fuzz must replay).
const fuzzOf = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; };
const oldVisible = (it, iw, ih, W, H) => roomRects(it, iw, ih, W, H).some(r => r.x + r.w > 0 && r.x < W && r.y + r.h > 0 && r.y < H);
const oldHit = (it, iw, ih, W, H, px, py) => roomRects(it, iw, ih, W, H).some(r => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);

test('perf: itemContainsPoint and itemVisibleInRoom match the roomRects forms (fuzz, caps included)', () => {
  const rnd = fuzzOf(20261218);
  const fits = [undefined, 'once', 'stretch', 'cover', 'tile'];
  for (let trial = 0; trial < 400; trial++) {
    const iw = 2 + Math.floor(rnd() * 60), ih = 2 + Math.floor(rnd() * 60);
    const W = [480, 960, 2880, 5760][Math.floor(rnd() * 4)], H = [272, 544, 1904][Math.floor(rnd() * 3)];
    const it = {
      layer: rnd() < 0.3 ? 'sky' : 'back',
      fit: fits[Math.floor(rnd() * fits.length)],
      x: Math.floor(rnd() * (W + 400)) - 200 + (rnd() < 0.3 ? 0.5 : 0),
      y: Math.floor(rnd() * (H + 400)) - 200 + (rnd() < 0.3 ? 0.5 : 0),
    };
    if (rnd() < 0.5) it.repeat = [0, 1, 3, 7, 24, 33][Math.floor(rnd() * 6)];
    if (rnd() < 0.5) it.repeatY = [0, 1, 5, 19, 40][Math.floor(rnd() * 5)];
    if (rnd() < 0.4) it.scale = [0.25, 0.5, 1.5, 3][Math.floor(rnd() * 4)];
    if (rnd() < 0.3) it.depth = [0, 0.2, 1.3][Math.floor(rnd() * 3)];
    assert.equal(itemVisibleInRoom(it, iw, ih, W, H), oldVisible(it, iw, ih, W, H), `visible trial ${trial}: ${JSON.stringify({ it, iw, ih, W, H })}`);
    for (let p = 0; p < 6; p++) {
      const px = rnd() * (W + 200) - 100, py = rnd() * (H + 200) - 100;
      assert.equal(itemContainsPoint(it, iw, ih, W, H, px, py), oldHit(it, iw, ih, W, H, px, py),
        `hit trial ${trial} point ${px.toFixed(1)},${py.toFixed(1)}: ${JSON.stringify({ it, iw, ih, W, H })}`);
    }
  }
  // The stamp cap, explicitly: a 1px tile over a huge room — the bottom-right is beyond the
  // first 8192 stamps (top-left first), so the old hit test misses there and so must this.
  const dense = { layer: 'back', fit: 'tile', x: 0, y: 0 };
  assert.equal(itemContainsPoint(dense, 3, 3, 5760, 3264, 1, 1), true, 'first stamps hit');
  assert.equal(itemContainsPoint(dense, 3, 3, 5760, 3264, 5000, 3000), false, 'past the cap, the old test misses');
  assert.equal(itemContainsPoint(dense, 3, 3, 5760, 3264, 5000, 3000), oldHit(dense, 3, 3, 5760, 3264, 5000, 3000));
});

test('perf: stampGridPlan accepts exact integer grids, refuses overlap/fractional/incomplete ones', () => {
  const grid = (w, h, sx, sy, cols, rows, ox = 0, oy = 0) => {
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: ox + c * sx, y: oy + r * sy, w, h });
    return out;
  };
  assert.deepEqual(stampGridPlan(grid(28, 19, 28, 19, 18, 15, -13, 7)),
    { x: -13, y: 7, w: 17 * 28 + 28, h: 14 * 19 + 19, stepX: 28, stepY: 19, bw: 28, bh: 19, cols: 18, rows: 15 });
  // Repeats with gaps on one or both axes (pattern cell is the spacing, not the picture).
  assert.equal(stampGridPlan(grid(24, 12, 48, 36, 10, 8)).stepX, 48);
  assert.equal(stampGridPlan(grid(24, 12, 32, 12, 15, 1)).rows, 1, 'a single row of stamps');
  assert.equal(stampGridPlan(grid(24, 12, 24, 24, 1, 20)).cols, 1, 'a single column of stamps');
  // Refusals: each returns the caller to the stamp loop.
  assert.equal(stampGridPlan(grid(28, 19, 28, 19, 3, 3)), null, 'too few stamps to be worth a pattern');
  assert.equal(stampGridPlan(grid(28, 19, 14, 19, 18, 15)), null, 'overlapping columns paint in order');
  assert.equal(stampGridPlan(grid(28, 19, 28, 10, 18, 15)), null, 'overlapping rows paint in order');
  assert.equal(stampGridPlan(grid(28.5, 19, 29, 19, 18, 15)), null, 'fractional stamp size');
  assert.equal(stampGridPlan(grid(28, 19, 28, 19, 18, 15, 0.5, 0)), null, 'fractional anchor');
  const holed = grid(28, 19, 28, 19, 18, 15); holed.splice(40, 1);
  assert.equal(stampGridPlan(holed), null, 'a hole in the grid would be painted over by a pattern');
  const ragged = grid(28, 19, 28, 19, 18, 15); ragged[20] = { ...ragged[20], x: ragged[20].x + 3 };
  assert.equal(stampGridPlan(ragged), null, 'an irregular step is not a pattern');
  assert.equal(stampGridPlan([]), null);
  assert.equal(stampGridPlan(null), null);
  // The real producers: screen tile and both-axis repeats plan; overlap repeats do not.
  const tiled = screenRects({ layer: 'back', fit: 'tile', x: 10, y: 7, depth: 1 }, 28, 19, 2880, 272, { x: 1200, y: 1 });
  assert.ok(stampGridPlan(tiled), `screen tile stamps plan (${tiled.length} stamps)`);
  const repeated = screenRects({ layer: 'front', x: 8, y: 30, depth: 1.3, repeat: 48, repeatY: 36 }, 24, 12, 2880, 272, { x: 1200, y: 1 });
  assert.ok(stampGridPlan(repeated), `gapped repeats plan (${repeated.length} stamps)`);
  const overlap = screenRects({ layer: 'back', x: 0, y: 0, repeat: 10, repeatY: 10 }, 24, 12, 480, 272, { x: 0, y: 0 });
  assert.equal(stampGridPlan(overlap), null, 'repeat tighter than the picture overlaps: stamps stay');
});

test('V3-BG-1: clampedPos is idempotent (re-clamping a clamped item never moves its anchor)', () => {
  const cases = [
    // The verifier minimal case: repeatY wider than the room, fractional picture height.
    [{ layer: 'front', x: 0, y: -10, repeatY: 286 }, 19, 480, 272, { scale: 0.5 }],
    [{ layer: 'front', x: -20, y: 0, repeat: 2000 }, 20, 480, 272, {}],
    [{ layer: 'front', x: 0, y: 9999, repeatY: 286 }, 20, 480, 272, {}],
    [{ layer: 'front', x: 5000, y: 5000, repeat: 4096, repeatY: 4096 }, 20, 960, 544, {}],
    [{ layer: 'back', x: 900, y: -500, repeat: 80 }, 20, 480, 272, {}],
    [{ layer: 'back', x: -9999, y: 9999 }, 20, 480, 272, {}],
    [{ layer: 'sky', x: 100, y: 100, fit: 'stretch' }, 480, 480, 272, {}],
    [{ layer: 'back', x: 100, y: 100, fit: 'tile' }, 20, 480, 272, {}],
  ];
  for (const [it, ih, W, H, extra] of cases) {
    const item = { ...extra, ...it };
    const once = clampedPos(item, 20, ih, W, H);
    const twiceInput = { ...item, ...once };
    const twice = clampedPos(twiceInput, 20, ih, W, H);
    assert.deepEqual(twice, once, `re-clamp moved the anchor for ${JSON.stringify(item)}: ${JSON.stringify(once)} -> ${JSON.stringify(twice)}`);
    assert.ok(itemVisibleInRoom(twiceInput, 20, ih, W, H), `clamped item still outside ${W}x${H}: ${JSON.stringify(twiceInput)}`);
  }
  // The verifier minimal case lands at y=0 now (was -8.5, then teleporting to 277.5).
  assert.equal(clampedPos({ layer: 'front', x: 0, y: -10, repeatY: 286, scale: 0.5 }, 20, 19, 480, 272).y, 0);
});
