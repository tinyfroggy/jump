// w7-dead-frames (row 218): every drawn animation frame is shown at the moment it was drawn for,
// or proven a genuine spare and no longer baked. Covers the Stitch Matron lunge, the Bell Hound
// leap, the Revenant spare all[9], and the reachable hero / hero-armed sheet states.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { loadCast, allArtSheets } from '../../../tools/works/art/cast.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { POSE_TUNING } from '../../../js/chapter/pose-tuning.js';
import { MOVE } from '../../../js/config.js';
import { computeArcVelocity } from '../../../js/entities/ai.js';
import { hurtBoxes, sheetHurtBoxes } from '../../../js/entities/hitboxes.js';
import { poseOf as matronPose, MT as MATRON } from '../../../js/works/bosses/matron.js';
import { houndPose } from '../../../js/works/art/astra/foe-motion.js';
import { revenantPose, revenantSheetPose } from '../../../js/works/art/actors/revenant.js';
import { choose, POSES } from '../../../js/entities/hero-pose.js';
import { SWORD } from '../../../js/tuning.js';

const SOLVE_STEP = Math.max(1 / 120, SWORD.slashTime / 24);

const cast = await loadCast();
const sheets = allArtSheets(cast);

const keyBoxes = boxes => JSON.stringify(boxes.map(b => [+b.x.toFixed(3), +b.y.toFixed(3), +b.w.toFixed(3), +b.h.toFixed(3)]));
const placeRects = (rects, ax, ay, ox, oy, flip = false) => rects.map(r => {
  const x0 = r.x - ox, x1 = r.x + r.w - ox, y0 = r.y - oy, y1 = r.y + r.h - oy;
  return { x: flip ? ax - x1 : ax + x0, y: ay + y0, w: x1 - x0, h: y1 - y0 };
});

test('Matron lunge plays all 8 drawn frames once over the lunge duration and its hurtbox follows each frame', () => {
  const dur = MATRON.lunge.hot;
  const seen = [];
  for (let k = 0; k <= 240; k++) seen.push(matronPose({ state: 'lunge', phase: 1, t: dur * k / 240 }, 42).i);
  assert.equal(seen[0], 0, 'lunge starts on frame 0');
  assert.equal(seen.at(-1), 7, 'lunge ends on frame 7');
  for (let k = 1; k < seen.length; k++) assert.ok(seen[k] >= seen[k - 1], `lunge frame never wraps backwards at ${k}`);
  assert.deepEqual([...new Set(seen)], [0, 1, 2, 3, 4, 5, 6, 7], 'every lunge frame is played');
  const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
  for (let i = 0; i < 8; i++) {
    const t = dur * (i + 0.5) / 8;
    const st = { A, bx: 100, face: 1, phase: 1, state: 'lunge', t };
    assert.equal(matronPose(st, t).i, i, `frame ${i} at t=${t.toFixed(3)}`);
    const e = { kind: 'mt_body', x: 88, y: 118, w: 24, h: 30, dir: 1, boss: st };
    const got = hurtBoxes(e, { t });
    const want = placeRects(sheetHurtBoxes('matron', 'lunge', i), Math.round(st.bx), Math.round(A.floorY), 62, 124);
    assert.equal(keyBoxes(got), keyBoxes(want), `lunge[${i}] hurtbox uses the shown frame`);
  }
  const saved = ENV_OPTS.reduceMotion;
  try {
    ENV_OPTS.reduceMotion = true;
    for (const t of [0, 0.05, dur * 0.5, dur]) assert.equal(matronPose({ state: 'lunge', t }, 9).i, 0, 'Reduce Motion keeps its steady frame 0');
  } finally { ENV_OPTS.reduceMotion = saved; }
  assert.equal(dur, POSE_TUNING.matron && POSE_TUNING.matron.lungeHot, 'the simulation and pose picker share one lunge duration');
});

test('Hound leap plays its 4 frames through the nav-leap arc by vy/time and its hurtbox follows each frame', () => {
  const arc = computeArcVelocity(0, 0, 80, 0);
  const stage = { 0: 0, 2: 1, 1: 2, 3: 3 };
  const seen = [];
  for (let k = 0; k <= 120; k++) {
    const t = arc.t * k / 120, vy = arc.vy + MOVE.gravity * t;
    const p = houndPose({ state: 'stalk', grounded: false, vy, _navLeap: { mode: 'leap', t } }, false);
    assert.equal(p.state, 'leap');
    seen.push(p.frame);
  }
  assert.deepEqual([...new Set(seen)], [0, 2, 1, 3], 'early rise, late rise, early fall, late fall in arc order');
  for (let k = 1; k < seen.length; k++) assert.ok(stage[seen[k]] >= stage[seen[k - 1]], `leap phase never runs backwards at ${k}`);
  // Hurtbox follows the shown frame for every phase.
  const samples = [[0.05, -180, 0], [0.20, -45, 2], [0.27, 15, 1], [0.42, 150, 3]];
  for (const [t, vy, wantFrame] of samples) {
    const e = { kind: 'wk_hound', x: 80, y: 60, w: 30, h: 22, dir: 1, state: 'stalk', grounded: false, vy, _navLeap: { mode: 'leap', t } };
    const p = houndPose(e, false);
    assert.equal(p.frame, wantFrame, `leap frame at t=${t} vy=${vy}`);
    const got = hurtBoxes(e, { t: 0 });
    const want = placeRects(sheetHurtBoxes('wk_hound', p.state, p.frame), Math.round(e.x + e.w / 2), Math.round(e.y + e.h), 44, 64);
    assert.equal(keyBoxes(got), keyBoxes(want), `leap[${p.frame}] hurtbox uses the shown frame`);
  }
  // Reduced motion keeps its steady falling frame 1.
  const reduced = new Set();
  for (const [t, vy] of samples) reduced.add(houndPose({ state: 'stalk', grounded: false, vy, _navLeap: { mode: 'leap', t } }, true).frame);
  assert.deepEqual([...reduced], [1]);
});

