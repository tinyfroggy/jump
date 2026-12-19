// R5-1: the four Works plate caches (LOOK terrain, LOOK state, Astra intake light,
// Astra edge shadow) each had an independent 32 MiB budget — a 128 MiB ceiling with
// nothing bounding the sum, on top of the env caches. They now share one global byte
// budget (64 MiB: B1's own terrain+state+intake working set plus its B2/B5 neighbours
// still fit, so district backtracks do not repaint — R3-2), on top of the per-cache
// 32 MiB caps. Re-setting an existing key also promotes it (suspicion S-b: the old
// Map.set kept the stale LRU position, so eviction could drop the just-written plate).
//
// Integration assertions run before the isolated-budget unit test, which uses its own
// budget object and therefore cannot pollute the shared Works registry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { SCENES, sceneTerrain, drawSceneBack } from '../../../js/works/view/look.js';
import {
  makePlateBudget, makePlateCache, plateGet, plateSet,
  PLATE_GLOBAL_BUDGET_BYTES, PLATE_PER_CACHE_BYTES, worksPlateBudget,
} from '../../../js/works/art/plate-cache.js';
import { canvasBytes } from '../../../js/core/art.js';

const cam0 = { x: 0, y: 0 };
const deep = () => new Proxy(function () {}, {
  get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()),
  apply: () => deep(), set: () => true,
});

test('R5-1: a B1 -> B2 -> B5 district chain fits the shared budget (backtracks stay warm)', () => {
  const sims = [];
  const visit = id => {
    const s = worksSim(id); sims.push(s);
    sceneTerrain(s.world.level, s.world, cam0, SCENES[id]);
    drawSceneBack(deep(), s.world, cam0, SCENES[id]);
    return s;
  };
  try {
    const b1 = visit('B1');
    const b1Terrain = sceneTerrain(b1.world.level, b1.world, cam0, SCENES.B1);
    visit('B2');
    visit('B5');
    assert.ok(worksPlateBudget.bytes <= PLATE_GLOBAL_BUDGET_BYTES,
      `shared Works plate bytes ${worksPlateBudget.bytes} within the global cap`);
    assert.equal(sceneTerrain(b1.world.level, b1.world, cam0, SCENES.B1), b1Terrain,
      'B1 terrain retained across B2/B5 (R3-2 working set fits the global budget)');
  } finally { for (const s of sims) works.leaveWorks(s.world); }
});

test('R5-1: touring many rooms keeps the shared Works plate total within the global cap', () => {
  for (const id of ['A1', 'A3', 'A6', 'A8', 'B3', 'B4', 'B7', 'B8', 'C2', 'C4', 'C6', 'C9', 'A5', 'C3', 'C7']) {
    const s = worksSim(id);
    try {
      sceneTerrain(s.world.level, s.world, cam0, SCENES[id]);
      drawSceneBack(deep(), s.world, cam0, SCENES[id]);
    } finally { works.leaveWorks(s.world); }
  }
  assert.ok(worksPlateBudget.bytes <= PLATE_GLOBAL_BUDGET_BYTES,
    `shared Works plate bytes ${worksPlateBudget.bytes} <= ${PLATE_GLOBAL_BUDGET_BYTES} after a tour`);
  assert.ok(PLATE_GLOBAL_BUDGET_BYTES < 4 * PLATE_PER_CACHE_BYTES,
    'the global cap is below the old four independent 32 MiB budgets summed');
});

