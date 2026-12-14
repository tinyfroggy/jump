// Proving Lane (A5) animation timing: rail travel/stall/catch-up, catch jolt and
// flinch, dust and lamp placement, bounds, continuity and reduced motion. Room-level
// checks at the end: SCENES.A5 baked/rendered at both ends of the lane under every
// presentation setting, and the pistol/sign/foe spawns in the real A5 sim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { provingMotion, crossedProvingCatch } from '../../../js/works/art/astra/proving.js';
import { worksSim } from '../../support/works-kit.mjs';
import { SCENES } from '../../../js/works/view/look.js';
import { richGrid } from '../../../js/works/art/grid.js';

const at = (t, reduced) => provingMotion(t, reduced);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

// Sample one channel over a time span at a fixed step.
const scan = (fn, from, to, step) => {
  const out = [];
  for (let t = from; t <= to + 1e-12; t += step) out.push(fn(t));
  return out;
};

test('returns exactly the five pose fields', () => {
  assert.deepEqual(Object.keys(at(1.2)).sort(), ['dust', 'flinch', 'jolt', 'lamp', 'travel']);
});

test('reduced motion is the settled still pose at every time', () => {
  for (const t of [0, 1, 3.4, 3.8, 5, 9, 20.3]) {
    assert.deepEqual(at(t, true), { travel: 0, jolt: 0, flinch: 0, dust: -1, lamp: 1 });
  }
});

test('travel runs at 14px/s before the catch and is back on schedule after catch-up', () => {
  near(at(0).travel, 0);
  near(at(1).travel, 14);
  near(at(3).travel, 42);
  near(at(3.4).travel, 44.8);
  near(at(4).travel, 44.8);
  near(at(4.4).travel, 50.4);
  near(at(5).travel, 67.2);
  near(at(5.4).travel, 75.6);
  near(at(9).travel, 126); // exactly one cycle's distance per cycle
  near(at(10).travel, 140);
  near(at(18).travel, 252);
});

test('travel stalls flat at the catch, slows into it, and speeds up to catch up', () => {
  near(at(3.4).travel, at(4.0).travel); // no distance covered while stalled
  near(at(3.9).travel, at(3.4).travel);
  // Slowing into the catch covers less than running would have.
  assert.ok(at(3.4).travel - at(3.0).travel < 14 * 0.4);
  assert.ok(at(3.4).travel > at(3.0).travel);
  // Deceleration averages half of 14px/s over the 0.4s span.
  near(at(3.4).travel - at(3.0).travel, 2.8);
  // Catch-up: 28px/s between 4.4s and 5.0s, twice the normal run.
  near(at(5.0).travel - at(4.4).travel, 16.8);
  // Settling back covers the average of 28px/s and 14px/s over the 0.4s span.
  near(at(5.4).travel - at(5.0).travel, 8.4);
  // The stall repeats in the next cycle.
  near(at(12.4).travel, at(13.0).travel);
});

