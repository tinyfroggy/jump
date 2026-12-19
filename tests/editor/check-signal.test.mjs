// QA campaign 2 (D2-10): killing tools/check.mjs mid-run (SIGINT/SIGTERM, e.g. Ctrl-C or
// a timeout) must stop the spawned test suite and remove the temporary worktree, instead
// of orphaning both. Campaign 3 (D3-12): the same must hold when the output pipe closes
// early (EPIPE, e.g. `node tools/check.mjs | head`) instead of a signal arriving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listOwnWorktrees, removeOwnWorktrees, removeWorktree } from '../support/check-worktrees.mjs';
import { posixOnly } from '../support/platform.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Finite, load-tolerant bound for every nested-check wait below (V8-FLAKE-1): 180 s matches
// the product's own worktree-add bound (WORKTREE_TIMEOUT_MS in tools/check.mjs). The old
// 120 s sat *below* that bound, so a nested check still legitimately adding its worktree
// (or still cleaning up in synchronous git calls) under full-suite load outlived the test's
// patience even though it went on to behave exactly right.
const CHECK_DEADLINE_MS = 180000;
// QA3's output-flowing wait gets its own bound (V9-tests-5): it starts when the nested
// check's worktree registration appears and needs the add to COMPLETE, and a progressing
// add may legitimately take the product's whole 600 s cap — plus a 120 s stall and retry
// cycle — under load (the R-DEVX-34 slow test proves a progressing add past 180 s goes
// green). 900 s covers cap + stall + slack; the readiness guard pins it against the
// product defaults in tools/check.mjs.
const FLOWING_DEADLINE_MS = 900000;
// Worktree registrations are shared by every checkout. A second check can start
// after our baseline: never signal success or remove a tree on its account.
// Only worktrees directly under our private TMPDIR are ours.
function nestedCheck(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jump-signal-')));
  const dirs = () => listOwnWorktrees(dir, { root: ROOT });
  t.after(() => removeOwnWorktrees(dir, ROOT));
  const env = { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir };
  const child = spawn(process.execPath, ['tools/check.mjs'], { cwd: ROOT, stdio: 'pipe', env });
  // Drain the child's output so a slow/large nested suite can never block on a full pipe,
  // and keep it: the EPIPE test waits until suite output is actually flowing before it
  // closes the pipe (a closed pipe is only noticed on the next write).
  const chunks = [];
  child.stdout.on('data', d => chunks.push(String(d)));
  child.stderr.on('data', d => chunks.push(String(d)));
  return { child, dirs, out: () => chunks.join('') };
}
async function stopChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise(r => child.once('exit', r));
  child.kill('SIGKILL');
  await exited;
}

test('tools QA2: SIGTERM stops check, kills its suite and removes the temp worktree (D2-10)', { skip: posixOnly('POSIX signals') }, async t => {
  const { child, dirs, out } = nestedCheck(t);
  let tempDir = null;
  try {
    // Wait until the nested check's temporary worktree is registered. It is registered while
    // `git worktree add` is still initializing (or once the suite runs under load); either way
    // the signal must stop the checkout/suite and remove the worktree.
    const deadline = Date.now() + CHECK_DEADLINE_MS;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = dirs()[0];
      if (!tempDir) await new Promise(r => setTimeout(r, 25));
    }
    assert.ok(tempDir, `check registered its temp worktree (exit ${child.exitCode}):\n${out().slice(-500)}`);
    child.kill('SIGTERM');
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, CHECK_DEADLINE_MS);
      child.on('exit', c => { clearTimeout(timer); res(c); });
    });
    assert.notEqual(code, 'timeout', 'check exits promptly after SIGTERM');
    assert.notEqual(code, 0, 'a terminated check does not report success');
    const leftover = dirs();
    assert.deepEqual(leftover, [], `no new temp worktree is left registered (got ${leftover.join(', ')})`);
  } finally {
    await stopChild(child);
  }
});

