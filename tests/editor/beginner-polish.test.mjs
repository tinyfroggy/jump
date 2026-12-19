// Small Room editor truths a first-time user meets (V5-beginner-5, 6, 8, 9, 10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOUR_STEPS } from '../../editor/rooms/tour.js';
import { GLYPHS, toast } from '../../editor/shared/common.js';
import { resolveTilesKey } from '../../editor/shared/shortcut-table.js';
import { topInset, wholeZoom, centredAt } from '../../editor/rooms/fit-area.js';

const source = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('the tour promises no fixed number keys: your own enemy takes its number first (V5-beginner-5)', () => {
  assert.equal(resolveTilesKey('1', { ownFoes: ['1'] }).own, true, 'key 1 picks your enemy, not the first brush');
  assert.doesNotMatch(TOUR_STEPS[0].text, /number keys \d/i);
});

test('the footer calls a saved enemy yours, not new (V5-beginner-6)', () => {
  const src = source('editor/rooms/rooms.js');
  assert.doesNotMatch(src, /\(new enemy\)/);
  assert.match(src, /\(your enemy\)/);
});

test('the wake spawn is not tied to A1: a separate map has its own start room (V5-beginner-8)', () => {
  assert.doesNotMatch(GLYPHS.P.name, /A1/);
  assert.match(GLYPHS.P.name, /start room/);
});

test('Centre keeps the whole room below the floating toolbar (V5-beginner-9)', () => {
  const top = topInset(81, 132); // the measured stage and toolbar
  assert.ok(top > 51, 'the toolbar bottom plus some air');
  assert.equal(topInset(81, 0), 0, 'no toolbar, nothing taken');
  for (const [w, h] of [[480, 1904], [480, 272], [2720, 272], [1440, 2720]]) {
    const z = Math.min(4, wholeZoom(808, 786, top, w, h));
    const at = centredAt(808, 786, top, w * z, h * z);
    assert.ok(at.y >= top && at.y + h * z <= 786 && at.x >= 0 && at.x + w * z <= 808, `${w}x${h} inside the clear part`);
  }
  assert.match(source('editor/rooms/rooms.js'), /function fit\(\) \{[\s\S]{0,400}topInset\(r\.top, \$\('\.viewbar'\)/, 'fit() leaves room for the toolbar');
});

// A #toast and a page with or without an open modal dialog, enough for toast().
function fakePage({ modal }) {
  const calls = [];
  let open = false;
  const el = {
    textContent: '', offsetWidth: 0, classList: { add: () => {}, remove: () => {} },
    matches: () => open,
    showPopover: () => { open = true; calls.push('show'); },
    hidePopover: () => { open = false; calls.push('hide'); },
  };
  return { el, calls, document: { getElementById: () => el, querySelector: q => q === 'dialog:modal' && modal.open ? {} : null } };
}

test('a message shows above an open dialog, also one opened after an earlier message (V5-beginner-10)', () => {
  const modal = { open: false };
  const page = fakePage({ modal });
  const before = globalThis.document;
  globalThis.document = page.document;
  try {
    toast('one', 1);
    toast('two', 1);
    assert.deepEqual(page.calls, ['show'], 'it stays up without a dialog');
    modal.open = true;
    toast('three', 1);
    assert.deepEqual(page.calls, ['show', 'hide', 'show'], 're-entered the top layer above the dialog');
    assert.equal(page.el.popover, 'manual', 'Esc and outside clicks leave it alone');
  } finally { globalThis.document = before; }
  // the popover's own default box would pin it to the top of the screen
  assert.match(source('editor/shared/theme.css'), /#toast \{[^}]*top: auto; right: auto; margin: 0/);
});
