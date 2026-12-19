// Row 189 / R-ART-ACTORS-2 / R-DEVX-25: live-drawn actor parts follow their live geometry frame
// by frame. Owner decision (2026-12-17): attached body parts and weapons ARE body combat shapes
// (Flayer tail, Piston rod — also an attack shape while it visibly strikes — and Oculist ring +
// lens), while long ceiling tethers are drawn live but are NOT hittable (Carrier cable, Hanged
// chain, Spindle rigging, Counterweight tendons, Registrar/Clerk chains: part.hurt === false,
// part.attack === false, no live hurt/attack shapes; their ops stay for drawing and geometry).
// Pure FX and separate hazards stay out. Live shapes are exact boxes of the drawn pixels
// (0% transparent per rect, compact opaque runs) and the drawing hook paints the ops at the same
// world coords — checked pixel-for-pixel for every live part, the Piston rod included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast } from '../../tools/works/art/cast.mjs';
import { PixelCanvas } from '../../tools/works/art/pixel-canvas.mjs';
import {
  hurtBoxes, attackBoxes, liveBoxesFor, shapeParts, sheetAttackBoxes,
} from '../../js/entities/hitboxes.js';
import {
  livePartsOf, liveShapeRects, oculistLive, flayerTailParts, carrierCableParts,
  spindleWebParts, pistonRodParts, hangedChainParts, counterweightTendonParts,
  registrarChainParts, clerkChainParts, setLiveWorkProbe,
} from '../../js/entities/live-parts.js';
import { ENV_OPTS } from '../../js/env/env.js';
import { init as initB3, drawBoss as b3DrawBoss } from '../../js/works/b3/b3.js';
import { worksLook } from '../../js/works/view/look.js';

const cast = await loadCast();
initB3();

const keyRect = r => `${r.x},${r.y},${r.w},${r.h}`;
const rectSet = rects => new Set(rects.map(keyRect));

// Rasterise the ops of selected parts into an exact pixel set {x,y} and compare with rects.
function opsPixels(parts, re) {
  const set = new Set();
  for (const part of parts) {
    if (re && !re(part)) continue;
    for (const op of part.ops) for (let y = op.y; y < op.y + op.h; y++) for (let x = op.x; x < op.x + op.w; x++) set.add(`${x},${y}`);
  }
  return set;
}
function rectPixels(rects) {
  const set = new Set();
  for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set.add(`${x},${y}`);
  return set;
}
function opsBounds(parts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const part of parts) for (const op of part.ops) {
    minX = Math.min(minX, op.x); minY = Math.min(minY, op.y);
    maxX = Math.max(maxX, op.x + op.w); maxY = Math.max(maxY, op.y + op.h);
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}
// A ceiling tether is never a combat shape: flags false and both shape roles empty, while its
// ops still draw real pixels for the hooks and geometry checks.
function assertTetherNoShapes(label, parts) {
  assert.ok(parts.length > 0, `${label}: draws tether ops`);
  for (const p of parts) {
    assert.equal(p.hurt, false, `${label}: tether part ${p.id} is not a hurt shape`);
    assert.equal(p.attack, false, `${label}: tether part ${p.id} is not an attack shape`);
  }
  assert.deepEqual(liveShapeRects(parts, 'hurt'), [], `${label}: no live hurt shape`);
  assert.deepEqual(liveShapeRects(parts, 'attack'), [], `${label}: no live attack shape`);
  assert.ok(opsPixels(parts).size > 0, `${label}: ops still hold the drawn pixels`);
}
function assertExactLiveShape(label, parts, role) {
  const rects = liveShapeRects(parts, role);
  const want = opsPixels(parts, p => role === 'hurt' ? p.hurt : p.attack);
  assert.ok(want.size > 0, `${label}: live ${role} part has drawn pixels`);
  assert.ok(rects.length > 0 && rects.length <= 1024, `${label}: bounded live ${role} rects (${rects.length})`);
  const got = new Set();
  for (const r of rects) {
    assert.ok([r.x, r.y, r.w, r.h].every(Number.isInteger) && r.w > 0 && r.h > 0, `${label}: integer positive live rect ${JSON.stringify(r)}`);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const k = `${x},${y}`;
      assert.ok(!got.has(k), `${label}: live rects do not overlap at ${k}`);
      got.add(k);
      assert.ok(want.has(k), `${label}: live rect ${JSON.stringify(r)} has no transparent cell (${k})`);
    }
  }
  assert.equal(got.size, want.size, `${label}: live ${role} shapes cover every drawn pixel of the part`);
  for (const k of want) assert.ok(got.has(k), `${label}: live ${role} shapes cover drawn pixel ${k}`);
  return rects;
}

