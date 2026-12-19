// Editor-made (custom) foes' combat shapes (js/entities/hitboxes.js custom provider): blank or
// fully transparent frames must have no hurt/attack box (never the movement-box fallback), and
// every visible pixel of a drawing must be covered by a bounded number of rectangles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineCustomFoeShapes, warmCustomFoeShapes, hurtBoxes, attackBoxes, pointInBoxes, boxesOverlap } from '../../../js/entities/hitboxes.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { registerCustomFoe } from '../../../js/works/foes/roles.js';
import { foeDrawFrame } from '../../../js/works/custom/art-anim.js';

const world = { player: null, t: 0 };
const enemy = (kind, dir = 1) => ({ kind, x: 100, y: 200, w: 10, h: 10, dir });

test('custom hitboxes: a blank or alpha-zero frame has no hurtbox or attack box', () => {
  const sprite = {
    palette: { '.': null, b: '#ff000000', a: '#ffca42' },
    frames: [
      ['....', '....', '....'], // transparent frame
      ['bbbb', 'bbbb', 'bbbb'], // palette colour with alpha 00: invisible
      ['aaaa', 'aaaa', 'aaaa'], // visible frame
    ],
    fps: 6,
  };
  let frame = 0;
  defineCustomFoeShapes('r2_blank_frame', { sprite, size: 2, air: false, frame: () => frame, threat: () => true });
  const e = enemy('r2_blank_frame');

  for (const blank of [0, 1]) {
    frame = blank;
    assert.deepEqual(hurtBoxes(e, world), [], `frame ${blank} is invisible: no hurtbox`);
    assert.deepEqual(attackBoxes(e, world), [], `frame ${blank} is invisible: no attack box`);
  }
  frame = 2;
  const hurt = hurtBoxes(e, world), atk = attackBoxes(e, world);
  assert.ok(hurt.length > 0, 'the visible frame has fitted hurtboxes');
  assert.ok(atk.length > 0, 'the visible frame has contact shapes');
  assert.equal(hurt[0].w, 8, 'the visible frame keeps its scaled drawing width');
  assert.equal(hurt[0].h, 6, 'the visible frame keeps its scaled drawing height');
});

test('custom hitboxes: an all-transparent or alpha-zero sprite is not a movement-box fallback', () => {
  const rows = Array.from({ length: 5 }, () => '....');
  const sprite = { palette: { '.': null, b: '#ff000000' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_fully_blank', { sprite, size: 3, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_fully_blank');
  assert.deepEqual(hurtBoxes(e, world), [], 'an all-transparent drawing has no hurtbox');
  assert.deepEqual(attackBoxes(e, world), [], 'an all-transparent drawing has no attack box');

  const alphaZero = { palette: { b: '#ff000000' }, frames: [rows.map(r => r.replaceAll('.', 'b'))], fps: 6 };
  defineCustomFoeShapes('r2_alpha_zero', { sprite: alphaZero, size: 1, air: false, frame: () => 0, threat: () => true });
  const e2 = enemy('r2_alpha_zero');
  assert.deepEqual(hurtBoxes(e2, world), [], 'alpha-00 pixels are not visible');
  assert.deepEqual(attackBoxes(e2, world), [], 'alpha-00 pixels are not an attack shape');
});

// World centre of mask cell (x, y) for an unflipped ground sprite at e with size `size`.
function cellCenter(e, sprite, size, x, y) {
  const imgW = sprite.frames[0][0].length * size, imgH = sprite.frames[0].length * size;
  const ax = Math.round(e.x + e.w / 2), ay = Math.round(e.y + e.h - imgH / 2 + 1);
  return { x: ax - imgW / 2 + (x + 0.5) * size, y: ay - imgH / 2 + (y + 0.5) * size };
}

test('custom hitboxes: every visible pixel is covered (9 isolated pixels)', () => {
  const rows = Array.from({ length: 16 }, () => '................');
  const pixels = [];
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) * 6, y = Math.floor(i / 3) * 6;
    rows[y] = rows[y].slice(0, x) + 'a' + rows[y].slice(x + 1);
    pixels.push([x, y]);
  }
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_nine_pixels', { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_nine_pixels');
  const boxes = hurtBoxes(e, world);
  assert.ok(boxes.length <= 16, `rectangle count stays bounded (got ${boxes.length})`);
  for (const [x, y] of pixels) {
    const c = cellCenter(e, sprite, 1, x, y);
    assert.ok(pointInBoxes(boxes, c.x, c.y, 0), `visible pixel (${x},${y}) is inside a hurtbox`);
  }
});

