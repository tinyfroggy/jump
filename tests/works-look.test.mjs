// The Works' B3 look (js/works/look.js, js/works/b3/): part of the build, not a selectable option.
//   - its ART frames are in place exactly while a Works frame is drawn, and restored outside it
//   - scene rooms are B6 only; the Counterweight is drawn by B3, the Registrar keeps its art
//   - drawing every frame with the look never changes the simulation (B6 fight, 30 s)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILE } from './harness.mjs';
import { worksSim, works } from './works-kit.mjs';
import { ART } from '../js/core/art.js';
import { render } from '../js/render/renderer.js';
import { worksLook, lookActive, withSceneArt, SCENES } from '../js/works/look.js';
import * as B3 from '../js/works/b3/b3.js';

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

test('look: B6 is the only scene room; the Counterweight is B3, the Registrar keeps its art', () => {
  assert.deepEqual(Object.keys(SCENES), ['B6']);
  for (const [room, scene, boss] of [['B6', true, 'counterweight'], ['C8', false, 'registrar'], ['B2', false, null]]) {
    const s = worksSim(room);
    const look = worksLook(s.world, s.world.cam);
    assert.equal(!!look.scene, scene, `${room} scene`);
    assert.equal(s.run.boss ? s.run.boss.name : null, boss);
    // Every room draws with the look on (B3 hero, foes, boss) and without errors.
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
