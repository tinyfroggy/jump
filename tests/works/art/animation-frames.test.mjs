// Animation foundations: safe frame selection (ANIM-4), deterministic foe clock seeds (ANIM-7),
// warning timings taken from the simulation tuning (ANIM-8), the salvager tell (ANIM-10) and the
// Crier drawing without a spawn point (SPRITE-9).
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ART, frameOf, frameAt } from '../../../js/core/art.js';
import { wrapIndex, clampIndex, loopFrame, onceFrame, progress } from '../../../js/core/frames.js';
import { heroBits, POSES } from '../../../js/works/art/actors/hero.js';
import { pickFrame, frameIn, ANIM_TIMING } from '../../../js/works/custom/art-anim.js';
import { anim, poseFrame, onceTime, stateProgress } from '../../../js/works/art/actors/pose-clock.js';
import { CENSER_ANIM } from '../../../js/works/art/actors/censer.js';
import { FOES as CHAPTER_FOES } from '../../../js/chapter/enemies.js';
import { EXTRA } from '../../../js/works/foes/extra-tuning.js';
import { houndPose, houndCrouchTime, salvagerPose, SALVAGER_IDLE, SALVAGER_WINDUP } from '../../../js/works/art/astra/foe-motion.js';
import { animSeed, createEnemy } from '../../../js/entities/enemy.js';
import { registerFoes } from '../../../js/works/foes/roles.js';
import { FOES, initActors } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';

const ODD_TIMERS = [-1e9, -2000, -0.001, -0, 0, 0.001, 0.999, 1, 1.5, 1e9, NaN, Infinity, -Infinity];

test('frame helpers land every timer on a real index (ANIM-4)', () => {
  for (const n of [1, 2, 3, 4, 8, 13]) {
    for (const v of ODD_TIMERS) {
      const w = wrapIndex(v, n), c = clampIndex(v, n);
      assert.ok(Number.isInteger(w) && w >= 0 && w < n, `wrapIndex(${v}, ${n}) = ${w}`);
      assert.ok(Number.isInteger(c) && c >= 0 && c < n, `clampIndex(${v}, ${n}) = ${c}`);
      const l = loopFrame(v, 17, n), o = onceFrame(v, 0.65, n);
      assert.ok(Number.isInteger(l) && l >= 0 && l < n, `loopFrame(${v}, 17, ${n}) = ${l}`);
      assert.ok(Number.isInteger(o) && o >= 0 && o < n, `onceFrame(${v}, 0.65, ${n}) = ${o}`);
      const k = progress(v, 0.65);
      assert.ok(Number.isFinite(k) && k >= 0 && k <= 1, `progress(${v}) = ${k}`);
    }
  }
  assert.equal(wrapIndex(-0.001, 4), 3, 'negative time wraps backwards on a looping animation');
  assert.equal(onceFrame(0, 0.65, 8), 0, 'a one-shot starts on frame 0');
  assert.equal(onceFrame(0.65, 0.65, 8), 7, 'and holds its last frame at the end');
  assert.equal(onceFrame(99, 0.65, 8), 7, 'even far past its end');
  assert.equal(onceFrame(0.3, 0, 8), 7, 'no duration means the finished frame');
  assert.ok(onceFrame(Number.NaN, 0.65, 8) === 0);
  assert.ok(wrapIndex(Infinity, 4) === 0);
});

test('frameOf, frameAt and heroBits always return a real frame (ANIM-4)', () => {
  const idle = ART.player_idle;
  assert.ok(idle && idle.length >= 2);
  for (const t of ODD_TIMERS) {
    for (const fps of [-5, 0, 1, 2.5, 30, NaN, Infinity]) {
      const img = frameOf('player_idle', t, fps);
      assert.ok(img && idle.includes(img), `frameOf t=${t} fps=${fps}`);
    }
  }
  for (const p of [-2, -0.001, -0, 0, 0.25, 0.999, 1, 1.5, 2, 1e9, NaN, Infinity, -Infinity]) {
    const img = frameAt('player_idle', p);
    assert.ok(img && idle.includes(img), `frameAt p=${p}`);
  }
  for (const [state, n] of Object.entries(POSES)) {
    for (const i of [-2, -0.001, 0, 0.1, 0.999, 1, 1.5, n - 0.5, n + 1, 1e9, NaN, Infinity, -Infinity]) {
      const b = heroBits(state, i);
      assert.equal(b.px.length, 60 * 50, `${state} i=${i} buffer`);
      assert.ok(b.meta && b.meta.hand && b.meta.optic && b.meta.core, `${state} i=${i} anchors`);
    }
  }
});

