// Footing anchors in heroState (js/works/view/look.js): h.launch / h.landing for the animator's
// take-off and landing puffs. Each is null, or { x, y, t } in world space with t the elapsed
// seconds since the transition; an anchor is present only while its elapsed time is under
// 0.15 s. Launch anchors only on an upward grounded -> air edge (never on a drop), at the
// last observed grounded feet — the first airborne sample may already be 10 px or more above
// the floor at low frame rates — with t starting at the edge. Landing anchors on an air ->
// ground edge, at the feet on the first grounded frame. Anchors are snapshots: they do not
// follow the hero. State resets when the player, the level or the room changes, or when time
// goes backwards. heroState itself never mutates the player, the world or the simulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heroState } from '../../../js/works/view/look.js';
import { worksSim, works } from '../../support/works-kit.mjs';

const player = (over = {}) => ({
  x: 100, y: 184, w: 12, h: 16, vx: 0, vy: 0, grounded: true, facing: 1,
  iframeT: 0, animT: 0, ability: null, touchL: false, touchR: false, aim: { x: 1, y: 0 }, ...over,
});
const fakeWorld = (p = player()) => ({
  t: 1, player: p, level: { def: { id: 'ZF' } }, works: { roomId: 'ZF', fade: null }, sword: null,
});
// Put the player's feet centre on (x, y).
const feetAt = (p, x, y) => { p.x = x - p.w / 2; p.y = y - p.h; };
// The stored hero state is module-global (and carries over from a previous sim in this
// process): a call at t = 0 goes backwards from any earlier test's clock and resets it, then
// a grounded call establishes this world/player/level with no anchors.
function seed(w) {
  Object.assign(w.player, { grounded: true, vx: 0, vy: 0 });
  w.t = 0; heroState(w);
  w.t = 1;
  const h = heroState(w);
  assert.equal(h.launch, null, 'no launch before any take-off');
  assert.equal(h.landing, null, 'no landing before any landing');
  return h;
}
function call(w, t, over = {}) {
  if (over.feet) { feetAt(w.player, over.feet[0], over.feet[1]); delete over.feet; }
  Object.assign(w.player, over);
  w.t = t;
  return heroState(w);
}
const approx = (v, expected) => assert.ok(Math.abs(v - expected) < 1e-9, `${v} ≈ ${expected}`);

test('footing: an upward grounded -> air edge anchors launch at the last grounded feet', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  // First airborne sample already 10 px above the floor (y = 200).
  const air = call(w, 2, { grounded: false, vy: -260, feet: [112, 190] });
  assert.deepEqual(air.launch, { x: 106, y: 200, t: 0 });
  assert.equal(air.landing, null);
  assert.equal(air.pose, 'jump');
  assert.equal(air.x, 112);
  assert.equal(air.bottom, 190);
  call(w, 2.0625, { grounded: true, vy: 0, feet: [140, 200] }); // settle for the next seed
});

test('footing: launch stays on the last grounded feet across a large vertical gap', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  // Low frame rate: 0.125 s later the first airborne sample is already 40 px above the floor.
  let h = call(w, 2.125, { grounded: false, vy: -320, feet: [146, 160] });
  assert.deepEqual(h.launch, { x: 106, y: 200, t: 0 },
    'launch anchored to the last grounded feet, with its clock starting at the upward edge');
  assert.equal(h.x, 146);
  assert.equal(h.bottom, 160);
  h = call(w, 2.1875, { grounded: false, vy: -200, feet: [170, 130] });
  assert.deepEqual(h.launch, { x: 106, y: 200, t: 0.0625 });
  call(w, 2.25, { grounded: true, vy: 0, feet: [180, 200] }); // settle
});

test('footing: launch anchor stays put while the hero moves, and expires after 0.15 s', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  call(w, 2, { grounded: false, vy: -260, feet: [106, 200] });
  // Flying away: the live feet move, the anchor does not.
  let h = call(w, 2.0625, { grounded: false, vy: -120, feet: [190, 150] });
  assert.deepEqual(h.launch, { x: 106, y: 200, t: 0.0625 });
  assert.equal(h.x, 190);
  assert.equal(h.bottom, 150);
  assert.equal(h.landing, null);
  h = call(w, 2.125, { grounded: false, vy: 40, feet: [260, 140] });
  assert.deepEqual(h.launch, { x: 106, y: 200, t: 0.125 });
  h = call(w, 2.14, { grounded: false, vy: 80, feet: [300, 150] });
  assert.ok(h.launch, 'still anchored at 0.14 s');
  approx(h.launch.t, 0.14);
  assert.deepEqual([h.launch.x, h.launch.y], [106, 200]);
  h = call(w, 2.16, { grounded: false, vy: 120, feet: [330, 170] });
  assert.equal(h.launch, null, 'expired after 0.15 s');
  call(w, 2.25, { grounded: true, vy: 0, feet: [330, 200] }); // settle
});

