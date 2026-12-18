// Intake lighting plate (js/works/art/astra/world.js room() + its lighting painter):
// an extra cached, transparent, static background plate in A1-A8, the lit
// District B rooms B1/B2/B3/B4/B5/B7/B8 and District C rooms C1-C9 (world.js
// intakeRooms, lighting.js intakeLights), drawn via g.drawImage after the back
// wall and animate hook and before the shared dust, disabled at low detail /
// high contrast / hideSky / hideWall, and rebuilt only when the room's grid
// signature changes (a new level instance of the same room reuses the plate —
// the F1 fix; the old rebuild-on-level-change expectation pinned the bug).
// Dust must honour the particles strings 'off' and
// 'reduced' in the lit rooms; District B dust is #e2966788 (world.js: lift =
// f.id[0] === 'B') where District A and District C dust is #bdc9bb70. C8
// (Registrar boss arena) intentionally skips the shared dust entirely
// (world.js: f.id !== 'C8'), for boss-arena readability (BIBLE.md).
// The plate's state key is not assumed: it is the drawImage image that is neither
// the baked far sky nor the baked wall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { room } from '../../../js/works/art/astra/world.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { ROOMS } from '../../../js/works/rooms.js';

const DUST_A = '#bdc9bb70', MARK = '#marker-animate';

// --- fake canvas / context -------------------------------------------------------------
let creations = 0;
function makeCtx(log = null, onPaint = null) {
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineWidth: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, clearRect() { onPaint?.(); }, setLineDash() {},
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {},
  };
  ctx.fillRect = (x, y, w, h) => { onPaint?.(); log?.push({ type: 'fillRect', style: ctx.fillStyle, x, y, w, h }); };
  ctx.drawImage = (img, ...args) => { onPaint?.(); log?.push({ type: 'drawImage', img, args }); };
  return ctx;
}
function fakeCanvas() {
  creations++;
  const c = {
    width: 0, height: 0, __paint: 0, __ctx: null,
    getContext() { return (c.__ctx ??= makeCtx(null, () => { c.__paint++; })); },
  };
  return c;
}
globalThis.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : { style: {}, getContext: () => makeCtx() };

// --- synthetic frames ------------------------------------------------------------------
function synthLevel(id) {
  const cols = 30, rows = 17, cells = Array.from({ length: rows }, () => Array(cols).fill('.'));
  cells[0].fill('#'); cells[rows - 1].fill('#');
  for (const [r, c] of [[4, 6], [12, 22]]) cells[r][c] = 'A'; // anchors for the lighting painter
  for (let c = 8; c < 14; c++) cells[10][c] = '#';
  return { def: { id }, cols, rows, glyph: cells.map(r => r.join('')), width: cols * 16, height: rows * 16, cracked: [{ broken: false }] };
}
const frame = (id, level, opts = {}) => ({
  id, level, grid: richGrid(level), cam: { x: 16, y: 32 }, t: 2.5, view: { w: 480, h: 270 },
  opts: { parallax: 'full', reduceMotion: false, reduceFlashes: false, highContrast: false, detail: 'high', particles: 'full', ...opts },
});
const extrasOf = (log, st) => [...new Set(log.filter(e => e.type === 'drawImage' && e.img !== st.far && e.img !== st.wall && e.img !== st.span).map(e => e.img))];
function render(scene, st, f) {
  const log = [], before = creations;
  scene.back(makeCtx(log), f, st);
  return { log, created: creations - before, extras: extrasOf(log, st), draws: log.filter(e => e.type === 'drawImage') };
}

