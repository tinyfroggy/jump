// The Room editor's search box finds everything (editor/rooms/room-commands.js): the things to do
// on the page (New map, New room, Save…), every room and map, and the rest of the Studio. These
// tests keep each command pointing at a real button, icon and tab, so a renamed button cannot
// leave a dead row in the search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOM_COMMANDS, buildRoomFinder, findInRoomEditor, brushScore } from '../../editor/rooms/room-commands.js';
import { ACTIONS } from '../../editor/studio/search.js';
import { TABS } from '../../editor/rooms/panels.js';

const page = readFileSync(new URL('../../editor/rooms/index.html', import.meta.url), 'utf8');
const rooms = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
const icons = readFileSync(new URL('../../editor/shared/icons.js', import.meta.url), 'utf8');
const DATA = { rooms: { Z1: { name: 'My Lantern Hall' } }, sprites: {}, foes: {}, blocks: {}, overrides: {} };
const SHIPPED = { A1: 'Wake Ward', C4: 'Hanging Rail' };
const MAPS = [{ id: 'main', name: 'The Unending Works (the game)' }, { id: 'M1', name: 'Frog Caves' }];
const top = q => findInRoomEditor(buildRoomFinder(DATA, SHIPPED, MAPS), q)[0]?.entry;

test('every command presses a button that is on the page, opens a real tab, and has a real icon', () => {
  const ids = new Set();
  for (const c of ROOM_COMMANDS) {
    assert.ok(!ids.has(c.id), `${c.id}: one command per id`);
    ids.add(c.id);
    assert.ok(c.label && c.sub && c.words, `${c.id}: a name, a line under it and other words`);
    assert.match(icons, new RegExp(`^\\s*'?${c.icon}'?\\s*:`, 'm'), `${c.id}: the icon ${c.icon} exists`);
    const r = c.run;
    assert.ok(r.click || r.tab || r.fn, `${c.id}: does something`);
    if (r.click) assert.ok(page.includes(`id="${r.click.slice(1)}"`), `${c.id}: ${r.click} is on the page`);
    if (r.tab) assert.ok(TABS.includes(r.tab), `${c.id}: ${r.tab} is a tab`);
    if (r.mode) assert.ok(['tiles', 'art'].includes(r.mode), `${c.id}: a real mode`);
    if (r.fn) assert.match(rooms, new RegExp(`r\\.fn === '${r.fn}'`), `${c.id}: the editor runs ${r.fn}`);
  }
});

test('the search does what was typed: "new map" makes a map, a room id opens the room, a map name switches', () => {
  assert.equal(top('new map').id, 'new-map');
  assert.equal(top('new room').id, 'new-room');
  assert.equal(top('save').id, 'save');
  assert.equal(top('share').id, 'share');
  assert.equal(top('grid').id, 'grid');
  assert.equal(top('door').id, 'tab-doors');
  assert.deepEqual([top('c4').kind, top('c4').id], ['room', 'C4']);
  assert.deepEqual([top('lantern').kind, top('lantern').id], ['room', 'Z1'], 'your own rooms by name');
  assert.deepEqual(top('frog caves').run, { world: 'M1' });
  assert.equal(top('new enemy').view, 'enemies', 'the rest of the Studio is found too');
});

test('a Ctrl+K action this page does itself is listed once, as this page\'s command', () => {
  const idx = buildRoomFinder(DATA, SHIPPED, MAPS);
  for (const a of ACTIONS) {
    const same = idx.filter(e => e.id === a.id);
    assert.ok(same.length <= 1, `${a.id}: listed once`);
  }
  assert.ok(idx.find(e => e.id === 'new-room').run, 'New room is this page\'s button');
  assert.ok(!idx.some(e => e.id === 'view-rooms'), 'no row that reopens this page');
});

test('nothing typed finds nothing (the brushes show as before); weak matches drop out', () => {
  assert.deepEqual(findInRoomEditor(buildRoomFinder(DATA, SHIPPED, MAPS), '   '), []);
  const hits = findInRoomEditor(buildRoomFinder(DATA, SHIPPED, MAPS), 'boss');
  assert.ok(hits.every(x => x.score >= hits[0].score * 0.5));
  assert.equal(brushScore({ ch: '#', name: 'Rock', label: 'Rock', title: 'Rock' }, ''), 0);
  assert.ok(brushScore({ ch: '#', name: 'Rock', label: 'Rock', title: 'Rock' }, 'rock') > 0);
});
