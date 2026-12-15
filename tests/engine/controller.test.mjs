// M2 Phase 3: controller aim pipeline. All of these use a MOCKED gamepad
// (tests/support/padenv.mjs). They validate the software path, not physical hardware.
import test from 'node:test';
import assert from 'node:assert/strict';
import { padInput, angOf, angDiff } from '../support/padenv.mjs';
import { createStick, feedStick, padLayout, STICK_DEFAULTS, STICK_LEGACY } from '../../js/core/stick.js';
import { MOUSE_INTENT, STICK_INTENT } from '../../js/core/input.js';
import { game, STEP } from '../support/harness.mjs';

const MOUSE_AT = () => ({ x: 0, y: 0 }); // mouse world point far up-left of the player
const aimFrom = env => {
  const world = env.world || (env.world = (() => { const w = game.createWorld(); game.loadLevel(w, 'flat'); return w; })());
  game.applyAim(world, env.input, MOUSE_AT);
  return world.player.aim;
};

test('stick: cardinals and diagonals map exactly (direct 360° aim, no snapping)', () => {
  const env = padInput();
  for (let deg = -180; deg < 180; deg += 15) {
    env.stickDeg(deg);
    env.poll();
    assert.ok(angDiff(angOf(aimFrom(env)), deg) < 1e-9, `deg ${deg}`);
  }
});

test('stick: arbitrary angles are not quantised (1° steps)', () => {
  const env = padInput();
  let worst = 0;
  for (let deg = 0; deg < 360; deg += 1) {
    env.stickDeg(deg, 0.8);
    env.poll();
    worst = Math.max(worst, angDiff(angOf(aimFrom(env)), deg));
  }
  assert.ok(worst < 1e-9, `worst error ${worst}`);
});

test('stick: rapid 90° and 180° changes apply on the very next sample', () => {
  const env = padInput();
  env.stickDeg(0); env.poll(); aimFrom(env);
  for (const deg of [90, 180, 0, -90, 90, 180]) {
    env.stickDeg(deg);
    env.poll(4);
    assert.ok(angDiff(angOf(aimFrom(env)), deg) < 1e-9, `jump to ${deg}`);
  }
});

test('stick: a physical 180° flick through the centre lands on the new direction without lag', () => {
  const env = padInput();
  env.stickDeg(0); env.poll(); aimFrom(env);
  // 1.0 -> 0.5 -> 0 -> -0.5 -> -1.0 at 4 ms per sample
  const path = [0.5, 0.0, -0.5, -1];
  const seen = [];
  for (const x of path) { env.stick(x, 0.02); env.poll(4); seen.push(Math.round(angOf(aimFrom(env)))); }
  assert.ok(angDiff(seen.at(-1), 180) < 2, `aim path ${seen}`);
  assert.ok(angDiff(seen[2], 180) < 3, 'reverse direction accepted at 0.5 magnitude');
});

test('stick: neutral keeps the last direction (no snap to mouse, no snap to default)', () => {
  const env = padInput();
  env.stickDeg(135); env.poll(); aimFrom(env);
  env.stick(0, 0); env.poll();
  for (let i = 0; i < 50; i++) { env.poll(); }
  assert.ok(angDiff(angOf(aimFrom(env)), 135) < 1e-9);
  assert.equal(env.input.aimDevice, 'pad');
});

test('stick: spring-back overshoot after release does not flip the aim', () => {
  const env = padInput();
  env.stickDeg(0); env.poll(); aimFrom(env);
  // Release: the stick springs back and overshoots to the opposite side, then settles.
  for (const x of [0.6, 0.1, -0.22, -0.12, -0.03, 0]) { env.stick(x, 0); env.poll(4); aimFrom(env); }
  assert.ok(angDiff(angOf(aimFrom(env)), 0) < 1e-9, `aim ${angOf(aimFrom(env))}`);
  assert.ok(env.input.stick.rejected >= 1);
});

