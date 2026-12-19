// Campaign 4 editor findings (E4-1..E4-11): regressions for the Art editor's foe dialog
// and drawing rename/delete, foe boss untick, same-place room merges, share validation
// mirroring the author gate, room entries, art JSON import, texts params lists,
// play-data garbage events, and room deletion orphaning scenery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { foeToSave, normalizeFoe } from '../../editor/enemies/enemies.js';
import { mergeWork } from '../../editor/shared/merge.js';
import { parseShareFile, validateShareData } from '../../editor/shared/share.js';
import * as L from '../../editor/art/art-logic.js';
import { applyEdits, collectTexts } from '../../editor/texts/texts-core.js';
import { aggregate, mergeGameLogs, splitSessions, parseGameLog } from '../../editor/shared/play-data-logic.js';
import { deleteRoomData } from '../../editor/rooms/room-move.js';
import { entrySpawn } from '../../js/works/run.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const plainMap = (fill = '.') => ['#'.repeat(30), ...Array.from({ length: 15 }, () => '#' + fill.repeat(28) + '#'), '#'.repeat(30)];
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');

// --- E4-1 / E4-2 (boss fight plans) -------------------------------------------------

const bossFoe = { name: 'MyBoss', base: 'charger', hp: 80, sprite: 'tree', size: 2, boss: true, speed: 1.5, fight: { phases: [{ from: 1, moves: [{ move: 'hunt' }] }] } };

test('E4-1: the Art editor foe dialog keeps a boss fight plan while the foe stays a boss', () => {
  const fields = { name: 'MyBoss Renamed', base: 'charger', hp: 90, sprite: 'tree', air: false, size: 2, boss: true };
  const out = L.buildArtFoe(bossFoe, fields);
  assert.deepEqual(out.fight, bossFoe.fight, 'fight plan survives an Art-editor edit');
  assert.equal(out.name, 'MyBoss Renamed');
  assert.equal(out.speed, 1.5, 'speed carried forward as before');
  const plain = L.buildArtFoe(bossFoe, { ...fields, boss: false });
  // ENT-2 (supersedes E4-2's drop): unticking Boss keeps the fight plan dormant — the runtime
  // ignores it until the kind is boss again, and only an explicit remove deletes it.
  assert.deepEqual(plain.fight, bossFoe.fight, 'unticking Boss keeps the fight plan dormant, never destroys it');
  assert.equal('boss' in plain, false);
  assert.match(srcOf('editor/art/art.js'), /buildArtFoe/, 'art.js builds the foe through the helper');
});

test('E4-2/ENT-2: unticking Boss in the Enemy editor keeps the fight plan dormant (was: drops it)', () => {
  const unticked = foeToSave(bossFoe, { ...normalizeFoe(bossFoe), boss: false });
  assert.deepEqual(unticked.fight, bossFoe.fight, 'the plan survives dormant on a plain enemy — re-ticking Boss wakes it');
  assert.equal('boss' in unticked, false);
  assert.equal('boss' in unticked, false);
  const kept = foeToSave(bossFoe, normalizeFoe(bossFoe));
  assert.deepEqual(kept.fight, bossFoe.fight, 'still a boss: fight plan kept');
});

// --- E4-3 (merge same-place rooms) ----------------------------------------------------

test('E4-3: a same-place room under a different id is a conflict, not a duplicate', () => {
  const room = { name: 'Shared place', rects: [[0, 0, 1, 1]], map: plainMap() };
  const mine = { ...empty(), rooms: { A9: structuredClone(room) } };
  const sameTheirs = { ...empty(), rooms: { B9: structuredClone(room) }, doors: [['B9', 'A1', {}]] };
  const r = mergeWork(mine, sameTheirs, { shipped: ['A1'] });
  assert.deepEqual(Object.keys(r.data.rooms), ['A9'], 'identical room already mine: not added twice');
  assert.deepEqual(r.data.doors, [['A9', 'A1', {}]], 'their door follows to my room');
  const edited = structuredClone(room); edited.map[1] = '#' + '~'.repeat(28) + '#'; edited.name = 'Their edit';
  const r2 = mergeWork(mine, { ...empty(), rooms: { B9: edited } }, { shipped: ['A1'] });
  assert.deepEqual(Object.keys(r2.data.rooms), ['A9'], 'same place, different content: my room kept, theirs not duplicated');
  assert.deepEqual(r2.conflicts, ['A9'], `reported as a conflict (got ${r2.conflicts})`);
  assert.equal(r2.data.rooms.A9.name, 'Shared place');
  const r3 = mergeWork(mine, { ...empty(), rooms: { B9: edited } }, { shipped: ['A1'], takeTheirs: true });
  assert.equal(r3.data.rooms.B9, undefined, 'takeTheirs also lands on my id, not a new overlapping room');
  assert.equal(r3.data.rooms.A9.name, 'Their edit', 'takeTheirs takes their tiles');
});

