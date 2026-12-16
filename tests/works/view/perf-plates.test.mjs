// Rendering-performance regressions (QA phase 2, perf F1/F2/F5/F6/F7):
//   - F1: scene terrain plate is reused when a room is re-entered (a new level instance),
//         patched in place when its grid signature changes (cracked wall, shutter flag,
//         R7-2), and rebuilt when the opts part of its key changes
//   - F2: scene rooms skip the unused bakeRoom canvas; non-scene rooms still bake; slagTops kept
//   - F5: Effects lists compact in place (stable array identity); center-free crumble behaviour guard
//   - F6: one scene frame context is built per render and passed through drawScene*
//   - F7: withSceneArt does not re-enumerate the ART frame table on every frame
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { ART } from '../../../js/core/art.js';
import { Effects } from '../../../js/world/effects.js';
import { render } from '../../../js/render/renderer.js';
import {
  SCENES, sceneTerrain, drawSceneBack, drawSceneLight, drawSceneWorld, drawSceneFront, withSceneArt,
} from '../../../js/works/view/look.js';

const MENU = { open: false };
const cam0 = { x: 0, y: 0 };

test('F1: terrain plate is reused on re-entry (new level instance), patched on grid change, rebuilt on opts change (R7-2)', () => {
  const s = worksSim('B2');
  const scene = SCENES.B2;
  const c1 = sceneTerrain(s.world.level, s.world, cam0, scene);
  works.devEnterRoom(s.world, 'B2');
  assert.notEqual(s.world.level, undefined);
  const c2 = sceneTerrain(s.world.level, s.world, cam0, scene);
  assert.equal(c2, c1, 're-entry into the same room reuses the terrain plate');

  // A broken cracked wall changes the painted terrain: the plate is patched in
  // place for the new level (same canvas, dirty tiles repainted — patch coverage
  // is asserted in render-qa7.test.mjs; the stub canvas here cannot read pixels).
  const w = s.world.level.cracked.find(o => !o.broken);
  assert.ok(w, 'B2 has an unbroken cracked wall');
  w.broken = true; s.world.level.kind[w.r * s.world.level.cols + w.c] = 0;
  const c3 = sceneTerrain(s.world.level, s.world, cam0, scene);
  assert.equal(c3, c1, 'wall break patches the terrain plate in place');

  // Presentation opts are part of the key.
  const prev = ENV_OPTS.detail;
  try {
    ENV_OPTS.detail = 'low';
    assert.notEqual(sceneTerrain(s.world.level, s.world, cam0, scene), c3, 'detail change rebuilds the plate');
  } finally { ENV_OPTS.detail = prev; }
  works.leaveWorks(s.world);
});

test('F1: a shutter flag opening the room shutters patches the terrain plate in place (R7-2)', () => {
  const s = worksSim('B8'); // cond: { H: 'shutter:B1' }
  const scene = SCENES.B8;
  const c1 = sceneTerrain(s.world.level, s.world, cam0, scene);
  s.world.works.flags.add('shutter:B1');
  works.devEnterRoom(s.world, 'B8');
  const c2 = sceneTerrain(s.world.level, s.world, cam0, scene);
  assert.equal(c2, c1, 'opened shutters (live map change) patch the terrain plate in place');
  works.leaveWorks(s.world);
});

test('F2: scene rooms skip bakeRoom (no level canvas) but keep slagTops; non-scene rooms still bake', () => {
  const s = worksSim('A8');
  const level = s.world.level;
  assert.equal(level.canvas, null, 'scene room allocates no baked canvas');
  const want = [];
  level.glyph.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '~' && level.glyph[r - 1]?.[c] !== '~') want.push({ c, r }); });
  assert.ok(want.length > 0, 'A8 has slag surface tops');
  assert.deepEqual(level.slagTops, want, 'slagTops are computed without the tile bake');
  level.dirty = true; level.bake();
  assert.equal(level.canvas, null, 'a dirty re-bake in a scene room still paints no canvas');
  assert.equal(level.dirty, false, 'bake clears dirty');
  works.leaveWorks(s.world);

  const t = worksSim('ZF'); // test room without an art module: not a scene room
  assert.ok(t.world.level.canvas, 'non-scene room still bakes its canvas');
  works.leaveWorks(t.world);
});

