// Intake terrain lip (js/works/art/astra/world.js ground(), via SCENES[id].terrain):
// every exposed plain '#' top carries a continuous lip on its first two
// pixel rows (and no lip on the third), every plain '=' plank on its first row
// only, lip paint appears nowhere else, and no air tile gets any terrain paint.
// District A lips are #e6eaca; District B rooms B1/B3/B4 use theirs, #ffdda1
// (districts.B in world.js).
// "Plain" is the authored glyph itself, so shutter/ladder cells (authored
// 'H'/':', skipped by the painter) and special tiles (cracked, reinforced,
// anchor: painted over their own tops) are outside the lip promise. A broken
// cracked wall reads as air (richGrid) and must stay unpainted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILE } from '../js/config.js';
import { worksSim } from './works-kit.mjs';
import { SCENES } from '../js/works/look.js';
import { richGrid } from '../js/works/art/grid.js';
import { ENV_OPTS } from '../js/env/env.js';
import { metal } from '../js/works/art/astra/terrain.js';

const LIP = '#e6eaca', LIP_B = '#ffdda1';

// --- fake canvas: records the final fillRect colour of every pixel -------------------------
function makeCtx(canvas) {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const apply = n => { m = [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]]; };
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    save() { stack.push([...m]); }, restore() { m = stack.pop() ?? [1, 0, 0, 1, 0, 0]; },
    translate(x, y) { apply([1, 0, 0, 1, x, y]); },
    rotate(t) { apply([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]); },
    scale(x, y) { apply([x, 0, 0, y, 0, 0]); },
    setTransform(a, b, c, d, e, f) { m = [a, b, c, d, e, f]; },
    resetTransform() { m = [1, 0, 0, 1, 0, 0]; },
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fillText() {}, strokeText() {}, setLineDash() {},
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {}, drawImage() {},
  };
  const paint = (x, y, w, h, value) => {
    if (!(w > 0 && h > 0)) return;
    if (canvas.__pw !== canvas.width || canvas.__ph !== canvas.height) {
      canvas.__pw = canvas.width; canvas.__ph = canvas.height;
      canvas.__pix = new Array(Math.max(0, canvas.width * canvas.height)).fill(null);
    }
    const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
      .map(([px, py]) => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]]);
    const x0 = Math.max(0, Math.round(Math.min(...pts.map(p => p[0])))), x1 = Math.min(canvas.width, Math.round(Math.max(...pts.map(p => p[0]))));
    const y0 = Math.max(0, Math.round(Math.min(...pts.map(p => p[1])))), y1 = Math.min(canvas.height, Math.round(Math.max(...pts.map(p => p[1]))));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) canvas.__pix[yy * canvas.width + xx] = value;
  };
  ctx.fillRect = (x, y, w, h) => paint(x, y, w, h, ctx.fillStyle);
  ctx.clearRect = (x, y, w, h) => paint(x, y, w, h, null);
  return ctx;
}
function fakeCanvas() {
  const c = { width: 0, height: 0, __ctx: null, __pix: null, __pw: -1, __ph: -1,
    getContext() { return (c.__ctx ??= makeCtx(c)); } };
  return c;
}
globalThis.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : { style: {}, getContext: () => makeCtx(fakeCanvas()) };