test('E4-3: a partly overlapping room under a new id conflicts instead of duplicating cells', () => {
  const mine = { ...empty(), rooms: { A9: { name: 'Wide', rects: [[0, 0, 2, 1]], map: plainMap() } } };
  const theirs = { ...empty(), rooms: { B9: { name: 'Part', rects: [[0, 0, 1, 1]], map: plainMap() } } };
  const r = mergeWork(mine, theirs, { shipped: ['A1'] });
  assert.deepEqual(Object.keys(r.data.rooms), ['A9'], 'overlapping room not added on top of mine');
  assert.deepEqual(r.conflicts, ['A9']);
});

// --- E4-4 / E4-5 (share validation mirrors the author gate) ---------------------------

function validShare() {
  return {
    version: 1,
    rooms: { A9: { name: 'T', rects: [[0, 0, 1, 1]], map: plainMap() } },
    overrides: {}, doors: [],
    foes: { 1: { name: 'F', base: 'crawler', hp: 3, sprite: 'tree' } },
    sprites: { tree: art('#111111') },
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 1, y: 1 }], tiles: { '1,1': 'blk' } } },
    blocks: { blk: { art: 'tree', base: '#' } },
    reskins: { wk_eye: 'tree' },
  };
}
const SHARE_OPTS = { shippedRooms: ['A1', 'A2', 'A3', 'A7'], knownRooms: ['A1', 'A2', 'A3', 'A7', 'A9'], knownSprites: [], knownBlocks: ['blk'] };

test('E4-4: a valid shared file still passes share validation with full context', () => {
  assert.deepEqual(validateShareData(validShare(), SHARE_OPTS), []);
  assert.equal(parseShareFile(JSON.stringify(validShare()), SHARE_OPTS).ok, true);
});

test('E4-4: share validation refuses what the author gate rejects (foes, blocks, sprites)', () => {
  const bad = (label, mut, opts = SHARE_OPTS) => {
    const d = validShare(); mut(d);
    const errors = validateShareData(d, opts);
    assert.ok(errors.length, `${label} refused at preview: ${JSON.stringify(errors)}`);
    assert.equal(parseShareFile(JSON.stringify(d), opts).ok, false, `${label} refused by parseShareFile`);
  };
  bad('foe base flyer', d => { d.foes[1].base = 'flyer'; });
  bad('foe size 9', d => { d.foes[1].size = 9; });
  bad('foe hp 10000', d => { d.foes[1].hp = 10000; });
  bad('foe speed 99', d => { d.foes[1].speed = 99; });
  bad('foe damage 9', d => { d.foes[1].damage = 9; });
  bad('foe damage fractional', d => { d.foes[1].damage = 1.5; });
  // ENT-2: a dormant fight plan on a non-boss is valid data (kept, unused) — but a broken one is still refused.
  bad('dormant fight with unknown move', d => { d.foes[1].fight = { phases: [{ from: 1, moves: [{ move: 'nope' }] }] }; });
  bad('boss fight unknown move', d => { d.foes[1].boss = true; d.foes[1].fight = { phases: [{ from: 1, moves: [{ move: 'nope' }] }] }; });
  bad('boss fight bad phases', d => { d.foes[1].boss = true; d.foes[1].fight = { phases: [] }; });
  bad('block base Z', d => { d.blocks.blk.base = 'Z'; });
  bad('sprite tags out of range', d => { d.sprites.tree.tags = { idle: [0, 9] }; });
  bad('sprite tags unknown state', d => { d.sprites.tree.tags = { dance: [0, 0] }; });
  bad('sprite durations bad entry', d => { d.sprites.tree.durations = [5, 'x']; });
  bad('sprite durations too short a time', d => { d.sprites.tree.durations = [5]; });
  bad('reskin target malformed', d => { d.reskins = { 'Bad Target!': 'tree' }; });
  const dormant = validShare();
  dormant.foes[1].fight = { phases: [{ from: 1, moves: [{ move: 'hunt' }] }] };
  assert.deepEqual(validateShareData(dormant, SHARE_OPTS), [], 'a dormant fight plan on a plain enemy passes (ENT-2)');
  // Intrinsic catalogue checks also hold with no caller context at all (the old Home path).
  const d = validShare(); d.foes[1].base = 'flyer';
  assert.ok(validateShareData(d).length, 'foe base refused even without options');
  assert.equal(parseShareFile(JSON.stringify(d)).ok, false);
});