test('F5: Effects compacts its lists in place instead of reallocating every update', () => {
  const fx = new Effects();
  fx.particle(0, 0, 0, 0, 0.01, '#ffffff');
  fx.spawn('fx_dust', 0, 0);
  fx.line(0, 0, 1, 1, 0.01, '#ffffff');
  fx.ghost({}, 0, 0, false);
  const refs = { anims: fx.anims, particles: fx.particles, lines: fx.lines, ghosts: fx.ghosts };
  fx.update(1);
  for (const k of Object.keys(refs)) {
    assert.equal(fx[k], refs[k], `${k} keeps its array identity across update`);
    assert.equal(fx[k].length, 0, `${k} drains`);
  }
  // Behaviour guard beside the allocation fix: crumbles still break and return.
  const s = worksSim('B2');
  const level = s.world.level;
  const [, cr] = [...level.crumbles.entries()][0];
  cr.state = 'cracking'; cr.t = 0.001;
  level.updateCrumbles(0.01, []);
  assert.equal(cr.state, 'gone');
  level.updateCrumbles(10, []);
  assert.equal(cr.state, 'idle', 'crumble returns when nothing stands in it');
  works.leaveWorks(s.world);
});

// The frame context is built once per render (F6): drawScene* accept it and pass the same object.
test('F6: drawScene* reuse the frame context passed in (built once per render)', async () => {
  const look = await import('../../../js/works/view/look.js');
  assert.equal(typeof look.sceneFrame, 'function', 'look exports sceneFrame (one build per render)');
  const s = worksSim('B2');
  const f = look.sceneFrame(s.world, cam0);
  const seen = [];
  const g = {};
  drawSceneLight(g, s.world, cam0, { light: (gg, ff) => seen.push(ff) }, f);
  drawSceneWorld(g, s.world, cam0, { world: (gg, ff) => seen.push(ff) }, f);
  drawSceneFront(g, s.world, cam0, { front: (gg, ff) => seen.push(ff) }, f);
  drawSceneBack(g, s.world, cam0, { back: (gg, ff) => seen.push(ff) }, f);
  assert.equal(seen.length, 4);
  for (const x of seen) assert.equal(x, f, 'every hook receives the same frame object');
  works.leaveWorks(s.world);
});

test('F7: withSceneArt enumerates the frame table once, not per frame', () => {
  let enumerations = 0;
  const frames = new Proxy({ ch_gate: ['gate-frame'], ch_spikes: ['spike-frame'] }, {
    ownKeys(t) { enumerations++; return Reflect.ownKeys(t); },
  });
  const scene = { sceneArt: () => frames };
  const before = ART.ch_gate;
  withSceneArt(() => assert.equal(ART.ch_gate, frames.ch_gate), scene);
  withSceneArt(() => assert.equal(ART.ch_gate, frames.ch_gate), scene);
  withSceneArt(() => assert.equal(ART.ch_gate, frames.ch_gate), scene);
  assert.equal(enumerations, 1, 'frame table enumerated once for the cached entries list');
  assert.equal(ART.ch_gate, before, 'ART restored afterwards');
});

test('F2: terrain kit is resolved once per bake and drawTerrainCell draws identically with it', async () => {
  const env = await import('../../../js/env/env.js');
  assert.equal(typeof env.terrainKitFor, 'function', 'env exports terrainKitFor (hoisted kit resolution)');
  const kit = env.terrainKitFor('gate');
  const log = [];
  const g = {
    fillStyle: '', drawImage: (...a) => log.push(['draw', ...a]), fillRect: (...a) => log.push(['rect', g.fillStyle, ...a]),
  };
  const withKit = env.drawTerrainCell(g, 'gate', 3, 4, { t: true, b: true, l: true, r: true }, 'solid', kit);
  const first = log.splice(0);
  const without = env.drawTerrainCell(g, 'gate', 3, 4, { t: true, b: true, l: true, r: true }, 'solid');
  assert.equal(without, withKit, 'same result with and without the pre-resolved kit');
  assert.deepEqual(log, first, 'same draws with and without the pre-resolved kit');
});

test('F4: renderer draws the scene terrain plate with the visible source rect only', () => {
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
  const calls = [];
  const g = new Proxy(deep(), {
    get(t, k) { return k === 'drawImage' ? (...a) => calls.push(a) : t[k]; },
    set: () => true,
  });
  const screen = { sync() {}, present() {}, g, ctx: deep(), scale: 1, offX: 0, offY: 0, toWorld: () => ({ x: 0, y: 0 }), canvas: { style: {} } };
  const s = worksSim('B2');
  const terrain = sceneTerrain(s.world.level, s.world, s.world.cam, SCENES.B2);
  render(screen, s.world, s.input, MENU);
  const hit = calls.find(a => a[0] === terrain);
  assert.ok(hit, 'terrain plate drawn');
  assert.equal(hit.length, 9, `terrain drawn sliced (9 args), got ${hit.length}: ${JSON.stringify(hit.slice(1))}`);
  const [, sx, sy, sw, sh, dx, dy, dw, dh] = hit;
  assert.ok(sw <= 480 && sh <= 270, 'source rect is at most the view');
  assert.equal(dw, sw); assert.equal(dh, sh);
  works.leaveWorks(s.world);
});