test('tools QA3: closing stdout (EPIPE) stops check and removes the temp worktree (D3-12)', { skip: posixOnly('POSIX pipes and process groups') }, async t => {
  const { child, dirs, out } = nestedCheck(t);
  child.stdout.on('error', () => {});
  child.stderr.on('error', () => {});
  let tempDir = null;
  try {
    const deadline = Date.now() + CHECK_DEADLINE_MS;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = dirs()[0];
      if (!tempDir) await new Promise(r => setTimeout(r, 25));
    }
    assert.ok(tempDir, `check registered its temp worktree (exit ${child.exitCode}):\n${out().slice(-500)}`);
    // Simulate `| head`: the reader goes away while the suite is printing. Wait until the
    // Node step line appears first — it is printed right after the worktree add completes,
    // so its arrival proves both that the (write-less) add is over and that output is
    // flowing to us. Destroying the pipe during the add left the EPIPE noticeability to
    // whenever the add and the suite's first output happened to land — past the old 120 s
    // exit wait under load (V8-FLAKE-1). The nested suite itself stays scoped out by the
    // runner markers in env, as before: these tests exercise check's signal/pipe/cleanup
    // path, and nesting a second whole suite here is the load this file exists to survive.
    const flowing = Date.now() + FLOWING_DEADLINE_MS;
    while (!/Node 22 or newer/.test(out()) && Date.now() < flowing && child.exitCode === null) {
      await new Promise(r => setTimeout(r, 100));
    }
    assert.ok(/Node 22 or newer/.test(out()), `nested check reached its first post-add step before the pipe closes:\n${out().slice(-500)}`);
    child.stdout.destroy();
    child.stderr.destroy();
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, CHECK_DEADLINE_MS);
      child.on('exit', c => { clearTimeout(timer); res(c); });
    });
    assert.notEqual(code, 'timeout', 'check exits promptly after its pipe closes');
    assert.notEqual(code, 0, 'a pipe-closed check does not report success');
    const leftover = dirs();
    assert.deepEqual(leftover, [], `no new temp worktree is left registered (got ${leftover.join(', ')})`);
  } finally {
    await stopChild(child);
  }
});