test('E4-4: share validation refuses bad scenery, rooms, doors and shipped-id reuse', () => {
  const bad = (label, mut, opts = SHARE_OPTS, want) => {
    const d = validShare(); mut(d);
    const errors = validateShareData(d, opts);
    assert.ok(errors.length, `${label} refused at preview`);
    if (want) assert.match(errors.join('\n'), want, label);
  };
  bad('scenery item missing layer', d => { delete d.scenery.A9.items[0].layer; });
  bad('scenery item missing x', d => { delete d.scenery.A9.items[0].x; });
  bad('scenery item missing y', d => { delete d.scenery.A9.items[0].y; });
  bad('scenery item unknown effect', d => { d.scenery.A9.items[0].effect = 'nope_effect'; });
  bad('scenery edgeShadows string', d => { d.scenery.A9.edgeShadows = 'yes'; });
  bad('scenery tile outside room', d => { d.scenery.A9.tiles = { '99,99': 'blk' }; });
  bad('scenery tile malformed coord', d => { d.scenery.A9.tiles = { north: 'blk' }; });
  bad('scenery tile unknown block', d => { d.scenery.A9.tiles = { '1,1': 'ghost' }; }, { ...SHARE_OPTS, knownBlocks: ['blk'] });
  bad('override wrong map size', d => { d.overrides = { A1: { map: ['###'] } }; }, undefined, /Changed room A1|map|tiles|size/i);
  bad('room boss unknown', d => { d.rooms.A9.boss = 'nobody'; });
  bad('room traps malformed', d => { d.rooms.A9.traps = [{ kind: 'bell', c: 999, r: 1 }]; });
  bad('room traps unknown kind', d => { d.rooms.A9.traps = [{ kind: 'laser', c: 1, r: 1 }]; });
  bad('room world invalid', d => { d.rooms.A9.world = 'Bad World!'; d.rooms.A9.start = true; });
  bad('room start on main map', d => { d.rooms.A9.start = true; });
  bad('room music unknown', d => { d.rooms.A9.music = 'no_such_track'; });
  bad('room ambience unknown', d => { d.rooms.A9.ambience = 'no_such_sound'; });
  bad('shipped room id as a new room', d => { d.rooms = { A1: { name: 'Fake A1', rects: [[0, 0, 1, 1]], map: plainMap() } }; }, { ...SHARE_OPTS, knownRooms: ['A1'] }, /A1/);
  bad('two rooms on the same rects', d => { d.rooms.B9 = { name: 'U', rects: [[0, 0, 1, 1]], map: plainMap() }; });
  bad('new room overlapping a shipped room', d => { d.rooms.A9.rects = [[1, 10, 1, 1]]; }, SHARE_OPTS, /overlap|A1/i);
  bad('door cell past the shared wall', d => {
    d.rooms.A9.rects = [[2, 10, 1, 1]]; d.doors = [['A9', 'A1', { cell: 99 }]];
  }, SHARE_OPTS, /door|cell/i);
  bad('door where rooms share no wall', d => { d.doors = [['A9', 'A1', {}]]; }, SHARE_OPTS, /door/i);
  bad('params list is a string', d => { d.rooms.A9.params = { S: 'hello' }; });
});