// --- actual room terrain through worksSim + richGrid + SCENES[id].terrain(f) ----------------
function checkTerrain(id, { breakWall = false, lip = id[0] === 'B' ? '#ffdda1' : LIP } = {}) {
  const sim = worksSim(id);
  const level = sim.world.level;
  const cracked = level.cracked.map(w => [w.c, w.r]);
  if (breakWall) {
    level.onBreak = null; // terrain state only: no sound/particles from the hit
    for (const w of level.cracked) level.breakWall(w);
  }
  const grid = richGrid(level);
  const canvas = SCENES[id].terrain({ id, world: sim.world, level, cam: { x: 0, y: 0 }, t: 0, grid, opts: ENV_OPTS, view: { w: 480, h: 270 } });
  assert.equal(canvas.width, level.width, `${id}: terrain canvas width`);
  assert.equal(canvas.height, level.height, `${id}: terrain canvas height`);
  const W = canvas.width, at = (x, y) => canvas.__pix[y * W + x];
  // The intake painter's own solidity: intakeTile's rail (terrain.js) tests
  // richGrid.solid(c, r - 1), so a live shutter 'H' tile (solid in richGrid)
  // above counts as rock and the plain tile below it is interior, not an
  // exposed top (B1 60,67 sits under a shutter column and gets no rail lip).
  // ground()'s legacy solid() helper excludes 'H', but it governs only the
  // non-intake kinds; plain '#' in these intake rooms goes through rail.
  const paintSolid = (c, r) => grid.solid(c, r);
  const plainSolid = (c, r) => grid.glyph(c, r) === '#' && grid.authored(c, r) === '#' && grid.kind(c, r) === 'solid';
  const plainOneway = (c, r) => grid.glyph(c, r) === '=' && grid.authored(c, r) === '=';
  const bad = [], note = s => { if (bad.length < 24) bad.push(s); };
  let exposed = 0, planks = 0;
  for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) {
    if (plainSolid(c, r) && !paintSolid(c, r - 1)) {
      exposed++;
      for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
        if (at(c * TILE + x, r * TILE + dy) !== lip) note(`${id} ${c},${r} row+${dy} x${x}: ${at(c * TILE + x, r * TILE + dy)}`);
      for (let x = 0; x < TILE; x++)
        if (at(c * TILE + x, r * TILE + 2) === lip) note(`${id} ${c},${r} row+2 x${x}: lip`);
    }
    if (plainOneway(c, r)) {
      planks++;
      for (let x = 0; x < TILE; x++)
        if (at(c * TILE + x, r * TILE) !== lip) note(`${id} plank ${c},${r} x${x}: ${at(c * TILE + x, r * TILE)}`);
      for (let x = 0; x < TILE; x++)
        if (at(c * TILE + x, r * TILE + 1) === lip) note(`${id} plank ${c},${r} row+1 x${x}: lip`);
    }
    if (grid.kind(c, r) === 'air') {
      const painted = [];
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
        const v = at(c * TILE + x, r * TILE + y);
        if (v) painted.push([x, y, v]);
      }
      // One shipped exception, pinned exactly: anchor 'A' tiles are painted by
      // ground()'s legacy anchor oval (radius 8, inclusive scan conversion in
      // engraving.js pen()), whose 17x17 bounding oval tips 1px into any air
      // neighbour: 1px at the centre of the shared edge above/below the anchor
      // (B1 78,9 / 65,42 and B3 34,7 over air below) and 5px down the edge
      // beside it (B1 67,85 beside air to its right), all #101127. The painted
      // set of an air tile must equal that spill set (empty for most air);
      // every other air pixel must be unpainted.
      const spillSet = new Set();
      if (grid.authored(c, r - 1) === 'A') spillSet.add('8,0');
      if (grid.authored(c, r + 1) === 'A') spillSet.add('8,15');
      if (grid.authored(c - 1, r) === 'A') for (let y = 6; y <= 10; y++) spillSet.add(`0,${y}`);
      if (grid.authored(c + 1, r) === 'A') for (let y = 6; y <= 10; y++) spillSet.add(`15,${y}`);
      const anchorSpill = painted.length === spillSet.size
        && painted.every(([x, y, v]) => v === '#101127' && spillSet.has(`${x},${y}`));
      if (painted.length && !anchorSpill) {
        const [fx, fy, fv] = painted[0];
        note(`${id} air ${c},${r}: ${painted.length}px painted (${fv} at +${fx},+${fy})`);
      }
      if (!painted.length && spillSet.size)
        note(`${id} air ${c},${r}: anchor oval tip missing (${spillSet.size}px expected)`);
    }
  }
  const spill = [];
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    if (at(x, y) !== lip) continue;
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE), dy = y - r * TILE;
    const ok = (plainSolid(c, r) && !paintSolid(c, r - 1) && dy < 2) || (plainOneway(c, r) && dy === 0);
    if (!ok && spill.length < 12) spill.push(`${id} lip at ${c},${r}+${dy} (${grid.glyph(c, r)}/${grid.kind(c, r)})`);
  }
  assert.ok(exposed > 0, `${id}: no exposed plain '#' tops found`);
  assert.deepEqual(bad, [], `${id}: terrain lip / air failures`);
  assert.deepEqual(spill, [], `${id}: lip spill outside plain #/= tops`);
  return { level, grid, cracked, exposed, planks, at, plainSolid, paintSolid, lip };
}

