// R-ANIM-5: after the hero sheets are warmed, drawing the hero through a sword dash + slash (the
// 'cut' pose with its afterimage ghosts) must not bake any canvas. The old onInit only warmed the
// brace/dash ghost silhouettes, leaving every first cut-dash to paint its ghost canvases live.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { heroState } from '../../../js/works/view/look.js';

const { HERO, initActors, warmSheet, sheetWarmed } = actors;
const fakeG = () => new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});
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

test('R-ANIM-5: HERO.draw during a warmed sword slash+dash bakes no canvas', () => {
  initActors();
  warmSheet('hero');
  warmSheet('hero-armed');
  assert.equal(sheetWarmed('hero'), true);
  assert.equal(sheetWarmed('hero-armed'), true);
  const s = worksSim('ZF');
  s.at(4);
  s.input.hold('right'); s.step(2); s.aim(1, 0); s.input.tap('sword'); s.step(14);
  const h = heroState(s.world);
  assert.ok(h.slash, 'the slash is still active at step 14');
  assert.equal(h.pose, 'dash', 'raw pose is the dash (the cut owns the drawn pose)');
  const n = countCanvases(() => { HERO.draw(fakeG(), s.world, h); });
  assert.equal(n, 0, `slash t=${(h.slash.t || 0).toFixed(3)} created ${n} canvas(es) after warmSheet`);
  // Every further slash frame is warmed too (cut frames advance during the slash).
  for (let k = 0; k < 8; k++) {
    s.step(2);
    const hh = heroState(s.world);
    assert.equal(countCanvases(() => { HERO.draw(fakeG(), s.world, hh); }), 0, `slash frame +${k} baked nothing`);
  }
});
