// B6-2: a connected gamepad whose axes/buttons are missing or non-iterable must not
// freeze the frame loop. poll() runs before stepGame, so a throw there kills keyboard
// control too. A malformed pad is ignored like the other pad failures poll() already
// survives (getGamepads throwing, null, short arrays, NaN axes, null button entries).
import test from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs'; // installs localStorage / document stubs
import { Input } from '../../js/core/input.js';

globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', {
  configurable: true, writable: true,
  value: { getGamepads: () => [] },
});

function makeInput(pad) {
  globalThis.navigator.getGamepads = () => [pad];
  const canvas = { addEventListener: () => {} };
  return new Input(canvas, { now: () => 0 });
}

const base = { id: 'x', index: 0, connected: true, timestamp: 1 };
const variants = [
  ['standard mapping, axes undefined', { ...base, mapping: 'standard', buttons: [] }],
  ['non-standard mapping, axes undefined', { ...base, mapping: 'xyz', buttons: [] }],
  ['axes null', { ...base, mapping: 'standard', axes: null, buttons: [] }],
  ['buttons undefined', { ...base, mapping: 'standard', axes: [0, 0, 0, 0] }],
  ['buttons null', { ...base, mapping: 'standard', axes: [0, 0, 0, 0], buttons: null }],
  ['axes is a non-iterable object', { ...base, mapping: 'standard', axes: { 0: 1, length: 4 }, buttons: [] }],
  ['buttons is a non-array object', { ...base, mapping: 'standard', axes: [0, 0, 0, 0], buttons: {} }],
  ['axes and buttons both undefined', { ...base, mapping: 'standard' }],
];

for (const [name, pad] of variants) {
  test(`B6-2: malformed pad (${name}) does not throw and keyboard input survives`, () => {
    const input = makeInput(pad);
    input.press('KeyD'); // keyboard held, as when the player is simply walking right
    assert.doesNotThrow(() => { input.poll(); input.poll(); input.poll(); }, 'poll must not throw');
    assert.ok(input.held('right'), 'held keyboard key must survive a malformed pad poll');
    assert.equal(input.down.has('PadA'), false, 'no phantom pad codes from a malformed pad');
    assert.ok(Array.isArray(input.pad.axes), 'pad snapshot axes is always an array');
    assert.ok(Array.isArray(input.pad.buttons), 'pad snapshot buttons is always an array');
  });
}

test('B6-2: a malformed pad clears pad codes pressed by an earlier healthy pad (no stuck pad input)', () => {
  const healthy = {
    ...base, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  healthy.buttons[0] = { pressed: true, value: 1 }; // PadA held
  const input = makeInput(healthy);
  input.poll();
  assert.ok(input.down.has('PadA'), 'healthy pad press registered');
  globalThis.navigator.getGamepads = () => [{ ...base, mapping: 'standard', buttons: [] }]; // axes now missing
  assert.doesNotThrow(() => input.poll());
  assert.equal(input.down.has('PadA'), false, 'stale pad code dropped when the pad goes malformed');
});