test('footing: drops never anchor a launch', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  // Walking off a ledge: airborne and falling.
  let h = call(w, 2, { grounded: false, vy: 60, feet: [120, 204] });
  assert.equal(h.launch, null, 'no launch on a fall');
  // Rising later, mid-air with no grounded -> air edge, is still not a launch.
  h = call(w, 2.0625, { grounded: false, vy: -200, feet: [140, 190] });
  assert.equal(h.launch, null, 'no launch without leaving the ground');
  call(w, 2.125, { grounded: true, vy: 0, feet: [160, 200] });
  // Leaving the ground with vy exactly 0 (gravity not yet applied) is a drop, not a jump.
  h = call(w, 2.25, { grounded: false, vy: 0, feet: [170, 200] });
  assert.equal(h.launch, null, 'no launch at vy = 0');
  call(w, 2.3125, { grounded: true, vy: 0, feet: [180, 200] }); // settle
});

test('footing: an air -> ground edge anchors landing at the feet; it persists, then expires', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: false, vy: 220, feet: [120, 190] });
  const landed = call(w, 3, { grounded: true, vy: 0, feet: [150, 210] });
  assert.deepEqual(landed.landing, { x: 150, y: 210, t: 0 });
  assert.equal(landed.launch, null);
  assert.equal(landed.landT, 0);
  // Running away: the live feet move, the anchor does not.
  let h = call(w, 3.0625, { grounded: true, vx: 120, feet: [230, 210] });
  assert.deepEqual(h.landing, { x: 150, y: 210, t: 0.0625 });
  assert.equal(h.x, 230);
  h = call(w, 3.14, { grounded: true, vx: 120, feet: [310, 210] });
  assert.ok(h.landing, 'still anchored at 0.14 s');
  approx(h.landing.t, 0.14);
  assert.deepEqual([h.landing.x, h.landing.y], [150, 210]);
  h = call(w, 3.16, { grounded: true, vx: 120, feet: [330, 210] });
  assert.equal(h.landing, null, 'expired after 0.15 s');
});

test('footing: staying grounded anchors nothing', () => {
  const w = fakeWorld();
  seed(w);
  for (const t of [2, 3, 4]) {
    const h = call(w, t, { grounded: true, vy: 0, vx: 80, feet: [106 + t * 10, 200] });
    assert.equal(h.launch, null, `t=${t} launch`);
    assert.equal(h.landing, null, `t=${t} landing`);
  }
});

test('footing: each new transition replaces the previous anchor', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  call(w, 2, { grounded: false, vy: -260, feet: [106, 200] });
  let h = call(w, 2.0625, { grounded: true, vy: 0, feet: [140, 200] });
  assert.deepEqual(h.landing, { x: 140, y: 200, t: 0 });
  assert.deepEqual(h.launch, { x: 106, y: 200, t: 0.0625 });
  h = call(w, 2.125, { grounded: false, vy: -260, feet: [170, 196] });
  assert.deepEqual(h.launch, { x: 140, y: 200, t: 0 },
    'second take-off replaces the first, anchored to its last grounded feet');
  assert.deepEqual(h.landing, { x: 140, y: 200, t: 0.0625 }, 'landing anchor untouched');
  h = call(w, 2.1875, { grounded: true, vy: 0, feet: [200, 200] });
  assert.deepEqual(h.landing, { x: 200, y: 200, t: 0 }, 'second landing replaces the first');
  assert.deepEqual(h.launch, { x: 140, y: 200, t: 0.0625 });
});

test('footing: replacing the player resets both anchors', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  call(w, 2, { grounded: false, vy: -260, feet: [106, 200] });
  const before = call(w, 2.0625, { grounded: false, vy: -200, feet: [130, 190] });
  assert.ok(before.launch, 'anchor live before the swap');
  w.player = player({ x: 300, y: 184 }); // a new player object, grounded, time still moving forward
  let h = call(w, 2.09375, { grounded: true, vy: 0 });
  assert.equal(h.launch, null, 'launch not carried to the new player');
  assert.equal(h.landing, null, 'no spurious landing on the new player\'s first frame');
  // Tracking resumes for the new player.
  h = call(w, 2.125, { grounded: false, vy: -260 });
  assert.deepEqual(h.launch, { x: 306, y: 200, t: 0 });
  h = call(w, 2.1875, { grounded: true, vy: 0 });
  assert.deepEqual(h.landing, { x: 306, y: 200, t: 0 });
});

test('footing: replacing the level resets both anchors', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  call(w, 2, { grounded: false, vy: -260, feet: [106, 200] });
  assert.ok(call(w, 2.0625, { grounded: false, vy: -200, feet: [130, 190] }).launch);
  w.level = { def: { id: 'ZF' } }; // a new level object for the same room id
  let h = call(w, 2.09375, { grounded: true, vy: 0, feet: [140, 200] });
  assert.equal(h.launch, null, 'launch not carried into the new level');
  assert.equal(h.landing, null, 'no spurious landing on the new level\'s first frame');
  h = call(w, 2.125, { grounded: false, vy: -260, feet: [140, 200] });
  assert.deepEqual(h.launch, { x: 140, y: 200, t: 0 });
  call(w, 2.1875, { grounded: true, vy: 0, feet: [160, 200] }); // settle
});

