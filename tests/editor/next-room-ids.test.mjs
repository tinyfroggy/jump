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
//      scratch copy, regenerates its maps, and runs the id-sensitive tests against that copy.
//      The selection is behavioural and cannot be evaded by spelling (V9-tests-1): every test
//      file that mentions the id APIs (duplicateRoomData/renameRoomData/nextRoomId — an alias,
//      a helper, an array slot or a stored result still mentions the API it calls) is run
//      WHOLE in the guard world, where the next ids are already taken, so a hard-coded 'B9'
//      fails however it is written. One measured exception: share-ready.test.mjs runs whole
//      in ~395 s nested (its tests spawn a dev server per case) for the sake of its single
//      duplicateRoomData test, so that one file keeps its named copy-name run below —
//      needle-guarded, so renaming/removing that test fails here and forces a revisit.
//      (Running the whole tree nested would double the suite — measured 367–696 s here —
//      and re-run every sandbox author build and browser test in parallel with the outer
//      suite, which flaked wave-7 check runs; the RECTS-sensitive files that never call
//      those APIs keep their named runs below.) If a hard-coded next id creeps back into
//      one of them, this test fails with the nested output.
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

// Layer 1 (V7BEGIN-2, hardened V8-TST-1): scan every test file for a literal new-room id.
// duplicateRoomData and renameRoomData both refuse an id already in the live rects (RECTS,
// which includes a beginner's own rooms), so a literal target like 'B9' breaks the moment a
// beginner's first District-B room takes that id — share-ready's copy-name test did exactly
// this. A literal is only a problem when the call is expected to succeed: shipped ids are
// always taken (refusal tests on them are fine), and a call asserted refused within a few
// lines (`.ok, false`) is a refusal test on a synthetic taken id, also fine. Anything else
// must compute its id free (nextRoomId/freeRoomId/a loop like rooms-world's), at any number
// — a beginner can reach B10, B11, … just as surely as B9. The scan recognises every quote
// style (single, double, backtick without interpolation), a nextRoomId comparison wrapped
// over several lines, and a one-step variable holding the literal (`const id = 'B9'`), so
// ordinary formatting cannot slip a hard-coded id past it (V8-TST-1 plants).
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