test('E4-4: Home and Art pass the shipped rooms and known drawings when opening a file', () => {
  assert.match(srcOf('editor/home/home.js'), /parseShareFile\(text, \{[^}]*shippedRooms/, 'Home passes shippedRooms');
  assert.match(srcOf('editor/home/home.js'), /knownSprites/, 'Home passes knownSprites');
  assert.match(srcOf('editor/art/art.js'), /parseShareFile\(text, \{[^}]*knownSprites/, 'Art passes knownSprites');
});

test('E4-5: malformed room entries are refused by share validation', () => {
  for (const [label, entries] of [
    ['[999,999]', { A1: [999, 999] }], ['"ab"', { A1: 'ab' }], ['5', { A1: 5 }],
    ['[1.5,2]', { A1: [1.5, 2] }], ['[-3,-3]', { A1: [-3, -3] }], ['[null,null]', { A1: [null, null] }],
    ['unknown room ZZ', { ZZ: [1, 1] }], ['three numbers', { A1: [1, 1, 1] }],
  ]) {
    const d = validShare(); d.rooms.A9.entries = entries;
    assert.ok(validateShareData(d, SHARE_OPTS).length, `entries ${label} refused`);
    assert.equal(parseShareFile(JSON.stringify(d), SHARE_OPTS).ok, false, `entries ${label} refused by parseShareFile`);
  }
  const good = validShare(); good.rooms.A9.entries = { A1: [2, 3] };
  assert.deepEqual(validateShareData(good, SHARE_OPTS), [], 'a proper entry passes');
});

test('E4-5: entrySpawn ignores malformed entries instead of spawning outside the room', () => {
  const info = entries => ({ def: { entries, map: plainMap() }, links: {}, rows: 17, cols: 30 });
  assert.deepEqual(entrySpawn(info({ A1: [1, 1] }), 'A1'), { x: 24, bottom: 32 }, 'a proper entry still works');
  for (const entries of [{ A1: [999, 999] }, { A1: 'ab' }, { A1: 5 }, { A1: [1.5, 2] }, { A1: [-3, -3] }, { A1: [null, null] }]) {
    assert.equal(entrySpawn(info(entries), 'A1'), null, `${JSON.stringify(entries)} falls back (no link, no spawn)`);
  }
});

function authorSandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c4-author-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const run = () => {
    try { execFileSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }); return { ok: true, out: '' }; }
    catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  };
  return { run, done: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}

test('E4-5/E4-7: the author gate refuses malformed entries and non-list params', () => {
  const withEntries = { ...empty(), rooms: { A9: { name: 'T', rects: [[0, 0, 1, 1]], map: plainMap(), entries: { A1: [999, 999] } } } };
  let s = authorSandbox(withEntries);
  try { const r = s.run(); assert.equal(r.ok, false, 'entries [999,999] refused by author'); assert.match(r.out, /entries/i, r.out.slice(0, 300)); }
  finally { s.done(); }
  const map = plainMap(); map[1] = '#S' + map[1].slice(2);
  const withParams = { ...empty(), rooms: { A9: { name: 'T', rects: [[0, 0, 1, 1]], map, params: { S: 'hello' } } } };
  s = authorSandbox(withParams);
  try { const r = s.run(); assert.equal(r.ok, false, 'params.S as a string refused by author'); assert.match(r.out, /params/i, r.out.slice(0, 300)); }
  finally { s.done(); }
});

// --- E4-6 (art JSON import) -----------------------------------------------------------

