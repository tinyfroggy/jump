// Campaign 5 editor findings (E5-1..E5-10): regressions for the share preview gate
// mirroring the author gate, play-data prototype pollution, per-world room move/resize,
// merge idempotence with identical duplicates, the Art editor foe renumber guard, art
// import boss-move counts, Library catalog malformed shapes, `constructor` keys in
// History/Texts, room deletion leaving dangling entries, and corrupt my-work backups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateShareData, parseShareFile } from '../../editor/shared/share.js';
import { MAPS } from '../../js/works/room-maps.js';
import { RECTS } from '../../js/works/world/layout.js';
import { mergeGameLogs, aggregate, parseGameLog } from '../../editor/shared/play-data-logic.js';
import { whyNotHere, moveRoom, deleteRoomData } from '../../editor/rooms/room-move.js';
import { resizeWhy } from '../../editor/rooms/room-resize.js';
import { mergeWork } from '../../editor/shared/merge.js';
import * as L from '../../editor/art/art-logic.js';
import { buildCatalog, roomsWithParam, roomsWithGlyph, roomsShowingDrawing } from '../../editor/library/catalog.js';
import { summarizeDiff } from '../../editor/shared/history-logic.js';
import { collectTexts } from '../../editor/texts/texts-core.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');
const pic = c => ({ palette: { a: c }, frames: [['aa']] });

// --- E5-1 (share preview gate mirrors the author gate) ---------------------------------------

const borderMap = (cols = 30, rows = 17, edits = {}) => {
  const g = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) ? '#' : '.'));
  for (const [xy, ch] of Object.entries(edits)) { const [x, y] = xy.split(',').map(Number); g[y][x] = ch; }
  return g.map(r => r.join(''));
};
const shareRoom = (edits = {}, extra = {}) => ({ name: 'T', rects: [[10, 0, 1, 1]], map: borderMap(30, 17, edits), ...extra });
const shareBase = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: { pic: pic('#ff0000') }, scenery: {}, blocks: {}, reskins: {} });
const shareOpts = (data, extra = {}) => ({
  shippedRooms: Object.keys(RECTS).filter(id => !(data.rooms || {})[id]),
  knownRooms: [...Object.keys(RECTS).filter(id => !(data.rooms || {})[id]), ...Object.keys(data.rooms || {})],
  knownSprites: [], knownBlocks: [], ...extra,
});

test('E5-1: share validation refuses P/F/digit tiles the author gate refuses in new rooms', () => {
  const bad = (label, mut, want, opts) => {
    const d = shareBase(); mut(d);
    const errors = validateShareData(d, shareOpts(d, opts));
    assert.ok(errors.length, `${label} refused at preview: ${JSON.stringify(errors)}`);
    if (want) assert.match(errors.join('\n'), want, label);
    assert.equal(parseShareFile(JSON.stringify(d), shareOpts(d, opts)).ok, false, `${label} refused by parseShareFile`);
  };
  bad('P in a main-world new room', d => { d.rooms.A9 = shareRoom({ '2,2': 'P' }); }, /P|wake|spawn/i);
  bad('F (Goal) in a main-world new room', d => { d.rooms.A9 = shareRoom({ '2,2': 'F' }); }, /F|Goal/i);
  bad('digit 1 with no foe 1 defined', d => { d.rooms.A9 = shareRoom({ '2,2': '1' }); }, /1/);
  bad('digit 9 with no foe 9 defined', d => { d.rooms.A9 = shareRoom({ '2,2': '9' }); }, /9/);
  // Controls: a defined foe digit passes, in the file or already the recipient's.
  const withFoe = shareBase();
  withFoe.rooms.A9 = shareRoom({ '2,2': '1' });
  withFoe.foes = { 1: { name: 'F', base: 'crawler', hp: 3, sprite: 'pic' } };
  assert.deepEqual(validateShareData(withFoe, shareOpts(withFoe)), [], 'digit with its foe in the file passes');
  const withKnownFoe = shareBase();
  withKnownFoe.rooms.A9 = shareRoom({ '2,2': '1' });
  assert.deepEqual(validateShareData(withKnownFoe, shareOpts(withKnownFoe, { knownFoes: ['1'] })), [], "digit for a foe the recipient already has passes");
  const plain = shareBase(); plain.rooms.A9 = shareRoom();
  assert.deepEqual(validateShareData(plain, shareOpts(plain)), [], 'a plain valid room still passes');
});