// Map world boxes back to drawing cells and measure coverage / transparency (unflipped ground
// sprite, e.dir = 1). Every visible cell must be covered, the rectangle count stays bounded, and
// no rectangle may be mostly transparent (R-GAMEPLAY-6 / R-ART-ACTORS-10).
function gridStats(e, sprite, size, boxes) {
  const rows = sprite.frames[0], W = rows[0].length, H = rows.length, imgW = W * size, imgH = H * size;
  const ax = Math.round(e.x + e.w / 2), ay = Math.round(e.y + e.h - imgH / 2 + 1);
  const left = ax - imgW / 2, top = ay - imgH / 2;
  const covered = new Uint8Array(W * H);
  let maxRectTransparent = 0, area = 0, overlapCells = 0;
  for (const b of boxes) {
    const gx0f = (b.x - left) / size, gy0f = (b.y - top) / size, gwf = b.w / size, ghf = b.h / size;
    assert.ok(Math.abs(gx0f - Math.round(gx0f)) < 1e-9 && Math.abs(gy0f - Math.round(gy0f)) < 1e-9
      && Math.abs(gwf - Math.round(gwf)) < 1e-9 && Math.abs(ghf - Math.round(ghf)) < 1e-9, `rect ${JSON.stringify(b)} is on drawing cells`);
    const gx0 = Math.round(gx0f), gy0 = Math.round(gy0f), gw = Math.round(gwf), gh = Math.round(ghf);
    assert.ok(gx0 >= 0 && gy0 >= 0 && gx0 + gw <= W && gy0 + gh <= H, `rect ${JSON.stringify(b)} stays inside the drawing`);
    let opaque = 0;
    for (let y = gy0; y < gy0 + gh; y++) for (let x = gx0; x < gx0 + gw; x++) {
      if (rows[y][x] === 'a') opaque++;
      if (covered[y * W + x]) overlapCells++;
      covered[y * W + x] = 1;
    }
    const rectArea = gw * gh;
    maxRectTransparent = Math.max(maxRectTransparent, 1 - opaque / rectArea);
  }
  let opaque = 0, coveredOpaque = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const isOpaque = rows[y][x] === 'a';
    if (isOpaque) opaque++;
    if (covered[y * W + x]) { area++; if (isOpaque) coveredOpaque++; }
  }
  return {
    rects: boxes.length,
    coverage: coveredOpaque / opaque,
    transparent: (area - coveredOpaque) / Math.max(1, area),
    maxRectTransparent,
    overlapCells,
  };
}

test('custom hitboxes: a detailed shape merges leftover pixels instead of dropping them', () => {
  // 25 isolated pixels need more than the old 8-rectangle budget: every one must still be covered,
  // the rectangle count stays bounded, and the boxes must stay tight (no bounding-box expansion
  // over the empty cells between isolated pixels).
  const rows = Array.from({ length: 25 }, () => '.........................');
  const pixels = [];
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++) {
    const x = gx * 5, y = gy * 5;
    rows[y] = rows[y].slice(0, x) + 'a' + rows[y].slice(x + 1);
    pixels.push([x, y]);
  }
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_25_pixels', { sprite, size: 2, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_25_pixels');
  const boxes = hurtBoxes(e, world);
  assert.ok(boxes.length > 0 && boxes.length <= 128, `rectangle count stays bounded (got ${boxes.length})`);
  for (const [x, y] of pixels) {
    const c = cellCenter(e, sprite, 2, x, y);
    assert.ok(pointInBoxes(boxes, c.x, c.y, 0), `visible pixel (${x},${y}) is inside a hurtbox`);
  }
  const st = gridStats(e, sprite, 2, boxes);
  assert.equal(st.coverage, 1, 'every visible pixel is covered');
  assert.ok(st.maxRectTransparent <= 0.35 + 1e-9, `no rectangle covers mostly empty cells (worst ${(st.maxRectTransparent * 100).toFixed(0)}%)`);
  assert.ok(st.transparent <= 0.35 + 1e-9, `total box area stays tight (${(st.transparent * 100).toFixed(0)}% transparent)`);
});

test('custom hitboxes: sparse drawings and checkerboards keep boxes tight (R-GAMEPLAY-6 / R-ART-ACTORS-10)', () => {
  const cases = [];
  // 17 isolated pixels spread over 32x32 (the re-audit's second repro).
  const r17 = Array.from({ length: 32 }, () => '.'.repeat(32));
  for (let i = 0; i < 17; i++) { const x = (i * 7) % 32, y = (i * 11) % 32; r17[y] = r17[y].slice(0, x) + 'a' + r17[y].slice(x + 1); }
  cases.push(['r17', r17, 1]);
  // 16x16 checkerboard: 128 isolated opaque cells.
  const chk = []; for (let y = 0; y < 16; y++) { let row = ''; for (let x = 0; x < 16; x++) row += (x + y) % 2 ? 'a' : '.'; chk.push(row); }
  cases.push(['checker16', chk, 1]);
  for (const [name, rows, size] of cases) {
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
    defineCustomFoeShapes('r2_sparse_' + name, { sprite, size, air: false, frame: () => 0, threat: () => true });
    const e = enemy('r2_sparse_' + name);
    const boxes = hurtBoxes(e, world);
    const st = gridStats(e, sprite, size, boxes);
    assert.ok(boxes.length > 0 && boxes.length <= 128, `${name}: rectangle count stays bounded (got ${boxes.length})`);
    assert.equal(st.coverage, 1, `${name}: every visible pixel is covered`);
    assert.ok(st.maxRectTransparent <= 0.35 + 1e-9, `${name}: no rectangle covers mostly empty cells (worst ${(st.maxRectTransparent * 100).toFixed(0)}%)`);
    assert.ok(st.transparent <= 0.35 + 1e-9, `${name}: total box area stays tight (${(st.transparent * 100).toFixed(0)}% transparent)`);
  }
});