test('E4-6: art import leaves out author-invalid foes, blocks, reskins and drawings, with notes', () => {
  const cur = () => ({ sprites: { tree: art('#111111') }, foes: {}, blocks: {}, reskins: {} });
  const pine = art('#00ff00');
  let r = L.importArtSections(cur(), { sprites: { pine }, foes: { 1: { name: 'Bad', base: 'flyer', hp: 10000, size: 9, sprite: 'pine' } }, blocks: {}, reskins: {} });
  assert.equal(r.foes[1], undefined, 'bad foe left out');
  assert.match(r.notes.join('\n'), /enemy 1/);
  r = L.importArtSections(cur(), { sprites: { pine }, foes: {}, blocks: { BadBlk: { art: 'pine', base: 'Z' } }, reskins: {} });
  assert.deepEqual(r.blocks, {}, 'bad block left out');
  assert.match(r.notes.join('\n'), /BadBlk/);
  r = L.importArtSections(cur(), { sprites: { pine }, foes: {}, blocks: {}, reskins: { 'Bad Target!': 'pine' } });
  assert.deepEqual(r.reskins, {}, 'bad reskin left out');
  assert.match(r.notes.join('\n'), /Bad Target/);
  r = L.importArtSections(cur(), { sprites: { bad: { ...pine, tags: { idle: [0, 9] }, durations: [5, 'x'] } }, foes: {}, blocks: {}, reskins: {} });
  assert.equal(r.sprites.bad, undefined, 'drawing with bad tags/durations left out');
  assert.match(r.notes.join('\n'), /bad/);
  r = L.importArtSections(cur(), { sprites: { pine }, foes: { 1: { name: 'ExBoss', base: 'crawler', hp: 3, sprite: 'pine', fight: { phases: [{ from: 1, moves: [{ move: 'hunt' }] }] } } }, blocks: {}, reskins: {} });
  assert.ok(r.foes[1], 'a dormant fight plan on a non-boss imports (ENT-2)');
  assert.deepEqual(r.foes[1].fight.phases[0].moves, [{ move: 'hunt' }], 'and its plan survives intact');
  r = L.importArtSections(cur(), { sprites: { pine }, foes: { 1: { name: 'BadPlan', base: 'crawler', hp: 3, sprite: 'pine', fight: { phases: [{ from: 1, moves: [{ move: 'nope' }] }] } } }, blocks: {}, reskins: {} });
  assert.equal(r.foes[1], undefined, 'a broken dormant fight plan is left out');
  r = L.importArtSections(cur(), { sprites: { pine }, foes: { 1: { name: 'NoPic', base: 'crawler', hp: 3, sprite: '' } }, blocks: {}, reskins: {} });
  assert.ok(r.foes[1], 'foe with sprite "" (keep base art) is imported');
  assert.equal('sprite' in r.foes[1], false, 'empty sprite becomes no sprite key');
  r = L.importArtSections(cur(), { sprites: { pine }, foes: { 1: { name: 'Good', base: 'crawler', hp: 3, sprite: 'pine' } }, blocks: { pineblk: { art: 'pine', base: '#' } }, reskins: { wk_eye: 'pine' } });
  assert.ok(r.foes[1] && r.blocks.pineblk && r.reskins.wk_eye === 'pine', 'valid control still imports');
});

// --- E4-7 (texts params lists) ----------------------------------------------------------

test('E4-7: applying a text edit normalises a non-list params entry instead of throwing', () => {
  const r = applyEdits({ rooms: { A9: { params: { S: 'hello' } } } }, [{ room: 'A9', kind: 'sign', index: 0, text: 'hi' }]);
  assert.deepEqual(r.data.rooms.A9.params.S, ['hi'], 'string list becomes a list with the edit');
  const r2 = applyEdits({ rooms: { A9: { params: { S: { 0: 'x' } } } } }, [{ room: 'A9', kind: 'sign', index: 1, text: 'hi' }]);
  assert.deepEqual(r2.data.rooms.A9.params.S, ['x', 'hi'], 'object list becomes a list by index');
  const out = collectTexts({ shippedMaps: { A1: ['S'] }, shippedMeta: { A1: { params: { S: 'hello' } } }, data: {} });
  assert.equal(out[0].text, 'hello', 'collectTexts reads the whole string, not its first character');
});

// --- E4-8 (play data garbage events) ----------------------------------------------------

test('E4-8: play-data logic skips non-object events instead of throwing', () => {
  const garbage = { events: [null, 5, 'x', {}, { type: 'death', room: 'A1', at: 1, x: 1, y: 2 }], heat: { A1: { '1,2': 3 } }, roomStats: {} };
  const agg = aggregate(garbage);
  assert.equal(agg.totalDeaths, 1, 'the one real death still counts');
  assert.equal(mergeGameLogs([garbage, garbage]).events.length, 2, 'non-object records skipped, the rest kept');
  assert.ok(Array.isArray(splitSessions([null, 5, { type: 'session', at: 1 }])));
  assert.equal(parseGameLog('{"events":[null]}'), null, 'a log of only garbage records is refused');
  const mixed = parseGameLog(JSON.stringify({ events: [null, { type: 'death', room: 'A1', at: 1 }] }));
  assert.equal(mixed.events.length, 1, 'a mixed log keeps its real records');
});