test('intake terrain: A1-A8 exposed plain tops are exactly two lip rows, planks one, air unpainted', () => {
  let planks = 0;
  for (const id of ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']) {
    const r = checkTerrain(id);
    planks += r.planks;
    if (id === 'A3' || id === 'A4' || id === 'A5') assert.ok(r.planks > 0, `${id}: expected plain '=' planks`);
  }
  assert.ok(planks > 0, 'expected plain planks somewhere in A1-A8');
});

test('intake terrain: B1/B3/B4 exposed plain tops are exactly two #ffdda1 lip rows, planks one, air unpainted', () => {
  let planks = 0;
  for (const id of ['B1', 'B3', 'B4']) {
    const r = checkTerrain(id);
    assert.equal(r.lip, LIP_B, `${id}: District B lip colour`);
    planks += r.planks;
    assert.ok(r.planks > 0, `${id}: expected plain '=' planks`);
  }
  assert.ok(planks > 0, 'expected plain planks somewhere in B1/B3/B4');
});

// Mirrors fittings[id] in js/works/art/astra/terrain.js (not exported):
// drains are [x, y, kind, long], braces are [x, y, w, h]. checkTerrain
// re-asserts the room's lip/air promises above (air tiles fully unpainted,
// lip only on plain tops), so any fitting paint spilling into air or over a
// landing lip fails there too; the per-fitting checks below pin each
// footprint and prove the fitting itself was actually painted.
function assertFittings(id, drains, braces, expectedDrains, expectedBraces) {
  const { grid, at, lip } = checkTerrain(id);
  assert.equal(drains.length, expectedDrains, `${id}: expected ${expectedDrains} drains`);
  assert.equal(braces.length, expectedBraces, `${id}: expected ${expectedBraces} braces`);

  // The painter's own guard (intakeFittings clear() in terrain.js): every
  // tile a fitting touches must be authored plain '#', inside the level,
  // and the fitting must not start in the top 9px of an exposed tile
  // (that band carries the landing lip).
  const assertInsideSolid = (x, y, w, h, label) => {
    for (let r = y >> 4; r <= (y + h - 1) >> 4; r++) for (let c = x >> 4; c <= (x + w - 1) >> 4; c++) {
      assert.ok(c >= 0 && r >= 0 && c < grid.cols && r < grid.rows, `${label}: tile ${c},${r} inside the level`);
      assert.equal(grid.authored(c, r), '#', `${label}: tile ${c},${r} authored '#'`);
      assert.equal(grid.kind(c, r), 'solid', `${label}: tile ${c},${r} is solid (not air)`);
      assert.ok(grid.solid(c, r - 1) || y >= r * 16 + 9, `${label}: tile ${c},${r} does not start over its lip band`);
    }
  };
  // Pixel census of a fitting footprint in the final terrain canvas.
  const census = (x, y, w, h, label) => {
    const colours = new Map();
    let painted = 0, lips = 0, airPx = 0;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const v = at(xx, yy);
      if (v) { painted++; colours.set(v, (colours.get(v) || 0) + 1); }
      if (v === lip) lips++;
      if (grid.kind(Math.floor(xx / TILE), Math.floor(yy / TILE)) === 'air') airPx++;
    }
    assert.equal(painted, w * h, `${label}: every pixel of the footprint is painted`);
    assert.equal(lips, 0, `${label}: no landing-lip pixels inside the fitting`);
    assert.equal(airPx, 0, `${label}: no pixels painted into air tiles`);
    return colours;
  };
  let rendered = 0;
  // Drains: wallFitting/drain paint inside the clear() box [x-18, y, 37, 58|40];
  // the bone/bruise/sinew jaw colours are painted by drain() alone.
  for (const [x, y, kind, long = true] of drains) {
    const label = `${id} drain ${kind}@${x},${y}`;
    const box = [x - 18, y, 37, long ? 58 : 40];
    assertInsideSolid(...box, label);
    const colours = census(...box, label);
    for (const c of ['#986958', '#532838', '#743644'])
      assert.ok(colours.get(c) > 0, `${label}: drain jaw colour ${c} rendered`);
    rendered++;
  }
  // Braces: truss() fills its box with void ink then only this room's
  // metal[0..4]; that exact six-colour set proves the truss (not bare
  // tiles) was painted cleanly without overlapping any drain.
  const braceColours = ['#090b1b', ...metal[id].slice(0, 5)].sort();
  for (const [x, y, w, h] of braces) {
    const label = `${id} brace@${x},${y} ${w}x${h}`;
    assertInsideSolid(x, y, w, h, label);
    const colours = census(x, y, w, h, label);
    assert.deepEqual([...colours.keys()].sort(), braceColours, `${label}: truss colours rendered`);
    rendered++;
  }
  assert.equal(rendered, expectedDrains + expectedBraces,
    `${id}: all ${expectedDrains + expectedBraces} fittings (${expectedDrains} drains + ${expectedBraces} braces) render`);
}

