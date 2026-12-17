// Reduce Flashes covers the dev-preview foe telegraph overlays (R-ANIM-3): the Crucible Knight,
// Revenant Engine and Astrolabe Oculist world-space warnings.
// - The Revenant and Oculist telegraphs blink without the setting; with it on they hold steady
//   (identical frames), and with it off the same times must still strobe (so the check cannot
//   pass vacuously).
// - The Crucible Knight's wind-ups are charge meters (main, 2026-12-16): they grow smoothly with
//   the wind-up, with or without the setting, and nothing in them blinks. Under Reduce Flashes the
//   check is that they never strobe: the telegraph's brightness, sampled every frame across the
//   wind-up, may rise or fall but must not reverse direction repeatedly.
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

// Relative luminance of a '#rgb' / '#rrggbb' fill (0 for anything else).
function luminance(c) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c));
  if (!m) return 0;
  const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// The brightness of one rendered frame: the luminance-weighted area of everything it fills.
function brightness(kind, e) {
  const { g, log } = recordingCtx();
  enemyKindDef(kind).render(g, e, world, 1);
  let sum = 0;
  for (const row of log) if (row[0] === 'fillRect') sum += luminance(row[1]) * Math.abs(row[4] * row[5]);
  return sum;
}
// How many times a series turns from rising to falling or back. A change smaller than `tol`
// (pixel rounding as a shape grows or shrinks: under 0.5% of the peak today) is not a turn.
function reversals(series, tol) {
  let dir = 0, turns = 0, anchor = series[0];
  for (const v of series.slice(1)) {
    if (Math.abs(v - anchor) <= tol) continue;
    const d = Math.sign(v - anchor);
    if (dir && d !== dir) turns++;
    dir = d;
    anchor = v;
  }
  return turns;
}
// Every frame of half a second: a blink at any rate the eye can see shows as repeated turns.
const FRAMES = Array.from({ length: 31 }, (_, i) => i / 60);
// A telegraph that may grow (a charge meter) but never strobes under Reduce Flashes: at most one
// turn in its brightness over the wind-up (e.g. a seal that shrinks while its star grows).
function assertNoStrobe(label, kind, make, times = FRAMES) {
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = false;
    ENV_OPTS.reduceFlashes = true;
    const series = times.map(t => brightness(kind, make(t)));
    const peak = Math.max(...series);
    assert.ok(peak > 0, `${label}: the telegraph is drawn`);
    const turns = reversals(series, peak * 0.01);
    assert.ok(turns <= 1, `${label}: Reduce Flashes must not strobe (brightness turned ${turns} times: ${series.map(v => v.toFixed(1)).join(' ')})`);
  } finally { Object.assign(ENV_OPTS, prev); }
}

test('Crucible Knight wind-up telegraphs never strobe with Reduce Flashes (R-ANIM-3)', () => {
  for (const [state, extra] of [
    ['cleaveWind', {}],
    ['upperWind', {}],
    ['leapWind', {}],
    ['leap', {}],
    ['plunge', { impact: false, plungeFloorY: 160 }],
    ['waveSlashWind', {}],
    ['slamWind', { slamWarns: [{ x0: 80, x1: 160, dir: 1 }] }],
  ]) {
    assertNoStrobe(`Crucible ${state}`, 'wk_crucible', t => FOE('wk_crucible', {
      state, animT: 0.4, hurtT: 0, stunT: 0, dir: 1, hot: false, stateT: t, ...extra,
    }));
  }
  assertNoStrobe('Crucible shockwave pillars', 'wk_crucible', t => FOE('wk_crucible', {
    state: 'patrol', animT: 0.4, hurtT: 0, stunT: 0, dir: 1, hot: false,
    waves: [{ x: 100, y: 150, dir: 1, life: t }],
  }));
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
