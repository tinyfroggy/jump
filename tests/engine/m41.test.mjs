// M4.1 (artistic excellence): rendering risks of the authored scene system. Scenes are built in
// Node on the indexed buffers (no canvas): determinism and no gameplay RNG, every room / secret /
// arena / tutorial / training room has a scene in every parallax mode, the environment never
// reaches the reserved gameplay colours, wall-plane art never draws a long lit horizontal edge
// floating in open air (it reads as a ledge), cracked secret walls / crumbles / anchors / gates
// never host foreground silhouettes, boss-phase overlays are render-only, the title hero scene
// builds in every variant, and the new hero sprites keep their frame sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import '../support/harness.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const { ROOMS } = await import('../../js/chapter/rooms.js');
const { gridOf, plainSolid } = await import('../../js/env/env.js');
const { buildScene, sceneFor, SCENE_OPTS } = await import('../../js/env/scene.js');
const { SCENES } = await import('../../js/env/scenes.js');
const { zoneOf } = await import('../../js/env/zones.js');
const { DIRECTIONS, hexToRgb } = await import('../../js/env/direction.js');
const { HOME_SCENES, HOME_OPTS, homeScene, clearHomeScene } = await import('../../js/ui/home-scene.js');

const levelOf = id => {
  if (ROOMS[id]) { const map = ROOMS[id].map; return { def: { id }, glyph: map, rows: map.length, cols: map[0].length }; }
  const cols = id === 'test' ? 651 : 212, rows = id === 'test' ? 44 : 32; // training room / tutorial sizes
  return { def: { id }, cols, rows, solid: new Uint8Array(cols * rows) };
};
const ALL = [...Object.keys(ROOMS), 'tutorial', 'test'];
const zone = id => (ROOMS[id] ? zoneOf(id) : 'gate');
function build(id, opts = {}, dir = DIRECTIONS.A) {
  const K = {};
  const built = buildScene(sceneFor(id), gridOf(levelOf(id)), zone(id), dir, { parallax: 'full', ...opts, keepPix: K });
  return { built, K };
}
const RESERVED = { player: '#5fb0ff', dash: '#7fe8ff', hostile: '#ff5fa0', pickup: '#fff2a0', slagHazard: '#ff6a20' };
const lum = h => { const [r, g, b] = hexToRgb(h); return 0.299 * r + 0.587 * g + 0.114 * b; };
function colours(K) {
  const used = new Set();
  const add = (pix, lit, t) => { for (let i = 0; i < pix.d.length; i++) { const c = pix.d[i]; if (c) { const h = t[c][lit ? lit.wb[i] : 0][lit ? lit.cb[i] : 0]; if (h) used.add(h); } } };
  add(K.wall, K.wallLit, K.t0); add(K.mid, K.midLit, K.tMid); add(K.far, null, K.tFar);
  for (const o of Object.values(K.overlays || {})) add(o.pix, o.lit, K.t0);
  return used;
}

test('M4.1 scenes: every room, secret, the arena, tutorial and training room has an authored scene', () => {
  for (const id of ALL) {
    const s = sceneFor(id);
    assert.ok(s && typeof s.paint === 'function', `${id} has a scene`);
    assert.ok(s.name && s.landmark, `${id} names its landmark`);
  }
});

test('M4.1 scenes: build in Node in every parallax mode, deterministic, no Math.random', () => {
  const orig = Math.random;
  let n = 0;
  Math.random = () => { n++; return 0.5; };
  try {
    for (const id of ALL) {
      for (const parallax of ['full', 'reduced', 'off']) {
        const a = build(id, { parallax }).K, b = build(id, { parallax }).K;
        for (const k of ['far', 'mid', 'wall', 'fg']) assert.deepEqual(a[k].d, b[k].d, `${id} ${parallax} ${k} is deterministic`);
      }
      build(id, { highContrast: true });
    }
    for (const v of Object.keys(SCENES.r08.variants)) { SCENE_OPTS.variant = v; build('r08'); }
    for (const v of Object.keys(SCENES.r06.variants || {})) { SCENE_OPTS.variant = v; build('r06'); }
  } finally { Math.random = orig; SCENE_OPTS.variant = null; }
  assert.equal(n, 0, 'scene painting never draws from Math.random');
});

