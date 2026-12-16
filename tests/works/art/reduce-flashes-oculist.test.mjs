// Actor draw-side Reduce Flashes fix: the Astrolabe Oculist's hurt silhouette (R-ANIM-3) must be
// the normal body plus the reduced-flash indicator, not the milk-white hit bake.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { FOES, initActors } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';

function imgLog() {
  const log = [];
  const base = { fillStyle: '', strokeStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false, lineWidth: 1, lineCap: 'butt' };
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
  const g = new Proxy(function () {}, {
    get(t, p) {
      if (p in base) return base[p];
      if (p === 'drawImage') return (img, ...a) => log.push({ img, a });
      if (p === 'fillRect') return (...a) => log.push({ fill: base.fillStyle, a });
      if (p === 'measureText') return () => ({ width: 0 });
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (p === 'createImageData' || p === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, (w ?? x) * (h ?? y)) * 4), width: w ?? x, height: h ?? y });
      if (p === Symbol.toPrimitive) return () => 0;
      return deep();
    },
    set(t, p, v) { base[p] = v; return true; },
    apply() { return deep(); },
  });
  return { g, log };
}

test('Astrolabe Oculist hurt shows the normal body plus the reduced indicator under Reduce Flashes (R-ANIM-3)', () => {
  initActors();
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = false;
    const mk = hurtT => ({
      x: 100, y: 100, w: 28, h: 28, state: 'hover', stateT: 0, animT: 0.4, hurtT, stunT: 0,
      bank: 0, hot: false, trails: [],
    });
    const draw = e => {
      const { g, log } = imgLog();
      assert.equal(FOES.wk_oculist(g, e, {}, 1), true, 'Oculist actor draws');
      const img = log.find(x => x.img);
      return { img: img && img.img, log };
    };
    const unhurt = draw(mk(0));
    ENV_OPTS.reduceFlashes = true;
    const calm = draw(mk(0.05));
    assert.equal(calm.img, unhurt.img, 'Reduce Flashes draws the normal body, not the milk-white hit bake');
    assert.ok(calm.log.some(x => x.fill === '#fffbd5' && x.a[0] === 111 && x.a[1] === 97 && x.a[2] === 6 && x.a[3] === 1), 'reduced-flash hurt indicator bar is drawn above the head');
    assert.ok(calm.log.some(x => x.fill === '#fffbd5' && x.a[0] === 113 && x.a[1] === 96 && x.a[2] === 2 && x.a[3] === 3), 'reduced-flash hurt indicator stem is drawn above the head');
    ENV_OPTS.reduceFlashes = false;
    const lit = draw(mk(0.05));
    assert.notEqual(lit.img, unhurt.img, 'without Reduce Flashes the milk-white hit bake is still drawn');
  } finally { Object.assign(ENV_OPTS, prev); }
});
