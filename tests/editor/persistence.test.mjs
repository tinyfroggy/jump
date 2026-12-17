// Persistence lane (PER-*): a server that comes back is seen again, cancelling a file
// picker settles its promise, the solo-page unsaved guard reads the shared #state wording,
// and the Bosses editor does not mark saved over edits made during its save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');

test('PER-4: a failed server ping is not cached for the page lifetime — the next check sees the server back', async () => {
  const { serverUp, stateSaysUnsaved } = await import('../../editor/shared/common.js');
  const native = globalThis.fetch;
  let down = true;
  globalThis.fetch = async () => {
    if (down) throw new TypeError('Failed to fetch');
    return { ok: true, json: async () => ({ ok: true }) };
  };
  try {
    assert.equal(await serverUp(true), false, 'server down at first ping');
    down = false;
    assert.equal(await serverUp(), true, 'same session, no force: a down answer is re-pinged, not remembered (PER-4)');
    down = true;
    assert.equal(await serverUp(true), false, 'forced re-check sees the server stop (BEG-7)');
    assert.equal(stateSaysUnsaved('● unsaved changes'), true);
    assert.equal(stateSaysUnsaved('● not saved: see Checks'), true);
    assert.equal(stateSaysUnsaved('saved'), false);
  } finally { globalThis.fetch = native; }
});

test('PER-10: cancelling a file picker settles pickFile with null instead of pending forever', async () => {
  const { pickFile } = await import('../../editor/shared/common.js');
  const listeners = {};
  let input = null;
  globalThis.window = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; },
  };
  globalThis.document = {
    createElement: () => {
      input = { type: '', accept: '', files: [], click() {} };
      return input;
    },
  };
  try {
    const cancelled = pickFile('.json');
    assert.equal(typeof input.oncancel, 'function', 'the picker has a cancel handler');
    input.oncancel();
    assert.equal(await Promise.race([cancelled, new Promise(r => setTimeout(() => r('pending'), 300))]), null, 'cancel resolves null');

    const focused = pickFile('.json');
    assert.equal(typeof listeners.focus, 'function', 'a window-focus fallback is armed for engines without cancel');
    listeners.focus();
    assert.equal(await Promise.race([focused, new Promise(r => setTimeout(() => r('pending'), 900))]), null, 'focus with no file chosen resolves null');
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('PER-8/PER-9: solo editors get the unsaved guard from embed.js; Bosses keeps dirty over in-flight edits', () => {
  const embed = srcOf('editor/shared/embed.js');
  assert.match(embed, /addEventListener\('beforeunload'/, 'embed.js (loaded by every editor page) installs the guard');
  assert.match(embed, /getElementById\('state'\)/, 'the guard reads the shared #state footer wording');
  assert.match(embed, /unsaved\|not saved/i, 'the guard triggers on the unsaved/not-saved states');
  const bosses = srcOf('editor/bosses/bosses.js');
  assert.match(bosses, /const mark = changeCount;/, 'Bosses captures its change counter at save start');
  assert.match(bosses, /changeCount !== mark/, 'Bosses only clears dirty when nothing changed during the save (PER-9)');
});
