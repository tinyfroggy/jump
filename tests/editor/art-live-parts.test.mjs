// Row 189 / R-ART-ACTORS-2 / R-DEVX-25: live-drawn actor parts follow their live geometry frame
// by frame. Owner decision (2026-12-17): attached body parts and weapons ARE body combat shapes
// (Flayer tail, Piston rod — also an attack shape while it visibly strikes — and Oculist ring +
// lens), while long ceiling tethers are drawn live but are NOT hittable (Carrier cable, Hanged
// chain, Spindle rigging, Counterweight tendons, Registrar/Clerk chains: part.hurt === false,
// part.attack === false, no live hurt/attack shapes; their ops stay for drawing and geometry).
// Pure FX and separate hazards stay out. Live shapes are exact boxes of the drawn pixels
// (0% transparent per rect, compact opaque runs) and the drawing hook paints the ops at the same
// world coords.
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
  registrarChainParts, clerkChainParts,
} from '../../js/entities/live-parts.js';
import { ENV_OPTS } from '../../js/env/env.js';
import { init as initB3, drawBoss as b3DrawBoss } from '../../js/works/b3/b3.js';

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

test('live part ops are painted by the actual drawing hooks at the same world pixels', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const world = worldAt();
    const checkDrawn = (label, parts, hook, args) => {
      const cv = new PixelCanvas(700, 600);
      const g = cv.getContext('2d');
      hook(g, ...args);
      const img = g.getImageData(0, 0, cv.width, cv.height);
      let checked = 0;
      for (const part of parts) for (const op of part.ops) {
        // Every op's top-left pixel is drawn opaque at the same world coordinate.
        const i = (op.y * cv.width + op.x) * 4 + 3;
        assert.ok(img.data[i] > 0, `${label}: live op at ${op.x},${op.y} is painted by the actor hook`);
        checked++;
      }
      assert.ok(checked > 0, `${label}: ops checked`);
    };
    const flayer = { kind: 'wk_flayer', x: 300, y: 300, w: 10, h: 10, dir: 1, state: 'lunge', animT: 0.3, vx: 60, vy: -20, hurtT: 0, stunT: 0 };
    checkDrawn('flayer tail', livePartsOf('wk_flayer', flayer, world, {}), cast.FOES.wk_flayer, [flayer, world, world.t, { deadT: 0, bornT: Infinity }]);
    const carrier = { kind: 'wk_carrier', x: 300, y: 300, w: 10, h: 10, dir: 1, state: 'idle', animT: 0.2, hurtT: 0, stunT: 0 };
    checkDrawn('carrier cable', livePartsOf('wk_carrier', carrier, world, {}), cast.FOES.wk_carrier, [carrier, world, world.t, { deadT: 0, bornT: Infinity }]);
    const spindle = { kind: 'wk_spindle', x: 300, y: 300, w: 24, h: 32, dir: 1, state: 'watch', animT: 0.3, vx: 30, hurtT: 0, stunT: 0 };
    checkDrawn('spindle web', livePartsOf('wk_spindle', spindle, world, {}), cast.FOES.wk_spindle, [spindle, world, world.t, { deadT: 0, bornT: Infinity }]);
    const oculist = { kind: 'wk_oculist', x: 300, y: 300, w: 28, h: 28, dir: 1, state: 'hover', bank: 0, animT: 0.1, stateT: 0.1, hot: false, hurtT: 0, stunT: 0 };
    checkDrawn('oculist ring + lens', livePartsOf('wk_oculist', oculist, world, {}), cast.FOES.wk_oculist, [oculist, world, world.t]);
    const hanged = { kind: 'wk_hanged', x: 300, y: 300, w: 14, h: 16, dir: 1, state: 'idle', animT: 0.2, hurtT: 0, stunT: 0 };
    checkDrawn('hanged chain', livePartsOf('wk_hanged', hanged, world, {}), cast.FOES.wk_hanged, [hanged, world, world.t, { deadT: 0, bornT: Infinity }]);
    // Boss chains / tendons via their B3/actor draw hooks.
    const A = { floorY: 460, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    const regSt = { name: 'registrar', A, cx: 320, cy: 150, ceilY: 24, phase: 1, state: 'rest', active: true, t: 0.2, flash: 0, open: false, levels: [], windowDmg: 0 };
    const eReg = { kind: 'reg_core', x: 308, y: 138, w: 24, h: 24, boss: regSt };
    checkDrawn('registrar chains', livePartsOf('reg_core', eReg, worldAt(0.3), {}), cast.BOSSES.registrar, [worldAt(0.3), regSt, 0.3]);
    const clkSt = { name: 'clerk', A, cx: 320, cy: 150, ceilY: 24, phase: 1, state: 'rest', active: true, t: 0.2, flash: 0, open: false, windowDmg: 0 };
    const eClk = { kind: 'reg_core', x: 308, y: 138, w: 24, h: 24, boss: clkSt };
    checkDrawn('clerk chains', livePartsOf('reg_core', eClk, worldAt(0.3), {}), cast.BOSSES.clerk, [worldAt(0.3), clkSt, 0.3]);
    const cwSt = { state: 'rest', home: { x: 300, y: 80 }, bx: 320, by: 150, wx: 390, wy: 190, phase: 1, t: 0.2, flash: 0, hot: false, open: false, A, locked: false, target: 300, sweepDir: 1 };
    const eCw = { kind: 'cw_body', x: 310, y: 140, w: 20, h: 20, boss: cwSt };
    checkDrawn('counterweight tendons', livePartsOf('cw_body', eCw, worldAt(), {}), (g, w, st, t) => b3DrawBoss(g, w, st, t), [worldAt(), cwSt, 0.2]);
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('live-part shape and op production cost stays bounded', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const world = worldAt();
    const e = { kind: 'wk_oculist', x: 300, y: 300, w: 28, h: 28, dir: 1, state: 'hover', bank: 0, animT: 0.1, stateT: 0.1, hot: false, hurtT: 0, stunT: 0 };
    // Warm once, then time 200 geometry+shape queries for the heaviest live part (rotating ring + lens).
    hurtBoxes(e, world);
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) { world.t = 0.1 + i * 0.003; hurtBoxes(e, world); }
    const ms = (performance.now() - t0) / 200;
    assert.ok(ms < 2, `oculist live hurtBoxes query ${ms.toFixed(3)} ms (max 2 ms)`);
  } finally { Object.assign(ENV_OPTS, saved); }
});
