// Boss pose selection (ANIM-1, ANIM-9, ANIM-11): every boss telegraph and attack pose runs on its
// state-local clock, starting at frame 0 whatever world.t is, and the one-shot cast/slam frames
// that used to be unreachable actually play across their state's simulation duration.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { poseOf as abbessPose, AB } from '../../../js/works/bosses/abbess.js';
import { poseOf as matronPose, MT } from '../../../js/works/bosses/matron.js';
import { poseOf as scrivenerPose, SC } from '../../../js/works/bosses/scrivener.js';
import { poseOf as weighmasterPose, WM } from '../../../js/works/bosses/weighmaster.js';

const framesOver = (poseFn, base, duration, samples = 240) => {
  const out = [];
  for (let k = 0; k <= samples; k++) {
    const t = (duration * k) / samples;
    out.push(poseFn({ ...base, t }, 123.456).i);
  }
  return out;
};

test('boss telegraph poses start on frame 0 from state time, never world time (ANIM-1)', () => {
  const cases = [
    // [poseOf, base state, fps, states]
    [abbessPose, { phase: 1 }, 12, ['halo_tele', 'chime_tele']],
    [abbessPose, { phase: 2 }, 12, ['halo_tele', 'chime_tele']],
    [matronPose, { phase: 1 }, 9, ['creep', 'lunge_tele']],
    [matronPose, { phase: 1 }, 10, ['thread_tele', 'thread_fire', 'seam_tele']],
    [matronPose, { phase: 2 }, 10, ['thread_tele', 'thread_fire', 'seam_tele']],
    [scrivenerPose, { phase: 1 }, 8, ['walk', 'write_tele', 'write']],
    [scrivenerPose, { phase: 1 }, 10, ['cast', 'blot_tele', 'blot']],
    [weighmasterPose, { phase: 1 }, 10, ['tithe_tele', 'skull_tele', 'walk', 'skull_fire']],
    [weighmasterPose, { phase: 2 }, 10, ['tithe_tele', 'skull_tele']],
  ];
  for (const [poseFn, extra, fps, states] of cases) {
    for (const state of states) {
      for (const worldT of [0, 0.137, 3.71, 99.9]) {
        const p0 = poseFn({ ...extra, state, t: 0 }, worldT);
        assert.equal(p0.i, 0, `${state} starts on frame 0 (world t ${worldT})`);
        const p1 = poseFn({ ...extra, state, t: 1 / fps }, worldT);
        assert.equal(p1.i, 1, `${state} advances on its state clock at ${fps} fps`);
      }
      const a = poseFn({ ...extra, state, t: 0.27 }, 1.1);
      const b = poseFn({ ...extra, state, t: 0.27 }, 88.2);
      assert.deepEqual(a, b, `${state} ignores world.t`);
    }
  }
});

test('Abbess cast plays its halo-gone frames 3..7 across the attack (ANIM-9)', () => {
  for (const phase of [1, 2]) {
    const chime = [];
    for (let k = 0; k <= 240; k++) {
      const t = (AB.chime.after * k) / 240;
      chime.push(abbessPose({ state: 'chime', phase, t, castT: t }, 4.2).i);
      assert.equal(abbessPose({ state: 'chime', phase, t, castT: t }, 0.1).i, chime.at(-1), 'chime cast ignores world time');
    }
    assert.equal(chime[0], 0, `phase ${phase}: chime cast starts on frame 0`);
    assert.equal(chime.at(-1), 7, `phase ${phase}: chime cast ends on frame 7`);
    assert.deepEqual([...new Set(chime)], [0, 1, 2, 3, 4, 5, 6, 7], `phase ${phase}: every cast frame plays`);
    assert.ok(chime.some(i => i >= 3), `phase ${phase}: bare-headed cast frames are reachable`);

    const censerDur = AB.censer.tele[phase - 1] + AB.censer.hot + AB.censer.after;
    const censer = [];
    for (let k = 0; k <= 240; k++) {
      const t = (censerDur * k) / 240;
      const state = t < AB.censer.tele[phase - 1] ? 'censer_tele' : 'censer';
      censer.push(abbessPose({ state, phase, t, castT: t }, 9.9).i);
      assert.equal(abbessPose({ state, phase, t, castT: t }, 0.1).i, censer.at(-1), 'cast frame is state-local, not world time');
    }
    assert.equal(censer[0], 0);
    assert.equal(censer.at(-1), 7);
    assert.ok(censer.some(i => i >= 3), `phase ${phase}: the censer cast also reaches the bare-headed frames`);
    for (let k = 1; k < censer.length; k++) assert.ok(censer[k] >= censer[k - 1], `phase ${phase}: cast never wraps backwards`);
  }
});

