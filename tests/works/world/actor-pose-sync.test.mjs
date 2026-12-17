// Regression guards for the hitbox/art sync findings (R-HERO-HURT, R-FOE-POSE, R-ART-ACTORS-2/4/6):
// the hurtbox of every actor is computed from the exact sheet state/frame its drawing function
// selects, including Reduce Motion / Reduce Flashes and live simulation tuning. A deterministic
// generator covers random states, timers and settings for the hero and every foe/boss.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import '../../support/harness.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { EXTRA } from '../../../js/works/foes/extra-tuning.js';
import { sheetHurtBoxes, sheetAttackBoxes, hurtBoxes, attackBoxes, playerHurtBoxes, liveBoxesFor } from '../../../js/entities/hitboxes.js';
import { heroState } from '../../../js/entities/hero-state.js';
import { choose } from '../../../js/entities/hero-pose.js';
import { salvagerSheetPose } from '../../../js/works/art/actors/salvager.js';
import { trackerSheetPose } from '../../../js/works/art/actors/tracker.js';
import { choirPose } from '../../../js/works/art/actors/choir.js';
import { carrierPose } from '../../../js/works/art/actors/carrier.js';
import { pistonSheetPose, pistonPose } from '../../../js/works/art/actors/piston.js';
import { revenantSheetPose } from '../../../js/works/art/actors/revenant.js';
import { hangedPose } from '../../../js/works/art/actors/claude/hanged.js';
import { flayerPose } from '../../../js/works/art/actors/claude/flayer.js';
import { crierPose } from '../../../js/works/art/actors/claude/crier.js';
import { cantorPose } from '../../../js/works/art/actors/cantor.js';
import { censerPose } from '../../../js/works/art/actors/censer.js';
import { mimicPose } from '../../../js/works/art/actors/mimic.js';
import { veilPose } from '../../../js/works/art/actors/veil.js';
import { spindlePose } from '../../../js/works/art/actors/spindle.js';
import { reaverPose } from '../../../js/works/art/actors/reaver.js';
import { mothPose } from '../../../js/works/art/actors/moth.js';
import { kilnPose } from '../../../js/works/art/actors/kiln.js';
import { lanternPose } from '../../../js/works/art/actors/lantern.js';
import { cruciblePose } from '../../../js/works/art/actors/crucible.js';
import { oculistPose } from '../../../js/works/art/actors/oculist.js';
import { pallbearerPose } from '../../../js/works/art/actors/pallbearer.js';
import { eyeSheetPose, houndPose } from '../../../js/works/art/astra/foe-motion.js';
import { registrarPose, clerkPose } from '../../../js/works/art/actors/boss-pose.js';
import { counterweightBodyPose, counterweightWeightPose } from '../../../js/works/b3/pose.js';
import { poseOf as abbessPose } from '../../../js/works/bosses/abbess.js';
import { poseOf as matronPose } from '../../../js/works/bosses/matron.js';
import { poseOf as scrivenerPose } from '../../../js/works/bosses/scrivener.js';
import { poseOf as weighmasterPose } from '../../../js/works/bosses/weighmaster.js';
import { initActors, FOES } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';

initActors();

// Deterministic xorshift generator: every run explores the same random steps.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
const timer = r => pick(r, [0, 0.001, 0.05, 0.11, 0.16, 0.3, 0.5, 1.2, 3.7, -0.2, NaN, Infinity]);
const keyBoxes = boxes => JSON.stringify(boxes.map(b => [+b.x.toFixed(3), +b.y.toFixed(3), +b.w.toFixed(3), +b.h.toFixed(3)]));
const placeRects = (rects, ax, ay, ox, oy, flip) => rects.map(r => {
  const x0 = r.x - ox, x1 = r.x + r.w - ox, y0 = r.y - oy, y1 = r.y + r.h - oy;
  return { x: flip ? ax - x1 : ax + x0, y: ay + y0, w: x1 - x0, h: y1 - y0 };
});