test('E5-1: share validation refuses cross-map entries, broken scenery items and empty reskins', () => {
  const bad = (label, mut, want) => {
    const d = shareBase(); mut(d);
    const errors = validateShareData(d, shareOpts(d));
    assert.ok(errors.length, `${label} refused at preview: ${JSON.stringify(errors)}`);
    if (want) assert.match(errors.join('\n'), want, label);
  };
  bad('entry from a room on a different map', d => {
    const caveMap = borderMap(); caveMap[2] = caveMap[2].slice(0, 2) + 'P' + caveMap[2].slice(3);
    d.rooms.A9 = shareRoom({}, { entries: { B9: [2, 2] } });
    d.rooms.B9 = { name: 'Cave', rects: [[12, 0, 1, 1]], map: caveMap, world: 'cave', start: true };
  }, /entries|different map/i);
  bad('scenery item with neither art nor effect', d => { d.scenery = { A2: { items: [{ layer: 'back', x: 1, y: 2 }] } }; }, /art|drawing|effect/i);
  bad("scenery item with art ''", d => { d.scenery = { A2: { items: [{ art: '', layer: 'back', x: 1, y: 2 }] } }; }, /art|drawing/i);
  bad("reskin value ''", d => { d.reskins = { wk_eye: '' }; }, /drawing|Redrawn/i);
  // Same-world entry control passes.
  const good = shareBase();
  good.rooms.A9 = shareRoom({}, { entries: { A1: [2, 2] } });
  assert.deepEqual(validateShareData(good, shareOpts(good)), [], 'an entry from a shipped main room passes');
});

test('E5-1: share validation enforces separate-map start rooms and their one P', () => {
  const bad = (label, mut, want, opts) => {
    const d = shareBase(); mut(d);
    const errors = validateShareData(d, shareOpts(d, opts));
    assert.ok(errors.length, `${label} refused at preview: ${JSON.stringify(errors)}`);
    if (want) assert.match(errors.join('\n'), want, label);
  };
  const caveStart = withP => {
    const m = borderMap();
    if (withP) m[2] = m[2].slice(0, 2) + 'P' + m[2].slice(3);
    return { name: 'Cave', rects: [[12, 0, 1, 1]], map: m, world: 'cave', start: true };
  };
  bad('cave map with no start room in the file', d => { d.rooms.B9 = { name: 'Cave', rects: [[12, 0, 1, 1]], map: borderMap(), world: 'cave' }; }, /start room/i);
  bad('cave start room with no P', d => { d.rooms.B9 = caveStart(false); }, /P|start/i);
  bad('cave with two start rooms', d => {
    d.rooms.B9 = caveStart(true);
    d.rooms.B10 = { ...caveStart(true), rects: [[13, 0, 1, 1]] };
  }, /start room/i);
  // A valid cave map in one file passes, and a further cave room passes when the
  // recipient's work already has that map's start room.
  const good = shareBase(); good.rooms.B9 = caveStart(true);
  assert.deepEqual(validateShareData(good, shareOpts(good)), [], 'a valid cave start room passes');
  const more = shareBase(); more.rooms.B10 = { name: 'Cave2', rects: [[13, 0, 1, 1]], map: borderMap(), world: 'cave' };
  assert.deepEqual(validateShareData(more, shareOpts(more, { knownWorldStarts: ['cave'] })), [], 'a cave room for a map the recipient already started passes');
});

