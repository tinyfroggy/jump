// The Works' B3 look (js/works/view/look.js, js/works/b3/): part of the build, not a selectable option.
//   - its ART frames are in place exactly while a Works frame is drawn, and restored outside it
//   - MV-04: every room with an art module is a scene room; B6's module is protected B3 and the
//     Counterweight is drawn by B3; every room draws without errors
//   - drawing every frame with the look never changes the simulation (B6 fight, 30 s; and every
//     scene room, 10 s of play)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILE } from '../../support/harness.mjs';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { ART } from '../../../js/core/art.js';
import { render } from '../../../js/render/renderer.js';
import { worksLook, lookActive, withSceneArt, SCENES } from '../../../js/works/view/look.js';
import * as B3 from '../../../js/works/b3/b3.js';
import { ROOM_ART } from '../../../js/works/art/rooms/index.js';
import { ROOMS } from '../../../js/works/rooms.js';

const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
const screen = () => ({ sync() {}, present() {}, g: deep(), ctx: deep(), scale: 1, offX: 0, offY: 0, toWorld: () => ({ x: 0, y: 0 }), canvas: { style: {} } });
const MENU = { open: false };

test('look: B3 art is in place only while the Works is drawn, and restored when it is left', () => {
  const before = { orb: ART.proj_orb, lever: ART.wk_lever, rivet: ART.wk_rivet, gate: ART.ch_gate, spikes: ART.ch_spikes };
  const s = worksSim('B2');
  render(screen(), s.world, s.input, MENU);
  assert.ok(lookActive());
  assert.equal(ART.proj_orb, B3.art.proj_orb);
  assert.equal(ART.wk_lever, B3.art.wk_lever);
  assert.equal(ART.wk_rivet, B3.art.wk_rivet);
  // Gate and spike frames belong to the B3 terrain: only swapped in while a scene room draws them.
  assert.equal(ART.ch_gate, before.gate);
  assert.equal(ART.ch_spikes, before.spikes);
  withSceneArt(() => { assert.equal(ART.ch_gate, B3.sceneArt.ch_gate); assert.equal(ART.ch_spikes, B3.sceneArt.ch_spikes); });
  assert.equal(ART.ch_gate, before.gate);
  works.leaveWorks(s.world);
  render(screen(), s.world, s.input, MENU);
  assert.ok(!lookActive());
  assert.equal(ART.proj_orb, before.orb);
  assert.equal(ART.wk_lever, before.lever);
  assert.equal(ART.wk_rivet, before.rivet);
});

test('look: rooms with an art module are scene rooms; B6 is protected B3; every room draws', () => {
  assert.deepEqual(Object.keys(ROOM_ART).sort(), [...REAL_ROOMS].sort(), 'one art slot per room');
  assert.deepEqual(Object.keys(SCENES), Object.keys(ROOM_ART).filter(id => ROOM_ART[id]));
  assert.equal(SCENES.B6.protected, 'b3', 'B6 routes to the approved B3 art');
  for (const room of Object.keys(ROOM_ART)) {
    const s = worksSim(room);
    const look = worksLook(s.world, s.world.cam);
    assert.equal(!!look.scene, !!ROOM_ART[room], `${room} scene`);
    if (room === 'B6') assert.equal(s.run.boss.name, 'counterweight');
    if (room === 'C8') assert.equal(s.run.boss.name, 'registrar');
    // Every room draws with the look on (B3 hero, foes, boss, room art) and without errors.
    for (let i = 0; i < 3; i++) { s.step(40); assert.doesNotThrow(() => render(screen(), s.world, s.input, MENU), room); }
    works.leaveWorks(s.world);
  }
});

// Primitive fields only (the boss state holds references to the arena and its bodies).
const flat = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || typeof v !== 'object' && typeof v !== 'function'));
function fight(draw) {
  const s = worksSim('B6', { grant: { hook: true } });
  s.idle();
  s.p.x = 30 * TILE; s.p.y = 33 * TILE - s.p.h; s.p.vx = s.p.vy = 0;
  const sc = screen(), trace = [];
  for (let i = 0; i < 3600; i++) {
    s.p.invulnT = 1;
    if (i % 300 === 0) { s.input.release('left'); s.input.hold('right'); } else if (i % 300 === 150) { s.input.release('right'); s.input.hold('left'); }
    if (i % 40 === 0) s.input.hold('jump'); else if (i % 40 === 12) s.input.release('jump');
    if (i % 50 === 25) s.input.tap('sword');
    s.step(1);
    if (draw) render(sc, s.world, s.input, MENU);
    if (i % 120 === 0) trace.push(JSON.stringify({ p: flat(s.p), st: flat(s.run.boss.st), hp: s.run.hp, hostiles: s.world.hostiles ? s.world.hostiles.length : 0, t: s.world.t }));
  }
  works.leaveWorks(s.world);
  return trace;
}

test('look: drawing every frame with B3 never changes the simulation (B6 fight, 30 s)', () => {
  const plain = fight(false), drawn = fight(true);
  assert.ok(JSON.parse(plain.at(-1)).st.active !== undefined, 'the boss state is traced');
  assert.ok(plain.some(l => JSON.parse(l).st.active), 'the fight was on');
  assert.deepEqual(drawn, plain);
});

// Every scene room: 10 s of scripted play, drawn every frame vs never drawn, must trace the same.
// Math.random is seeded for the simulation. While a frame is drawn it is swapped for a counter: the
// only draws allowed are the camera shake's two (pre-existing, js/render/camera.js); room art never
// draws from it (gameplay does).
function wander(room, draw) {
  const orig = Math.random;
  let seed = 12345;
  const sim = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  Math.random = sim;
  try {
    const s = worksSim(room, { grant: { hook: true, pistol: true } });
    const sc = screen(), trace = [];
    for (let i = 0; i < 1200; i++) {
      s.p.invulnT = 1;
      if (i % 240 === 0) { s.input.release('left'); s.input.hold('right'); } else if (i % 240 === 120) { s.input.release('right'); s.input.hold('left'); }
      if (i % 45 === 0) s.input.hold('jump'); else if (i % 45 === 15) s.input.release('jump');
      if (i % 60 === 30) s.input.tap('sword');
      s.step(1);
      if (draw) {
        const shake = s.world.effects.shake;
        let n = 0;
        Math.random = () => { n++; return 0.5; };
        try { render(sc, s.world, s.input, MENU); } finally { Math.random = sim; }
        assert.equal(n, shake ? 2 : 0, `${room}: Math.random drawn while drawing (step ${i})`);
      }
      if (i % 100 === 0) trace.push(JSON.stringify({ p: flat(s.p), hp: s.run.hp, foes: (s.world.enemies || []).map(flat), t: s.world.t }));
    }
    works.leaveWorks(s.world);
    return trace;
  } finally { Math.random = orig; }
}

test('look: drawing any scene room never changes the simulation (10 s each)', () => {
  for (const room of Object.keys(SCENES)) assert.deepEqual(wander(room, true), wander(room, false), room);
});
