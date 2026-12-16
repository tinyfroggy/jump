// Render QA campaign 7 regression tests (R7-1, R7-2, R7-3).
// R7-1: returning to B1 after the B1..B5 chain repainted it synchronously (~80 ms)
// because the shared plate budget (64 MiB) was smaller than the chain's working
// set (~72 MiB measured with the Node harness), so B5's insert evicted B1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import {
  SCENES, sceneTerrain, drawSceneBack, warmScenePlates, registerPlateWarmer,
} from '../../../js/works/view/look.js';
import { worksPlateBudget, PLATE_GLOBAL_BUDGET_BYTES } from '../../../js/works/art/plate-cache.js';

const cam0 = { x: 0, y: 0 };
const deep = () => new Proxy(function () {}, {
  get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()),
  apply: () => deep(), set: () => true,
});

// Runs first in this file: it fills the shared plate budget with the B chain, and
// the warm test below relies on that saturated-but-fitting state.
test('R7-1: B1 plates stay cached across the B1..B5 chain (backtrack is a hit, not a repaint)', () => {
  const sims = [];
  // One terrain fetch per visit, like the renderer's per-frame fetch in the room
  // before the player leaves: a second fetch here would promote B1's entry and
  // mask the eviction the browser probe measured.
  const visit = id => {
    const s = worksSim(id); sims.push(s);
    const terrain = sceneTerrain(s.world.level, s.world, cam0, SCENES[id]);
    drawSceneBack(deep(), s.world, cam0, SCENES[id]);
    return terrain;
  };
  try {
    const b1Terrain = visit('B1');
    for (const id of ['B2', 'B3', 'B4', 'B5']) visit(id);
    assert.ok(worksPlateBudget.bytes <= PLATE_GLOBAL_BUDGET_BYTES,
      `shared plate bytes ${worksPlateBudget.bytes} within the global cap`);
    const back = worksSim('B1'); sims.push(back);
    let bakes = 0;
    const scene = SCENES.B1, origBake = scene.bake;
    scene.bake = f => { bakes++; return origBake(f); };
    try {
      assert.equal(sceneTerrain(back.world.level, back.world, cam0, SCENES.B1), b1Terrain,
        'B1 terrain still cached after B2..B5 (the QA probe measured a full repaint here)');
      drawSceneBack(deep(), back.world, cam0, SCENES.B1);
    } finally { scene.bake = origBake; }
    assert.equal(bakes, 0, 'B1 scene state still cached after B2..B5 (no bake on backtrack)');
  } finally { for (const s of sims) works.leaveWorks(s.world); }
});

test('R7-1: neighbour warm is not refused once the B chain fits the budget', () => {
  // warmScenePlates refused to warm above (global - 16 MiB); with the chain larger
  // than the old 64 MiB cap the budget sat above the 48 MiB warm threshold, so the
  // idle warm that makes door crossings cheap never ran in the B district.
  // Runs right after the chain test above, while the budget holds the chain.
  const calls = [];
  registerPlateWarmer((world, id) => calls.push(id));
  const s = worksSim('B1');
  try {
    assert.equal(warmScenePlates(s.world, 'B2'), true, 'warm allowed with the chain cached');
    assert.deepEqual(calls, ['B2'], 'warmer ran for the neighbour');
  } finally { works.leaveWorks(s.world); }
});

// --- R7-2: a wall break / shutter flip must not repaint whole room plates -----
// Breaking one cracked wall changed the full grid signature, which was part of
// every plate key (terrain, scene state, intake light), so all three room-sized
// plates repainted synchronously in the reveal frame (~61 ms in B2, ~34 ms for
// the B8 shutter flip in the QA probe). The fix: state bakes that cannot read the
// live grid drop the signature, and terrain/intake plates are patched in place
// in just the changed tiles instead of repainted whole.

