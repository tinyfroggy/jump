// R5-1 (env sibling): the env kit cache (js/env/kit.js) never evicted — warming every
// direction x zone x plane x key in the QA probe retained 12,069 canvases / 77.3 MB.
// The cache is now byte-budgeted with LRU promotion on hits, like the room plate
// caches. Direction switches already clear it in the shipped game; this bounds the
// cache even within one direction/session that touches many zones and planes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs';
import { envArt, clearKitCache, KIT_BUDGET_BYTES } from '../../js/env/kit.js';
import { DIRECTIONS } from '../../js/env/direction.js';
import { ZONES } from '../../js/env/zones.js';

// Fast-path bake canvases: createImageData returns a real-sized buffer so bake() takes
// its single putImageData path instead of per-pixel fillRect through the noop stub.
function fastCanvas(w, h) {
  const c = { width: w, height: h, getContext: () => ctx };
  const ctx = {
    fillStyle: '', createImageData: (ww, hh) => ({ data: new Uint8ClampedArray(ww * hh * 4), width: ww, height: hh }),
    putImageData() {}, fillRect() {}, drawImage() {}, save() {}, restore() {},
  };
  return c;
}
const realCreateElement = globalThis.document.createElement;
globalThis.document.createElement = tag => (tag === 'canvas' ? fastCanvas(0, 0) : { style: {}, getContext: () => ({}) });

const zone = Object.keys(ZONES)[0];
// One 64x64 frame per synthetic key: 16 KiB of canvas backing per cache entry.
const ENTRY = 64 * 64 * 4;
const CAP_ENTRIES = Math.floor(KIT_BUDGET_BYTES / ENTRY);
const rows = Array.from({ length: 64 }, () => '0'.repeat(64));
const def = { w: 64, h: 64, frames: [rows] };

test('R5-1: env kit cache stays within its byte budget and promotes hits', () => {
  const prevEnv = globalThis.window.SPRITES_ENV;
  const keys = Array.from({ length: CAP_ENTRIES + 200 }, (_, i) => `synth${i}`);
  const extras = Array.from({ length: 100 }, (_, i) => `synthExtra${i}`);
  globalThis.window.SPRITES_ENV = Object.fromEntries([...keys, ...extras].map(k => [k, def]));
  clearKitCache();
  try {
    const first = envArt(keys[0], zone, 'front', DIRECTIONS.A);
    assert.ok(first && first[0].width === 64, 'synthetic kit entry bakes');
    let f210, f300;
    for (let i = 1; i < keys.length; i++) {
      const f = envArt(keys[i], zone, 'front', DIRECTIONS.A);
      if (i === 210) f210 = f;
      if (i === 300) f300 = f;
    }
    const again0 = envArt(keys[0], zone, 'front', DIRECTIONS.A);
    assert.notEqual(again0, first, 'oldest entry was evicted once the budget filled (rebaked on demand)');

    // Promotion: touch entry 300 (still cached), then push 100 fresh entries through.
    // The promoted entry must survive; an untouched older neighbour must be gone.
    assert.equal(envArt(keys[300], zone, 'front', DIRECTIONS.A), f300, 'entry 300 still cached before the extras');
    for (const k of extras) envArt(k, zone, 'front', DIRECTIONS.A);
    assert.equal(envArt(keys[300], zone, 'front', DIRECTIONS.A), f300, 'promoted entry survives later inserts');
    assert.notEqual(envArt(keys[210], zone, 'front', DIRECTIONS.A), f210, 'unpromoted older entry was evicted by the extras');
  } finally {
    globalThis.window.SPRITES_ENV = prevEnv;
    clearKitCache();
    globalThis.document.createElement = realCreateElement;
  }
});