test('travel is monotonic and continuous within and across cycles', () => {
  const step = 0.002;
  const samples = scan((t) => at(t).travel, 0, 27, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `travel went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.07, `travel jumped at step ${i}`); // <= ~28px/s * step
  }
  near(at(9.001).travel - at(8.999).travel, 14 * 0.002, 1e-6); // no seam at the cycle boundary
  near(at(18.001).travel - at(17.999).travel, 14 * 0.002, 1e-6);
});

test('travel is continuous with the joining speed at every segment join', () => {
  // [join time, rail speed there in px/s]: the speed matches on both sides of
  // every join, so a symmetric step across it covers speed * 0.002.
  const joins = [
    [0, 14], [3.0, 14], [3.4, 0], [4.0, 0], [4.4, 28],
    [5.0, 28], [5.4, 14], [9.0, 14], [18.0, 14],
  ];
  for (const [join, speed] of joins) {
    near(at(join + 0.001).travel - at(join - 0.001).travel, speed * 0.002, 1e-6);
  }
});

test('travel advances by exactly one cycle distance per cycle', () => {
  for (const t of [0, 0.7, 3.2, 3.8, 4.2, 5.2, 8.9]) {
    near(at(t + 9).travel - at(t).travel, 126);
    near(at(t + 18).travel - at(t).travel, 252);
  }
});

test('jolt is a short damped recoil at the catch and zero elsewhere', () => {
  near(at(3.4).jolt, 0); // starts from rest at the catch
  assert.ok(at(3.52).jolt < -0.8, `first recoil ${at(3.52).jolt}`);
  // Damped pendulum: the swing back the other way is smaller than the first,
  // and the sign keeps alternating while it settles.
  const swings = scan((t) => at(t).jolt, 3.4, 4.7, 0.001);
  const first = Math.min(...swings);
  const back = Math.max(...swings.filter((_, i) => 3.4 + i * 0.001 > 3.6));
  assert.ok(first < -0.8);
  assert.ok(back > 0.1 && back < -first);
  assert.ok(at(3.76).jolt > 0.2, `opposite swing ${at(3.76).jolt}`);
  assert.ok(at(4.0).jolt < -0.1, `next swing ${at(4.0).jolt}`);
  near(at(4.7).jolt, 0); // faded to exactly zero by 4.7s
  for (const t of [0, 1, 3.0, 3.4, 4.7, 5, 8.9, 9, 12.4, 13.7]) near(at(t).jolt, 0);
});

test('flinch peaks through the catch with a subtle tremor while running', () => {
  near(at(3.65).flinch, 1);
  near(at(3.8).flinch, 1); // peak of the catch pulse
  near(at(3.95).flinch, 1);
  assert.ok(at(3.5).flinch > 0 && at(3.5).flinch < 1); // ramping into the catch flinch
  assert.ok(at(4.35).flinch > 0 && at(4.35).flinch < 1); // easing off after it
  // Idle tremor away from the catch: 0.12 * (0.5 + 0.5 * sin(2*pi*ct/9)).
  near(at(0).flinch, 0.06);
  near(at(2.25).flinch, 0.12);
  near(at(6.75).flinch, 0);
  near(Math.max(...scan((t) => at(t).flinch, 0, 9, 0.001)), 1, 1e-3);
});

test('dust ramps linearly through catch-up and is inactive outside its window', () => {
  near(at(3.45).dust, 0);
  near(at(4.3).dust, 0.5);
  near(at(5.15).dust, 1);
  for (const t of [0, 3, 3.44, 5.16, 6, 8.99, 12.44, 14.16]) near(at(t).dust, -1);
  // The ramp itself climbs steadily from 0 to 1.
  const ramp = scan((t) => at(t).dust, 3.45, 5.14, 0.01);
  near(ramp[0], 0);
  for (let i = 1; i < ramp.length; i++) {
    assert.ok(ramp[i] >= ramp[i - 1], `dust went backwards at step ${i}`);
    assert.ok(ramp[i] >= 0 && ramp[i] <= 1, `dust ${ramp[i]} at step ${i}`);
  }
});

test('lamp dips slightly at the catch and is full elsewhere', () => {
  near(at(3.45).lamp, 0.86);
  near(at(3.5).lamp, 0.86); // dip plateau, 1 - 0.14
  near(at(3.55).lamp, 0.86);
  near(at(3.4).lamp, 0.93); // halfway down
  near(at(3.7).lamp, 0.93); // halfway back up
  for (const t of [0, 3.35, 3.85, 5, 8.9, 9, 12.35, 12.85]) near(at(t).lamp, 1);
});

test('cyclic channels repeat every 9s while travel keeps unwrapping', () => {
  for (const t of [0.4, 3.5, 3.8, 4.3, 6.4]) {
    const a = at(t);
    const b = at(t + 9);
    near(b.jolt, a.jolt);
    near(b.flinch, a.flinch);
    near(b.dust, a.dust);
    near(b.lamp, a.lamp);
    near(b.travel - a.travel, 126);
  }
});

test('all channels stay in bounds and move continuously over three cycles', () => {
  const step = 0.002;
  let prev = at(0);
  for (let t = step; t <= 27; t += step) {
    const m = at(t);
    assert.ok(Math.abs(m.jolt) <= 1, `jolt ${m.jolt} at ${t}`);
    assert.ok(m.flinch >= 0 && m.flinch <= 1, `flinch ${m.flinch} at ${t}`);
    assert.ok(m.dust === -1 || (m.dust >= 0 && m.dust <= 1), `dust ${m.dust} at ${t}`);
    assert.ok(m.lamp >= 0.85 && m.lamp <= 1, `lamp ${m.lamp} at ${t}`);
    assert.ok(Math.abs(m.jolt - prev.jolt) <= 0.06, `jolt jump at ${t}`);
    assert.ok(Math.abs(m.flinch - prev.flinch) <= 0.02, `flinch jump at ${t}`);
    // Dust is a -1 sentinel outside its window, so it jumps at the window
    // edges by design; lamp is the continuous channel checked here.
    assert.ok(Math.abs(m.lamp - prev.lamp) <= 0.01, `lamp jump at ${t}`);
    prev = m;
  }
});

test('catch crossing helper fires once at the stall in each cycle and nowhere else', () => {
  assert.equal(crossedProvingCatch(3.3, 3.39), false);
  assert.equal(crossedProvingCatch(3.39, 3.4), true, 'landing exactly on the catch counts');
  assert.equal(crossedProvingCatch(3.4, 3.41), false, 'starting on the catch does not refire');
  assert.equal(crossedProvingCatch(3.4, 3.4), false);
  assert.equal(crossedProvingCatch(3.4, 12.39), false, 'no second catch before the next cycle');
  assert.equal(crossedProvingCatch(3.4, 12.4), true, 'landing on the next catch counts');
  assert.equal(crossedProvingCatch(12.39, 12.4), true, 'second cycle, 9s later');
  assert.equal(crossedProvingCatch(12.4, 21.39), false);
  assert.equal(crossedProvingCatch(21.39, 21.4), true, 'third cycle');
  assert.equal(crossedProvingCatch(2, 4), true, 'a step over the catch counts');
  assert.equal(crossedProvingCatch(5, 12), false, 'a step short of the next catch does not');
  assert.equal(crossedProvingCatch(4, 3), false, 'backwards steps never fire');
  assert.equal(crossedProvingCatch(NaN, 3), false);
  assert.equal(crossedProvingCatch(0, NaN), false);
  assert.equal(crossedProvingCatch(0, Infinity), false);
  assert.equal(crossedProvingCatch(-Infinity, 3), false);
});

test('catch crossing helper fires exactly once per cycle over stepped increments', () => {
  let fires = 0;
  let prev = 0;
  for (let i = 1; i <= 270; i++) {
    const t = i * 0.1;
    if (crossedProvingCatch(prev, t)) fires++;
    prev = t;
  }
  assert.equal(fires, 3, 'one catch at 3.4s, 12.4s and 21.4s in 27s of 0.1s steps');
});

// --- room level: SCENES.A5 bake/render under every presentation setting -----------------------
// Fake canvas/context (same pattern as works-intake-light/terrain tests): pen() paints
// with fillRect and room() blits with drawImage, so counting those calls proves a
// variant really drew something, without needing a real canvas.
function makeCtx(stats = null) {
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, resetTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fillText() {}, strokeText() {},
    clearRect() {}, setLineDash() {},
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {},
    fillRect() { if (stats) stats.fills++; },
    drawImage() { if (stats) stats.draws++; },
  };
  return ctx;
}
function fakeCanvas() {
  const c = {
    width: 0, height: 0, __ctx: null,
    getContext() { return (c.__ctx ??= makeCtx()); },
  };
  return c;
}
globalThis.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : { style: {}, getContext: () => makeCtx() };

test('A5 Proving Lane scene: bakes and renders at left and right views under every setting, mutating no gameplay state', () => {
  const scene = SCENES.A5;
  assert.ok(scene, 'A5 has a scene module: the drawn run really draws the A5 art path');
  for (const hook of ['bake', 'terrain', 'back']) assert.equal(typeof scene[hook], 'function', `SCENES.A5.${hook} is a function`);

  const s = worksSim('A5');
  s.idle();
  assert.equal(s.run.roomId, 'A5');
  const level = s.world.level;
  // Primitive gameplay state only: player, run hp/clock, foes, pickup and sign.
  const snapshot = () => JSON.stringify({
    t: s.world.t,
    roomT: s.world.works.roomT,
    hp: s.world.works.hp,
    p: { x: s.p.x, y: s.p.y, vx: s.p.vx, vy: s.p.vy, grounded: s.p.grounded, charges: { ...s.p.charges } },
    foes: s.world.enemies.map(e => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, dead: e.dead })),
    pickups: s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    signs: s.world.props.signs.map(sg => ({ x: sg.x, bottom: sg.bottom, keys: sg.text.keys })),
  });
  const before = snapshot();
  const baseOpts = {
    parallax: 'full', reduceMotion: false, reduceFlashes: false,
    highContrast: false, detail: 'high', particles: 'full',
  };
  const variants = [
    ['normal', {}],
    ['reduceMotion', { reduceMotion: true }],
    ['reduceFlashes', { reduceFlashes: true }],
    ['particles off', { particles: 'off' }],
    ['detail low', { detail: 'low' }],
    ['highContrast', { highContrast: true }],
  ];
  const frame = (opts, camX) => ({
    id: 'A5', world: s.world, level, cam: { x: camX, y: 0 }, t: 3.8,
    grid: richGrid(level), opts, view: { w: 480, h: 270 },
  });
  for (const [label, over] of variants) {
    const opts = { ...baseOpts, ...over };
    for (const camX of [0, 480]) {
      const where = `${label} cam.x=${camX}`;
      const state = scene.bake(frame(opts, camX));
      assert.ok(state && state.far && state.wall, `${where}: bake returns far sky and back wall plates`);
      const terrain = scene.terrain(frame(opts, camX));
      assert.equal(terrain.width, level.width, `${where}: terrain canvas width`);
      assert.equal(terrain.height, level.height, `${where}: terrain canvas height`);
      const stats = { fills: 0, draws: 0 }, f = frame(opts, camX), g = makeCtx(stats);
      scene.back(g, f, state);
      if (scene.front) scene.front(g, f, state);
      assert.ok(stats.draws > 0, `${where}: back/front actually draw (drawImage calls)`);
      assert.equal(snapshot(), before, `${where}: drawing mutated no gameplay state`);
    }
  }
});

test('A5 Proving Lane sim: pistol pickup, sign and foes spawn cleanly', () => {
  const s = worksSim('A5');
  s.idle();
  assert.equal(s.run.roomId, 'A5');
  // Pistol: the 'g' glyph (params.g = ['pistol']) at col 27, row 15 of the A5 map.
  const pistol = s.world.works.props.pickups.find(p => p.gun === 'pistol' || p.item === 'gun:pistol');
  assert.ok(pistol, `A5 spawns the pistol pickup (pickups: ${JSON.stringify(s.world.works.props.pickups.map(p => p.item))})`);
  assert.equal(pistol.taken, false, 'pistol pickup is not taken on entry');
  assert.equal(pistol.x, 440, 'pistol pickup x (col 27 centre)');
  assert.equal(pistol.bottom, 256, 'pistol pickup bottom (row 15 floor)');
  // Sign: the 'S' glyph at col 31, row 15, teaching the pistol kick.
  assert.equal(s.world.props.signs.length, 1, 'A5 spawns exactly one sign');
  const sign = s.world.props.signs[0];
  assert.equal(sign.x, 504, 'sign x (col 31 centre)');
  assert.equal(sign.bottom, 256, 'sign bottom (row 15 floor)');
  assert.match(sign.text.keys, /PISTOL/, 'sign text teaches the pistol');
  assert.match(sign.text.pad, /PISTOL/, 'sign pad text teaches the pistol');
  // Foes: one 'z' Veil Saint, one 't' tracker and three 'c' salvagers in the map.
  const byKind = {};
  for (const e of s.world.enemies) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  assert.deepEqual(byKind, { wk_veil: 1, wk_tracker: 1, wk_salvager: 3 }, 'A5 spawns its Veil Saint, tracker and three salvagers');
  assert.equal(s.world.enemies.find(e => e.kind === 'wk_veil').hp, 5, 'Veil Saint spawns at full 5 HP');
  for (const e of s.world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${e.kind} spawns at a finite position`);
    assert.equal(e.dead, false, `${e.kind} spawns alive`);
    assert.ok(e.hp > 0, `${e.kind} spawns at positive HP`);
    assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${e.kind} does not spawn inside rock`);
  }
});
