// The Text editor's pure logic (editor/texts/texts-core.js): collecting every sign, lore plate and NPC
// line from maps + params, the length check against the game's text boxes, spell hints, search,
// and writing edits back into params (only your rooms, or rooms you already repainted).
import test from 'node:test';
import assert from 'node:assert/strict';
import { collectTexts, searchTexts, spellHints, wrapLines, assessSign, assessDialog, applyEdits, normalizeSign, copyRoomOverride, pendingEdits } from '../../editor/texts/texts-core.js';
import { LORE, NPCS } from '../../js/works/lore.js';
import { ROOMS } from '../../js/works/rooms.js';
import { MAPS } from '../../js/works/room-maps.js';

const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
// 6 px per character at the test font: short enough arithmetic to read.
const measure = s => s.length * 6;

const shippedMeta = { A1: { name: 'Wake Cradle', params: { i: ['gate'], S: [{ keys: 'move', pad: 'stick' }, 'look up'] } } };
const shippedMaps = { A1: ['....S', '..i.S', '.n...'] };
const base = (data = EMPTY) => collectTexts({ shippedMaps, shippedMeta, lore: LORE, npcs: NPCS, data });

test('texts: signs, plates and NPC lines are collected per room, in reading order', () => {
  const es = base();
  assert.deepEqual(es.slice(0, 3).map(e => [e.kind, e.index, e.col, e.row]), [
    ['sign', 0, 4, 0], ['lore', 0, 2, 1], ['sign', 1, 4, 1],
  ]);
  assert.ok(es.slice(3).every(e => e.kind === 'npc' && e.index === 0 && e.col === 1 && e.row === 2));
  const signs = es.filter(e => e.kind === 'sign');
  assert.equal(signs[0].text, 'move');
  assert.equal(signs[0].padText, 'stick');
  assert.equal(signs[0].hasPadVariant, true);
  assert.equal(signs[1].text, 'look up');
  const plate = es.find(e => e.kind === 'lore');
  assert.equal(plate.text, LORE.gate, 'a lore id resolves to its shipped words');
  assert.equal(plate.loreId, 'gate');
  // shipped rooms are read-only
  assert.ok(es.every(e => !e.editable));
  assert.equal(es[0].source, 'shipped');
});

test('texts: NPC lines are listed one by one, read-only, with the speaker named', () => {
  const lore = { n: ['keeper'] };
  const es = collectTexts({ shippedMaps: { A4: ['.n.'] }, shippedMeta: { A4: { name: 'Alcove', params: lore } }, lore: LORE, npcs: NPCS, data: EMPTY });
  const lines = es.filter(e => e.kind === 'npc');
  const expected = [...NPCS.keeper.talk.flat(), ...(NPCS.keeper.react || []).flatMap(r => r.lines)].length;
  assert.equal(lines.length, expected);
  assert.equal(lines[0].text, NPCS.keeper.talk[0][0]);
  assert.ok(lines.every(e => e.speaker === 'The Keeper' && !e.editable));
  assert.match(lines[lines.length - 1].lineLabel, /after/);
});

test('texts: your new room is editable; a literal note in params.i is its own plate text', () => {
  const data = { ...EMPTY, rooms: { A9: { name: 'Annex', rects: [[1, 11, 1, 1]], map: ['.S.i'], params: { S: ['hi there'], i: ['my own plate words'] } } } };
  const es = base(data).filter(e => e.room === 'A9');
  assert.deepEqual(es.map(e => [e.kind, e.text, e.editable]), [['sign', 'hi there', true], ['lore', 'my own plate words', true]]);
  assert.equal(es[0].source, 'yours');
});

test('texts: the shipped game itself collects (A1 signs with pad words, the gate plate, the keeper)', () => {
  const meta = Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, { name: r.name, params: r.params || {} }]));
  const es = collectTexts({ shippedMaps: MAPS, shippedMeta: meta, lore: LORE, npcs: NPCS, data: EMPTY });
  const a1 = es.filter(e => e.room === 'A1');
  assert.equal(a1.filter(e => e.kind === 'sign').length, 2);
  const gate = a1.find(e => e.kind === 'lore');
  assert.equal(gate.loreId, 'gate');
  assert.match(gate.text, /GATE 3 READS YOU/);
  assert.ok(es.some(e => e.room === 'A4' && e.kind === 'npc' && e.speaker === 'The Keeper'));
  assert.ok(es.every(e => !e.editable), 'nothing shipped is editable without an override');
});

