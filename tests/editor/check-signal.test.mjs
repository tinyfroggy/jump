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
// Worktree registrations are shared by every checkout. A second check can start
// after our baseline: never signal success or remove a tree on its account.
function nestedCheck(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'jump-signal-')));
  const dirs = () => execFileSync('git', ['-C', ROOT, 'worktree', 'list', '--porcelain', '-z'], { encoding: 'utf8' })
    .split('\0').filter(s => s.startsWith('worktree ')).map(s => s.slice('worktree '.length))
    .filter(path => dirname(path) === dir);
  t.after(() => {
    for (const path of dirs()) execFileSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', path], { stdio: 'pipe' });
    rmSync(dir, { recursive: true, force: true });
  });
  const env = { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir };
  const child = spawn(process.execPath, ['tools/check.mjs'], { cwd: ROOT, stdio: 'pipe', env });
  return { child, dirs };
}

test('tools QA2: SIGTERM stops check, kills its suite and removes the temp worktree (D2-10)', async t => {
  const { child, dirs } = nestedCheck(t);
  let tempDir = null;
  try {
    // Wait until the nested check's temporary worktree is registered (its suite is running by then).
    const deadline = Date.now() + 120000;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = dirs()[0];
      if (!tempDir) await new Promise(r => setTimeout(r, 250));
    }
    assert.ok(tempDir, 'check registered its temp worktree');
    child.kill('SIGTERM');
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 60000);
      child.on('exit', c => { clearTimeout(timer); res(c); });
    });
    assert.notEqual(code, 'timeout', 'check exits promptly after SIGTERM');
    assert.notEqual(code, 0, 'a terminated check does not report success');
    const leftover = dirs();
    assert.deepEqual(leftover, [], `no new temp worktree is left registered (got ${leftover.join(', ')})`);
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL');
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
      if (!tempDir) await new Promise(r => setTimeout(r, 250));
    }
    assert.ok(tempDir, 'check registered its temp worktree');
    // Simulate `| head`: the reader goes away while the suite is printing.
    child.stdout.destroy();
    child.stderr.destroy();
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 60000);
      child.on('exit', c => { clearTimeout(timer); res(c); });
    });
    assert.notEqual(code, 'timeout', 'check exits promptly after its pipe closes');
    assert.notEqual(code, 0, 'a pipe-closed check does not report success');
    const leftover = dirs();
    assert.deepEqual(leftover, [], `no new temp worktree is left registered (got ${leftover.join(', ')})`);
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL');
  }
});
