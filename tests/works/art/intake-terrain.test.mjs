// Intake terrain lip (js/works/art/astra/world.js ground(), via SCENES[id].terrain):
// every exposed plain '#' top carries a continuous lip on its first two
// pixel rows (and no lip on the third), every plain '=' plank on its first row
// only, lip paint appears nowhere else, and no air tile gets any terrain paint.
// District A lips are #e6eaca; District B rooms B1/B2/B3/B4/B5/B7/B8 use theirs, #ffdda1
// (districts.B in world.js); District C rooms C1-C9 use #e0f0bf (districts.C).
// "Plain" is the authored glyph itself, so shutter/ladder cells (authored
// 'H'/':', skipped by the painter) and special tiles (cracked, reinforced,
// anchor: painted over their own tops) are outside the lip promise. A broken
// cracked wall reads as air (richGrid) and must stay unpainted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILE } from '../../../js/config.js';
import { worksSim } from '../../support/works-kit.mjs';
import { SCENES } from '../../../js/works/view/look.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { ENV_OPTS } from '../../../js/env/env.js';
import { metal } from '../../../js/works/art/astra/terrain.js';

const LIP = '#e6eaca', LIP_B = '#ffdda1', LIP_C = '#e0f0bf';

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
function checkTerrain(id, { breakWall = false, lip = id[0] === 'B' ? LIP_B : id[0] === 'C' ? LIP_C : LIP } = {}) {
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
      // ground()'s legacy anchor oval (centre x+8,y+8, radius 8, inclusive scan
      // conversion in engraving.js pen()). That oval is asymmetric against the
      // tile grid: its right/bottom tips reach centre+8, 1px into the air tile
      // there (1px at '8,0' in air below the anchor — B1 78,9 / 65,42, B3 34,7 —
      // and 5px down '0,6..10' in air to its right — B1 67,85, all #101127),
      // while its left/top tips reach centre-8, exactly the anchor tile's own
      // edge pixel, spilling nothing into air to the left or above (B5's
      // platform-left-edge anchors at 21,33 / 20,58 / 23,78 / 20,104 leave the
      // air tiles at 20,33 / 19,58 / 22,78 / 19,104 fully unpainted). The painted
      // set of an air tile must equal that spill set (empty for most air);
      // every other air pixel must be unpainted.
      const spillSet = new Set();
      if (grid.authored(c, r - 1) === 'A') spillSet.add('8,0');
      if (grid.authored(c - 1, r) === 'A') for (let y = 6; y <= 10; y++) spillSet.add(`0,${y}`);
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
  // One shipped exception, pinned exactly: an exposed anchor top (authored
  // 'A' with air above) goes through ground()'s legacy solid path, not
  // intakeTile/rail: the exposed top paints the 2-row lip, then the anchor
  // oval (#101127, centre x+8,y+8, radius 8) overwrites its centre - the
  // (8,0) tip on row 0 and x 4..12 on row 1. The lip left in such a tile is
  // therefore exactly dy0 x0..7,9..15 and dy1 x0..3,13..15 (22px). Every
  // District A/B anchor has solid above (top = false, no lip at all); only
  // C3's anchors at 8,5 and 24,6 are exposed, so this fires only there.
  const anchorLip = (dx, dy) => dy === 0 ? dx !== 8 : dy === 1 && (dx <= 3 || dx >= 13);
  for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) {
    if (grid.authored(c, r) !== 'A' || paintSolid(c, r - 1)) continue;
    const actual = [], expected = [];
    for (let dy = 0; dy < TILE; dy++) for (let dx = 0; dx < TILE; dx++) {
      if (at(c * TILE + dx, r * TILE + dy) === lip) actual.push(`${dx},${dy}`);
      if (anchorLip(dx, dy)) expected.push(`${dx},${dy}`);
    }
    if (actual.join(' ') !== expected.join(' '))
      note(`${id} anchor ${c},${r}: lip set [${actual.join(' ')}] != exposed-top set [${expected.join(' ')}]`);
  }
  const spill = [];
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    if (at(x, y) !== lip) continue;
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE), dy = y - r * TILE, dx = x - c * TILE;
    const ok = (plainSolid(c, r) && !paintSolid(c, r - 1) && dy < 2) || (plainOneway(c, r) && dy === 0)
      || (grid.authored(c, r) === 'A' && !paintSolid(c, r - 1) && anchorLip(dx, dy));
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

