// R-PLAY-1: the first Works frame after boot must not synchronously bake every actor in the game.
// This runs the real boot order (worksSim starts a run before anyone calls initActors) and counts
// the canvases created by worksLook(), which is what the first Works render calls (B3.init +
// initActors). On the old code that single call ran every module's onInit pre-bake (~500 ms).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { worksLook } from '../../../js/works/view/look.js';

function countCanvases(fn) {
  const real = globalThis.document.createElement;
  let n = 0;
  globalThis.document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') n++;
    return real.call(this, tag, ...rest);
  };
  try { fn(); } finally { globalThis.document.createElement = real; }
  return n;
}

test('R-PLAY-1: first Works look initialises actors lazily instead of baking the whole cast', () => {
  const s = worksSim('A1'); // real boot order: startWorks/enterRoom ran before initActors
  assert.equal(actors.actorsReady(), false, 'actors are not initialised before the first Works render');
  let look = null;
  const canvases = countCanvases(() => { look = worksLook(s.world, { x: 0, y: 0 }); });
  assert.ok(look, 'worksLook returned the Works look');
  assert.equal(actors.actorsReady(), true, 'first Works render initialised the actors');
  // Base 9fabde5 created ~386 canvases here; the remediation's onInit pre-bakes made it 564
  // (and 1076 with the Node test canvas fallback). B3's own art plus the small eager set stay far
  // under this budget; the heavy hero/foe/boss sheets bake on first use / idle warming instead.
  assert.ok(canvases < 200, `first Works render created ${canvases} canvases (expected < 200; the whole cast used to bake here)`);
  // Heavy sheets were not warmed just by initialising the actors.
  assert.equal(actors.sheetWarmed('wk_revenant'), false, 'the heavy revenant sheet was not eagerly warmed');
  assert.equal(actors.sheetWarmed('scrivener'), false, 'the heavy scrivener boss sheet was not eagerly warmed');
});