test('E5-1: share validation checks override glyphs like the author gate (unknown, P, F, digits)', () => {
  const bad = (label, mut, want) => {
    const d = shareBase(); mut(d);
    const errors = validateShareData(d, shareOpts(d));
    assert.ok(errors.length, `${label} refused at preview: ${JSON.stringify(errors)}`);
    if (want) assert.match(errors.join('\n'), want, label);
  };
  const editedA2 = ch => {
    const map = [...MAPS.A2];
    outer: for (let y = 1; y < map.length - 1; y++) for (let x = 1; x < map[y].length - 1; x++) if (map[y][x] === '.') { map[y] = map[y].slice(0, x) + ch + map[y].slice(x + 1); break outer; }
    return { map };
  };
  bad('override with unknown glyph ?', d => {
    const map = [...MAPS.A2]; const row = map[2].split(''); row[5] = '?'; map[2] = row.join('');
    d.overrides.A2 = { map };
  }, /\?|unknown tile/i);
  bad('override with P added', d => { d.overrides.A2 = editedA2('P'); }, /P|wake|spawn/i);
  bad('override with F added', d => { d.overrides.A2 = editedA2('F'); }, /F|Goal/i);
  bad('override with an undefined foe digit', d => { d.overrides.A2 = editedA2('1'); }, /1/);
  bad('A1 override with its P removed', d => {
    const map = MAPS.A1.map(row => row.replaceAll('P', '.'));
    d.overrides.A1 = { map };
  }, /A1|exactly one player start P/i);
  bad('A1 override with two P', d => {
    const map = [...MAPS.A1];
    outer: for (let y = 1; y < map.length - 1; y++) for (let x = 1; x < map[y].length - 1; x++) if (map[y][x] === '.') { map[y] = map[y].slice(0, x) + 'P' + map[y].slice(x + 1); break outer; }
    d.overrides.A1 = { map };
  }, /A1|exactly one player start P/i);
  const a1Good = shareBase(); a1Good.overrides.A1 = { map: [...MAPS.A1] };
  assert.deepEqual(validateShareData(a1Good, shareOpts(a1Good)), [], 'the shipped A1 map as an override passes');
  assert.match(srcOf('editor/home/home.js'), /knownFoes/, 'Home passes the recipient enemy digits');
  assert.match(srcOf('editor/rooms/rooms.js'), /knownFoes/, 'Room editor passes the recipient enemy digits');
});

// --- E5-2 (play-data prototype pollution) ----------------------------------------------------