test('M4.1 scenes: environment colours stay clear of the reserved gameplay colours', () => {
  const MIN = 32; // RGB distance; the closest current use is the forge emissive (about 39 from slag hazard orange)
  for (const id of ALL) {
    for (const hc of [false, true]) {
      const used = colours(build(id, { highContrast: hc }).K);
      for (const h of used) for (const [name, r] of Object.entries(RESERVED)) {
        const a = hexToRgb(h), b = hexToRgb(r);
        assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= MIN, `${id}${hc ? ' (high contrast)' : ''} uses ${h}, too close to ${name} ${r}`);
      }
    }
  }
});

test('M4.1 scenes: no long lit horizontal edge floats in open air on the wall plane (ledge mimicry)', () => {
  // A wall row clearly brighter than the row above it, running >= MAXRUN px through open air at
  // least one tile above terrain and not hugging the ceiling, reads as a platform top.
  const MAXRUN = 160;
  for (const id of Object.keys(ROOMS)) {
    const { K } = build(id), grid = gridOf(levelOf(id)), W = K.wall.w;
    const L = (x, y) => { const i = y * W + x, c = K.wall.d[i]; return c ? lum(K.t0[c][K.wallLit.wb[i]][K.wallLit.cb[i]]) : 0; };
    const air = (x, y) => { const c = Math.floor(x / 16), r = Math.floor(y / 16); return !grid.solid(c, r) && !grid.solid(c, r + 1) && !grid.solid(c, r - 1) && !grid.solid(c, Math.floor((y + 16) / 16)); };
    for (let y = 1; y < K.wall.h; y++) {
      let run = 0;
      for (let x = 0; x <= W; x++) {
        const e = x < W && air(x, y) && L(x, y) - L(x, y - 1) >= 14 && L(x, y) >= 40;
        if (e) run++;
        else { assert.ok(run < MAXRUN, `${id}: lit horizontal edge ${x - run}-${x} at y ${y} floats in open air`); run = 0; }
      }
    }
  }
});

test('M4.1 foreground: only plain terrain hosts foreground silhouettes (secrets, crumbles, anchors, gates excluded)', () => {
  const glyph = ['#XY%AG=.', '########'];
  const at = plainSolid({ glyph, cols: 8, rows: 2 });
  assert.equal(at(0, 0), true);
  for (let c = 1; c < 8; c++) assert.equal(at(c, 0), false, `glyph ${glyph[0][c]} never hosts a foreground silhouette`);
  // The rooms with cracked secret walls really contain them (so the predicate above is what guards them).
  const cracked = Object.keys(ROOMS).filter(id => ROOMS[id].map.some(r => /[XY]/.test(r)));
  assert.ok(cracked.length >= 3, `secret entrances present in ${cracked.join(', ')}`);
  for (const id of cracked) {
    const at2 = plainSolid(levelOf(id)), map = ROOMS[id].map;
    map.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X' || ch === 'Y') assert.equal(at2(c, r), false, `${id} cracked cell ${c},${r}`); }));
  }
});

test('M4.1 arena: phase overlays are chosen by a pure read of the boss state', () => {
  const s = SCENES.arena;
  const freeze = o => Object.freeze({ chapter: Object.freeze({ boss: Object.freeze(o) }) });
  assert.equal(s.overlayKey(Object.freeze({ chapter: Object.freeze({}) })), null);
  assert.equal(s.overlayKey(freeze({ phase: 1, defeated: false })), null);
  assert.equal(s.overlayKey(freeze({ phase: 2, defeated: false })), 'p2');
  assert.equal(s.overlayKey(freeze({ phase: 3, defeated: false })), 'p3');
  assert.equal(s.overlayKey(freeze({ phase: 3, defeated: true })), 'done');
  const { built, K } = build('arena');
  assert.deepEqual(Object.keys(built.overlays).sort(), ['done', 'p2', 'p3']);
  for (const o of Object.values(K.overlays)) assert.ok(o.pix.d.some(v => v), 'overlay paints something');
});

