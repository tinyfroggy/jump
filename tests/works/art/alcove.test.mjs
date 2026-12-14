// Keeper's Alcove (A4) scale animation: pure pan-drop / pointer-angle motion
// (js/works/art/astra/scale.js) plus the room clock freezing behind the
// Keeper dialogue and the bench rest, so the animation pauses with the room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scaleMotion } from '../../../js/works/art/astra/scale.js';
import { worksSim } from '../../support/works-kit.mjs';

const DROP0 = -7, ANGLE0 = -0.7, SETTLE = 3;

function near(actual, expected, label, eps = 1e-9) {
  assert.ok(Number.isFinite(actual), `${label}: not finite (${actual})`);
  assert.ok(Math.abs(actual - expected) <= eps, `${label}: expected ~${expected} ±${eps}, got ${actual}`);
}

test('scaleMotion returns exactly {drop, angle}, starting at -7px / -0.7rad', () => {
  assert.deepEqual(Object.keys(scaleMotion(0)).sort(), ['angle', 'drop']);
  near(scaleMotion(0).drop, DROP0, 'drop(0)');
  near(scaleMotion(0).angle, ANGLE0, 'angle(0)');
  // `reduced` defaults to false.
  const dflt = scaleMotion(0.4), explicit = scaleMotion(0.4, false);
  near(dflt.drop, explicit.drop, 'drop default reduced');
  near(dflt.angle, explicit.angle, 'angle default reduced');
});

test('pan and pointer overshoot slightly past zero before 3s', () => {
  let peakDrop = -Infinity, peakAngle = -Infinity;
  for (let i = 0; i < 3000; i++) {
    const t = i * 0.001, m = scaleMotion(t);
    assert.ok(Number.isFinite(m.drop), `drop(${t}) finite, got ${m.drop}`);
    assert.ok(Number.isFinite(m.angle), `angle(${t}) finite, got ${m.angle}`);
    peakDrop = Math.max(peakDrop, m.drop);
    peakAngle = Math.max(peakAngle, m.angle);
  }
  // Both cross to the far side of zero (overshoot)...
  assert.ok(peakDrop > 0, `drop overshoots past 0, peak ${peakDrop}`);
  assert.ok(peakAngle > 0, `angle overshoots past 0, peak ${peakAngle}`);
  // ...but only slightly: well under half the starting offset, not a full swing back.
  assert.ok(peakDrop < Math.abs(DROP0) / 2, `drop overshoot slight, peak ${peakDrop}`);
  assert.ok(peakAngle < Math.abs(ANGLE0) / 2, `angle overshoot slight, peak ${peakAngle}`);
});

test('both channels settle at exactly zero by 3s and stay there', () => {
  for (const t of [SETTLE, 3.001, 3.5, 4, 10, 100]) {
    const m = scaleMotion(t);
    assert.ok(m.drop === 0, `drop(${t}) exactly 0, got ${m.drop}`);
    assert.ok(m.angle === 0, `angle(${t}) exactly 0, got ${m.angle}`);
  }
});

test('reduced motion is always exactly zero', () => {
  for (const t of [0, 0.001, 0.25, 0.5, 1, 2.99, 3, 10]) {
    const m = scaleMotion(t, true);
    assert.ok(m.drop === 0, `reduced drop(${t}) exactly 0, got ${m.drop}`);
    assert.ok(m.angle === 0, `reduced angle(${t}) exactly 0, got ${m.angle}`);
  }
});

// Stand at a prop and press interact through the real prompt, as a player would.
function interactAt(s, ent) {
  s.place(ent.x, ent.bottom);
  s.p.grounded = false;
  s.step(10); // land, so interactable() can offer the prompt
  assert.ok(s.p.grounded, 'player grounded at the interactable');
  assert.ok(s.run.prompt, 'prompt offered');
  s.input.tap('interact');
  s.step(1);
}

// While a UI is open the room clock must not move; closing it resumes play.
function assertClockFrozenThenResumes(s, kind) {
  assert.equal(s.run.ui && s.run.ui.kind, kind, `${kind} UI open`);
  const roomT = s.run.roomT, time = s.run.time;
  s.step(240); // 2 s with the UI open
  assert.equal(s.run.roomT, roomT, `roomT frozen during ${kind}`);
  assert.equal(s.run.time, time, `run time frozen during ${kind}`);
  assert.equal(s.run.ui && s.run.ui.kind, kind, `${kind} UI still open`);
  s.input.tap('back');
  s.step(1);
  assert.equal(s.run.ui, null, `${kind} UI closed`);
  s.step(60);
  assert.ok(s.run.roomT > roomT, `roomT resumes after ${kind} (was ${roomT}, now ${s.run.roomT})`);
}

test('A4: room time freezes during Keeper dialogue', () => {
  const s = worksSim('A4');
  assert.equal(s.run.roomId, 'A4');
  const keeper = s.run.props.npcs.find(n => n.npc === 'keeper');
  assert.ok(keeper, 'A4 has the Keeper NPC');
  interactAt(s, keeper);
  assert.equal(s.run.ui && s.run.ui.npc, 'keeper', 'Keeper dialogue opened');
  assertClockFrozenThenResumes(s, 'dialog');
});

test('A4: room time freezes during bench rest', () => {
  const s = worksSim('A4');
  assert.equal(s.run.roomId, 'A4');
  const rest = s.run.props.rests[0];
  assert.ok(rest, 'A4 has a rest bench');
  interactAt(s, rest);
  assertClockFrozenThenResumes(s, 'rest');
});
