// Version history for the editors (editor/shared/history-logic.js): what changed in one plain line,
// and which saved copies are kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeData, sameData, stableKey, summarizeDiff, pruneSnapshots, groupByDay, dayKey } from '../../editor/shared/history-logic.js';

const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa']], fps: 6 });
const room = map => ({ name: 'R', rects: [[20, 20, 1, 1]], map: map || ['###', '#.#', '###'] });

test('a first copy and an unchanged copy are said plainly', () => {
  assert.equal(summarizeDiff(null, empty()), 'First saved copy');
  const d = { ...empty(), rooms: { A9: room() } };
  assert.equal(summarizeDiff(d, JSON.parse(JSON.stringify(d))), 'No changes');
});

test('rooms added, changed and removed are named by id', () => {
  const a = { ...empty(), rooms: { A9: room(['###']), B2: room(['...']) } };
  const b = { ...empty(), rooms: { A9: room(['#.#']), C3: room() } };
  assert.equal(summarizeDiff(a, b), 'C3 added · B2 removed · A9 changed');
  assert.equal(summarizeDiff(empty(), { ...empty(), rooms: { A9: room() } }), 'A9 added');
});

test('a repainted shipped room is an override, said by id', () => {
  const a = { ...empty(), overrides: { A1: { map: ['###'] } } };
  const b = { ...empty(), overrides: { A1: { map: ['#.#'] } } };
  assert.equal(summarizeDiff(a, b), 'A1 changed');
  assert.equal(summarizeDiff(empty(), b), 'A1 added');
});

test('drawings, enemies, blocks and redrawn art are counted in plain words', () => {
  const a = { ...empty(), sprites: { tree: art('#111111') }, foes: { 1: { name: 'Bob', base: 'crawler', hp: 3, sprite: 'tree' } } };
  const b = {
    ...empty(),
    sprites: { tree: art('#222222'), rock: art('#333333'), moon: art('#444444') },
    foes: { 1: { name: 'Bob', base: 'crawler', hp: 4, sprite: 'tree' }, 2: { name: 'Ann', base: 'pod', hp: 2, sprite: 'rock' } },
    blocks: { rock: { art: 'rock', base: '#' } },
    reskins: { wk_eye: 'tree' },
  };
  const s = summarizeDiff(a, b);
  assert.match(s, /2 drawings added/);
  assert.match(s, /1 drawing changed/);
  assert.match(s, /1 enemy added/);
  assert.match(s, /\+\d+ more$/);
  // the rest, one section at a time so the short line has room for each
  assert.match(summarizeDiff(a, { ...a, foes: b.foes }), /1 enemy added · 1 enemy changed/);
  assert.match(summarizeDiff(a, { ...a, blocks: b.blocks }), /1 block added/);
  assert.match(summarizeDiff(a, { ...a, reskins: b.reskins }), /1 redrawn game picture added/);
});

test('doors and art layers are counted too', () => {
  const a = empty();
  const b = {
    ...empty(),
    doors: [['A9', 'A7', {}]],
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 0, y: 0 }], tiles: {} } },
  };
  const s = summarizeDiff(a, b);
  assert.match(s, /1 door added/);
  assert.match(s, /1 room with art layers added/);
  assert.match(summarizeDiff(b, a), /1 door removed/);
});

test('a long summary names three things and counts the rest', () => {
  const a = empty();
  const b = {
    ...empty(),
    rooms: { A9: room(), A10: room(), A11: room(), A12: room() },
    sprites: { one: art('#111111'), two: art('#222222') },
    foes: { 1: { name: 'Bob', base: 'crawler', hp: 3, sprite: 'one' } },
    doors: [['A9', 'A7', {}]],
    blocks: { one: { art: 'one', base: '#' } },
    reskins: { wk_eye: 'one' },
  };
  const s = summarizeDiff(a, b);
  assert.match(s, /4 rooms added/);
  assert.match(s, /2 drawings added/);
  assert.match(s, /1 enemy added/);
  assert.match(s, /\+\d+ more$/, '');
  // exactly three named parts, then the count of the rest
  assert.equal(s.split('·').length, 4);
});

test('many changed rooms are a count, not a wall of ids', () => {
  const a = { ...empty(), rooms: { A9: room(), A10: room(), A11: room(), A12: room() } };
  const b = { ...empty(), rooms: Object.fromEntries(Object.keys(a.rooms).map(id => [id, room(['...'])])) };
  assert.equal(summarizeDiff(a, b), '4 rooms changed');
});

