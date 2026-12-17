// R-ANIM-7: the boot idle warm used to queue only foe/boss sheets (group 'foe' | 'boss'), while
// r4 moved the hero pre-bake out of onInit into the hero/hero-armed sheet warmExtra. Nothing ever
// warmed those two sheets, so the first run/jump/slash during play baked 6-13 ms of canvases on
// the drawn frame. Drain the real boot idle queue and check the hero sheets are warm and live
// run/jump/slash draws bake no canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { worksLook, heroState } from '../../../js/works/view/look.js';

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

test('R-ANIM-7: boot idle warm queues the hero sheets; first run/jump/slash bakes 0 canvases', () => {
  const queue = [];
  const prevIdle = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = (cb, opts) => { queue.push({ cb, opts }); return queue.length; };
  let s = null;
  try {
    s = worksSim('A1'); // real boot order: enterRoom runs before initActors
    worksLook(s.world, { x: 0, y: 0 }); // first Works frame: initActors retries the all-cast warm
    assert.equal(actors.actorsReady(), true);
    const deadline = { timeRemaining: () => 50, didTimeout: false };
    let passes = 0;
    const heroWarmed = () => actors.sheetWarmed('hero') && actors.sheetWarmed('hero-armed');
    while (queue.length && passes < 400 && !heroWarmed()) {
      const { cb } = queue.shift();
      cb(deadline);
      passes++;
    }
    assert.equal(heroWarmed(), true, `boot idle warm queued and baked both hero sheets in ${passes} passes`);
    assert.equal(actors.sheetWarmed('scrivener'), false, 'hero sheets warm ahead of the heavy boot bosses');
    // Live input run -> jump -> land -> sword slash, drawing the hero every step.
    const s2 = worksSim('ZF');
    s2.at(4);
    s2.input.hold('right'); s2.aim(1, 0);
    const steps = 48;
    let canvases = 0;
    for (let i = 0; i < steps; i++) {
      if (i === Math.floor(steps / 3)) s2.input.hold('jump');
      if (i === Math.floor(steps / 2)) s2.input.release('jump');
      if (i === Math.floor(steps * 2 / 3)) s2.input.tap('sword');
      s2.step(1);
      const h = heroState(s2.world);
      canvases += countCanvases(() => actors.HERO.draw(fakeG(), s2.world, h));
    }
    assert.equal(canvases, 0, `first run/jump/slash on a warmed boot baked ${canvases} canvas(es)`);
    works.leaveWorks(s2.world);
  } finally {
    works.leaveWorks(s.world);
    if (prevIdle === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevIdle;
  }
});