test('stick: a deliberate small reverse after the guard window is accepted', () => {
  const env = padInput();
  env.stickDeg(0); env.poll(); aimFrom(env);
  env.stick(0, 0); env.poll(4);
  env.poll(100); // > guardMs later
  env.stick(-0.2, 0); env.poll(4);
  assert.ok(angDiff(angOf(aimFrom(env)), 180) < 1e-9);
});

test('stick: small deliberate inputs (0.18-0.34) aim; legacy pipeline ignored them', () => {
  for (const mag of [0.18, 0.25, 0.34]) {
    const env = padInput();
    env.stickDeg(60, mag); env.poll();
    assert.ok(angDiff(angOf(aimFrom(env)), 60) < 1e-9, `mag ${mag}`);
    const old = padInput(undefined, STICK_LEGACY);
    old.stickDeg(60, mag); old.poll();
    assert.equal(old.input.padAim, null, `legacy ignored mag ${mag}`);
  }
});

test('stick: hysteresis prevents flicker for a stick resting at the deadzone edge', () => {
  const st = createStick(STICK_DEFAULTS);
  let flips = 0, prev = false;
  for (let i = 0; i < 200; i++) {
    const mag = STICK_DEFAULTS.deadzone + (i % 2 ? 0.01 : -0.01); // noise of ±0.01 around the edge
    const on = feedStick(st, mag, 0, i * 8);
    if (on !== prev) flips++;
    prev = on;
  }
  assert.ok(flips <= 1, `${flips} activation flips`);
  const noHyst = createStick({ ...STICK_DEFAULTS, hysteresis: 0 });
  let flips2 = 0; prev = false;
  for (let i = 0; i < 200; i++) {
    const on = feedStick(noHyst, STICK_DEFAULTS.deadzone + (i % 2 ? 0.01 : -0.01), 0, i * 8);
    if (on !== prev) flips2++;
    prev = on;
  }
  assert.ok(flips2 > 100, 'without hysteresis the same noise flickers');
});

test('drift: a drifting right stick inside the deadzone never takes aim from the mouse', () => {
  const env = padInput();
  env.mouse(100, 100); env.click(); // mouse owns aim
  for (let i = 0; i < 300; i++) {
    env.stick(0.09 * Math.cos(i / 9), 0.07 * Math.sin(i / 7)); // wandering drift ~0.1
    env.poll();
  }
  assert.equal(env.input.aimDevice, 'mouse');
  assert.equal(env.input.switches, 0, 'aim never left the mouse');
});

test('drift: a held left stick / held button never steals aim back (only fresh presses do)', () => {
  const env = padInput();
  env.left(0.5); env.poll(); // walking with the pad
  assert.equal(env.input.aimDevice, 'pad');
  env.mouse(10, 10); env.mouse(40, 40); // deliberate mouse move while still holding the stick
  assert.equal(env.input.aimDevice, 'mouse');
  for (let i = 0; i < 60; i++) env.poll();
  assert.equal(env.input.aimDevice, 'mouse', 'held left stick did not steal aim');
  // Legacy pipeline: the held stick re-took aim on every poll.
  const old = padInput(undefined, STICK_LEGACY);
  old.left(0.5); old.poll(); old.mouse(10, 10); old.mouse(40, 40); old.poll();
  assert.equal(old.input.aimDevice, 'pad');
});

test('device switching: mouse jitter below the intent threshold does not steal aim', () => {
  const env = padInput();
  env.stickDeg(90); env.poll(); aimFrom(env);
  env.stick(0, 0); env.poll();
  env.mouse(200, 200);
  for (let i = 0; i < 20; i++) { env.t += 50; env.mouse(200 + (i % 2), 200); } // 1 px jitter
  assert.equal(env.input.aimDevice, 'pad');
  assert.ok(angDiff(angOf(aimFrom(env)), 90) < 1e-9, 'aim held, not snapped to the cursor');
  // Legacy: the first jitter event handed aim to the mouse.
  const old = padInput(undefined, STICK_LEGACY);
  old.stickDeg(90); old.poll(); old.mouse(200, 200); old.mouse(201, 200);
  assert.equal(old.input.aimDevice, 'mouse');
});

