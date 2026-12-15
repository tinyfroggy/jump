// Editor home helpers: one-file map sharing (editor/shared/share.js), the recent-work list
// (editor/shared/recent.js) and the Room editor tour steps (editor/rooms/tour.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildShareFile, parseShareFile, shareFileName, summarizeData, cleanAuthor, stripPersonal } from '../../editor/shared/share.js';
import { addRecent } from '../../editor/shared/recent.js';
import { TOUR_STEPS } from '../../editor/rooms/tour.js';

const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const sample = () => ({
  version: 1,
  rooms: { A9: { name: 'My Room', rects: [[7, 10, 1, 1]], map: Array.from({ length: 17 }, (_, r) => Array.from({ length: 30 }, (_, c) => (r === 0 || r === 16 || c === 0 || c === 29 ? '#' : '.')).join('')) } },
  overrides: { A1: { map: Array.from({ length: 17 }, (_, r) => Array.from({ length: 30 }, (_, c) => (r === 0 || r === 16 || c === 0 || c === 29 ? '#' : '.')).join('')) } },
  doors: [['A9', 'A7', {}]],
  foes: { 1: { name: 'Bob', base: 'crawler', hp: 3, sprite: 'tree' } },
  sprites: { tree: art('#111111') },
  scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 0, y: 0 }], tiles: {} } },
  blocks: { treeblock: { art: 'tree', base: '#' } },
  reskins: {},
});

test('building a share file adds a plain header and a safe file name', () => {
  const file = buildShareFile(sample(), { name: 'My First Rooms!', author: 'Sam', date: new Date('2026-12-14T00:00:00Z'), gameVersion: 'test-123' });
  assert.equal(file.kind, 'jump-shared-map');
  assert.equal(file.format, 1);
  assert.equal(file.header.name, 'My First Rooms!');
  assert.equal(file.header.author, 'Sam');
  assert.equal(file.header.date, '2026-12-14T00:00:00.000Z');
  assert.equal(file.header.roomCount, 2); // A9 (new) + A1 (changed)
  assert.equal(file.header.gameVersion, 'test-123');
  assert.equal(shareFileName(file.header.name), 'my-first-rooms.jump-map.json');
  assert.equal(shareFileName(''), 'my-jump-map.jump-map.json');
  assert.equal(shareFileName('!!!'), 'my-jump-map.jump-map.json');
});

test('a share file round-trips through parse, and a plain editor export still opens', () => {
  const file = buildShareFile(sample(), { name: 'Round trip', author: '', date: '2026-12-14' });
  const back = parseShareFile(JSON.stringify(file));
  assert.equal(back.ok, true);
  assert.equal(back.header.name, 'Round trip');
  assert.equal(back.header.author, '');
  assert.equal(back.data.rooms.A9.name, 'My Room');
  assert.equal(back.summary.roomCount, 2);
  assert.equal(back.summary.newRooms, 1);
  assert.equal(back.summary.changedRooms, 1);
  assert.equal(back.summary.doors, 1);
  assert.deepEqual(back.summary.drawings, ['tree']);
  assert.deepEqual(back.summary.enemies, [{ glyph: '1', name: 'Bob' }]);

  const plain = parseShareFile(JSON.stringify(sample()));
  assert.equal(plain.ok, true);
  assert.equal(plain.data.sprites.tree.palette.a, '#111111');
});

test('sharing strips personal details: no paths, no e-mail addresses', () => {
  // Built in pieces so the repo's personal-path check does not flag this fixture.
  const HOME = '/' + 'home/sam';
  const dirty = sample();
  dirty.rooms.A9.params = { S: [`write to sam@example.com or open ${HOME}/notes.txt`] };
  dirty.sprites.tree = { ...art('#111111'), file: `${HOME}/tree.json`, email: 'sam@example.com' };
  const file = buildShareFile(dirty, { name: 'Mine', author: 'Sam <sam@example.com> /home/sam' });
  const text = JSON.stringify(file);
  assert.doesNotMatch(text, /@example\.com/);
  assert.doesNotMatch(text, /\/home\/sam/);
  assert.equal(file.header.author, 'Sam');
  assert.equal(cleanAuthor('  Jo   <jo@x.io>  '), 'Jo');
  assert.deepEqual(stripPersonal({ path: `${HOME}/x`, keep: 'a@b.co' }), { path: '', keep: '' });
  assert.deepEqual(stripPersonal({ email: 'a@b.co', filepath: 'x' }), {});
});