test('custom hitboxes: Bell-Flayed and sparse/large drawings stay under 10% transparent area (NEW-s2-1)', () => {
  const alphaOf = col => {
    if (typeof col !== 'string') return 0;
    const m = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(col);
    if (!m) return 0;
    const h = m[1];
    return h.length === 4 ? parseInt(h[3] + h[3], 16) : h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
  };
  const maskRows = sprite => {
    const pal = sprite.palette || {};
    return sprite.frames.map(rows => rows.map(row => [...row].map(ch => alphaOf(pal[ch]) > 0 ? 'a' : '.').join('')));
  };
  const check = (name, rows, size) => {
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
    const kind = 's7_tight_' + name;
    defineCustomFoeShapes(kind, { sprite, size, air: false, frame: () => 0, threat: () => true });
    const e = enemy(kind);
    const boxes = hurtBoxes(e, world);
    const st = gridStats(e, sprite, size, boxes);
    assert.ok(boxes.length > 0 && boxes.length <= 192, `${name}: rectangle count stays bounded (got ${boxes.length})`);
    assert.equal(st.coverage, 1, `${name}: every visible pixel is covered`);
    assert.ok(st.transparent <= 0.10 + 1e-9, `${name}: total box area is ${(st.transparent * 100).toFixed(1)}% transparent (max 10%)`);
    assert.ok(st.maxRectTransparent <= 0.10 + 1e-9, `${name}: worst rect is ${(st.maxRectTransparent * 100).toFixed(1)}% transparent (max 10%)`);
  };
  // The shipped editor foe The Bell-Flayed: all four drawn frames.
  const bell = CUSTOM.sprites.bell_flayed;
  assert.ok(bell, 'the shipped Bell-Flayed drawing exists');
  const bellFrames = maskRows(bell);
  bellFrames.forEach((rows, fi) => check(`bell_frame${fi}`, rows, 1));

  // Sparse 25 isolated pixels on a 25x25 grid, size 2.
  const sparse = Array.from({ length: 25 }, () => '.'.repeat(25));
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++) {
    const x = gx * 5, y = gy * 5;
    sparse[y] = sparse[y].slice(0, x) + 'a' + sparse[y].slice(x + 1);
  }
  check('sparse25', sparse, 2);

  // Large 256x256 drawing: Bell-Flayed frame 0 upscaled 2x plus 18 isolated detail dots.
  const grid = Array.from({ length: 256 }, () => Array.from({ length: 256 }, () => '.'));
  const OX = 16, OY = 20, b0 = bellFrames[0];
  for (let y = 0; y < b0.length; y++) for (let x = 0; x < b0[y].length; x++) {
    if (b0[y][x] !== 'a') continue;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const xx = OX + x * 2 + dx, yy = OY + y * 2 + dy;
      if (xx < 256 && yy < 256) grid[yy][xx] = 'a';
    }
  }
  const dots = [[4, 6], [10, 240], [250, 8], [245, 248], [120, 250], [140, 4], [220, 130], [235, 60], [30, 5], [5, 120], [252, 180], [180, 252], [60, 250], [230, 20], [8, 180], [248, 120], [200, 5], [15, 200]];
  for (const [x, y] of dots) grid[y][x] = 'a';
  check('large256', grid.map(r => r.join('')), 1);
});

