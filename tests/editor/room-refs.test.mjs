// Every place in the editors' data that names a room (editor/shared/room-refs.js), and the merge
// following all of them when it renames or drops a room of theirs (ROOMDATA-1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mergeWork } from '../../editor/shared/merge.js';
import { ROOM_FIELDS, OVERRIDE_FIELDS, SCENERY_FIELDS, PARAM_REFS, REF, roomRefs, remapRoomRefs, unknownRoomFields, flagRoom } from '../../editor/shared/room-refs.js';
import DATA from '../../js/works/custom-data.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SHIPPED = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'C5', 'C7'];

// The fields custom.js documents for one section: the words inside `{ [id]: { ... } }` on its
// line(s), plus every `field` it explains in backticks until the next section.
function documentedFields(section, next) {
  const head = readFileSync(`${ROOT}js/works/custom/custom.js`, 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(2)).join('\n');
  const from = head.search(new RegExp(`^ +${section} +\\{`, 'm')), to = head.search(new RegExp(`^ +${next} +\\{`, 'm'));
  const block = head.slice(from, to > from ? to : undefined);
  const open = block.indexOf(': {', block.indexOf('{')) + 3;
  let depth = 1, i = open;
  for (; i < block.length && depth; i++) { if ('{[('.includes(block[i])) depth++; else if ('}])'.includes(block[i])) depth--; }
  let inner = block.slice(open, i - 1);
  for (let prev = ''; prev !== inner;) { prev = inner; inner = inner.replace(/\[[^[\]]*\]|\([^()]*\)/g, ''); }
  const fields = new Set(inner.split(/[,|]/).map(s => (/^\s*([a-zA-Z]+)\??\s*(?::|$)/.exec(s) || [])[1]).filter(Boolean));
  for (const m of block.matchAll(/`([a-zA-Z]+)`(?=:)/g)) fields.add(m[1]);
  return fields;
}

test('every room field custom.js documents is sorted in room-refs.js (a room reference cannot be missed)', () => {
  const rooms = documentedFields('rooms', 'overrides');
  for (const f of ['name', 'rects', 'map', 'like', 'entries', 'boss', 'traps']) assert.ok(rooms.has(f), `the doc parser still finds ${f}`);
  for (const f of rooms) assert.ok(Object.hasOwn(ROOM_FIELDS, f), `rooms[id].${f} is documented in custom.js but not sorted in ROOM_FIELDS (editor/shared/room-refs.js): does it name a room?`);
  for (const f of documentedFields('overrides', 'doors')) assert.ok(Object.hasOwn(OVERRIDE_FIELDS, f), `overrides[id].${f} is not sorted in OVERRIDE_FIELDS`);
  const scenery = documentedFields('scenery', 'blocks');
  for (const f of ['items', 'tiles', 'hideSky']) assert.ok(scenery.has(f), `the doc parser still finds scenery ${f}`);
  for (const f of scenery) if (f !== 'item') assert.ok(Object.hasOwn(SCENERY_FIELDS, f), `scenery[id].${f} is not sorted in SCENERY_FIELDS`);
});

test('the game\'s own editor data uses only sorted room fields', () => {
  assert.deepEqual(unknownRoomFields(DATA), []);
  assert.deepEqual(unknownRoomFields({ rooms: { A9: { name: 'x', portal: 'B9' } } }), ['rooms.A9.portal'], 'an unsorted field is found');
});

// A room of theirs naming room B9 in every reference field there is. KITCHEN_SINK must hold every
// field of ROOM_FIELDS (checked below), so a field added to the list is exercised here too.
const kitchenSink = ref => ({
  name: 'Theirs', rects: [[30, 2, 1, 1]], map: ['#j.u.l#'], world: undefined, start: undefined, worldName: undefined,
  boss: undefined, traps: undefined, music: 'rest', foeParams: { '2': [{ hp: 9 }] },
  like: ref, ambience: ref,
  entries: { [ref]: [1, 0], A7: [2, 0] },
  params: { j: [{ to: ref }], u: [{ to: ref }], l: [`shutter:${ref}`, 'lift:C7'], S: ['B9 is a word on a sign'] },
  cond: { H: `shutter:${ref}`, ':': `ladder:${ref}` },
});

