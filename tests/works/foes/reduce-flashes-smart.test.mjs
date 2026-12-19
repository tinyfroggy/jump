// Reduce Flashes covers the Works foe telegraph overlays added after ANIM-5 (R-ANIM-2, R-ANIM-3):
// the smart Salvager/Tracker/Hanged/Lookout/Piston/Flayer warnings and the dev-preview
// Crucible/Revenant/Oculist warnings. With the setting on every telegraph holds steady; with it
// off the same times must still strobe (so the check cannot pass vacuously).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { createEnemy, enemyKindDef } from '../../../js/entities/enemy.js';
import { pistonPose } from '../../../js/works/art/actors/piston.js';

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

test('smart Salvager, Tracker and Hanged warnings hold steady with Reduce Flashes (R-ANIM-2)', () => {
  assertSteady('Salvager slag-spit arc', 'wk_salvager', t => FOE('wk_salvager', {
    state: 'chase', animT: 0.4, hurtT: 0, stunT: 0, grounded: true, vx: 0, dir: 1, sm: 'spit',
    aimV: { vx: 200, vy: -200 }, smT: t,
  }), [0.51, 0.55, 0.59]);
  assertSteady('Salvager lunge wind-up bite mark', 'wk_salvager', t => FOE('wk_salvager', {
    state: 'windup', animT: 0.4, hurtT: 0, stunT: 0, grounded: true, vx: 0, dir: 1, stateT: t,
  }), [0.01, 0.1]);
  assertSteady('Tracker listen aim line', 'wk_tracker', t => FOE('wk_tracker', {
    state: 'hover', animT: 0.4, hurtT: 0, stunT: 0, sm: 'listen', smT: t,
    aimAt: { x: 200, y: 100 }, ringNext: false,
  }), [0.2, 0.3], ['fillRect', 'drawImage']);
  assertSteady('Hanged bile-spit arc', 'wk_hanged', t => FOE('wk_hanged', {
    state: 'spit', aimV: { vx: 150, vy: -100 }, t,
  }), [0.34, 0.365]);
  assertSteady('Hanged ambush floor mark', 'wk_hanged', t => FOE('wk_hanged', {
    state: 'shiver', room: 40, spawnX: 100, spawnY: 60, t,
  }), [0.01, 0.1]);
});

test('smart2 Lookout, Piston and Flayer warnings hold steady with Reduce Flashes (R-ANIM-2)', () => {
  assertSteady('Lookout gaze-lock sight line', 'wk_eye', t => FOE('wk_eye', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, sm: 'lock', aimA: 0, fan: false, fireT: 9, smT: t,
  }), [0.02, 0.06]);
  assertSteady('Lookout gaze dotted line', 'wk_eye', t => FOE('wk_eye', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, sm: 'gaze', aimA: 0, fan: false, fireT: 0.5, smT: t,
  }), [0.2, 0.3]);
  assertSteady('Lookout fan lock ticks', 'wk_eye', t => FOE('wk_eye', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, sm: 'lock', aimA: 0, fan: true, fireT: 9, smT: t,
  }), [0.02, 0.06]);
  assertSteady('Piston upward-punch column', 'wk_piston', t => FOE('wk_piston', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, sm: 'up', smT: t,
  }), [0.3, 0.35]);
  assertSteady('Piston charge wind-up chevrons', 'wk_piston', t => FOE('wk_piston', {
    state: 'windup', animT: t, hurtT: 0, stunT: 0, sm: null,
  }), [0.1, 0.2]);
  assertSteady('Flayer needle wind-up ticks', 'wk_flayer', t => FOE('wk_flayer', {
    state: 'drift', animT: 0.4, hurtT: 0, stunT: 0, sm: 'needles', smT: t, aimA: 0,
  }), [0.42, 0.47]);
});

test('Works Piston wind-up actor holds one frame with Reduce Flashes (R-ANIM-2)', () => {
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = false;
    const mk = animT => ({ state: 'windup', animT, sm: null, vx: 0, stunT: 0 });
    ENV_OPTS.reduceFlashes = true;
    for (const animT of [0, 0.04, 0.072, 0.11, 0.19]) assert.equal(pistonPose(mk(animT)), 4, `Reduce Flashes holds wind-up frame 4 at animT=${animT}`);
    ENV_OPTS.reduceFlashes = false;
    assert.deepEqual([0, 0.04, 0.072, 0.11].map(t => pistonPose(mk(t))), [4, 4, 5, 5], 'without Reduce Flashes the wind-up still flickers 4/5');
  } finally { Object.assign(ENV_OPTS, prev); }
});