test('custom hitboxes: random small drawings stay covered, bounded and tight (R-GAMEPLAY-6)', () => {
  let seed = 123456789;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
  let checked = 0;
  for (let t = 0; t < 80; t++) {
    const W = 1 + Math.floor(rnd() * 10), H = 1 + Math.floor(rnd() * 10);
    const density = 0.08 + rnd() * 0.8;
    const rows = Array.from({ length: H }, () => Array.from({ length: W }, () => rnd() < density ? 'a' : '.').join(''));
    if (!rows.some(r => r.includes('a'))) continue;
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
    const kind = `r2_small_${t}`;
    defineCustomFoeShapes(kind, { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
    const e = enemy(kind);
    const boxes = hurtBoxes(e, world);
    const st = gridStats(e, sprite, 1, boxes);
    assert.ok(boxes.length > 0 && boxes.length <= 128, `case ${t}: rectangle count stays bounded (got ${boxes.length})`);
    assert.equal(st.coverage, 1, `case ${t} ${rows.join('/')}: every visible pixel is covered`);
    assert.ok(st.maxRectTransparent <= 0.35 + 1e-9, `case ${t} ${rows.join('/')}: rect is ${(st.maxRectTransparent * 100).toFixed(0)}% transparent`);
    assert.ok(st.transparent <= 0.35 + 1e-9, `case ${t} ${rows.join('/')}: total area is ${(st.transparent * 100).toFixed(0)}% transparent`);
    checked++;
  }
  assert.ok(checked >= 60, `checked enough random drawings (got ${checked})`);
});

test('custom hitboxes: first-query raster cover of a 256x256 drawing is fast and exact (R-ART-8, R-ART-9)', () => {
  let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
  const rows = Array.from({ length: 256 }, () => Array.from({ length: 256 }, () => rnd() < 0.25 ? 'a' : '.').join(''));
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_perf_256', { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_perf_256');
  const c0 = process.cpuUsage();
  const boxes = hurtBoxes(e, world);
  const cpu = process.cpuUsage(c0);
  const cpuMs = (cpu.user + cpu.system) / 1000;
  // Every opaque cell is covered exactly once (0% transparent, no overlap); dense noise needs
  // thousands of tight rectangles, so the bound is the drawing itself rather than a merge cap.
  assert.ok(boxes.length > 0 && boxes.length <= 256 * 256, `exact cover count is bounded by the drawing (got ${boxes.length})`);
  const st = gridStats(e, sprite, 1, boxes);
  assert.equal(st.coverage, 1, 'every visible pixel is covered');
  assert.equal(st.transparent, 0, 'no transparent area inside the exact cover');
  assert.equal(st.maxRectTransparent, 0, 'every rectangle is 100% opaque');
  assert.equal(st.overlapCells, 0, 'exact rectangles do not overlap');
  // The old O(16 * W^2 * H) greedy cover took ~700-1055 ms on this machine for one query; the
  // optimised exact cover is well under 100 ms, so 400 ms catches a return to the old cost without
  // failing under normal test load.
  assert.ok(cpuMs < 400, `first hurtBoxes query on a 256x256 drawing used ${cpuMs.toFixed(0)} ms CPU (max 400)`);
  // Per-query cost stays bounded by the raster grid index, not the rectangle count.
  let hits = 0;
  const c1 = process.cpuUsage();
  for (let i = 0; i < 100000; i++) if (pointInBoxes(boxes, -23 + ((i * 37) % 256), -45 + ((i * 53) % 256), 0)) hits++;
  const pc = process.cpuUsage(c1);
  const pointMs = (pc.user + pc.system) / 1000;
  assert.ok(pointMs < 400, `100k pointInBoxes on a dense exact cover used ${pointMs.toFixed(0)} ms CPU (max 400)`);
  let overlaps = 0;
  const hero = [{ x: 90, y: 190, w: 8, h: 20 }];
  const c2 = process.cpuUsage();
  for (let i = 0; i < 20000; i++) if (boxesOverlap(boxes, hero, 0)) overlaps++;
  const oc = process.cpuUsage(c2);
  const overlapMs = (oc.user + oc.system) / 1000;
  assert.ok(overlapMs < 400, `20k boxesOverlap on a dense exact cover used ${overlapMs.toFixed(0)} ms CPU (max 400)`);
  assert.ok(hits > 0 && overlaps >= 0);
});

test('custom hitboxes: custom foe shapes warm at registration idle time and via warmCustomFoeShapes (R-ART-8)', () => {
  const rowsA = ['aaaaa', 'a...a', 'aaaaa'], rowsB = ['aaaaaa', 'a....a', 'aaaaaa'];
  const makeSprite = counter => {
    const frames = new Proxy([rowsA, rowsB], {
      get(t, prop, recv) {
        if (typeof prop === 'string' && /^(0|[1-9]\d*)$/.test(prop)) counter.reads++;
        return Reflect.get(t, prop, recv);
      },
    });
    return { palette: { '.': null, a: '#ffca42' }, frames, fps: 6 };
  };
  // Synchronous warm helper: before warming the first query reads the frame rows; after it,
  // queries for every frame hit the raster cache and read no pixel rows at all.
  const counter = { reads: 0 };
  const sprite = makeSprite(counter);
  defineCustomFoeShapes('r2_warm_sync', { sprite, size: 2, air: false, frame: e => e.fi, threat: () => true });
  assert.equal(counter.reads, 0, 'defining a shape does not compute its raster cover eagerly in Node');
  assert.equal(warmCustomFoeShapes('r2_warm_sync'), 2, 'warms both frames');
  const readsAfterWarm = counter.reads;
  const a = { kind: 'r2_warm_sync', fi: 0, x: 100, y: 200, w: 10, h: 10, dir: 1 };
  const b = { kind: 'r2_warm_sync', fi: 1, x: 100, y: 200, w: 10, h: 10, dir: 1 };
  const boxA = hurtBoxes(a, world), boxB = hurtBoxes(b, world);
  assert.ok(boxA.length > 0 && boxB.length > 0, 'warmed frames have hurtboxes');
  hurtBoxes(a, world); hurtBoxes(b, world);
  // One dimension lookup (frame 0) per query is all a warmed query touches; a cache miss would
  // also read each frame's own row list (two frame-index reads per query).
  assert.equal(counter.reads, readsAfterWarm + 4, 'queries after warming hit the raster cache, not pixel rows');
  assert.equal(warmCustomFoeShapes('r2_missing_kind'), 0, 'unknown kind warms nothing');

  // Idle scheduling at registration: with requestIdleCallback present (the browser), registering
  // queues a warm pass; pumping it precomputes every frame before the first combat query.
  const idle = [];
  const prevRic = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = (cb) => { idle.push(cb); return idle.length; };
  try {
    const counter2 = { reads: 0 };
    const sprite2 = makeSprite(counter2);
    defineCustomFoeShapes('r2_warm_idle', { sprite: sprite2, size: 1, air: false, frame: e => e.fi, threat: () => true });
    assert.ok(idle.length >= 1, 'registration scheduled an idle warm callback');
    let guard = 0;
    while (idle.length && guard++ < 20) {
      const cb = idle.shift();
      cb({ timeRemaining: () => 1000, didTimeout: false });
    }
    const readsAfterIdle = counter2.reads;
    assert.ok(readsAfterIdle >= 1, 'the idle pass computed the frames');
    const e2 = { kind: 'r2_warm_idle', fi: 1, x: 100, y: 200, w: 10, h: 10, dir: 1 };
    const box2 = hurtBoxes(e2, world);
    assert.ok(box2.length > 0, 'idle-warmed frame has hurtboxes');
    assert.equal(counter2.reads, readsAfterIdle + 1, 'the first query after the idle warm hits the raster cache');
  } finally {
    if (prevRic === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevRic;
  }
});

test('custom hitboxes: exact cover for any drawing has 0% transparent area, no overlap and full coverage (R-ART-9 / R-GAMEPLAY-7 / R-ART-ACTORS-13)', () => {
  const alphaOf = col => {
    if (typeof col !== 'string') return 0;
    const m = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(col);
    if (!m) return 0;
    const h = m[1];
    return h.length === 4 ? parseInt(h[3] + h[3], 16) : h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
  };
  const visibleRows = sprite => {
    const pal = sprite.palette || {};
    return sprite.frames.map(rows => rows.map(row => [...row].map(ch => alphaOf(pal[ch]) > 0 ? 'a' : '.').join('')));
  };
  const checkExact = (name, rows, size) => {
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
    const kind = 'r3_exact_' + name;
    defineCustomFoeShapes(kind, { sprite, size, air: false, frame: () => 0, threat: () => true });
    const e = enemy(kind);
    const boxes = hurtBoxes(e, world);
    const atk = attackBoxes(e, world);
    assert.ok(boxes.length > 0 && boxes.length <= rows[0].length * rows.length, `${name}: exact cover rects are bounded by the cells (got ${boxes.length})`);
    const st = gridStats(e, sprite, size, boxes);
    assert.equal(st.coverage, 1, `${name}: every visible pixel is covered`);
    assert.equal(st.transparent, 0, `${name}: exact cover has 0% transparent area (got ${(st.transparent * 100).toFixed(1)}%)`);
    assert.equal(st.maxRectTransparent, 0, `${name}: every rect is 100% opaque (worst ${(st.maxRectTransparent * 100).toFixed(1)}%)`);
    assert.equal(st.overlapCells, 0, `${name}: exact rectangles do not overlap (${st.overlapCells} cells covered twice)`);
    assert.equal(atk.length, boxes.length, `${name}: threatening hurt and attack boxes match`);
    // Fast grid queries agree with the exact cells (and with the plain rect scan).
    const H = rows.length, W = rows[0].length, imgW = W * size, imgH = H * size;
    const ax = Math.round(e.x + e.w / 2), ay = Math.round(e.y + e.h - imgH / 2 + 1);
    const left = ax - imgW / 2, top = ay - imgH / 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = left + (x + 0.5) * size, cy = top + (y + 0.5) * size;
      const want = rows[y][x] === 'a';
      assert.equal(pointInBoxes(boxes, cx, cy, 0), want, `${name}: pointInBoxes at cell (${x},${y}) matches the drawing`);
    }
    let seed = 99;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    for (let q = 0; q < 30; q++) {
      const px = left - 2 + rnd() * (imgW + 4), py = top - 2 + rnd() * (imgH + 4);
      const pad = q % 3 === 0 ? 0 : rnd() * 2;
      const brute = boxes.some(b => px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad);
      assert.equal(pointInBoxes(boxes, px, py, pad), brute, `${name}: pointInBoxes matches the rect scan at (${px.toFixed(2)},${py.toFixed(2)}) pad ${pad.toFixed(2)}`);
      const probe = [{ x: left - 2 + rnd() * (imgW + 4), y: top - 2 + rnd() * (imgH + 4), w: 1 + rnd() * 8, h: 1 + rnd() * 8 }];
      const bruteO = boxes.some(p => probe.some(q2 => p.x - pad < q2.x + q2.w && p.x + p.w + pad > q2.x && p.y - pad < q2.y + q2.h && p.y + p.h + pad > q2.y));
      assert.equal(boxesOverlap(boxes, probe, pad), bruteO, `${name}: boxesOverlap matches the rect scan`);
      assert.equal(boxesOverlap(probe, boxes, pad), bruteO, `${name}: boxesOverlap is symmetric for grid/plain lists`);
    }
  };
  // Checkerboards with more than 192 runs (the old exact-cover cap) and 200 isolated dots.
  const checker = (W, H) => Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => ((x + y) % 2 ? 'a' : '.')).join(''));
  checkExact('checker20', checker(20, 20), 1);
  checkExact('checker16x25', checker(16, 25), 1);
  checkExact('checker24', checker(24, 24), 1);
  {
    const rows = Array.from({ length: 64 }, () => '.'.repeat(64));
    let n = 0;
    for (let y = 1; y < 64 && n < 200; y += 4) for (let x = 1; x < 64 && n < 200; x += 4) { rows[y] = rows[y].slice(0, x) + 'a' + rows[y].slice(x + 1); n++; }
    checkExact('dots200_64', rows, 1);
  }
  // Dense noise drawings (32x32 25%, 40x40 33%, 256x256 25%): every cell opaque-or-empty.
  {
    let s = 9; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    checkExact('noise32', Array.from({ length: 32 }, () => Array.from({ length: 32 }, () => rnd() < 0.25 ? 'a' : '.').join('')), 1);
  }
  {
    let s = 1; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    checkExact('noise40', Array.from({ length: 40 }, () => Array.from({ length: 40 }, () => rnd() < 0.33 ? 'a' : '.').join('')), 1);
  }
  {
    let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    checkExact('noise256', Array.from({ length: 256 }, () => Array.from({ length: 256 }, () => rnd() < 0.25 ? 'a' : '.').join('')), 1);
  }
  // The shipped editor foe Bell-Flayed with 100 extra detail pixels (crossed the old 192 cap).
  // The drawing is read live (a copy may hold an edited Bell-Flayed), so the added pixels
  // are taken from every transparent cell in scan order, not a fixed stride whose cells
  // an edited drawing may already have filled; and a drawing with fewer than 100
  // transparent cells left simply has no dense variant to add.
  const bell = CUSTOM.sprites.bell_flayed;
  assert.ok(bell, 'the shipped Bell-Flayed drawing exists');
  const b0 = visibleRows(bell)[0];
  {
    // The dense case always runs (V4-tests-4): as many detail pixels as the drawing
    // has transparent cells for, up to 100 — never silently absent. The precondition
    // is asserted either way: the shipped drawing has transparent cells to detail.
    const transparent = b0.join('').split('').filter(ch => ch === '.').length;
    assert.ok(transparent > 0, 'Bell-Flayed has transparent cells for the dense detail case (precondition)');
    const grid = b0.map(r => [...r]);
    const want = Math.min(100, transparent);
    let added = 0;
    for (let y = 0; y < grid.length && added < want; y++) for (let x = 0; x < grid[0].length && added < want; x++) {
      if (grid[y][x] === '.') { grid[y][x] = 'a'; added++; }
    }
    assert.equal(added, want, `added ${want} detail pixels to Bell-Flayed`);
    checkExact('bell_plus_detail', grid.map(r => r.join('')), 1);
  }
  // Random drawings: every rectangle is opaque, coverage is exact and overlap-free.
  let seed = 424242;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
  let checked = 0;
  for (let t = 0; t < 120; t++) {
    const W = 1 + Math.floor(rnd() * 16), H = 1 + Math.floor(rnd() * 16);
    const density = 0.05 + rnd() * 0.9;
    const rows = Array.from({ length: H }, () => Array.from({ length: W }, () => rnd() < density ? 'a' : '.').join(''));
    if (!rows.some(r => r.includes('a'))) continue;
    const size = 1 + Math.floor(rnd() * 4);
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
    const kind = `r3_rand_exact_${t}`;
    defineCustomFoeShapes(kind, { sprite, size, air: false, frame: () => 0, threat: () => true });
    const e = { kind, x: 100 + rnd() * 20, y: 200 + rnd() * 20, w: 10 + Math.floor(rnd() * 8), h: 10 + Math.floor(rnd() * 8), dir: 1 };
    const boxes = hurtBoxes(e, world);
    const st = gridStats(e, sprite, size, boxes);
    assert.ok(boxes.length > 0, `random ${t}: has boxes`);
    assert.equal(st.coverage, 1, `random ${t}: every visible pixel is covered`);
    assert.equal(st.transparent, 0, `random ${t}: transparent ${(st.transparent * 100).toFixed(1)}%`);
    assert.equal(st.maxRectTransparent, 0, `random ${t}: worst rect ${(st.maxRectTransparent * 100).toFixed(1)}% transparent`);
    assert.equal(st.overlapCells, 0, `random ${t}: overlap ${st.overlapCells} cells`);
    checked++;
  }
  assert.ok(checked >= 100, `checked enough random drawings (got ${checked})`);
});

