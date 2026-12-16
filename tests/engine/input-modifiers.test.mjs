// B5-1: browser modifier combos (Ctrl/Meta/Alt) must not leak into game actions.
// Ctrl+S is Save Page and Ctrl+F is Find in the browser; the game must leave those
// keys to the browser instead of also acting on the unmodified code (KeyS interact,
// KeyF fire). Shift alone is exempt: ShiftLeft/ShiftRight are the sword binding.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs'; // installs localStorage / document stubs
import { Input } from '../../js/core/input.js';

const winHandlers = {};
globalThis.addEventListener = (type, fn) => { winHandlers[type] = fn; };
globalThis.document.addEventListener = () => {};

function makeInput() {
  const canvas = { addEventListener: () => {} };
  const input = new Input(canvas);
  const keydown = ev => {
    let prevented = false;
    winHandlers.keydown({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, preventDefault: () => { prevented = true; }, ...ev });
    return prevented;
  };
  return { input, keydown };
}

test('B5-1: Ctrl/Meta/Alt-modified keys do not press game actions', () => {
  const { input, keydown } = makeInput();
  assert.equal(typeof winHandlers.keydown, 'function', 'Input registers a keydown handler');

  keydown({ code: 'KeyS', ctrlKey: true }); // Ctrl+S: browser Save Page
  assert.equal(input.pressed('interact'), false, 'Ctrl+S does not open the rest/interact action');
  assert.equal(input.down.has('KeyS'), false, 'Ctrl+S is not held as KeyS');

  keydown({ code: 'KeyF', metaKey: true }); // Cmd/Ctrl+F: browser Find
  assert.equal(input.pressed('fire'), false, 'Meta+F does not fire');

  keydown({ code: 'KeyD', altKey: true });
  assert.equal(input.pressed('right'), false, 'Alt+D does not move right');

  keydown({ code: 'Space', ctrlKey: true });
  assert.equal(input.pressed('jump'), false, 'Ctrl+Space does not jump');
});

test('B5-1 guard: unmodified keys and Shift (sword) still press game actions', () => {
  const { input, keydown } = makeInput();

  keydown({ code: 'KeyS' });
  assert.equal(input.pressed('interact'), true, 'plain KeyS still interacts');
  input.endStep();
  input.clearHeld();

  keydown({ code: 'ShiftLeft', shiftKey: true });
  assert.equal(input.pressed('sword'), true, 'ShiftLeft (a modified event by itself) still swords');
});
