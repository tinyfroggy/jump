// QA campaign 2 (D2-10): killing tools/check.mjs mid-run (SIGINT/SIGTERM, e.g. Ctrl-C or
// a timeout) must stop the spawned test suite and remove the temporary worktree, instead
// of orphaning both. Campaign 3 (D3-12): the same must hold when the output pipe closes
// early (EPIPE, e.g. `node tools/check.mjs | head`) instead of a signal arriving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { posixOnly } from '../support/platform.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const worktrees = () => execFileSync('git', ['-C', ROOT, 'worktree', 'list'], { encoding: 'utf8' });

const jumpCheckDirs = () => worktrees().split('\n').filter(l => l.includes('jump-check-')).map(l => l.trim().split(/\s+/)[0]);

test('tools QA2: SIGTERM stops check, kills its suite and removes the temp worktree (D2-10)', { skip: posixOnly('POSIX signals') }, async () => {
  // Baseline first: under `npm run check` this very test runs inside a jump-check worktree,
  // and that outer one is not ours to kill or remove.
  const baseline = new Set(jumpCheckDirs());
  const child = spawn(process.execPath, ['tools/check.mjs'], { cwd: ROOT, stdio: 'pipe' });
  let tempDir = null;
  try {
    // Wait until the nested check's temporary worktree is registered (its suite is running by then).
    const deadline = Date.now() + 60000;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = jumpCheckDirs().find(d => !baseline.has(d)) || null;
      if (!tempDir) await new Promise(r => setTimeout(r, 250));
    }
    assert.ok(tempDir, 'check registered its temp worktree');
    child.kill('SIGTERM');
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 30000);
      child.on('exit', c => { clearTimeout(timer); res(c); });
    });
    assert.notEqual(code, 'timeout', 'check exits promptly after SIGTERM');
    assert.notEqual(code, 0, 'a terminated check does not report success');
    const leftover = jumpCheckDirs().filter(d => !baseline.has(d));
    assert.deepEqual(leftover, [], `no new temp worktree is left registered (got ${leftover.join(', ')})`);
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL');
    // Clean up after a failing (pre-fix) run so the repo is not left with a stale worktree.
    if (tempDir) {
      try { execFileSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', tempDir], { stdio: 'pipe' }); }
      catch { rmSync(tempDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); try { execFileSync('git', ['-C', ROOT, 'worktree', 'prune'], { stdio: 'pipe' }); } catch { /* already gone */ } }
    }
  }
});

test('tools QA3: closing stdout (EPIPE) stops check and removes the temp worktree (D3-12)', { skip: posixOnly('POSIX pipes and process groups') }, async () => {
  const baseline = new Set(jumpCheckDirs());
  const child = spawn(process.execPath, ['tools/check.mjs'], { cwd: ROOT, stdio: 'pipe' });
  child.stdout.on('error', () => {});
  child.stderr.on('error', () => {});
  let tempDir = null;
  try {
    const deadline = Date.now() + 60000;
    while (!tempDir && Date.now() < deadline && child.exitCode === null) {
      tempDir = jumpCheckDirs().find(d => !baseline.has(d)) || null;
      if (!tempDir) await new Promise(r => setTimeout(r, 250));
    }
    assert.ok(tempDir, 'check registered its temp worktree');
    // Simulate `| head`: the reader goes away while the suite is printing.
    child.stdout.destroy();
    child.stderr.destroy();
    const code = await new Promise(res => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); res('timeout'); }, 30000);
      child.on('exit', c => { clearTimeout(timer); res(c); });
    });
    assert.notEqual(code, 'timeout', 'check exits promptly after its pipe closes');
    assert.notEqual(code, 0, 'a pipe-closed check does not report success');
    const leftover = jumpCheckDirs().filter(d => !baseline.has(d));
    assert.deepEqual(leftover, [], `no new temp worktree is left registered (got ${leftover.join(', ')})`);
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL');
    if (tempDir) {
      try { execFileSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', tempDir], { stdio: 'pipe' }); }
      catch { rmSync(tempDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); try { execFileSync('git', ['-C', ROOT, 'worktree', 'prune'], { stdio: 'pipe' }); } catch { /* already gone */ } }
    }
  }
});
