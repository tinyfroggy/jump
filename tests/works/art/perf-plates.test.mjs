// Rendering-performance regressions in the Astra room art (QA phase 2, perf F1/F3/F4):
//   - F1: intake/edge-shadow light plates are reused across level instances with the same
//         room id + grid signature, and patched in place when a wall breaks (R7-2)
//   - R3-2: the intake (and edge-shadow) plate byte budget holds the largest room (B1,
//         1440x2720 = 14.94 MiB) plus a neighbour (B2, 3.49 MiB), so B1<->B2 crossings do
//         not repaint the full-room light plate on every crossing
//   - F3: A6 hopper petals/tendons and comb rollers are baked sprites (drawImage), not
//         per-frame scan-converted shapes (fillRect runs on the live context)
//   - F4: full-room plates in back() are drawn with the visible source rect only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { room } from '../../../js/works/art/astra/world.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import A6 from '../../../js/works/art/rooms/A6.js';
import B1 from '../../../js/works/art/rooms/B1.js';

// --- fake canvas / context (same pattern as intake-light.test.mjs) ------------------------------
let creations = 0;
function makeCtx(log = null) {
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineWidth: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, clearRect() {}, setLineDash() {},
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {},
  };
  ctx.fillRect = (x, y, w, h) => log?.push({ type: 'fillRect', style: ctx.fillStyle, x, y, w, h });
  ctx.drawImage = (img, ...args) => log?.push({ type: 'drawImage', img, args });
  return ctx;
}
function fakeCanvas() {
  creations++;
  const c = { width: 0, height: 0, getContext: () => (c.__ctx ??= makeCtx()) };
  return c;
}
globalThis.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : { style: {}, getContext: () => makeCtx() };

function synthLevel(id) {
  const cols = 30, rows = 17, cells = Array.from({ length: rows }, () => Array(cols).fill('.'));
  cells[0].fill('#'); cells[rows - 1].fill('#');
  for (let c = 8; c < 14; c++) cells[10][c] = '#';
  return { def: { id }, cols, rows, glyph: cells.map(r => r.join('')), width: cols * 16, height: rows * 16, cracked: [{ c: 3, r: 3, broken: false }] };
}
const frame = (id, level, cam = { x: 16, y: 32 }) => ({
  id, level, grid: richGrid(level), cam, t: 2.5, view: { w: 480, h: 270 },
  opts: { parallax: 'full', reduceMotion: false, reduceFlashes: false, highContrast: false, detail: 'high', particles: 'full' },
});
function renderBack(scene, st, f) {
  const log = [], before = creations;
  scene.back(makeCtx(log), f, st);
  const draws = log.filter(e => e.type === 'drawImage');
  return { log, created: creations - before, draws, extras: draws.filter(d => d.img !== st.far && d.img !== st.wall && d.img !== st.span) };
}

test('F1: intake light plate is reused for a new level instance with the same room + grid, patched in place on wall break (R7-2)', () => {
  const scene = room(() => {});
  const level = synthLevel('A2'), st = scene.bake(frame('A2', level));
  const [plate1] = renderBack(scene, st, frame('A2', level)).extras;
  assert.ok(plate1, 'baseline intake plate');

  const other = synthLevel('A2');
  const r = renderBack(scene, st, frame('A2', other));
  assert.equal(r.extras.length, 1);
  assert.equal(r.extras[0].img, plate1.img, 'same plate reused across level instances');
  assert.equal(r.created, 0, 'no canvas repainted for the identical room + grid');

  other.cracked[0].broken = true;
  const r2 = renderBack(scene, st, frame('A2', other));
  assert.equal(r2.extras[0].img, plate1.img, 'wall break patches the light plate in place (same canvas, R7-2)');
  assert.equal(r2.created, 0, 'no new canvas on wall break (patched, not repainted)');
  // The patched content (only the dirty region repainted) is verified against a
  // full repaint in the browser A/B probe and the patch-cell assertions in
  // tests/works/view/render-qa7.test.mjs; the fake canvas here cannot read pixels.
});

test('F1: edge-shadow plate is reused across level instances with the same room + grid', () => {
  const id = 'A9', prev = CUSTOM.scenery[id];
  CUSTOM.scenery[id] = { edgeShadows: true };
  try {
    const scene = room(() => {});
    const level = synthLevel(id), st = scene.bake(frame(id, level));
    const [plate1] = renderBack(scene, st, frame(id, level)).extras;
    assert.ok(plate1, 'baseline edge-shadow plate');
    const r = renderBack(scene, st, frame(id, synthLevel(id)));
    assert.equal(r.extras[0].img, plate1.img, 'edge shadows reused across level instances');
    assert.equal(r.created, 0, 'no repaint for the identical room + grid');
  } finally {
    if (prev === undefined) delete CUSTOM.scenery[id]; else CUSTOM.scenery[id] = prev;
  }
});

