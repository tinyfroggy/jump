// QA campaign 2 (D2-10): killing tools/check.mjs mid-run (SIGINT/SIGTERM, e.g. Ctrl-C or
// a timeout) must stop the spawned test suite and remove the temporary worktree, instead
// of orphaning both. Campaign 3 (D3-12): the same must hold when the output pipe closes
// early (EPIPE, e.g. `node tools/check.mjs | head`) instead of a signal arriving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Remove one of our temporary worktrees whatever state it is in: an interrupted
// `git worktree add` leaves it locked ("initializing"), which a single --force
// refuses. Double --force (or unlock first) always clears our own tree, and the
// fallback prunes it so a failed run leaves nothing registered.
function removeWorktree(path) {
  const git = args => execFileSync('git', ['-C', ROOT, ...args], { stdio: 'pipe' });
  try { git(['worktree', 'remove', '--force', '--force', path]); return; } catch { /* locked or gone */ }
  try { git(['worktree', 'unlock', path]); } catch { /* not locked or gone */ }
  try { git(['worktree', 'remove', '--force', '--force', path]); return; } catch { /* fall through */ }
  rmSync(path, { recursive: true, force: true });
  try { git(['worktree', 'prune', '--expire', 'now']); } catch { /* already gone */ }
}
// Worktree registrations are shared by every checkout. A second check can start
// after our baseline: never signal success or remove a tree on its account.
function nestedCheck(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jump-signal-')));
  const dirs = () => execFileSync('git', ['-C', ROOT, 'worktree', 'list', '--porcelain', '-z'], { encoding: 'utf8' })
    .split('\0').filter(s => s.startsWith('worktree ')).map(s => s.slice('worktree '.length))
    .filter(path => dirname(path) === dir);
  t.after(() => {
    for (const path of dirs()) removeWorktree(path);
    rmSync(dir, { recursive: true, force: true });
  });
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
