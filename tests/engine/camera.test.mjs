// Camera modes (M2 phase 5): bounds, never outrunning the player, frame-rate independence,
// mouse/reticle coordinate consistency, fixed-room framing and the unchanged baseline.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, TILE, STEP, game } from '../support/helpers.mjs';
import { SCENARIOS, runScenario, metrics, inBounds, setMode } from '../support/camcourse.mjs';
import * as config from '../../js/config.js';
import { CAMERA, CAMERA_MODES, BASE_VIEW, WIDE_VIEW } from '../../js/config.js';
import { updateCamera, snapCamera, cameraView } from '../../js/render/camera.js';
import { SANDBOX } from '../../js/levels/test-room.js';

after(() => setMode(config.DEFAULTS.camera));

// M2.1: the designer approved D (480x270 wide view) as the normal default. This test asserted
// the M1 baseline A at 384x216 until then; A stays available (and is tested below) as a dev mode.
test('default camera mode is the approved D at 480x270; A-E all remain available', () => {
  assert.equal(CAMERA.mode, 'D');
  assert.equal(config.DEFAULTS.camera, 'D');
  assert.equal(config.VIEW_W, 480);
  assert.equal(config.VIEW_H, 270);
  assert.deepEqual([config.VIEW_W, config.VIEW_H], [WIDE_VIEW.w, WIDE_VIEW.h]);
  assert.deepEqual(CAMERA_MODES, ['A', 'B', 'C', 'D', 'E']);
});

test('mode A is the M1 formula: aim-led target, follow factor dt * 8', () => {
  setMode('A');
  const s = makeSim('flat');
  s.settle();
  s.aimDeg(0);
  const c = s.center(), cam0 = { ...s.world.cam };
  const tx = c.x - 192 + 1 * CAMERA.leadX, ty = c.y - 108 + 0 * CAMERA.leadY;
  updateCamera(s.world, STEP);
  const k = STEP * 8;
  assert.ok(Math.abs(s.world.cam.x - (cam0.x + (Math.max(0, tx) - cam0.x) * k)) < 1e-9);
  assert.ok(Math.abs(s.world.cam.y - (cam0.y + (Math.max(0, Math.min(s.world.level.height - 216, ty)) - cam0.y) * k)) < 1e-9);
});

test('every mode keeps the view inside the level and the player fully on screen (whole course)', () => {
  for (const mode of CAMERA_MODES) {
    for (const sc of SCENARIOS) {
      const r = runScenario(mode, sc);
      for (const st of r.steps) {
        assert.ok(inBounds(r.world, st), `${mode}/${sc.id}: view out of level at t=${st.t.toFixed(3)}`);
        const sx = st.px - st.cx, sy = st.py - st.cy;
        assert.ok(sx - st.pw / 2 >= 0 && sx + st.pw / 2 <= st.W && sy - st.ph / 2 >= 0 && sy + st.ph / 2 <= st.H,
          `${mode}/${sc.id}: player off screen at t=${st.t.toFixed(3)}`);
      }
    }
  }
});

test('B/C/D: the player can never outrun the camera (offset capped even at sniper/dash speed)', () => {
  for (const mode of ['B', 'C', 'D']) {
    const m = metrics(SCENARIOS.map(sc => runScenario(mode, sc)));
    assert.ok(m.maxOffX <= CAMERA.maxOffX + 1e-6, `${mode}: max horizontal offset ${m.maxOffX}`);
    assert.ok(m.maxOffY <= CAMERA.maxOffY + 1e-6, `${mode}: max vertical offset ${m.maxOffY}`);
  }
});

test('the view is clamped at the level edges in every mode (left wall start and far right end)', () => {
  for (const mode of CAMERA_MODES) {
    setMode(mode);
    const s = makeSim('flat');
    s.place(1.5 * TILE, 36 * TILE);
    snapCamera(s.world);
    s.input.hold('left');
    s.step(120);
    assert.equal(s.world.cam.x, 0, `${mode}: left edge`);
    s.place(118 * TILE, 36 * TILE);
    s.input.release('left');
    s.input.hold('right');
    s.step(360);
    assert.ok(Math.abs(s.world.cam.x - (s.world.level.width - config.VIEW_W)) < 0.5, `${mode}: right edge ${s.world.cam.x}`);
    assert.ok(s.world.cam.y <= s.world.level.height - config.VIEW_H + 1e-6);
  }
});

// A bare world for driving updateCamera directly with arbitrary frame times.
function bareWorld() {
  return {
    player: { x: 400, y: 600, w: 8, h: 14, vx: 0, vy: 0, aim: { x: 1, y: 0 } },
    cam: { x: 0, y: 0 }, level: { width: 4000, height: 2000, def: {} }, effects: { shake: 0 },
  };
}