test('Weighmaster slam plays frames 0..7, including 4..7, over the strike (ANIM-9)', () => {
  for (const phase of [1, 2]) {
    const slam = framesOver(weighmasterPose, { state: 'slam', phase }, WM.tithe.slam);
    assert.equal(slam[0], 0, 'slam starts on frame 0');
    assert.equal(slam.at(-1), 7, 'slam reaches its last frame');
    for (let k = 1; k < slam.length; k++) assert.ok(slam[k] >= slam[k - 1], 'slam plays once and never wraps');
    const seen = new Set(slam);
    for (const f of [0, 1, 2, 3, 4, 5, 6, 7]) assert.ok(seen.has(f), `phase ${phase}: slam frame ${f} is played`);
  }
  const stomp = framesOver(weighmasterPose, { state: 'stomp', phase: 1 }, WM.stomp.hot);
  assert.equal(stomp[0], 0);
  assert.equal(stomp.at(-1), 7);
  assert.deepEqual([...new Set(stomp)], [0, 1, 2, 3, 4, 5, 6, 7], 'stomp slam also plays every frame');
});

test('boss pose selectors return a valid frame for extreme state timers (ANIM-4)', () => {
  const timers = [-1e9, -0.001, 0, 0.1, 1.5, 1e9, NaN, Infinity, -Infinity];
  const bossPoses = [
    [abbessPose, { phase: 1 }, ['hover', 'drift', 'toll', 'halo_tele', 'chime_tele', 'chime', 'censer_tele', 'censer', 'bare', 'dying', 'dead']],
    [matronPose, { phase: 1 }, ['idle', 'creep', 'thread', 'thread_tele', 'thread_fire', 'lunge_tele', 'lunge', 'spent', 'seam_tele', 'dying', 'dead']],
    [scrivenerPose, { phase: 1 }, ['read', 'walk', 'write_tele', 'write', 'cast', 'replay', 'blot_tele', 'blot', 'reel', 'dying', 'dead']],
    [weighmasterPose, { phase: 1 }, ['idle', 'walk', 'tithe_tele', 'slam', 'spent', 'skull_tele', 'skull_fire', 'stomp_tele', 'stomp', 'rise', 'dying', 'dead']],
  ];
  for (const [poseFn, extra, states] of bossPoses) {
    for (const state of states) {
      for (const t of timers) {
        for (const worldT of [0, 2.5, NaN, Infinity]) {
          const p = poseFn({ ...extra, state, t, castT: t }, worldT);
          assert.ok(typeof p.pose === 'string', `${state} pose name`);
          assert.ok(Number.isInteger(p.i) && p.i >= 0 && p.i < 8, `${state} t=${t} worldT=${worldT} -> i=${p.i}`);
        }
      }
    }
  }
});

