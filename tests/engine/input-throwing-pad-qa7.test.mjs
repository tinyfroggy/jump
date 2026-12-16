// B7-1: a gamepad whose property accessors (or array elements, or axis values)
// throw when read must degrade to "no pad" for that poll, not throw out of
// poll(). poll() runs first in every step (js/main.js), so a throw there
// aborts the step before the simulation: the frame freezes and keyboard
// control dies too (campaign 7 browser probe: world.t never advanced while
// such a pad was present). Only the getGamepads() call was guarded; the
// reads of connected/axes/buttons/button fields/id/etc. were not.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs'; // installs localStorage / document stubs
import { Input } from '../../js/core/input.js';

globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', {
  configurable: true, writable: true,
  value: { getGamepads: () => [] },
});

const PAD_CODES = [
  'PadA', 'PadB', 'PadX', 'PadY', 'PadLB', 'PadRB', 'PadLT', 'PadRT',
  'PadBack', 'PadStart', 'PadUp', 'PadDown', 'PadLeft', 'PadRight',
  'PadStickLeft', 'PadStickRight', 'PadStickUp', 'PadStickDown',
];

function makeInput(getGamepads) {
  globalThis.navigator.getGamepads = getGamepads;
  const canvas = { addEventListener: () => {} };
  return new Input(canvas, { now: () => 0 });
}

const evil = (obj, prop, msg) => {
  Object.defineProperty(obj, prop, { get() { throw new Error(msg); } });
  return obj;
};

function healthyPad() {
  return {
    id: 'healthy', index: 0, connected: true, mapping: 'standard', timestamp: 1,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

// Each variant makes exactly one read inside poll() throw.
const variants = [
  ['connected getter throws', () => [evil({ id: 'x', index: 0, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: [] }, 'connected', 'evil connected')]],
  ['axes getter throws', () => [evil({ ...healthyPad(), id: 'x' }, 'axes', 'evil axes')]],
  ['buttons getter throws', () => [evil({ ...healthyPad(), id: 'x' }, 'buttons', 'evil buttons')]],
  ['mapping getter throws', () => [evil(healthyPad(), 'mapping', 'evil mapping')]],
  ['id getter throws', () => [evil(healthyPad(), 'id', 'evil id')]],
  ['index getter throws', () => [evil(healthyPad(), 'index', 'evil index')]],
  ['timestamp getter throws', () => [evil(healthyPad(), 'timestamp', 'evil timestamp')]],
  ['button pressed getter throws', () => { const p = healthyPad(); p.buttons = [evil({}, 'pressed', 'evil pressed')]; return [p]; }],
  ['button value getter throws', () => { const p = healthyPad(); p.buttons = [{ pressed: false, value: 0 }, evil({}, 'value', 'evil value')]; return [p]; }],
  ['axes element getter throws', () => { const p = healthyPad(); const axes = [0, 0, 0, 0]; evil(axes, '0', 'evil axis 0'); p.axes = axes; return [p]; }],
  ['buttons element getter throws', () => { const p = healthyPad(); const buttons = [{ pressed: false, value: 0 }]; evil(buttons, '0', 'evil button 0'); p.buttons = buttons; return [p]; }],
  ['axis value with throwing valueOf', () => { const p = healthyPad(); p.axes = [{ valueOf() { throw new Error('evil valueOf'); } }, 0, 0, 0]; return [p]; }],
  ['second pad connected getter throws (first disconnected)', () => [
    { ...healthyPad(), connected: false },
    evil({ id: 'x', index: 1, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: [] }, 'connected', 'evil connected'),
  ]],
];

for (const [name, getGamepads] of variants) {
  test(`B7-1: throwing pad (${name}) degrades to no pad and keyboard survives`, () => {
    const input = makeInput(getGamepads);
    input.press('KeyD'); // keyboard held, as when the player is walking right
    assert.doesNotThrow(() => { input.poll(); input.poll(); input.poll(); }, 'poll must not throw');
    assert.ok(input.held('right'), 'held keyboard key must survive');
    for (const code of PAD_CODES) assert.equal(input.down.has(code), false, `no phantom/stuck ${code}`);
    assert.equal(input.pad, null, 'pad snapshot cleared (degraded to no pad)');
  });
}

test('B7-1: a throwing pad clears pad codes pressed by an earlier healthy pad (no stuck pad input)', () => {
  const input = makeInput(() => [healthyPad()]);
  input.down.add('PadA'); // as if the healthy poll below pressed it; poll again for real
  const healthy = healthyPad();
  healthy.buttons[0] = { pressed: true, value: 1 }; // PadA held
  globalThis.navigator.getGamepads = () => [healthy];
  assert.doesNotThrow(() => input.poll());
  assert.ok(input.down.has('PadA'), 'healthy pad press registered');
  globalThis.navigator.getGamepads = () => [evil(healthyPad(), 'axes', 'evil axes')];
  assert.doesNotThrow(() => input.poll(), 'poll must not throw once the pad turns evil');
  assert.equal(input.down.has('PadA'), false, 'stale pad code dropped');
  assert.equal(input.pad, null, 'pad snapshot cleared');
});

test('B7-1: play recovers without reload when the throwing pad is replaced by a healthy one', () => {
  const input = makeInput(() => [evil(healthyPad(), 'buttons', 'evil buttons')]);
  assert.doesNotThrow(() => input.poll());
  assert.equal(input.pad, null);
  const healthy = healthyPad();
  healthy.buttons[0] = { pressed: true, value: 1 }; // PadA held
  healthy.axes[0] = 1; // left stick right
  globalThis.navigator.getGamepads = () => [healthy];
  assert.doesNotThrow(() => input.poll());
  assert.ok(input.down.has('PadA'), 'healthy pad registers again');
  assert.ok(input.held('right'), 'stick right registers again');
  assert.equal(input.pad.id, 'healthy', 'pad snapshot is the healthy pad');
});