test('M4.1 title: every home hero-scene variant builds; selection default is threshold', () => {
  for (const v of Object.keys(HOME_SCENES)) {
    HOME_OPTS.variant = v; clearHomeScene();
    const { built, def } = homeScene({ highContrast: false });
    assert.ok(built.far && built.mid && built.wall, `${v} builds`);
    assert.ok(def.hero.x > 190 && def.hero.x < 480, `${v}: the hero stands right of the menu panel`);
  }
  HOME_OPTS.variant = null; clearHomeScene();
  assert.equal(homeScene({}).def.name, 'Threshold');
});

test('M4.1 hero: sprite sets keep their frame sizes (render-only: hitbox and anchors unchanged)', () => {
  const sb = { window: {} };
  runInNewContext(readFileSync(`${ROOT}js/sprites/hero.js`, 'utf8'), sb);
  runInNewContext(readFileSync(`${ROOT}js/sprites/hero-title.js`, 'utf8'), sb);
  const H = sb.window.SPRITES_HERO, T = sb.window.SPRITES_HERO_TITLE;
  const counts = { player_idle: 4, player_run: 6, player_jump: 1, player_fall: 1, player_wall: 1, player_dash: 1 };
  for (const [k, n] of Object.entries(counts)) {
    assert.equal(H[k].frames.length, n, `${k} frames`);
    for (const f of H[k].frames) { assert.equal(f.length, 18, `${k} height`); for (const row of f) { assert.equal(row.length, 16, `${k} width`); for (const ch of row) assert.ok(ch in H[k].palette, `${k} symbol ${ch}`); } }
  }
  assert.equal(T.hero_title.frames.length, 4);
  for (const f of T.hero_title.frames) { assert.equal(f.length, 56); for (const row of f) assert.equal(row.length, 40); }
});

// Scene prefetch worker (js/env/scene-worker.js): what it posts back must be plain cloneable data,
// and its pixels must equal the main thread's own build of the same room (same grid, same bytes).
test('M4.1 scene worker: cloneable output, same pixels as a main-thread build', async () => {
  const { buildSceneData } = await import('../../js/env/scene.js');
  const { isSolidChar } = await import('../../js/chapter/room-level.js');
  const posted = [];
  const prevSelf = globalThis.self;
  globalThis.self = { postMessage: (m) => posted.push(m) };
  try {
    await import('../../js/env/scene-worker.js');
    const onmessage = globalThis.self.onmessage;
    for (const id of Object.keys(ROOMS)) {
      if (!sceneFor(id)) continue;
      const map = ROOMS[id].map, rows = map.length, cols = map[0].length, solid = new Uint8Array(cols * rows);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) solid[r * cols + c] = isSolidChar(map[r][c]) ? 1 : 0;
      for (const opts of [{ parallax: 'full', highContrast: false }, { parallax: 'off', highContrast: true }]) {
        posted.length = 0;
        onmessage({ data: { key: id, gen: 0, id, variant: null, map, cols, rows, solid, dirId: 'A', opts } });
        const m = posted[0];
        assert.ok(m && m.data, `${id}: worker answered (${m && m.error})`);
        assert.doesNotThrow(() => structuredClone(m.data), `${id}: cloneable`);
        const main = buildSceneData(sceneFor(id), gridOf(levelOf(id)), zone(id), DIRECTIONS.A, { ...opts, rgba: true });
        for (const k of ['far', 'mid', 'wall', 'fg']) {
          if (!main[k]) { assert.equal(m.data[k], null, `${id} ${k}`); continue; }
          assert.ok(Buffer.from(main[k].rgba.buffer).equals(Buffer.from(m.data[k].rgba.buffer)), `${id} ${k} ${opts.parallax}: same bytes`);
        }
        assert.deepEqual(Object.keys(m.data.overlays), Object.keys(main.overlays), `${id} overlays`);
        for (const k of Object.keys(main.overlays)) assert.ok(Buffer.from(main.overlays[k].rgba.buffer).equals(Buffer.from(m.data.overlays[k].rgba.buffer)), `${id} overlay ${k}`);
        assert.deepEqual(m.data.lights, main.lights, `${id} lights`);
      }
    }
  } finally { globalThis.self = prevSelf; }
});
