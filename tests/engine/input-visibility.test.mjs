// B2-1: held keyboard/mouse input must not stay stuck after a tab switch.
// A tab switch fires visibilitychange (hidden) with no window blur and the keyup goes to the
// other tab, so the Input must clear held input when the document becomes hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs'; // installs localStorage / document stubs
import { Input } from '../../js/core/input.js';

const winHandlers = {};
const docHandlers = {};
globalThis.addEventListener = (type, fn) => { winHandlers[type] = fn; };
globalThis.document.addEventListener = (type, fn) => { docHandlers[type] = fn; };
globalThis.document.hidden = false;

function makeInput() {
  const canvasHandlers = {};
  const canvas = { addEventListener: (type, fn) => { canvasHandlers[type] = fn; } };
  const input = new Input(canvas);
  return { input, winHandlers, docHandlers, canvasHandlers };
}

test('B2-1: becoming hidden clears held keyboard and mouse input (no blur needed)', () => {
  const { input } = makeInput();
  input.press('KeyD');
  input.press('Mouse0');
  input.press('Mouse2');
  assert.ok(input.held('right'), 'KeyD held before hide');
  assert.ok(input.held('fire'), 'Mouse0 held before hide');

  assert.equal(typeof docHandlers.visibilitychange, 'function',
    'Input registers a visibilitychange handler');
  globalThis.document.hidden = true;
  docHandlers.visibilitychange();
  assert.equal(input.down.has('KeyD'), false, 'keyboard input cleared on hide');
  assert.equal(input.down.has('Mouse0'), false, 'mouse button cleared on hide');
  assert.equal(input.down.has('Mouse2'), false, 'right mouse button cleared on hide');
  assert.equal(input.held('right'), false);
  assert.equal(input.held('fire'), false);
  globalThis.document.hidden = false;
});

test('B2-1: becoming visible does not clear input held on the visible page', () => {
  const { input } = makeInput();
  input.press('KeyD');
  globalThis.document.hidden = false;
  assert.equal(typeof docHandlers.visibilitychange, 'function');
  docHandlers.visibilitychange();
  assert.ok(input.down.has('KeyD'), 'still-held key survives a visibilitychange to visible');
});

// B3-2: a press made just before blur/hide must not fire after the player returns.
// justPressed is normally cleared by endStep(), but no steps run while the tab is
// hidden/frozen, so clearHeld() (blur / hidden) must drop it — and wheel — too.
test('B3-2: blur clears a not-yet-consumed press and wheel (no stale input on return)', () => {
  const { input } = makeInput();
  input.press('Enter');
  input.press('Space');
  input.wheel = 3;
  assert.ok(input.pressed('confirm'), 'Enter is a pending confirm before blur');
  assert.equal(typeof winHandlers.blur, 'function');
  winHandlers.blur();
  assert.equal(input.down.has('Enter'), false, 'held Enter cleared');
  assert.equal(input.pressed('confirm'), false, 'pending confirm must not survive blur');
  assert.equal(input.pressed('jump'), false, 'pending Space jump must not survive blur');
  assert.equal(input.wheel, 0, 'pending wheel delta must not survive blur');
});

test('B3-2: becoming hidden clears a not-yet-consumed press and wheel', () => {
  const { input } = makeInput();
  input.press('Space');
  input.wheel = -2;
  globalThis.document.hidden = true;
  docHandlers.visibilitychange();
  globalThis.document.hidden = false;
  assert.equal(input.pressed('jump'), false, 'pending jump must not survive going hidden');
  assert.equal(input.wheel, 0, 'pending wheel delta must not survive going hidden');
});

test('B2-1: window blur still clears held input (regression guard)', () => {
  const { input } = makeInput();
  input.press('KeyD');
  assert.equal(typeof winHandlers.blur, 'function');
  winHandlers.blur();
  assert.equal(input.down.has('KeyD'), false);
});