// --- E4-9 / E4-10 (drawing rename and delete references) --------------------------------

function artData() {
  return {
    sprites: { tree: art('#111111'), pine: art('#222222') },
    foes: { 1: { name: 'F', base: 'crawler', hp: 3, sprite: 'tree' } },
    blocks: { stone: { art: 'tree', base: '#' }, tree: { art: 'tree', base: '#' } },
    reskins: { wk_eye: 'tree' },
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 0, y: 0 }], tiles: { '1,1': 'tree', '2,2': 'stone' } } },
  };
}

test('E4-9: renaming a drawing updates blocks under other names and scenery tiles', () => {
  const data = artData();
  L.applyDrawingRename(data, 'tree', 'oak');
  assert.equal(data.sprites.oak !== undefined && data.sprites.tree, undefined, 'drawing renamed');
  assert.equal(data.blocks.stone.art, 'oak', 'block under another name follows');
  assert.ok(data.blocks.oak && data.blocks.oak.art === 'oak' && !data.blocks.tree, 'same-name block renamed');
  assert.equal(data.foes[1].sprite, 'oak');
  assert.equal(data.reskins.wk_eye, 'oak');
  assert.equal(data.scenery.A9.items[0].art, 'oak', 'scenery item follows');
  assert.equal(data.scenery.A9.tiles['1,1'], 'oak', 'scenery tile naming the renamed block follows');
  assert.equal(data.scenery.A9.tiles['2,2'], 'stone', 'other tiles untouched');
  const sc = { A9: { items: [{ art: 'tree' }], tiles: { '1,1': 'tree' } } };
  L.followRenamesInScenery(sc, { tree: 'oak' });
  assert.equal(sc.A9.items[0].art, 'oak');
  assert.equal(sc.A9.tiles['1,1'], 'oak', 'save-time scenery following covers tiles, not just items');
  assert.match(srcOf('editor/art/art.js'), /renameEditorDrawing/, 'art.js rename uses the helper');
  assert.match(srcOf('editor/art/art-logic.js'), /export function renameEditorDrawing[\s\S]{0,400}applyDrawingRename/, 'the rename helper applies the drawing rename');
  assert.match(srcOf('editor/art/art-logic.js'), /followRenamesInScenery\(next, renamed, tileRenamed\)/, 'save-time scenery following uses the helper');
});

test('E4-10: blocks using a drawing as their art are named before deletion', () => {
  const data = artData();
  assert.deepEqual(L.blocksUsingArt(data, 'tree').sort(), ['stone', 'tree']);
  assert.match(srcOf('editor/art/art.js'), /blocksUsingArt/, 'the delete guard checks blocks by their art, not only by name');
});

// --- E4-11 (deleting a room orphans its scenery) -----------------------------------------

test('E4-11: deleting a room also deletes its art layers, override and doors', () => {
  const data = {
    rooms: { A9: { name: 'T', rects: [[0, 0, 1, 1]], map: plainMap() } },
    overrides: { A9: { map: plainMap() } },
    scenery: { A9: { items: [{ art: 'tree' }], tiles: {} }, A2: { items: [], tiles: {} } },
    doors: [['A9', 'A1', {}], ['A1', 'A2', {}]],
  };
  deleteRoomData(data, 'A9');
  assert.equal(data.rooms.A9, undefined);
  assert.equal(data.scenery.A9, undefined, 'art layers go with the room');
  assert.equal(data.overrides.A9, undefined, 'an override entry under the same id goes too');
  assert.deepEqual(data.doors, [['A1', 'A2', {}]], 'its doors go, others stay');
  assert.ok(data.scenery.A2, 'other rooms untouched');
  assert.match(srcOf('editor/rooms/rooms.js'), /deleteRoomData/, 'rooms.js deletes room data through the helper');
});