test('copies compare equal whatever their key order, and normalizing fills the gaps', () => {
  const a = { rooms: { A9: { name: 'R', map: ['#'] } }, sprites: {} };
  const b = { sprites: {}, rooms: { A9: { map: ['#'], name: 'R' } } };
  assert.ok(sameData(a, b));
  assert.ok(!sameData(a, { ...a, sprites: { x: art('#fff000') } }));
  assert.equal(stableKey({ b: 1, a: [2, { d: 4, c: 3 }] }), stableKey({ a: [2, { c: 3, d: 4 }], b: 1 }));
  const n = normalizeData({ rooms: { A9: room() } });
  assert.deepEqual(Object.keys(n).sort(), ['blocks', 'doors', 'foes', 'overrides', 'reskins', 'rooms', 'scenery', 'sprites', 'version']);
  assert.deepEqual(normalizeData(null), empty());
  assert.deepEqual(normalizeData({ doors: 'nope' }).doors, []);
});

const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo, d, h, mi).getTime();
const snap = (time, id) => ({ id: id ?? `s${time}`, time, editor: 'Room editor', summary: 'x', data: empty() });

test('pruning keeps the newest 200', () => {
  const now = at(2026, 11, 14, 12);
  const list = Array.from({ length: 250 }, (_, i) => snap(now - (249 - i) * 60000));
  const kept = pruneSnapshots(list, now);
  assert.equal(kept.length, 200);
  assert.equal(kept[0].time, now);
  assert.equal(kept[199].time, now - 199 * 60000);
});

test('pruning also keeps one copy a day for the last 30 days, and drops older overflow', () => {
  // 10 copies an hour apart each day, for 40 days ending today: 400 copies.
  const now = at(2026, 11, 14, 20);
  const list = [];
  for (let day = 39; day >= 0; day--) for (let h = 0; h < 10; h++) list.push(snap(at(2026, 11, 14 - day, h)));
  const kept = pruneSnapshots(list, now);
  const days = new Set(kept.map(s => dayKey(s.time)));
  // one a day for the last 30 days, on top of the newest 200 (which cover the last 20 days)
  for (let day = 29; day >= 0; day--) assert.ok(days.has(dayKey(at(2026, 11, 14 - day))), `day ${day} ago kept`);
  // nothing from 31+ days ago survives: it is past both rules
  assert.ok(!days.has(dayKey(at(2026, 11, 14 - 31))));
  assert.ok(!days.has(dayKey(at(2026, 11, 14 - 39))));
  assert.equal(kept.length, 210);
  // the kept copy for a day kept only by the per-day rule is that day's newest
  const keptIds = new Set(kept.map(s => s.id));
  assert.ok(keptIds.has(`s${at(2026, 11, 14 - 25, 9)}`));
  assert.ok(!keptIds.has(`s${at(2026, 11, 14 - 25, 0)}`));
});

test('a sparse old copy still kept when it is among the newest 200 is not pruned', () => {
  const now = at(2026, 11, 14, 12);
  const old = snap(at(2026, 0, 1, 12), 'old');
  const kept = pruneSnapshots([old, snap(now, 'new')], now);
  assert.deepEqual(kept.map(s => s.id), ['new', 'old']);
});

test('pruning takes any order, drops timeless copies and changes nothing', () => {
  const now = at(2026, 11, 14, 12);
  const list = [snap(now - 1000, 'b'), { id: 'bad', time: NaN }, snap(now, 'a')];
  const copy = [...list];
  assert.deepEqual(pruneSnapshots(list, now).map(s => s.id), ['a', 'b']);
  assert.deepEqual(list, copy);
  assert.deepEqual(pruneSnapshots(null, now), []);
  assert.deepEqual(pruneSnapshots([], now, { keep: 0, days: 0 }), []);
});

test('grouping is by local day, newest first, with Today and Yesterday', () => {
  const now = at(2026, 11, 14, 12);
  const list = [
    snap(at(2026, 11, 12, 9), 'two-days'),
    snap(at(2026, 11, 14, 8), 'today-early'),
    snap(at(2026, 11, 13, 23), 'yesterday'),
    snap(at(2026, 11, 14, 11), 'today-late'),
  ];
  const groups = groupByDay(list, now);
  assert.deepEqual(groups.map(g => g.items.map(s => s.id)), [['today-late', 'today-early'], ['yesterday'], ['two-days']]);
  assert.match(groups[0].label, /^Today · 14 Dec 2026$/);
  assert.match(groups[1].label, /^Yesterday · 13 Dec 2026$/);
  assert.equal(groups[2].label, '12 Dec 2026');
  assert.equal(groups[0].day, '2026-12-14');
  assert.deepEqual(groupByDay([], now), []);
});
