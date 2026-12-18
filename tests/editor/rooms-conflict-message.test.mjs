// NEW-r4-anim-a (row 161): the Room editor's "Add it to my work" conflict confirm ends the list
// of changed rooms with a period again (b2e2caf dropped it).
// Wave 4 (V2-coverage-4): the native confirm() became the shared custom dialog
// (confirmAction) with explicit button labels — the period-after-the-list requirement is
// unchanged, as is the choice it offers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');

test('NEW-r4-anim-a: Room editor conflict confirm has a period after the room list', () => {
  const m = /const take = await confirmAction\(\{ title: 'You both changed these rooms', message: `Rooms changed in both files: \$\{m\.conflicts\.join\(', '\)\}([^`]*)`, confirmLabel: "Use your friend's version", cancelLabel: 'Keep mine' \}\);/.exec(src);
  assert.ok(m, 'the conflict confirm message is present (shared custom dialog)');
  assert.equal(m[1], '.\\n\\nUse your friend\'s version of those rooms, or keep yours? The rest of their work is still added either way.');
  const rooms = ['A1', 'B2'];
  const shown = `Rooms changed in both files: ${rooms.join(', ')}${m[1]}`;
  assert.equal(shown, 'Rooms changed in both files: A1, B2.\\n\\nUse your friend\'s version of those rooms, or keep yours? The rest of their work is still added either way.');
});
