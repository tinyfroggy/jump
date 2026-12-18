// V6-beginner-1 guard: the first room a beginner adds in each district gets the next free id
// (A9, B9, C10 on a clean copy — what the Room editor's nextId hands out). Tests must never
// hard-code one of those ids as "free" or "unlit": a beginner's own first room then breaks
// `npm run check` on work the editor called fine. So this guard adds one editor room per
// district — with the ids computed here, at free map cells, with a sky picture of its own like
// a beginner's room — to a scratch copy of the game, regenerates its maps, and runs the
// id-sensitive tests against that copy (scoped by name: running those whole files nested
// would re-run every sandbox author build in rooms-world.test.mjs and contend with the
// suite's browser tests under load — wave 7 check runs showed exactly those flakes). If a
// hard-coded next id creeps back into one of them, this test fails with the nested output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECTS } from '../../js/works/world/layout.js';
import { CUSTOM, customRoomIds } from '../../js/works/custom/custom.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

// The next id the editor would hand out in a district (editor/rooms/rooms.js nextId: first
// number whose id is in neither the live rects — shipped rooms included — nor the editor data).
function nextEditorId(letter) {
  for (let n = 1; n < 100; n++) {
    const id = `${letter}${n}`;
    if (!RECTS[id] && !customRoomIds().includes(id)) return id;
  }
  throw new Error(`no next room id for district ${letter}`);
}

const blankRoom = () => Array.from({ length: 17 }, (_, r) =>
  Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 15) ? '#' : '.').join(''));

test('next room ids: the id-sensitive tests pass with a beginner room in every district (V6-beginner-1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-next-ids-'));
  try {
    for (const part of ['js', 'editor', 'tests', 'tools']) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
    cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));

    // One editor room per district, at the ids the editor hands out next, on free main-map
    // cells, each with a sky picture of its own (the intake-light failure needed scenery).
    const taken = new Set(Object.values(RECTS).flatMap(rects => rects.flatMap(([x, y, w, h]) =>
      Array.from({ length: w * h }, (_, i) => `${x + (i % w)},${y + Math.floor(i / w)}`))));
    const freeCell = () => {
      for (let y = 0; y < 40; y++) for (let x = 0; x < 50; x++) {
        const key = `${x},${y}`;
        if (!taken.has(key)) { taken.add(key); return [x, y]; }
      }
      throw new Error('no free map cell for a guard room');
    };
    const data = JSON.parse(JSON.stringify({ ...CUSTOM, rooms: { ...CUSTOM.rooms }, scenery: { ...CUSTOM.scenery }, sprites: { ...CUSTOM.sprites } }));
    data.sprites.guard_pic = { palette: { '.': null, a: '#ffca42' }, frames: [['aa', 'aa']], fps: 1, facesLeft: true, kind: 'enemy' };
    const guardIds = [];
    for (const letter of ['A', 'B', 'C']) {
      const id = nextEditorId(letter);
      guardIds.push(id);
      const [x, y] = freeCell();
      data.rooms[id] = { name: `Guard room ${id}`, rects: [[x, y, 1, 1]], map: blankRoom(), params: {} };
      data.scenery[id] = { items: [{ art: 'guard_pic', layer: 'sky', x: 10, y: 10 }] };
    }
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);

    // Regenerate the scratch copy's maps so its ROOMS holds the guard rooms too.
    // A nested --test must not inherit the parent runner's context markers, or Node refuses to
    // run ("node:test run() is being called recursively… skipping") and passes vacuously.
    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT;
    delete childEnv.NODE_TEST_WORKER_ID;
    const run = (args, opts = {}) => execFileSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 600_000, env: childEnv, ...opts });
    let authorOut = '';
    try { authorOut = run(['tools/works/author-works.mjs']); }
    catch (e) { assert.fail(`the author refused the guard rooms (${guardIds.join(', ')}):\n${e.stdout || ''}${e.stderr || e.message}`); }

    const nested = (args, label, mustMention) => {
      let out = '';
      try { out = run(['--test', ...args]); }
      catch (e) {
        const failed = `${e.stdout || ''}${e.stderr || ''}`;
        assert.fail(`${label}: the id-sensitive tests fail with guard rooms ${guardIds.join(', ')} added:\n${failed.slice(-4000)}`);
      }
      // The nested run must really have run the named tests (a skipped nested run would pass
      // vacuously): its report has to name them and show no failures.
      for (const needle of mustMention) assert.ok(out.includes(needle), `${label}: nested run never reported "${needle}" — it did not run everything:\n${out.slice(-2000)}`);
      assert.doesNotMatch(out, /ℹ fail [1-9]/, `${label}: nested run reports failures`);
    };
    // mustMention names one needle per pattern alternative: renaming any of those tests drops
    // its needle from the nested report and fails here, instead of silently losing its coverage.
    nested(['--test-name-pattern', 'duplicate carries foeParams|renaming a room moves every reference|plate drawn only in A1-A8|likeWall reference is sorted|only content is a borrowed wall',
      'tests/editor/foe-core.test.mjs', 'tests/editor/rooms-world.test.mjs', 'tests/works/art/intake-light.test.mjs', 'tests/works/art/like-wall.test.mjs'], 'id-sensitive tests',
      ['room duplicate carries foeParams', 'renaming a room moves every reference', 'plate drawn only in A1-A8', 'likeWall reference is sorted', 'only content is a borrowed wall']);
    nested(['tests/works/world/progress.test.mjs'], 'progress file (fast, whole)',
      ['the shipped game can be finished', 'reachable sets for fixed item sets']);
    nested(['--test-name-pattern', 'no shipped room is flagged', 'tests/editor/room-templates-wayback.test.mjs'], 'way-back shipped test',
      ['no shipped room is flagged']);
    assert.match(authorOut, /wrote/, 'the scratch maps were regenerated');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
