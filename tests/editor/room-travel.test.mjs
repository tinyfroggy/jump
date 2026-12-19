// Lifts and hatches name a room (params j / u, { to: room }). Deleting a room in the Room editor
// clears them with every other reference (NEW-rooms-data-3), and the author gate refuses one that
// goes to a room that does not exist (NEW-rooms-data-4): the game parsed the target only when the
// player rode it, and threw there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deleteRoomData } from '../../editor/rooms/room-move.js';
import { PARAM_REFS } from '../../editor/shared/room-refs.js';
import { TRAVEL_GLYPHS } from '../../tools/works/custom-apply.mjs';
import { MAPS } from '../../js/works/room-maps.js';
import { ROOMS } from '../../js/works/rooms.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const plainMap = () => ['#'.repeat(30), ...Array.from({ length: 15 }, () => '#' + '.'.repeat(28) + '#'), '#'.repeat(30)];

function author(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-travel-author-'));
  try {
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
    try { execFileSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }); return { ok: true, out: '' }; }
    catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('the author tool checks exactly the glyphs room-refs.js lists as going to a room', () => {
  const toGlyphs = Object.keys(PARAM_REFS).filter(g => PARAM_REFS[g] === 'to').sort();
  assert.deepEqual(Object.keys(TRAVEL_GLYPHS).sort(), toGlyphs);
});

test('NEW-rooms-data-3: deleting a room clears a like and a lift going there', () => {
  const data = {
    ...empty(),
    rooms: {
      B9: { name: 'Gone', rects: [[0, 0, 1, 1]], map: plainMap() },
      B10: { name: 'Stays', rects: [[1, 0, 1, 1]], map: plainMap(), like: 'B9', entries: { B9: [2, 2] }, params: { j: [{ to: 'B9' }, { to: 'A7' }] } },
    },
    overrides: { A7: { map: MAPS.A7, params: { ...ROOMS.A7.params, j: [{ to: 'B9' }] } } },
    doors: [['B9', 'B10', {}]],
  };
  deleteRoomData(data, 'B9');
  assert.equal(data.rooms.B9, undefined);
  assert.equal(data.rooms.B10.like, undefined, 'like naming the deleted room is gone');
  assert.deepEqual(data.rooms.B10.entries, {});
  assert.deepEqual(data.rooms.B10.params.j, [{}, { to: 'A7' }], 'the lift to the deleted room no longer goes there; the other stays');
  assert.deepEqual(data.overrides.A7.params.j, [{}]);
  assert.deepEqual(data.doors, []);
  assert.doesNotMatch(JSON.stringify(data), /"B9"/);
});

test('NEW-rooms-data-4: the author gate refuses a lift going to a room that does not exist', () => {
  const override = to => ({ ...empty(), overrides: { A7: { map: MAPS.A7, params: { ...ROOMS.A7.params, j: [{ to }] } } } });
  const good = author(override('C7'));
  assert.equal(good.ok, true, `a lift to C7 passes: ${good.out.slice(0, 400)}`);
  const bad = author(override('C99'));
  assert.equal(bad.ok, false, 'a lift to C99 is refused');
  assert.match(bad.out, /A7: params\.j\[0\] \(lift\) goes to unknown room 'C99'/);
});
