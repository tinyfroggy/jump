// The Bell Hound's gait pose selection (js/works/art/astra/foe-motion.js houndPose, drawing in
// js/works/art/actors/hound.js): the walk/gallop phase comes from distance travelled in facing
// space, so feet stay planted at any speed and a stopped hound is planted idle — never marching
// in place. Pure selector only; the hound's rules live in hound.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { houndPose, HOUND_WALK_STRIDE, HOUND_GALLOP_STRIDE } from '../../../js/works/art/astra/foe-motion.js';

const foe = (overrides = {}) => ({
  state: 'stalk', t: 0, animT: 0, hurtT: 0, stunT: 0, grabbed: false, grounded: true,
  vx: 56, vy: 0, dir: 1, x: 0, y: 0, w: 30, h: 22,
  ...overrides,
});

test('hound gait: distinct walk frames across one stride, in order, and it loops', () => {
  const step = HOUND_WALK_STRIDE / 6;
  const frames = Array.from({ length: 6 }, (_, i) => houndPose(foe({ x: i * step - 15 })));
  assert.deepEqual(frames.map(f => f.state), Array(6).fill('walk'));
  assert.deepEqual(new Set(frames.map(f => f.frame)), new Set([0, 1, 2, 3, 4, 5]));
  assert.deepEqual(frames.map(f => f.frame), [0, 1, 2, 3, 4, 5]);
  assert.equal(houndPose(foe({ x: 6 * step - 15 })).frame, 0, 'one full stride loops to frame 0');
});

test('hound gait: speed 0 is the planted idle in watch and stalk, whatever the clock or place', () => {
  for (const state of ['watch', 'stalk']) {
    for (const animT of [0, 0.4, 3.7, 40]) {
      for (const x of [0, 18, 500]) {
        const p = houndPose(foe({ state, vx: 0, animT, x }));
        assert.equal(p.state, 'idle', `${state} at rest (animT ${animT}, x ${x})`);
      }
    }
  }
  assert.equal(houndPose(foe({ vx: 3 })).state, 'idle', 'a creep under the threshold still plants its feet');
});

test('hound gait: phase follows travel both ways — backing away reverses, facing left steps left', () => {
  const step = HOUND_WALK_STRIDE / 6;
  // Facing right but backing up (vx against dir): frames run backwards, foot travel stays honest.
  const backing = Array.from({ length: 4 }, (_, i) => houndPose(foe({ vx: -74, x: 300 - i * step }))).map(f => f.frame);
  assert.deepEqual(backing, [3, 2, 1, 0], 'backing away runs the gait backwards');
  // Facing left and walking left: distinct frames advance across a stride.
  const left = Array.from({ length: 6 }, (_, i) => houndPose(foe({ dir: -1, vx: -56, x: 600 - i * step })));
  assert.deepEqual(new Set(left.map(f => f.frame)), new Set([0, 1, 2, 3, 4, 5]));
});

test('hound gait: any grounded movement walks — stalk, backstep, prowl and the trip home', () => {
  for (const [label, vx] of [['stalk', 56], ['backstep', -74], ['prowl', 48], ['home', 40]]) {
    assert.equal(houndPose(foe({ vx })).state, 'walk', label);
    assert.equal(houndPose(foe({ vx, state: 'watch' })).state, 'walk', `${label} while watching`);
  }
});

test('hound gait: rush is a distance-paced 4-frame gallop; crouch deepens over the telegraph', () => {
  const step = HOUND_GALLOP_STRIDE / 4;
  const gallop = Array.from({ length: 4 }, (_, i) => houndPose(foe({ state: 'rush', vx: 235, x: i * step - 15 })));
  assert.deepEqual(gallop.map(f => f.state), Array(4).fill('gallop'));
  assert.deepEqual(new Set(gallop.map(f => f.frame)), new Set([0, 1, 2, 3]));
  assert.equal(houndPose(foe({ state: 'rush', vx: 235, x: 200 })).state, 'gallop', 'even at the rush start/stop edge');
  const crouch = [0, 0.2, 0.4, 0.55].map(t => houndPose(foe({ state: 'crouch', vx: 0, t })));
  assert.deepEqual(crouch.map(f => f.state), Array(4).fill('crouch'));
  assert.ok(crouch[0].frame < crouch[1].frame && crouch[1].frame < crouch[2].frame && crouch[2].frame <= crouch[3].frame,
    `crouch deepens in stages: ${crouch.map(f => f.frame)}`);
});

test('hound gait: airborne is a leap (rise vs fall), injury outranks it, reduced motion freezes phase', () => {
  assert.deepEqual(houndPose(foe({ grounded: false, vy: -120 })), { state: 'leap', frame: 0 });
  assert.deepEqual(houndPose(foe({ grounded: false, vy: 80 })), { state: 'leap', frame: 1 });
  assert.equal(houndPose(foe({ grounded: false, grabbed: true })).state, 'recover', 'grabbed outranks airborne');
  assert.equal(houndPose(foe({ stunT: 0.1 })).state, 'recover');
  assert.equal(houndPose(foe({ state: 'recover', vx: 0 })).state, 'recover');
  const held = [0, 90, 900].map(x => houndPose(foe({ x }), true));
  assert.deepEqual(held, [{ state: 'walk', frame: 0 }, { state: 'walk', frame: 0 }, { state: 'walk', frame: 0 }]);
  assert.deepEqual(houndPose(foe({ state: 'rush', vx: 235 }), true), { state: 'gallop', frame: 2 });
  assert.deepEqual(houndPose(foe({ state: 'crouch', t: 0 }), true), { state: 'crouch', frame: 3 });
  assert.deepEqual(houndPose(foe({ grounded: false, vy: -5 }), true), { state: 'leap', frame: 1 });
});

test('hound gait: the selector does not mutate the foe', () => {
  const e = foe({ state: 'rush', vx: 235, x: 123, animT: 2.5 });
  const before = structuredClone(e);
  houndPose(e); houndPose(e, true);
  assert.deepEqual(e, before);
});