test('intake terrain: A5-A8 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('A5', [
    [48, 16, 'shroud', true],
    [124, 16, 'barred', true],
    [416, 18, 'winch', true],
    [336, 212, 'mouth', false],
    [888, 16, 'mouth', true],
  ], [
    [10, 102, 74, 20],
    [84, 82, 68, 18],
    [630, 124, 100, 16],
    [742, 236, 68, 16],
    [870, 92, 82, 20],
  ], 5, 5);
  assertFittings('A6', [
    [48, 14, 'shroud', true],
    [552, 14, 'mouth', true],
    [712, 14, 'barred', true],
    [872, 14, 'mouth', true],
    [48, 210, 'winch', false],
  ], [
    [344, 210, 144, 20],
    [500, 236, 56, 16],
    [742, 142, 84, 20],
  ], 5, 3);
  assertFittings('A7', [
    [64, 16, 'winch', true],
    [416, 16, 'winch', true],
    [440, 742, 'shroud', false],
  ], [
    [12, 270, 152, 20],
    [314, 270, 152, 20],
    [12, 379, 150, 16],
    [314, 491, 150, 16],
    [12, 603, 150, 16],
    [314, 715, 150, 16],
    [118, 766, 84, 22],
  ], 3, 7);
  assertFittings('A8', [
    [64, 14, 'barred', true],
    [344, 14, 'mouth', true],
    [904, 16, 'shroud', true],
    [344, 210, 'mouth', false],
  ], [
    [12, 210, 120, 22],
    [700, 210, 114, 22],
    [830, 210, 118, 22],
  ], 4, 3);
});

test('intake terrain: broken A1 wall reads air, stays unpainted, floor below gains the lip', () => {
  const before = checkTerrain('A1');
  const after = checkTerrain('A1', { breakWall: true });
  assert.ok(after.cracked.length > 0, 'A1: expected a cracked wall');
  assert.equal(after.grid.version, after.cracked.length, 'A1: every cracked tile broken');
  assert.equal(after.exposed, before.exposed + 1, 'A1: only the floor under the wall gains an exposed top');
  for (const [c, r] of after.cracked) {
    assert.equal(after.grid.kind(c, r), 'air', `A1 broken ${c},${r}: reads air`);
    let n = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (after.at(c * TILE + x, r * TILE + y)) n++;
    assert.equal(n, 0, `A1 broken ${c},${r}: unpainted`);
  }
  const bc = after.cracked[0][0], br = Math.max(...after.cracked.map(([, r]) => r)) + 1;
  assert.ok(after.plainSolid(bc, br) && !after.paintSolid(bc, br - 1), `A1 ${bc},${br}: plain solid exposed after break`);
  for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
    assert.equal(after.at(bc * TILE + x, br * TILE + dy), LIP, `A1 ${bc},${br} row+${dy} x${x}`);
});

