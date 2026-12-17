// QA campaign 2 (D2-10): killing tools/check.mjs mid-run (SIGINT/SIGTERM, e.g. Ctrl-C or
// a timeout) must stop the spawned test suite and remove the temporary worktree, instead
// of orphaning both. Campaign 3 (D3-12): the same must hold when the output pipe closes
// early (EPIPE, e.g. `node tools/check.mjs | head`) instead of a signal arriving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listOwnWorktrees, removeOwnWorktrees, removeWorktree } from '../support/check-worktrees.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Worktree registrations are shared by every checkout. A second check can start
// after our baseline: never signal success or remove a tree on its account.
// Only worktrees directly under our private TMPDIR are ours.
function nestedCheck(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jump-signal-')));
  const dirs = () => listOwnWorktrees(dir, { root: ROOT });
  t.after(() => removeOwnWorktrees(dir, ROOT));
  const env = { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir };
  const child = spawn(process.execPath, ['tools/check.mjs'], { cwd: ROOT, stdio: 'pipe', env });
  // Drain the child's output so a slow/large nested suite can never block on a full pipe.
  child.stdout.resume();
  child.stderr.resume();
  return { child, dirs };
}
async function stopChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise(r => child.once('exit', r));
  child.kill('SIGKILL');
  await exited;
}

test('tools QA2: SIGTERM stops check, kills its suite and removes the temp worktree (D2-10)', async t => {
  const { child, dirs } = nestedCheck(t);
  let tempDir = null;
  try {
    // Wait until the nested check's temporary worktree is registered. It is registered while
    // `git worktree add` is still initializing (or once the suite runs under load); either way
    // the signal must stop the checkout/suite and remove the worktree.
    const deadline = Date.now() + 120000;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = dirs()[0];
      if (!tempDir) await new Promise(r => setTimeout(r, 25));
    }
    assert.ok(tempDir, 'check registered its temp worktree');
    child.kill('SIGTERM');
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 120000);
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

test('tools QA3: closing stdout (EPIPE) stops check and removes the temp worktree (D3-12)', async t => {
  const { child, dirs } = nestedCheck(t);
  child.stdout.on('error', () => {});
  child.stderr.on('error', () => {});
  let tempDir = null;
  try {
    const deadline = Date.now() + 120000;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = dirs()[0];
      if (!tempDir) await new Promise(r => setTimeout(r, 25));
    }
    assert.ok(tempDir, 'check registered its temp worktree');
    // Simulate `| head`: the reader goes away while the suite is printing.
    child.stdout.destroy();
    child.stderr.destroy();
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 120000);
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
          if (dirname(gd) !== own) rmSync(join(admin, name), { recursive: true, force: true });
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
  } finally { rmSync(base, { recursive: true, force: true }); }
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
      cwd: ROOT, encoding: 'utf8', timeout: 120000,
      env: {
        ...childEnv, PATH: `${bin}:${process.env.PATH}`, REAL_GIT: realGit,
        TMPDIR: childTmp, TEMP: childTmp, TMP: childTmp,
      },
    });
    assert.equal(r.error, undefined, `child test failed to run: ${r.error}`);
    assert.equal(r.status, 0, `QA2 passes when git worktree list fails:\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /^# pass 1$/m, 'the QA2 test ran and passed');
    assert.deepEqual(readdirSync(childTmp).filter(n => n.startsWith('jump-signal-')), [], 'QA2 removed its private TMPDIR');
  } finally { rmSync(base, { recursive: true, force: true }); }
});