const FOE_SPECS = [
  ['wk_salvager', salvagerSheetPose, [26, 44], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_tracker', trackerSheetPose, [24, 22], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], e => e.dir < 0],
  ['wk_choir', choirPose, [15, 30], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_carrier', carrierPose, [16, 16], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
  ['wk_piston', pistonSheetPose, [31, 50], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_revenant', revenantSheetPose, [62, 84], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_hanged', hangedPose, [14, 20], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
  ['wk_flayer', flayerPose, [20, 18], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], e => e.dir < 0],
  ['wk_crier', crierPose, [14, 35], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], () => false],
  ['wk_cantor', cantorPose, [44, 88], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_censer', censerPose, [52, 92], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_mimic', mimicPose, [52, 88], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_veil', veilPose, [48, 40], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
  ['wk_hound', (e) => houndPose(e, ENV_OPTS.reduceMotion), [44, 64], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_spindle', spindlePose, [48, 44], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
  ['wk_reaver', reaverPose, [52, 86], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_moth', mothPose, [54, 48], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], e => (e.dir || 1) < 0],
  ['wk_kiln', kilnPose, [52, 85], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_lantern', lanternPose, [48, 54], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
  ['wk_oculist', oculistPose, [44, 44], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
  ['wk_crucible', cruciblePose, [52, 90], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_pallbearer', pallbearerPose, [60, 100], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h)], e => e.dir < 0],
  ['wk_eye', (e) => ({ state: 'pose', frame: eyeSheetPose(e) }), [28, 28], (e) => [Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2)], () => false],
];

test('every foe hurtbox and attack box use the exact sheet state/frame its drawing pose selects (R-FOE-POSE, R-ART-ACTORS-2/4/6)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    for (const [kind, poseFn, [ox, oy], anchor, wantFlip] of FOE_SPECS) {
      const r = rng(kind.length * 7919 + kind.charCodeAt(3) * 31);
      for (let n = 0; n < 16; n++) {
        ENV_OPTS.reduceMotion = n % 2 === 1;
        ENV_OPTS.reduceFlashes = n % 4 >= 2;
        const states = ['idle', 'watch', 'run', 'chase', 'crouch', 'rush', 'open', 'closing', 'windup', 'swing', 'rattle', 'burst', 'mark', 'dive', 'sealed', 'spent', 'hurt', 'stun', 'warn', 'call', 'dash', 'pulseWind', 'slashWind', 'slash', 'recover', 'charge', 'stunned', 'blinkOut', 'blinkIn', 'phase', 'aim', 'beam', 'lunge', 'stare', 'needles', 'beat', 'shiver', 'fall', 'low', 'shut', 'look', 'clang', 'yank', 'alert'];
        const e = {
          kind, x: 80 + r() * 60, y: 60 + r() * 60, w: 16 + Math.floor(r() * 20), h: 20 + Math.floor(r() * 40), dir: r() < .5 ? -1 : 1,
          state: pick(r, states), t: timer(r), stateT: timer(r), animT: timer(r), hurtT: pick(r, [0, 0.05, 0.16, 0.2, 0.5]), stunT: r() < .25 ? 0.2 : 0,
          grabbed: r() < .1, grounded: r() < .5, vx: pick(r, [0, 30, -30]), vy: pick(r, [0, -20, 20]),
          clangT: r() < .15 ? 1 : 0, turnT: pick(r, [-1, 0, 0.2, 0.5]), smT: timer(r), sm: pick(r, ['up', 'upRec', 'needles', null]),
          fireT: r() < .5 ? pick(r, [0.1, 0.4, 2]) : NaN, recoilT: timer(r), blinkT: timer(r), windT: timer(r), slashT: timer(r),
          cleaveT: timer(r), upperT: timer(r), waveT: timer(r), slamT: timer(r), bashT: timer(r), plungeLandT: timer(r), impact: r() < .5,
          cut: pick(r, ['cleave', 'rise', 'thrust', 'sweep', 'rend']), after: pick(r, ['slash', 'move']), bank: pick(r, [-1, 0, .4, 1, NaN]),
          pb: { state: pick(r, ['rest', 'awaken', 'cry', 'sink']), t: timer(r) }, notes: [], homeX: 100, homeY: 80, blinkT: timer(r),
        };
        const world = { t: pick(r, [0, 0.3, 3.7, NaN]), player: r() < .5 ? { x: 100, y: 90, w: 8, h: 14 } : null };
        const f = kind === 'wk_tracker' ? poseFn(e, world) : kind === 'wk_choir' ? poseFn(e, world) : kind === 'wk_carrier' ? poseFn(e, world)
          : kind === 'wk_piston' && poseFn === pistonSheetPose ? poseFn(e, world) : poseFn(e);
        const ax = anchor(e)[0] + (e.kind === 'wk_oculist' || e.kind === 'wk_eye' ? 0 : 0), ay = anchor(e)[1];
        const flip = wantFlip(e);
        const gotHurt = keyBoxes(hurtBoxes(e, world));
        const wantHurt = keyBoxes([...placeRects(sheetHurtBoxes(kind, f.state, f.frame), ax, ay, ox, oy, flip), ...liveBoxesFor(e, world, 'hurt')]);
        assert.equal(gotHurt, wantHurt, `${kind} ${e.state} hurtT=${e.hurtT} rm=${ENV_OPTS.reduceMotion} rf=${ENV_OPTS.reduceFlashes}: pose ${f.state}[${f.frame}] hurtbox mismatch`);
        const gotAtk = keyBoxes(attackBoxes(e, world));
        const wantAtk = keyBoxes([...placeRects(sheetAttackBoxes(kind, f.state, f.frame), ax, ay, ox, oy, flip), ...liveBoxesFor(e, world, 'attack')]);
        assert.equal(gotAtk, wantAtk, `${kind} ${e.state} attack box mismatch`);
      }
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('tracker hit flash uses the drawn hit silhouette; Reduce Flashes keeps the normal pose (R-ART-ACTORS-2, R-ART-ACTORS-6)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const e = { kind: 'wk_tracker', x: 100, y: 80, w: 24, h: 32, dir: 1, animT: 0.2, hurtT: 0.16, stunT: 0, grabbed: false, state: 'idle', homeX: 100, homeY: 80 };
    ENV_OPTS.reduceFlashes = false; ENV_OPTS.reduceMotion = false;
    assert.equal(keyBoxes(hurtBoxes(e, { player: null, t: 1 })),
      keyBoxes(placeRects(sheetHurtBoxes('wk_tracker', 'hit', 0), 112, 96, 24, 22, false)), 'hit flash hurtbox is the drawn hit silhouette');
    ENV_OPTS.reduceFlashes = true;
    const p = trackerSheetPose(e, { player: null, t: 1 });
    assert.notEqual(p.state, 'hit', 'Reduce Flashes draws the normal pose');
    assert.equal(keyBoxes(hurtBoxes(e, { player: null, t: 1 })),
      keyBoxes(placeRects(sheetHurtBoxes('wk_tracker', p.state, p.frame), 112, 96, 24, 22, false)));
    // The other show()-based hit flashes follow the same rule.
    for (const [kind, fn, ox, oy] of [['wk_salvager', salvagerSheetPose, 26, 44], ['wk_piston', (x) => pistonSheetPose(x, {}), 31, 50], ['wk_revenant', revenantSheetPose, 62, 84]]) {
      const e2 = { kind, x: 100, y: 80, w: 26, h: 38, dir: 1, animT: 0.2, hurtT: 0.2, stunT: 0, grabbed: false, state: 'charge', grounded: true, vx: 0, vy: 0 };
      for (const rf of [false, true]) {
        ENV_OPTS.reduceFlashes = rf;
        const pose = fn(e2);
        const ax = Math.round(e2.x + e2.w / 2), ay = Math.round(e2.y + e2.h);
        assert.equal(keyBoxes(hurtBoxes(e2, { player: null, t: 0 })),
          keyBoxes(placeRects(sheetHurtBoxes(kind, pose.state, pose.frame), ax, ay, ox, oy, false)), `${kind} reduceFlashes=${rf}`);
      }
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('live tuning and Reduce Motion move the foe drawing and its hitbox together (R-ANIM-4, R-ART-ACTORS-6)', () => {
  const savedRM = ENV_OPTS.reduceMotion, savedRF = ENV_OPTS.reduceFlashes, savedWind = EXTRA.censer.windup, savedCrouch = EXTRA.hound.crouch;
  try {
    ENV_OPTS.reduceMotion = false;
    EXTRA.censer.windup = 0.11;
    let e = { kind: 'wk_censer', x: 100, y: 100, w: 26, h: 38, state: 'windup', t: 0.11, animT: 3.71, hurtT: 0, stunT: 0, grabbed: false, grounded: true, dir: 1 };
    const cf = censerPose(e);
    assert.deepEqual(cf, { state: 'windup', frame: 7 });
    assert.equal(keyBoxes(hurtBoxes(e, { t: 0 })), keyBoxes(placeRects(sheetHurtBoxes('wk_censer', 'windup', 7), 113, 138, 52, 92, false)));
    ENV_OPTS.reduceMotion = true;
    // Piston wind-up: Reduce Flashes holds frame 4 (r3) and the hurtbox follows the drawn frame.
    for (const [rf, wantFrame] of [[false, 5], [true, 4]]) {
      ENV_OPTS.reduceFlashes = rf; ENV_OPTS.reduceMotion = false;
      const pe = { kind: 'wk_piston', x: 100, y: 100, w: 16, h: 12, state: 'windup', animT: 0.072, hurtT: 0, stunT: 0, grounded: true, vx: 0, vy: 0, dir: 1, sm: null };
      assert.equal(pistonPose(pe), wantFrame, `Piston wind-up drawn frame (reduceFlashes=${rf})`);
      const ps = pistonSheetPose(pe, {});
      assert.deepEqual(ps, { state: 'windup', frame: wantFrame - 4 });
      assert.equal(keyBoxes(hurtBoxes(pe, { t: 0 })), keyBoxes(placeRects(sheetHurtBoxes('wk_piston', ps.state, ps.frame), 108, 112, 31, 50, false)));
    }
    ENV_OPTS.reduceFlashes = false;
    ENV_OPTS.reduceMotion = true;
    e = { kind: 'wk_hound', x: 100, y: 100, w: 30, h: 22, state: 'crouch', t: 0.3, animT: 0.4, hurtT: 0, stunT: 0, grabbed: false, grounded: true, vx: 0, vy: 0, dir: 1 };
    const hf = houndPose(e, true);
    assert.equal(hf.frame, 3, 'Reduce Motion holds the deep crouch key frame');
    assert.equal(keyBoxes(hurtBoxes(e, { t: 0 })), keyBoxes(placeRects(sheetHurtBoxes('wk_hound', hf.state, hf.frame), 115, 122, 44, 64, false)));
    ENV_OPTS.reduceMotion = false;
    EXTRA.hound.crouch = 0.22;
    assert.equal(houndPose({ ...e, t: 0.22 }, false).frame, 7, 'retuned hound crouch retimes the drawing and the box');
    // Pallbearer hurt frame 3 (R-ART-ACTORS-4).
    e = { kind: 'wk_pallbearer', x: 100, y: 100, w: 44, h: 40, state: 'rest', t: 0, animT: 0.4, hurtT: 0.2, stunT: 0, dir: 1, pb: { state: 'rest', t: 0.2 } };
    assert.deepEqual(pallbearerPose(e), { state: 'cry', frame: 3 });
    assert.equal(keyBoxes(hurtBoxes(e, { t: 0 })), keyBoxes(placeRects(sheetHurtBoxes('wk_pallbearer', 'cry', 3), 122, 140, 60, 100, false)));
  } finally { ENV_OPTS.reduceMotion = savedRM; ENV_OPTS.reduceFlashes = savedRF; EXTRA.censer.windup = savedWind; EXTRA.hound.crouch = savedCrouch; }
});

test('Cantor note gap follows EXTRA.cantor.chant (R-ANIM-4)', () => {
  const saved = EXTRA.cantor.chant;
  const rects = e => {
    const out = [];
    const g = new Proxy({}, {
      get: (t, p) => (p === 'fillRect' ? (x, y, w, h) => out.push([x, y, w, h]) : p in t ? t[p] : () => {}),
      set: (t, p, v) => { t[p] = v; return true; },
    });
    FOES.wk_cantor.warning(g, e);
    return JSON.stringify(out);
  };
  const e = { x: 100, y: 80, w: 24, h: 40, state: 'chant', stunT: 0, t: 0.4, notes: [{ x: 110, y: 50, bottom: 120 }] };
  try {
    EXTRA.cantor.chant = 0.8;
    const a = rects(e);
    EXTRA.cantor.chant = 0.4;
    const b = rects(e);
    assert.notEqual(a, b, 'the note markers close over the live chant duration, not a hardcoded 0.8');
  } finally { EXTRA.cantor.chant = saved; }
});

test('boss poses and hitboxes share the same frame and Reduce Motion/Flashes choices (R-FOE-POSE)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    const base = { A, bx: 100, cx: 100, cy: 80, face: 1, phase: 1, t: 0.2, castT: 0.2, flash: 0, active: true, levels: [], open: false, windowDmg: 0, hot: false };
    for (const rm of [false, true]) for (const rf of [false, true]) {
      ENV_OPTS.reduceMotion = rm; ENV_OPTS.reduceFlashes = rf;
      for (const [kind, sheet, poseFn, ox, oy, ayOff] of [
        ['ab_body', 'abbess', abbessPose, 74, 142, -8 + 4], ['mt_body', 'matron', matronPose, 62, 124, 0],
        ['wm_body', 'weighmaster', weighmasterPose, 70, 138, 0], ['sc_body', 'scrivener', scrivenerPose, 74, 148, 0],
      ]) {
        for (const state of ['hover', 'drift', 'toll', 'chime', 'censer', 'bare', 'creep', 'thread_tele', 'lunge', 'spent', 'read', 'walk', 'write', 'cast', 'replay', 'reel', 'weigh', 'slam', 'skull_fire', 'stomp', 'rise']) {
          const st = { ...base, state }, t = 0.37;
          const f = poseFn(st, t);
          const e = { kind, x: 100, y: 100, w: 20, h: 20, boss: st };
          const ax = Math.round(st.bx), ay = Math.round(A.floorY + ayOff);
          assert.equal(keyBoxes(hurtBoxes(e, { t })), keyBoxes(placeRects(sheetHurtBoxes(sheet, f.pose, f.i), ax, ay, ox, oy, st.face < 0)), `${kind} ${state} rm=${rm} rf=${rf}`);
        }
      }
      // Counterweight body/weight frames and dying shake.
      for (const state of ['rest', 'sweep_tele', 'sweep', 'rivet_fire', 'crush', 'transition', 'dying', 'dead']) {
        const st = { ...base, state, flash: 1, open: state === 'rest', hot: state === 'sweep', phase: 2, t: 0.31 };
        const bodyPose = counterweightBodyPose(st), weightPose = counterweightWeightPose(st);
        const e = { kind: 'cw_body', x: 90, y: 90, w: 20, h: 20, boss: st };
        const ax = Math.round(e.x + e.w / 2) + bodyPose.shake, ay = Math.round(e.y + e.h / 2);
        assert.equal(keyBoxes(hurtBoxes(e, { t: 0 })), keyBoxes(placeRects(sheetHurtBoxes('counterweight-body', 'body', bodyPose.frame), ax, ay, 18, 21, false)), `cw_body ${state}`);
        const ew = { kind: 'cw_weight', x: 90, y: 90, w: 20, h: 20, boss: st };
        const wax = Math.round(ew.x + ew.w / 2), way = Math.round(ew.y + ew.h / 2);
        assert.equal(keyBoxes(hurtBoxes(ew, { t: 0 })), keyBoxes(placeRects(sheetHurtBoxes('counterweight-weight', 'weight', weightPose.frame), wax, way, 22, 16, false)), `cw_weight ${state}`);
      }
      // Registrar parts and Clerk frames (including the reduced-motion pinned flex/spread/shake).
      for (const state of ['hover', 'dormant', 'rest', 'transition', 'faces_tele', 'curtain_on', 'tier_crush', 'scan_go', 'dying', 'dead']) {
        const st = { ...base, state, active: state !== 'dormant', flash: 1, open: state === 'rest', phase: 2 };
        const e = { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: st };
        const pos = registrarPose(st, 0.3), parts = [];
        if (pos.visible) for (const w of pos.leaves) parts.push(...placeRects(sheetHurtBoxes('registrar', `wings${w.leaf}`, w.flex), Math.round(w.x), Math.round(w.y), 0, 54, w.flip));
        parts.push(...placeRects(sheetHurtBoxes('registrar', 'core', pos.coreFrame), pos.x, pos.y, 24, 24, false));
        if (pos.visible) for (const f of pos.faces) parts.push(...placeRects(sheetHurtBoxes('registrar', 'faces', f.frame), Math.round(f.x), Math.round(f.y), 11, 0, f.flip));
        assert.deepEqual(hurtBoxes(e, { t: 0.3 }), parts, `registrar ${state} rm=${rm} rf=${rf}`);
        const cst = { ...base, name: 'clerk', state, active: state !== 'dormant', flash: 1, phase: 2 };
        const ce = { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: cst };
        const cp = clerkPose(cst, 0.3), cparts = [];
        if (cp.dead) cparts.push(...placeRects(sheetHurtBoxes('clerk', 'dead', 0), cp.x, cp.y, 50, 50, false));
        else {
          cparts.push(...placeRects(sheetHurtBoxes('clerk', `phase${cp.ph}`, cp.localFrame), cp.x, cp.y, 50, 50, false));
          if (cp.quill) cparts.push(...placeRects(sheetHurtBoxes('clerk', 'quill', cp.qf), cp.x, cp.y + 29 + 2, 14, 2, false));
        }
        assert.deepEqual(hurtBoxes(ce, { t: 0.3 }), cparts, `clerk ${state} rm=${rm} rf=${rf}`);
      }
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('Clerk phase 2/3 closed-book hitboxes use the drawn local sheet frame (R-ART-ACTORS-8)', () => {
  const saved = { reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    for (const reduceFlashes of [false, true]) {
      ENV_OPTS.reduceFlashes = reduceFlashes;
      for (const ph of [2, 3, 1]) {
        for (const [state, open, active, flash] of [
          ['rest', false, true, 0], ['dormant', false, false, 0], ['faces_tele', false, true, 0],
          ['curtain_on', false, true, 0], ['transition', false, true, 0], ['rest', true, true, 0],
          ['rest', false, true, 1], ['rest', true, true, 1],
        ]) {
          const st = { name: 'clerk', A, cx: 140, cy: 80, face: 1, phase: ph, t: 0.3, flash, state, open, active, windowDmg: 0, tiers: [] };
          const q = clerkPose(st, 0.5);
          assert.equal(q.base, (ph - 1) * 7, `phase ${ph} base offset`);
          const local = q.frame - q.base;
          assert.ok(Number.isInteger(local) && local >= 0 && local < 7,
            `phase ${ph} ${state} open=${open} flash=${flash}: frame ${q.frame} is not local inside the 7-frame state`);
          const e = { kind: 'reg_core', x: q.x - 12, y: q.y - 12, w: 24, h: 24, boss: st };
          const localBoxes = placeRects(sheetHurtBoxes('clerk', `phase${ph}`, local), q.x, q.y, 50, 50, false);
          const expected = [...localBoxes];
          if (q.quill) expected.push(...placeRects(sheetHurtBoxes('clerk', 'quill', q.qf), q.x, q.y + 31, 14, 2, false));
          const got = hurtBoxes(e, { t: 0.5 });
          assert.deepEqual(got, expected, `phase ${ph} ${state} open=${open} flash=${flash}: hurtbox uses the drawn local frame`);
          if (!open) {
            const openBoxes = placeRects(sheetHurtBoxes('clerk', `phase${ph}`, 6), q.x, q.y, 50, 50, false);
            assert.notDeepEqual(localBoxes, openBoxes, `phase ${ph} closed book shape must not be the clamped open-book frame 6`);
          }
          assert.equal(q.localFrame, local, `phase ${ph}: clerkPose exposes the drawn local frame`);
        }
      }
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('hero hurtbox follows the drawn pose/frame with the uniform 0.5 px inset over random sim steps (R-HERO-HURT, R-GAMEPLAY-4)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  const expected = (world, p, h, pose, i, flip, armed) => {
    const ax = Math.round(h.x), ay = Math.round(h.bottom), ox = 15, oy = 26;
    return sheetHurtBoxes(armed ? 'hero-armed' : 'hero', pose, i)
      .map(r => placeRects([r], ax, ay, ox, oy, flip)[0])
      .map(r => ({ x: r.x + 0.5, y: r.y + 0.5, w: r.w - 1, h: r.h - 1 }))
      .filter(r => r.w > 0 && r.h > 0);
  };
  try {
    const r = rng(20261216);
    const s = worksSim('ZF'); s.at(4);
    let mismatches = 0;
    for (let n = 0; n < 140; n++) {
      // Random input script through running, jumping, landing, dashing and slashing.
      if (r() < .25) { const k = pick(r, ['right', 'left']); if (s.input.down.has(k)) s.input.release(k); else { for (const x of ['left', 'right']) s.input.release(x); s.input.hold(k); } }
      if (r() < .12) s.input.hold('jump'); else if (r() < .3) s.input.release('jump');
      if (r() < .08) s.aim(1, 0);
      if (r() < .06) s.input.tap('sword');
      if (r() < .05) s.input.tap('dash');
      ENV_OPTS.reduceMotion = r() < .15 ? !ENV_OPTS.reduceMotion : ENV_OPTS.reduceMotion;
      ENV_OPTS.reduceFlashes = r() < .15 ? !ENV_OPTS.reduceFlashes : ENV_OPTS.reduceFlashes;
      s.step(1);
      const h = heroState(s.world), [pose, i] = choose(s.world, h);
      const run = s.world.works || {};
      const flip = pose === 'rest' && run.rest ? run.rest.x < h.x : h.flip;
      const armed = !!(h.slash && h.slash.ang != null);
      const got = keyBoxes(playerHurtBoxes(s.p, s.world));
      const want = keyBoxes(expected(s.world, s.p, h, pose, i, flip, armed));
      if (got !== want) { mismatches++; assert.equal(got, want, `step ${n} pose ${pose}[${i}] flip=${flip} rm=${ENV_OPTS.reduceMotion} rf=${ENV_OPTS.reduceFlashes}`); }
      assert.ok(playerHurtBoxes(s.p, s.world).length > 0, `step ${n}: hero hurtbox never empty`);
    }
    assert.equal(mismatches, 0);
    // The uniform 0.5 px inset trims every part; a 1 px fitted part collapses (R-GAMEPLAY-4).
    const idle = worksSim('ZF'); idle.idle(300);
    const ih = heroState(idle.world), [pose, i] = choose(idle.world, ih);
    const exp = expected(idle.world, idle.p, ih, pose, i, ih.flip, false);
    assert.ok(sheetHurtBoxes('hero', pose, i).some(b => b.w === 1 || b.h === 1), 'idle fitted shapes include 1px extreme parts');
    assert.ok(exp.every(b => b.w > 0 && b.h > 0), 'uniform inset drops 1 px parts');
    assert.deepEqual(playerHurtBoxes(idle.p, idle.world), exp);
  } finally { Object.assign(ENV_OPTS, saved); }
});