test('broken shared files are refused with a clear message', () => {
  assert.match(parseShareFile('').errors.join(), /empty/);
  assert.match(parseShareFile('not json').errors.join(), /not valid JSON/);
  assert.match(parseShareFile('[1,2]').errors.join(), /not a shared map/);
  assert.match(parseShareFile('{"kind":"other","format":1,"data":{}}').errors.join(), /not a JUMP shared map/);
  assert.match(parseShareFile(JSON.stringify({ kind: 'jump-shared-map', format: 9, data: {} })).errors.join(), /newer file version/);
  assert.match(parseShareFile(JSON.stringify({ kind: 'jump-shared-map', format: 1 })).errors.join(), /missing/);
  const badDoors = parseShareFile(JSON.stringify({ ...sample(), doors: [['A9']] }));
  assert.equal(badDoors.ok, false);
  assert.match(badDoors.errors.join(), /Door 1 is broken/);
  const badRooms = parseShareFile(JSON.stringify({ rooms: [] }));
  assert.equal(badRooms.ok, false);
  assert.match(badRooms.errors.join(), /rooms/);
  const badMap = parseShareFile(JSON.stringify({ rooms: { A9: { map: [1, 2] } } }));
  assert.equal(badMap.ok, false);
  assert.match(badMap.errors.join(), /broken room picture/);
});

test('E2-8: a BOM-prefixed file opens, and empty or wrong-version files are refused', () => {
  const bom = parseShareFile('\uFEFF' + JSON.stringify(sample()));
  assert.equal(bom.ok, true, `BOM file opens: ${bom.errors}`);
  assert.equal(bom.data.rooms.A9.name, 'My Room');
  const bomWrap = parseShareFile('\uFEFF' + JSON.stringify(buildShareFile(sample(), { name: 'W' })));
  assert.equal(bomWrap.ok, true, `BOM wrapper opens: ${bomWrap.errors}`);
  for (const [label, text] of [
    ['empty object', '{}'],
    ['version only', '{"version":999}'],
    ['all sections empty', JSON.stringify({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} })],
    ['empty wrapper data', JSON.stringify({ kind: 'jump-shared-map', format: 1, header: {}, data: { version: 1 } })],
  ]) {
    const r = parseShareFile(text);
    assert.equal(r.ok, false, `${label} refused: ${JSON.stringify(r)}`);
    assert.match(r.errors.join(), /empty|no rooms|nothing|not a shared map|editor work|newer file version/i);
  }
  assert.equal(parseShareFile('{"version":999,"sprites":{"tree":{"palette":{},"frames":[["aa"]]}}}').ok, false, 'a newer plain-export version is refused, not opened empty');
  const fmt = parseShareFile(JSON.stringify({ kind: 'jump-shared-map', format: '1', data: sample() }));
  assert.equal(fmt.ok, false);
  assert.match(fmt.errors.join(), /version/);
  assert.doesNotMatch(fmt.errors.join(), /newer/);
});

test('E2-2/E2-4: shared files with broken blocks, scenery and drawings are refused up front', () => {
  const cases = [
    [{ blocks: { ghost: null } }, /block/i],
    [{ scenery: { A2: null } }, /scenery|art layers/i],
    [{ scenery: { A2: { items: 'nope', tiles: [] } } }, /art layers|scenery/i],
    [{ scenery: { A2: { items: [null], tiles: { '1,1': 5 } } } }, /art layers|scenery/i],
    [{ sprites: { x: {} } }, /Drawing “x”/],
    [{ sprites: { x: null } }, /Drawing “x”/],
    [{ reskins: { wk_eye: 5 } }, /redrawn|reskin/i],
    [{ blocks: { stone: { art: 5, base: '#' } } }, /block/i],
    [{ doors: [['A9', 'A3', 'opts']] }, /Door 1/],
    [{ foes: { 10: { name: 'X', base: 'crawler' } } }, /Enemy 10/],
  ];
  for (const [extra, want] of cases) {
    const r = parseShareFile(JSON.stringify({ ...sample(), ...extra }));
    // a case that only renames a section still carries the rest of sample(); broken entries must fail the whole file
    assert.equal(r.ok, false, `${JSON.stringify(extra)} refused`);
    assert.match(r.errors.join('\n'), want, JSON.stringify(extra));
  }
  const proto = parseShareFile('{"sprites":{"__proto__":{"palette":{},"frames":[["aa"]]}}}');
  assert.equal(proto.ok, false, '__proto__ drawing refused');
  assert.match(proto.errors.join(), /__proto__/);
  const ctorRoom = parseShareFile(JSON.stringify({ rooms: { constructor: { name: 'C', rects: [[1, 1, 1, 1]], map: ['#'] } } }));
  assert.equal(ctorRoom.ok, false, 'constructor is not a room id');
  const ctorSprite = parseShareFile(JSON.stringify({ sprites: { constructor: art('#ff0000') } }));
  assert.equal(ctorSprite.ok, true, 'constructor IS a drawing name and opens');
  assert.ok(Object.hasOwn(ctorSprite.data.sprites, 'constructor'));
});