function drive(dts) {
  const w = bareWorld();
  snapCamera(w);
  let t = 0;
  const samples = [];
  for (const dt of dts) {
    // Player runs right at 300 px/s for 0.6 s, then stops; aim flips at 0.3 s.
    const v = t < 0.6 ? 300 : 0;
    w.player.vx = v;
    w.player.x += v * dt;
    w.player.aim = t < 0.3 ? { x: 1, y: 0 } : { x: -1, y: 0 };
    updateCamera(w, dt);
    t += dt;
    samples.push({ t, x: w.cam.x });
  }
  return { w, samples };
}

const steady = (dt, T) => Array.from({ length: Math.round(T / dt) }, () => dt);

test('B/C/D are frame-rate independent: 30/60/120/144 Hz and irregular timing converge to the same view', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const jitter = [];
  for (let T = 0; T < 1.5;) { const dt = 0.004 + rnd() * 0.03; jitter.push(dt); T += dt; }
  for (const mode of ['B', 'C', 'D']) {
    setMode(mode);
    const ref = drive(steady(1 / 120, 1.5));
    for (const dts of [steady(1 / 30, 1.5), steady(1 / 60, 1.5), steady(1 / 144, 1.5), jitter]) {
      const r = drive(dts);
      // Compare the view relative to the player (irregular frames move the player slightly differently).
      const d = Math.abs((r.w.cam.x - r.w.player.x) - (ref.w.cam.x - ref.w.player.x));
      assert.ok(d < 1.5, `${mode}: settled view differs by ${d.toFixed(2)} at dt≈${dts[0].toFixed(4)}`);
      // Mid-motion (t = 0.45 s) the views agree within a few pixels as well.
      const near = (smp, t) => smp.reduce((best, x) => Math.abs(x.t - t) < Math.abs(best.t - t) ? x : best);
      const a = near(r.samples, 0.45), b = near(ref.samples, a.t);
      assert.ok(Math.abs(a.x - b.x) < 6, `${mode}: mid-motion difference ${Math.abs(a.x - b.x).toFixed(2)} at dt≈${dts[0].toFixed(4)}`);
    }
  }
  setMode('A');
});

test('C: travel has priority over aim (aiming backwards while running keeps the view ahead)', () => {
  setMode('C');
  const s = makeSim('cam_lab');
  s.place(20 * TILE, 50 * TILE);
  s.settle();
  snapCamera(s.world);
  s.input.hold('right');
  s.aimDeg(180); // aim behind
  s.step(180);
  const c = s.center(), viewCenter = s.world.cam.x + config.VIEW_W / 2;
  assert.ok(viewCenter > c.x, `C: view centre ${viewCenter.toFixed(1)} should lead the player ${c.x.toFixed(1)}`);
  // Same input under the baseline: the view is pulled behind the player by the aim.
  setMode('A');
  const a = makeSim('cam_lab');
  a.place(20 * TILE, 50 * TILE);
  a.settle();
  snapCamera(a.world);
  a.input.hold('right');
  a.aimDeg(180);
  a.step(180);
  assert.ok(a.world.cam.x + config.VIEW_W / 2 < a.center().x - 16, 'A: aim behind drags the view behind');
});

test('C: aim flips do not jerk the view (aim lead is eased)', () => {
  for (const mode of ['C', 'D']) {
    setMode(mode);
    const s = makeSim('flat');
    s.settle();
    s.step(120);
    let prev = s.world.cam.x, maxStep = 0;
    for (let i = 0; i < 60; i++) {
      s.aimDeg(i % 2 ? 0 : 180);
      s.step(2);
      maxStep = Math.max(maxStep, Math.abs(s.world.cam.x - prev));
      prev = s.world.cam.x;
    }
    assert.ok(maxStep < 1, `${mode}: aim flicking moved the view ${maxStep.toFixed(2)} px per frame`);
  }
  setMode('A');
});

test('mouse/reticle consistency: the reticle is drawn within half a pixel of the aim point', () => {
  for (const mode of CAMERA_MODES) {
    setMode(mode);
    const s = makeSim('flat');
    s.settle();
    s.input.hold('right');
    let worst = 0;
    for (let i = 0; i < 90; i++) {
      s.step(1);
      // renderer.js draws the world through cameraView (no shake) = the camera rounded to pixels.
      s.world.effects.shake = 0;
      const cam = s.world.cam, drawn = cameraView(s.world);
      assert.deepEqual(drawn, { x: Math.round(cam.x), y: Math.round(cam.y) });
      // Mouse at screen (300, 60): main.js aims at cam + (300, 60) this step; the cursor is drawn
      // at screen (300, 60) of the drawn view, i.e. over world point drawn + (300, 60).
      let target = null;
      game.applyAim(s.world, { padActive: false, mouseX: 300, mouseY: 60 }, (x, y) => ({ x: x + cam.x, y: y + cam.y }));
      target = { x: cam.x + 300, y: cam.y + 60 };
      worst = Math.max(worst, Math.abs(target.x - (drawn.x + 300)), Math.abs(target.y - (drawn.y + 60)));
      assert.ok(Math.hypot(s.p.aim.x, s.p.aim.y) > 0.99);
    }
    assert.ok(worst <= 0.5, `${mode}: reticle ${worst.toFixed(2)} px from the aim point`);
  }
  setMode('A');
});