test('E5-2: a crafted play-data log cannot pollute Object.prototype or crash aggregate', () => {
  const evilText = JSON.stringify({ created: 1, events: [{ type: 'session', at: 1 }, { type: 'room_enter', room: '__proto__', at: 2 }, { type: 'death', room: '__proto__', at: 3, x: 1, y: 1, cause: 'spikes' }, { type: 'death', room: 'A2', at: 4, x: 2, y: 2, cause: 'spikes' }], heat: JSON.parse('{"__proto__":{"0,0":7},"A2":{"1,1":3}}'), roomStats: JSON.parse('{"__proto__":{"polluted":42},"A2":{"hits":2}}') });
  const parsed = parseGameLog(evilText);
  const merged = mergeGameLogs([parsed]);
  let agg = null, aggErr = null;
  try { agg = aggregate(merged, 'all'); } catch (e) { aggErr = e; }
  const cell = ({} )['0,0'], polluted = ({}).polluted, protoEntries = ({}).entries, protoDeaths = ({}).deaths;
  for (const k of ['0,0', 'polluted', 'entries', 'deaths', 'fired']) delete Object.prototype[k];
  assert.equal(cell, undefined, 'heat key __proto__ did not land on Object.prototype');
  assert.equal(polluted, undefined, 'roomStats key __proto__ did not pollute');
  assert.equal(protoEntries, undefined, 'aggregate did not write entries onto Object.prototype');
  assert.equal(protoDeaths, undefined, 'aggregate did not write deaths onto Object.prototype');
  assert.equal(aggErr, null, `aggregate survives: ${aggErr && aggErr.message}`);
  assert.equal(agg.rooms.A2.deaths, 1, 'the real room still aggregates');
  assert.equal(Object.hasOwn(agg.rooms, '__proto__'), false, 'no __proto__ room in the aggregate');
  // Valid logs still merge and count as before.
  const good = mergeGameLogs([{ events: [{ type: 'session', at: 1 }], heat: { A2: { '1,1': 3 } }, roomStats: { A2: { hits: 2 } } }]);
  assert.equal(good.heat.A2['1,1'], 3);
  assert.equal(good.roomStats.A2.hits, 2);
  assert.match(srcOf('editor/play-data/play-data.js'), /function addInto[\s\S]{0,400}__proto__/, 'the viewer\'s own addInto copy guards __proto__ too');
  assert.match(srcOf('editor/play-data/play-data.js'), /Object\.hasOwn\(days/, 'the viewer\'s minutes-by-day table guards __proto__ days');
});

// --- E5-3 (room move/resize are per-world) ---------------------------------------------------

test('E5-3: moving a room ignores rooms on a separate map (no false overlap, no cross-map door)', () => {
  const room = (rects, extra = {}) => ({ name: 'R', rects, map: [], ...extra });
  const shipped = { A1: [[0, 0, 1, 1]], A2: [[1, 0, 1, 1]] };
  const data = {
    rooms: {
      A9: room([[10, 0, 1, 1]]),
      B9: room([[10, 0, 1, 1]], { world: 'cave', start: true }),
      B10: room([[11, 0, 1, 1]], { world: 'cave' }),
    },
    overrides: {}, doors: [], scenery: {},
  };
  assert.equal(whyNotHere(data, shipped, 'A9', 10, 0), null, 'a cave room on the same paper cells is a different grid');
  assert.equal(whyNotHere(data, shipped, 'B10', 0, 0), null, 'a cave room may move onto main-map cells (its own grid)');
  assert.match(whyNotHere(data, shipped, 'B10', 10, 0), /overlaps B9/, 'overlap with a same-map cave room is still refused');
  assert.match(whyNotHere(data, shipped, 'A9', 0, 0), /overlaps A1/, 'overlap with a same-map shipped room is still refused');
  const moved = moveRoom(data, shipped, 'A9', 9, 0);
  assert.equal(moved.ok, true, JSON.stringify(moved));
  assert.equal(moved.added, null, 'no auto door to the cave room next door on paper');
  assert.ok(!data.doors.some(([a, b]) => a === 'A9' && b === 'B9'), 'no cross-map door added');
  // Moving a cave room next to a main room drops any cross-map door instead of keeping it.
  const data2 = {
    rooms: { A9: room([[10, 0, 1, 1]], { world: 'cave', start: true }), B9: room([[11, 0, 1, 1]]) },
    overrides: {}, doors: [['A9', 'B9', {}]], scenery: {},
  };
  const moved2 = moveRoom(data2, shipped, 'A9', 20, 0);
  assert.equal(moved2.ok, true);
  assert.ok(!data2.doors.some(([a, b]) => (a === 'A9' && b === 'B9') || (a === 'B9' && b === 'A9')), 'cross-map door is dropped on move');
});

test('E5-3: resizing ignores rooms on a separate map', () => {
  const room = (rects, extra = {}) => ({ name: 'R', rects, map: [], ...extra });
  const shipped = { A1: [[0, 0, 1, 1]] };
  const data = {
    rooms: {
      A9: room([[10, 5, 1, 1]]),
      B10: room([[6, 5, 1, 1]], { world: 'cave' }),
    },
    overrides: {}, doors: [], scenery: {},
  };
  assert.equal(resizeWhy(data, shipped, 'B10', 6, 1), null, 'widening a cave room over main-map cells on paper is fine');
  const withNeighbour = {
    rooms: {
      B10: room([[6, 5, 1, 1]], { world: 'cave' }),
      B11: room([[7, 5, 1, 1]], { world: 'cave' }),
    },
    overrides: {}, doors: [], scenery: {},
  };
  assert.match(resizeWhy(withNeighbour, shipped, 'B10', 2, 1), /overlap B11/, 'widening onto a same-map cave room is still refused');
});

// --- E5-4 (merge idempotence with identical duplicates) --------------------------------------

test('E5-4: takeTheirs re-merge is idempotent with identical duplicate foes', () => {
  const art = c => ({ palette: { a: c }, frames: [['aa']] });
  const mineF = { version: 1, rooms: { A9: { name: 'R', rects: [[20, 20, 1, 1]], map: Array.from({ length: 17 }, () => '.'.repeat(30)) } }, overrides: {}, doors: [], foes: { '2': { name: 'Mine', base: 'pod', hp: 3, sprite: 'pic' } }, sprites: { pic: art('#ff0000') }, scenery: {}, blocks: {}, reskins: {} };
  mineF.rooms.A9.map[2] = '...2' + '.'.repeat(26);
  const theirsF = { version: 1, rooms: { A9: { name: 'R', rects: [[20, 20, 1, 1]], map: Array.from({ length: 17 }, () => '.'.repeat(30)) } }, overrides: {}, doors: [], foes: { '1': { name: 'Twin', base: 'crawler', hp: 5, sprite: 'pic' }, '2': { name: 'Twin', base: 'crawler', hp: 5, sprite: 'pic' } }, sprites: { pic: art('#ff0000') }, scenery: {}, blocks: {}, reskins: {} };
  theirsF.rooms.A9.map[2] = '...2' + '.'.repeat(26);
  const once = mergeWork(structuredClone(mineF), structuredClone(theirsF), { shipped: ['A1', 'A2'], takeTheirs: true });
  const twice = mergeWork(structuredClone(once.data), structuredClone(theirsF), { shipped: ['A1', 'A2'], takeTheirs: true });
  assert.deepEqual(twice.data, once.data, 'second takeTheirs merge changes nothing');
});

test('E5-4: takeTheirs re-merge is idempotent with identical duplicate blocks', () => {
  const art = c => ({ palette: { a: c }, frames: [['aa']] });
  const mine = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: { tree: art('#ff0000') }, scenery: {}, blocks: {}, reskins: {} };
  const theirs = {
    version: 1, rooms: {}, overrides: {}, doors: [], foes: {},
    sprites: { rock: art('#00ff00'), pic: art('#00ff00'), sun: art('#ff0000') },
    scenery: { A9: { items: [{ art: 'pic', layer: 'back', x: 1, y: 2 }], tiles: { '0,0': 'rock' } } },
    blocks: { tree: { art: 'rock', base: '#' }, rock: { art: 'rock', base: '#' } }, reskins: {},
  };
  const opts = { shipped: ['A1', 'A2'], takeTheirs: true };
  const once = mergeWork(structuredClone(mine), structuredClone(theirs), opts);
  const twice = mergeWork(structuredClone(once.data), structuredClone(theirs), opts);
  assert.deepEqual(twice.data, once.data, 'second takeTheirs merge changes nothing');
  assert.equal(twice.data.scenery.A9.tiles['0,0'], 'rock');
});

