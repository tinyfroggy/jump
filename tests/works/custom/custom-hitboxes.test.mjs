// Editor-made (custom) foes' combat shapes (js/entities/hitboxes.js custom provider): blank or
// fully transparent frames must have no hurt/attack box (never the movement-box fallback), and
// every visible pixel of a drawing must be covered by a bounded number of rectangles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineCustomFoeShapes, warmCustomFoeShapes, hurtBoxes, attackBoxes, pointInBoxes } from '../../../js/entities/hitboxes.js';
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
  let maxRectTransparent = 0, area = 0;
  for (const b of boxes) {
    const gx0f = (b.x - left) / size, gy0f = (b.y - top) / size, gwf = b.w / size, ghf = b.h / size;
    assert.ok(Math.abs(gx0f - Math.round(gx0f)) < 1e-9 && Math.abs(gy0f - Math.round(gy0f)) < 1e-9
      && Math.abs(gwf - Math.round(gwf)) < 1e-9 && Math.abs(ghf - Math.round(ghf)) < 1e-9, `rect ${JSON.stringify(b)} is on drawing cells`);
    const gx0 = Math.round(gx0f), gy0 = Math.round(gy0f), gw = Math.round(gwf), gh = Math.round(ghf);
    assert.ok(gx0 >= 0 && gy0 >= 0 && gx0 + gw <= W && gy0 + gh <= H, `rect ${JSON.stringify(b)} stays inside the drawing`);
    let opaque = 0;
    for (let y = gy0; y < gy0 + gh; y++) for (let x = gx0; x < gx0 + gw; x++) {
      if (rows[y][x] === 'a') opaque++;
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

test('custom hitboxes: first-query raster cover of a 256x256 drawing is fast (R-ART-8)', () => {
  let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
  const rows = Array.from({ length: 256 }, () => Array.from({ length: 256 }, () => rnd() < 0.25 ? 'a' : '.').join(''));
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_perf_256', { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_perf_256');
  const c0 = process.cpuUsage();
  const boxes = hurtBoxes(e, world);
  const cpu = process.cpuUsage(c0);
  const cpuMs = (cpu.user + cpu.system) / 1000;
  assert.ok(boxes.length > 0 && boxes.length <= 128, `bounds the rectangle count (got ${boxes.length})`);
  // The old O(16 * W^2 * H) greedy cover took ~700-1055 ms on this machine for one query; the
  // optimised cover is well under 100 ms, so 400 ms catches a return to the old cost without
  // failing under normal test load.
  assert.ok(cpuMs < 400, `first hurtBoxes query on a 256x256 drawing used ${cpuMs.toFixed(0)} ms CPU (max 400)`);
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
