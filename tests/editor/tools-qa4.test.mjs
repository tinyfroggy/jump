// QA campaign 4 (tools): D4-1..D4-12 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditRoom, auditAll } from '../../tools/works/door-audit.mjs';
import { startServe } from '../support/serve-kit.mjs';
import { badAddedFile, isPersonalLine, personalInCommit, scrubPersonal } from '../../tools/works/personal.mjs';
import { WINDOWS, needsOnWindows, posixOnly } from '../support/platform.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const run = (script, args = [], opts = {}) => spawnSync(process.execPath, [script, ...args],
  { cwd: ROOT, encoding: 'utf8', timeout: 60000, ...opts });
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);

// D4-3: horizontal (T/B) closers — a sealed floor shutter is sealed, and a
// partly-covering horizontal boss gate is a bypass, not invisible.
test('tools QA4: door audit sees horizontal T/B shutters and gates (D4-3)', () => {
  const sealed = [
    '##############', '#....K.......#', '#............#', '#............#', '#............#', '#............#',
    '#............#', '#............#', '#............#', '#####HHHH#####', '#............#', '##############',
  ];
  const r = auditRoom('TEST', sealed, [{ to: 'LOWER', side: 'B', wall: 9, a: 5, b: 8, shutter: true }]);
  assert.deepEqual(r.issues, [], `sealed B shutter has no issues: ${JSON.stringify(r)}`);
  assert.ok(r.checks.some(c => /shutter row 9/.test(c) && /flush/.test(c)), `flush check named: ${r.checks.join(' | ')}`);

  const bypass = sealed.map((l, i) => i === 9 ? '#####GG..#####' : l);
  const rb = auditRoom('TESTB', bypass, [{ to: 'LOWER', side: 'B', wall: 9, a: 5, b: 8 }]);
  assert.ok(rb.issues.some(i => /can be bypassed/.test(i.what)), `bypassable B gate flagged: ${JSON.stringify(rb.issues)}`);

  // A sealed ceiling (T) gate likewise.
  const top = sealed.map((l, i) => i === 2 ? '#####GGGG#####' : l);
  const rt = auditRoom('TESTT', top, [{ to: 'UPPER', side: 'T', wall: 2, a: 5, b: 8 }]);
  assert.ok(!rt.issues.some(i => /can be bypassed|no closer/.test(i.what)), `sealed T gate not flagged: ${JSON.stringify(rt.issues)}`);

  assert.ok(auditAll().every(x => !x.issues.length), 'shipped rooms still pass the audit');
});

// D4-6 (direct shapes): case variants, double slashes, expanded file kinds.
test('tools QA4: personal shapes catch case/double-slash variants and expanded bad files (D4-6)', () => {
  for (const line of ['/HOME/bob/file', '/Home/alice/file', '/home//bob/file', '/Users//bob/file', 'C:/users/bob/file', 'x /HOME/bob y']) {
    assert.equal(isPersonalLine(line), true, `flags: ${line}`);
    assert.equal(isPersonalLine(scrubPersonal(line)), false, `scrubbed clean: ${line} -> ${scrubPersonal(line)}`);
  }
  for (const f of ['master-plan.md', 'MASTER-PLAN.MD', 'm4.md', 'movie.avi', 'movie.mkv', 'archive.tar.gz', 'archive.tgz', 'sub/BIT-TASKS.MD']) {
    assert.equal(badAddedFile(f), true, `bad file: ${f}`);
  }
  assert.equal(badAddedFile('"caf\\303\\251.png"'), true, 'C-quoted non-ASCII media name is still caught');
  for (const f of ['notes.md', 'js/main.js', 'M4-notes.md', 'reports/media/clip.mp4']) {
    assert.equal(badAddedFile(f), false, `good file: ${f}`);
  }
});

