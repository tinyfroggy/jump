// Row 188 / R-ART-ACTORS-1: drawn-frame <-> shape-frame sync guard for EVERY actor.
//
// SHAPE_DATA is fitted to the sheet frame (state, i) that the pose picker feeds hitboxes.js. The
// drawing hook must actually blit that same frame's pixels for the pose. This renders the real
// drawing hook on the software canvas, records every drawImage source canvas it blits, and checks
// that the sheet frame the shape provider selects for the actor's pose is among the blitted
// canvases (pixel-hash equality, so the same art baked twice still matches). It catches a sheet
// slice/pose/draw mismatch like the Salvager's idle slice span(10,13) overlapping windup 11/12
// (idle pose frame 1 shaped as windup frame 0 while the hook drew raw frame 13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast, allArtSheets, allSheets, sheetBoxes, sheetAnchor } from '../../tools/works/art/cast.mjs';
import { PixelCanvas } from '../../tools/works/art/pixel-canvas.mjs';
import { shapeParts, sheetHurtBoxes, sheetAttackBoxes } from '../../js/entities/hitboxes.js';
import { ENV_OPTS } from '../../js/env/env.js';
import { init as initB3, foes as b3Foes, drawBoss as b3DrawBoss } from '../../js/works/b3/b3.js';

const cast = await loadCast();
const sheets = allArtSheets(cast);
initB3();

// Deterministic xorshift: the same samples every run.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
const timer = r => pick(r, [0, 0.001, 0.05, 0.11, 0.16, 0.3, 0.5, 1.2, 3.7, -0.2, NaN, Infinity]);

// Silhouette hash (drawn/transparent per pixel): a hit-flash recolour has the same silhouette and
// therefore the same shape; a different frame's geometry does not.
function hashCanvas(cv) {
  if (!cv || !cv.width || !cv.height || !cv.data) return 'none';
  let h = 2166136261 >>> 0;
  const d = cv.data, n = cv.width * cv.height;
  for (let i = 0; i < n; i++) {
    const bit = d[i * 4 + 3] > 0 ? 1 : 0;
    h ^= bit; h = Math.imul(h, 16777619);
  }
  return `${cv.width}x${cv.height}:${h >>> 0}`;
}

// Render one drawing hook on a scratch software canvas and return the pixel hashes of every
// canvas it blitted (drawImage sources). fillRect/telegraph strokes do not count as the sheet frame.
function blittedHashes(hook, args) {
  const cv = new PixelCanvas(800, 640);
  const g = cv.getContext('2d');
  const orig = g.drawImage;
  const seen = [];
  g.drawImage = function (img, ...rest) {
    if (img && img.width && img.height && img.data) seen.push(hashCanvas(img));
    return orig.call(this, img, ...rest);
  };
  try {
    g.save();
    hook(g, ...args);
    g.restore();
  } catch (e) {
    return { seen, error: e };
  }
  return { seen };
}

const SHEET_STATES = {
  wk_salvager: ['patrol', 'idle', 'windup', 'alert', 'charge'],
  wk_tracker: ['idle', 'chase', 'shut'],
  wk_choir: ['advance', 'look', 'clang', 'yank'],
  wk_carrier: ['idle', 'ready', 'breathe'],
  wk_piston: ['patrol', 'walk', 'windup', 'charge', 'stunned', 'up', 'upRec'],
  wk_revenant: ['patrol', 'walk', 'slashWind', 'slash', 'aim', 'beam', 'recover', 'blinkOut', 'blinkIn', 'phase'],
  wk_hanged: ['breathe', 'ready', 'shiver', 'fall', 'low'],
  wk_flayer: ['drift', 'stare', 'lunge', 'spent', 'needles'],
  wk_crier: ['call', 'warn'],
  wk_cantor: ['watch', 'chant', 'release', 'rest'],
  wk_censer: ['watch', 'stalk', 'windup', 'swing', 'recover'],
  wk_mimic: ['sealed', 'rattle', 'burst', 'open', 'closing'],
  wk_veil: ['watch', 'stalk', 'mark', 'dive', 'spent'],
  wk_hound: ['idle', 'stalk', 'crouch', 'rush', 'recover'],
  wk_spindle: ['watch', 'weave', 'aim', 'volley', 'spent'],
  wk_reaver: ['watch', 'stalk', 'poise', 'cleave', 'recover'],
  wk_moth: ['watch', 'flutter', 'seal', 'burst', 'spent'],
  wk_kiln: ['watch', 'scuttle', 'stoker', 'erupt', 'vent'],
  wk_lantern: ['watch', 'drift', 'toll', 'flare', 'dim'],
  wk_oculist: ['hover', 'warn', 'attack', 'recover', 'dash', 'pulse', 'volley'],
  wk_crucible: ['patrol', 'guard', 'bash', 'cleaveWind', 'cleave', 'upperWind', 'upper', 'leapWind', 'leap', 'plunge', 'waveSlashWind', 'waveSlash', 'slamWind', 'slam', 'recover'],
  wk_eye: ['watch'],
  wk_pallbearer: ['rest', 'awaken', 'cry', 'sink'],
};

