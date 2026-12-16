// Reduce Flashes covers the dev-preview foe telegraph overlays (R-ANIM-3): the Crucible Knight,
// Revenant Engine and Astrolabe Oculist world-space warnings. With the setting on every telegraph
// holds steady; with it off the same times must still strobe (so the check cannot pass vacuously).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { createEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

function recordingCtx() {
  const log = [];
  const base = { fillStyle: '', strokeStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false, lineWidth: 1, lineCap: 'butt' };
  const deep = () => new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()),
    apply: () => deep(), set: () => true,
  });
  const norm = a => a.map(v => (v && typeof v === 'object' ? (Number.isFinite(v.width) && Number.isFinite(v.height) ? `cv:${v.width}x${v.height}` : 'obj') : v));
  const g = new Proxy(function () {}, {
    get(t, p) {
      if (p in base) return base[p];
      if (p === 'fillRect') return (...a) => log.push(['fillRect', base.fillStyle, ...norm(a)]);
      if (p === 'strokeRect') return (...a) => log.push(['strokeRect', base.strokeStyle, ...norm(a)]);
      if (p === 'drawImage') return (...a) => log.push(['drawImage', ...norm(a)]);
      if (p === 'stroke') return () => log.push(['stroke', base.lineWidth, base.strokeStyle]);
      if (p === 'fill') return () => log.push(['fill', base.fillStyle]);
      if (p === 'fillText') return () => {};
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

const s = worksSim('ZF');
const world = s.world;
const FOE = (kind, fields) => {
  const e = createEnemy({ kind, x: 100, bottom: 150 });
  Object.assign(e, fields);
  return e;
};
const renderLog = (kind, e, filter) => {
  const { g, log } = recordingCtx();
  enemyKindDef(kind).render(g, e, world, 1);
  return JSON.stringify(filter ? log.filter(row => filter.includes(row[0])) : log);
};
// A scenario holds steady with Reduce Flashes on, and the same times strobe with it off.
function assertSteady(label, kind, make, times, filter) {
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = false;
    ENV_OPTS.reduceFlashes = true;
    const calm = times.map(t => renderLog(kind, make(t), filter));
    for (let i = 1; i < calm.length; i++) {
      assert.equal(calm[i], calm[0], `${label}: Reduce Flashes holds the telegraph steady`);
    }
    ENV_OPTS.reduceFlashes = false;
    const lit = times.map(t => renderLog(kind, make(t), filter));
    assert.ok(new Set(lit).size > 1, `${label}: without Reduce Flashes the telegraph still strobes`);
  } finally { Object.assign(ENV_OPTS, prev); }
}

// Spread over several blink phases (like animation-flashes.test.mjs for the Works bosses).
const TIMES = [0.01, 0.05, 0.09, 0.13, 0.27, 0.5];

test('Crucible Knight wind-up telegraphs hold steady with Reduce Flashes (R-ANIM-3)', () => {
  for (const [state, extra] of [
    ['cleaveWind', {}],
    ['upperWind', {}],
    ['leapWind', {}],
    ['leap', {}],
    ['plunge', { impact: false, plungeFloorY: 160 }],
    ['waveSlashWind', {}],
    ['slamWind', { slamWarns: [{ x0: 80, x1: 160, dir: 1 }] }],
  ]) {
    assertSteady(`Crucible ${state}`, 'wk_crucible', t => FOE('wk_crucible', {
      state, animT: 0.4, hurtT: 0, stunT: 0, dir: 1, hot: false, stateT: t, ...extra,
    }), TIMES);
  }
  assertSteady('Crucible shockwave pillar pulse', 'wk_crucible', t => FOE('wk_crucible', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, dir: 1, hot: false,
    waves: [{ x: 100, y: 150, dir: 1, life: t }],
  }), TIMES);
});

test('Revenant Engine telegraphs hold steady with Reduce Flashes (R-ANIM-3)', () => {
  assertSteady('Revenant blink ghost scanlines', 'wk_revenant', t => FOE('wk_revenant', {
    state: 'blinkOut', stateT: t, animT: 0.4, hurtT: 0, stunT: 0, dir: 1, cut: 'cleave', air: false, hot: false,
    bx: 150, by: 140, blinkT: 0.34,
  }), [0.02, 0.07]);
  assertSteady('Revenant slash wind-up floor mark', 'wk_revenant', t => FOE('wk_revenant', {
    state: 'slashWind', stateT: t, animT: 0.4, hurtT: 0, stunT: 0, dir: 1, cut: 'cleave', air: false, hot: false,
  }), TIMES);
  assertSteady('Revenant aim lock line', 'wk_revenant', t => FOE('wk_revenant', {
    state: 'aim', stateT: t, animT: 0.4, hurtT: 0, stunT: 0, dir: 1, cut: 'cleave', air: false, hot: false,
    aimA: 0, beamEnd: { x: 200, y: 150 },
  }), [0.4, 0.45]);
  assertSteady('Revenant fire wave tongues', 'wk_revenant', t => FOE('wk_revenant', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, dir: 1, cut: 'cleave', air: false, hot: false,
    waves: [{ x: 100, y: 150, dir: 1, t }],
  }), TIMES);
});

test('Astrolabe Oculist telegraphs hold steady with Reduce Flashes (R-ANIM-3)', () => {
  assertSteady('Oculist Slag Lance locked line', 'wk_oculist', t => FOE('wk_oculist', {
    state: 'warn', stateT: t, animT: 0.4, hurtT: 0, stunT: 0, bank: 0, hot: false, trails: [],
    aimA: 0, beamEnd: { x: 200, y: 150 },
  }), [0.4, 0.45, 0.5, 0.55], ['stroke']);
  assertSteady('Oculist Solar Pulse warning rings', 'wk_oculist', t => FOE('wk_oculist', {
    state: 'pulseWind', stateT: t, animT: 0.4, hurtT: 0, stunT: 0, bank: 0, hot: false, trails: [], aimA: 0,
  }), [0.24, 0.27, 0.30], ['stroke']);
});
