// QA campaign 5 (tools): D5-1..D5-18 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditRoom, auditAll } from '../../tools/works/door-audit.mjs';
import { badAddedFile, isPersonalLine, personalInCommit, scrubPersonal } from '../../tools/works/personal.mjs';
import { stripPersonal } from '../../editor/shared/share.js';
import { needsOnWindows, posixOnly } from '../support/platform.mjs';
import { startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const run = (script, args = [], opts = {}) => spawnSync(process.execPath, [script, ...args],
  { cwd: ROOT, encoding: 'utf8', timeout: 60000, ...opts });
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);

function personalRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa5-personal-'));
  const git = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  const ok = (...a) => { const r = git(...a); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  ok('init', '-q', '-b', 'main'); ok('config', 'user.email', 'qa5@example.invalid'); ok('config', 'user.name', 'QA5');
  return { dir, git, ok, sha: () => ok('rev-parse', 'HEAD'), cleanup: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}
function sealMain(repo) {
  repo.ok('add', '-A'); repo.ok('commit', '-qm', 'main');
  repo.ok('update-ref', 'refs/remotes/origin/main', repo.sha());
  repo.ok('checkout', '-qb', 'topic');
}

// D5-4: a commit whose personal hits exceed the default 1 MB spawn buffer must
// fail by name, quickly — never hang check / pre-push / merge-pr forever.
test('tools QA5: personalInCommit returns on >1 MB of grep hits instead of hanging (D5-4)', { timeout: 60000 }, () => {
  const repo = personalRepo();
  try {
    writeFileSync(join(repo.dir, 'base.txt'), 'clean\n'); sealMain(repo);
    const lines = Array.from({ length: 20000 }, (_, i) => `line ${i} /home/user${i}/secret.txt bob${i}@example.com`);
    writeFileSync(join(repo.dir, 'big.txt'), lines.join('\n') + '\n');
    repo.ok('add', '-A'); repo.ok('commit', '-qm', 'big personal file');
    const r = personalInCommit(repo.dir, repo.sha());
    assert.equal(r.ok, false, 'big personal file fails the step');
    assert.ok(r.personal.length > 1000, `personal lines reported (${r.personal.length})`);
    // Never throws, even for a garbage sha (the D5-3 interaction).
    const bad = personalInCommit(repo.dir, '-h^{commit}');
    assert.equal(bad.ok, false, 'garbage sha is a named failure, not a throw');
    assert.match(bad.error || '', /origin\/main|commit|check/i, `names the problem: ${JSON.stringify(bad)}`);
  } finally { repo.cleanup(); }
});

// D5-5: only lines this change introduces are flagged. A pre-existing personal
// line in a file the branch merely touches (or purely renames) is history.
test('tools QA5: personalInCommit flags only introduced lines, not pre-existing ones in touched files (D5-5)', () => {
  const repo = personalRepo();
  try {
    writeFileSync(join(repo.dir, 'touched.txt'), 'clean line one\nsee /home/alice/secret.txt for details\nclean three\n');
    writeFileSync(join(repo.dir, 'renamed.txt'), 'hello /home/bob/secret.txt\n');
    sealMain(repo);
    // Unrelated edit to touched.txt + a pure rename: no personal line introduced.
    writeFileSync(join(repo.dir, 'touched.txt'),
      readFileSync(join(repo.dir, 'touched.txt'), 'utf8').replace('clean line one', 'clean line ONE'));
    repo.ok('mv', 'renamed.txt', 'renamed2.txt');
    repo.ok('add', '-A'); repo.ok('commit', '-qm', 'unrelated edit and pure rename');
    const clean = personalInCommit(repo.dir, repo.sha());
    assert.equal(clean.ok, true, `pre-existing lines are not this branch's doing: ${JSON.stringify(clean).slice(0, 400)}`);
    assert.deepEqual(clean.personal, []);
    // Introducing a new personal line still fails.
    writeFileSync(join(repo.dir, 'introduced.txt'), 'see /home/carol/secret.txt\n');
    repo.ok('add', '-A'); repo.ok('commit', '-qm', 'introduce a personal line');
    const bad = personalInCommit(repo.dir, repo.sha());
    assert.equal(bad.ok, false, 'a newly introduced personal line is flagged');
    assert.ok(bad.personal.length && bad.personal.join('\n').includes('carol'), `names the introduced line: ${JSON.stringify(bad.personal).slice(0, 300)}`);
  } finally { repo.cleanup(); }
});

// D5-6: a symlink whose target is an absolute home path is personal data,
// whether it typechanges over a regular file or is newly added.
test('tools QA5: personalInCommit flags symlinks to home paths (D5-6)', { skip: posixOnly('symlinks') }, () => {
  const repo = personalRepo();
  try {
    writeFileSync(join(repo.dir, 'linkfile'), 'clean placeholder\n');
    writeFileSync(join(repo.dir, 'base.txt'), 'clean\n');
    sealMain(repo);
    // Typechange: regular file replaced by a symlink to a home path.
    rmSync(join(repo.dir, 'linkfile'));
    symlinkSync('/home/alice/secret.txt', join(repo.dir, 'linkfile'));
    repo.ok('add', '-A'); repo.ok('commit', '-qm', 'replace file with symlink to a home path');
    const t = personalInCommit(repo.dir, repo.sha());
    assert.equal(t.ok, false, `typechange to a home symlink flagged: ${JSON.stringify(t).slice(0, 300)}`);
    // Newly added symlink to a home path.
    repo.ok('reset', '-q', '--hard', 'origin/main'); repo.ok('clean', '-fdxq');
    symlinkSync('/home/alice/secret.txt', join(repo.dir, 'newlink'));
    repo.ok('add', '-A'); repo.ok('commit', '-qm', 'add symlink to a home path');
    const a = personalInCommit(repo.dir, repo.sha());
    assert.equal(a.ok, false, `added home symlink flagged: ${JSON.stringify(a).slice(0, 300)}`);
    assert.ok(a.personal.join('\n').includes('/home/alice/secret.txt'), `names the target: ${JSON.stringify(a.personal).slice(0, 300)}`);
  } finally { repo.cleanup(); }
});

// D5-17: personal shapes catch non-ASCII-first usernames, ~/%/+ first
// characters, relative forms, and UNC / backslash / drive-relative Windows
// forms — in the detector and the scrubber (and the share/package siblings).
test('tools QA5: personal shapes catch unicode, ~/+/-%-first, relative and windows forms (D5-17)', { skip: needsOnWindows('python3') }, () => {
  const lines = [
    '/home/école/secret.txt',
    '/Users/Émile/secret.txt',
    '/home/~bob/secret.txt',
    '/home/%bob/secret.txt',
    '/home/+bob/secret.txt',
    'home/bob/secret.txt',
    'see home/bob/secret.txt end',
    '\\Users\\bob\\secret.txt',
    '\\\\server\\Users\\bob\\secret.txt',
    'C:Users\\bob\\secret.txt',
    'C:\\Users\\josé\\secret.txt',
    'file:///home/école/secret.txt',
  ];
  for (const line of lines) {
    assert.equal(isPersonalLine(line), true, `flags: ${line}`);
    const scrubbed = scrubPersonal(line);
    assert.equal(isPersonalLine(scrubbed), false, `scrubbed clean: ${line} -> ${scrubbed}`);
    assert.doesNotMatch(scrubbed, /bob|école|Émile|josé|secret/, `${line} -> ${scrubbed} leaves a tail`);
  }
  for (const line of [
    'press Home for help',
    'see /home/<name>/file for the pattern',
    'homework is due',
    'see https://example.com/home/bob/page for details',
  ]) assert.equal(isPersonalLine(line), false, `must not flag: ${line}`);
  // Sibling in the share-file stripper.
  const stripped = stripPersonal('see /home/école/secret.txt and C:Users\\bob\\x.txt and \\Users\\carol\\y.txt end');
  assert.doesNotMatch(stripped, /école|bob|carol|secret/, `share stripper removes windows/unicode paths: ${stripped}`);
  // Sibling in the delivery packer's scrubber (tools/works/package.py).
  const py = spawnSync('python3', ['-c',
    'import importlib.util; s=importlib.util.spec_from_file_location("pkg", "tools/works/package.py"); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(m.scrub(b"/home/\\xc3\\xa9cole/secret.txt C:Users\\\\bob\\\\x.txt \\\\Users\\\\carol\\\\y.txt home/dave/secret.txt").decode())'],
    { cwd: ROOT, encoding: 'utf8', timeout: 30000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(py.status, 0, `package.py scrub runs: ${py.stderr}`);
  // package.py replaces only the user-name segment (its `<home>`), leaving file tails.
  assert.doesNotMatch(py.stdout, /école|bob|carol|dave/, `package.py scrub removes the same shapes: ${py.stdout}`);
});

// D5-18: a placeholder-shaped sequence already in the input must survive
// scrubPersonal untouched (and URLs stay verbatim).
test('tools QA5: scrubPersonal placeholder collision does not corrupt crafted content (D5-18)', () => {
  for (const input of [
    'x\u00010\u0002 https://example.com/a',
    'pre https://example.com/a mid \u00010\u0002 post',
  ]) assert.equal(scrubPersonal(input), input, `unchanged: ${JSON.stringify(input)} -> ${JSON.stringify(scrubPersonal(input))}`);
  assert.equal(scrubPersonal('see /home/bob/secret.txt and https://example.com/a'),
    'see ~/ and https://example.com/a', 'real scrubbing still works beside a URL');
});

// R-DEVX-10 + R-DEVX-11: both pose-clock comments (the Works shim and the engine implementation)
// point at the real tuning table js/chapter/extra-tuning.js, never the re-export shim or the
// pre-move extra.js path (the editor toast half of R-DEVX-10 is fixed with editor/shared/common.js
// and editor/bosses).
test('tools QA5: pose-clock comments name the real tuning module (R-DEVX-10, R-DEVX-11)', () => {
  for (const rel of ['js/works/art/actors/pose-clock.js', 'js/entities/pose-clock.js']) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    const comment = src.split('\n').filter(l => l.trimStart().startsWith('//')).join('\n');
    assert.match(comment, /EXTRA in js\/chapter\/extra-tuning\.js/, `${rel} names the real tuning table`);
    assert.doesNotMatch(comment, /js\/works\/foes\/extra-tuning\.js/, `${rel} does not name the re-export shim`);
    assert.doesNotMatch(comment, /js\/works\/foes\/extra\.js/, `${rel} does not name the old extra.js path`);
    for (const m of comment.matchAll(/js\/[a-z0-9/_-]+\.js/g)) {
      assert.ok(existsSync(join(ROOT, m[0])), `${rel} comment names a missing module: ${m[0]}`);
    }
  }
});

// Tiny fixture repo for the packer tests (probe9's shape, with an esbuild stub).
function packFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa5-pack-'));
  const repo = join(dir, 'repo');
  for (const d of ['js/works', 'editor', 'tools/works', 'tests', 'victim/sub']) mkdirSync(join(dir, d === 'victim/sub' ? d : `repo/${d}`), { recursive: true });
  const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
  const ok = (...a) => { const r = git(...a); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  writeFileSync(join(repo, 'index.html'),
    '<!doctype html><html><head><title>x</title></head><body>\n<script src="js/classic.js"></script>\n<script type="module" src="js/main.js"></script>\n</body></html>\n');
  writeFileSync(join(repo, 'js/main.js'), 'console.log("main");\n');
  writeFileSync(join(repo, 'js/classic.js'), 'console.log("classic");\n');
  writeFileSync(join(repo, 'js/works/custom-data.js'), 'export default {"version":1,"rooms":{}};\n');
  writeFileSync(join(repo, 'editor/dummy.txt'), 'dummy\n');
  writeFileSync(join(repo, 'tests/dummy.txt'), 'dummy\n');
  cpSync(join(ROOT, 'tools/pack-windows.mjs'), join(repo, 'tools/pack-windows.mjs'));
  cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
  writeFileSync(join(repo, 'package.json'), '{}\n');
  writeFileSync(join(repo, 'DEVELOPMENT.md'), 'dev docs\n');
  writeFileSync(join(repo, '.gitignore'), 'dist/\n');
  ok('init', '-q', '-b', 'main'); ok('config', 'user.email', 'qa5@example.invalid'); ok('config', 'user.name', 'QA5');
  ok('add', '-A'); ok('commit', '-qm', 'base');
  const stubDir = join(dir, 'stub'); mkdirSync(stubDir, { recursive: true });
  // A .mjs stand-in: pack-windows runs it through node, so it works on Windows too.
  const stub = join(stubDir, 'esbuild-stub.mjs');
  writeFileSync(stub, "if (process.argv[2] === '--version') { console.log('0.0.0-stub'); process.exit(0); }\nconsole.log('console.log(\"stub-bundle\");');\n");
  const pack = (...a) => spawnSync(process.execPath, ['tools/pack-windows.mjs', ...a, '--esbuild', stub],
    { cwd: repo, encoding: 'utf8', timeout: 60000 });
  return { dir, repo, git, ok, pack, cleanup: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}

// D5-1: pack --dev must not follow symlinks out of the extracted tree — the
// scrub walk used statSync + writeFileSync, rewriting external victim files
// (and dying mangled on broken/loop links). Symlinks are refused by name.
test('tools QA5: pack --dev refuses symlinks instead of rewriting files outside the tree (D5-1)', { skip: posixOnly('symlinks') }, () => {
  const fx = packFixture();
  try {
    const victim = join(fx.dir, 'victim/sub/victim.txt');
    const original = 'victim /home/alice/secret.txt alice@example.com\n';
    writeFileSync(victim, original);
    const attempt = (branch, linkName, target) => {
      fx.ok('checkout', '-q', 'main'); fx.ok('checkout', '-qb', branch);
      symlinkSync(target, join(fx.repo, 'js', linkName));
      fx.ok('add', '-A'); fx.ok('commit', '-qm', branch);
      const r = fx.pack(branch, '--dev');
      assert.notEqual(r.status, 0, `${branch}: pack refuses (${out(r).slice(0, 300)})`);
      assert.match(out(r), /symlink/i, `${branch} names the symlink:\n${out(r).slice(0, 400)}`);
      noStack(out(r));
      assert.equal(readFileSync(victim, 'utf8'), original, `${branch}: the outside victim file is untouched`);
    };
    attempt('evil-link', 'evil-link', join(fx.dir, 'victim'));
    attempt('evil-broken', 'broken-link', '/nonexistent-nowhere-qa5');
    attempt('evil-loop', 'loop-up', '..');
  } finally { fx.cleanup(); }
});

// D5-2: a script src (classic or module entry) that escapes the extracted
// tree must be refused, never inlined into the shared JUMP.html/ZIP.
test('tools QA5: pack refuses script srcs that escape the extracted tree (D5-2)', () => {
  const fx = packFixture();
  const canaryName = `pack-canary-qa5-${process.pid}.txt`;
  const canary = join(tmpdir(), canaryName); // the extraction temp dir's parent
  try {
    writeFileSync(canary, 'TOPSECRET-CANARY-12345 personal /home/alice/secret alice@example.com\n');
    const htmlFor = src => `<!doctype html><html><head><title>x</title></head><body>\n${src}\n</body></html>\n`;
    const attempt = (branch, srcTags) => {
      fx.ok('checkout', '-q', 'main'); fx.ok('checkout', '-qb', branch);
      writeFileSync(join(fx.repo, 'index.html'), htmlFor(srcTags));
      fx.ok('add', '-A'); fx.ok('commit', '-qm', branch);
      const r = fx.pack(branch);
      assert.notEqual(r.status, 0, `${branch}: pack refuses (${out(r).slice(0, 300)})`);
      assert.match(out(r), /escapes|outside/i, `${branch} names the escape:\n${out(r).slice(0, 400)}`);
      noStack(out(r));
      const share = join(fx.repo, 'dist/share');
      for (const n of existsSync(share) ? readdirSync(share) : []) {
        if (!n.endsWith('.html')) continue;
        assert.doesNotMatch(readFileSync(join(share, n), 'utf8'), /TOPSECRET-CANARY/, `${branch}: canary not in ${n}`);
      }
    };
    attempt('evil-src', `<script src="../${canaryName}"></script>\n<script type="module" src="js/main.js"></script>`);
    attempt('evil-entry', `<script type="module" src="../${canaryName}"></script>`);
  } finally {
    rmSync(canary, { force: true });
    fx.cleanup();
  }
});

// D5-3: --at -h (any dash-leading value) is a named FAIL check commit like a
// nonsense sha — never a vacuous test pass in an empty temp dir, a stack
// trace from the personal step, and no summary.
test('tools QA5: check --at -h is a named failure with summary, no stack (D5-3)', () => {
  for (const args of [['--at', '-h'], ['--at=-h']]) {
    const r = run('tools/check.mjs', args, { timeout: 30000 });
    const s = out(r);
    assert.notEqual(r.status, 0, `${args.join(' ')} exits non-zero:\n${s.slice(0, 400)}`);
    assert.match(s, /FAIL\s+check commit/, `${args.join(' ')} named failure:\n${s.slice(0, 400)}`);
    assert.match(s, /check: FAILED \(check commit\)/, `${args.join(' ')} prints the summary:\n${s.slice(0, 400)}`);
    assert.doesNotMatch(s, /ok\s+test suite/, `${args.join(' ')} never passes vacuously:\n${s.slice(0, 400)}`);
    noStack(s);
  }
});

// D5-15: --pr is validated before the whole suite runs (bad shapes fast;
// a syntactically valid but nonexistent PR is caught by an early gh probe
// when gh can answer), and room-ids rejects Number() coercions like 1e3.
test('tools QA5: check validates --pr up front and room-ids rejects 1e3 (D5-15)', { skip: posixOnly('a shell-script stand-in for gh') }, () => {
  for (const args of [['--pr', 'abc'], ['--pr=abc'], ['--pr', '1e3'], ['--pr', '0']]) {
    const r = run('tools/check.mjs', args, { timeout: 30000 });
    const s = out(r);
    assert.notEqual(r.status, 0, `${args.join(' ')} exits non-zero:\n${s.slice(0, 400)}`);
    assert.match(s, /FAIL\s+check commit.*--pr/, `${args.join(' ')} named at once:\n${s.slice(0, 400)}`);
    assert.doesNotMatch(s, /ok\s+test suite/, `${args.join(' ')} does not run the suite first:\n${s.slice(0, 400)}`);
    noStack(s);
  }
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa5-fakegh-'));
  try {
    const gh = join(dir, 'gh');
    writeFileSync(gh, '#!/bin/sh\necho "GraphQL: Could not resolve to a PullRequest with the number of 999999999." >&2\nexit 1\n');
    spawnSync('chmod', ['+x', gh]);
    const r = spawnSync(process.execPath, ['tools/check.mjs', '--pr', '999999999'],
      { cwd: ROOT, encoding: 'utf8', timeout: 30000, env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
    const s = out(r);
    assert.notEqual(r.status, 0, 'nonexistent PR exits non-zero');
    assert.match(s, /FAIL\s+check commit/, `nonexistent PR named before the suite:\n${s.slice(0, 400)}`);
    assert.doesNotMatch(s, /ok\s+test suite/, 'suite did not run first');
    noStack(s);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
  for (const args of [['--pr', '1e3'], ['--pr=1e3']]) {
    const r = run('tools/works/room-ids.mjs', args, { timeout: 30000 });
    const s = out(r);
    assert.notEqual(r.status, 0, `room-ids ${args.join(' ')} exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, /usage:.*--pr/, `room-ids ${args.join(' ')} is a usage error, not PR #1000:\n${s.slice(0, 300)}`);
    noStack(s);
  }
  // Detached HEAD (empty branch): check must omit --branch entirely rather
  // than pass `--branch ''` into room-ids' empty-value refusal. Tiny repo
  // with an argv-echoing room-ids stub, like QA4's D4-2 setup.
  const dir2 = mkdtempSync(join(tmpdir(), 'jump-qa5-detached-'));
  try {
    const repo = join(dir2, 'repo');
    mkdirSync(join(repo, 'tools/works'), { recursive: true });
    mkdirSync(join(repo, 'tests'), { recursive: true });
    cpSync(join(ROOT, 'tools/check.mjs'), join(repo, 'tools/check.mjs'));
    cpSync(join(ROOT, 'tools/run-tests.mjs'), join(repo, 'tools/run-tests.mjs')); // check runs the suite through it
    cpSync(join(ROOT, 'tools/test-reporter.mjs'), join(repo, 'tools/test-reporter.mjs'));
    cpSync(join(ROOT, 'tools/git-env.mjs'), join(repo, 'tools/git-env.mjs')); // check.mjs's own helper
    cpSync(join(ROOT, 'tools/worktree-admin.mjs'), join(repo, 'tools/worktree-admin.mjs'));
    cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
    writeFileSync(join(repo, 'tools/works/room-ids.mjs'), 'console.log("ROOMIDS-ARGV:" + process.argv.slice(2).join(" "));\n');
    writeFileSync(join(repo, 'tools/works/door-audit.mjs'), '');
    writeFileSync(join(repo, 'tests/tiny.test.mjs'), 'import {test} from "node:test"; import assert from "node:assert"; test("tiny",()=>assert.equal(1,1));\n');
    const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'qa5@example.invalid'); git('config', 'user.name', 'QA5');
    git('add', '-A'); git('commit', '-qm', 'tiny');
    git('checkout', '-q', '--detach', 'HEAD');
    const r = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'HEAD'], { cwd: repo, encoding: 'utf8', timeout: 120000 });
    const s = out(r);
    assert.doesNotMatch(s, /--branch needs a value/, `detached HEAD does not pass an empty --branch:\n${s.slice(0, 600)}`);
    assert.match(s, /ROOMIDS-ARGV:--head [0-9a-f]{40}( )?\n|ROOMIDS-ARGV:--head [0-9a-f]{40}$/m, `room-ids got the head and no branch flag:\n${s.slice(0, 600)}`);
    assert.match(s, /ok\s+room ids/, `room ids step passes detached:\n${s.slice(0, 600)}`);
  } finally { rmSync(dir2, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D5-8: the --jobs range check must actually run (it was inside test(...)).
test('tools QA5: record --jobs range validation runs (D5-8)', () => {
  for (const args of [['--jobs', '999', 'bogusclip'], ['--jobs', '0', 'bogusclip'], ['--jobs', '17', 'bogusclip'], ['--jobs=999', 'bogusclip']]) {
    const r = run('tools/works/record.mjs', args);
    const s = out(r);
    assert.notEqual(r.status, 0, `${args.join(' ')} exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, /record: --jobs needs a whole number from 1 to 16/, `${args.join(' ')} names the range:\n${s.slice(0, 300)}`);
    noStack(s);
  }
});

// D5-9: --json followed by another flag is a missing value, never a file
// literally named like the flag.
test('tools QA5: browser-smoke --json followed by a flag is a usage error (D5-9)', () => {
  for (const args of [['--json', '--bogus'], ['--json=--bogus']]) {
    const r = run('tools/works/browser-smoke.mjs', args, { env: { ...process.env, PLAYWRIGHT_CORE: '/nonexistent-qa5' } });
    const s = out(r);
    assert.notEqual(r.status, 0, `${args.join(' ')} exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, /browser-smoke: --json needs a path/, `${args.join(' ')} names the missing value:\n${s.slice(0, 300)}`);
    assert.equal(existsSync(join(ROOT, '--bogus')), false, 'no file named like the flag');
    noStack(s);
  }
});

// D5-10: an empty selection (--clips , / --only ,) is a usage error, never a
// vacuous pass over zero clips/groups.
test('tools QA5: perf --clips , and gallery --only , do not pass vacuously (D5-10)', () => {
  for (const [script, args, want] of [
    ['tools/works/perf.mjs', ['--no-rooms', '--clips', ','], /perf: --clips needs at least one/],
    ['tools/works/perf.mjs', ['--no-rooms', '--clips=,'], /perf: --clips needs at least one/],
    ['tools/works/gallery.mjs', ['--only', ','], /gallery: --only needs at least one/],
    ['tools/works/gallery.mjs', ['--only=,'], /gallery: --only needs at least one/],
  ]) {
    const r = run(script, args, { env: { ...process.env, PLAYWRIGHT_CORE: '/nonexistent-qa5' } });
    const s = out(r);
    assert.notEqual(r.status, 0, `${script} ${args.join(' ')} exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, want, `${script} ${args.join(' ')} names the empty selection:\n${s.slice(0, 300)}`);
    noStack(s);
  }
});

// D5-14: the --flag=value form reaches the same validation as the spaced form
// in check, run-routes, room-ids, perf, record and gallery (never a silent
// default/full run).
test('tools QA5: --flag=value form is honoured by the exact-match parsers (D5-14)', () => {
  const cases = [
    ['tools/works/run-routes.mjs', ['--routes=NOPE42'], /run-routes: unknown route NOPE42/],
    ['tools/works/run-routes.mjs', ['--routes='], /run-routes: --routes needs at least one/],
    ['tools/works/perf.mjs', ['--runs=abc'], /perf: --runs needs/],
    ['tools/works/gallery.mjs', ['--only=bogus-group'], /gallery: --only "bogus-group" is not a group/],
  ];
  for (const [script, args, want] of cases) {
    const r = run(script, args, { timeout: 20000, env: { ...process.env, PLAYWRIGHT_CORE: '/nonexistent-qa5' } });
    const s = out(r);
    assert.notEqual(r.status, 0, `${script} ${args.join(' ')} exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, want, `${script} ${args.join(' ')}:\n${s.slice(0, 400)}`);
    noStack(s);
  }
});

// D5-11: merge-editor-data refuses unknown flags before touching anything —
// a typo'd --dryrun must never merge for real.
test('tools QA5: merge-editor-data rejects unknown flags and writes nothing (D5-11)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa5-merge-'));
  try {
    for (const d of ['js', 'tools', 'editor']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    const work = join(dir, 'work.json');
    writeFileSync(work, JSON.stringify({
      version: 1,
      sprites: { qa5drawing: { palette: { '.': null, a: '#ff0000' }, frames: [['aa', 'aa']], fps: 6 } },
    }));
    const dataFile = join(dir, 'js/works/custom-data.js'), mapsFile = join(dir, 'js/works/room-maps.js');
    const beforeData = readFileSync(dataFile, 'utf8'), beforeMaps = readFileSync(mapsFile, 'utf8');
    for (const flag of ['--bogus-flag', '--dryrun']) {
      const r = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', work, flag],
        { cwd: dir, encoding: 'utf8', timeout: 60000 });
      const s = out(r);
      assert.notEqual(r.status, 0, `${flag} exits non-zero:\n${s.slice(0, 400)}`);
      assert.match(s, /unknown option/, `${flag} named:\n${s.slice(0, 400)}`);
      noStack(s);
      assert.equal(readFileSync(dataFile, 'utf8'), beforeData, `${flag}: custom-data.js untouched`);
      assert.equal(readFileSync(mapsFile, 'utf8'), beforeMaps, `${flag}: room-maps.js untouched`);
    }
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D5-12: a boss gate more than 4 tiles inside its doorway is still its guard
// (the shutter equivalent was flagged; gates were not), on all four sides.
test('tools QA5: door audit bypass-checks gates beyond 4 tiles from the doorway (D5-12)', () => {
  const buildV = gateCol => {
    const rows = [];
    for (let r = 0; r < 7; r++) {
      let line = '';
      for (let c = 0; c < 12; c++) {
        let ch = (r === 0 || r === 6 || c === 0 || c === 11) ? '#' : '.';
        if (c === gateCol && r >= 1 && r <= 5) ch = 'G';
        if (r === 3 && c === 0) ch = '.';
        if (r === 3 && c === 1) ch = 'K';
        line += ch;
      }
      rows.push(line);
    }
    return rows;
  };
  const door = { to: 'BOSS', side: 'L', wall: 0, a: 3, b: 3, shutter: false };
  for (const gc of [2, 5, 6, 8]) {
    const r = auditRoom('T', buildV(gc), [door]);
    assert.ok(r.issues.some(i => /can be bypassed/.test(i.what)),
      `gate at col ${gc} (${gc} tiles inside) is bypass-checked: ${JSON.stringify(r.issues)}`);
  }
  // Horizontal (B) gate 6 tiles above its doorway.
  const sealed = [
    '##############', '#....K.......#', '#............#', '#............#', '#............#', '#............#',
    '#............#', '#............#', '#............#', '#####GGG.#####', '#............#', '##############',
  ];
  const top = sealed.map((l, i) => i === 3 ? '#####GGG.#####' : l);
  const rt = auditRoom('TESTB5', top, [{ to: 'LOWER', side: 'B', wall: 9, a: 5, b: 8 }]);
  assert.ok(rt.issues.some(i => /can be bypassed/.test(i.what)), `distant B gate flagged: ${JSON.stringify(rt.issues)}`);
  assert.ok(auditAll().every(x => !x.issues.length), 'shipped rooms still pass the audit');
});

// --- dev server (D5-7, D5-13, D5-16) ------------------------------------------------------------
// NEW-flaky-1: the dev server tests run in parallel with the rest of the suite (and other
// work on the machine); a starved child server can take well over the old fixed 5 s before it
// answers a request. Keep finite timeouts, but generous enough for CPU contention.
const HTTP_TIMEOUT_MS = 180000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});
// A raw-socket request, for targets http.request would normalise away (absolute-form).
const rawReq = (port, requestLine, headers = {}) => new Promise((res, rej) => {
  const sock = connect({ host: '127.0.0.1', port }, () => {
    const hs = Object.entries({ Host: `127.0.0.1:${port}`, Connection: 'close', ...headers }).map(([k, v]) => `${k}: ${v}`).join('\r\n');
    sock.write(`${requestLine}\r\n${hs}\r\n\r\n`);
  });
  sock.setTimeout(HTTP_TIMEOUT_MS, () => sock.destroy(new Error(`raw request timed out: ${requestLine}`)));
  let t = '';
  sock.on('data', d => t += d);
  sock.on('end', () => res({ status: Number((t.match(/^HTTP\/1\.[01] (\d+)/) || [])[1]), body: t }));
  sock.on('error', rej);
});
function serveSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa5-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  return dir;
}
async function spawnServe(env = {}, dir = ROOT) {
  return await startServe({ cwd: dir, env });
}

// D5-13: dev-API routing sees the same paths static routing sees — the
// absolute-form target and percent-encoded spellings reach /__dev/*, and
// the old-editor redirect matches the decoded pathname.
test('tools QA5: dev API routing accepts absolute-form and percent-encoded paths (D5-13)', async () => {
  const dir = serveSandbox();
  const { srv, port, up } = await spawnServe({}, dir);
  try {
    assert.ok(up, 'server starts');
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'plain ping still works');
    const abs = await rawReq(port, `GET http://127.0.0.1:${port}/__dev/ping HTTP/1.1`);
    assert.equal(abs.status, 200, `absolute-form ping -> ${abs.status} ${abs.body.slice(0, 200)}`);
    assert.match(abs.body, /"editor":\s*1/, 'absolute-form reaches the dev API, not static');
    assert.equal((await httpReq(port, '/%5f%5fdev/ping')).status, 200, 'encoded __dev ping works');
    const enc = await httpReq(port, '/__dev/%70ing');
    assert.equal(enc.status, 200, `encoded ping segment -> ${enc.status} ${enc.body.slice(0, 200)}`);
    const moved = await httpReq(port, '/%65ditor/rooms.html');
    assert.equal(moved.status, 301, `encoded old-editor page redirects -> ${moved.status}`);
    assert.equal(moved.headers.location, '/editor/rooms/');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

// D5-7: error cleaning redacts paths instead of deleting the line (and its
// two neighbours), so a failed save never reports errors: []; and a JUMP_WORK
// path in a log line is replaced whole, not hollowed into `/backups`.
test('tools QA5: dev server error cleaning keeps author errors and WORK paths readable (D5-7)', async () => {
  const dir = serveSandbox();
  const { srv, port, up } = await spawnServe({}, dir);
  try {
    assert.ok(up, 'server starts');
    const rootNamed = `${dir}/SECRET`;
    const payload = {
      data: {
        version: 1,
        sprites: {
          [rootNamed]: { frames: [['.']], palette: { '.': null } },
          goodbad: { frames: [['.']], palette: { '.': 'nothex' } },
          anotherbad: { frames: [['.']], palette: { '.': 'alsonothex' } },
        },
      },
      check: true,
    };
    const r = await httpReq(port, '/__dev/custom', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    assert.equal(r.status, 422, `bad sprites refused:\n${r.body.slice(0, 400)}`);
    const parsed = JSON.parse(r.body);
    assert.ok(parsed.errors.length >= 3, `all three author errors survive: ${r.body.slice(0, 400)}`);
    const joined = parsed.errors.join('\n');
    assert.match(joined, /SECRET/, 'the root-named sprite error is kept (path redacted)');
    assert.match(joined, /goodbad/, 'the neighbour error kept');
    assert.match(joined, /anotherbad/, 'the second neighbour error kept');
    assert.equal(joined.includes(dir), false, 'the checkout path itself is still redacted');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
  // JUMP_WORK pointed at a regular file: the log must name the backups folder
  // under a token, not a hollowed-out `/backups`.
  const workFile = join(mkdtempSync(join(tmpdir(), 'jump-qa5-workfile-')), 'jw-file');
  writeFileSync(workFile, 'not a folder\n');
  const dir2 = serveSandbox();
  const s2 = await spawnServe({ JUMP_WORK: workFile }, dir2);
  try {
    assert.ok(s2.up, 'server starts despite the broken JUMP_WORK');
    const log = s2.log();
    assert.match(log, /JUMP_WORK[/\\]backups/, `backups path kept readable:\n${log.slice(0, 600)}`);
    assert.doesNotMatch(log, /mkdir '\/backups'/, 'no hollowed absolute-looking /backups');
    noStack(log);
  } finally {
    s2.srv.kill();
    rmSync(dir2, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    rmSync(join(workFile, '..'), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

// D5-16: static errors are honest (unreadable is 403, not 404), a symlink to
// an outside directory is 403 with or without a following file name, a loop
// is answered, and a FIFO never pins the connection.
test('tools QA5: static serving answers special files and read errors honestly (D5-16)', { skip: posixOnly('mkfifo, chmod and symlinks') }, async () => {
  const dir = serveSandbox();
  const outside = mkdtempSync(join(tmpdir(), 'jump-qa5-outside-'));
  const { srv, port, up } = await spawnServe({}, dir);
  try {
    assert.ok(up, 'server starts');
    writeFileSync(join(dir, 'clean.txt'), 'clean\n');
    const unreadable = join(dir, 'unreadable.txt');
    writeFileSync(unreadable, 'secret\n'); chmodSync(unreadable, 0o000);
    writeFileSync(join(outside, 'secret.txt'), 'outside secret\n');
    symlinkSync(outside, join(dir, 'link-out'));
    symlinkSync(join(dir, 'missing-target.txt'), join(dir, 'broken-link'));
    symlinkSync('loop-link', join(dir, 'loop-link'));
    const fifo = spawnSync('mkfifo', [join(dir, 'fifo-test')]);
    assert.equal(fifo.status, 0, 'mkfifo available for the fixture');

    assert.equal((await httpReq(port, '/clean.txt')).status, 200, 'control file serves');
    const un = await httpReq(port, '/unreadable.txt');
    assert.equal(un.status, 403, `unreadable file is 403, not 404: ${un.status}`);
    chmodSync(unreadable, 0o644);
    assert.equal((await httpReq(port, '/link-out/secret.txt')).status, 403, 'outside file through a dir link is 403');
    assert.equal((await httpReq(port, '/link-out/')).status, 403, 'outside dir link with no index is 403, not 404');
    assert.equal((await httpReq(port, '/broken-link')).status, 404, 'broken inside link stays a plain 404');
    const loop = await httpReq(port, '/loop-link');
    assert.equal(loop.status, 403, `symlink loop is answered 403: ${loop.status}`);
    const f = await httpReq(port, '/fifo-test', { timeoutMs: HTTP_TIMEOUT_MS });
    assert.equal(f.status, 403, `FIFO is answered, not hung on: ${f.status}`);
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'server healthy afterwards');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    rmSync(outside, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