test('the kitchen-sink room holds every sorted room field and every reference kind', () => {
  const r = kitchenSink('B9');
  for (const f of Object.keys(ROOM_FIELDS)) assert.ok(Object.hasOwn(r, f), `kitchenSink has ${f}`);
  for (const g of Object.keys(PARAM_REFS)) assert.ok(r.params[g], `kitchenSink params has ${g}`);
  const refs = roomRefs({ rooms: { A9: r }, overrides: { C7: { map: ['.'], params: { j: [{ to: 'B9' }] } } }, doors: [['A9', 'B9', {}]] });
  const kinds = new Set(refs.map(x => x.field.toString().split(/[.[]/)[0]));
  for (const [f, kind] of Object.entries(ROOM_FIELDS)) if (kind) assert.ok(kinds.has(f), `roomRefs reports ${f}`);
  assert.ok(refs.some(x => x.where === 'overrides.C7' && x.id === 'B9'), 'override params are walked');
  assert.ok(refs.some(x => x.door && x.id === 'B9'), 'doors are walked');
  assert.ok(!refs.some(x => x.id === 'B9 is a word on a sign'), 'sign text is not a room');
});

test('ROOMDATA-1: a renamed room of theirs takes every reference along (nothing still names the old id)', () => {
  // Mine has a B9 somewhere else, so their B9 is renamed; their A9 names B9 in every field.
  const mine = { rooms: { B9: { name: 'Mine', rects: [[7, 10, 1, 1]], map: ['#.#'] } } };
  const theirs = {
    rooms: { B9: { name: 'Their nine', rects: [[20, 20, 1, 1]], map: ['...'] }, A9: kitchenSink('B9') },
    overrides: { C7: { map: ['.'], params: { j: [{ to: 'B9' }], l: ['shutter:B9'] } } },
    doors: [['A9', 'B9', {}]],
    scenery: { B9: { items: [], tiles: {}, hideSky: true } },
  };
  const { data, notes } = mergeWork(mine, theirs, { shipped: SHIPPED });
  const to = Object.keys(data.rooms).find(id => data.rooms[id].name === 'Their nine');
  assert.ok(to && to !== 'B9', `their B9 was renamed (${notes})`);
  assert.equal(data.rooms.B9.name, 'Mine');
  // Deep scan: outside mine's own B9, no string names B9 any more except the sign's text.
  const hits = [];
  const scan = (v, path) => {
    if (typeof v === 'string') { if (/\bB9\b/.test(v) && !path.endsWith('.S.0')) hits.push(`${path} = ${v}`); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (path === 'rooms' && k === 'B9') continue;
      if (/\bB9\b/.test(k)) hits.push(`${path}.${k} (key)`);
      scan(x, `${path}.${k}`);
    }
  };
  for (const k of ['rooms', 'overrides', 'doors', 'scenery']) scan(data[k], k);
  assert.deepEqual(hits, [], 'every reference follows the rename');
  const a9 = data.rooms.A9;
  assert.equal(a9.like, to); assert.equal(a9.ambience, to);
  assert.deepEqual(Object.keys(a9.entries).sort(), ['A7', to].sort());
  assert.equal(a9.params.j[0].to, to); assert.equal(a9.params.u[0].to, to);
  assert.deepEqual(a9.params.l, [`shutter:${to}`, 'lift:C7']);
  assert.deepEqual(a9.cond, { H: `shutter:${to}`, ':': `ladder:${to}` });
  assert.equal(a9.params.S[0], 'B9 is a word on a sign', 'text is never rewritten');
  assert.equal(data.overrides.C7.params.j[0].to, to);
  assert.ok(data.doors.some(d => d[0] === 'A9' && d[1] === to));
  assert.equal(data.scenery[to].hideSky, true);
});

test('ROOMDATA-1: `like` follows a renamed room and never lands on a different room holding the old id', () => {
  // The auditor's probe: theirs A9 (clashes, renamed) like B9 (clashes, renamed).
  const mine = { rooms: { A9: { name: 'Mine A9', rects: [[7, 10, 1, 1]], map: ['#.#'] }, B9: { name: 'Mine B9', rects: [[8, 10, 1, 1]], map: ['#.#'] } } };
  const theirs = { rooms: { A9: { name: 'Their A9', rects: [[30, 2, 1, 1]], map: ['...'], like: 'B9' }, B9: { name: 'Their B9', rects: [[31, 2, 1, 1]], map: ['...'] } } };
  const { data } = mergeWork(mine, theirs, { shipped: SHIPPED });
  const idOf = name => Object.keys(data.rooms).find(id => data.rooms[id].name === name);
  assert.equal(data.rooms[idOf('Their A9')].like, idOf('Their B9'));
  assert.notEqual(data.rooms[idOf('Their A9')].like, 'B9', 'not mine\'s B9');
});

test('ROOMDATA-1: a dropped room takes its references away (like, entries, lift targets, doors)', () => {
  // District C is full on mine's side, so their new C room has no free id and is left out.
  const rooms = {};
  for (let n = 1; n <= 99; n++) rooms[`C${n}`] = { name: `c${n}`, rects: [[n, 40, 1, 1]], map: ['#'] };
  const mine = { rooms };
  const theirs = {
    rooms: {
      C5: { name: 'Their C5', rects: [[0, 60, 1, 1]], map: ['.'] },
      A9: { name: 'Their A9', rects: [[30, 2, 1, 1]], map: ['.'], like: 'C5', entries: { C5: [0, 0], A7: [0, 0] }, params: { j: [{ to: 'C5', x: 1 }] } },
    },
    doors: [['A9', 'C5', {}]],
  };
  const { data, notes } = mergeWork(mine, theirs, { shipped: ['A7'] });
  assert.match(notes.join('\n'), /C5 .*no free room id/);
  const a9 = data.rooms.A9;
  assert.equal(a9.like, undefined);
  assert.deepEqual(Object.keys(a9.entries), ['A7']);
  assert.deepEqual(a9.params.j, [{ x: 1 }], 'the lift keeps its place in the list, without a target');
  assert.ok(!data.doors.some(d => d.includes('A9')), 'the door to the dropped room goes');
});

test('remapRoomRefs: swapping ids in one entries object never overwrites one with the other', () => {
  const d = { rooms: { A9: { entries: { A10: [1, 1], A11: [2, 2] } } } };
  remapRoomRefs(d, new Map([['A10', 'A11'], ['A11', 'A12']]));
  assert.deepEqual(d.rooms.A9.entries, { A11: [1, 1], A12: [2, 2] });
});

test('flagRoom reads the room out of a room flag only', () => {
  assert.equal(flagRoom('shutter:B1'), 'B1');
  assert.equal(flagRoom('lift:C7'), 'C7');
  assert.equal(flagRoom('technician'), null);
  assert.equal(flagRoom('wall:A1:3,4'), null);
  assert.equal(REF.ROOM, 'room');
});