// Mirrors fittings.B1/B3/B4 in js/works/art/astra/terrain.js (not exported).
test('intake terrain: B1/B3/B4 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('B1', [
    [1000, 268, 'winch', false],
    [1000, 524, 'barred', false],
    [1352, 662, 'mouth', true],
    [1004, 782, 'shroud', true],
    [1396, 1170, 'winch', true],
    [1396, 1682, 'mouth', true],
    [1396, 2060, 'barred', true],
    [1000, 2190, 'shroud', true],
    [1400, 2560, 'mouth', true],
    [1400, 2636, 'barred', false],
  ], [
    [24, 2436, 128, 22],
    [240, 2436, 144, 22],
    [520, 2436, 136, 22],
    [760, 2436, 120, 22],
    [392, 2666, 80, 22],
    [808, 2672, 96, 22],
    [960, 1082, 152, 20],
    [960, 1738, 120, 16],
  ], 10, 8);
  assertFittings('B3', [
    [64, 14, 'shroud', true],
    [40, 98, 'barred', false],
    [752, 4, 'winch', true],
    [888, 4, 'mouth', true],
    [432, 194, 'mouth', false],
  ], [
    [786, 16, 72, 22],
    [346, 224, 60, 22],
    [458, 224, 62, 22],
    [684, 155, 118, 16],
    [822, 155, 124, 16],
  ], 5, 5);
  assertFittings('B4', [
    [872, 14, 'winch', true],
    [928, 14, 'shroud', true],
    [56, 174, 'barred', false],
    [48, 390, 'mouth', false],
    [896, 276, 'winch', true],
  ], [
    [810, 70, 136, 20],
    [12, 154, 148, 18],
    [332, 266, 104, 18],
    [796, 268, 148, 18],
    [70, 378, 108, 18],
    [348, 512, 108, 22],
    [474, 512, 106, 22],
  ], 5, 7);
});

test('intake terrain: broken B3 wall reads air, stays unpainted, floor below gains the lip', () => {
  const before = checkTerrain('B3');
  const after = checkTerrain('B3', { breakWall: true });
  // The XX cracked wall hiding the gunjam module: cols 45-46, rows 4-8.
  assert.deepEqual(after.cracked, [
    [45, 4], [46, 4], [45, 5], [46, 5], [45, 6],
    [46, 6], [45, 7], [46, 7], [45, 8], [46, 8],
  ], 'B3: cracked wall tiles');
  assert.equal(after.grid.version, after.cracked.length, 'B3: every cracked tile broken');
  assert.equal(after.exposed, before.exposed + 2, 'B3: only the floor under the wall gains exposed tops');
  for (const [c, r] of after.cracked) {
    assert.equal(after.grid.kind(c, r), 'air', `B3 broken ${c},${r}: reads air`);
    let n = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (after.at(c * TILE + x, r * TILE + y)) n++;
    assert.equal(n, 0, `B3 broken ${c},${r}: unpainted`);
  }
  const br = Math.max(...after.cracked.map(([, r]) => r)) + 1;
  for (const bc of [45, 46]) {
    assert.ok(after.plainSolid(bc, br) && !after.paintSolid(bc, br - 1), `B3 ${bc},${br}: plain solid exposed after break`);
    for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
      assert.equal(after.at(bc * TILE + x, br * TILE + dy), LIP_B, `B3 ${bc},${br} row+${dy} x${x}`);
  }
});
