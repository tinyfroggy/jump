// Separate maps (issue #5): rooms the editor puts on a map of their own (rooms[id].world), with a
// start room (start: true) where the player wakes with the sword only. The author tool and the run
// are tried in a throwaway copy of js/, tools/ and tests/ so the repository's own files are never
// touched; the run is driven by a small script in that copy (its modules read its editor data).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { saveKey, SAVE_KEY } from '../../../js/works/save.js';
import { WORLDS, ROOM_ORDER, ROOMS } from '../../../js/works/rooms.js';
import { worldOf, MAIN_WORLD } from '../../../js/works/custom/custom.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const CW = 30, CH = 17;

function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-maps-'));
  for (const d of ['js', 'tools', 'tests']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const node = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout}${e.stderr}` }; }
  };
  const author = (...args) => node('tools/works/author-works.mjs', ...args);
  const script = (name, body) => { writeFileSync(join(dir, name), body); return node(name); };
  const maps = () => import(`${pathToFileURL(join(dir, 'js/works/room-maps.js')).href}?t=${Math.random()}`);
  return { dir, author, script, maps, done: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}
// A one-screen room: rock border and a two-row floor, with the given tiles {c,r,ch}.
function oneCell(extra = []) {
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) => (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')));
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
}
const P = { c: 3, r: CH - 3, ch: 'P' };
// "My Map": a start room A9 on the same cell as the shipped A1 (each map has its own grid) and A10
// next to it, joined by a door.
const MY_MAP = () => ({
  ...EMPTY,
  rooms: {
    A9: { name: 'Home', rects: [[1, 10, 1, 1]], map: oneCell([P]), params: {}, world: 'my-map', start: true, worldName: 'My Map' },
    A10: { name: 'Next Door', rects: [[2, 10, 1, 1]], map: oneCell(), params: {}, world: 'my-map' },
  },
  doors: [['A9', 'A10', {}]],
});

// The shipped rooms (rooms.js META without the editor's additions): every shipped room
// plays in The Unending Works, whatever separate maps a copy may also hold.
const shippedRooms = () => ROOM_ORDER.filter(id => !ROOMS[id].custom);

// The maps the author tool produces from empty editor data: the shipped game, generated
// the same way in a sandbox, so comparisons never depend on what a copy already holds.
let shippedMapsCache = null;
async function shippedMaps() {
  if (!shippedMapsCache) {
    const s = sandbox(EMPTY);
    try {
      const r = s.author();
      assert.ok(r.ok, r.out);
      shippedMapsCache = await s.maps();
    } finally { s.done(); }
  }
  return shippedMapsCache;
}

test('maps: the shipped game is one map, The Unending Works, starting in A1', () => {
  assert.ok(WORLDS.main, 'the shipped game map exists');
  assert.equal(WORLDS.main.start, 'A1');
  // Every shipped room is in the main map, and the main map holds exactly the
  // main-world rooms: shipped ones plus any editor rooms added to this map (a sound
  // main-map annex belongs here and must not false-fail — V4-tests-1).
  assert.deepEqual(WORLDS.main.rooms, ROOM_ORDER.filter(id => worldOf(id) === MAIN_WORLD), 'the main map lists every main-world room (shipped and editor-made)');
  for (const id of shippedRooms()) assert.ok(WORLDS.main.rooms.includes(id), `${id}: a shipped room is in the main map`);
  for (const [id, w] of Object.entries(WORLDS)) {
    if (id === 'main') continue;
    for (const room of w.rooms) assert.ok(!shippedRooms().includes(room), `${room}: a shipped room stays in the main map, not ${id}`);
  }
  assert.equal(saveKey(), SAVE_KEY, 'the main save key is unchanged (old saves still load)');
  assert.equal(saveKey('main'), SAVE_KEY);
  assert.equal(saveKey('my-map'), `${SAVE_KEY}@my-map`);
});

test('maps: a separate map builds next to the shipped game and leaves its rooms untouched', async () => {
  const s = sandbox(MY_MAP());
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    const { MAPS, DOOR_TABLE } = await s.maps();
    assert.ok(DOOR_TABLE.A9.some(d => d.to === 'A10' && d.side === 'R'), 'A9 opens right into A10');
    assert.ok(!(DOOR_TABLE.A1 || []).some(d => d.to === 'A9' || d.to === 'A10'), 'no door from the shipped A1 into the other map');
    assert.equal(MAPS.A9.filter(l => l.includes('P')).length, 1, 'the start room keeps its P');
    const before = await shippedMaps();
    for (const id of Object.keys(before.MAPS)) assert.deepEqual(MAPS[id], before.MAPS[id], `${id} (shipped room untouched by the separate map)`);
  } finally { s.done(); }
});

test('maps: bad maps are refused with a clear message', () => {
  const cases = [
    ['two start rooms', d => { d.rooms.A10.start = true; d.rooms.A10.map = oneCell([P]); }, /map my-map: it needs exactly one start room \(has A10, A9\)|map my-map: it needs exactly one start room \(has A9, A10\)/],
    ['no start room', d => { delete d.rooms.A9.start; d.rooms.A9.map = oneCell(); }, /map my-map: it needs exactly one start room \(has none\)/],
    ['a start room without P', d => { d.rooms.A9.map = oneCell(); }, /A9: the start room of map my-map needs exactly one player start P \(has 0\)/],
    ['P outside the start room', d => { d.rooms.A10.map = oneCell([P]); }, /A10: the wake spawn P belongs to A1 only/],
    ['a door to another map', d => { d.doors.push(['A9', 'A1', {}]); }, /door A9-A1: the rooms are on different maps/],
    ['two rooms of one map on one cell', d => { d.rooms.A10.rects = [[1, 10, 1, 1]]; d.doors = []; }, /A10: it overlaps A9 on the map|A9: it overlaps A10 on the map/],
    ['a bad map id', d => { d.rooms.A9.world = 'My Map'; d.rooms.A10.world = 'My Map'; }, /A9: map id 'My Map' must be lower-case letters, digits and dashes/],
    ['a start room on the main map', d => { d.rooms = { A9: { ...d.rooms.A10, world: undefined, start: true, rects: [[1, 11, 1, 1]] } }; d.doors = [['A9', 'A6', {}]]; }, /A9: only a separate map has a start room/],
  ];
  for (const [what, change, msg] of cases) {
    const d = MY_MAP(); change(d);
    const s = sandbox(d);
    try {
      const r = s.author('--check');
      assert.ok(!r.ok, `${what}: refused`);
      assert.match(r.out, msg, what);
    } finally { s.done(); }
  }
});

test('maps: a new game on a separate map wakes in its start room with the sword only, and keeps its own save', () => {
  const s = sandbox(MY_MAP());
  try {
    assert.ok(s.author().ok);
    const r = s.script('maps-run.mjs', `
      import { makeSim } from './tests/support/harness.mjs';
      const works = await import('./js/works/run.js');
      const { saveKey } = await import('./js/works/save.js');
      const out = { maps: works.worksMaps() };
      const run = works.startWorks(makeSim('flat').world, 'new', { skipScene: true, map: 'my-map' });
      out.map = { room: run.roomId, world: run.world, guns: [...run.guns], hook: !!run.hook.owned, goal: works.objectives(run)[0].text };
      out.mainSaved = localStorage.getItem(saveKey('main')) !== null;
      out.mapSaved = localStorage.getItem(saveKey('my-map')) !== null;
      out.mapsAfter = works.worksMaps();
      out.summary = works.saveSummary('my-map');
      const back = works.startWorks(makeSim('flat').world, 'new', { skipScene: true });
      out.main = { room: back.roomId, world: back.world };
      out.mapStillSaved = localStorage.getItem(saveKey('my-map')) !== null;
      console.log(JSON.stringify(out));
    `);
    assert.ok(r.ok, r.out);
    const out = JSON.parse(r.out.trim().split('\n').pop());
    assert.deepEqual(out.maps, [{ id: 'my-map', name: 'My Map', saved: false, complete: false, bestTime: null }], 'the title lists the map');
    assert.equal(out.map.room, 'A9', 'wakes in the start room');
    assert.equal(out.map.world, 'my-map');
    assert.deepEqual(out.map.guns, [], 'no guns: the sword only');
    assert.equal(out.map.hook, false, 'no hook');
    assert.match(out.map.goal, /^My Map\. Rooms walked: 1 of 2\./);
    assert.ok(out.mapSaved, 'the map has its own save');
    assert.ok(!out.mainSaved, 'the main game save is not touched');
    assert.deepEqual(out.mapsAfter, [{ id: 'my-map', name: 'My Map', saved: true, complete: false, bestTime: null }]);
    assert.equal(out.summary.roomId, 'A9');
    assert.deepEqual(out.main, { room: 'A1', world: 'main' }, 'a main new game still starts in A1');
    assert.ok(out.mapStillSaved, 'starting the main game over leaves the map save alone');
  } finally { s.done(); }
});