test('R-DEVX-28: worktree lookup ignores a foreign registration removed mid-scan and cleanup still removes its temp dir', { timeout: 120000 }, () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'jump-signal-race-')));
  try {
    const repo = join(base, 'repo');
    mkdirSync(repo);
    const git = (...args) => execFileSync('git', ['-C', repo, ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'user.name', 'test');
    git('config', 'commit.gpgsign', 'false');
    writeFileSync(join(repo, 'a.txt'), 'a\n');
    git('add', 'a.txt');
    git('commit', '-q', '-m', 'a');
    const ownDir = join(base, 'own');
    mkdirSync(ownDir);
    const own = join(ownDir, 'jump-check-own');
    const foreign = join(base, 'other-jump-check-foreign');
    git('worktree', 'add', '-q', '--detach', own, 'HEAD');
    git('worktree', 'add', '-q', '--detach', foreign, 'HEAD');
    assert.deepEqual(listOwnWorktrees(ownDir, { root: repo }), [own], 'only worktrees under the private TMPDIR are listed');
    // Another concurrent check removes its worktree after our readdir snapshot and before its
    // entry is read. `git worktree list` exits 128 on shared admin dirs; the private scan skips it.
    const racedReaddir = admin => {
      const names = readdirSync(admin);
      for (const name of names) {
        try {
          const gd = readFileSync(join(admin, name, 'gitdir'), 'utf8').trim();
          if (dirname(gd) !== own) rmSync(join(admin, name), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
        } catch { /* already gone */ }
      }
      return names;
    };
    assert.deepEqual(listOwnWorktrees(ownDir, { root: repo, readdir: racedReaddir }), [own], 'a foreign worktree vanished mid-scan');
    // A transient git failure on remove is retried, and cleanup removes the temp dir even when
    // listing throws.
    let removeTries = 0;
    assert.equal(removeWorktree(join(base, 'missing-wt'), repo, {
      run: args => (args[1] === 'remove' ? ++removeTries >= 2 : false),
      sleep: () => {},
    }), true, 'transient worktree removal failure is retried');
    assert.equal(removeTries, 2);
    const leftover = join(base, 'leftover-parent');
    mkdirSync(leftover);
    writeFileSync(join(leftover, 'x'), 'x');
    removeOwnWorktrees(leftover, repo, { list: () => { throw new Error('git worktree list failed'); } });
    assert.equal(existsSync(leftover), false, 'cleanup removed its temp dir after a listing failure');
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

test('R-DEVX-28: QA2 worktree polling tolerates a failing git worktree list (concurrent worktree removal)', { timeout: 120000 }, () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'jump-signal-shim-')));
  try {
    const bin = join(base, 'bin');
    mkdirSync(bin);
    const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh
prev=
for a in "$@"; do
  if [ "$prev" = "worktree" ] && [ "$a" = "list" ]; then
    echo "fatal: failed to read worktrees/commondir during concurrent removal" >&2
    exit 128
  fi
  prev="$a"
done
exec "$REAL_GIT" "$@"
`);
    chmodSync(join(bin, 'git'), 0o755);
    const childTmp = join(base, 'tmp');
    mkdirSync(childTmp);
    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, [
      '--test', '--test-reporter=tap', '--test-name-pattern', 'tools QA2',
      'tests/editor/check-signal.test.mjs',
    ], {
      // Outer bound above the nested QA2 test's own two CHECK_DEADLINE_MS waits (V8-FLAKE-1).
      cwd: ROOT, encoding: 'utf8', timeout: 600000,
      env: {
        ...childEnv, PATH: `${bin}:${process.env.PATH}`, REAL_GIT: realGit,
        TMPDIR: childTmp, TEMP: childTmp, TMP: childTmp,
      },
    });
    assert.equal(r.error, undefined, `child test failed to run: ${r.error}`);
    assert.equal(r.status, 0, `QA2 passes when git worktree list fails:\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /^# pass 1$/m, 'the QA2 test ran and passed');
    assert.deepEqual(readdirSync(childTmp).filter(n => n.startsWith('jump-signal-')), [], 'QA2 removed its private TMPDIR');
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// R-ART-26: a check killed while `git worktree add` is initializing leaves a locked admin entry
// with an empty commondir. git's own remove/unlock fail on it and prune skips it, and from then on
// every `git worktree` command in the repository exits 128.
function tinyRepo(base) {
  const repo = join(base, 'repo');
  mkdirSync(repo);
  const git = (...args) => spawnSync('git', ['-C', repo, ...args], {
    encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  for (const args of [['init', '-q', '-b', 'topic'], ['config', 'user.email', 'test@example.invalid'],
    ['config', 'user.name', 'test'], ['config', 'commit.gpgsign', 'false']]) assert.equal(git(...args).status, 0);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  assert.equal(git('add', 'a.txt').status, 0);
  assert.equal(git('commit', '-q', '-m', 'a').status, 0);
  return { repo, git };
}
// The state an interrupted add leaves (seen in a real run under load, reaudit 8).
function initializingEntry(repo, checkout) {
  const admin = join(repo, '.git/worktrees', checkout.split('/').pop());
  mkdirSync(admin, { recursive: true });
  writeFileSync(join(admin, 'commondir'), '');
  writeFileSync(join(admin, 'gitdir'), `${join(checkout, '.git')}\n`);
  writeFileSync(join(admin, 'locked'), 'initializing\n');
  return admin;
}

test('R-ART-26: cleanup removes a locked initializing worktree entry, and git worktree works again', { timeout: 60000 }, () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'jump-r26-helper-')));
  try {
    const { repo, git } = tinyRepo(base);
    const wt = join(base, 'tmp', 'jump-check-interrupted');
    const admin = initializingEntry(repo, wt);
    assert.equal(git('worktree', 'list').status, 128, 'the entry breaks git worktree (the reported state)');
    assert.equal(removeWorktree(wt, repo, { sleep: () => {} }), true, 'cleanup reports success');
    assert.equal(existsSync(admin), false, 'the locked entry is gone');
    const list = git('worktree', 'list');
    assert.equal(list.status, 0, `git worktree list works again: ${list.stderr}`);
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

test('R-ART-26: a check killed during git worktree add leaves the repository usable, and repairs an earlier leftover', { timeout: 180000 }, async () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'jump-r26-check-')));
  try {
    const { repo, git } = tinyRepo(base);
    const remote = join(base, 'remote.git');
    assert.equal(spawnSync('git', ['clone', '-q', '--bare', repo, remote]).status, 0);
    assert.equal(git('remote', 'add', 'origin', remote).status, 0);
    const tmp = join(base, 'tmp'); mkdirSync(tmp);
    // A leftover from an earlier interrupted check: its checkout is gone, its entry still locked.
    const stale = initializingEntry(repo, join(base, 'gone', 'jump-check-earlier'));
    // A git whose `worktree add` leaves the initializing state, marks itself and hangs, so the
    // check is signalled in the middle of the add.
    const bin = join(base, 'bin'); mkdirSync(bin);
    const marker = join(base, 'adding');
    const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ "$1" = "worktree" ] && [ "$2" = "add" ]; then
  for a in "$@"; do case "$a" in */jump-check-*) wt="$a";; esac; done
  common=$("$REAL_GIT" rev-parse --git-common-dir)
  adm="$common/worktrees/$(basename "$wt")"
  mkdir -p "$adm" && : > "$adm/commondir" && echo "$wt/.git" > "$adm/gitdir" && echo initializing > "$adm/locked"
  [ -d "${stale}" ] && echo stale-still-there > '${marker}.stale'
  touch '${marker}'
  exec sleep 60