test('custom hitboxes: forced idle shape-warm pass drains within a time budget and continues on a short timer (R-ANIM-11 / R-PLAY-7)', () => {
  const prevIdle = globalThis.requestIdleCallback;
  const prevTimeout = globalThis.setTimeout;
  const nowDesc = Object.getOwnPropertyDescriptor(performance, 'now');
  let now = 0;
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true });
  const idle = [], timers = [];
  let reads = 0;
  const tick = () => { now += 2; };
  const frames = new Proxy(Array.from({ length: 12 }, () => ['aa', 'aa']), {
    get(t, prop, recv) {
      if (typeof prop === 'string' && /^(0|[1-9]\d*)$/.test(prop)) { reads++; tick(); }
      return Reflect.get(t, prop, recv);
    },
  });
  globalThis.requestIdleCallback = (cb, opts) => { idle.push({ cb, opts }); return idle.length; };
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames, fps: 6 };
    defineCustomFoeShapes('r3_warm_budget', { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
    assert.equal(idle.length, 1, 'registration schedules one idle warm pass');
    assert.equal(idle[0].opts && idle[0].opts.timeout, 2000, 'the idle callback keeps its 2 s timeout');
    // Each frame costs 2 ms of fake time. A forced (didTimeout) pass has no idle time but drains
    // within the same 8 ms real-time budget as the cast warm: 4 frames, not 1.
    idle.shift().cb({ didTimeout: true, timeRemaining: () => 0 });
    assert.equal(reads, 4, `one forced idle pass baked ${reads} frames within the 8 ms budget (old code baked 1)`);
    assert.equal(idle.length, 0, 'no 2 s idle callback is queued after a forced pass');
    assert.equal(timers.length, 1, 'a second pass is scheduled on a short timer instead of waiting 2 s');
    assert.equal(timers[0].ms, 16, 'timer fallback slice is 16 ms');
    timers.shift().fn();
    assert.equal(reads, 8, 'the short timer pass bakes the next frames within its own budget');
    assert.equal(timers.length, 1, 'another short timer is queued while frames remain');
    timers.shift().fn();
    assert.equal(reads, 12, 'all 12 frames are warmed');
    assert.equal(timers.length, 0, 'no timer is left once the warm queue is drained');
    // A query on a warmed frame hits the raster cache (only the frame-0 dimension read remains).
    const before = reads;
    const boxes = hurtBoxes({ kind: 'r3_warm_budget', x: 100, y: 200, w: 10, h: 10, dir: 1 }, world);
    assert.ok(boxes.length > 0, 'the warmed drawing has hurtboxes');
    assert.equal(reads, before + 1, 'a warmed frame query reads no pixel rows');
    // A normal idle pass still follows the idle deadline and bakes within its 8 ms slice.
    defineCustomFoeShapes('r3_warm_idle_budget', { sprite: { palette: { '.': null, a: '#ffca42' }, frames: [['aa', 'aa'], ['aa', 'aa']], fps: 6 }, size: 1, air: false, frame: () => 0, threat: () => true });
    assert.equal(idle.length, 1, 'the normal idle schedule uses requestIdleCallback');
    idle.shift().cb({ didTimeout: false, timeRemaining: () => 100 });
    assert.equal(timers.length, 0, 'a normal idle pass needs no timer fallback');
  } finally {
    warmCustomFoeShapes('r3_warm_budget');
    warmCustomFoeShapes('r3_warm_idle_budget');
    globalThis.setTimeout = prevTimeout;
    if (prevIdle === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevIdle;
    if (nowDesc) Object.defineProperty(performance, 'now', nowDesc); else delete performance.now;
  }
});