test('every foe, boss and hero pose helper returns a valid frame for extreme timers (ANIM-4, R-ANIM-6)', async () => {
  const { choose, POSES } = await import('../../../js/works/art/actors/hero.js');
  const { cantorPose } = await import('../../../js/works/art/actors/cantor.js');
  const { censerPose } = await import('../../../js/works/art/actors/censer.js');
  const { mimicPose } = await import('../../../js/works/art/actors/mimic.js');
  const { veilPose } = await import('../../../js/works/art/actors/veil.js');
  const { spindlePose } = await import('../../../js/works/art/actors/spindle.js');
  const { reaverPose } = await import('../../../js/works/art/actors/reaver.js');
  const { mothPose } = await import('../../../js/works/art/actors/moth.js');
  const { kilnPose } = await import('../../../js/works/art/actors/kiln.js');
  const { lanternPose } = await import('../../../js/works/art/actors/lantern.js');
  const { cruciblePose } = await import('../../../js/works/art/actors/crucible.js');
  const { oculistPose } = await import('../../../js/works/art/actors/oculist.js');
  const { pallbearerPose } = await import('../../../js/works/art/actors/pallbearer.js');
  const { salvagerSheetPose } = await import('../../../js/works/art/actors/salvager.js');
  const { trackerSheetPose } = await import('../../../js/works/art/actors/tracker.js');
  const { choirPose } = await import('../../../js/works/art/actors/choir.js');
  const { carrierPose } = await import('../../../js/works/art/actors/carrier.js');
  const { pistonSheetPose } = await import('../../../js/works/art/actors/piston.js');
  const { revenantSheetPose } = await import('../../../js/works/art/actors/revenant.js');
  const { hangedPose } = await import('../../../js/works/art/actors/claude/hanged.js');
  const { flayerPose } = await import('../../../js/works/art/actors/claude/flayer.js');
  const { crierPose } = await import('../../../js/works/art/actors/claude/crier.js');
  const { eyeSheetPose, houndPose } = await import('../../../js/works/art/astra/foe-motion.js');
  const { registrarPose, clerkPose } = await import('../../../js/works/art/actors/boss-pose.js');
  const { counterweightBodyPose, counterweightWeightPose } = await import('../../../js/works/b3/pose.js');
  const timers = [-1e9, -0.001, 0, 0.05, 0.5, 1e9, NaN, Infinity, -Infinity];
  const world = { t: NaN, player: { x: 100, y: 100, w: 8, h: 14 } };
  const call = fn => {
    for (const t of timers) for (const state of ['watch', 'windup', 'open', 'closing', 'hurt', 'rest', 'dormant', 'transition', 'dying', 'dead', 'crouch', 'rush', 'lunge', 'slashWind', 'slash', 'recover', 'pollen']) {
      const e = { kind: 'wk_x', state, t, stateT: t, animT: t, hurtT: 0.2, stunT: 0, grabbed: false, grounded: true, vx: 0, vy: 0, dir: 1, x: 100, y: 100, w: 20, h: 20, smT: t, fireT: t, recoilT: t, blinkT: t, windT: t, slapT: t, slashT: t, cleaveT: t, upperT: t, waveT: t, slamT: t, plungeLandT: t, after: 'slash', cut: 'cleave', impact: true, bank: t, pb: { state: 'awaken', t }, sm: 'needles', hot: true, bank: t };
      for (const wt of timers) {
        const w2 = { ...world, t: wt };
        const p = fn(e, w2);
        if (Array.isArray(p)) {
          assert.equal(typeof p[0], 'string', `pose name ${p[0]}`);
          assert.ok(Number.isInteger(p[1]) && p[1] >= 0 && p[1] < (POSES[p[0]] || 1), `hero frame ${p[1]} ${p[0]}`);
        } else if (typeof p === 'number') {
          assert.ok(Number.isInteger(p) && p >= 0 && p < 64, `frame ${p}`);
        } else if (p && typeof p === 'object') {
          const frame = p.frame != null ? p.frame : p.i;
          if (frame !== undefined) assert.ok(Number.isInteger(frame) && frame >= 0 && frame < 64, `${state} t=${t} wt=${wt} -> ${frame}`);
          if (p.state !== undefined) assert.equal(typeof p.state, 'string');
        }
      }
    }
  };
  for (const fn of [salvagerSheetPose, e => trackerSheetPose(e, world), choirPose, e => carrierPose(e, world),
    e => pistonSheetPose(e, world), revenantSheetPose, hangedPose, flayerPose, crierPose, cantorPose, censerPose,
    mimicPose, veilPose, spindlePose, reaverPose, mothPose, kilnPose, lanternPose, cruciblePose, oculistPose,
    pallbearerPose, eyeSheetPose, e => houndPose(e, false), e => houndPose(e, true)]) call(fn);
  for (const t of timers) for (const hurt of [0, 0.9, 0.99]) for (const slash of [null, { t, ang: 0.5, flip: false, dir: { x: 1, y: 0 }, face: 1 }]) {
    const w = { works: {}, t, sword: { slash } };
    const h = { pose: 'dash', t, hurt, slash, landT: t, airT: t, grounded: true, vy: 0, x: 0, bottom: 0, w: 8, h: 14, flip: false, facing: 1 };
    const p = choose(w, h);
    assert.equal(typeof p[0], 'string', `hero pose ${p[0]}`);
    assert.ok(Number.isInteger(p[1]) && p[1] >= 0 && p[1] < (POSES[p[0]] || 1), `hero frame ${p[1]} ${p[0]}`);
  }
  // Boss pose helpers.
  const st = { A: { floorY: 160 }, bx: 100, cx: 100, cy: 80, face: 1, phase: 1, state: 'hover', t: NaN, castT: NaN, open: false, active: true, levels: [], flash: 0, windowDmg: 0, hot: false };
  for (const t of timers) for (const state of ['hover', 'drift', 'toll', 'halo_tele', 'chime', 'censer', 'bare', 'dying', 'dead', 'creep', 'thread_tele', 'lunge', 'spent', 'seam_tele', 'walk', 'write_tele', 'cast', 'replay', 'reel', 'tithe_tele', 'slam', 'stomp', 'stomp_tele', 'skull_fire', 'rise', 'rest', 'dormant', 'transition', 'curtain_on', 'tier_crush']) {
    const s = { ...st, state, t };
    const q = registrarPose(s, t); assert.ok(Number.isInteger(q.coreFrame) && q.coreFrame >= 0 && q.coreFrame <= 5);
    const c = clerkPose(s, t); if (!c.dead) assert.ok(Number.isInteger(c.frame) && c.frame >= 0 && c.frame <= 20);
    assert.ok(Number.isInteger(counterweightBodyPose(s).frame) && counterweightBodyPose(s).frame >= 0 && counterweightBodyPose(s).frame <= 4);
    assert.ok(Number.isInteger(counterweightWeightPose(s).frame));
  }
});
