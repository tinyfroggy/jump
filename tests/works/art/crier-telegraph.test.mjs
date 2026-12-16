// The Crier's warning sprite (R-ART-ACTORS-7): a 1 px horizontal jitter used to drift the drawn
// sprite off its hitboxes; the warning stays on the anchored centre.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { FOES, initActors } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';
import { EXTRA } from '../../../js/works/foes/extra-tuning.js';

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
test('Crier warning sprite stays on its anchored centre (no 1 px jitter off the hitboxes) (R-ART-ACTORS-7)', () => {
  initActors();
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = false;
    ENV_OPTS.reduceFlashes = false;
    const tele = EXTRA.crier.telegraph;
    const e = { x: 100, y: 60, w: 16, h: 26, animT: 0.4, hurtT: 0, stunT: 0, spawnX: 100, fireT: 0 };
    const xs = [];
    for (const frac of [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95]) {
      const { g, log } = imgLog();
      e.fireT = tele * (1 - frac);
      assert.equal(FOES.wk_crier(g, e, { player: null }, 0), true, 'Crier draws during its warning');
      const draws = log.filter(x => x.img);
      assert.equal(draws.length, 1, `one sprite drawn at warning frac ${frac}`);
      xs.push(draws[0].a[0]);
    }
    const want = Math.round(e.x + e.w / 2) - 14;
    assert.deepEqual(xs, xs.map(() => want), `warning sprite x stays at the anchored centre ${want} (was ${xs.join(', ')})`);
  } finally { Object.assign(ENV_OPTS, prev); }
});