const LEVEL = { isSolidAt: (x, y) => y <= 20 };
const worldAt = (t = 0.4, level = LEVEL) => ({ t, level, player: null });

const TETHER = new Set(['wk_carrier', 'wk_hanged', 'wk_spindle']);
const ALL_CASES = [
  {
    id: 'wk_flayer', kind: 'wk_flayer', state: 'lunge',
    make: () => ({ kind: 'wk_flayer', x: 300, y: 300, w: 10, h: 10, dir: 1, state: 'lunge', animT: 0.3, vx: 60, vy: -20, hurtT: 0, stunT: 0 }),
    mutate: e => { e.animT = 0.9; e.vx = -40; },
  },
  {
    id: 'wk_carrier', kind: 'wk_carrier', state: 'idle',
    make: () => ({ kind: 'wk_carrier', x: 300, y: 300, w: 10, h: 10, dir: 1, state: 'idle', animT: 0.2, hurtT: 0, stunT: 0 }),
    mutate: (e, w) => { w.level = { isSolidAt: (x, y) => y <= 120 }; },
  },
  {
    id: 'wk_hanged', kind: 'wk_hanged', state: 'idle',
    make: () => ({ kind: 'wk_hanged', x: 300, y: 300, w: 14, h: 16, dir: 1, state: 'idle', animT: 0.2, hurtT: 0, stunT: 0 }),
    mutate: e => { e.y = 240; },
  },
  {
    id: 'wk_spindle', kind: 'wk_spindle', state: 'watch',
    make: () => ({ kind: 'wk_spindle', x: 300, y: 300, w: 24, h: 32, dir: 1, state: 'watch', animT: 0.3, vx: 30, hurtT: 0, stunT: 0 }),
    mutate: e => { e.animT = 0.9; e.state = 'aim'; e.vx = -50; },
  },
  {
    id: 'wk_oculist', kind: 'wk_oculist', state: 'hover',
    make: () => ({ kind: 'wk_oculist', x: 300, y: 300, w: 28, h: 28, dir: 1, state: 'hover', bank: 0, animT: 0.1, stateT: 0.1, hot: false, hurtT: 0, stunT: 0 }),
    mutate: (e, w) => { e.state = 'recover'; e.stateT = 0.2; w.t = 1.7; },
  },
];
const CASES = ALL_CASES.filter(c => !TETHER.has(c.id));

// A world pixel of a live part, as a 1x1 rect, is inside some rect of the list.
const pixelHit = (rects, x, y) => rects.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
// Every drawn tether pixel above the creature's drawn body (the attachment point overlaps the
// sheet body) must be outside every hurt rect: owner decision 2026-12-17, tethers are not body. If a
// tether were a hurt shape, the hurt rects would reach the ceiling and no tether pixel would be left
// above them, so `checked > 0` fails too.
function assertTetherUnhittable(label, parts, rects) {
  assert.ok(rects.length > 0, `${label}: the creature itself stays hittable`);
  const aboveY = Math.min(...rects.map(r => r.y));
  let checked = 0;
  for (const part of parts) for (const op of part.ops) {
    for (let y = op.y; y < op.y + (op.h || 1); y++) for (let x = op.x; x < op.x + (op.w || 1); x++) {
      if (y >= aboveY) continue;
      checked++;
      assert.ok(!pixelHit(rects, x, y), `${label}: tether pixel ${x},${y} is not hittable`);
    }
  }
  assert.ok(checked > 0, `${label}: checked some tether pixels`);
}