test('texts: edits write params in your rooms, keep sign shapes, and copy full params into an override', () => {
  // your room: a plain string sign stays a string; a keys/pad sign keeps both words
  const data = { ...EMPTY, rooms: { A9: { name: 'Annex', rects: [[1, 11, 1, 1]], map: ['SS'], params: { S: ['old', { keys: 'kbd', pad: 'pad' }] } } } };
  const r1 = applyEdits(data, [
    { room: 'A9', kind: 'sign', index: 0, text: 'new words' },
    { room: 'A9', kind: 'sign', index: 1, text: 'new kbd', padText: 'new pad' },
  ], { shippedMeta, lore: LORE });
  assert.deepEqual(r1.data.rooms.A9.params.S, ['new words', { keys: 'new kbd', pad: 'new pad' }]);
  assert.deepEqual(data.rooms.A9.params.S, ['old', { keys: 'kbd', pad: 'pad' }], 'input data is untouched');
  assert.equal(r1.changed.rooms, true);
  assert.equal(r1.changed.overrides, false);

  // an edited shipped room: its other params (weapons, NPCs, plates) survive the copy
  const data2 = { ...EMPTY, overrides: { A1: { map: shippedMaps.A1 } } };
  const meta2 = { A1: { name: 'Wake Cradle', params: { g: ['pistol'], n: ['keeper'], i: ['gate'], S: ['a', 'b'] } } };
  const r2 = applyEdits(data2, [{ room: 'A1', kind: 'sign', index: 1, text: 'changed' }], { shippedMeta: meta2, lore: LORE });
  assert.equal(r2.changed.overrides, true);
  assert.deepEqual(r2.data.overrides.A1.params.g, ['pistol']);
  assert.deepEqual(r2.data.overrides.A1.params.n, ['keeper']);
  assert.deepEqual(r2.data.overrides.A1.params.S, ['a', 'changed']);
  assert.equal(data2.overrides.A1.params, undefined, 'the copy is made on the clone, not the input');

  // a shipped room with no override is refused
  const r3 = applyEdits(EMPTY, [{ room: 'A1', kind: 'sign', index: 0, text: 'nope' }], { shippedMeta, lore: LORE });
  assert.equal(r3.skipped.length, 1);
  assert.deepEqual(r3.changed, { rooms: false, overrides: false });
});

test('texts: editing a plate stores literal words; unchanged words keep the shipped id', () => {
  const data = { ...EMPTY, rooms: { A9: { name: 'Annex', rects: [[1, 11, 1, 1]], map: ['ii'], params: { i: ['gate'] } } } };
  const r = applyEdits(data, [
    { room: 'A9', kind: 'lore', index: 0, text: LORE.gate },
    { room: 'A9', kind: 'lore', index: 1, text: 'brand new plate' },
  ], { shippedMeta, lore: LORE });
  assert.deepEqual(r.data.rooms.A9.params.i, ['gate', 'brand new plate']);
});

test('texts: wrapping follows the game (greedy, one space joins words), and overflow is flagged', () => {
  assert.deepEqual(wrapLines('aa bb cc', 30, measure), ['aa bb', 'cc']);
  const fits = assessSign('Short sign.', measure);
  assert.equal(fits.tooLong, false);
  assert.equal(fits.lineCount, 1);
  const long = assessSign('word '.repeat(160).trim(), measure);
  assert.equal(long.tooLong, true);
  assert.ok(long.lineCount > 10);
  const wide = assessSign(`${'x'.repeat(60)} tail.`, measure);
  assert.equal(wide.tooLong, true);
  assert.deepEqual(wide.longWords, ['x'.repeat(60)]);
  const dialog = assessDialog('A perfectly ordinary line of talk.', measure);
  assert.equal(dialog.tooLong, false);
  assert.equal(assessDialog('word '.repeat(160).trim(), measure).tooLong, true);
});

test('texts: gentle spell hints flag repeats, double spaces and missing punctuation only', () => {
  assert.deepEqual(spellHints('All good here.'), []);
  assert.ok(spellHints('the the cat.').some(h => h.type === 'repeated'));
  assert.ok(spellHints('two  spaces.').some(h => h.type === 'spaces'));
  assert.ok(spellHints('no full stop').some(h => h.type === 'punctuation'));
  assert.ok(spellHints('').some(h => h.type === 'empty'));
  assert.ok(spellHints('A heading').every(h => h.type === 'punctuation'), 'a heading gets one gentle note, not errors');
});