// --- E5-5 (Art editor foe renumber guard) -----------------------------------------------------

test('E5-5: the Art editor refuses to renumber a placed enemy (roomsUsingGlyph guard)', () => {
  const data = { rooms: { A9: { map: ['...1...'] } }, overrides: { A2: { map: ['2....'] } } };
  const maps = L.allMaps(data, { A1: ['..1..'], A3: ['.....'] });
  assert.deepEqual(L.roomsUsingGlyph(maps, '1'), ['A1', 'A9']);
  assert.deepEqual(L.roomsUsingGlyph(maps, '2'), ['A2']);
  assert.deepEqual(L.roomsUsingGlyph(maps, '3'), []);
  const src = srcOf('editor/art/art.js');
  assert.match(src, /roomsUsingGlyph\(/, 'art.js checks placed rooms before renumbering');
  assert.match(src, /is placed in/, 'art.js names where the enemy is placed');
});

// --- E5-6 (art import boss-move counts) --------------------------------------------------------

test('E5-6: art JSON import leaves out boss foes whose move counts the author gate refuses', () => {
  const cur = () => ({ sprites: {}, foes: {}, blocks: {}, reskins: {} });
  const boss = moves => ({ sprites: {}, foes: { 1: { name: 'Bossy', base: 'crawler', boss: true, hp: 100, fight: { phases: [{ from: 1, moves }] } } } });
  let r = L.importArtSections(cur(), boss([{ move: 'shoot', n: 9999 }]));
  assert.equal(r.foes[1], undefined, 'shoot n=9999 left out');
  assert.match(r.notes.join('\n'), /enemy 1/);
  r = L.importArtSections(cur(), boss([{ move: 'wait', n: 5 }]));
  assert.equal(r.foes[1], undefined, 'wait n=5 is outside its 0.5 to 4 seconds: left out');
  r = L.importArtSections(cur(), boss([{ move: 'charge', n: 2 }]));
  assert.equal(r.foes[1], undefined, 'charge takes no count: left out');
  r = L.importArtSections(cur(), boss([{ move: 'hunt', n: 99 }]));
  assert.equal(r.foes[1], undefined, 'hunt n=99 out of range: left out');
  r = L.importArtSections(cur(), boss([{ move: 'shoot', n: 3 }]));
  assert.ok(r.foes[1], 'a valid boss foe still imports');
});

// --- E5-7 (Library catalog malformed shapes) ---------------------------------------------------

test('E5-7: Library catalog helpers tolerate malformed params/items shapes', () => {
  assert.deepEqual(roomsWithParam({ A9: { params: { g: { 0: 'pistol' } } } }, 'g', 'pistol'), ['A9'], 'numeric-object params read as a list');
  assert.deepEqual(roomsWithParam({ A9: { params: { n: 'keeper' } } }, 'n', 'keep'), [], 'a bare-string param is one entry, not a substring test');
  assert.deepEqual(roomsWithParam({ A9: { params: { n: 'keeper' } } }, 'n', 'keeper'), ['A9']);
  assert.deepEqual(roomsWithParam({ A9: { params: { g: null } }, A2: null }, 'g', 'pistol'), [], 'null params/meta do not throw');
  assert.doesNotThrow(() => roomsWithGlyph({ A9: 'abc1' }, '1'));
  assert.deepEqual(roomsShowingDrawing({ blocks: {}, scenery: { A9: { items: 'nope', tiles: 5 } } }, 'pic'), [], 'non-list scenery items do not throw');
  assert.doesNotThrow(() => buildCatalog({
    data: {
      rooms: { A9: { name: 'R', rects: [[10, 0, 1, 1]], map: 'abc', params: { g: { 0: 'pistol' }, n: 'keeper' } } },
      overrides: { A2: { map: 'x', params: { g: 5 } } },
      foes: { 1: 'weird' }, sprites: { pic: null },
      scenery: { A9: { items: 'nope', tiles: 'nope' } },
      blocks: { rock: null }, reskins: { wk_eye: 'pic' },
    },
    maps: { A2: ['...'] }, rooms: { A2: { name: 'Two', params: { g: { 0: 'pistol' } } } }, game: {},
  }), 'buildCatalog survives the malformed shapes other readers tolerate');
});

// --- E5-8 (constructor keys in History and Texts) ----------------------------------------------

test('E5-8: a drawing called constructor is added/changed, not misread, in History summaries', () => {
  assert.match(srcOf('editor/art/art.js'), /Object\.hasOwn\(hist/, 'Art undo history reads own entries only (a drawing may be called constructor)');
  const spr = { palette: { a: '#ff0000' }, frames: [['aa']] };
  assert.equal(summarizeDiff({ version: 1, sprites: {} }, { version: 1, sprites: { constructor: spr } }), '1 drawing added');
  const spr2 = { palette: { a: '#00ff00' }, frames: [['aa']] };
  assert.equal(summarizeDiff({ version: 1, sprites: { constructor: spr } }, { version: 1, sprites: { constructor: spr2 } }), '1 drawing changed');
});

test('E5-8: a lore plate whose literal param is constructor shows the word, not Object', () => {
  const texts = collectTexts({
    shippedMaps: {}, shippedMeta: {}, lore: { real_plate: 'Real text' }, npcs: {},
    data: { rooms: { A9: { map: ['ii'], params: { i: ['constructor', 'real_plate'] } } }, overrides: {} },
  });
  assert.equal(texts[0].loreId, null, 'constructor is not a shipped lore id');
  assert.equal(texts[0].text, 'constructor', 'the literal words are shown');
  assert.equal(texts[1].loreId, 'real_plate');
  assert.equal(texts[1].text, 'Real text');
  const npcTexts = collectTexts({
    shippedMaps: {}, shippedMeta: {}, lore: {}, npcs: {},
    data: { rooms: { A9: { map: ['n'], params: { n: ['constructor'] } } }, overrides: {} },
  });
  assert.equal(npcTexts[0].lineLabel, 'unknown NPC id', 'constructor is not a shipped NPC');
});

// --- E5-9 (deleting a room cleans entries) -----------------------------------------------------

test('E5-9: deleting a room removes other rooms\' entries that pointed at it', () => {
  const room = (rects, extra = {}) => ({ name: 'R', rects, map: [], ...extra });
  const data = {
    rooms: {
      B9: room([[5, 5, 1, 1]], { world: 'cave', start: true }),
      B10: room([[6, 5, 1, 1]], { world: 'cave', entries: { B9: [1, 1], B11: [2, 2] } }),
      B11: room([[7, 5, 1, 1]], { world: 'cave' }),
    },
    overrides: {}, doors: [['B9', 'B10', {}]], scenery: { B9: { items: [] } },
  };
  deleteRoomData(data, 'B9');
  assert.deepEqual(data.rooms.B10.entries, { B11: [2, 2] }, 'dangling entry for the deleted room is gone, others stay');
  assert.deepEqual(data.doors, []);
  assert.equal(data.scenery.B9, undefined);
});

// --- E5-10 (corrupt my-work.json backups do not accumulate) ------------------------------------

const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
// R-ART-10: finite 30 s request timeout, and a short per-poll timeout in the readiness loop.
const HTTP_TIMEOUT_MS = 30000;
const httpReq = (port, path, { timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end();
});
async function spawnServeOnce(env, dir) {
  const port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port), ...env }, stdio: 'pipe' });
  let up = false;
  // Under the full parallel suite on a loaded machine node tools/serve.mjs can take longer than
  // 8 s to answer its first ping; wait up to 40 s so a slow machine is not a flaky failure.
  for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
    try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  srv.kill();
  return up;
}

test('E5-10: a corrupt my-work.json in a shipped-equal copy leaves one -unread backup, not one per restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c5-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'jump-c5-work-'));
  try {
    writeFileSync(join(work, 'my-work.json'), '{garbage');
    const env = { JUMP_WORK: work };
    assert.ok(await spawnServeOnce(env, dir), 'first start serves');
    // Restarts a second apart get distinct backup stamps, as in real use.
    await new Promise(r => setTimeout(r, 1100));
    assert.ok(await spawnServeOnce(env, dir), 'second start serves');
    const backups = existsSync(join(work, 'backups')) ? readdirSync(join(work, 'backups')) : [];
    const unread = backups.filter(n => n.endsWith('-unread.json'));
    assert.equal(unread.length, 1, `exactly one -unread backup after two restarts (got ${backups.join(', ')})`);
    const kept = readFileSync(join(work, 'backups', unread[0]), 'utf8');
    assert.equal(kept, '{garbage', 'the unreadable file is still kept in that one backup');
    assert.doesNotThrow(() => JSON.parse(readFileSync(join(work, 'my-work.json'), 'utf8')), 'my-work.json itself is valid again after the first restart');
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  }
});
