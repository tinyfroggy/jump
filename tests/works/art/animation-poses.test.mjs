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