test('intake light: plate drawn only in A1-A8 + B1/B2/B3/B4/B5/B7/B8 + C1-C9, after wall+animate, before dust (C8: no dust)', () => {
  const marked = room(() => {}, p => p.box(MARK, 1, 2, 3, 4));
  // synthLevel('B1') is only 30x17 (480x272) while overlookSpine in lighting.js
  // paints at y >= 2432 and x >= 944 on the real 1440x2720 level; the plate is
  // still created at the synth level's size and drawn exactly once, in order.
  for (const id of ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'B3', 'B4', 'B5', 'B7', 'B8', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']) {
    const level = synthLevel(id), st = marked.bake(frame(id, level)), r = render(marked, st, frame(id, level));
    assert.equal(r.extras.length, 1, `${id}: exactly one extra plate`);
    const [plate] = r.extras;
    assert.equal(r.draws.filter(d => d.img === plate).length, 1, `${id}: plate drawn once`);
    const wall = r.log.findIndex(e => e.type === 'drawImage' && e.img === st.wall);
    const animate = r.log.findIndex(e => e.type === 'fillRect' && e.style === MARK);
    const draw = r.log.findIndex(e => e.type === 'drawImage' && e.img === plate);
    const dustColour = id[0] === 'B' ? '#e2966788' : DUST_A;
    const dust = r.log.findIndex(e => e.type === 'fillRect' && e.style === dustColour);
    assert.ok(wall >= 0 && animate > wall && draw > animate, `${id}: wall < animate < plate`);
    if (id === 'C8') {
      // world.js skips the shared dust for C8 alone (boss-arena readability):
      // the plate is drawn, in order, but no dust fillRect follows it.
      assert.equal(dust, -1, `${id}: no shared dust after plate`);
    } else {
      assert.ok(dust > draw, `${id}: plate < dust`);
    }
  }
  // No intake plate outside the lit rooms. All 24 editable rooms are lit now;
  // the only real room outside intakeRooms is boss room B6 (its own b3/
  // renderer in the drawn game; here the generic room() painter, which is
  // what intakeRooms gates). A synthetic unlit id must still use an A/B/C
  // district letter: bake() looks up districts[f.id[0]] (world.js), so e.g.
  // 'Z1'/'Z2' throw before rendering anything. The synthetic ids are computed
  // free (no such room in ROOMS, no scenery of its own): A9/B9 are the first
  // ids the editor hands out, so a beginner's first A/B room — scenery and
  // all — would otherwise be the "synthetic" room here and its own sky
  // picture would count as an extra plate (V6-beginner-1).
  const freeUnlitId = letter => {
    for (let n = 9; n < 100; n++) {
      const id = `${letter}${n}`;
      if (!ROOMS[id] && !(CUSTOM.scenery && CUSTOM.scenery[id])) return id;
    }
    throw new Error(`no free unlit ${letter} room id`);
  };
  for (const id of ['B6', freeUnlitId('A'), freeUnlitId('B')]) {
    const level = synthLevel(id), scene = room(() => {}), st = scene.bake(frame(id, level)), r = render(scene, st, frame(id, level));
    assert.equal(r.extras.length, 0, `${id}: no intake plate outside the lit rooms`);
    assert.ok(r.draws.some(d => d.img === st.wall), `${id}: wall still drawn`);
  }
});

test('intake light: cached per baked scene and static (t / reduceMotion do not repaint)', () => {
  const level = synthLevel('A2'), scene = room(() => {}), st = scene.bake(frame('A2', level));
  const r1 = render(scene, st, frame('A2', level));
  assert.equal(r1.extras.length, 1);
  const [plate] = r1.extras, args = r1.draws.find(d => d.img === plate).args, paint = plate.__paint;
  for (const opts of [{}, { reduceMotion: true }]) {
    const f = frame('A2', level, opts); f.t = 9.75;
    const r = render(scene, st, f);
    assert.equal(r.created, 0, 'no canvas created per frame');
    assert.deepEqual(r.extras, [plate], 'same cached plate');
    assert.deepEqual(r.draws.find(d => d.img === plate).args, args, 'same draw position at any t');
    assert.equal(plate.__paint, paint, 'plate not repainted');
  }
});

test('intake light: rebuilt when f.grid.version changes, then cached again', () => {
  const level = synthLevel('A3'), scene = room(() => {}), st = scene.bake(frame('A3', level));
  const f1 = frame('A3', level), [plate1] = render(scene, st, f1).extras;
  assert.ok(plate1, 'baseline plate');
  level.cracked[0].broken = true;
  const f2 = frame('A3', level);
  assert.ok(f2.grid.version > f1.grid.version, 'richGrid version bumped');
  const r = render(scene, st, f2);
  assert.equal(r.extras.length, 1);
  assert.ok(r.created > 0 || r.extras[0].__paint > plate1.__paint || r.extras[0] !== plate1, 'plate rebuilt on version change');
  const [plate2] = r.extras, paint = plate2.__paint;
  const again = render(scene, st, f2);
  assert.equal(again.created, 0);
  assert.deepEqual(again.extras, [plate2]);
  assert.equal(plate2.__paint, paint, 'rebuilt plate is cached again');
});

