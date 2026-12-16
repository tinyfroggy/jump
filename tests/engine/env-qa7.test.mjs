// Campaign 7 render regression (R7-7): the chapter env caches (rooms LRU + worker
// prebuilt) were count-capped only (3 + 6 entries), so large scene rooms retained
// ~64 MiB of canvases on top of the kit cache's own 32 MiB budget. The caches now
// share one measured canvas-byte budget (canvasBytes over the retained entries,
// re-measured when plates are built, since entries gain canvases lazily).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim } from '../support/harness.mjs'; // sets the canvas/document stubs env drawing needs

const env = await import('../../js/env/env.js');
const { ROOMS } = await import('../../js/chapter/rooms.js');
const { canvasBytes } = await import('../../js/core/art.js');

const deep = () => new Proxy(function () {}, {
  get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()),
  apply: () => deep(), set: () => true,
});
const g = deep(), cam = { x: 0, y: 0 };
const MiB = b => b / 1048576;

function freshLevel(id) {
  const def = ROOMS[id];
  return {
    def: { id }, glyph: def.map, cols: def.map[0].length, rows: def.map.length,
    solid: new Uint8Array(def.map[0].length * def.map.length),
  };
}
// Visit a room the way play does: a fresh level per entry, all three env draws.
function visit(id) {
  const level = freshLevel(id);
  const world = { level, t: 1, cam };
  env.drawEnvBack(g, world, cam);
  env.drawEnvWorldBack(g, world, cam);
  env.drawEnvWorldFront(g, world, cam);
  return level;
}

test('R7-7: chapter env caches share a measured byte budget below the old count-cap worst case', () => {
  const prev = { ...env.ENV_OPTS };
  try {
    Object.assign(env.ENV_OPTS, { detail: 'high', highContrast: false, parallax: 'full' });
    env.clearEnvCache();
    // The three largest scene rooms measured ~12.8 + 10.2 + 9.8 MiB retained each:
    // over a 32 MiB budget together, within the old 3-entry count cap.
    const l14 = visit('r14');
    const st14 = env.roomEnv(l14);
    visit('r05');
    visit('r12');
    assert.ok(typeof env.envCacheBytes === 'function', 'env.js exposes the measured retained bytes for tests/tools');
    assert.ok(typeof env.ENV_CACHE_BUDGET_BYTES === 'number', 'env.js exposes the shared byte budget');
    assert.ok(env.ENV_CACHE_BUDGET_BYTES <= 32 * 1024 * 1024,
      `shared chapter env budget ${MiB(env.ENV_CACHE_BUDGET_BYTES)} MiB is at most the kit budget alone, not 64 MiB of count caps`);
    const retained = env.envCacheBytes();
    assert.ok(retained <= env.ENV_CACHE_BUDGET_BYTES,
      `retained chapter env canvases ${MiB(retained).toFixed(1)} MiB within the ${MiB(env.ENV_CACHE_BUDGET_BYTES)} MiB budget after three large rooms`);
    // The oldest large room was byte-evicted (a fresh level for it rebuilds a new
    // entry) even though only three entries exist — the count cap alone kept it.
    const again = env.roomEnv(freshLevel('r14'));
    assert.notEqual(again, st14, 'r14 entry evicted by bytes after r05+r12, not retained by the count cap');
  } finally {
    Object.assign(env.ENV_OPTS, prev);
    env.clearEnvCache();
  }
});

test('R7-7 sibling: the current room alone over a small entry still caches (no repaint-every-frame)', () => {
  const prev = { ...env.ENV_OPTS };
  try {
    Object.assign(env.ENV_OPTS, { detail: 'high', highContrast: false, parallax: 'full' });
    env.clearEnvCache();
    const level = visit('r14');
    const again = env.roomEnv(freshLevel('r14'));
    assert.equal(again, env.roomEnv(level), 'the room just drawn is retained and hit on re-entry');
    assert.ok(canvasBytes(again) > 0, 'retained entry really holds its plates');
  } finally {
    Object.assign(env.ENV_OPTS, prev);
    env.clearEnvCache();
  }
});