test('D: fixed wider framing 480x270 at an integer scale; every other mode restores 384x216', () => {
  const w = makeSim('flat').world;
  for (const mode of CAMERA_MODES) {
    game.setCameraMode(w, mode);
    const v = mode === 'D' ? WIDE_VIEW : BASE_VIEW;
    assert.equal(config.VIEW_W, v.w);
    assert.equal(config.VIEW_H, v.h);
    // Same 16:9 aspect; on 1920x1080 both are whole-number scales (5x and 4x): no fractional zoom.
    assert.equal(config.VIEW_W * 9, config.VIEW_H * 16);
    assert.equal(1920 % config.VIEW_W, 0);
    assert.ok(w.cam.x >= 0 && w.cam.x <= w.level.width - config.VIEW_W);
  }
  game.setCameraMode(w, 'A');
});

test('E: station K rooms are framed whole and the view pans between them', () => {
  setMode('E');
  const s = makeSim('test');
  const K = SANDBOX.BAYS.K, rooms = s.world.level.def.cameraRooms;
  assert.equal(rooms.length, 3);
  const st = game.stations(s.world).findIndex(x => x.id === 'K');
  game.goToStation(s.world, st);
  s.settle();
  s.step(120);
  const frame = r => ({ x: r[0] * TILE + ((r[2] - r[0] + 1) * TILE - config.VIEW_W) / 2, y: r[1] * TILE + ((r[3] - r[1] + 1) * TILE - config.VIEW_H) / 2 });
  let f = frame(rooms[0]);
  assert.ok(Math.abs(s.world.cam.x - f.x) < 0.5 && Math.abs(s.world.cam.y - f.y) < 0.5, `room 1 framed: ${s.world.cam.x},${s.world.cam.y} vs ${f.x},${f.y}`);
  // Walking inside the room does not move the view.
  s.input.hold('right');
  s.step(60);
  assert.ok(Math.abs(s.world.cam.x - f.x) < 0.5);
  // Walk through the doorway into room 2: the view pans smoothly and frames room 2.
  s.place((K + 21) * TILE, SANDBOX.FLOOR * TILE);
  s.step(30);
  let maxStep = 0, prev = s.world.cam.x;
  s.until(sim => sim.center().x > (K + 27) * TILE, 900, () => { maxStep = Math.max(maxStep, Math.abs(s.world.cam.x - prev)); prev = s.world.cam.x; });
  s.input.release('right');
  s.step(180, () => { maxStep = Math.max(maxStep, Math.abs(s.world.cam.x - prev)); prev = s.world.cam.x; });
  f = frame(rooms[1]);
  assert.ok(Math.abs(s.world.cam.x - f.x) < 0.5, `room 2 framed: ${s.world.cam.x} vs ${f.x}`);
  assert.ok(maxStep < 384 * 0.1, `pan is a smooth transition, max ${maxStep.toFixed(1)} px/step`);
  // The tall room scrolls vertically inside its bounds and never shows above its ceiling.
  const r3 = rooms[2];
  s.place((K + 68) * TILE, 14 * TILE);
  s.settle();
  s.step(240);
  assert.ok(Math.abs(s.world.cam.y - r3[1] * TILE) < 0.5, `top of room 3: ${s.world.cam.y} vs ${r3[1] * TILE}`);
  s.place((K + 55) * TILE, 38 * TILE);
  s.settle();
  s.step(240);
  assert.ok(Math.abs(s.world.cam.y - ((r3[3] + 1) * TILE - config.VIEW_H)) < 0.5, `bottom of room 3: ${s.world.cam.y}`);
  setMode('A');
});

test('snap on (re)spawn: every mode starts at a valid, clamped view at every sandbox station', () => {
  for (const mode of CAMERA_MODES) {
    setMode(mode);
    const s = makeSim('test');
    const list = game.stations(s.world);
    for (let i = 0; i < list.length; i++) {
      game.goToStation(s.world, i);
      const { x, y } = s.world.cam, L = s.world.level;
      assert.ok(x >= 0 && y >= 0 && x <= L.width - config.VIEW_W && y <= L.height - config.VIEW_H, `${mode}/${list[i].id}`);
    }
  }
  setMode('A');
});
