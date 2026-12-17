// NEW-r4-anim-a (row 161): the Room editor's "Add it to my work" conflict confirm ends the list
// of changed rooms with a period again (b2e2caf dropped it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');

test('NEW-r4-anim-a: Room editor conflict confirm has a period after the room list', () => {
  const m = /const take = confirm\(`You both changed these rooms: \$\{m\.conflicts\.join\(', '\)\}([^`]*)`\);/.exec(src);
  assert.ok(m, 'the conflict confirm message is present');
  assert.equal(m[1], '.\\n\\nOK = use your friend\'s version of them\\nCancel = keep yours (the rest of their work is still added)');
  const rooms = ['A1', 'B2'];
  const shown = `You both changed these rooms: ${rooms.join(', ')}${m[1]}`;
  assert.equal(shown, 'You both changed these rooms: A1, B2.\\n\\nOK = use your friend\'s version of them\\nCancel = keep yours (the rest of their work is still added)');
});
