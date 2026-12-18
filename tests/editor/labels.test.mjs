// V2-beginner-11: every form field in the static editor pages carries a programmatic label
// (a <label for=id> association, a wrapping <label>, or an aria-label), so screen readers
// and label-based automation can name the field. JS-built dialog/panel fields that a
// beginner meets first are asserted at their creation sites.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('V2-beginner-11: no unlabeled input/select/textarea in any static editor page', () => {
  const pages = [
    'editor/index.html', 'editor/rooms/index.html', 'editor/art/index.html', 'editor/enemies/index.html',
    'editor/bosses/index.html', 'editor/texts/index.html', 'editor/home/index.html', 'editor/library/index.html',
    'editor/progress/index.html', 'editor/play-data/index.html',
  ];
  for (const p of pages) {
    const html = read(p);
    const labelFors = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map(m => m[1]));
    for (const m of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      const tag = m[0];
      const id = /id="([^"]+)"/.exec(tag)?.[1];
      // Wrapped in a <label> element (the toggle checkboxes): an unclosed <label before the
      // field with no </label> between it and the field.
      const before = html.slice(0, m.index);
      const wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label>');
      const labelled = /aria-label="/.test(tag) || /aria-labelledby="/.test(tag)
        || (id && labelFors.has(id)) || wrapped;
      assert.ok(labelled, `${p}: ${tag.slice(0, 90)} has no label association`);
    }
  }
});

test('V2-beginner-11: dialog and panel fields a beginner meets first are labeled at creation', () => {
  const rooms = read('editor/rooms/rooms.js');
  assert.match(rooms, /'aria-label': 'Map name'/, 'new-map name field');
  assert.match(rooms, /'aria-label': 'New room name'/, 'new-room name field');
  assert.match(rooms, /'aria-label': 'Width in screens'/, 'width fields carry their label');
  assert.match(rooms, /'aria-label': 'Height in screens'/, 'height fields carry their label');
  assert.match(read('editor/enemies/enemies.js'), /'aria-label': 'Enemy name'/, 'enemy name field');
  assert.match(read('editor/enemies/enemies.js'), /'aria-label': 'Paint key \(a number or a letter\)'/, 'enemy paint-key select');
  assert.match(read('editor/enemies/enemies.js'), /id: 'foeHp'[^}]*'aria-label': 'Health'/, 'enemy health field');
  assert.match(read('editor/bosses/bosses.js'), /'aria-label': 'Boss name'/, 'boss name field');
  const texts = read('editor/texts/texts.js');
  for (const label of ['Words (keyboard)', 'Gamepad words'])
    assert.ok(texts.includes(`'aria-label': '${label}'`), `texts textarea: ${label}`);
});