test('R7-2: scene state is not rebaked when a cracked wall breaks (Astra/B6 bakes cannot read the live grid)', () => {
  assert.equal(SCENES.B2.bakeGridSensitive, false, 'Astra bake declares grid-insensitivity');
  assert.equal(SCENES.B8.bakeGridSensitive, false, 'Astra bake declares grid-insensitivity');
  assert.equal(SCENES.B6.bakeGridSensitive, false, 'B6 bake declares grid-insensitivity');
  const s = worksSim('B2');
  const scene = SCENES.B2;
  let bakes = 0;
  const origBake = scene.bake;
  scene.bake = f => { bakes++; return origBake(f); };
  try {
    sceneTerrain(s.world.level, s.world, cam0, scene);
    drawSceneBack(deep(), s.world, cam0, scene);
    assert.ok(bakes <= 1, 'state baked at most once on entry (B2 may be cached by the R7-1 chain test)');
    bakes = 0;
    const w = s.world.level.cracked.find(o => !o.broken);
    assert.ok(w, 'B2 has an unbroken cracked wall');
    s.world.level.breakWall(w);
    sceneTerrain(s.world.level, s.world, cam0, scene);
    drawSceneBack(deep(), s.world, cam0, scene);
    assert.equal(bakes, 0, 'wall break does not rebake the scene state');
  } finally { scene.bake = origBake; works.leaveWorks(s.world); }
});

test('R7-2: a wall break patches the terrain plate tiles instead of repainting the room', () => {
  const s = worksSim('B2');
  const scene = SCENES.B2;
  assert.equal(typeof scene.terrainPatch, 'function', 'Astra terrain supports tile patching');
  let terrains = 0;
  const origTerrain = scene.terrain, origPatch = scene.terrainPatch;
  const patched = [];
  scene.terrain = f => { terrains++; return origTerrain(f); };
  scene.terrainPatch = (f, canvas, cells) => { patched.push(...cells); return origPatch(f, canvas, cells); };
  try {
    const c1 = sceneTerrain(s.world.level, s.world, cam0, scene);
    const afterIntro = terrains;
    // Not the first wall, and flipped directly (no cascade): the state test above
    // broke the col-4 wall run through breakWall, whose cascade would land this
    // level on that same already-cached signature.
    const w = [...s.world.level.cracked].reverse().find(o => !o.broken);
    assert.ok(w, 'B2 has another unbroken cracked wall');
    w.broken = true;
    s.world.level.kind[w.r * s.world.level.cols + w.c] = 0;
    s.world.level.solid[w.r * s.world.level.cols + w.c] = 0;
    const c2 = sceneTerrain(s.world.level, s.world, cam0, scene);
    assert.equal(c2, c1, 'terrain plate is patched in place and re-keyed (no copy, no repaint)');
    assert.equal(terrains, afterIntro, 'no full terrain repaint on wall break');
    assert.ok(patched.some(([c, r]) => c === w.c && r === w.r),
      `patch covers the broken wall cell (${w.c},${w.r}); patched ${patched.length} tiles`);
  } finally { scene.terrain = origTerrain; scene.terrainPatch = origPatch; works.leaveWorks(s.world); }
});

test('R7-2: opening the B8 shutter patches the terrain plate instead of repainting the room', () => {
  const s = worksSim('B8'); // cond: { H: 'shutter:B1' }
  const scene = SCENES.B8;
  let terrains = 0;
  const origTerrain = scene.terrain, origPatch = scene.terrainPatch;
  const patched = [];
  scene.terrain = f => { terrains++; return origTerrain(f); };
  scene.terrainPatch = (f, canvas, cells) => { patched.push(...cells); return origPatch(f, canvas, cells); };
  try {
    const c1 = sceneTerrain(s.world.level, s.world, cam0, scene);
    const afterIntro = terrains;
    const hCells = [];
    s.world.works.info.def.map.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === 'H') hCells.push([c, r]);
    });
    assert.ok(hCells.length > 0, 'B8 has authored shutter cells');
    s.world.works.flags.add('shutter:B1');
    works.devEnterRoom(s.world, 'B8');
    const c2 = sceneTerrain(s.world.level, s.world, cam0, scene);
    assert.equal(c2, c1, 'terrain plate is patched in place on shutter flip');
    assert.equal(terrains, afterIntro, 'no full terrain repaint on shutter flip');
    assert.ok(hCells.some(([c, r]) => patched.some(([pc, pr]) => pc === c && pr === r)),
      'patch covers at least one former shutter cell');
  } finally { scene.terrain = origTerrain; scene.terrainPatch = origPatch; works.leaveWorks(s.world); }
});

