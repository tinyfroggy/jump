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

// R-ART-ACTORS-1 (round 7): choose() checks the hurt before the slash, so a hero hurt during a
// dash (or one who starts a sword dash during the i-frames) draws hit/recoil ghost silhouettes,
// armed or not. Those were never warmed, so the first such frame baked a canvas mid-draw.
test('R-ART-ACTORS-1 (r7): a hurt dash draws only warmed hit/recoil ghosts', async () => {
  const { heroSprite } = await import('../../../js/works/art/actors/hero.js');
  initActors();
  warmSheet('hero');
  warmSheet('hero-armed');
  for (const [pose, n] of [['hit', 1], ['recoil', 2]]) {
    for (let i = 0; i < n; i++) for (const armed of [false, true]) {
      assert.equal(countCanvases(() => { heroSprite(pose, i, 'ghost', armed); }), 0, `${pose}[${i}] ghost armed=${armed} is warmed`);
    }
  }
  // In play: take a hit, then start a sword dash during the i-frames, drawing every step.
  const s = worksSim('A1');
  s.step(30);
  const w = s.world, p = w.player;
  w.damagePlayer(1, p.x - 4, p.y, 'test');
  for (let k = 0; k < 20 && w.hitstop > 0; k++) s.step(1);
  s.input.tap('sword');
  let sawHurtDash = false;
  for (let k = 0; k < 16; k++) {
    s.step(1);
    const h = heroState(w);
    if (h.pose === 'dash' && h.hurt > .87) sawHurtDash = true;
    assert.equal(countCanvases(() => { HERO.draw(fakeG(), w, h); }), 0, `hurt dash step ${k} (pose ${h.pose}, hurt ${(+h.hurt).toFixed(3)}) baked nothing`);
  }
  assert.ok(sawHurtDash, 'the scenario reaches a dash while still hurt');
});

// R-ANIM-21 (round 7): choose() picks the rest pose before anything else while the rest menu is
// open, so a dash still running then draws rest ghosts (armed when a slash is live). Those were
// never warmed either.
test('R-ANIM-21: a dash under the rest menu draws only warmed rest ghosts', async () => {
  const { heroSprite, choose } = await import('../../../js/works/art/actors/hero.js');
  initActors();
  warmSheet('hero');
  warmSheet('hero-armed');
  for (let i = 0; i < 4; i++) for (const armed of [false, true]) {
    assert.equal(countCanvases(() => { heroSprite('rest', i, 'ghost', armed); }), 0, `rest[${i}] ghost armed=${armed} is warmed`);
  }
  const s = worksSim('A1');
  s.step(30);
  const w = s.world;
  w.works.ui = { kind: 'rest' };
  const drawn = new Set();
  for (let k = 0; k < 24; k++) {
    w.t = k * 0.11;
    for (const slash of [null, { ang: 0, t: 0 }]) {
      const h = { ...heroState(w), pose: 'dash', grounded: true, hurt: 0, slash };
      const [pose, frame] = choose(w, h);
      assert.equal(pose, 'rest', 'the rest menu owns the drawn pose');
      drawn.add(`${frame}:${slash ? 'armed' : 'bare'}`);
      assert.equal(countCanvases(() => { HERO.draw(fakeG(), w, h); }), 0, `rest dash t=${w.t.toFixed(2)} armed=${!!slash} baked nothing`);
    }
  }
  w.works.ui = null;
  assert.equal(drawn.size, 8, `every rest frame drawn armed and bare (${[...drawn].sort()})`);
});