test('intake light: reused when the level object changes (same room + grid), rebuilt on grid change', () => {
  // F1: a new level instance is built on every room entry, so the plate key cannot be the
  // instance. The previous version of this test asserted a rebuild on level change; that
  // pinned the repaint-on-every-entry bug and is corrected here.
  const level = synthLevel('A4'), scene = room(() => {}), st = scene.bake(frame('A4', level));
  const [plate1] = render(scene, st, frame('A4', level)).extras;
  assert.ok(plate1, 'baseline plate');
  const other = synthLevel('A4'), f2 = frame('A4', other);
  assert.equal(f2.grid.version, 0, 'version unchanged: only the level identity differs');
  const r = render(scene, st, f2);
  assert.equal(r.extras.length, 1);
  const [plate2] = r.extras, paint = plate2.__paint;
  assert.equal(r.created, 0, 'no canvas created for the new level instance');
  assert.equal(plate2, plate1, 'same plate reused across level instances');
  assert.equal(plate2.__paint, paint, 'plate not repainted');
  const again = render(scene, st, f2);
  assert.equal(again.created, 0);
  assert.deepEqual(again.extras, [plate2]);
  assert.equal(plate2.__paint, paint, 'plate stays cached');
});

test('intake light: disabled at low detail, high contrast, hideSky and hideWall', () => {
  const scene = room(() => {});
  for (const [id, opts] of [['A1', { detail: 'low' }], ['A3', { highContrast: true }]]) {
    const level = synthLevel(id), st = scene.bake(frame(id, level, opts)), r = render(scene, st, frame(id, level, opts));
    assert.equal(r.extras.length, 0, `${id} ${JSON.stringify(opts)}: no plate`);
    assert.ok(r.draws.some(d => d.img === st.wall), `${id}: wall still drawn`);
  }
  for (const [flag, expectWall] of [['hideSky', true], ['hideWall', false]]) {
    const id = 'A1', level = synthLevel(id), prev = CUSTOM.scenery[id];
    CUSTOM.scenery[id] = { [flag]: true };
    try {
      const st = scene.bake(frame(id, level)), r = render(scene, st, frame(id, level));
      assert.equal(r.extras.length, 0, `${flag}: no plate`);
      assert.equal(r.draws.some(d => d.img === st.wall), expectWall, `${flag}: wall ${expectWall ? 'drawn' : 'hidden'}`);
    } finally {
      if (prev === undefined) delete CUSTOM.scenery[id]; else CUSTOM.scenery[id] = prev;
    }
  }
});

test('intake dust: particles off draws none, reduced draws fewer, in A1-A8 + B1/B2/B3/B4/B5/B7/B8 + C1-C7/C9 (all lit rooms except C8)', () => {
  const scene = room(() => {});
  for (const id of ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'B3', 'B4', 'B5', 'B7', 'B8', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C9']) {
    const level = synthLevel(id), st = scene.bake(frame(id, level));
    const dustColour = id[0] === 'B' ? '#e2966788' : DUST_A;
    const count = particles => render(scene, st, frame(id, level, { particles }))
      .log.filter(e => e.type === 'fillRect' && e.style === dustColour).length;
    const full = count('full');
    assert.ok(full > 0, `${id}: dust drawn at particles full`);
    assert.equal(count('off'), 0, `${id}: no dust when particles off`);
    assert.equal(count(false), 0, `${id}: no dust when particles false`);
    const reduced = count('reduced');
    assert.ok(reduced > 0 && reduced < full, `${id}: reduced dust (${reduced}) is fewer than full (${full})`);
  }
  // C8 is the one lit room with no shared dust at all (world.js f.id !== 'C8'):
  // even at particles 'full' it draws none of the District C dust colour.
  {
    const id = 'C8', level = synthLevel(id), st = scene.bake(frame(id, level));
    const count = particles => render(scene, st, frame(id, level, { particles }))
      .log.filter(e => e.type === 'fillRect' && e.style === DUST_A).length;
    assert.equal(count('full'), 0, 'C8: no shared dust even at particles full');
    assert.equal(count('reduced'), 0, 'C8: no shared dust at particles reduced');
    assert.equal(count('off'), 0, 'C8: no shared dust at particles off');
  }
});
