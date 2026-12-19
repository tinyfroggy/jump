// The developer editors (editor/): their data (js/works/custom-data.js) through the map author tool
// (tools/works/author-works.mjs + custom-apply.mjs), and the play-test run. The author tool runs in a
// throwaway copy of js/ and tools/ so the repository's own files are never touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeSim } from '../support/harness.mjs';
import { works, saveMod } from '../support/works-kit.mjs';
import { CUSTOM } from '../../js/works/custom/custom.js';
import { RECTS } from '../../js/works/world/layout.js';
import { MAPS } from '../../js/works/room-maps.js';
import { moveRoom } from '../../editor/rooms/room-move.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const CW = 30, CH = 17;

// A copy of the game code with `data` as the editors' data; author(args) runs the author tool there.
function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-editor-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const author = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout}${e.stderr}` }; }
  };
  const maps = () => import(`${pathToFileURL(join(dir, 'js/works/room-maps.js')).href}?t=${Math.random()}`);
  return { dir, author, maps, done: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}
// A one-cell room: rock border, a two-row floor, a plank and the given tiles {c,r,ch}.
function oneCell(extra = []) {
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) => (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')));
  for (let c = 8; c < 14; c++) g[10][c] = '=';
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
}
const ART = { pic: { palette: { '.': null, a: '#ff0000' }, frames: [['aa', 'a.']] } };
const A9 = (extra) => ({ name: 'Test Annex', rects: [[1, 11, 1, 1]], map: oneCell(extra), params: {} });

test('editors: the repository editor data is well-formed (every foe and sprite validates)', () => {
  assert.equal(CUSTOM.version, 1);
  for (const [glyph, foe] of Object.entries(CUSTOM.foes || {})) {
    assert.match(glyph, /^[1-9]$/, `foe glyph ${glyph}`);
    assert.ok(foe && typeof foe === 'object', `foe ${glyph}`);
    if (foe.sprite) assert.ok(CUSTOM.sprites && CUSTOM.sprites[foe.sprite], `foe ${glyph} missing sprite ${foe.sprite}`);
  }
  for (const [name, spr] of Object.entries(CUSTOM.sprites || {})) {
    assert.ok(spr && Array.isArray(spr.frames) && spr.frames.length > 0, `sprite ${name} frames`);
    assert.ok(spr.palette && typeof spr.palette === 'object', `sprite ${name} palette`);
    const w = spr.frames[0][0].length, h = spr.frames[0].length;
    assert.ok(w > 0 && w <= 512 && h > 0 && h <= 512, `sprite ${name} dimensions`);
    for (const f of spr.frames) {
      assert.equal(f.length, h, `sprite ${name} frame height`);
      for (const row of f) {
        assert.equal(row.length, w, `sprite ${name} row width`);
        for (const ch of row) assert.ok(ch in spr.palette, `sprite ${name} unknown palette char ${ch}`);
      }
    }
  }
});

// The shipped maps: what the author tool produces from empty editor data, generated in
// a sandbox. A copy may legitimately hold editor-made rooms on top of the shipped game,
// so "the shipped maps" below always means this generated baseline, never the live file.
let shippedCache = null;
async function shippedMaps() {
  if (!shippedCache) {
    const s = sandbox(EMPTY);
    try {
      const r = s.author();
      assert.ok(r.ok, r.out);
      shippedCache = { text: readFileSync(join(s.dir, 'js/works/room-maps.js'), 'utf8'), ...(await s.maps()) };
    } finally { s.done(); }
  }
  return shippedCache;
}
const shippedIds = () => Object.keys(RECTS).filter(id => /^[ABC][0-9]{1,2}$/.test(id) && !Object.hasOwn(CUSTOM.rooms || {}, id));

test('editors: the author tool reproduces the live room maps byte for byte from the live editor data', async () => {
  // The consistency every committed copy must keep (V4-tests-3): room-maps.js is
  // exactly what the author tool stamps from the live custom-data.js — every room,
  // shipped and editor-made, main map and separate maps. A hand-edited or stale
  // generated file fails here by name of the differing room (the byte compare);
  // a sound editor room (door into a shipped room included) passes, because the
  // comparison is against the maps derived from this copy's own data, not against
  // the shipped-only baseline. The dev server's generation stamp line is not part
  // of either file's meaning and is stripped from both sides.
  const stripStamp = t => t.replace(/\/\/ jump-generation:.*\n?/g, '');
  const liveMaps = stripStamp(readFileSync(join(ROOT, 'js/works/room-maps.js'), 'utf8'));
  const dataText = readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8');
  const liveData = JSON.parse(dataText.slice(dataText.indexOf('{', dataText.indexOf('export default')), dataText.lastIndexOf('}') + 1));
  const s = sandbox(liveData);
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    assert.equal(stripStamp(readFileSync(join(s.dir, 'js/works/room-maps.js'), 'utf8')), liveMaps,
      'live room-maps.js is byte-for-byte what the author produces from live custom-data.js (regenerate with tools/works/author-works.mjs)');
  } finally { s.done(); }
});

test('editors: a new room, its door and a new enemy type are built into the maps', async () => {
  const data = {
    ...EMPTY,
    rooms: { A9: A9([{ c: 10, r: 14, ch: '1' }, { c: 20, r: 14, ch: 'c' }, { c: 5, r: 14, ch: 'S' }]) },
    doors: [['A9', 'A6', {}]],
    foes: { 1: { name: 'Biter', base: 'crawler', hp: 3, sprite: 'biter' } },
    sprites: { biter: { palette: { '.': null, a: '#e0614b' }, frames: [['.aa.', 'aaaa']] } },
  };
  data.rooms.A9.params = { S: ['hello'] };
  data.rooms.A9.music = 'registry';   // the room's own sounds (editor/rooms/sound-picker.js) pass the checks
  data.rooms.A9.ambience = 'B5';
  const s = sandbox(data);
  try {
    assert.ok(s.author('--check').ok, 'check mode passes');
    assert.equal(readFileSync(join(s.dir, 'js/works/room-maps.js'), 'utf8'), readFileSync(join(ROOT, 'js/works/room-maps.js'), 'utf8'), 'check mode writes nothing');
    const r = s.author();
    assert.ok(r.ok, r.out);
    const { MAPS, DOOR_TABLE } = await s.maps();
    assert.equal(MAPS.A9.length, CH);
    assert.equal(MAPS.A9[14][10], '1', 'the new enemy glyph is kept');
    const d = DOOR_TABLE.A9.find(x => x.to === 'A6');
    assert.ok(d && d.side === 'R', 'A9 opens right into A6');
    assert.ok(DOOR_TABLE.A6.some(x => x.to === 'A9' && x.side === 'L'), 'and A6 opens left into A9');
    // The default door's bottom row is the floor row: it stays floor (V5-beginner-1).
    for (let k = d.a; k < d.b; k++) assert.equal(MAPS.A9[k][d.wall], '.', `door tile ${d.wall},${k} is open`);
    assert.equal(MAPS.A9[d.b][d.wall], '#', `door tile ${d.wall},${d.b} is the floor, as painted`);
    // the shipped rooms other than A6 are unchanged (against the generated shipped
    // baseline, so rooms a copy already holds cannot clash with this test's A9)
    const before = await shippedMaps();
    for (const id of Object.keys(before.MAPS)) if (id !== 'A6') assert.deepEqual(MAPS[id], before.MAPS[id], id);
  } finally { s.done(); }
});

test('editors: a new room\'s own ambience wins over its `like` room sound in the game', async () => {
  const own = sandbox({ ...EMPTY, rooms: { A9: { ...A9(), like: 'A3', ambience: 'B5' } } });
  try {
    const { ROOMS } = await import(`${pathToFileURL(join(own.dir, 'js/works/audio/ambience.js')).href}?t=${Math.random()}`);
    assert.equal(ROOMS.A9, ROOMS.B5, 'the chosen room sound');
  } finally { own.done(); }
  const liked = sandbox({ ...EMPTY, rooms: { A9: { ...A9(), like: 'A3' } } });
  try {
    const { ROOMS } = await import(`${pathToFileURL(join(liked.dir, 'js/works/audio/ambience.js')).href}?t=${Math.random()}`);
    assert.equal(ROOMS.A9, ROOMS.A3, 'without its own ambience, the `like` room sound as before');
  } finally { liked.done(); }
});

test('editors: bad data is refused with a message that names the room and tile, and writes nothing', () => {
  const cases = [
    [{ ...EMPTY, rooms: { A9: A9([{ c: 3, r: 5, ch: 'Q' }]) } }, /A9: unknown tile 'Q' at 3,5/],
    [{ ...EMPTY, rooms: { A9: A9([{ c: 3, r: 5, ch: '7' }]) } }, /A9: unknown tile '7'/],
    [{ ...EMPTY, rooms: { A9: A9([{ c: 3, r: 5, ch: 'P' }]) } }, /A1 only/],
    [{ ...EMPTY, rooms: { A2: A9() } }, /A2: a shipped room already has this id/],
    [{ ...EMPTY, rooms: { Z9: A9() } }, /Z9: a new room id/],
    [{ ...EMPTY, rooms: { A9: { ...A9(), map: oneCell().slice(1) } } }, /A9: the map must be 30 x 17/],
    [{ ...EMPTY, doors: [['A9', 'A6', {}]] }, /door A9-A6: unknown room/],
    [{ ...EMPTY, overrides: { A2: { map: oneCell() } } }, /A2: the map must be 60 x 17/],
    [{ ...EMPTY, blocks: { brick: { art: 'nope', base: '#' } } }, /block brick: no drawing called 'nope'/],
    [{ ...EMPTY, sprites: ART, blocks: { brick: { art: 'pic', base: '%' } } }, /block brick: unknown behaviour '%'/],
    [{ ...EMPTY, sprites: ART, scenery: { Q4: { items: [] } } }, /scenery Q4: unknown room/],
    [{ ...EMPTY, sprites: ART, scenery: { A2: { items: [{ art: 'pic', layer: 'middle', x: 0, y: 0 }] } } }, /layer must be sky, back or front/],
    [{ ...EMPTY, sprites: ART, scenery: { A2: { items: [{ art: 'moon', layer: 'sky', x: 0, y: 0 }] } } }, /no drawing called 'moon'/],
    [{ ...EMPTY, sprites: ART, scenery: { A2: { items: [], tiles: { '5,5': 'brick' } } } }, /no block called 'brick' at 5,5/],
    [{ ...EMPTY, sprites: ART, reskins: { weapon_pistol: 'gun' } }, /reskin weapon_pistol: no drawing called 'gun'/],
    [{ ...EMPTY, sprites: ART, foes: { 1: { name: 'Big', base: 'crawler', hp: 2000, sprite: 'pic', boss: true } } }, /enemy 1: health must be 1 to 999/],
    [{ ...EMPTY, sprites: ART, foes: { 1: { name: 'Fast', base: 'crawler', hp: 3, sprite: 'pic', speed: 3 } } }, /enemy 1: speed must be 0\.5 to 2/],
    [{ ...EMPTY, sprites: ART, foes: { 1: { name: 'Slow', base: 'crawler', hp: 3, sprite: 'pic', speed: 0.4 } } }, /enemy 1: speed must be 0\.5 to 2/],
    [{ ...EMPTY, sprites: ART, foes: { 1: { name: 'Hard', base: 'crawler', hp: 3, sprite: 'pic', damage: 4 } } }, /enemy 1: damage must be 1 to 3/],
    [{ ...EMPTY, sprites: ART, foes: { 1: { name: 'Odd', base: 'crawler', hp: 3, sprite: 'pic', damage: 1.5 } } }, /enemy 1: damage must be 1 to 3/],
    [{ ...EMPTY, rooms: { A9: { ...A9(), music: 'nope' } } }, /A9: unknown music 'nope'/],
    [{ ...EMPTY, rooms: { A9: { ...A9(), ambience: 'drips' } } }, /A9: unknown ambience 'drips'/],
  ];
  for (const [data, want] of cases) {
    const s = sandbox(data);
    try {
      const r = s.author('--check');
      assert.equal(r.ok, false, `refused: ${want}`);
      assert.match(r.out, want);
      assert.equal(readFileSync(join(s.dir, 'js/works/room-maps.js'), 'utf8'), readFileSync(join(ROOT, 'js/works/room-maps.js'), 'utf8'));
    } finally { s.done(); }
  }
});

test('editors: lava or spikes can replace a new room\'s default ground right to the edge (air there is still refused)', async () => {
  // The Room editor's new room has a two-row rock floor (rows 15 and 16). Painting lava over all of
  // it, spikes into the walls and ceiling, is a sealed room: the edge tiles are hazards, not holes.
  const extra = [];
  for (let c = 1; c < CW - 1; c++) { extra.push({ c, r: CH - 2, ch: '~' }, { c, r: CH - 1, ch: '~' }); }
  for (let r = 3; r <= 5; r++) extra.push({ c: 0, r, ch: '>' }, { c: CW - 1, r, ch: '<' });
  for (let c = 12; c <= 15; c++) extra.push({ c, r: 0, ch: 'v' });
  extra.push({ c: 5, r: 9, ch: 'S' });
  const s = sandbox({ ...EMPTY, rooms: { A9: A9(extra) }, doors: [['A9', 'A6', {}]] });
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    const { MAPS } = await s.maps();
    assert.equal(MAPS.A9[CH - 1].slice(1, CW - 1), '~'.repeat(CW - 2), 'the bottom edge row is lava');
    assert.equal(MAPS.A9[0].slice(12, 16), 'vvvv', 'spikes in the ceiling edge');
  } finally { s.done(); }
  // A plain gap in the edge is still an accidental opening, and the message says how to fix it.
  const holes = sandbox({ ...EMPTY, rooms: { A9: A9([{ c: 8, r: CH - 1, ch: '.' }]) } });
  try {
    const r = holes.author('--check');
    assert.equal(r.ok, false);
    assert.match(r.out, /A9: opening at 8,16 is not a door \(fill the room's edge with rock, lava or spikes/);
  } finally { holes.done(); }
});

test('editors: a new room placed in the wrong spot can be moved, and its doors follow', async () => {
  // Fixtures read the generated shipped baseline (rects and maps), never the live
  // ones: a copy's own editor rooms sit in the live RECTS/MAPS and must not become
  // this fixture's neighbours (V4-tests-1).
  const shipped = await shippedMaps();
  const shippedRects = Object.fromEntries(Object.entries(RECTS).filter(([id]) => shippedIds().includes(id)));
  // A9 was placed left of A6 with a door to it; it belongs left of A8, one row down.
  const data = { ...EMPTY, rooms: { A9: A9([{ c: 10, r: 14, ch: 'c' }]) }, doors: [['A9', 'A6', {}]] };
  data.scenery = { A9: { items: [{ art: 'pic', layer: 'back', x: 40, y: 30 }] } };
  data.sprites = ART;
  const map = data.rooms.A9.map.slice();
  // Not onto another room, not off the map, and never a shipped room.
  assert.deepEqual(moveRoom(data, shippedRects, 'A9', 1, 10), { ok: false, why: 'That spot overlaps A1.' });
  assert.equal(moveRoom(data, shippedRects, 'A9', -1, 11).ok, false);
  assert.match(moveRoom(data, shippedRects, 'A2', 0, 20).why, /Only your new rooms/);
  assert.deepEqual(data.rooms.A9.rects, [[1, 11, 1, 1]], 'a refused move changes nothing');
  // With both rooms' tiles known, the auto-door to A8 is refused: A8 has 8 tiles of rock
  // behind that wall, deeper than any door tunnel (the one door rule, RDA-5/6) — the old
  // behaviour added it anyway and the build carved a dead-end pocket.
  const r = moveRoom(data, shippedRects, 'A9', 1, 12, { gridOf: id => shipped.MAPS[id] || data.rooms[id]?.map });
  assert.deepEqual(r, { ok: true, dropped: ['A6'], kept: [], added: null, addedAll: [], refused: ['A8'] });
  assert.deepEqual(data.rooms.A9.rects, [[1, 12, 1, 1]]);
  assert.deepEqual(data.doors, []);
  assert.deepEqual(data.rooms.A9.map, map, 'the tiles and enemies move with the room');
  assert.equal(data.scenery.A9.items[0].x, 40, 'and its art layers');
  // The moved room passes the game's own map checks.
  const s = sandbox(data);
  try { const a = s.author('--check'); assert.ok(a.ok, a.out); } finally { s.done(); }

  // A door that stays but lands on another wall starts again at the default place; its size is kept.
  const two = { ...EMPTY, rooms: { A9: { ...A9(), rects: [[0, 20, 1, 1]] }, A10: { ...A9(), rects: [[1, 20, 1, 1]] } }, doors: [['A9', 'A10', { off: 3, size: 3 }]] };
  assert.deepEqual(moveRoom(two, shippedRects, 'A9', 1, 21), { ok: true, dropped: [], kept: ['A10'], added: null, addedAll: [], refused: [] });
  assert.deepEqual(two.doors, [['A9', 'A10', { size: 3 }]]);
  // Moving off by itself (no neighbour) leaves it without doors until it gets one.
  assert.deepEqual(moveRoom(two, shippedRects, 'A9', 5, 25), { ok: true, dropped: ['A10'], kept: [], added: null, addedAll: [], refused: [] });
  assert.deepEqual(two.doors, []);
});

test('editors: art layers, drawn blocks, reskins and a big boss pass and leave the maps untouched', async () => {
  const shipped = await shippedMaps();
  const s = sandbox({
    ...EMPTY, sprites: ART,
    scenery: { A2: { hideSky: true, sky: ['#000000', '#223344'], items: [{ art: 'pic', layer: 'sky', x: 40, y: 20, depth: 0 }, { art: 'pic', layer: 'front', x: 0, y: 200, repeat: 32 }], tiles: { '3,15': 'brick' } } },
    blocks: { brick: { art: 'pic', base: '#' } },
    reskins: { weapon_pistol: 'pic', wk_salvager: 'pic' },
    foes: { 1: { name: 'Big One', base: 'charger', hp: 300, sprite: 'pic', size: 3, boss: true, speed: 1.5, damage: 2 } },
  });
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    assert.equal(readFileSync(join(s.dir, 'js/works/room-maps.js'), 'utf8'), shipped.text, 'no shipped room tile changes');
  } finally { s.done(); }
});

test('editors: an art layer item lands where the editor shows it with the camera in the room middle', async () => {
  const { roomMid } = await import('../../js/works/custom/art.js');
  const mid = roomMid(960, 272), at = (x, cam, d) => Math.round(x - cam * d - mid.x * (1 - d));
  for (const d of [0, 0.2, 0.5, 1, 1.4]) assert.equal(at(700, mid.x, d), 700 - mid.x, `depth ${d}`);
  assert.equal(at(100, 0, 0), at(100, 480, 0), 'depth 0 stays put on the screen');
  assert.equal(at(100, 0, 1) - at(100, 480, 1), 480, 'depth 1 moves with the room');
});

test('editors: a repainted shipped room keeps its doors open even if painted shut', async () => {
  // The fixture map is the generated shipped A1, not the live one: a live A1 may
  // carry an editor annex door whose opening is not a door of the shipped game.
  const { MAPS: shippedMapLib, DOOR_TABLE } = await shippedMaps();
  const sealed = shippedMapLib.A1.map(l => [...l]);
  const d = DOOR_TABLE.A1.find(x => x.to === 'A2');
  for (let k = d.a; k <= d.b; k++) sealed[k][d.wall] = '#'; // paint the door shut
  const s = sandbox({ ...EMPTY, overrides: { A1: { map: sealed.map(l => l.join('')) } } });
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    const out = (await s.maps()).MAPS.A1;
    for (let k = d.a; k <= d.b; k++) assert.equal(out[k][d.wall], '.', 'the door is carved again');
  } finally { s.done(); }
});

test('editors: a play-test (developer) run never clears the player\'s save', () => {
  const s = makeSim('flat');
  works.startWorks(s.world, 'new', { skipScene: true });
  saveMod.writeSave({ guns: ['pistol'], rooms: ['A1'] });
  const before = globalThis.localStorage.getItem(saveMod.SAVE_KEY);
  assert.ok(before, 'a save exists');
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'new', { skipScene: true, dev: true });
  assert.ok(run.dev, 'the run is a developer run');
  assert.equal(globalThis.localStorage.getItem(saveMod.SAVE_KEY), before, 'the save is untouched');
  works.startWorks(makeSim('flat').world, 'new', { skipScene: true });
  assert.notEqual(globalThis.localStorage.getItem(saveMod.SAVE_KEY), before, 'a real new game still starts over');
});