test('custom hitboxes: placed rects are cached per enemy, role and placement (R-GAMEPLAY-9 / R-ART-13)', () => {
  const sprite = {
    palette: { '.': null, a: '#ffca42' },
    frames: [
      ['aa..', 'aaaa', '.aa.'],
      ['..a.', '.aaa', 'aa..'],
    ],
    fps: 6,
  };
  defineCustomFoeShapes('r4_cache_foe', { sprite, size: 2, air: false, frame: e => e.fi || 0, threat: () => true });
  const e = { kind: 'r4_cache_foe', fi: 0, x: 100, y: 200, w: 10, h: 10, dir: 1 };
  const h1 = hurtBoxes(e, world);
  assert.ok(h1.length > 0, 'the drawing has hurtboxes');
  const h2 = hurtBoxes(e, world);
  assert.equal(h2, h1, 'repeated hurtBoxes at the same placement reuses the cached placed rect array');
  const a1 = attackBoxes(e, world), a2 = attackBoxes(e, world);
  assert.equal(a2, a1, 'repeated attackBoxes at the same placement reuses the cached placed rect array');
  assert.deepEqual(a1, h1, 'a threatening custom foe has the same attack and hurt shapes');
  // A second enemy object has its own placement entry.
  const other = hurtBoxes({ ...e }, world);
  assert.notEqual(other, h1, 'another enemy does not share the first enemy cache slot');
  assert.deepEqual(other, h1);

  // Moving the enemy must not return stale rects.
  const before = h1.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
  e.x += 6;
  const moved = hurtBoxes(e, world);
  assert.notEqual(moved, h1, 'a moved enemy gets freshly placed rects');
  assert.deepEqual(moved, before.map(b => ({ ...b, x: b.x + 6 })), 'moved rects are the old shape shifted by 6 px');
  // A facing change mirrors the placement instead of reusing the old direction.
  e.dir = -1;
  const flipped = hurtBoxes(e, world);
  assert.notEqual(flipped, moved, 'a facing change gets a new placement');
  const area = arr => arr.reduce((n, b) => n + b.w * b.h, 0);
  assert.equal(area(flipped), area(before), 'the mirrored shape keeps the same area');
  assert.notDeepEqual(flipped, moved, 'the mirrored placement is not the unflipped rects');
  // A frame change uses the new frame drawing, not the cached shape of the old frame.
  e.dir = 1;
  const frame0 = hurtBoxes(e, world);
  e.fi = 1;
  const frame1 = hurtBoxes(e, world);
  assert.notEqual(frame1, frame0, 'a frame change places the new frame');
  assert.notDeepEqual(frame1, frame0, 'the two frames have different shapes');
  // The cached array stays a plain rect array with the grid index under it.
  assert.equal(pointInBoxes(h1, before[0].x + 1, before[0].y + 1, 0), true, 'cached boxes still answer grid queries');
});

