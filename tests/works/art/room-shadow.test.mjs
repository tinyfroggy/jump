import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { room } from '../../../js/works/art/astra/world.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';

let canvasCount = 0;
function ctx(log = null) {
  const g = {
    fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, clearRect() {}, setLineDash() {},
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  };
  g.fillRect = (x, y, w, h) => log?.push({ type: 'fillRect', style: g.fillStyle, x, y, w, h });
  g.drawImage = (img, ...args) => log?.push({ type: 'drawImage', img, args });
  return g;
}
globalThis.document.createElement = tag => tag === 'canvas' ? {
  width: 0, height: 0, __id: ++canvasCount,
  getContext: () => ctx(),
} : { style: {}, getContext: () => ctx() };

function level(id = 'B2') {
  const cols = 30, rows = 17, glyph = Array.from({ length: rows }, () => '.'.repeat(cols));
  glyph[16] = '#'.repeat(cols);
  return { def: { id }, cols, rows, glyph, width: cols * 16, height: rows * 16, cracked: [] };
}
function frame(id, lev, opts = {}) {
  return {
    id, level: lev, grid: richGrid(lev), cam: { x: 0, y: 0 }, t: 1, view: { w: 480, h: 270 },
    opts: { parallax: 'off', reduceMotion: false, highContrast: false, detail: 'high', particles: false, ...opts },
  };
}
function draw(scene, state, f) {
  const log = [];
  scene.back(ctx(log), f, state);
  return log;
}
function extras(log, state) {
  return log.filter(e => e.type === 'drawImage' && e.img !== state.far && e.img !== state.wall && e.img !== state.span);
}

test('room edge shadows: custom scenery draws cached shadows, respecting visibility and quality settings', () => {
  const id = 'B2', lev = level(id), scene = room(() => {}), f = frame(id, lev), state = scene.bake(f);
  const previous = CUSTOM.scenery[id];
  CUSTOM.scenery[id] = { edgeShadows: true };
  try {
    const first = draw(scene, state, f), plates = extras(first, state);
    assert.equal(plates.length, 1, 'custom edgeShadows adds one plate');
    assert.ok(draw(scene, state, f).some(e => e.img === plates[0].img), 'same cached plate is reused');
    lev.cracked.push({ broken: false });
    const beforeBreak = richGrid(lev).version;
    lev.cracked[0].broken = true;
    assert.ok(richGrid(lev).version > beforeBreak, 'grid version changes after wall break');
    f.grid = richGrid(lev);
    assert.notEqual(extras(draw(scene, state, f), state)[0].img, plates[0].img, 'wall break rebuilds shadows');
    assert.equal(extras(draw(scene, state, frame(id, lev, { detail: 'low' })), state).length, 0, 'low detail disables plate');
    assert.equal(extras(draw(scene, state, frame(id, lev, { highContrast: true })), state).length, 0, 'high contrast disables plate');
    CUSTOM.scenery[id] = { edgeShadows: true, hideWall: true };
    assert.equal(extras(draw(scene, state, f), state).length, 1, 'explicit edgeShadows works with a hidden wall');
    CUSTOM.scenery[id] = { edgeShadows: true, hideSky: true };
    assert.equal(extras(draw(scene, state, f), state).length, 1, 'custom sky still draws wall shadows');
  } finally {
    if (previous === undefined) delete CUSTOM.scenery[id]; else CUSTOM.scenery[id] = previous;
  }
});

test('richGrid: editor array override replaces shipped map and missing cells use live glyphs', () => {
  const lev = level('A1');
  lev.glyph[1] = '.H' + '.'.repeat(28);
  const grid = richGrid(lev, ['#']);
  assert.equal(grid.authored(0, 0), '#', 'override value is used');
  assert.equal(grid.authored(1, 1), 'H', 'missing override cell falls back to live glyph');
  assert.equal(grid.authored(2, 1), '.', 'missing override cell does not read shipped map');
  assert.equal(richGrid(lev).authored(1, 1), '#', 'default caller still reads shipped map');
  assert.equal(richGrid({ ...lev, authoredMap: ['X'] }).authored(0, 0), '#', 'level properties are ignored');
});
