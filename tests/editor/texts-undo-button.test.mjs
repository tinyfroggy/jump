// V3-coverage-2: in the Writing editor, "Undo my change" must appear as soon as the text
// differs — while still typing, without stealing focus or the caret. texts.js used to only
// render the button inside renderEditor(), which setEdit() deliberately never calls per
// keystroke; the fix syncs just that button in the links row from setEdit and never touches
// the textarea element.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../editor/texts/texts.js', import.meta.url), 'utf8');

test('V3-coverage-2: typing syncs the Undo button in place, textarea untouched', () => {
  assert.match(src, /function syncUndoButton\(e\)/, 'a dedicated sync exists');
  assert.match(src, /edits\.has\(e\.key\) && !btn\) row\.append\(undoChangeButton\(e\)\)/, 'button appears the moment an edit exists');
  assert.match(src, /!edits\.has\(e\.key\) && btn\) btn\.remove\(\)/, 'and goes away when the edit is gone');
  assert.match(src, /id: 'editorLinks'/, 'the links row is addressable without re-rendering the panel');
  // setEdit must call the sync and must NOT re-render the editor (that would replace the
  // textarea under the caret on every keystroke).
  const setEditBody = /function setEdit\(e, patch\) \{([\s\S]*?)\n\}/.exec(src)?.[1] || '';
  assert.match(setEditBody, /syncUndoButton\(e\)/, 'setEdit syncs the button per keystroke');
  assert.doesNotMatch(setEditBody, /renderEditor\(\)/, 'setEdit never re-renders the panel (caret-safe)');
  assert.match(src, /'data-undo-change': ''/, 'the synced button is the same undo button renderEditor builds');
});