function synthSized(id, cols, rows) {
  const cells = Array.from({ length: rows }, () => Array(cols).fill('.'));
  cells[0].fill('#'); cells[rows - 1].fill('#');
  return { def: { id }, cols, rows, glyph: cells.map(r => r.join('')), width: cols * 16, height: rows * 16, cracked: [{ c: 3, r: 3, broken: false }] };
}

test('R3-2: B1 light plate stays cached across a B2 visit (no ping-pong repaint)', () => {
  const scene = room(() => {});
  // Real room pixel sizes: B1 is 90x170 tiles, B2 is 210x17 (js/works/room-maps.js).
  const b1 = synthSized('B1', 90, 170), b2 = synthSized('B2', 210, 17);
  const st1 = scene.bake(frame('B1', b1)), st2 = scene.bake(frame('B2', b2));
  const [plate1] = renderBack(scene, st1, frame('B1', b1)).extras;
  assert.ok(plate1, 'baseline B1 intake plate');
  assert.ok(renderBack(scene, st2, frame('B2', b2)).extras[0], 'baseline B2 intake plate');
  const back = renderBack(scene, st1, frame('B1', synthSized('B1', 90, 170)));
  assert.equal(back.extras[0].img, plate1.img, 'B1 plate retained after visiting B2');
  assert.equal(back.created, 0, 'no canvas repainted on the B2 -> B1 return');
});

test('R3-2: B1 edge-shadow plate stays cached across a B2 visit (sibling cache)', () => {
  const prev1 = CUSTOM.scenery.B1, prev2 = CUSTOM.scenery.B2;
  CUSTOM.scenery.B1 = { edgeShadows: true, hideWall: true };
  CUSTOM.scenery.B2 = { edgeShadows: true, hideWall: true };
  try {
    const scene = room(() => {});
    const b1 = synthSized('B1', 90, 170), b2 = synthSized('B2', 210, 17);
    const st1 = scene.bake(frame('B1', b1)), st2 = scene.bake(frame('B2', b2));
    const [plate1] = renderBack(scene, st1, frame('B1', b1)).extras;
    assert.ok(plate1, 'baseline B1 edge-shadow plate');
    assert.ok(renderBack(scene, st2, frame('B2', b2)).extras[0], 'baseline B2 edge-shadow plate');
    const back = renderBack(scene, st1, frame('B1', synthSized('B1', 90, 170)));
    assert.equal(back.extras[0].img, plate1.img, 'B1 edge-shadow plate retained after visiting B2');
    assert.equal(back.created, 0, 'no canvas repainted on the B2 -> B1 return');
  } finally {
    if (prev1 === undefined) delete CUSTOM.scenery.B1; else CUSTOM.scenery.B1 = prev1;
    if (prev2 === undefined) delete CUSTOM.scenery.B2; else CUSTOM.scenery.B2 = prev2;
  }
});

test('F4: back() draws far, wall and light plates with the visible source rect only', () => {
  const scene = room(() => {});
  const level = synthLevel('A2'), f = frame('A2', level), st = scene.bake(f);
  const r = renderBack(scene, st, f);
  const byImg = img => r.draws.find(d => d.img === img);
  for (const [name, img] of [['far', st.far], ['wall', st.wall], ['light', r.extras[0].img]]) {
    const d = byImg(img);
    assert.ok(d, `${name} drawn`);
    assert.equal(d.args.length, 8, `${name} drawn sliced (8 args), got ${d.args.length}: ${JSON.stringify(d.args)}`);
    const [sx, sy, sw, sh, dx, dy, dw, dh] = d.args;
    assert.ok(sw <= 480 && sh <= 270, `${name} source within the view`);
    assert.ok(sx + sw <= img.width && sy + sh <= img.height, `${name} source within the plate`);
    assert.equal(dw, sw); assert.equal(dh, sh);
  }
  const wall = byImg(st.wall).args;
  assert.deepEqual(wall.slice(0, 4), [16, 32, 464, 240], 'wall source is the camera rect in world pixels');
  assert.deepEqual(wall.slice(4), [16, 32, 464, 240], 'wall dest matches source (world space)');

  // Bridge room (B1): the wall plate holds only the shaft segment, drawn at world x=960.
  const bf = frame('B1', synthLevel('B1'), { x: 1000, y: 0 });
  const bst = B1.bake(bf);
  const br = renderBack(B1, bst, bf);
  const bwall = br.draws.find(d => d.img === bst.wall);
  assert.ok(bwall && bwall.args.length === 8, `bridge wall drawn sliced, got ${bwall?.args}`);
  assert.deepEqual(bwall.args, [40, 0, 440, 270, 1000, 0, 440, 270], 'bridge wall source maps world 1000..1440 to plate 40..480');
});

