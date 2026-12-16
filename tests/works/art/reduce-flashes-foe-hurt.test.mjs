// Reduce Flashes on every Works foe's hurt draw (R-ANIM-8): with the setting on, taking a hit must
// not swap the sprite for the full-body milk `flashed()` frame (or any other flash sprite); it
// must keep the normal drawing and still show that the foe was hurt. The generic pass walks every
// registered foe renderer (FOES and the protected B3 foes), so an older or new actor that skips
// the reduced-flash rule is caught; the targeted pass pins Crier, Flayer and Hanged, whose hurt
// frame used to ignore the setting entirely.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { milk } from '../../../js/core/palette.js';
import { FOES, initActors } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';
import { foes as B3_FOES, init as initB3 } from '../../../js/works/b3/b3.js';
import { crierPose } from '../../../js/works/art/actors/claude/crier.js';
import { flayerPose } from '../../../js/works/art/actors/claude/flayer.js';
import { hangedPose } from '../../../js/works/art/actors/claude/hanged.js';
import { hurtBoxes } from '../../../js/entities/hitboxes.js';

initActors();
initB3(); // bake the B3 cast so the protected B3 foe hooks (wk_eye) can draw

// A minimal canvas that records every draw call. Image identity is mapped to a stable id (shared
// across recordings) so two draws can be compared exactly even when the game's canvases are Node
// stubs.
const IMAGE_IDS = new WeakMap();
let nextImageId = 1;
const idOf = img => {
  if (!img || typeof img !== 'object') return String(img);
  if (!IMAGE_IDS.has(img)) IMAGE_IDS.set(img, nextImageId++);
  return IMAGE_IDS.get(img);
};
function recordingCtx() {
  const log = [];
  const base = { fillStyle: '', strokeStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false, lineWidth: 1, lineCap: 'butt' };
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
  const nums = a => a.map(v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : typeof v === 'string' ? v : v == null ? v : 'obj'));
  const g = new Proxy(function () {}, {
    get(t, p) {
      if (p in base) return base[p];
      if (p === 'drawImage') return (img, ...a) => log.push(['img', idOf(img), ...nums(a)]);
      if (p === 'fillRect') return (...a) => log.push(['fillRect', base.fillStyle, ...nums(a)]);
      if (p === 'strokeRect') return (...a) => log.push(['strokeRect', base.strokeStyle, ...nums(a)]);
      if (p === 'fill') return () => log.push(['fill', base.fillStyle]);
      if (p === 'stroke') return () => log.push(['stroke', base.strokeStyle, base.lineWidth]);
      if (p === 'fillText') return (...a) => log.push(['text', base.fillStyle, ...nums(a)]);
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

const world = { t: 0.5, level: null, player: null };
const foe = (kind, hurtT) => ({
  kind, x: 100, y: 100, w: 16, h: 20, dir: 1, state: 'idle', t: 0.3, stateT: 0.3, animT: 0.3, hurtT, stunT: 0,
  spawnX: 100, spawnY: 100, grabbed: false, grounded: true, vx: 0, vy: 0, sm: null, smT: 0, fireT: 9,
  clangT: 0, turnT: 0, bank: 0, hot: false, trails: [], pb: { state: 'rest', t: 0 }, notes: [], homeX: 100, homeY: 100,
  aimV: { vx: 100, vy: -100 }, room: 40, drop: 0, floor: null, reach: null, recoilT: 0, hitFlash: 0,
});
const draw = (hook, kind, hurtT, reduceFlashes) => {
  ENV_OPTS.reduceMotion = false;
  ENV_OPTS.reduceFlashes = reduceFlashes;
  const { g, log } = recordingCtx();
  hook(g, foe(kind, hurtT), world, 0.5, {});
  return log;
};
const images = log => JSON.stringify(log.filter(r => r[0] === 'img'));

test('every Works foe draws a reduced hurt cue, never a flash sprite, with Reduce Flashes (R-ANIM-8)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const renderers = {
      ...Object.fromEntries(Object.entries(FOES).filter(([kind, fn]) => kind.startsWith('wk_') && typeof fn === 'function')),
      ...B3_FOES,
    };
    assert.ok(Object.keys(renderers).length >= 9, 'the Works foe renderer registry is populated');
    for (const required of ['wk_crier', 'wk_flayer', 'wk_hanged']) assert.ok(renderers[required], `${required} renderer is registered`);
    const broken = [];
    for (const [kind, hook] of Object.entries(renderers)) {
      const hurtT = 0.2; // above both the > 0.15 showHit flash and the older > 0 hurt silhouettes
      const normal = draw(hook, kind, 0, true);
      const flashed = draw(hook, kind, hurtT, false);
      const reduced = draw(hook, kind, hurtT, true);
      const normalImgs = images(normal), flashedImgs = images(flashed), reducedImgs = images(reduced);
      const notes = [];
      if (JSON.stringify(reduced) === JSON.stringify(normal)) notes.push('Reduce Flashes draws no hurt cue at all');
      if (flashedImgs !== normalImgs && reducedImgs === flashedImgs) {
        notes.push('Reduce Flashes still draws the same flashed sprite as without the setting');
      }
      if (notes.length) broken.push(`${kind}: ${notes.join('; ')}`);
    }
    assert.deepEqual(broken, [], `every foe must keep the normal body plus a reduced hurt cue under Reduce Flashes:\n${broken.join('\n')}`);
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('Crier, Flayer and Hanged keep the normal pose with a milk indicator when hurt under Reduce Flashes (R-ANIM-8)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false;
    const cases = [
      ['wk_crier', crierPose, () => ({ kind: 'wk_crier', x: 100, y: 100, w: 14, h: 35, dir: 1, animT: 0.3, spawnX: 100, fireT: 9, stunT: 0 })],
      ['wk_flayer', flayerPose, () => ({ kind: 'wk_flayer', x: 100, y: 100, w: 20, h: 18, dir: 1, animT: 0.3, state: 'beat', sm: null, stunT: 0, vx: 0, vy: 0 })],
      ['wk_hanged', hangedPose, () => ({ kind: 'wk_hanged', x: 100, y: 100, w: 14, h: 20, dir: 1, animT: 0.3, state: 'high', drop: 0, spawnX: 100, spawnY: 100, stunT: 0, grabbed: false })],
    ];
    for (const [kind, poseFn, make] of cases) {
      const e = make();
      for (const ms of [1, 50, 150, 200]) {
        const hurtT = ms / 1000;
        e.hurtT = 0;
        ENV_OPTS.reduceFlashes = true;
        const normal = draw(FOES[kind], kind, 0, true);
        const normalPose = poseFn(e);
        const calmPose = poseFn({ ...e, hurtT });
        assert.notEqual(calmPose.state, 'hurt', `${kind} hurtT=${ms}ms: Reduce Flashes keeps the normal pose state`);
        assert.deepEqual(calmPose.state, normalPose.state, `${kind} hurtT=${ms}ms: pose state matches the unhurt pose`);
        assert.equal(calmPose.frame, normalPose.frame, `${kind} hurtT=${ms}ms: pose frame matches the unhurt frame`);
        const reduced = draw(FOES[kind], kind, hurtT, true);
        assert.equal(images(reduced), images(normal), `${kind} hurtT=${ms}ms: Reduce Flashes draws the normal body frame, not the milk flash`);
        assert.notEqual(JSON.stringify(reduced), JSON.stringify(normal), `${kind} hurtT=${ms}ms: a hurt cue is still drawn under Reduce Flashes`);
        assert.ok(reduced.some(r => (r[0] === 'fillRect' || r[0] === 'fill') && r[1] === milk), `${kind} hurtT=${ms}ms: the reduced-flash milk indicator is drawn`);
        // Without Reduce Flashes the original full-body milk hurt frame is still drawn.
        const flashPose = (ENV_OPTS.reduceFlashes = false, poseFn({ ...e, hurtT }));
        assert.equal(flashPose.state, 'hurt', `${kind} hurtT=${ms}ms: without Reduce Flashes the hurt frame pose is still used`);
        assert.notEqual(images(draw(FOES[kind], kind, hurtT, false)), images(normal), `${kind} hurtT=${ms}ms: without Reduce Flashes the milk hurt frame is still drawn`);
      }
      // The combat hurtbox reads the same pose function, so it follows the drawn normal pose.
      ENV_OPTS.reduceFlashes = true;
      const eHurt = { ...e, hurtT: 0.2 };
      const key = boxes => JSON.stringify(boxes.map(b => [+b.x.toFixed(3), +b.y.toFixed(3), +b.w.toFixed(3), +b.h.toFixed(3)]));
      assert.equal(key(hurtBoxes(eHurt, { player: null })), key(hurtBoxes({ ...e, hurtT: 0 }, { player: null })),
        `${kind}: hurtbox under Reduce Flashes matches the normal drawn pose`);
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});