// D4-7: a web URL the packer keeps must not be refused by the check.
test('tools QA4: web URLs are not personal lines, in detector and scrubber alike (D4-7)', () => {
  for (const line of [
    'see https://example.com/home/bob/page for details',
    'see https://example.com/?mail=bob@example.com for details',
  ]) {
    assert.equal(isPersonalLine(line), false, `URL line passes: ${line}`);
    assert.equal(scrubPersonal(line), line, 'scrubber keeps the URL byte-identical');
  }
  // A real home path next to a URL is still personal.
  assert.equal(isPersonalLine('see https://example.com/home/page and /home/bob/file'), true, 'real path beside a URL flags');
  assert.equal(isPersonalLine('file:///home/bob/file'), true, 'file: URL is a home path, not a web URL');
});

// D4-6 (in a commit): binary files, non-ASCII names and pathspec-magic names
// must be scanned, not exempted.
test('tools QA4: personalInCommit scans binary, non-ASCII and literal-pathspec files (D4-6)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-personal-'));
  const git = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  try {
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'qa4@example.invalid'); git('config', 'user.name', 'QA4');
    writeFileSync(join(dir, 'a.txt'), 'base\n'); git('add', 'a.txt'); git('commit', '-qm', 'base');
    const base = git('rev-parse', 'HEAD').stdout.trim();
    git('update-ref', 'refs/remotes/origin/main', base);
    const cases = [
      ['binary blob', 'data.bin', Buffer.concat([Buffer.from([0, 1, 0]), Buffer.from(' /home/bob/secret bob@example.com '), Buffer.from([0])]), true],
      ['non-ASCII name', 'café-notes.txt', 'bob@example.com\n', true],
      // ':' cannot be in a Windows file name: that one case runs on Linux and macOS only.
      ...(WINDOWS ? [] : [['pathspec-magic name', ':(literal)magic.txt', 'bob@example.com\n', true]]),
      ['uppercase HOME', 'up.txt', 'see /HOME/bob/file\n', true],
      ['double slash', 'ds.txt', 'see /home//bob/file\n', true],
      ['web URL only', 'link.md', 'see https://example.com/home/bob/page and https://example.com/?mail=bob@example.com\n', false],
      ['clean', 'clean.txt', 'nothing personal here\n', false],
    ];
    for (const [label, name, content, wantBad] of cases) {
      git('reset', '-q', '--hard', base); git('clean', '-fdxq');
      writeFileSync(join(dir, name), content);
      git('--literal-pathspecs', 'add', '--', name); git('commit', '-qm', label);
      const sha = git('rev-parse', 'HEAD').stdout.trim();
      const r = personalInCommit(dir, sha);
      assert.equal(r.ok, !wantBad, `${label}: ${JSON.stringify(r).slice(0, 300)}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D4-1: a crafted ref name must never reach a shell in pack-windows.
test('tools QA4: pack-windows never shell-executes a ref name (D4-1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-pack-'));
  try {
    const repo = join(dir, 'repo');
    // V5-FLAKE-2 / V8-FLAKE-1: finite but load-tolerant like the R-ART-10 limits (180 s) — a
    // --no-local (transport) clone passed 120 s once at load ~80 and was killed at 180 s at
    // load ~130, because pack-objects is pure CPU. This test needs a committed copy to tag
    // and pack, not transport semantics, so it clones locally (hardlinked objects, measured
    // ~6x faster wall under load); a real hang still fails at 180 s.
    const cloned = spawnSync('git', ['clone', '-q', ROOT, repo], { encoding: 'utf8', timeout: 180000 });
    assert.equal(cloned.status, 0, `clone: ${cloned.stderr}`);
    const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    git('config', 'user.email', 'qa4@example.invalid'); git('config', 'user.name', 'QA4');
    // The clone holds the committed packer; test this working tree's instead.
    cpSync(join(ROOT, 'tools/pack-windows.mjs'), join(repo, 'tools/pack-windows.mjs'));
    cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
    // A Windows path (C:\...) cannot be in a ref name, so there the marker is named
    // relative to the folder pack-windows runs in.
    const marker = WINDOWS ? 'PACKPWNED' : join(dir, 'PACKPWNED');
    const tag = `v$(touch\${IFS}${marker})`;
    assert.equal(git('tag', tag, 'HEAD').status, 0, 'crafted tag created');
    const r = spawnSync(process.execPath, ['tools/pack-windows.mjs', tag], { cwd: repo, encoding: 'utf8', timeout: 60000 });
    assert.equal(existsSync(WINDOWS ? join(repo, marker) : marker), false, `ref was executed by a shell:\n${out(r).slice(0, 400)}`);
    noStack(out(r));
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D4-5: the delivery packer must scrub/check every text tree it ships, and
// must not follow symlinks out of the tree.
test('tools QA4: package.py scrubs and checks source trees and skips symlinks (D4-5)', { skip: needsOnWindows('python3') }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-package-'));
  try {
    const repo = join(dir, 'repo');
    mkdirSync(join(repo, 'tools/works'), { recursive: true });
    mkdirSync(join(repo, 'js'), { recursive: true });
    mkdirSync(join(repo, 'tests'), { recursive: true });
    mkdirSync(join(repo, 'dist/works/evidence'), { recursive: true });
    for (const d of ['gallery', 'clips', 'map']) mkdirSync(join(repo, `dist/works/${d}`), { recursive: true });
    cpSync(join(ROOT, 'tools/works/package.py'), join(repo, 'tools/works/package.py'));
    writeFileSync(join(repo, 'index.html'), '<html></html>\n');
    writeFileSync(join(repo, 'package.json'), '{}\n');
    writeFileSync(join(repo, 'tools/serve.mjs'), '// serve\n');
    writeFileSync(join(repo, 'js/main.js'), '// main\n');
    writeFileSync(join(repo, 'js/canary-notes.txt'),
      `canary /home/canaryuser/secret/x canary@example.com ${process.env.HOME || ''}/secret\n`);
    writeFileSync(join(repo, 'dist/works/evidence/canary.txt'), 'evidence /home/canaryuser/secret/x canary@example.com\n');
    const outside = join(dir, 'outside-canary.txt');
    writeFileSync(outside, 'OUTSIDE-CANARY /home/outsideuser/secret outside@example.com\n');
    let linked = true;
    try { symlinkSync(outside, join(repo, 'js/linked-canary.txt')); } catch { linked = false; }
    const zip = join(dir, 'pkg.zip');
    const r = spawnSync('python3', ['tools/works/package.py', '--draft', zip], { cwd: repo, encoding: 'utf8', timeout: 120000 });
    assert.equal(existsSync(zip), true, `draft zip built:\n${out(r).slice(-600)}`);
    const list = spawnSync('python3', ['-c',
      'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); [print(n+"\\t"+z.read(n).decode("utf8","replace")) for n in z.namelist() if "canary" in n]',
      zip], { encoding: 'utf8' });
    const shipped = list.stdout;
    assert.doesNotMatch(shipped, /canaryuser|canary@example\.com/, `canaries scrubbed from shipped text:\n${shipped}`);
    assert.doesNotMatch(shipped, new RegExp((process.env.HOME || '/home/nobody-home').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'operator home scrubbed');
    if (linked) assert.doesNotMatch(shipped, /OUTSIDE-CANARY/, `symlinked outside content not shipped:\n${shipped}`);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D4-2: npm run check must run the tested commit's room-ids, not the
// working tree's (an uncommitted weakening must not green-light a push).
test('tools QA4: check runs room-ids from the tested commit, not the working tree (D4-2)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-check-'));
  try {
    const repo = join(dir, 'repo');
    mkdirSync(join(repo, 'tools/works'), { recursive: true });
    mkdirSync(join(repo, 'tests'), { recursive: true });
    cpSync(join(ROOT, 'tools/check.mjs'), join(repo, 'tools/check.mjs'));
    cpSync(join(ROOT, 'tools/run-tests.mjs'), join(repo, 'tools/run-tests.mjs')); // check runs the suite through it
    cpSync(join(ROOT, 'tools/test-reporter.mjs'), join(repo, 'tools/test-reporter.mjs'));
    cpSync(join(ROOT, 'tools/git-env.mjs'), join(repo, 'tools/git-env.mjs')); // check.mjs's own helper
    cpSync(join(ROOT, 'tools/worktree-admin.mjs'), join(repo, 'tools/worktree-admin.mjs'));
    cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
    writeFileSync(join(repo, 'tools/works/room-ids.mjs'), 'console.log("COMMITTED-ROOMIDS"); process.exit(5);\n');
    writeFileSync(join(repo, 'tools/works/door-audit.mjs'), '');
    writeFileSync(join(repo, 'tests/tiny.test.mjs'), 'import {test} from "node:test"; import assert from "node:assert"; test("tiny",()=>assert.equal(1,1));\n');
    const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'qa4@example.invalid'); git('config', 'user.name', 'QA4');
    git('add', '-A'); git('commit', '-qm', 'tiny');
    writeFileSync(join(repo, 'tools/works/room-ids.mjs'), 'console.log("WORKING-TREE-ROOMIDS"); process.exit(0);\n');
    const r = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'HEAD'], { cwd: repo, encoding: 'utf8', timeout: 120000 });
    const s = out(r);
    assert.match(s, /COMMITTED-ROOMIDS/, `committed room-ids ran:\n${s.slice(0, 800)}`);
    assert.doesNotMatch(s, /WORKING-TREE-ROOMIDS/, 'working-tree room-ids did not run');
    assert.match(s, /FAIL\s+room ids/, `room ids step failed by name:\n${s.slice(0, 800)}`);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D4-11: check.mjs operator errors are named FAIL lines, never stacks, and a
// valueless --at is a usage error instead of silently checking HEAD.
test('tools QA4: check --at with no value and a bad TMPDIR are named failures (D4-11)', () => {
  const noValue = spawnSync(process.execPath, ['tools/check.mjs', '--at'], { cwd: ROOT, encoding: 'utf8', timeout: 20000 });
  const s1 = out(noValue);
  assert.notEqual(noValue.status, 0, `--at with no value exits non-zero:\n${s1.slice(0, 300)}`);
  assert.match(s1, /--at needs a value/, `names the missing value:\n${s1.slice(0, 300)}`);
  assert.doesNotMatch(s1, /^check: [0-9a-f]{10}/m, 'does not start checking HEAD');
  noStack(s1);

  const badTmp = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'HEAD'],
    { cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, TMPDIR: '/nonexistent-xyz-qa4', TEMP: '/nonexistent-xyz-qa4', TMP: '/nonexistent-xyz-qa4' } }); // TEMP/TMP: Windows
  const s2 = out(badTmp);
  assert.notEqual(badTmp.status, 0, `bad TMPDIR exits non-zero:\n${s2.slice(0, 300)}`);
  assert.match(s2, /FAIL.*check: FAILED|check: FAILED/, `named FAIL summary:\n${s2.slice(0, 400)}`);
  noStack(s2);
});

// R-DEVX-13: check.mjs validates TMPDIR before any network call and bounds its origin/main fetch,
// so a black-holed origin prints a clear message and continues with the last fetched main instead
// of hanging (and a bad TMPDIR never waits on the network at all).
test('tools QA4: check validates TMPDIR first and bounds a black-holed origin fetch (R-DEVX-13)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-fetch-'));
  const sockets = new Set();
  let fetchStarted = 0, fetchEnded = 0;
  const blackHole = createServer(s => {
    sockets.add(s);
    fetchStarted ||= Date.now();
    s.on('error', () => {});
    s.on('close', () => { sockets.delete(s); fetchEnded = Date.now(); });
    s.resume(); // read and ignore the request, so that the client hanging up is seen
  });
  await new Promise(res => blackHole.listen(0, '127.0.0.1', res));
  const port = blackHole.address().port;
  try {
    const repo = join(dir, 'repo');
    mkdirSync(join(repo, 'tools/works'), { recursive: true });
    mkdirSync(join(repo, 'tests'), { recursive: true });
    cpSync(join(ROOT, 'tools/check.mjs'), join(repo, 'tools/check.mjs'));
    cpSync(join(ROOT, 'tools/run-tests.mjs'), join(repo, 'tools/run-tests.mjs')); // check runs the suite through it
    cpSync(join(ROOT, 'tools/test-reporter.mjs'), join(repo, 'tools/test-reporter.mjs'));
    cpSync(join(ROOT, 'tools/git-env.mjs'), join(repo, 'tools/git-env.mjs'));
    cpSync(join(ROOT, 'tools/worktree-admin.mjs'), join(repo, 'tools/worktree-admin.mjs'));
    cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
    writeFileSync(join(repo, 'tools/works/room-ids.mjs'), 'process.exit(0);\n');
    writeFileSync(join(repo, 'tools/works/door-audit.mjs'), '');
    writeFileSync(join(repo, 'tools/works/foes-plan.mjs'), 'process.exit(0);\n');
    writeFileSync(join(repo, 'tools/works/author-works.mjs'), 'process.exit(0);\n');
    writeFileSync(join(repo, 'tests/tiny.test.mjs'), 'import {test} from "node:test"; import assert from "node:assert"; test("tiny",()=>assert.equal(1,1));\n');
    const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    git('init', '-q', '-b', 'work'); git('config', 'user.email', 'qa4@example.invalid'); git('config', 'user.name', 'QA4');
    git('add', '-A'); git('commit', '-qm', 'tiny');
    const base = git('rev-parse', 'HEAD').stdout.trim();
    git('update-ref', 'refs/remotes/origin/main', base);
    // V5-tests-4: check keeps the strict author step. An author tool that only fails a strict
    // check must fail the whole run at that step. No origin yet, so nothing waits on a fetch.
    const strictTmp = join(dir, 'tmp-strict');
    mkdirSync(strictTmp);
    writeFileSync(join(repo, 'tools/works/author-works.mjs'),
      'const a = process.argv.slice(2); process.exit(a.includes("--check") && a.includes("--strict") ? 1 : 0);\n');
    git('commit', '-qam', 'strict author step fails');
    const strict = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'HEAD'],
      { cwd: repo, encoding: 'utf8', timeout: 240000, env: { ...process.env, TMPDIR: strictTmp } });
    assert.notEqual(strict.status, 0, `check fails when the strict author gate fails:\n${out(strict).slice(-1500)}`);
    assert.match(out(strict), /FAIL\s+author gate \(strict\)/, `the failing step is named:\n${out(strict).slice(-1500)}`);
    git('reset', '-q', '--hard', base);
    git('remote', 'add', 'origin', `http://127.0.0.1:${port}/black-hole.git`);

    // Good TMPDIR: the fetch is attempted against the silent server, times out at 15 s, and check
    // warns and still passes using the previously fetched origin/main.
    const goodTmp = join(dir, 'tmp-good');
    mkdirSync(goodTmp);
    // Not spawnSync: the silent server below has to see when the fetch connects and hangs up.
    // The time of the whole run says little about the fetch on a busy computer.
    const r = await new Promise((res, rej) => {
      const c = spawn(process.execPath, ['tools/check.mjs', '--at', 'HEAD'],
        { cwd: repo, timeout: 240000, env: { ...process.env, TMPDIR: goodTmp } });
      let stdout = '', stderr = '';
      c.stdout.on('data', d => { stdout += d; });
      c.stderr.on('data', d => { stderr += d; });
      c.on('error', rej);
      c.on('close', status => res({ status, stdout, stderr }));
    });
    for (let i = 0; i < 100 && sockets.size; i++) await new Promise(res => setTimeout(res, 100));
    const s = out(r);
    assert.equal(r.status, 0, `check proceeds with the last fetched origin/main:\n${s.slice(0, 1200)}`);
    assert.match(s, /check: could not fetch main within 15 s, using the last one fetched/, `bounded fetch message:\n${s.slice(0, 800)}`);
    assert.ok(fetchStarted, 'the fetch reached the silent server');
    assert.equal(sockets.size, 0, 'nothing is still waiting on the silent server');
    const fetchTook = fetchEnded - fetchStarted;
    assert.ok(fetchTook < 45000, `bounded fetch was given up after ${fetchTook} ms`);
    noStack(s);

    // Bad TMPDIR: named failure at once, before touching the black-holed origin.
    const t1 = Date.now();
    const bad = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'HEAD'],
      { cwd: repo, encoding: 'utf8', timeout: 20000, env: { ...process.env, TMPDIR: '/nonexistent-xyz-qa4' } });
    const badElapsed = Date.now() - t1;
    const bs = out(bad);
    assert.notEqual(bad.status, 0, `bad TMPDIR exits non-zero:\n${bs.slice(0, 400)}`);
    assert.match(bs, /FAIL\s+check temporary directory/, `bad TMPDIR is named:\n${bs.slice(0, 400)}`);
    assert.doesNotMatch(bs, /could not fetch main/, 'bad TMPDIR fails before the fetch');
    assert.ok(badElapsed < 10000, `bad TMPDIR failed fast (${badElapsed} ms)`);
    noStack(bs);
  } finally {
    for (const s of sockets) s.destroy();
    await new Promise(res => blackHole.close(res));
    rmSync(dir, { recursive: true, force: true });
  }
});