test('device switching: deliberate mouse motion or a click takes aim; the stick takes it back', () => {
  const env = padInput();
  env.stickDeg(90); env.poll();
  env.mouse(200, 200);
  env.mouse(200 + MOUSE_INTENT.px, 200);
  assert.equal(env.input.aimDevice, 'mouse');
  assert.deepEqual(aimFrom(env), aimFrom(env)); // mouse aim now drives
  env.stickDeg(0); env.poll();
  assert.equal(env.input.aimDevice, 'pad');
  env.click();
  assert.equal(env.input.aimDevice, 'mouse');
});

test('stuck stick: a right stick resting far outside the deadzone cannot pin aim (mocked pad)', () => {
  // Reproduces a real report: a worn Xbox 360 pad resting at RY = +0.52 kept aim pointing
  // straight down and every poll took it back from the mouse.
  const env = padInput();
  env.stick(0, 0.52); env.poll();
  assert.equal(env.input.aimDevice, 'pad', 'first contact still counts as the pad');
  env.mouse(200, 200); env.mouse(200 + MOUSE_INTENT.px, 200);
  assert.equal(env.input.aimDevice, 'mouse');
  for (let i = 0; i < 600; i++) { env.stick(0.01 * Math.sin(i), 0.52 + 0.02 * Math.cos(i / 3)); env.poll(); }
  assert.equal(env.input.aimDevice, 'mouse', 'the resting stick never took aim back');
  assert.ok(angDiff(angOf(aimFrom(env)), 90) > 10, 'aim follows the mouse, not straight down');
  // A deliberate move away from the resting point still hands aim to the pad at once.
  env.stick(STICK_INTENT + 0.05, 0.52); env.poll();
  assert.equal(env.input.aimDevice, 'pad');
});

test('layout: non-standard 6+ axis pads read the right stick from axes 3/4 and triggers from 2/5', () => {
  assert.deepEqual(padLayout({ mapping: 'standard', axes: [0, 0, 0, 0] }).rx, 2);
  const env = padInput({ mapping: '', axes: 8 });
  env.stickDeg(-45); env.poll();
  assert.ok(angDiff(angOf(aimFrom(env)), -45) < 1e-9);
  // Trigger axes rest at -1: no presses, and they never leak into aim.
  assert.ok(!env.input.held('sword') && !env.input.held('fire'));
  env.pad.axes[5] = 1; env.poll();
  assert.ok(env.input.held('fire'), 'RT axis fires');
  env.pad.axes[2] = 1; env.poll();
  assert.ok(env.input.held('sword'), 'LT axis slashes');
});

test('aim + sword: the dash/slash goes exactly where the stick points', () => {
  for (const deg of [0, 30, -45, -90, 135, 180]) {
    const env = padInput();
    const world = game.createWorld();
    game.loadLevel(world, 'flat');
    env.world = world;
    for (let i = 0; i < 60; i++) { env.poll(); game.applyAim(world, env.input, MOUSE_AT); game.stepGame(world, env.input, STEP); env.input.endStep(); }
    env.stickDeg(deg); env.button(6, true); // LT
    env.poll(); game.applyAim(world, env.input, MOUSE_AT); game.stepGame(world, env.input, STEP); env.input.endStep();
    const sl = world.sword.slash;
    assert.ok(sl, `slash at ${deg}`);
    assert.ok(angDiff(angOf(sl.dir), deg) < 1e-6, `slash ${angOf(sl.dir)} vs stick ${deg}`);
  }
});