test('intake terrain: B1/B2/B3/B4/B5/B7/B8 exposed plain tops are exactly two #ffdda1 lip rows, planks one, air unpainted', () => {
  let planks = 0;
  for (const id of ['B1', 'B2', 'B3', 'B4', 'B5', 'B7', 'B8']) {
    const r = checkTerrain(id);
    assert.equal(r.lip, LIP_B, `${id}: District B lip colour`);
    planks += r.planks;
    assert.ok(r.planks > 0, `${id}: expected plain '=' planks`);
  }
  assert.ok(planks > 0, 'expected plain planks somewhere in B1/B2/B3/B4/B5/B7/B8');
});

test('intake terrain: C1-C9 exposed plain tops are exactly two #e0f0bf lip rows, planks one, air unpainted', () => {
  let planks = 0;
  for (const id of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']) {
    const r = checkTerrain(id);
    assert.equal(r.lip, LIP_C, `${id}: District C lip colour`);
    planks += r.planks;
    assert.ok(r.planks > 0, `${id}: expected plain '=' planks`);
  }
  assert.ok(planks > 0, 'expected plain planks somewhere in C1-C9');
});

// Mirrors fittings[id] in js/works/art/astra/terrain.js (not exported):
// drains are [x, y, kind, long], braces are [x, y, w, h]. checkTerrain
// re-asserts the room's lip/air promises above (air tiles fully unpainted,
// lip only on plain tops), so any fitting paint spilling into air or over a
// landing lip fails there too; the per-fitting checks below pin each
// footprint and prove the fitting itself was actually painted.
function assertFittings(id, drains, braces, expectedDrains, expectedBraces, { noOverlap = false } = {}) {
  const { grid, at, lip } = checkTerrain(id);
  assert.equal(drains.length, expectedDrains, `${id}: expected ${expectedDrains} drains`);
  assert.equal(braces.length, expectedBraces, `${id}: expected ${expectedBraces} braces`);

  // Zero overlap between any two fittings (opt-in for the newest rooms):
  // drain clear-boxes ([x-18, y, 37, 58|40], the paint the painter may touch)
  // versus brace boxes. Older rooms keep the painted-footprint census below
  // as their overlap proof (e.g. B4's winch drain clear-box starts 2px above
  // a brace box, yet the brace census there proves no paint collides).
  const boxes = !noOverlap ? [] : [
    ...drains.map(([x, y, kind, long = true]) => ({ label: `drain ${kind}@${x},${y}`, x: x - 18, y, w: 37, h: long ? 58 : 40 })),
    ...braces.map(([x, y, w, h]) => ({ label: `brace@${x},${y}`, x, y, w, h })),
  ];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
      `${id}: fittings ${a.label} and ${b.label} overlap`);
  }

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
  // District C also uses kind 'seal' (terrain.js inset): the Keeper's seal
  // petals close over the jaw - black ring, metal m[3]/m[4] petal rays and
  // the wax centre in metal[id][5] (the last palette entry, wax seal). drain()
  // itself never paints metal[*][5], so its presence proves the seal inset.
  for (const [x, y, kind, long = true] of drains) {
    const label = `${id} drain ${kind}@${x},${y}`;
    const box = [x - 18, y, 37, long ? 58 : 40];
    assertInsideSolid(...box, label);
    const colours = census(...box, label);
    for (const c of ['#986958', '#532838', '#743644'])
      assert.ok(colours.get(c) > 0, `${label}: drain jaw colour ${c} rendered`);
    if (kind === 'seal') {
      for (const c of ['#0e1124', metal[id][5], metal[id][3], metal[id][4]])
        assert.ok(colours.get(c) > 0, `${label}: seal colour ${c} rendered`);
    }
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

// Mirrors fittings.B2/B5 in js/works/art/astra/terrain.js (not exported).
test('intake terrain: B2/B5 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('B2', [
    [504, 206, 'shroud', true],
    [1352, 8, 'winch', true],
    [1448, 8, 'mouth', true],
    [1608, 218, 'barred', false],
    [1848, 8, 'winch', true],
    [2152, 206, 'mouth', true],
    [2840, 8, 'shroud', true],
    [2904, 206, 'barred', true],
  ], [
    [536, 236, 96, 18],
    [968, 236, 96, 18],
    [1272, 236, 96, 18],
    [1336, 68, 128, 18],
    [1480, 236, 96, 18],
    [1736, 236, 128, 18],
    [2424, 236, 96, 18],
    [2872, 68, 96, 18],
  ], 8, 8, { noOverlap: true });
  assertFittings('B5', [
    [408, 266, 'shroud', true],
    [24, 458, 'winch', true],
    [408, 512, 'barred', true],
    [24, 782, 'mouth', true],
    [392, 914, 'winch', true],
    [24, 1034, 'shroud', true],
    [24, 1418, 'barred', true],
    [392, 1652, 'mouth', true],
  ], [
    [56, 460, 72, 18],
    [56, 780, 96, 18],
    [56, 820, 72, 18],
    [56, 1420, 96, 18],
    [56, 1460, 72, 18],
    [56, 1740, 72, 18],
  ], 8, 6, { noOverlap: true });
});