// D4-4: the trajectory cache key must cover every physics source the capture
// loads, including core/math.js and the input harness.
test('tools QA4: reach capture hash covers core math and the harness (D4-4)', async () => {
  const { sourceFiles } = await import('../../tools/works/reach-capture.mjs');
  assert.equal(typeof sourceFiles, 'function', 'reach-capture exports its source list');
  const files = sourceFiles();
  for (const f of ['js/core/math.js', 'tests/support/harness.mjs', 'js/config.js', 'tools/works/reach-capture.mjs']) {
    assert.ok(files.includes(f), `hashed sources include ${f}`);
  }
});

// D4-8: the reach report denominator is the game's room count, not a stale 24.
test('tools QA4: reach report counts rooms against the real room order (D4-8)', async () => {
  const reach = await import('../../tools/works/reach.mjs');
  const { ROOM_ORDER } = await import('../../js/works/rooms.js');
  assert.equal(typeof reach.printReport, 'function', 'reach exports its report printer');
  const lines = [];
  const orig = console.log;
  console.log = s => lines.push(String(s));
  try {
    reach.printReport({ trajectories: 0, seconds: 0, a: { sword: { rooms: [...ROOM_ORDER], pickups: [], levers: [] } } }, true);
  } finally { console.log = orig; }
  assert.ok(lines.some(l => l.includes(`/${ROOM_ORDER.length}`)), `denominator is ${ROOM_ORDER.length}:\n${lines.join('\n')}`);
  assert.ok(lines.every(l => !/\/24\b/.test(l)), 'no stale /24 denominator');
});