test('R6-3: an Astra parallax toggle repaints only the far plate, reusing wall/span', () => {
  // B1 at its real size (90x170 tiles): the wall plate is 1440x2720 and does not depend on
  // parallax (only the far plate is sized by k), so toggling the setting must not repaint it.
  const scene = room(() => {}, null, null, () => {});
  const level = synthSized('B1', 90, 170);
  const base = frame('B1', level);
  const fPar = parallax => ({ ...base, grid: richGrid(level), opts: { ...base.opts, parallax } });

  let before = creations;
  const full = scene.bake(fPar('full'));
  assert.ok(creations - before >= 2, 'baseline bake paints far + wall');
  assert.ok(full.span, 'bridge span plate baked for B1');

  before = creations;
  const reduced = scene.bake(fPar('reduced'));
  assert.equal(creations - before, 1, 'parallax toggle paints only the far plate (wall/span reused, was a full ~30 ms rebake)');
  assert.equal(reduced.wall, full.wall, 'wall plate canvas reused across the parallax toggle');
  assert.equal(reduced.span, full.span, 'span plate canvas reused across the parallax toggle');
  assert.notEqual(reduced.far, full.far, 'far plate repainted for the new parallax factor');
  assert.equal(full.k, 0.22);
  assert.equal(reduced.k, 0.11);
  assert.equal(full.far.width, 692, 'full far plate sized by k=0.22');
  assert.equal(reduced.far.width, 586, 'reduced far plate sized by k=0.11');
  assert.equal(full.far.height, 809);
  assert.equal(reduced.far.height, 540);

  before = creations;
  const off = scene.bake(fPar('off'));
  assert.equal(creations - before, 1, 'toggling to parallax off also paints only the far plate');
  assert.equal(off.wall, full.wall, 'wall still reused');
  assert.equal(off.far.width, 480, 'off far plate is one screen');
  assert.equal(off.far.height, 270);

  // R7-2 supersedes the old conservative invalidation for Astra: the wall/span
  // painters receive only the pen and cannot read the live grid, and clamps()
  // reads the authored map, so a grid change (broken wall) reuses the wall/span
  // canvases instead of repainting them. bake() itself always paints the far
  // plate, hence exactly one creation here (the look.js state cache above
  // bake() is what keeps far plate from repainting in the game).
  level.cracked[0].broken = true;
  before = creations;
  const broken = scene.bake(fPar('off'));
  assert.equal(creations - before, 1, 'a grid-signature change repaints only the far plate, not the wall');
  assert.equal(broken.wall, full.wall, 'wall reused after a wall break (Astra bake is grid-insensitive, R7-2)');
  assert.equal(broken.span, full.span, 'span reused after a wall break');
});

test('F3: A6 petals/tendons and comb rollers are baked sprites, not per-frame scan conversion', () => {
  const s = worksSim('A6');
  s.world.works.roomT = 1.0;
  const f = {
    id: 'A6', level: s.world.level, grid: richGrid(s.world.level), cam: { x: 240, y: 0 },
    t: 1.0, view: { w: 480, h: 270 }, world: s.world,
    opts: { parallax: 'full', reduceMotion: false, reduceFlashes: false, highContrast: false, detail: 'high', particles: 'full' },
  };
  const st = A6.bake(f);
  const r1 = renderBack(A6, st, f);
  const fillRects = r1.log.filter(e => e.type === 'fillRect').length;
  assert.ok(fillRects <= 80, `live fillRects per frame ${fillRects} (petals/tendons scan-converted?)`);
  assert.ok(r1.draws.length >= 7, `drawImages per frame ${r1.draws.length} (far, wall, petals, comb, victims)`);

  const again = renderBack(A6, st, f);
  assert.equal(again.created, 0, 'same quantized pose reuses baked petal/comb sprites');

  s.world.works.roomT = 2.0; f.t = 2.0;
  const later = renderBack(A6, st, f);
  assert.ok(later.created > 0, 'a new quantized pose bakes its petal sprites once');
  works.leaveWorks(s.world);
});