test('editor drawing frame selectors stay valid for any timer and state (ANIM-4)', () => {
  const sprite = { frames: [0, 1, 2, 3], fps: 6, tags: { idle: [0, 1], move: [1, 2], windup: [2, 3], attack: [3, 3], hurt: [0, 0] } };
  const timed = { ...sprite, fps: 8, durations: [50, 120, 300, 80] };
  for (const s of [sprite, timed]) {
    for (const state of ['idle', 'move', 'windup', 'attack', 'hurt']) {
      for (const t of ODD_TIMERS) {
        const r = pickFrame(s, state, t);
        assert.ok(Number.isInteger(r.i) && r.i >= 0 && r.i < 4, `pickFrame ${state} t=${t} -> ${r.i}`);
        for (const once of [false, true]) {
          const i = frameIn(s, [2, 3], t, once);
          assert.ok(i === 2 || i === 3, `frameIn t=${t} once=${once} -> ${i}`);
        }
      }
    }
  }
});

// Foes whose clock is hand-coded (state/frame switch functions exported from their actor module)
// rather than driven by pose-clock's anim() spec. A new wk_* foe must either expose .anim or be
// listed here explicitly (R-ANIM-6): the old >= 9 floor let a new foe skip the one-shot checks.
const ANIM_EXCEPTIONS = new Set([
  'wk_salvager', 'wk_tracker', 'wk_choir', 'wk_carrier', 'wk_piston', 'wk_revenant',
  'wk_hanged', 'wk_flayer', 'wk_crier', 'wk_crucible', 'wk_oculist', 'wk_hound',
]);
test('every Works foe exposes an anim spec or is an explicit hand-coded exception (R-ANIM-6)', () => {
  const unlisted = Object.entries(FOES)
    .filter(([kind, hook]) => kind.startsWith('wk_') && hook && !hook.anim && !ANIM_EXCEPTIONS.has(kind))
    .map(([kind]) => kind);
  assert.deepEqual(unlisted, [], 'a Works foe without an .anim spec must be in ANIM_EXCEPTIONS with its pose function');
  for (const kind of ANIM_EXCEPTIONS) assert.ok(FOES[kind], `${kind} exception still exists`);
});

test('one-shot foe animations play once from frame 0 over the simulation duration (ANIM-1, ANIM-8)', () => {
  const animated = Object.entries(FOES).filter(([kind, hook]) => kind.startsWith('wk_') && hook && hook.anim);
  assert.ok(animated.length >= 9, `expected the bespoke foes to expose their anim specs (got ${animated.length})`);
  for (const [kind, hook] of animated) {
    const spec = hook.anim;
    assert.equal(spec.kind, kind.slice(3), `${kind} spec kind`);
    assert.ok(Object.keys(spec.once).length > 0, `${kind} has a one-shot wind-up/attack`);
    for (const [state, field] of Object.entries(spec.once)) {
      const dur = onceTime(spec, state);
      const simDur = typeof field === 'function' ? field({ state }) : EXTRA[spec.kind][field];
      assert.ok(Number.isFinite(dur) && dur > 0, `${kind}.${state} duration ${dur}`);
      if (typeof field === 'string') assert.equal(dur, simDur, `${kind}.${state} uses EXTRA.${spec.kind}.${field}`);
      assert.equal(stateProgress({ state, t: 0 }, spec), 0);
      assert.equal(stateProgress({ state, t: dur }, spec), 1);
      for (const animT of [0, 0.37, 3.71, 99.5]) {
        let prev = -1;
        const seen = new Set();
        for (let k = 0; k <= 80; k++) {
          const t = (dur * k) / 80;
          const i = poseFrame({ kind, state, t, animT }, state, spec);
          assert.ok(Number.isInteger(i) && i >= 0 && i < 8, `${kind}.${state} t=${t} animT=${animT} -> ${i}`);
          if (k === 0) assert.equal(i, 0, `${kind}.${state} starts on frame 0 whatever the spawn phase`);
          assert.ok(i >= prev, `${kind}.${state} frame went backwards %d -> %d`, prev, i);
          prev = i;
          seen.add(i);
        }
        assert.equal(prev, 7, `${kind}.${state} ends on frame 7 at the end of the sim state`);
        assert.equal(seen.size, 8, `${kind}.${state} shows every frame once`);
      }
      assert.equal(poseFrame({ k: 1, state, t: dur + 10, animT: 0 }, state, spec), 7, `${kind}.${state} holds the last frame`);
    }
  }
});

test('warning overlays read their durations from the simulation tuning (ANIM-8)', () => {
  assert.equal(ANIM_TIMING.sentryTelegraph, CHAPTER_FOES.sentry.telegraph, 'editor/eye telegraph follows FOES.sentry.telegraph');
  const savedWindup = EXTRA.censer.windup;
  const savedCrouch = EXTRA.hound.crouch;
  try {
    EXTRA.censer.windup = 0.11;
    assert.equal(onceTime(CENSER_ANIM, 'windup'), 0.11, 'censer wind-up frame clock follows EXTRA.censer.windup');
    assert.equal(stateProgress({ state: 'windup', t: 0.11 }, CENSER_ANIM), 1);
    assert.equal(poseFrame({ state: 'windup', t: 0.11, animT: 0 }, 'windup', CENSER_ANIM), 7);
    EXTRA.hound.crouch = 0.22;
    assert.equal(houndCrouchTime(), 0.22, 'hound crouch telegraph follows EXTRA.hound.crouch');
    assert.equal(houndPose({ state: 'crouch', t: 0.11, animT: 0 }).frame, 4);
    assert.equal(houndPose({ state: 'crouch', t: 0.22, animT: 0 }).frame, 7);
  } finally {
    EXTRA.censer.windup = savedWindup;
    EXTRA.hound.crouch = savedCrouch;
  }
});