// D4-9: the remaining CLI tools report operator errors as one plain line.
test('tools QA4: room-ids, run-routes and the catalog give plain named errors (D4-9)', { skip: posixOnly('a shell-script stand-in for gh') }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-cli-'));
  try {
    const fakeBin = join(dir, 'bin'); mkdirSync(fakeBin, { recursive: true });
    writeFileSync(join(fakeBin, 'gh'), '#!/bin/sh\necho "[]"\n'); spawnSync('chmod', ['+x', join(fakeBin, 'gh')]);
    const notRepo = join(dir, 'notrepo'); mkdirSync(notRepo, { recursive: true });
    const ids = spawnSync(process.execPath, [join(ROOT, 'tools/works/room-ids.mjs')],
      { cwd: notRepo, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` } });
    assert.notEqual(ids.status, 0, 'room-ids outside a repo exits non-zero');
    assert.match(out(ids), /room-ids:/, `room-ids plain line:\n${out(ids).slice(0, 400)}`);
    noStack(out(ids));

    const rr = run('tools/works/run-routes.mjs', ['--routes']);
    assert.notEqual(rr.status, 0, 'run-routes --routes with no value exits non-zero');
    assert.match(out(rr), /run-routes: --routes needs/, `run-routes names the missing value:\n${out(rr).slice(0, 400)}`);
    noStack(out(rr));

    const rr2 = run('tools/works/run-routes.mjs', ['--routes', 'NOPE42', '--no-pad', '--no-rates', '--no-boss']);
    assert.notEqual(rr2.status, 0, 'run-routes unknown route exits non-zero');
    assert.match(out(rr2), /run-routes: unknown route NOPE42/, `run-routes names the route:\n${out(rr2).slice(0, 400)}`);
    noStack(out(rr2));

    const cat = run('tools/works/enemy-trap-catalog.mjs', [join(dir, 'no-such-dir', 'out.html')]);
    assert.notEqual(cat.status, 0, 'catalog with unwritable output exits non-zero');
    assert.match(out(cat), /enemy-trap-catalog:/, `catalog plain line:\n${out(cat).slice(0, 400)}`);
    noStack(out(cat));
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D4-12: valued flags in perf/record/gallery are validated up front; a bad
// value is a usage error, never a silent no-op success.
test('tools QA4: perf, record and gallery validate valued flags up front (D4-12)', () => {
  const cases = [
    ['tools/works/perf.mjs', ['--no-rooms', '--no-rates', '--json'], /perf: --json needs/],
    ['tools/works/perf.mjs', ['--no-rooms', '--no-rates', '--clips'], /perf: --clips needs/],
    ['tools/works/perf.mjs', ['--no-rooms', '--no-rates', '--clips', 'nope-clip'], /perf: unknown clip nope-clip/],
    ['tools/works/record.mjs', ['a5-pistol', '--jobs', '-5', '--out', join(tmpdir(), 'qa4-record-out')], /record: --jobs/],
    ['tools/works/record.mjs', ['a5-pistol', '--jobs'], /record: --jobs/],
    ['tools/works/gallery.mjs', ['--only'], /gallery: --only needs/],
    ['tools/works/gallery.mjs', ['--only', 'bogus-group'], /gallery: --only/],
  ];
  for (const [script, args, want] of cases) {
    const r = run(script, args);
    const s = out(r);
    assert.notEqual(r.status, 0, `${script} ${args.join(' ')} exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, want, `${script} ${args.join(' ')}:\n${s.slice(0, 400)}`);
    noStack(s);
  }
});