test('footing: changing the room resets both anchors', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 2, { grounded: true, vy: 0, feet: [106, 200] });
  call(w, 2, { grounded: false, vy: -260, feet: [106, 200] });
  assert.ok(call(w, 2.0625, { grounded: false, vy: -200, feet: [130, 190] }).launch, 'anchor live before the room change');
  w.works.roomId = 'ZE'; // same level object, a different room
  let h = call(w, 2.09375, { grounded: true, vy: 0, feet: [140, 200] });
  assert.equal(h.launch, null, 'launch not carried across rooms');
  assert.equal(h.landing, null, 'no spurious landing on the new room\'s first frame');
  h = call(w, 2.125, { grounded: false, vy: -260, feet: [140, 200] });
  assert.deepEqual(h.launch, { x: 140, y: 200, t: 0 });
  call(w, 2.1875, { grounded: true, vy: 0, feet: [160, 200] }); // settle
});

test('footing: time going backwards resets both anchors', () => {
  const w = fakeWorld();
  seed(w);
  call(w, 4, { grounded: true, vy: 0, feet: [106, 200] });
  const launched = call(w, 5, { grounded: false, vy: -260, feet: [106, 200] });
  assert.deepEqual(launched.launch, { x: 106, y: 200, t: 0 });
  const h = call(w, 4.5, { grounded: true, vy: 0, feet: [106, 200] }); // clock jumps back
  assert.equal(h.launch, null, 'launch cleared on a backwards clock');
  assert.equal(h.landing, null, 'no landing anchored by the reset frame');
  // Tracking resumes from the reset state.
  const relaunched = call(w, 4.5625, { grounded: false, vy: -260, feet: [120, 198] });
  assert.deepEqual(relaunched.launch, { x: 106, y: 200, t: 0 });
  call(w, 4.625, { grounded: true, vy: 0, feet: [140, 200] }); // settle
});

test('footing: heroState never mutates the player or the world', () => {
  const w = fakeWorld();
  seed(w);
  const script = [
    [2, { grounded: true, vy: 0, feet: [106, 200] }],
    [2, { grounded: false, vy: -260, feet: [110, 196] }],
    [2.0625, { grounded: false, vy: 90, vx: 140, feet: [180, 180] }],
    [2.125, { grounded: true, vy: 0, feet: [220, 200] }],
    [2.1875, { grounded: true, vx: 160, feet: [300, 200] }],
  ];
  for (const [t, over] of script) {
    if (over.feet) { feetAt(w.player, over.feet[0], over.feet[1]); delete over.feet; }
    Object.assign(w.player, over);
    w.t = t;
    const playerBefore = JSON.parse(JSON.stringify(w.player));
    const levelBefore = w.level, roomBefore = w.works.roomId;
    heroState(w);
    heroState(w); // a second call in the same frame must not mutate either
    assert.deepEqual(w.player, playerBefore, `player mutated at t=${t}`);
    assert.equal(w.t, t, `clock mutated at t=${t}`);
    assert.equal(w.level, levelBefore);
    assert.equal(w.works.roomId, roomBefore);
  }
});

// Primitive fields only (see tests/works/view/look.test.mjs).
const flat = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || typeof v !== 'object' && typeof v !== 'function'));

test('footing: calling heroState every step never changes the simulation', () => {
  const run = useHero => {
    const s = worksSim('ZF');
    const trace = [];
    let sawLaunch = false, sawLanding = false;
    for (let i = 0; i < 600; i++) {
      s.p.invulnT = 1;
      if (i % 240 === 0) { s.input.release('left'); s.input.hold('right'); }
      else if (i % 240 === 120) { s.input.release('right'); s.input.hold('left'); }
      if (i % 45 === 0) s.input.hold('jump'); else if (i % 45 === 15) s.input.release('jump');
      s.step(1);
      if (useHero) {
        const h = heroState(s.world);
        sawLaunch ||= !!h.launch;
        sawLanding ||= !!h.landing;
      }
      if (i % 60 === 0) trace.push(JSON.stringify({ p: flat(s.p), hp: s.run.hp, t: s.world.t }));
    }
    works.leaveWorks(s.world);
    return { trace, sawLaunch, sawLanding };
  };
  const plain = run(false);
  const observed = run(true);
  assert.ok(observed.sawLaunch, 'the scripted run really launches (anchors exercised)');
  assert.ok(observed.sawLanding, 'the scripted run really lands (anchors exercised)');
  assert.deepEqual(observed.trace, plain.trace);
});