test('texts: search covers words, pad words, rooms and speakers', () => {
  const es = base();
  assert.equal(searchTexts(es, 'stick').length, 1);
  assert.equal(searchTexts(es, 'GATE 3')[0].kind, 'lore');
  assert.ok(searchTexts(es, 'a1').length >= 3);
  assert.equal(searchTexts(es, 'zzzz').length, 0);
  assert.equal(searchTexts(es, '').length, es.length);
});

test('BEG-12: copyRoomOverride makes a shipped room editable here, shipped data untouched', () => {
  const before = structuredClone(EMPTY);
  const r = copyRoomOverride(EMPTY, 'A1', { shippedMaps, shippedMeta });
  assert.equal(r.created, true);
  assert.deepEqual(EMPTY, before, 'input data is not mutated');
  assert.deepEqual(r.data.overrides.A1.map, shippedMaps.A1, 'the override carries the shipped map (a params-only override would fail the author check)');
  assert.deepEqual(r.data.overrides.A1.params, shippedMeta.A1.params, 'and the full shipped params, so no other list is lost');
  const es = base(r.data).filter(e => e.room === 'A1');
  const signs = es.filter(e => e.kind === 'sign');
  assert.ok(signs.length >= 2 && signs.every(e => e.editable && e.source === 'edited'), 'signs editable after the copy, in the same sitting');
  assert.ok(es.filter(e => e.kind === 'lore').every(e => e.editable));
  assert.ok(es.filter(e => e.kind === 'npc').every(e => !e.editable), 'NPC lines stay read-only (no override exists for them)');
  // Editing the copied room then saves into overrides through the existing path.
  const applied = applyEdits(r.data, [{ room: 'A1', kind: 'sign', index: 0, text: 'my new words' }], { shippedMeta, lore: LORE });
  assert.deepEqual(applied.skipped, []);
  assert.equal(applied.data.overrides.A1.params.S[0].keys, 'my new words');
  assert.equal(applied.data.overrides.A1.params.S[1], 'look up', 'the other sign\'s words survive the edit');
});

test('BEG-12: copyRoomOverride refuses rooms already yours, already copied, or unknown', () => {
  const mine = { ...EMPTY, rooms: { A9: { name: 'Annex', rects: [[1, 1, 1, 1]], map: ['.S'] } } };
  assert.equal(copyRoomOverride(mine, 'A9', { shippedMaps, shippedMeta }).created, false);
  const once = copyRoomOverride(EMPTY, 'A1', { shippedMaps, shippedMeta }).data;
  assert.equal(copyRoomOverride(once, 'A1', { shippedMaps, shippedMeta }).created, false, 'a second copy is a no-op');
  assert.equal(copyRoomOverride(EMPTY, 'Z9', { shippedMaps, shippedMeta }).created, false, 'no shipped map, no copy');
});

test('texts: sign params normalize (string, {keys,pad}, {text}, missing)', () => {
  assert.deepEqual(normalizeSign('hi'), { keys: 'hi', pad: 'hi', variant: false });
  assert.deepEqual(normalizeSign({ keys: 'k', pad: 'p' }), { keys: 'k', pad: 'p', variant: true });
  assert.deepEqual(normalizeSign({ text: 't' }), { keys: 't', pad: 't', variant: false });
  assert.deepEqual(normalizeSign(undefined), { keys: '', pad: '', variant: false });
});

test('PER-2: edits typed while a Texts save is in flight stay pending, sent edits are done', () => {
  const sent = new Map([['a', { text: 'first' }], ['b', { text: 'bee', padText: 'pad' }]]);
  const now = new Map([['a', { text: 'second, typed during the save' }], ['b', { text: 'bee', padText: 'pad' }], ['c', { text: 'new during the save' }]]);
  const left = pendingEdits(now, sent);
  assert.deepEqual([...left.keys()].sort(), ['a', 'c'], 'the retyped entry and the brand-new entry are still pending');
  assert.equal(left.get('a').text, 'second, typed during the save');
  assert.deepEqual([...pendingEdits(sent, sent).keys()], [], 'nothing retyped: the save cleared everything');
  assert.deepEqual([...pendingEdits(new Map(), sent).keys()], [], 'an edit undone during the flight stays undone');
});