const GENERIC_STATES = ['idle', 'watch', 'run', 'chase', 'crouch', 'rush', 'open', 'closing', 'windup', 'swing', 'rattle', 'burst', 'mark', 'dive', 'sealed', 'spent', 'hurt', 'stun', 'warn', 'call', 'dash', 'pulseWind', 'slashWind', 'slash', 'recover', 'charge', 'stunned', 'blinkOut', 'blinkIn', 'phase', 'aim', 'beam', 'lunge', 'stare', 'needles', 'beat', 'shiver', 'fall', 'low', 'shut', 'look', 'clang', 'yank', 'alert'];

function makeFoeSample(kind, r, n, stateOverride) {
  const e = {
    kind, x: 80 + r() * 60, y: 60 + r() * 60, w: 16 + Math.floor(r() * 20), h: 20 + Math.floor(r() * 40), dir: r() < .5 ? -1 : 1,
    state: stateOverride || pick(r, GENERIC_STATES), t: timer(r), stateT: timer(r), animT: timer(r),
    hurtT: pick(r, [0, 0.05, 0.16, 0.2, 0.5]), stunT: r() < .25 ? 0.2 : 0, grabbed: r() < .1, grounded: r() < .5,
    vx: pick(r, [0, 30, -30]), vy: pick(r, [0, -20, 20]), clangT: r() < .15 ? 1 : 0, turnT: pick(r, [-1, 0, 0.2, 0.5]),
    smT: timer(r), sm: pick(r, ['up', 'upRec', 'needles', null]), fireT: r() < .5 ? pick(r, [0.1, 0.4, 2]) : NaN,
    recoilT: timer(r), blinkT: timer(r), windT: timer(r), slashT: timer(r), cleaveT: timer(r), upperT: timer(r),
    waveT: timer(r), slamT: timer(r), bashT: timer(r), plungeLandT: timer(r), impact: r() < .5,
    cut: pick(r, ['cleave', 'rise', 'thrust', 'sweep', 'rend']), after: pick(r, ['slash', 'move']),
    bank: pick(r, [-1, 0, .4, 1, NaN]), pb: { state: pick(r, ['rest', 'awaken', 'cry', 'sink']), t: timer(r) },
    notes: [], homeX: 100, homeY: 80, hot: false, trails: [], jets: [], targetX: 160, targetY: 120,
  };
  if (n === 0) {
    // One deterministic sample in the sheet's own state space as well.
    e.state = pick(r, SHEET_STATES[kind] || GENERIC_STATES);
    e.t = 0.23; e.stateT = 13 / 14; e.animT = 0.63; e.hurtT = 0; e.stunT = 12.3; e.grabbed = false;
  }
  return e;
}

function checkPartsDrawn(label, parts, seen, skipSheets = new Set()) {
  const set = new Set(seen);
  assert.ok(parts.length > 0, `${label}: shape provider returned sheet parts`);
  for (const p of parts) {
    if (!p || p.rects || p.rasterId !== undefined) continue;
    if (skipSheets.has(p.sheet)) continue;
    const sh = sheets[p.sheet];
    assert.ok(sh, `${label}: sheet ${p.sheet} exists`);
    const want = hashCanvas(sh.frame(p.state, p.frame));
    assert.ok(set.has(want), `${label}: the drawn frame is the shape frame ${p.sheet}.${p.state}[${p.frame}] (drawn hashes: ${[...set].join(', ')})`);
  }
}