// D4-10: dev-server errors must not leak the temp author-copy path.
test('tools QA4: dev server error cleaning strips the temp author-copy path (D4-10)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa4-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  const mapsPath = join(dir, 'js/works/room-maps.js');
  rmSync(mapsPath, { force: true });
  mkdirSync(mapsPath);
  const { srv, port, up } = await startServe({ cwd: dir });
  // R-ART-10: finite, load-tolerant dev-server waits (180 s requests, 3000 readiness polls).
  const HTTP_TIMEOUT_MS = 180000;
  const req = (path, body, timeoutMs = HTTP_TIMEOUT_MS) => new Promise((res, rej) => {
    const q = request({ host: '127.0.0.1', port, path, method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {} },
      r => { let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t })); });
    q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
    q.on('error', rej); q.end(body || undefined);
  });
  try {
    assert.ok(up, 'server starts');
    const r = await req('/__dev/custom', JSON.stringify({ data: { version: 1 }, check: false }));
    assert.notEqual(r.status, 200, `broken maps file refuses the save:\n${r.body.slice(0, 400)}`);
    assert.doesNotMatch(r.body, /jump-custom-/, `no temp author-copy name:\n${r.body.slice(0, 400)}`);
    assert.doesNotMatch(r.body, new RegExp(tmpdir().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no tmpdir prefix');
    assert.equal((await req('/__dev/ping')).status, 200, 'server survives');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