test('R7-2 unit: gridSnapshot/gridDirtyCells find exactly the changed cells', async () => {
  const { gridSnapshot, gridDirtyCells } = await import('../../../js/works/art/grid.js');
  const level = {
    cols: 4, rows: 3,
    glyph: ['####', '#X.#', '####'],
    kind: new Array(12).fill(1), cracked: [{ c: 1, r: 1, broken: false }],
    solid: new Array(12).fill(1),
  };
  level.kind[5] = 4; // the cracked cell's kind
  const snap = gridSnapshot(level);
  assert.deepEqual(gridDirtyCells(snap, level), [], 'no change, no dirty cells');
  level.cracked[0].broken = true; level.kind[5] = 0; level.solid[5] = 0;
  assert.deepEqual(gridDirtyCells(snap, level), [[1, 1]], 'broken wall cell is dirty');
  const snap2 = gridSnapshot(level);
  level.glyph = ['####', '#..#', '####'];
  assert.deepEqual(gridDirtyCells(snap2, level), [[1, 1]], 'glyph change is dirty');
  const resized = { ...level, cols: 5 };
  assert.equal(gridDirtyCells(snap2, resized), null, 'a resize cannot be patched (full repaint)');
});

test('R7-2 unit: paintEdgeShadows can paint only the given tiles (the intake patch path)', async () => {
  const { paintEdgeShadows } = await import('../../../js/works/art/astra/lighting.js');
  const solid = (c, r) => r === 5 || c === 0;
  const grid = { cols: 10, rows: 6, tile: 16, id: 'B2', solid, kind: (c, r) => solid(c, r) ? 'solid' : 'air' };
  const boxesFor = tiles => {
    const boxes = [];
    paintEdgeShadows({ box: (...a) => boxes.push(a) }, grid, tiles);
    return boxes;
  };
  const all = boxesFor(undefined);
  const one = boxesFor([[5, 5]]);
  assert.ok(one.length > 0, 'the floor tile paints its exposed-edge shadows');
  assert.ok(one.length < all.length, 'patch paints fewer tiles than the full pass');
  for (const [, x, y, w, h] of one) {
    assert.ok(x >= 80 && x < 96 && y >= 57 && y <= 110,
      `shadow box (${x},${y},${w},${h}) stays within the tile's spill bounds`);
  }
});

// --- R7-3: boss sprite warming must not bake a frame per drawn frame ----------
// Each mini-boss actor baked one whole sprite frame (~12 ms) on every drawn
// frame until all STATES×8 were baked, so the first ~40 frames of a fight ran
// at 13-16 ms. Warming now happens only in idle callbacks; the draw path bakes
// at most the frame it actually displays.

test('R7-3 unit: frame warmer bakes only in idle time, with a reserve and progress guarantee', async () => {
  const { makeFrameWarmer } = await import('../../../js/works/art/actors/warm.js');
  const ricQueue = [];
  const prevRic = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = cb => { ricQueue.push(cb); return ricQueue.length; };
  try {
    // No idle time yet: nothing bakes synchronously on schedule().
    const baked1 = [];
    const w1 = makeFrameWarmer([['a', 0], ['a', 1], ['b', 0]], (s, i) => baked1.push(s + i));
    assert.equal(w1.schedule(), true, 'warm scheduled');
    assert.deepEqual(baked1, [], 'schedule() bakes nothing synchronously');
    assert.equal(w1.pending, 3);
    // Idle with plenty of time: everything bakes, nothing reschedules.
    ricQueue.shift()({ didTimeout: false, timeRemaining: () => 1000 });
    assert.deepEqual(baked1, ['a0', 'a1', 'b0'], 'idle pass bakes all frames while time remains');
    assert.equal(w1.pending, 0);
    assert.equal(ricQueue.length, 0, 'no reschedule once done');
    assert.equal(w1.schedule(), false, 'schedule() is a no-op once done');

    // Idle with no time left: bake nothing, reschedule; a forced (timed-out)
    // pass bakes exactly one frame so progress is guaranteed.
    const baked2 = [];
    const w2 = makeFrameWarmer([['a', 0], ['a', 1], ['b', 0]], (s, i) => baked2.push(s + i));
    w2.schedule();
    ricQueue.shift()({ didTimeout: false, timeRemaining: () => 0 });
    assert.deepEqual(baked2, [], 'no bake when no idle time remains');
    assert.equal(ricQueue.length, 1, 'rescheduled after an empty idle pass');
    ricQueue.shift()({ didTimeout: true, timeRemaining: () => 0 });
    assert.deepEqual(baked2, ['a0'], 'timed-out pass bakes exactly one frame');
    assert.equal(ricQueue.length, 1, 'rescheduled after the forced frame');

    // No idle API (Node tests, older Safari): never scheduled, never baked here.
    delete globalThis.requestIdleCallback;
    const baked3 = [];
    const w3 = makeFrameWarmer([['a', 0]], (s, i) => baked3.push(s + i));
    assert.equal(w3.schedule(), false, 'no requestIdleCallback, no schedule');
    assert.deepEqual(baked3, [], 'nothing baked without idle time (on-demand frames still bake in frame())');
  } finally {
    if (prevRic === undefined) delete globalThis.requestIdleCallback;
    else globalThis.requestIdleCallback = prevRic;
  }
});