test('summarizeData counts rooms, drawings and enemies for the preview', () => {
  const s = summarizeData(sample());
  assert.equal(s.roomCount, 2);
  assert.deepEqual(s.rooms.map(r => r.id), ['A1', 'A9']);
  assert.equal(s.rooms[1].name, 'My Room');
  assert.equal(s.enemyCount, 1);
  assert.equal(s.drawingCount, 1);
  assert.equal(s.blockCount, 1);
  assert.equal(s.sceneryRooms, 1);
});

test('recent list: newest first, no repeats, capped, junk ignored', () => {
  let list = [];
  list = addRecent(list, { type: 'room', id: 'A1' }, 1000);
  list = addRecent(list, { type: 'drawing', id: 'tree' }, 2000);
  list = addRecent(list, { type: 'room', id: 'A1' }, 3000);
  assert.deepEqual(list.map(e => `${e.type}:${e.id}`), ['room:A1', 'drawing:tree']);
  assert.equal(list[0].at, 3000);
  assert.deepEqual(addRecent(list, { type: 'nope', id: 'x' }), list);
  assert.deepEqual(addRecent(list, { type: 'room', id: '  ' }), list);
  let many = [];
  for (let i = 0; i < 20; i++) many = addRecent(many, { type: 'room', id: `R${i}` }, i);
  assert.equal(many.length, 12);
  assert.equal(many[0].id, 'R19');
});

test('the tour has 6 steps and every step points at a real part of the Room editor', () => {
  assert.equal(TOUR_STEPS.length, 6);
  const html = readFileSync(new URL('../../editor/rooms/index.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  for (const step of TOUR_STEPS) {
    assert.match(step.selector, /^#/);
    const id = step.selector.slice(1).split(/[\s.]/)[0];
    assert.ok(html.includes(`id="${id}"`) || js.includes(`id="${id}"`), `${step.selector} (${step.title}) should exist in the Room editor`);
    assert.ok(step.title && step.text, 'each step has a title and plain text');
  }
  const titles = TOUR_STEPS.map(s => s.title).join(' ').toLowerCase();
  for (const word of ['brush', 'paint', 'world map', 'new room', 'save', 'play']) assert.ok(titles.includes(word), `tour should cover ${word}`);
});

test('sharing keeps tile rows, drawing rows and drawing names exactly', () => {
  const roomMap = ['##..##' + '.'.repeat(24), '#....#' + '.'.repeat(24), ...Array.from({ length: 15 }, () => '.'.repeat(30))];
  const data = {
    rooms: { A9: { rects: [[1, 1, 1, 1]], map: roomMap } },
    sprites: { home: { palette: { a: '#ffca42', ' ': null }, frames: [['  aa  ', ' a  a ']] }, file: { palette: { a: '#171931' }, frames: [['a']] } },
  };
  const back = parseShareFile(JSON.stringify(buildShareFile(data, { name: 'Rows' })));
  const d = back.data || back;
  assert.deepEqual(d.sprites.home.frames, [['  aa  ', ' a  a ']]);
  assert.ok(d.sprites.file, 'a drawing called "file" is kept');
  assert.deepEqual(d.rooms.A9.map, roomMap);
});