test('R6-2: canvasBytes counts canvases in Maps/Sets and beside a .canvas, once each', () => {
  const c = (w, h) => ({ width: w, height: h, getContext: () => ({}) });
  const big = c(100, 100), small = c(50, 50); // 40000 and 10000 bytes at 4 B/px
  assert.equal(canvasBytes({ canvas: big, other: small }), 50000, 'a sibling canvas beside .canvas is counted (the .canvas early-return dropped it)');
  assert.equal(canvasBytes({ m: new Map([['k', big]]) }), 40000, 'a canvas held in a Map is counted');
  assert.equal(canvasBytes({ s: new Set([big]) }), 40000, 'a canvas held in a Set is counted');
  assert.equal(canvasBytes(new Map([['a', big], ['b', small]])), 50000, 'a top-level Map of canvases is counted');
  assert.equal(canvasBytes([new Set([big]), { x: small }]), 50000, 'Map/Set canvases nested in arrays/objects are counted');

  const shared = { a: big, b: big };
  shared.self = shared;
  assert.equal(canvasBytes(shared), 40000, 'a shared canvas is counted once and cycles terminate');

  // Plane-helper shape (canvas plus frame `f` and context `g`): counted once through .canvas; its frame/context
  // refs point at the whole world and must never be walked into.
  const plane = { canvas: big, g: { canvas: big }, f: { level: { canvas: small } }, w: 100, h: 100 };
  assert.equal(canvasBytes(plane), 40000, 'plane helper counts its canvas once, without walking f/g into the world');
  assert.equal(canvasBytes({ planes: [plane] }), 40000, 'a bake state of plane helpers counts each plane canvas once');

  // A canvas carrying another canvas as an expando (look.js ECHO.rim pattern).
  const host = c(10, 10);
  host.rim = small;
  assert.equal(canvasBytes(host), 400 + 10000, 'a canvas held as an expando of another canvas is counted');

  // Budget consequence: a Map-held oversized plate is accounted, so a second entry evicts it.
  const budget = makePlateBudget(4096);
  const a = makePlateCache(budget, 2048), b = makePlateCache(budget, 2048);
  const held = { m: new Map([['k', big]]) };
  plateSet(a, 'held', held);
  assert.equal(plateGet(a, 'held'), held, 'a lone oversized plate is still kept');
  plateSet(b, 'small', c(16, 16));
  assert.ok(plateGet(b, 'small') !== undefined, 'just-inserted small plate survives');
  assert.equal(plateGet(a, 'held'), undefined, 'Map-held plate was byte-accounted (40000 > 4096 budget) and evicted');
});

test('R5-1 unit: the shared budget evicts the globally oldest plate across caches and promotes re-sets', () => {
  const budget = makePlateBudget(4 * 1024 * 1024); // 4 MiB global, isolated from the game registry
  const a = makePlateCache(budget, 4 * 1024 * 1024);
  const b = makePlateCache(budget, 4 * 1024 * 1024);
  const canvas = (w, h) => ({ width: w, height: h, getContext: () => ({}) }); // 512x512 = 1 MiB at 4 B/px
  const MB = 512 * 512 * 4;

  plateSet(a, 'a1', canvas(512, 512));
  plateSet(b, 'b1', canvas(512, 512));
  plateSet(a, 'a2', canvas(512, 512));
  plateSet(b, 'b2', canvas(512, 512));
  assert.equal(budget.bytes, 4 * MB, 'four 1 MiB plates fill the budget exactly');

  // Re-setting a1 promotes it: the next insert must evict b1 (now the oldest), not a1.
  const a1new = canvas(512, 512);
  plateSet(a, 'a1', a1new);
  plateSet(b, 'b3', canvas(512, 512));
  assert.equal(plateGet(a, 'a1'), a1new, 're-set plate promoted and retained');
  assert.equal(plateGet(b, 'b1'), undefined, 'globally oldest plate evicted across caches');
  assert.equal(plateGet(b, 'b2') !== undefined, true, 'younger plates retained');
  assert.ok(budget.bytes <= 4 * MB, 'global total stays within the shared budget');

  // A single plate larger than the whole budget is kept while it is the only entry
  // (evicting it would repaint it every frame) — the pre-existing single-plate rule.
  const huge = canvas(2048, 2048); // 16 MiB
  plateSet(a, 'huge', huge);
  assert.equal(plateGet(a, 'huge'), huge, 'a lone oversized plate is still kept');
});