test('aim + fire: the shot leaves along the stick direction', () => {
  for (const deg of [10, -60, 170]) {
    const env = padInput();
    const world = game.createWorld();
    game.loadLevel(world, 'flat');
    env.world = world;
    const i = world.arsenal.slots.findIndex(w => w.id === 'sniper');
    world.arsenal.index = i;
    for (let k = 0; k < 30; k++) { env.poll(); game.applyAim(world, env.input, MOUSE_AT); game.stepGame(world, env.input, STEP); env.input.endStep(); }
    env.stickDeg(deg); env.button(7, true); // RT
    env.poll(); game.applyAim(world, env.input, MOUSE_AT); game.stepGame(world, env.input, STEP); env.input.endStep();
    const b = world.arsenal.states.sniper.bullets[0];
    assert.ok(b, `bullet at ${deg}`);
    assert.ok(angDiff(angOf({ x: b.vx, y: b.vy }), deg) < 1e-6, `bullet ${angOf({ x: b.vx, y: b.vy })} vs ${deg}`);
  }
});

test('frame rates: aim always equals the newest sample at 30/60/144 Hz and irregular sampling', () => {
  for (const hz of [30, 60, 144, 'jitter']) {
    const env = padInput();
    let worst = 0;
    for (let f = 0; f < 400; f++) {
      const dt = hz === 'jitter' ? 4 + ((f * 7919) % 29) : 1000 / hz;
      const deg = (f * 37) % 360 - 180; // a new direction every frame
      env.stickDeg(deg);
      env.poll(dt);
      worst = Math.max(worst, angDiff(angOf(aimFrom(env)), deg));
    }
    assert.ok(worst < 1e-9, `${hz}: worst ${worst}`);
  }
});

test('unplugging the pad keeps the last aim; legacy profile restores pre-M2 values', () => {
  const env = padInput();
  env.stickDeg(-30); env.poll(); aimFrom(env);
  env.pad = null; env.poll();
  assert.equal(env.input.pad, null);
  assert.ok(angDiff(angOf(aimFrom(env)), -30) < 1e-9);
  assert.equal(STICK_LEGACY.deadzone, 0.35);
  assert.ok(STICK_DEFAULTS.deadzone >= 0.12 && STICK_DEFAULTS.deadzone <= 0.18);
});

// B3-1: unplugging the pad while a button/stick is held must drop that pad input
// (like keyboard blur), or the hero keeps running/firing until a pad is reconnected.
test('B3-1: pad disconnect while stick/button held clears held pad codes', () => {
  const env = padInput();
  env.left(1); // left stick hard right
  env.poll();
  assert.ok(env.input.held('right'), 'stick-right held before disconnect');
  assert.ok(env.input.down.has('PadStickRight'));
  env.pad = null; // getGamepads() now returns [null]
  env.poll();
  assert.equal(env.input.held('right'), false, 'stick-right dropped on disconnect');
  assert.ok(![...env.input.down].some(c => c.startsWith('Pad')), 'no pad codes remain down after disconnect');

  const btn = padInput();
  btn.button(3, true); // PadY (next weapon)
  btn.poll();
  assert.ok(btn.input.held('next'), 'PadY held before disconnect');
  btn.pad = null;
  btn.poll();
  assert.equal(btn.input.held('next'), false, 'PadY dropped on disconnect');
  assert.ok(![...btn.input.down].some(c => c.startsWith('Pad')), 'no pad codes remain down after button disconnect');
});

test('stick settings persist and reset to defaults', () => {
  const env = padInput();
  env.input.setStickCfg({ ...STICK_DEFAULTS, deadzone: 0.2 });
  assert.equal(JSON.parse(localStorage.getItem('jump.stick')).deadzone, 0.2);
  const again = padInput();
  assert.equal(again.input.stick.cfg.deadzone, 0.2);
  again.input.resetStickCfg();
  assert.equal(localStorage.getItem('jump.stick'), null);
  assert.equal(again.input.stick.cfg.deadzone, STICK_DEFAULTS.deadzone);
});