// Mirrors fittings.B7/B8 in js/works/art/astra/terrain.js (not exported).
test('intake terrain: B7/B8 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('B7', [
    [24, 8, 'shroud', true],
    [120, 8, 'winch', true],
    [24, 92, 'barred', false],
    [1096, 218, 'mouth', false],
    [1560, 218, 'barred', false],
    [2264, 218, 'mouth', false],
    [2360, 218, 'shroud', false],
  ], [
    [152, 8, 56, 18],
    [152, 48, 56, 18],
    [8, 68, 128, 18],
    [56, 108, 72, 18],
  ], 7, 4, { noOverlap: true });
  assertFittings('B8', [
    [600, 206, 'shroud', true],
    [1048, 188, 'winch', true],
    [1304, 170, 'mouth', true],
    [2056, 188, 'barred', true],
    [2152, 218, 'mouth', false],
  ], [
    [632, 204, 56, 18],
    [632, 244, 96, 18],
    [1672, 236, 128, 18],
    [2088, 188, 56, 18],
  ], 5, 4, { noOverlap: true });
});

// Mirrors fittings.C1/C2/C3 in js/works/art/astra/terrain.js (not exported).
test('intake terrain: C1/C2/C3 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('C1', [
    [184, 8, 'seal', false],
    [24, 92, 'shroud', false],
    [200, 92, 'barred', true],
  ], [
    [216, 8, 56, 18],
    [184, 52, 56, 18],
    [408, 236, 72, 18],
  ], 3, 3, { noOverlap: true });
  assertFittings('C2', [
    [24, 8, 'seal', true],
    [24, 92, 'shroud', true],
    [24, 266, 'barred', true],
    [392, 266, 'seal', true],
    [24, 458, 'mouth', true],
    [120, 458, 'seal', true],
  ], [
    [8, 68, 72, 18],
    [8, 328, 72, 18],
    [152, 460, 72, 18],
  ], 6, 3, { noOverlap: true });
  assertFittings('C3', [
    [24, 8, 'seal', true],
  ], [
  ], 1, 0, { noOverlap: true });
});

// Mirrors fittings.C4/C5/C6 in js/works/art/astra/terrain.js (not exported).
test('intake terrain: C4/C5/C6 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('C4', [
    [24, 8, 'shroud', true],
    [392, 8, 'winch', true],
    [24, 206, 'barred', true],
    [424, 266, 'seal', true],
    [24, 398, 'mouth', true],
    [424, 590, 'shroud', true],
    [24, 782, 'winch', true],
  ], [
    [56, 8, 56, 18],
    [376, 68, 96, 18],
    [56, 204, 56, 18],
    [408, 328, 72, 18],
    [56, 396, 56, 18],
    [56, 780, 56, 18],
  ], 7, 6, { noOverlap: true });
  assertFittings('C5', [
    [24, 8, 'seal', true],
    [408, 8, 'shroud', true],
    [584, 8, 'seal', true],
    [968, 8, 'barred', true],
    [1160, 8, 'seal', true],
    [1352, 8, 'shroud', true],
  ], [
    [440, 8, 56, 18],
    [1000, 8, 56, 18],
    [1192, 8, 56, 18],
    [8, 68, 120, 18],
    [1336, 68, 96, 18],
  ], 6, 5, { noOverlap: true });
  assertFittings('C6', [
    [24, 8, 'mouth', true],
    [200, 8, 'barred', true],
    [312, 8, 'mouth', true],
    [440, 206, 'shroud', true],
    [24, 266, 'mouth', true],
    [232, 266, 'barred', true],
    [392, 476, 'seal', true],
  ], [
    [8, 68, 72, 18],
    [8, 140, 120, 18],
    [56, 268, 120, 18],
    [264, 268, 56, 18],
    [8, 328, 72, 18],
  ], 7, 5, { noOverlap: true });
});

