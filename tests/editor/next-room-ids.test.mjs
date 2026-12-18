// V6-beginner-1 / V7BEGIN-2 guard: the first room a beginner adds in each district gets the
// next free id (A9, B9, C10 on a clean copy — what the Room editor's nextId hands out). Tests
// must never hard-code one of those ids as "free" or "unlit": a beginner's own first room then
// breaks `npm run check` on work the editor called fine. Two layers, both systematic over the
// whole tests/ tree rather than a hand-kept list of files:
//   1. A static scan (below) reads every test file and flags a literal room id passed as the
//      new-id target of duplicateRoomData/renameRoomData (the two APIs that refuse an id
//      already in the live rects) or compared against nextRoomId — unless the literal is a
//      shipped id (always taken) or the call is asserted refused within a few lines.
//   2. This file's runtime fixture adds one editor room per district — with the ids computed
//      here, at free map cells, with a sky picture of its own like a beginner's room — to a
//      scratch copy, regenerates its maps, and runs the known id-sensitive tests against
//      that copy (scoped by name: running the whole tree nested would double the suite —
//      measured 367–696 s here — and re-run every sandbox author build and browser test in
//      parallel with the outer suite, which flaked wave-7 check runs). If a hard-coded next
//      id creeps back into one of them, this test fails with the nested output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

// Layer 1 (V7BEGIN-2): scan every test file for a literal new-room id. duplicateRoomData and
// renameRoomData both refuse an id already in the live rects (RECTS, which includes a
// beginner's own rooms), so a literal target like 'B9' breaks the moment a beginner's first
// District-B room takes that id — share-ready's copy-name test did exactly this. A literal is
// only a problem when the call is expected to succeed: shipped ids are always taken (refusal
// tests on them are fine), and a call asserted refused within a few lines (`.ok, false`) is a
// refusal test on a synthetic taken id, also fine. Anything else must compute its id free
// (nextRoomId/freeRoomId/a loop like rooms-world's), at any number — a beginner can reach
// B10, B11, … just as surely as B9.
function callArgs(text, openIdx) {
  const args = [];
  let depth = 0, cur = '', quote = null, esc = false;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      cur += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') { depth++; if (i > openIdx) cur += ch; continue; }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) { args.push(cur); return { args, end: i }; }
      cur += ch;
      continue;
    }
    if (ch === ',' && depth === 1) { args.push(cur); cur = ''; continue; }
    cur += ch;
  }
  return { args, end: text.length };
}

test('next room ids: no test hard-codes a literal new room id (V7BEGIN-2 scan)', () => {
  const shipped = new Set(Object.keys(RECTS).filter(id => /^[ABC][0-9]{1,2}$/.test(id) && !customRoomIds().includes(id)));
  const files = [];
  const walk = dir => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.test.mjs') && full !== fileURLToPath(import.meta.url)) files.push(full);
    }
  };
  walk(join(ROOT, 'tests'));
  const hits = [];
  let calls = 0;
  for (const file of files) {
    const rel = file.slice(ROOT.length);
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');
    for (const m of text.matchAll(/\b(duplicateRoomData|renameRoomData)\s*\(/g)) {
      calls++;
      const { args } = callArgs(text, text.indexOf('(', m.index));
      const target = (args[2] || '').trim();
      const lit = /^'([ABC][0-9]{1,2})'$/.exec(target) || /^"([ABC][0-9]{1,2})"$/.exec(target);
      if (!lit || shipped.has(lit[1])) continue;
      const lineNo = text.slice(0, m.index).split('\n').length;
      const window = lines.slice(lineNo - 1, lineNo + 4).join('\n');
      if (/\.ok\s*,\s*false|\.ok\s*===\s*false|\.ok\s*==\s*false/.test(window)) continue;
      hits.push(`${rel}:${lineNo} ${m[1]} target '${lit[1]}' — compute the new id free (nextRoomId/freeRoomId)`);
    }
    for (const m of text.matchAll(/\bnextRoomId\s*\(/g)) {
      calls++;
      const lineNo = text.slice(0, m.index).split('\n').length;
      const line = lines[lineNo - 1] || '';
      if (line.trimStart().startsWith('//')) continue;
      // Only a comparison position counts: a literal elsewhere on the line (a duplicate's
      // source id, say) is not an expected-next-id pin. After the call: `, 'B9'` (assert
      // argument) or `=== 'B9'`; before it: `'B9' ===` / `'B9',` (assert argument).
      const { end } = callArgs(text, text.indexOf('(', m.index));
      const lineStart = text.lastIndexOf('\n', m.index) + 1;
      const after = line.slice(end - lineStart);
      const before = line.slice(0, m.index - lineStart);
      const cand = /^\s*(?:\)|,|===?|!==?)\s*'([ABC][0-9]{1,2})'/.exec(after)
        || (/assert\.\w+\(/.test(before) ? /'([ABC][0-9]{1,2})'\s*(?:===?|!==?|,)\s*$/.exec(before.replace(/\s*$/, '')) : null);
      if (cand && !shipped.has(cand[1])) hits.push(`${rel}:${lineNo} nextRoomId compared with literal '${cand[1]}' — compute the expected id free`);
    }
  }
  assert.ok(files.length >= 100, `the scan really walked the tests tree (${files.length} files)`);
  assert.ok(calls >= 10, `the scan really found the id APIs (${calls} calls)`);
  assert.deepEqual(hits, [], 'literal new-room ids in tests (a beginner room taking that id breaks these):');
});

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
    nested(['--test-name-pattern', 'room copies get the first free copy name', 'tests/editor/share-ready.test.mjs'], 'share-ready copy-name test (V7BEGIN-2)',
      ['room copies get the first free copy name']);
    nested(['--test-name-pattern', 'no shipped room is flagged', 'tests/editor/room-templates-wayback.test.mjs'], 'way-back shipped test',
      ['no shipped room is flagged']);
    assert.match(authorOut, /wrote/, 'the scratch maps were regenerated');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