test('ceiling tethers (Carrier cable, Hanged chain, Spindle silk) are drawn live but never hittable', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    for (const c of ALL_CASES.filter(c => TETHER.has(c.id))) {
      const e = c.make();
      const world = worldAt();
      const parts = livePartsOf(c.kind, e, world, { still: false, reduceFlashes: false });
      assert.ok(parts && parts.length, `${c.id}: draws a live tether`);
      assert.deepEqual(liveBoxesFor(e, world, 'hurt'), [], `${c.id}: no live hurt shape`);
      assertTetherUnhittable(c.id, parts, hurtBoxes(e, world));
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('live-drawn physical parts: exact opaque-only shapes, covering every drawn pixel, and following the live frame', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    for (const c of CASES) {
      const e = c.make();
      const world = worldAt();
      const beforeParts = livePartsOf(c.kind, e, world, { still: false, reduceFlashes: false });
      assert.ok(beforeParts && beforeParts.length, `${c.id}: has live physical parts`);
      assert.ok(beforeParts.every(p => p.hurt && !p.fx), `${c.id}: every live physical part is a hurt shape`);
      const before = assertExactLiveShape(`${c.id} before`, beforeParts, 'hurt');
      assert.equal(liveBoxesFor(e, world, 'hurt').length, liveShapeRects(beforeParts, 'hurt').length, `${c.id}: hitbox plumbing uses the live hurt shapes`);
      const hurtKeys = rectSet(hurtBoxes(e, world));
      for (const r of before) assert.ok(hurtKeys.has(keyRect(r)), `${c.id}: hurtBoxes includes live rect ${keyRect(r)}`);
      assert.equal(liveBoxesFor(e, world, 'attack').length, 0, `${c.id}: no live attack shape (contact unchanged)`);
      // Animate/retune the live geometry: the shape must follow, not stay frozen at one frame.
      c.mutate(e, world);
      const afterParts = livePartsOf(c.kind, e, world, { still: false, reduceFlashes: false });
      assertExactLiveShape(`${c.id} after`, afterParts, 'hurt');
      assert.notEqual(JSON.stringify(liveShapeRects(afterParts, 'hurt')), JSON.stringify(before), `${c.id}: live shape follows the live geometry`);
      assert.notEqual(JSON.stringify(liveBoxesFor(e, world, 'hurt')), JSON.stringify(before));
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('piston rod: drawn retracting weapon is a hurt and attack shape only while it is out; contact change is pinned', () => {
  const base = { kind: 'wk_piston', x: 300, y: 300, w: 16, h: 12, dir: 1, state: 'patrol', animT: 0.1, hurtT: 0, stunT: 0, grounded: true, vx: 0, vy: 0, sm: null, smT: 0, rodLen: 0, jet: null };
  const world = worldAt();
  // The rod is not drawn (and adds no shape) outside the retracting punch.
  assert.deepEqual(livePartsOf('wk_piston', { ...base, state: 'charge' }, world, {}), []);
  assert.deepEqual(livePartsOf('wk_piston', { ...base, sm: 'up', smT: 0.1, rodLen: 40 }, world, {}), []);
  assert.equal(liveBoxesFor({ ...base, state: 'charge' }, world, 'attack').length, 0, 'no live rod attack shape outside upRec');
  assert.ok(attackBoxes({ ...base, state: 'charge' }, world).length > 0, 'the body sheet attack shape still exists in charge');
  // Retracting: drawn shaft + ram head, exact hurt + attack rectangles, length follows rodLen/smT.
  const up = { ...base, state: 'up', sm: 'upRec', smT: 0.22, rodLen: 40, jet: { dead: true } };
  const parts = livePartsOf('wk_piston', up, world, {});
  const hurt = assertExactLiveShape('piston rod hurt', parts, 'hurt');
  const atk = assertExactLiveShape('piston rod attack', parts, 'attack');
  assert.deepEqual(atk, hurt, 'the visible rod is both hurt and contact attack shape');
  assert.ok(atk.some(r => r.h > 20 && r.w <= 13), 'the rod shape extends far above the body');
  for (const r of atk) assert.ok(rectSet(hurtBoxes(up, world)).has(keyRect(r)), 'piston rod contact rect is inside hurtBoxes');
  assert.ok(rectSet(attackBoxes(up, world)).has(keyRect(atk[0])), 'piston rod contact rect is in attackBoxes');
  // Pin the rod's world geometry so a shifted/shaped rod is caught: len 36 here at smT 0.22,
  // centred on x 302 (body x 308 - dir 6), head 13 px wide from x 296, shaft bottom at y 281.
  const bx0 = Math.min(...atk.map(r => r.x)), bx1 = Math.max(...atk.map(r => r.x + r.w));
  const by0 = Math.min(...atk.map(r => r.y)), by1 = Math.max(...atk.map(r => r.y + r.h));
  assert.deepEqual({ x0: bx0, x1: bx1, y0: by0, y1: by1 }, { x0: 296, x1: 309, y0: 240, y1: 281 }, 'piston rod drawn/contact geometry matches the body anchor and retract fraction');
  // Sheet attack boxes still exist for the body in the same state (up), plus the live rod.
  assert.ok(sheetAttackBoxes('wk_piston', 'up', 1).length > 0);
  const shorter = { ...up, smT: 0.3, rodLen: 40 };
  const shortParts = livePartsOf('wk_piston', shorter, world, {});
  assert.ok(liveShapeRects(shortParts, 'hurt').length > 0, 'short rod is drawn while retracting');
  const shortMaxY = Math.min(...liveShapeRects(shortParts, 'hurt').map(r => r.y));
  const fullMaxY = Math.min(...hurt.map(r => r.y));
  assert.ok(shortMaxY > fullMaxY, 'shorter rod reaches less far upward');
  // After the retract timer the rod is gone.
  assert.deepEqual(pistonRodParts({ ...up, smT: 0.55, jet: null }, {}), []);
});

test('oculist: ring and lens are hurt shapes; the lens flare cross, vents, steam and trails stay FX', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const e = { kind: 'wk_oculist', x: 300, y: 300, w: 28, h: 28, dir: 1, state: 'pulseWind', bank: 0, stateT: 0.3, animT: 0.1, hot: false, hurtT: 0, stunT: 0 };
    const world = worldAt(0.4);
    const parts = livePartsOf('wk_oculist', e, world, { still: false, reduceFlashes: false });
    const ids = parts.map(p => p.id);
    assert.ok(ids.includes('oculist-ring') && ids.includes('oculist-lens') && ids.includes('oculist-lens-flare'));
    const fx = parts.find(p => p.id === 'oculist-lens-flare');
    assert.ok(fx.fx && !fx.hurt && !fx.attack, 'flare cross is classified FX');
    const hurtPixels = opsPixels(parts, p => p.hurt);
    const flarePixels = opsPixels([fx]);
    let flareOnly = 0;
    for (const k of flarePixels) if (!hurtPixels.has(k)) flareOnly++;
    assert.ok(flareOnly > 10, 'flare cross extends past the hurt lens disc (excluded from shapes)');
    for (const k of flarePixels) {
      const [x, y] = k.split(',').map(Number);
      // no hurt shape covers a flare-only tip beyond the lens disc
      if (!hurtPixels.has(k)) {
        assert.ok(!rectSet(liveShapeRects(parts, 'hurt')).has(`${x},${y}`), 'flare tip is outside hurt shapes');
      }
    }
    assertExactLiveShape('oculist pulseWind hurt', parts, 'hurt');
    assert.equal(liveBoxesFor(e, world, 'attack').length, 0);
    // The lens follows the pose (hover disc vs recover cooling rings) and the ring rotates with time.
    const live = oculistLive(e, world, { still: false, reduceFlashes: false });
    const hover = { ...e, state: 'hover' };
    const hoverLive = oculistLive(hover, world, { still: false, reduceFlashes: false });
    assert.notEqual(JSON.stringify(liveShapeRects(hoverLive.ringParts.concat(hoverLive.lensParts), 'hurt')), JSON.stringify(liveShapeRects(parts, 'hurt')));
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('the other live physical parts follow their live geometry (direct geometry checks)', () => {
  const saved = ENV_OPTS.reduceMotion;
  try {
    ENV_OPTS.reduceMotion = false;
    // Flayer tail: sways with animT and trails opposite velocity; hurt only.
    const tailA = flayerTailParts({ x: 100, y: 100, w: 10, h: 10, vx: 50, vy: 0, animT: 0.2 });
    const tailB = flayerTailParts({ x: 100, y: 100, w: 10, h: 10, vx: 50, vy: 0, animT: 0.6 });
    assert.notDeepEqual(liveShapeRects(tailA, 'hurt'), liveShapeRects(tailB, 'hurt'));
    assert.equal(liveShapeRects(tailA, 'attack').length, 0, 'tail is not an attack shape');
    // Carrier cable: probes to the ceiling tile; longer in a taller shaft; never a hit shape.
    const short = carrierCableParts({ isSolidAt: (x, y) => y <= 150 }, 100, 260);
    const tall = carrierCableParts({ isSolidAt: (x, y) => y <= 20 }, 100, 260);
    assertTetherNoShapes('carrier cable short', short);
    assertTetherNoShapes('carrier cable tall', tall);
    assert.notDeepEqual([...opsPixels(short)], [...opsPixels(tall)]);
    assert.ok(opsBounds(tall).minY < opsBounds(short).minY, 'taller shaft draws a longer cable');
    // Spindle rigging: follows animT/vx and Reduce Motion; never a hit shape.
    const sp = { x: 100, y: 100, w: 24, h: 32, vx: 40, animT: 0.2 };
    const webA = spindleWebParts(sp, { level: { isSolidAt: (x, y) => y <= 20 } }, 'watch', false);
    const webB = spindleWebParts({ ...sp, animT: 0.8, vx: -40 }, { level: { isSolidAt: (x, y) => y <= 20 } }, 'aim', false);
    assertTetherNoShapes('spindle web A', webA);
    assertTetherNoShapes('spindle web B', webB);
    assert.notDeepEqual([...opsPixels(webA)], [...opsPixels(webB)]);
    // Hanged chain: lengthens as the sack drops; never a hit shape.
    const world = { level: { isSolidAt: (x, y) => y <= 20 } };
    const dropA = hangedChainParts({ x: 100, y: 80, w: 14, h: 16 }, world);
    const dropB = hangedChainParts({ x: 100, y: 140, w: 14, h: 16 }, world);
    assertTetherNoShapes('hanged chain drop A', dropA);
    assertTetherNoShapes('hanged chain drop B', dropB);
    assert.ok(opsBounds(dropB).h > opsBounds(dropA).h, 'lower sack draws a longer chain');
  } finally { ENV_OPTS.reduceMotion = saved; }
});

test('boss live tethers: counterweight tendons and Registrar/Clerk chains follow the boss but are never hittable', () => {
  const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
  const cw = { state: 'rest', home: { x: 100, y: 60 }, bx: 100, by: 90, wx: 164, wy: 124, phase: 1, t: 0.2, flash: 0, hot: false, open: false };
  const body = counterweightTendonParts(cw, 'body');
  const weight = counterweightTendonParts(cw, 'weight');
  assertTetherNoShapes('cw body tendon', body);
  assertTetherNoShapes('cw weight tendon', weight);
  assert.notDeepEqual([...opsPixels(counterweightTendonParts({ ...cw, bx: 130 }, 'body'))], [...opsPixels(body)]);
  assert.deepEqual(counterweightTendonParts({ ...cw, state: 'dead' }, 'body'), [], 'no tendon ops when dead/not drawn');
  // Tethers are not body (owner decision 2026-12-17): the hitbox plumbing never includes them.
  const eBody = { kind: 'cw_body', x: 90, y: 90, w: 20, h: 20, boss: cw };
  const eWeight = { kind: 'cw_weight', x: 90, y: 90, w: 20, h: 20, boss: cw };
  assert.deepEqual(liveBoxesFor(eBody, worldAt(), 'hurt'), []);
  assert.deepEqual(liveBoxesFor(eWeight, worldAt(), 'hurt'), []);
  assertTetherUnhittable('cw body tendon', body, hurtBoxes(eBody, worldAt()));
  assertTetherUnhittable('cw weight tendon', weight, hurtBoxes(eWeight, worldAt()));

  // Registrar and Clerk chains follow the pose and ceiling, excluding FX/close-up hazards.
  const regSt = { name: 'registrar', A, cx: 200, cy: 110, ceilY: 24, phase: 1, state: 'rest', active: true, t: 0.2, flash: 0, open: false, levels: [], windowDmg: 0 };
  const reg = registrarChainParts(regSt, 0.3);
  assertTetherNoShapes('registrar chains', reg);
  assert.notDeepEqual([...opsPixels(registrarChainParts({ ...regSt, cx: 240 }, 0.3))], [...opsPixels(reg)]);
  assert.deepEqual(registrarChainParts({ ...regSt, state: 'dead' }, 0.3), [], 'no chains when fallen');
  const eReg = { kind: 'reg_core', x: 188, y: 98, w: 24, h: 24, boss: regSt };
  assert.deepEqual(liveBoxesFor(eReg, worldAt(0.3), 'hurt'), []);
  assertTetherUnhittable('registrar chains', reg, hurtBoxes(eReg, worldAt(0.3)));
  const clkSt = { name: 'clerk', A, cx: 200, cy: 110, ceilY: 24, phase: 1, state: 'rest', active: true, t: 0.2, flash: 0, open: false, windowDmg: 0 };
  const clk = clerkChainParts(clkSt, 0.3);
  assertTetherNoShapes('clerk chains', clk);
  assert.notDeepEqual([...opsPixels(clerkChainParts({ ...clkSt, cx: 260 }, 0.3))], [...opsPixels(clk)]);
  assert.deepEqual(clerkChainParts({ ...clkSt, state: 'dead' }, 0.3), [], 'no chains when dead');
  const eClk = { kind: 'reg_core', x: 188, y: 98, w: 24, h: 24, boss: clkSt };
  assert.deepEqual(liveBoxesFor(eClk, worldAt(0.3), 'hurt'), []);
  assertTetherUnhittable('clerk chains', clk, hurtBoxes(eClk, worldAt(0.3)));
});

// ---- every live part, every drawn pixel: hooks vs shapes (row 213 / R-GAMEPLAY-12) ------------
const CANVAS_W = 720, CANVAS_H = 640;
const pxKey = (x, y) => `${x},${y}`;
const opPixelSet = (parts, filter) => {
  const set = new Set();
  for (const part of parts) if (!filter || filter(part)) for (const op of part.ops)
    for (let y = op.y; y < op.y + op.h; y++) for (let x = op.x; x < op.x + op.w; x++) set.add(pxKey(x, y));
  return set;
};
const rectPixelSet = rects => {
  const set = new Set();
  for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set.add(pxKey(x, y));
  return set;
};
const renderHook = (hook, args) => {
  const cv = new PixelCanvas(CANVAS_W, CANVAS_H);
  const g = cv.getContext('2d');
  hook(g, ...args);
  const img = g.getImageData(0, 0, CANVAS_W, CANVAS_H);
  return { data: img.data, alpha: (x, y) => img.data[(y * CANVAS_W + x) * 4 + 3] };
};
// Every pixel of every live part must be painted opaque by the hook, every drawn pixel of a
// shaped part covered by its live rects, and every live rect pixel opaque and inside the part
// (no transparent cell, no rect over space the part did not draw).
function checkDrawnLive(label, rendered, parts, e, world, shaped = true) {
  for (const part of parts) for (const op of part.ops) {
    assert.ok(op.x >= 0 && op.y >= 0 && op.x + op.w <= CANVAS_W && op.y + op.h <= CANVAS_H, `${label}: ${part.id} op inside the probe canvas`);
    for (let y = op.y; y < op.y + op.h; y++) for (let x = op.x; x < op.x + op.w; x++) {
      assert.ok(rendered.alpha(x, y) > 0, `${label}: ${part.id} drawn pixel ${x},${y} is painted opaque by the drawing hook`);
    }
  }
  if (!shaped) {
    // Tethers are drawn live but never combat shapes (owner decision 2026-12-17).
    assert.deepEqual(liveBoxesFor(e, world, 'hurt'), [], `${label}: no live hurt rect for a tether`);
    assert.deepEqual(liveBoxesFor(e, world, 'attack'), [], `${label}: no live attack rect for a tether`);
    return;
  }
  const allShape = new Set();
  for (const role of ['hurt', 'attack']) {
    const rects = liveBoxesFor(e, world, role);
    const want = opPixelSet(parts, p => role === 'hurt' ? p.hurt : p.attack);
    const got = rectPixelSet(rects);
    assert.equal(rects.length > 0, want.size > 0, `${label}: live ${role} rects exist exactly when a ${role} part is drawn`);
    for (const k of want) assert.ok(got.has(k), `${label}: live ${role} shapes cover drawn pixel ${k}`);
    for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const k = pxKey(x, y);
      assert.ok(want.has(k), `${label}: live ${role} rect {${r.x},${r.y},${r.w},${r.h}} pixel ${k} is outside the drawn ${role} part`);
      assert.ok(rendered.alpha(x, y) > 0, `${label}: live ${role} rect {${r.x},${r.y},${r.w},${r.h}} covers transparent canvas pixel ${k}`);
    }
    for (const k of got) allShape.add(k);
  }
  // FX parts (the Oculist flare cross): pixels past the shaped parts stay outside every shape.
  const shapedPx = new Set([...opPixelSet(parts, p => p.hurt), ...opPixelSet(parts, p => p.attack)]);
  for (const part of parts) if (!part.hurt && !part.attack) for (const op of part.ops)
    for (let y = op.y; y < op.y + op.h; y++) for (let x = op.x; x < op.x + op.w; x++) {
      const k = pxKey(x, y);
      if (!shapedPx.has(k)) assert.ok(!allShape.has(k), `${label}: FX pixel ${k} of ${part.id} is not inside any live shape`);
    }
}

test('every live part including the Piston rod is painted pixel-for-pixel by its drawing hook and matches its shapes (row 213 / R-GAMEPLAY-12)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const world = worldAt();
    // The real screen path for foe kinds (art hook + smart2 FX, which draws the Piston rod).
    worksLook({ works: { roomId: 'A2', boss: null }, effects: { ghosts: [] } });
    const screenFoe = (kind) => {
      const def = cast.enemy.enemyKindDef(kind);
      return def && def.render ? def.render : cast.FOES[kind];
    };
    const flayer = { kind: 'wk_flayer', x: 300, y: 300, w: 10, h: 10, dir: 1, state: 'lunge', animT: 0.3, vx: 60, vy: -20, hurtT: 0, stunT: 0 };
    checkDrawnLive('flayer tail', renderHook(screenFoe('wk_flayer'), [flayer, world]), livePartsOf('wk_flayer', flayer, world, {}), flayer, world);
    const carrier = { kind: 'wk_carrier', x: 300, y: 300, w: 10, h: 10, dir: 1, state: 'idle', animT: 0.2, hurtT: 0, stunT: 0 };
    checkDrawnLive('carrier cable', renderHook(screenFoe('wk_carrier'), [carrier, world]), livePartsOf('wk_carrier', carrier, world, {}), carrier, world, false);
    const spindle = { kind: 'wk_spindle', x: 300, y: 300, w: 24, h: 32, dir: 1, state: 'watch', animT: 0.3, vx: 30, hurtT: 0, stunT: 0 };
    checkDrawnLive('spindle web', renderHook(cast.FOES.wk_spindle, [spindle, world, world.t, { deadT: 0, bornT: Infinity }]), livePartsOf('wk_spindle', spindle, world, {}), spindle, world, false);
    const hanged = { kind: 'wk_hanged', x: 300, y: 300, w: 14, h: 16, dir: 1, state: 'idle', animT: 0.2, hurtT: 0, stunT: 0 };
    checkDrawnLive('hanged chain', renderHook(cast.FOES.wk_hanged, [hanged, world, world.t, { deadT: 0, bornT: Infinity }]), livePartsOf('wk_hanged', hanged, world, {}), hanged, world, false);
    for (const [label, over] of [
      ['oculist hover', { state: 'hover' }],
      ['oculist warn', { state: 'warn', stateT: 0.2 }],
      ['oculist pulseWind', { state: 'pulseWind', stateT: 0.2 }],
      ['oculist recover', { state: 'recover', stateT: 0.2 }],
    ]) {
      const oc = { kind: 'wk_oculist', x: 300, y: 300, w: 28, h: 28, dir: 1, bank: 0.4, animT: 0.1, stateT: 0.1, hot: false, hurtT: 0, stunT: 0, ...over };
      checkDrawnLive(label, renderHook(cast.FOES.wk_oculist, [oc, world, world.t]), livePartsOf('wk_oculist', oc, world, {}), oc, world);
    }
    // The Piston rod is drawn by smart2's pistonFx, not the actor sheet hook: the real screen
    // render paints it, and every drawn rod pixel is both hurt and contact-attack shape.
    for (const [label, over] of [
      ['piston rod upRec 40 dead', { smT: 0.22, rodLen: 40, jet: { dead: true } }],
      ['piston rod upRec 68 live', { smT: 0.2, rodLen: 68, jet: null }],
      ['piston rod upRec 12 fade', { smT: 0.38, rodLen: 40, jet: { dead: true } }],
    ]) {
      const up = { kind: 'wk_piston', x: 300, y: 300, w: 16, h: 12, dir: 1, state: 'up', sm: 'upRec', grounded: true, vx: 0, vy: 0, animT: 0.1, hurtT: 0, stunT: 0, ...over };
      checkDrawnLive(label, renderHook(screenFoe('wk_piston'), [up, world]), livePartsOf('wk_piston', up, world, {}), up, world);
    }
    // Boss chains / tendons via their real draw hooks.
    const A = { floorY: 460, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    const regSt = { name: 'registrar', A, cx: 320, cy: 150, ceilY: 24, phase: 1, state: 'rest', active: true, t: 0.2, flash: 0, open: false, levels: [], windowDmg: 0 };
    const eReg = { kind: 'reg_core', x: 308, y: 138, w: 24, h: 24, boss: regSt };
    const regWorld = worldAt(0.3);
    checkDrawnLive('registrar chains', renderHook(cast.BOSSES.registrar, [regWorld, regSt, 0.3]), livePartsOf('reg_core', eReg, regWorld, {}), eReg, regWorld, false);
    const clkSt = { name: 'clerk', A, cx: 320, cy: 150, ceilY: 24, phase: 1, state: 'rest', active: true, t: 0.2, flash: 0, open: false, windowDmg: 0 };
    const eClk = { kind: 'reg_core', x: 308, y: 138, w: 24, h: 24, boss: clkSt };
    checkDrawnLive('clerk chains', renderHook(cast.BOSSES.clerk, [regWorld, clkSt, 0.3]), livePartsOf('reg_core', eClk, regWorld, {}), eClk, regWorld, false);
    const cwSt = { state: 'rest', home: { x: 300, y: 80 }, bx: 320, by: 150, wx: 390, wy: 190, phase: 1, t: 0.2, flash: 0, hot: false, open: false, A, locked: false, target: 300, sweepDir: 1 };
    const cwWorld = worldAt(0.2);
    const cwRender = renderHook((g, w, st, t) => b3DrawBoss(g, w, st, t), [cwWorld, cwSt, 0.2]);
    const eCwBody = { kind: 'cw_body', x: 310, y: 140, w: 20, h: 20, boss: cwSt };
    const eCwWeight = { kind: 'cw_weight', x: 310, y: 140, w: 20, h: 20, boss: cwSt };
    checkDrawnLive('counterweight body tendon', cwRender, livePartsOf('cw_body', eCwBody, cwWorld, {}), eCwBody, cwWorld, false);
    checkDrawnLive('counterweight weight tendon', cwRender, livePartsOf('cw_weight', eCwWeight, cwWorld, {}), eCwWeight, cwWorld, false);
    worksLook(null);
  } finally {
    worksLook(null);
    Object.assign(ENV_OPTS, saved);
  }
});

test('live-part shape and op production work per query stays bounded (R-ANIM-18 deterministic cost)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  const keys = ['boxes', 'shapeCells', 'shapeOps', 'shapeFill', 'shapeRows'];
  const probe = Object.fromEntries(keys.map(k => [k, 0]));
  const cost = () => keys.reduce((a, k) => a + probe[k], 0);
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const world = worldAt();
    const e = { kind: 'wk_oculist', x: 300, y: 300, w: 28, h: 28, dir: 1, state: 'hover', bank: 0, animT: 0.1, stateT: 0.1, hot: false, hurtT: 0, stunT: 0 };
    // Warm once, then count the deterministic geometry + shape-raster work of 200 cache-miss
    // queries for the heaviest live part (rotating ring + lens), with world.t changing each query.
    hurtBoxes(e, world);
    setLiveWorkProbe(probe);
    const start = Object.fromEntries(keys.map(k => [k, probe[k]]));
    for (let i = 0; i < 200; i++) { world.t = 0.1 + i * 0.003; hurtBoxes(e, world); }
    const per = Object.fromEntries(keys.map(k => [k, (probe[k] - start[k]) / 200]));
    setLiveWorkProbe(null);
    const total = cost() / 200;
    // Measured baseline per query (200 queries, load-independent): boxes ~531, shapeCells ~3661,
    // shapeOps ~219, shapeFill ~3285, shapeRows ~52, total ~7749. Each bound is ~1.5-1.8x the
    // baseline so a real 10x repeated geometry or raster path fails deterministically (e.g.
    // repeating oculistRingParts 10x gives boxes ~5300 and total ~12500), while host CPU load
    // cannot move an operation count.
    assert.ok(total > 0, `work probe observed geometry/shape work (${total.toFixed(1)})`);
    assert.ok(per.boxes <= 900, `oculist live hurtBoxes geometry boxes ${per.boxes.toFixed(1)}/query (max 900)`);
    assert.ok(per.shapeCells <= 5500, `oculist live hurtBoxes raster cells ${per.shapeCells.toFixed(1)}/query (max 5500)`);
    assert.ok(per.shapeOps <= 450, `oculist live hurtBoxes raster ops ${per.shapeOps.toFixed(1)}/query (max 450)`);
    assert.ok(per.shapeFill <= 5000, `oculist live hurtBoxes raster fill ${per.shapeFill.toFixed(1)}/query (max 5000)`);
    assert.ok(per.shapeRows <= 90, `oculist live hurtBoxes raster rows ${per.shapeRows.toFixed(1)}/query (max 90)`);
    assert.ok(total <= 11500, `oculist live hurtBoxes total work ${total.toFixed(1)} units/query (max 11500)`);
  } finally {
    setLiveWorkProbe(null);
    Object.assign(ENV_OPTS, saved);
  }
});