test('salvager: wind-up frames are state-local and never overlap the stopped idle (ANIM-1, ANIM-10)', () => {
  assert.equal(salvagerPose({ state: 'windup', stateT: 0, animT: 3.71, hurtT: 0, stunT: 0 }), 11, 'wind-up opens on frame 11');
  assert.equal(salvagerPose({ state: 'windup', stateT: 0.15, animT: 3.71, hurtT: 0, stunT: 0 }), 12, 'wind-up shakes on its own clock');
  for (const animT of [0, 0.1, 0.3, 1.7, 9]) {
    const idle = salvagerPose({ state: 'chase', grounded: true, vx: 0, animT, hurtT: 0, stunT: 0 });
    assert.ok(SALVAGER_IDLE.includes(idle), `resting salvager frame ${idle}`);
    assert.ok(!SALVAGER_WINDUP.includes(idle), 'a stopped salvager never shows a wind-up frame');
  }
  assert.deepEqual(SALVAGER_IDLE, [10, 13]);
  assert.deepEqual(SALVAGER_WINDUP, [11, 12]);
});

// NEW-animation-1 was an art-side copy of the Flayer's aggro radius (140 px, the sim says
// EXTRA.flayer.aggro). The Flayer redrawn on main (PR #81) has no loupe: its look follows only the
// simulation's state. Pin that, so no art-side distance rule can come back.
test('Flayer art follows the simulation state, never its own distance to the player (NEW-animation-1)', () => {
  initActors();
  const drawn = (state, distance) => {
    const imgs = [];
    const g = new Proxy({}, {
      get: (t, p) => (p === 'drawImage' ? img => { imgs.push(img); } : p in t ? t[p] : () => {}),
      set: (t, p, v) => { t[p] = v; return true; },
    });
    const e = { x: 10, y: 100, w: 10, h: 10, animT: 0, hurtT: 0, stunT: 0, state, vx: 0, vy: 0, dir: 1 };
    const world = { player: { x: 10 + distance, y: 100, w: 10, h: 10 } };
    FOES.wk_flayer(g, e, world, 0);
    return imgs;
  };
  for (const state of ['drift', 'stare', 'lunge', 'spent']) {
    const near = drawn(state, 20), inside = drawn(state, EXTRA.flayer.aggro - 10), far = drawn(state, EXTRA.flayer.aggro + 400);
    assert.ok(near.length > 0, `${state}: draws`);
    assert.deepEqual(inside, near, `${state}: the same frame at any distance inside the radius`);
    assert.deepEqual(far, near, `${state}: the same frame outside the radius`);
  }
  assert.notDeepEqual(drawn('stare', 20), drawn('drift', 20), 'stare (a sim state) shows its own frame');
});

test('Crier draws its pipe even without a spawnX (SPRITE-9)', () => {
  initActors();
  const draw = e => {
    let images = 0;
    const g = new Proxy({}, {
      get: (t, p) => (p === 'drawImage' ? () => { images++; } : p in t ? t[p] : () => {}),
      set: (t, p, v) => { t[p] = v; return true; },
    });
    const ok = FOES.wk_crier(g, e, { player: null }, 0);
    return { ok, images };
  };
  const base = { x: 40, y: 20, w: 16, h: 26, dir: 1, animT: 0.4, hurtT: 0, fireT: 2, stunT: 0 };
  const missing = draw(base);
  assert.equal(missing.ok, true);
  assert.ok(missing.images > 0, 'a crier entity without spawnX still draws (no silent NaN frame)');
  const spawned = draw({ ...base, spawnX: 40 });
  assert.ok(spawned.images > 0, 'a normal crier still draws');
});

test('foe animation seeds are deterministic from the spawn, with no Math.random (ANIM-7)', () => {
  registerFoes();
  const real = Math.random;
  try {
    Math.random = () => { throw new Error('Math.random called while creating an enemy'); };
    const a = createEnemy({ kind: 'wk_salvager', x: 40, bottom: 100 });
    const b = createEnemy({ kind: 'wk_salvager', x: 40, bottom: 100 });
    const c = createEnemy({ kind: 'wk_salvager', x: 72, bottom: 100 });
    assert.equal(a.animT, b.animT, 'same kind and spawn gives the same animation phase');
    assert.equal(a.animT, animSeed('wk_salvager', a.spawnX + a.w / 2, 100));
    assert.notEqual(a.animT, c.animT, 'neighbouring foes start out of phase');
    assert.ok(a.animT >= 0 && a.animT < 1);
  } finally {
    Math.random = real;
  }
});