// A whole-argument string literal holding exactly a room id, in any quote style. A backtick
// literal with interpolation (`` `B${n}` ``) does not match — its content is not a bare id.
const ID_LITERAL = /^(['"`])([ABC][0-9]{1,2})\1$/;
const literalIdOf = text => {
  const m = ID_LITERAL.exec((text || '').trim());
  return m ? m[2] : null;
};
// One-step variables: `<name> = '<literal id>'` in any quote style, anywhere in the file.
// Only consulted where the identifier is used as a new-id target or a nextRoomId expected
// value, so an id held for seeding sandbox data is not flagged.
function literalIdVars(text) {
  const vars = new Map();
  for (const m of text.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*(['"`])([ABC][0-9]{1,2})\2(?=\s*[,;)\]]|\s*$)/gm)) vars.set(m[1], m[3]);
  return vars;
}
// The id an argument expression denotes literally: a bare literal, or a variable holding one.
const denotedId = (expr, vars) => literalIdOf(expr) || vars.get((expr || '').trim()) || null;

// Scan one test file's text for hard-coded new-room ids (see the layer-1 comment above).
// Returns { hits, calls } — hits are human-readable lines, calls counts API uses seen (the
// anti-vacuity floor in the test below, and the fixture test, both rely on it).
function scanForLiteralIds(text, rel, shipped) {
  const hits = [];
  let calls = 0;
  const lines = text.split('\n');
  const vars = literalIdVars(text);
  for (const m of text.matchAll(/\b(duplicateRoomData|renameRoomData)\s*\(/g)) {
    calls++;
    const { args } = callArgs(text, text.indexOf('(', m.index));
    const id = denotedId(args[2], vars);
    if (!id || shipped.has(id)) continue;
    const lineNo = text.slice(0, m.index).split('\n').length;
    const window = lines.slice(lineNo - 1, lineNo + 4).join('\n');
    if (/\.ok\s*,\s*false|\.ok\s*===\s*false|\.ok\s*==\s*false/.test(window)) continue;
    hits.push(`${rel}:${lineNo} ${m[1]} target '${id}' — compute the new id free (nextRoomId/freeRoomId)`);
  }
  for (const m of text.matchAll(/\bnextRoomId\s*\(/g)) {
    calls++;
    const lineNo = text.slice(0, m.index).split('\n').length;
    const line = lines[lineNo - 1] || '';
    if (line.trimStart().startsWith('//')) continue;
    // Only a comparison position counts: a literal elsewhere (a duplicate's source id, say)
    // is not an expected-next-id pin. After the call: `, 'B9'` (assert argument) or
    // `=== 'B9'`; before it: `'B9' ===` / `'B9',` (assert argument). The search runs on the
    // whole text around the call, not its own line, so a comparison wrapped onto the next
    // line (`assert.equal(nextRoomId('B', {}),\n 'B9')`) is caught too (V8-TST-1), and the
    // expected value may be a variable holding the literal.
    const { end } = callArgs(text, text.indexOf('(', m.index));
    const after = /^\s*\)?\s*(?:,|===?|!==?)\s*(?:(['"`])([ABC][0-9]{1,2})\1|([A-Za-z_$][\w$]*)(?=[\s,);=\]]|$))/.exec(text.slice(end));
    let id = after ? (after[2] || vars.get(after[3] || '') || null) : null;
    if (!id) {
      const start = Math.max(text.lastIndexOf(';', m.index) + 1, m.index - 500);
      const before = text.slice(start, m.index);
      if (/assert\.\w+\s*\(/.test(before)) {
        const cand = /(?:(['"`])([ABC][0-9]{1,2})\1|([A-Za-z_$][\w$]*))\s*(?:===?|!==?|,)\s*$/.exec(before.replace(/\s*$/, ''));
        if (cand) id = cand[2] || vars.get(cand[3] || '') || null;
      }
    }
    if (id && !shipped.has(id)) hits.push(`${rel}:${lineNo} nextRoomId compared with literal '${id}' — compute the expected id free`);
  }
  return { hits, calls };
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
    const { hits: found, calls: seen } = scanForLiteralIds(readFileSync(file, 'utf8'), file.slice(ROOT.length), shipped);
    hits.push(...found);
    calls += seen;
  }
  assert.ok(files.length >= 100, `the scan really walked the tests tree (${files.length} files)`);
  assert.ok(calls >= 10, `the scan really found the id APIs (${calls} calls)`);
  assert.deepEqual(hits, [], 'literal new-room ids in tests (a beginner room taking that id breaks these):');
});

// V8-TST-1: the scan must catch the shapes plain formatting slips past a line-based check —
// a backtick literal, a comparison wrapped over lines, and an id held in a variable — while
// leaving shipped ids, refusal tests and computed ids alone. Fixtures are scanned directly;
// this file itself is excluded from the tree scan above, so the literals here are safe.
test('next room ids scan: backtick, multiline and variable-held ids are caught (V8-TST-1)', () => {
  const shipped = new Set(['A1', 'A2', 'B1', 'C1']);
  const caught = (src, id) => {
    const { hits } = scanForLiteralIds(src, 'fixture.test.mjs', shipped);
    assert.ok(hits.some(h => h.includes(`'${id}'`)), `catches '${id}' in:\n${src}\n(got ${JSON.stringify(hits)})`);
  };
  const clean = (src, why) => {
    const { hits } = scanForLiteralIds(src, 'fixture.test.mjs', shipped);
    assert.deepEqual(hits, [], `${why} is not flagged:\n${src}`);
  };
  caught(`duplicateRoomData(data, 'A1', \`B9\`, {});`, 'B9');
  caught(`renameRoomData(data, 'A1', "C10", {});`, 'C10');
  caught(`assert.equal(nextRoomId('B', {}),\n  'B9');`, 'B9');
  caught(`assert.equal(\n  'B9',\n  nextRoomId('B', {}));`, 'B9');
  caught(`const copyId = 'B9';\nduplicateRoomData(data, 'A1', copyId, {});`, 'B9');
  caught('const want = "C10";\nassert.equal(nextRoomId(\'C\', {}), want);', 'C10');
  caught('const want = \`A12\`;\nassert.strictEqual(want === nextRoomId(\'A\', {}), true);', 'A12');
  clean(`duplicateRoomData(data, 'B1', 'A1', {});`, 'a shipped target id');
  clean(`duplicateRoomData(data, 'A1', nextRoomId('B', data), {});`, 'a computed target id');
  clean('duplicateRoomData(data, \'A1\', `B${n}`, {});', 'an interpolated backtick id');
  clean(`const r = duplicateRoomData(data, 'A1', 'B9', {});\nassert.equal(r.ok, false);`, 'a target asserted refused');
  clean(`assert.equal(nextRoomId('B', {}), nextRoomId('B', {}));`, 'a computed expected id');
});

test('next room ids: the id-sensitive tests pass with a beginner room in every district (V6-beginner-1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-next-ids-'));
  try {
    for (const part of ['js', 'editor', 'tests', 'tools']) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
    cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
    // Whole-file runs (below) include tests that copy the tree root file by file.
    cpSync(join(ROOT, 'index.html'), join(dir, 'index.html'));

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
    const run = (args, opts = {}) => execFileSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 900_000, env: childEnv, ...opts });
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
      return out;
    };
    // Behavioural selection (V9-tests-1): every test file mentioning the id APIs runs WHOLE
    // in the guard world. Discovery is by API name anywhere in the file (import, alias
    // source, helper definition, stored-result call), so the five spelling shapes that
    // evade the layer-1 scan — stored nextRoomId result, array index, concatenation, helper
    // return, aliased import — still land their file in this run, and the hard-coded id
    // then fails behaviourally (the guard room already owns it) however it was written.
    const apiFiles = [];
    const walkTests = dir => {
      for (const name of readdirSync(dir).sort()) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walkTests(full);
        else if (name.endsWith('.test.mjs') && full !== fileURLToPath(import.meta.url)
          && /\b(duplicateRoomData|renameRoomData|nextRoomId)\b/.test(readFileSync(full, 'utf8'))) apiFiles.push(full.slice(ROOT.length));
      }
    };
    walkTests(join(ROOT, 'tests'));
    assert.ok(apiFiles.length >= 3, `the behavioural run really found the id-API test files (${apiFiles.length}: ${apiFiles.join(', ')})`);
    // The one heavy exception (see header): share-ready's many server-spawning tests make
    // its whole file cost ~395 s nested for one duplicateRoomData test. That test keeps its
    // named run; its needle below fails if the test is renamed or removed.
    const namedOnly = new Map([
      ['tests/editor/share-ready.test.mjs', { pattern: 'room copies get the first free copy name', needles: ['room copies get the first free copy name'] }],
    ]);
    const wholeFiles = apiFiles.filter(f => !namedOnly.has(f));
    assert.ok(wholeFiles.length >= 2, `whole-file behavioural run covers the pure id-API files (${wholeFiles.join(', ')})`);
    // mustMention names one needle per pattern alternative: renaming any of those tests drops
    // its needle from the nested report and fails here, instead of silently losing its coverage.
    const apiOut = nested(wholeFiles, 'id-API test files, whole (behavioural guard, V9-tests-1)',
      ['room duplicate carries foeParams', 'renaming a room moves every reference', 'likeWall reference is sorted', 'only content is a borrowed wall']);
    for (const [file, { pattern, needles }] of namedOnly) {
      if (!apiFiles.includes(file)) continue;
      nested(['--test-name-pattern', pattern, file], `${file} id-API test by name (heavy file, see header)`, needles);
    }
    const apiTests = /ℹ tests (\d+)/.exec(apiOut);
    assert.ok(apiTests && Number(apiTests[1]) >= 40, `the behavioural run really ran the whole files (${apiTests ? apiTests[1] : 'no count'} tests)`);
    nested(['--test-name-pattern', 'plate drawn only in A1-A8', 'tests/works/art/intake-light.test.mjs'], 'intake-light plate test',
      ['plate drawn only in A1-A8']);
    nested(['tests/works/world/progress.test.mjs'], 'progress file (fast, whole)',
      ['the shipped game can be finished', 'reachable sets for fixed item sets']);
    nested(['--test-name-pattern', 'no shipped room is flagged', 'tests/editor/room-templates-wayback.test.mjs'], 'way-back shipped test',
      ['no shipped room is flagged']);
    assert.match(authorOut, /wrote/, 'the scratch maps were regenerated');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
