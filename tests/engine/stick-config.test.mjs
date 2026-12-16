// S2-9: the saved stick tuning record (jump.stick) must be range-checked field by field.
// An out-of-range deadzone used to kill right-stick aim (999) or produce a NaN aim
// direction at neutral (-5). Driven through the real Input + mocked pad pipeline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { padInput } from '../support/padenv.mjs';
import { STICK_DEFAULTS } from '../../js/core/stick.js';

const LS = globalThis.localStorage;
const loadWith = text => {
  LS.clear();
  if (text !== null) LS.setItem('jump.stick', text);
  return padInput({ mapping: 'standard', axes: 4 }, undefined);
};

test('S2-9: an out-of-range deadzone falls back to the default and aim still engages', () => {
  for (const bad of [999, -5, 9.15]) {
    const env = loadWith(JSON.stringify({ deadzone: bad }));
    assert.equal(env.input.stick.cfg.deadzone, STICK_DEFAULTS.deadzone, `deadzone ${bad} -> default`);
    env.stick(1, 0); env.poll(8);
    assert.equal(env.input.stick.active, true, `deadzone ${bad}: a full push engages aim`);
    assert.ok(Number.isFinite(env.input.stick.dir.x) && Number.isFinite(env.input.stick.dir.y), 'finite aim direction');
    env.stick(0, 0); env.poll(8);
    assert.ok(env.input.stick.dir && Number.isFinite(env.input.stick.dir.x) && Number.isFinite(env.input.stick.dir.y),
      `deadzone ${bad}: neutral aim direction is finite, never NaN`);
  }
  LS.clear();
});

test('S2-9: stick fields are validated individually; valid tuning and legacy mode survive', () => {
  const partial = loadWith(JSON.stringify({ deadzone: 0.2, hysteresis: 'x', outer: null, guard: 'y', guardMs: 'z' }));
  assert.equal(partial.input.stick.cfg.deadzone, 0.2, 'a valid deadzone is kept');
  assert.equal(partial.input.stick.cfg.hysteresis, STICK_DEFAULTS.hysteresis);
  assert.equal(partial.input.stick.cfg.outer, STICK_DEFAULTS.outer);
  assert.equal(partial.input.stick.cfg.guard, STICK_DEFAULTS.guard);
  assert.equal(partial.input.stick.cfg.guardMs, STICK_DEFAULTS.guardMs);

  const hyst = loadWith(JSON.stringify({ deadzone: 0.15, hysteresis: 5 }));
  assert.equal(hyst.input.stick.cfg.hysteresis, STICK_DEFAULTS.hysteresis, 'hysteresis beyond the deadzone is rejected');

  const legacy = loadWith(JSON.stringify({ deadzone: 0.35, hysteresis: 0, outer: 1, guard: 0, guardMs: 0, legacy: true }));
  assert.equal(legacy.input.stick.cfg.deadzone, 0.35);
  assert.equal(legacy.input.stick.cfg.legacy, true, 'the legacy pipeline flag survives');
  LS.clear();
});
