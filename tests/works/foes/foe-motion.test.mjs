// Pure pose selection for the three Astra foe actors. Pose helpers are presentation-only:
// they must preserve combat alerts while reduced motion freezes only the animation phase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { salvagerPose, trackerPose, eyePose } from '../../../js/works/art/astra/foe-motion.js';
import { FOES } from '../../../js/chapter/enemies.js';
import { createEnemy } from '../../../js/entities/enemy.js';
import { STEP } from '../../support/harness.mjs';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { SMART2 } from '../../../js/works/foes/smart2.js';

const foe = (overrides = {}) => ({
  animT: 0, hurtT: 0, stunT: 0, grabbed: false, grounded: true,
  vx: 0, x: 0, y: 0, w: 10, h: 10, homeX: 0, homeY: 0,
  fireT: FOES.sentry.telegraph + 1, recoilT: 0,
  ...overrides,
});
const player = (overrides = {}) => ({ x: 0, y: 0, w: 10, h: 10, ...overrides });

test('salvager poses separate locomotion, injury, airborne and idle states', () => {
  const walking = Array.from({ length: 8 }, (_, i) => salvagerPose(foe({ vx: 8, animT: i / 14 })));
  assert.deepEqual(new Set(walking), new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  assert.equal(salvagerPose(foe({ hurtT: 0.01 })), 8);
  assert.equal(salvagerPose(foe({ stunT: 0.01 })), 8);
  assert.equal(salvagerPose(foe({ grounded: false })), 9);
  assert.equal(salvagerPose(foe({ grounded: false, hurtT: 0.01 })), 8, 'injury outranks airborne');
  assert.equal(salvagerPose(foe({ grounded: false, stunT: 0.01 })), 8);
  // The Works hunter's tells (feat/hunter-ai-salvager-hound): alert snap-round, locked windup, lunge.
  assert.equal(salvagerPose(foe({ state: 'alert' })), 10, 'alert pose holds still on first sight');
  assert.equal(salvagerPose(foe({ state: 'windup', animT: 0 })), 11, 'windup holds the crouch frame');
  assert.ok([11, 12].includes(salvagerPose(foe({ state: 'windup', animT: 0.3 }))), 'windup shakes between its two frames');
  assert.equal(salvagerPose(foe({ state: 'charge' })), 9, 'the lunge uses the tucked airborne frame');
  assert.ok(salvagerPose(foe({ vx: 0, animT: 3 })) >= 10);
  assert.ok(salvagerPose(foe({ vx: 0, animT: 3 })) <= 13);
});

test('reduced motion holds salvager movement steady without hiding injury or airborne state', () => {
  const moving = [0, 0.4, 1.7, 8].map(animT => salvagerPose(foe({ vx: 8, animT }), true));
  assert.equal(new Set(moving).size, 1);
  assert.equal(salvagerPose(foe({ hurtT: 1 }), true), 8);
  assert.equal(salvagerPose(foe({ grounded: false }), true), 9);
  assert.equal(salvagerPose(foe({ grounded: false, hurtT: 1 }), true), 8);
});

test('tracker distinguishes idle, in-range chase, leash and alert states', () => {
  const p = player({ x: 300 });
  assert.ok(trackerPose(foe(), p) >= 0 && trackerPose(foe(), p) <= 7);
  const near = player({ x: 20 });
  const chase = trackerPose(foe({ animT: 0.3 }), near);
  assert.ok(chase >= 8 && chase <= 15);
  assert.ok(trackerPose(foe({ x: FOES.drifter.leash + 2 }), p) <= 7, 'outside home leash, tracker idles');
  for (const state of [{ hurtT: 0.1 }, { stunT: 0.1 }, { grabbed: true }]) {
    assert.equal(trackerPose(foe(state), near), 16);
  }
});

test('reduced motion freezes tracker gait but retains chase and grabbed alerts', () => {
  const p = player({ x: 20 });
  const gait = [0, 0.6, 1.2, 8].map(animT => trackerPose(foe({ animT }), p, true));
  assert.equal(new Set(gait).size, 1);
  assert.ok(gait[0] >= 8 && gait[0] <= 15, 'reduced motion retains chase pose family');
  assert.equal(trackerPose(foe({ grabbed: true }), p, true), 16);
  assert.ok(trackerPose(foe(), null, true) >= 0);
});

test('eye poses rest, telegraph, recoil and injury using sentry timing', () => {
  const { telegraph, interval } = FOES.sentry;
  assert.equal(eyePose(foe({ fireT: telegraph })), 0);
  assert.equal(eyePose(foe({ fireT: undefined })), 0, 'no timer means rest, never recoil');
  assert.deepEqual([telegraph - 0.01, telegraph / 2, 0.01].map(fireT => eyePose(foe({ fireT }))), [1, 2, 3]);
  assert.equal(eyePose(foe({ fireT: interval })), 0, 'a high timer alone is rest, not recoil');
  assert.equal(eyePose(foe({ fireT: interval, recoilT: 0.18 })), 4);
  assert.equal(eyePose(foe({ fireT: interval, recoilT: 0.01 })), 4);
  assert.equal(eyePose(foe({ fireT: interval, recoilT: 0 })), 0);
  assert.equal(eyePose(foe({ fireT: 0.1, hurtT: 0.1 })), 5);
  assert.equal(eyePose(foe({ fireT: 0.1, stunT: 0.1 })), 5);
});

test('reduced motion holds eye animation while retaining telegraph, recoil and injury alerts', () => {
  const rests = [0, 0.3, 1, 8].map(animT => eyePose(foe({ animT }), true));
  assert.equal(new Set(rests).size, 1);
  for (const fireT of [0.49, 0.3, 0.01]) assert.equal(eyePose(foe({ fireT }), true), 3);
  assert.equal(eyePose(foe({ fireT: FOES.sentry.interval, recoilT: 0.1 }), true), 4);
  assert.equal(eyePose(foe({ hurtT: 1 }), true), 5);
});

// The real sentry update drives `fireT`, so these poses are checked against it, not a hand-set timer.
// The Works Lookout (js/works/foes/smart2.js) waits out its first cooldown, gazes, locks, then fires:
// the runs below last that long plus half a second, read from its tuning rather than pinned.
const FIRST_SHOT = Math.ceil((SMART2.eye.firstCool + SMART2.eye.gaze + SMART2.eye.lock + 0.5) / STEP);
function sentryRun() {
  const s = worksSim('ZF');
  const eye = createEnemy({ kind: 'wk_eye', x: col(16), bottom: FEET - 24 });
  s.world.enemies.push(eye);
  s.at(4);
  const poses = [];
  for (let i = 0; i < FIRST_SHOT; i++) {
    s.step(1);
    poses.push({ pose: eyePose(eye), fireT: eye.fireT });
  }
  return { eye, poses };
}

test('a real sentry rests at spawn, warns in three stages, then recoils for 0.18s', () => {
  const { eye, poses } = sentryRun();
  assert.equal(eye.interval, FOES.sentry.interval);
  assert.equal(eyePose(createEnemy({ kind: 'wk_eye', x: 0, bottom: 20 })), 0, 'no recoil on spawn');
  const seq = poses.map(p => p.pose);
  const first = seq.indexOf(4);
  assert.ok(first > 0, 'it fires and recoils');
  assert.deepEqual([...new Set(seq.slice(0, first))], [0, 1, 2, 3], 'rest, then warning stages in order');
  const recoilSteps = seq.slice(first).findIndex(p => p !== 4);
  assert.ok(Math.abs(recoilSteps * STEP - 0.18) <= STEP + 1e-9, `recoil lasted ${recoilSteps} steps`);
});

test('a real sentry that loses sight right after firing still ends its recoil in 0.18s', () => {
  const s = worksSim('ZF');
  const eye = createEnemy({ kind: 'wk_eye', x: col(16), bottom: FEET - 24 });
  s.world.enemies.push(eye);
  s.at(4);
  let fired = false;
  for (let i = 0; i < FIRST_SHOT && !fired; i++) { s.step(1); fired = eyePose(eye) === 4; }
  assert.ok(fired, 'it fired');
  s.world.level.raycast = () => true; // sight lost the moment the shot leaves
  assert.ok(eye.fireT > FOES.sentry.interval - 0.2, 'the timer froze high');
  let steps = 0;
  while (eyePose(eye) === 4 && steps < 100) { s.step(1); steps++; }
  assert.ok(Math.abs(steps * STEP - 0.18) <= 2 * STEP + 1e-9, `recoil lasted ${steps} steps`);
  for (let i = 0; i < 200; i++) { s.step(1); assert.equal(eyePose(eye), 0, `rest after recoil, step ${i}`); }
  assert.ok(eye.fireT >= FOES.sentry.telegraph, 'the timer stayed frozen high');
});

test('a real sentry without line of sight never leaves rest', () => {
  const s = worksSim('ZF');
  const eye = createEnemy({ kind: 'wk_eye', x: col(16), bottom: FEET - 24 });
  s.world.enemies.push(eye);
  s.world.level.raycast = () => true;
  s.at(4);
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(eyePose(eye), 0, `step ${i}`); }
  assert.ok(eye.fireT >= FOES.sentry.telegraph, 'the real update held the timer back');
});

test('pose helpers do not mutate foe or player state', () => {
  const e = foe({ animT: 0.7, vx: 4, fireT: 0.2, recoilT: 0.1 });
  const p = player({ x: 20, y: 2 });
  const before = structuredClone({ e, p });
  salvagerPose(e); salvagerPose(e, true);
  trackerPose(e, p); trackerPose(e, p, true);
  eyePose(e); eyePose(e, true);
  assert.deepEqual({ e, p }, before);
});