test('custom hitboxes: cold build and cached queries stay bounded on 256x256 and 512x512 noise drawings (R-GAMEPLAY-9 / R-ART-13)', () => {
  const noise = (size, seed) => {
    let s = seed;
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    return Array.from({ length: size }, () => Array.from({ length: size }, () => rnd() < 0.25 ? 'a' : '.').join(''));
  };
  for (const [size, seed] of [[256, 7], [512, 11]]) {
    const rows = noise(size, seed);
    const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
    const kind = `r4_cold_noise_${size}`;
    defineCustomFoeShapes(kind, { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
    const e = { kind, x: 100, y: 200, w: 10, h: 10, dir: 1 };
    const c0 = process.cpuUsage();
    const boxes = hurtBoxes(e, world);
    const c1 = process.cpuUsage();
    const coldMs = ((c1.user + c1.system) - (c0.user + c0.system)) / 1000;
    assert.ok(boxes.length > 0 && boxes.length <= size * size, `${size}: exact cover count is bounded by the drawing (got ${boxes.length})`);
    // Exact cover at both sizes: every opaque cell covered exactly once, no transparent cell.
    const imgW = size, imgH = size;
    const ax = Math.round(e.x + e.w / 2), ay = Math.round(e.y + e.h - imgH / 2 + 1);
    const left = ax - imgW / 2, top = ay - imgH / 2;
    const cover = new Uint8Array(size * size);
    for (const b of boxes) {
      const gx = Math.round(b.x - left), gy = Math.round(b.y - top);
      assert.ok(Math.abs(b.x - left - gx) < 1e-9 && Math.abs(b.y - top - gy) < 1e-9, `${size}: rect on drawing grid`);
      assert.ok(b.w > 0 && b.h > 0, `${size}: positive rect`);
      const gw = Math.round(b.w), gh = Math.round(b.h);
      assert.equal(gw, b.w, `${size}: integer rect width`);
      assert.equal(gh, b.h, `${size}: integer rect height`);
      assert.ok(gx >= 0 && gy >= 0 && gx + gw <= size && gy + gh <= size, `${size}: rect inside the drawing`);
      for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) {
        assert.equal(rows[y][x], 'a', `${size}: rect covers an opaque cell only (${x},${y})`);
        assert.equal(cover[y * size + x], 0, `${size}: no cell is covered twice (${x},${y})`);
        cover[y * size + x] = 1;
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      assert.equal(cover[y * size + x], rows[y][x] === 'a' ? 1 : 0, `${size}: exact coverage at (${x},${y})`);
    }
    // Cold build is linear O(W*H + rects); generous CPU ceilings that still catch a superlinear
    // build or a return to the old greedy fallback (the 256 ceiling matches the existing 400 ms
    // test in spirit, tightened after the compact flat-run build; 512 is a 4x larger drawing).
    const coldLimit = size === 256 ? 200 : 400;
    assert.ok(coldMs < coldLimit, `${size}: cold first hurtBoxes used ${coldMs.toFixed(0)} ms CPU (max ${coldLimit})`);
    // Repeated queries reuse the cached placed rect array and do not re-place 11k / 44k rects.
    assert.equal(hurtBoxes(e, world), boxes, `${size}: repeated hurtBoxes reuses the cached array`);
    assert.equal(attackBoxes(e, world), attackBoxes(e, world), `${size}: repeated attackBoxes reuses the cached array`);
    const c2 = process.cpuUsage();
    for (let i = 0; i < 2000; i++) hurtBoxes(e, world);
    const c3 = process.cpuUsage();
    const repMs = ((c3.user + c3.system) - (c2.user + c2.system)) / 1000;
    assert.ok(repMs < 100, `${size}: 2000 cached hurtBoxes used ${repMs.toFixed(1)} ms CPU (max 100; old code re-placed every rect each call)`);
  }
});

test('custom hitboxes: hidden hit-blink frames have no hurtbox or attack box (R-ART-ACTORS-9)', () => {
  // The drawer hides the drawing on odd hurt-blink ticks when the drawing has no hurt frames
  // (js/works/foes/roles.js render + foeDrawFrame). The hitbox provider must follow the same
  // frame answer: no invisible hurt/attack box while the foe is not drawn.
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [['aaaa', 'aaaa', 'aaaa']], fps: 6 };
  let hidden = false;
  defineCustomFoeShapes('r2_hidden_hook', {
    sprite, size: 1, air: false, frame: () => 0, hide: () => hidden, threat: () => true,
  });
  const direct = enemy('r2_hidden_hook');
  assert.ok(hurtBoxes(direct, world).length > 0, 'drawn frame has a hurtbox');
  hidden = true;
  assert.deepEqual(hurtBoxes(direct, world), [], 'hidden frame has no hurtbox');
  assert.deepEqual(attackBoxes(direct, world), [], 'hidden frame has no attack box (not a movement-box fallback)');

  // The real registration path (registerCustomFoe) reads the same foeDrawFrame the renderer uses.
  const plain = { palette: { '.': null, a: '#ffca42' }, frames: [['aaaa', 'aaaa', 'aaaa']], fps: 6 };
  const tagged = {
    palette: { '.': null, a: '#ffca42' },
    frames: [['aaaa', 'aaaa', 'aaaa'], ['aa..', 'aa..', 'aa..']],
    tags: { idle: [0, 0], hurt: [1, 1] },
    fps: 6,
  };
  CUSTOM.sprites.r2_blink_foe = plain;
  CUSTOM.sprites.r2_blink_tagged = tagged;
  try {
    registerCustomFoe('4', { name: 'Blink foe', base: 'crawler', hp: 3, sprite: 'r2_blink_foe', size: 1, air: false });
    const e = { kind: 'wk_custom4', x: 100, y: 200, w: 10, h: 10, dir: 1, animT: 0, state: 'idle', vx: 0, vy: 0 };
    for (let tick = 0; tick < 4; tick++) {
      e.hurtT = tick * 0.025 + 0.01; // 0.01 drawn, 0.035 hidden, 0.06 drawn, 0.085 hidden
      const fr = foeDrawFrame(plain, e);
      const hurt = hurtBoxes(e, world), atk = attackBoxes(e, world);
      if (fr.hide) {
        assert.deepEqual(hurt, [], `hurtT=${e.hurtT}: hidden blink frame has no hurtbox`);
        assert.deepEqual(atk, [], `hurtT=${e.hurtT}: hidden blink frame has no attack box`);
      } else {
        assert.ok(hurt.length > 0, `hurtT=${e.hurtT}: drawn frame has a hurtbox`);
        assert.ok(atk.length > 0, `hurtT=${e.hurtT}: drawn frame has an attack box`);
      }
    }
    registerCustomFoe('3', { name: 'Tagged foe', base: 'crawler', hp: 3, sprite: 'r2_blink_tagged', size: 1, air: false });
    const t = { kind: 'wk_custom3', x: 100, y: 200, w: 10, h: 10, dir: 1, animT: 5, state: 'idle', vx: 0, vy: 0, hurtT: 0.035 };
    assert.equal(foeDrawFrame(tagged, t).hide, false, 'a drawing with hurt frames is never blinked away');
    assert.ok(hurtBoxes(t, world).length > 0, 'the hurt frame keeps its hurtbox');
  } finally {
    delete CUSTOM.sprites.r2_blink_foe;
    delete CUSTOM.sprites.r2_blink_tagged;
  }
});