test('Revenant all[9] is a proven spare aliased to swing frame all[18], never selected and never baked separately', () => {
  const sh = sheets.wk_revenant;
  assert.equal(sh.frame('all', 9) === sh.frame('all', 18), true, 'all[9] resolves to the same baked canvas as all[18]');
  const cuts = ['cleave', 'rise', 'thrust', 'sweep', 'rend'];
  const states = ['walk', 'rest', 'blinkOut', 'blinkIn', 'phase', 'aim', 'beam', 'recover', 'slashWind', 'slash'];
  const selected = new Set();
  for (const state of states) for (const cut of cuts) for (const k of [0, 0.25, 0.5, 0.75, 0.99]) for (const worldT of [0, 3.7]) {
    const e = { state, cut, stateT: k * 0.4, t: k * 0.4, windT: 0.4, slashT: 0.4, blinkT: 0.4, after: 'slash', animT: k, vx: 10, grounded: true, hot: false };
    const f = revenantPose(e);
    assert.ok(Number.isInteger(f) && f >= 0 && f < 44);
    selected.add(f);
    assert.notEqual(f, 9, `revenantPose never selects spare frame 9 (${state} ${cut} ${k})`);
    assert.equal(revenantSheetPose(e).frame, f);
  }
  assert.ok(selected.has(16) && selected.has(20) && selected.has(14), 'the real swing / follow-through frames remain selected');
});

test('hero sheets bake only the reachable poses: the 34 spare hero-armed poses and unarmed cut are removed', () => {
  const expectedHero = {
    idle: POSES.idle, run: POSES.run, push: POSES.push, jump: POSES.jump, apex: POSES.apex,
    fall: POSES.fall, land: POSES.land, recover: POSES.recover, wall: POSES.wall, hook: POSES.hook,
    dash: POSES.dash, brace: POSES.brace, hit: POSES.hit, recoil: POSES.recoil, rest: POSES.rest,
    death: POSES.death,
  };
  const expectedArmed = { brace: POSES.brace, cut: POSES.cut, hit: POSES.hit, recoil: POSES.recoil, rest: POSES.rest };
  assert.deepEqual(sheets.hero.states, expectedHero, 'hero sheet holds every unarmed pose except cut');
  assert.deepEqual(sheets['hero-armed'].states, expectedArmed, 'hero-armed sheet holds only brace/cut/hit/recoil/rest');
  const armedFrames = Object.values(expectedArmed).reduce((a, b) => a + b, 0);
  const spareFrames = Object.values(POSES).reduce((a, b) => a + b, 0) - armedFrames;
  assert.equal(spareFrames, 34, '34 hero-armed poses are genuine spares (not baked/warmed)');
  // choose() with a live slash (armed) only ever returns poses in the armed sheet; without a
  // slash it never returns cut.
  const world = { works: { roomId: 'A1' }, t: 1, sword: {} };
  const base = { pose: 'idle', t: 0, hurt: 0, slash: null, grounded: true, landT: 9, airT: 9, vy: 0, speed: 0, x: 100, bottom: 120, flip: false, launch: null, landing: null };
  const armedKeys = new Set(Object.keys(expectedArmed));
  for (const pose of Object.keys(POSES)) for (let n = 0; n < 12; n++) {
    const t = n * SOLVE_STEP;
    const [upose, ui] = choose(world, { ...base, pose, hurt: 0, slash: { t, ang: 0, flip: false } });
    assert.ok(armedKeys.has(upose), `armed pose ${pose} t=${t.toFixed(3)} chooses ${upose}`);
    assert.ok(ui >= 0 && ui < expectedArmed[upose], `armed frame ${ui} inside ${upose}`);
    if (pose !== 'cut') {
      const [npose] = choose(world, { ...base, pose, hurt: 0.9 * (n % 2), slash: null });
      assert.notEqual(npose, 'cut', `unarmed pose ${pose} never chooses cut`);
      assert.ok(npose in expectedHero, `unarmed pose ${pose} chooses ${npose} in the hero sheet`);
    }
  }
  for (let n = 0; n < 10; n++) {
    const hurt = 0.88 + n * 0.012;
    for (const slash of [null, { t: 0.05, ang: 0, flip: false }]) {
      const [pose] = choose(world, { ...base, hurt, slash });
      if (slash) assert.ok(armedKeys.has(pose), `armed hurt ${hurt.toFixed(3)} chooses ${pose}`);
      else assert.ok(pose in expectedHero, `unarmed hurt ${hurt.toFixed(3)} chooses ${pose}`);
    }
  }
});
