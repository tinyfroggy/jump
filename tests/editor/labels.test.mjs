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
  // V8-CON-1: the mini-boss Reward select (built only for the mini tier, so the
  // static scan above can never see it) carries its label like foeSize does.
  assert.match(read('editor/enemies/enemies.js'), /id: 'foeReward', 'aria-label': 'Reward'/, 'mini-boss reward select');
  // Same pattern found by the V8-CON-1 browser scan: Art's preview-as select
  // and the Rooms look panel's wall/sky fields sit beside unassociated labels.
  assert.match(read('editor/art/art.js'), /id: 'animFoe', 'aria-label': 'Preview as'/, 'art preview-as select');
  // V9-CON-2: the custom-room panel (built only for a room of one's own, so the
  // shipped-room browser scan never saw them) and the selected-item inspectors.
  assert.match(rooms, /value: r\.name \|\| '', 'aria-label': 'Room name'/, 'custom room name field');
  assert.match(rooms, /'aria-label': 'Sounds'/, 'custom room sounds select');
  assert.match(rooms, /id: 'roomBoss', 'aria-label': 'Boss fight in this room'/, 'custom room boss select');
  assert.match(rooms, /'aria-label': vert \? 'Door from top' : 'Door from left'/, 'door position field');
  assert.match(rooms, /'aria-label': 'Door size'/, 'door size field');
  assert.match(rooms, /'aria-label': 'Door screen'/, 'door screen select (spanning doors)');
  assert.match(rooms, /id: 'addto', 'aria-label': 'New door to this room'/, 'add-door neighbour select');
  assert.match(rooms, /'aria-label': `Sign \$\{i \+ 1\} words`/, 'sign words box');
  assert.match(rooms, /'aria-label': 'Drawing'/, 'picture inspector drawing select');
  assert.match(rooms, /'aria-label': 'Depth'/, 'picture inspector depth select');
  assert.match(rooms, /'aria-label': 'Fit'/, 'picture inspector fit select');
  assert.match(read('editor/rooms/sound-picker.js'), /class: 'sound-select', title: label, 'aria-label': label/, 'music/ambience selects');
  const roomsLook = read('editor/rooms/rooms.js');
  assert.match(roomsLook, /'aria-label': 'Back wall painting'/, 'rooms borrowed-wall select');
  assert.match(roomsLook, /'aria-label': 'Wall fit'/, 'rooms wall-fit select');
  assert.match(roomsLook, /'aria-label': i === 0 \? 'Top sky colour' : 'Bottom sky colour'/, 'rooms sky colour fields');
  assert.match(read('editor/bosses/bosses.js'), /'aria-label': 'Boss name'/, 'boss name field');
  const texts = read('editor/texts/texts.js');
  for (const label of ['Words (keyboard)', 'Gamepad words'])
    assert.ok(texts.includes(`'aria-label': '${label}'`), `texts textarea: ${label}`);
});