// Mirrors fittings.C7/C8/C9 in js/works/art/astra/terrain.js (not exported).
test('intake terrain: C7/C8/C9 fittings render inside solid tiles, never on lips or air', () => {
  assertFittings('C7', [
    [24, 8, 'seal', true],
    [120, 8, 'shroud', true],
    [392, 8, 'seal', true],
    [24, 92, 'barred', true],
    [24, 218, 'winch', true],
    [408, 266, 'seal', true],
  ], [
    [8, 68, 120, 18],
    [376, 68, 96, 18],
    [56, 220, 120, 18],
    [8, 280, 72, 18],
    [392, 328, 72, 18],
    [8, 412, 120, 18],
  ], 6, 6, { noOverlap: true });
  assertFittings('C8', [
    [24, 8, 'seal', true],
    [120, 8, 'shroud', true],
    [808, 8, 'shroud', true],
    [904, 8, 'seal', true],
    [24, 92, 'barred', false],
    [856, 92, 'barred', false],
  ], [
    [8, 68, 96, 18],
    [840, 68, 120, 18],
    [56, 108, 56, 18],
    [888, 108, 72, 18],
    [8, 268, 72, 18],
  ], 6, 5, { noOverlap: true });
  assertFittings('C9', [
    [24, 8, 'seal', true],
    [232, 8, 'mouth', false],
    [440, 8, 'seal', true],
    [24, 92, 'shroud', true],
    [24, 176, 'barred', true],
    [24, 260, 'seal', true],
    [24, 398, 'mouth', true],
    [24, 482, 'seal', true],
  ], [
    [56, 8, 56, 18],
    [8, 68, 56, 18],
    [8, 152, 56, 18],
    [8, 236, 56, 18],
    [8, 460, 56, 18],
  ], 8, 5, { noOverlap: true });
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

test('intake terrain: broken B2 wall reads air, stays unpainted, floor below gains the lip', () => {
  const before = checkTerrain('B2');
  const after = checkTerrain('B2', { breakWall: true });
  // The X wall in Bay 0 (col 4, rows 13-15) guarding the Vessel pickup.
  assert.deepEqual(after.cracked, [
    [4, 13], [4, 14], [4, 15],
  ], 'B2: cracked wall tiles');
  assert.equal(after.grid.version, after.cracked.length, 'B2: every cracked tile broken');
  assert.equal(after.exposed, before.exposed + 1, 'B2: only the floor under the wall gains an exposed top');
  for (const [c, r] of after.cracked) {
    assert.equal(after.grid.kind(c, r), 'air', `B2 broken ${c},${r}: reads air`);
    let n = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (after.at(c * TILE + x, r * TILE + y)) n++;
    assert.equal(n, 0, `B2 broken ${c},${r}: unpainted`);
  }
  const bc = after.cracked[0][0], br = Math.max(...after.cracked.map(([, r]) => r)) + 1;
  assert.ok(after.plainSolid(bc, br) && !after.paintSolid(bc, br - 1), `B2 ${bc},${br}: plain solid exposed after break`);
  for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
    assert.equal(after.at(bc * TILE + x, br * TILE + dy), LIP_B, `B2 ${bc},${br} row+${dy} x${x}`);
});

test('intake terrain: broken B5 walls read air, stay unpainted, floors below gain the lip', () => {
  const before = checkTerrain('B5');
  const after = checkTerrain('B5', { breakWall: true });
  // Five cracked clusters down the right-hand platforms, plus the col-25
  // wall (rows 115-117) over the bottom floor: 43 tiles in all.
  assert.deepEqual(after.cracked, [
    [24, 30], [25, 30], [26, 30], [27, 30], [28, 30],
    [24, 31], [25, 31], [26, 31], [27, 31], [28, 31],
    [23, 55], [24, 55], [25, 55], [26, 55], [27, 55], [28, 55],
    [23, 56], [24, 56], [25, 56], [26, 56], [27, 56], [28, 56],
    [26, 75], [27, 75], [28, 75],
    [26, 76], [27, 76], [28, 76],
    [23, 101], [24, 101], [25, 101], [26, 101], [27, 101], [28, 101],
    [23, 102], [24, 102], [25, 102], [26, 102], [27, 102], [28, 102],
    [25, 115], [25, 116], [25, 117],
  ], 'B5: cracked wall tiles');
  assert.equal(after.grid.version, after.cracked.length, 'B5: every cracked tile broken');
  // Each cluster's bottom row sits directly on a plain '#' floor, so breaking
  // exposes exactly those floor tops (5 + 6 + 3 + 6 columns, plus the col-25
  // wall's single floor tile) and nothing else.
  assert.equal(after.exposed, before.exposed + 21, 'B5: only the floors under the walls gain exposed tops');
  for (const [c, r] of after.cracked) {
    assert.equal(after.grid.kind(c, r), 'air', `B5 broken ${c},${r}: reads air`);
    let n = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (after.at(c * TILE + x, r * TILE + y)) n++;
    assert.equal(n, 0, `B5 broken ${c},${r}: unpainted`);
  }
  // Every plain floor tile directly below a broken cracked tile (21 tiles)
  // is now an exposed top and must carry the two #ffdda1 lip rows.
  let floors = 0;
  for (const [c, r] of after.cracked) {
    if (!after.plainSolid(c, r + 1)) continue;
    floors++;
    assert.ok(!after.paintSolid(c, (r + 1) - 1), `B5 ${c},${r + 1}: plain solid exposed after break`);
    for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
      assert.equal(after.at(c * TILE + x, (r + 1) * TILE + dy), LIP_B, `B5 ${c},${r + 1} row+${dy} x${x}`);
  }
  assert.equal(floors, 21, 'B5: 21 floor tiles sit directly below broken cracked tiles');
});

test('intake terrain: broken B8 wall reads air, stays unpainted, floor below gains the lip', () => {
  const before = checkTerrain('B8');
  const after = checkTerrain('B8', { breakWall: true });
  // The X wall in Cell 4 (col 141, rows 13-15) guarding the Vessel pickup
  // ('o' at col 139, row 15, on the row-16 floor to its left).
  assert.deepEqual(after.cracked, [
    [141, 13], [141, 14], [141, 15],
  ], 'B8: cracked wall tiles');
  assert.equal(after.grid.version, after.cracked.length, 'B8: every cracked tile broken');
  assert.equal(after.exposed, before.exposed + 1, 'B8: only the floor under the wall gains an exposed top');
  for (const [c, r] of after.cracked) {
    assert.equal(after.grid.kind(c, r), 'air', `B8 broken ${c},${r}: reads air`);
    let n = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (after.at(c * TILE + x, r * TILE + y)) n++;
    assert.equal(n, 0, `B8 broken ${c},${r}: unpainted`);
  }
  const bc = after.cracked[0][0], br = Math.max(...after.cracked.map(([, r]) => r)) + 1;
  assert.ok(after.plainSolid(bc, br) && !after.paintSolid(bc, br - 1), `B8 ${bc},${br}: plain solid exposed after break`);
  for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
    assert.equal(after.at(bc * TILE + x, br * TILE + dy), LIP_B, `B8 ${bc},${br} row+${dy} x${x}`);
});

test('intake terrain: broken C4 wall reads air, stays unpainted, floor below gains the lip', () => {
  const before = checkTerrain('C4');
  const after = checkTerrain('C4', { breakWall: true });
  // The X wall (col 4, rows 63-64) over the bottom floor, guarding the
  // Vessel pickup at the foot of Hanging Rail.
  assert.deepEqual(after.cracked, [
    [4, 63], [4, 64],
  ], 'C4: cracked wall tiles');
  assert.equal(after.grid.version, after.cracked.length, 'C4: every cracked tile broken');
  assert.equal(after.exposed, before.exposed + 1, 'C4: only the floor under the wall gains an exposed top');
  for (const [c, r] of after.cracked) {
    assert.equal(after.grid.kind(c, r), 'air', `C4 broken ${c},${r}: reads air`);
    let n = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (after.at(c * TILE + x, r * TILE + y)) n++;
    assert.equal(n, 0, `C4 broken ${c},${r}: unpainted`);
  }
  const bc = after.cracked[0][0], br = Math.max(...after.cracked.map(([, r]) => r)) + 1;
  assert.ok(after.plainSolid(bc, br) && !after.paintSolid(bc, br - 1), `C4 ${bc},${br}: plain solid exposed after break`);
  for (let dy = 0; dy < 2; dy++) for (let x = 0; x < TILE; x++)
    assert.equal(after.at(bc * TILE + x, br * TILE + dy), LIP_C, `C4 ${bc},${br} row+${dy} x${x}`);
});