fi
exec "$REAL_GIT" "$@"
`);
    chmodSync(join(bin, 'git'), 0o755);
    const child = spawn(process.execPath, [join(ROOT, 'tools/check.mjs')], {
      cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, REAL_GIT: realGit, TMPDIR: tmp, TEMP: tmp, TMP: tmp, GIT_TERMINAL_PROMPT: '0' },
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    const exited = new Promise(r => child.once('exit', (code, sig) => r({ code, sig })));
    const deadline = Date.now() + CHECK_DEADLINE_MS;
    while (!existsSync(marker) && child.exitCode === null && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
    assert.ok(existsSync(marker), `the check reached git worktree add:\n${out}`);
    assert.equal(existsSync(`${marker}.stale`), false, 'the earlier leftover was repaired before the add');
    assert.equal(git('worktree', 'list').status, 128, 'mid-add the repository is in the reported state');
    child.kill('SIGTERM');
    const { code } = await exited;
    assert.equal(code, 143, `the check exits 143 on SIGTERM:\n${out}`);
    const list = git('worktree', 'list');
    assert.equal(list.status, 0, `git worktree list works after the check: ${list.stderr}`);
    assert.equal(existsSync(stale), false, 'no leftover entry');
    assert.deepEqual(readdirSync(tmp).filter(n => n.startsWith('jump-check-')), [], 'no temp checkout is left');
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// A tiny committed repo whose check run can go all the way green: the real check.mjs on
// stub steps (door audit/foes/author/room-ids) and one tiny test, with origin/main at HEAD
// so the personal-files step has nothing to add. Used by the slow/stalled add tests below.
function tinyCheckRepo(base) {
  const repo = join(base, 'repo');
  mkdirSync(join(repo, 'tools/works'), { recursive: true });
  mkdirSync(join(repo, 'tests'), { recursive: true });
  cpSync(join(ROOT, 'tools/test-reporter.mjs'), join(repo, 'tools/test-reporter.mjs'));
  cpSync(join(ROOT, 'tools/run-tests.mjs'), join(repo, 'tools/run-tests.mjs')); // check runs the suite through it
  writeFileSync(join(repo, 'tools/works/door-audit.mjs'), '');
  writeFileSync(join(repo, 'tools/works/foes-plan.mjs'), 'process.exit(0);\n');
  writeFileSync(join(repo, 'tools/works/author-works.mjs'), 'process.exit(0);\n');
  writeFileSync(join(repo, 'tools/works/room-ids.mjs'), 'process.exit(0);\n');
  writeFileSync(join(repo, 'tests/tiny.test.mjs'), 'import {test} from "node:test"; import assert from "node:assert"; test("tiny",()=>assert.equal(1,1));\n');
  const git = (...args) => spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  for (const args of [['init', '-q', '-b', 'main'], ['config', 'user.email', 'test@example.invalid'],
    ['config', 'user.name', 'test'], ['config', 'commit.gpgsign', 'false']]) assert.equal(git(...args).status, 0);
  assert.equal(git('add', '-A').status, 0);
  assert.equal(git('commit', '-q', '-m', 'tiny').status, 0);
  assert.equal(git('update-ref', 'refs/remotes/origin/main', 'HEAD').status, 0);
  return { repo, git };
}
// Scaled bounds for the R-DEVX-34 shims (V9-tests-4), injected into the child check only
// (tools/check.mjs envBound): the product defaults (600 s cap / 120 s stall) scaled 10x
// down. The contracts are scale-free — progress resets the stall bound, a stall is killed
// and retried once, a progressing copy is never stall-killed — so proving them at
// 60 s/12 s proves the same thing in ~50 s instead of ~436 s of sleeps on every run.
const TINY_CHECK_TIMEOUT_MS = 60000;
const TINY_CHECK_STALL_MS = 12000;
async function runTinyCheck({ base, shimBody }) {
  const { repo } = tinyCheckRepo(base);
  const bin = join(base, 'bin'); mkdirSync(bin);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\n${shimBody}\n`, { mode: 0o755 });
  const tmp = join(base, 'tmp'); mkdirSync(tmp);
  const child = spawn(process.execPath, [join(ROOT, 'tools/check.mjs')], {
    cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, PATH: `${bin}:${process.env.PATH}`, REAL_GIT: realGit, TMPDIR: tmp, TEMP: tmp, TMP: tmp, GIT_TERMINAL_PROMPT: '0',
      JUMP_CHECK_WORKTREE_TIMEOUT_MS: String(TINY_CHECK_TIMEOUT_MS), JUMP_CHECK_WORKTREE_STALL_MS: String(TINY_CHECK_STALL_MS),
    },
  });
  let out = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  const code = await new Promise(res => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 240000);
    child.on('exit', c => { clearTimeout(timer); res(c); });
  });
  return { code, out: () => out, tmp };
}