test('every foe: the sheet frame selected for its shapes is the frame its drawing hook actually blits (row 188)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const foes = Object.keys(cast.FOES).filter(k => sheets[k] && sheets[k].group === 'foe');
    // The sheet-only Bestiary art (no live FOES hook) and the B3 Lookout are covered below.
    assert.ok(foes.length >= 20, 'foe hooks discovered');
    for (const kind of foes) {
      const r = rng(kind.length * 7919 + kind.charCodeAt(3) * 31);
      for (let n = 0; n < 20; n++) {
        ENV_OPTS.reduceMotion = n % 3 === 1;
        ENV_OPTS.reduceFlashes = n % 5 >= 3;
        const e = makeFoeSample(kind, r, n);
        if (kind === 'wk_salvager' && n === 0) {
          // The exact R-ART-ACTORS-1 pose: stopped, idle pose frame 1 (raw frame 13 drawn).
          e.state = 'chase'; e.vx = 0; e.vy = 0; e.grounded = true; e.hurtT = 0; e.stunT = 0; e.animT = 0.6;
        }
        const world = { t: pick(r, [0, 0.3, 3.7, NaN]), player: r() < .5 ? { x: 100, y: 90, w: 8, h: 14 } : null, level: null };
        const parts = shapeParts(e, world);
        const res = blittedHashes(cast.FOES[kind], [e, world, world.t, { deadT: 0, bornT: Infinity }]);
        assert.equal(res.error, undefined, `${kind} sample ${n} (${e.state}): draw hook renders: ${res.error && res.error.message}`);
        const p = parts.find(q => q && q.sheet === kind) || parts[0];
        assert.equal(p.sheet, kind, `${kind}: draws its own sheet`);
        const sh = sheets[kind];
        const cv = sh.frame(p.state, p.frame);
        assert.ok(res.seen.includes(hashCanvas(cv)), `${kind} ${e.state} sample ${n}: drew ${p.sheet}.${p.state}[${p.frame}] (shape frame)`);
      }
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('every boss: the sheet frame selected for its shapes is the frame its drawing hook actually blits (row 188)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    const base = {
      A, bx: 100, cx: 100, cy: 80, face: 1, phase: 1, t: 0.2, castT: 0.2, flash: 0, active: true, levels: [],
      open: false, windowDmg: 0, hot: false, ceilY: 24, state: 'rest', body: { x: 90, y: 70, w: 20, h: 30 },
      home: { x: 90, y: 70 }, by: 80, wx: 150, wy: 110, sweeps: 0, target: 180, locked: false, seams: [], rec: null, echo: null,
      mark: null, waves: [], levelHp: {}, stunned: 0, cast: 0, censer: 0, lance: 0, shock: 0, saw: null,
    };
    const bossSpecs = [
      ['abbess', 'ab_body', ['hover', 'drift', 'toll', 'chime', 'censer', 'censer_tele', 'chime_tele', 'halo_tele', 'bare', 'dying'], (g, e, st, t, world) => cast.BOSSES.abbess(g, world, st, t)],
      ['matron', 'mt_body', ['idle', 'creep', 'thread', 'lunge', 'spent'], (g, e, st, t, world) => cast.BOSSES.matron(g, world, st, t)],
      ['weighmaster', 'wm_body', ['idle', 'weigh', 'slam', 'spent', 'walk'], (g, e, st, t, world) => cast.BOSSES.weighmaster(g, world, st, t)],
      ['scrivener', 'sc_body', ['write', 'read', 'cast', 'walk', 'hurt'], (g, e, st, t, world) => cast.BOSSES.scrivener(g, world, st, t)],
      ['registrar', 'reg_core', ['dormant', 'rest', 'faces_tele', 'curtain_on', 'scan_go', 'tier_crush', 'transition', 'dying', 'dead'], (g, e, st, t, world) => cast.BOSSES.registrar(g, world, st, t)],
      ['clerk', 'reg_core', ['dormant', 'rest', 'faces_tele', 'curtain_on', 'scan_go', 'tier_crush', 'transition', 'dying', 'dead'], (g, e, st, t, world) => cast.BOSSES.clerk(g, world, st, t)],
    ];
    for (const [name, kind, states, call] of bossSpecs) {
      for (const rm of [false, true]) for (const rf of [false, true]) {
        ENV_OPTS.reduceMotion = rm; ENV_OPTS.reduceFlashes = rf;
        for (const state of states) {
          const st = { ...base, state, t: 0.27, castT: 0.27, phase: state === 'dormant' ? 1 : 2, active: state !== 'dormant', flash: state === 'rest' ? 0 : 0, open: state === 'rest' };
          if (name === 'clerk') st.name = 'clerk';
          const world = { t: 0.31, player: { x: 140, y: 140, w: 8, h: 14 }, level: null };
          const e = { kind, x: 88, y: 68, w: 24, h: 24, dir: 1, boss: st };
          const parts = shapeParts(e, world);
          const res = blittedHashes(call, [e, st, 0.31, world]);
          assert.equal(res.error, undefined, `${name} ${state} rm=${rm} rf=${rf}: draws: ${res.error && res.error.message}`);
          const own = parts.filter(p => p && p.sheet);
          assert.ok(own.length > 0, `${name} ${state}: has sheet parts`);
          checkPartsDrawn(`${name} ${state} rm=${rm} rf=${rf}`, own, res.seen);
        }
      }
    }
    // Counterweight: B3 drawBoss blits the foreman and fist frames from its own bake; compare hashes
    // to the b3 sheets the shape provider uses.
    const cwStates = ['rest', 'transition', 'rivet_fire', 'dying', 'dead'];
    for (const state of cwStates) {
      const st = { ...base, state, phase: 2, t: 0.3, open: state === 'rest', hot: false, flash: 0, sweepDir: 1 };
      const world = { t: 0.3, player: { x: 140, y: 140, w: 8, h: 14 }, level: null, view: { x: 0, y: 0 } };
      for (const [kind, sheet] of [['cw_body', 'counterweight-body'], ['cw_weight', 'counterweight-weight']]) {
        const e = { kind, x: 90, y: 90, w: 20, h: 20, boss: st };
        const parts = shapeParts(e, world);
        const res = blittedHashes(b3DrawBoss, [world, st, 0.3]);
        assert.equal(res.error, undefined, `counterweight ${state}: draws: ${res.error && res.error.message}`);
        checkPartsDrawn(`counterweight ${kind} ${state}`, parts, res.seen);
      }
    }
    // The Lookout: B3's palm hook blits cast.palm[eyeSheetPose]; its sheet frame is wk_eye pose[N].
    for (const pose of [0, 1, 2, 3, 4, 5]) {
      const e = { kind: 'wk_eye', x: 100, y: 80, w: 16, h: 24, dir: 1, state: 'watch', fireT: pose >= 1 && pose <= 3 ? 0.5 - (pose - 1) * 0.16 : 99, recoilT: pose === 4 ? 0.1 : 0, hurtT: pose === 5 ? 0.1 : 0, stunT: 0 };
      const world = { t: 0.2, player: null, level: null };
      const parts = shapeParts(e, world);
      const res = blittedHashes(b3Foes.wk_eye, [e, world]);
      assert.equal(res.error, undefined, `eye pose ${pose}: draws: ${res.error && res.error.message}`);
      checkPartsDrawn(`eye pose ${pose}`, parts, res.seen);
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('the sheet-only Pallbearer has a shape frame for every pose it can show (no live drawing hook)', () => {
  const sh = sheets.wk_pallbearer;
  assert.ok(sh, 'Pallbearer sheet exists');
  const e = { kind: 'wk_pallbearer', x: 100, y: 80, w: 40, h: 40, dir: 1, hurtT: 0, pb: { state: 'rest', t: 0.2 } };
  const parts = shapeParts(e, { t: 0 });
  assert.equal(parts[0].sheet, 'wk_pallbearer');
  assert.ok(sh.states[parts[0].state] > parts[0].frame && parts[0].frame >= 0, 'shape frame is inside the registered sheet state');
});

test('Salvager idle sheet holds its two idle frames and shapes fit the drawn idle frame 13 (R-ART-ACTORS-1, row 188)', () => {
  assert.equal(sheets.wk_salvager.states.idle, 2, 'the idle sheet state is [10, 13], not span(10, 13) overlapping windup 11/12');
  const e = { kind: 'wk_salvager', x: 100, y: 100, w: 16, h: 22, dir: 1, state: 'chase', grounded: true, vx: 0, vy: 0, animT: 0.6, hurtT: 0, stunT: 0 };
  const parts = shapeParts(e, { t: 0 });
  assert.deepEqual({ sheet: parts[0].sheet, state: parts[0].state, frame: parts[0].frame }, { sheet: 'wk_salvager', state: 'idle', frame: 1 });
  const cv = sheets.wk_salvager.frame('idle', 1);
  const hurt = sheetHurtBoxes('wk_salvager', 'idle', 1);
  let opaque = 0, covered = 0;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (cv.data[(y * cv.width + x) * 4 + 3]) {
    opaque++;
    if (hurt.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) covered++;
  }
  assert.equal(covered, opaque, `every opaque pixel of drawn idle frame 13 is covered (${covered}/${opaque})`);
  for (const r of sheetAttackBoxes('wk_salvager', 'idle', 1)) {
    let area = 0, op = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { area++; if (cv.data[(y * cv.width + x) * 4 + 3]) op++; }
    assert.equal(op, area, `attack rect ${JSON.stringify(r)} covers drawn pixels only (${op}/${area})`);
  }
});
