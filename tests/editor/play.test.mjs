// The editors' play key (editor/shared/common.js): P starts the game from the Room and Art editors.
// It must not fire while typing, must not be swallowed by a dropdown or checkbox that keeps the
// focus after a click, and must open the game tab before waiting for the save (browsers such as
// Firefox block a tab opened after an await).
import test from 'node:test';
import assert from 'node:assert/strict';
import { isTyping, isPlayKey, openPlay, PLAY_TAB } from '../../editor/shared/common.js';

// A stand-in element: `tag` plus the selectors it is inside of.
const el = (tag, { type, inside = [] } = {}) => ({
  tagName: tag.toUpperCase(), type,
  closest: sel => sel.split(',').map(s => s.trim()).some(s => s === tag || inside.includes(s)) ? { type } : null,
});
const key = (k, target, mods = {}) => ({ key: k, target, ctrlKey: false, metaKey: false, altKey: false, ...mods });

test('editor play key: P fires on the page, a dropdown, a checkbox or a button, never while typing', () => {
  for (const t of [el('canvas'), el('select'), el('input', { type: 'checkbox' }), el('button'), el('input', { type: 'range' })]) {
    assert.equal(isTyping(t), false, t.tagName);
    assert.ok(isPlayKey(key('p', t)), `p on ${t.tagName} ${t.type || ''}`);
    assert.ok(isPlayKey(key('P', t)), `P (Shift or Caps Lock) on ${t.tagName}`);
  }
  for (const t of [el('input', { type: 'text' }), el('input', { type: 'number' }), el('input', {}), el('textarea'), el('button', { inside: ['dialog'] })]) {
    assert.equal(isTyping(t), true, `${t.tagName} ${t.type || ''}`);
    assert.equal(isPlayKey(key('p', t)), false);
  }
  assert.equal(isPlayKey(key('p', el('canvas'), { ctrlKey: true })), false, 'Ctrl+P is the browser\'s print');
  assert.equal(isPlayKey(key('o', el('canvas'))), false);
});

// A stand-in browser window that records tabs.
function fakeWindow() {
  const opened = [];
  const win = {
    location: { href: 'http://127.0.0.1:8080/editor/rooms/#room=A9' },
    open(url, name) {
      const tab = { closed: false, location: { href: url || 'about:blank' }, document: { title: '', body: { textContent: '' } } };
      opened.push({ url, name, tab });
      return tab;
    },
  };
  return { win, opened };
}

test('editor play key: with nothing to save the game opens at once in the play tab', async () => {
  const { win, opened } = fakeWindow();
  assert.equal(await openPlay('../../?playtest=A9', null, win), true);
  assert.deepEqual(opened.map(o => [o.url, o.name]), [['http://127.0.0.1:8080/?playtest=A9', PLAY_TAB]]);
});

test('editor play key: the tab opens before the save, and goes to the game only when the save works', async () => {
  const { win, opened } = fakeWindow();
  let release;
  const saving = new Promise(r => { release = r; });
  const run = openPlay('../../?playtest=A9&from=A1', () => saving, win);
  // Still saving: the tab is already open (the key press still counts), and says what is happening.
  assert.equal(opened.length, 1);
  assert.match(opened[0].tab.document.body.textContent, /Saving/);
  release(true);
  assert.equal(await run, true);
  assert.equal(opened.length, 1, 'no second tab');
  assert.equal(opened[0].tab.location.href, 'http://127.0.0.1:8080/?playtest=A9&from=A1');

  const bad = fakeWindow();
  assert.equal(await openPlay('../../?playtest=A9', async () => false, bad.win), false);
  assert.equal(bad.opened[0].tab.location.href, 'about:blank', 'a failed save never starts the game');
  assert.match(bad.opened[0].tab.document.body.textContent, /found problems/);
});

test('editor play key: a play tab that already runs the game is not written over while saving', async () => {
  const { win, opened } = fakeWindow();
  const open = win.open;
  win.open = (url, name) => { const t = open(url, name); t.location.href = 'http://127.0.0.1:8080/?playtest=A2'; return t; };
  assert.equal(await openPlay('../../?playtest=A9', async () => true, win), true);
  assert.equal(opened[0].tab.document.body.textContent, '', 'the running game is untouched');
  assert.equal(opened[0].tab.location.href, 'http://127.0.0.1:8080/?playtest=A9');
});