test('R7-3 follow-up: warming still progresses when idle slots are real but shorter than a bake', async () => {
  // In play the browser renders every frame, so idle slots are at most a few ms to
  // ~12 ms, while the reserve for a boss-frame bake starts at 14 ms. Without a
  // progress rule the warmer reschedules forever without baking (its callback runs,
  // so the timeout fallback never fires), and every pose bakes inside a fight frame.
  const { makeFrameWarmer } = await import('../../../js/works/art/actors/warm.js');
  const ricQueue = [];
  const prevRic = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = cb => { ricQueue.push(cb); return ricQueue.length; };
  try {
    const baked = [];
    const w = makeFrameWarmer([['a', 0], ['a', 1], ['b', 0]], (s, i) => baked.push(s + i));
    w.schedule();
    let passes = 0;
    while (ricQueue.length && passes < 40) { passes++; ricQueue.shift()({ didTimeout: false, timeRemaining: () => 10 }); }
    assert.equal(w.pending, 0, `all frames warm through 10 ms idle slots (baked ${baked.length} in ${passes} passes)`);
    assert.ok(passes <= 12, `warming finishes within a few passes per frame (${passes})`);
    // A slot with no time at all never forces a bake.
    const baked2 = [];
    const w2 = makeFrameWarmer([['a', 0]], (s, i) => baked2.push(s + i));
    w2.schedule();
    for (let i = 0; i < 10; i++) ricQueue.shift()({ didTimeout: false, timeRemaining: () => 0 });
    assert.deepEqual(baked2, [], 'zero-time idle slots never bake');
  } finally {
    if (prevRic === undefined) delete globalThis.requestIdleCallback;
    else globalThis.requestIdleCallback = prevRic;
  }
});

test('R7-3: drawing the Scrivener creates no warm-bake canvases after the displayed frame', async () => {
  const { BOSSES } = await import('../../../js/works/art/actors.js');
  assert.equal(typeof BOSSES.scrivener, 'function', 'scrivener actor registered');
  const prevCreate = globalThis.document.createElement;
  const prevRic = globalThis.requestIdleCallback;
  let creations = 0;
  const ricQueue = [];
  globalThis.document.createElement = tag => tag === 'canvas' ? (() => {
    creations++;
    const c = {
      width: 0, height: 0,
      getContext: () => (c.__ctx ??= {
        fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
        save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
        fillRect() {}, drawImage() {}, clearRect() {}, putImageData() {},
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      }),
    };
    return c;
  })() : { style: {}, getContext: () => ({}) };
  globalThis.requestIdleCallback = cb => { ricQueue.push(cb); return ricQueue.length; };
  try {
    const g = {
      fillStyle: '', globalAlpha: 1, save() {}, restore() {}, translate() {}, scale() {},
      drawImage() {}, fillRect() {}, setTransform() {},
    };
    const world = { t: 0, player: { w: 12, h: 16 } };
    const st = { A: { floorY: 100 }, bx: 0, face: 1, state: 'read', flash: 0, phase: 2 };
    assert.equal(BOSSES.scrivener(g, world, st, 0), true, 'scrivener drawn');
    const afterFirst = creations;
    assert.ok(afterFirst > 0, 'the displayed pose frame was baked on demand');
    for (let i = 0; i < 4; i++) BOSSES.scrivener(g, world, st, 0);
    assert.equal(creations, afterFirst,
      'no canvas baked per drawn frame (the warm bake moved to idle callbacks)');
    assert.ok(ricQueue.length >= 1, 'the remaining warm frames were scheduled for idle time');
  } finally {
    globalThis.document.createElement = prevCreate;
    if (prevRic === undefined) delete globalThis.requestIdleCallback;
    else globalThis.requestIdleCallback = prevRic;
  }
});
