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
  const calls = [];
  registerPlateWarmer((world, id) => calls.push(id));
  const s = worksSim('B1');
  try {
    assert.equal(warmScenePlates(s.world, 'B2'), true, 'warm allowed with the chain cached');
    assert.deepEqual(calls, ['B2'], 'warmer ran for the neighbour');
  } finally { works.leaveWorks(s.world); }
});