// V8-FLAKE-1: at load ~90 the clean-copy checkout took longer than the old 180 s total
// bound three times in setup while a manual add took 15 s — slow, not wedged. The add now
// waits on progress (files appearing) under a 600 s cap: this shim writes a progress file
// every 2 s for ~26 s (past the scaled old bound of 18 s, within the scaled 60 s cap, each
// write resetting the scaled 12 s stall bound) and only then runs the real add, and the
// check must still go green. Removing the progress reset kills it as stalled (plant-proven).
test('R-DEVX-34: a slow-but-progressing clean-copy checkout is not timed out (V8-FLAKE-1)', { timeout: 300000 }, async () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'jump-r34-slow-')));
  try {
    const marker = join(base, 'launched');
    const shimBody = `
if [ "$1" = "worktree" ] && [ "$2" = "add" ]; then
  for a in "$@"; do case "$a" in */jump-check-*) wt="$a";; esac; done
  i=1
  while [ $i -le 13 ]; do : > "$wt/progress-$i"; sleep 2; i=$((i + 1)); done
  rm -f "$wt"/progress-*
  echo launched >> '${marker}'
fi
exec "$REAL_GIT" "$@"`;
    const { code, out, tmp } = await runTinyCheck({ base, shimBody });
    assert.equal(code, 0, `the slow-but-progressing copy still checks green:\n${out().slice(-1200)}`);
    assert.match(out(), /ok\s+test suite/, 'the suite step ran in the copied worktree');
    assert.ok(existsSync(marker), 'the real add ran after the slow phase');
    assert.deepEqual(readdirSync(tmp).filter(n => n.startsWith('jump-check-')), [], 'no temp checkout is left');
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// V8-FLAKE-1: a checkout that stops making progress is wedged, not slow: after the stall
// bound (scaled 12 s here; 120 s in the product) it is killed, retried once, and then named
// plainly — a FAIL step saying nothing was judged, exit 1, no stack trace, temp copy
// removed. On the old code the timeout rejection escaped main() as an unhandled stack with
// no summary at all.
test('R-DEVX-34: a stalled clean-copy checkout fails plainly after one retry (V8-FLAKE-1)', { timeout: 300000 }, async () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'jump-r34-stall-')));
  try {
    const marker = join(base, 'launched');
    const shimBody = `
if [ "$1" = "worktree" ] && [ "$2" = "add" ]; then
  for a in "$@"; do case "$a" in */jump-check-*) wt="$a";; esac; done
  common=$("$REAL_GIT" rev-parse --git-common-dir)
  adm="$common/worktrees/$(basename "$wt")"
  mkdir -p "$adm" && : > "$adm/commondir" && echo "$wt/.git" > "$adm/gitdir" && echo initializing > "$adm/locked"
  mkdir -p "$wt" && : > "$wt/progress-1"
  echo launched >> '${marker}'
  exec sleep 400
fi
exec "$REAL_GIT" "$@"`;
    const { code, out, tmp } = await runTinyCheck({ base, shimBody });
    assert.equal(code, 1, `a stalled copy fails the check (no timeout kill, no success):\n${out().slice(-1200)}`);
    assert.match(out(), /FAIL\s+clean copy of the tested commit/, 'the setup failure is a named step');
    assert.match(out(), /nothing was judged/, 'the failure says plainly that nothing was judged');
    assert.doesNotMatch(out(), /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${out().slice(-1200)}`);
    const launches = readFileSync(marker, 'utf8').trim().split('\n').length;
    assert.equal(launches, 2, 'the stalled add was retried exactly once');
    assert.deepEqual(readdirSync(tmp).filter(n => n.startsWith('jump-check-')), [], 'no temp checkout is left');
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

test('R-DEVX-33: worktree lookup compares Windows paths the Windows way (slashes and case)', () => {
  const dir = 'C:\\Users\\Me\\AppData\\Local\\Temp\\jump-signal-x';
  const entries = {
    'jump-check-a': 'C:/Users/me/AppData/Local/Temp/jump-signal-x/jump-check-a/.git',
    'other': 'C:/Users/Me/AppData/Local/Temp/elsewhere/jump-check-b/.git',
  };
  const found = listOwnWorktrees(dir, {
    root: 'C:\\repo',
    platform: 'win32',
    git: () => 'C:\\repo\\.git\n',
    readdir: () => Object.keys(entries),
    readFile: p => entries[p.split(/[\\/]/).at(-2)],
  });
  assert.equal(found.length, 1, `our worktree is found: ${JSON.stringify(found)}`);
  assert.match(found[0], /jump-check-a$/);
});
