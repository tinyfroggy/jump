// Locate and remove only the temporary worktrees a nested tools/check.mjs created under a test's
// private TMPDIR. `git worktree list` scans every checkout registered in the shared common git
// dir and exits 128 when a concurrent check removes its own worktree mid-scan (R-DEVX-28);
// reading the admin dir's `gitdir` files directly lets vanished foreign entries be skipped.
// Paths compare the platform's way (R-DEVX-33), and an entry git cannot remove (a check killed
// while `git worktree add` was initializing: locked, empty commondir) is deleted directly, so it
// cannot break every later worktree command (R-ART-26). See tools/worktree-admin.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { posix, resolve, win32 } from 'node:path';
import { adminEntries, dropAdminEntries, samePath } from '../../tools/worktree-admin.mjs';

function adminDir(root, git = execFileSync) {
  const common = git('git', ['-C', root, 'rev-parse', '--git-common-dir'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  return resolve(root, common, 'worktrees');
}

const sleepCell = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) { Atomics.wait(sleepCell, 0, 0, ms); }

export function listOwnWorktrees(dir, {
  root,
  git = execFileSync,
  readdir = readdirSync,
  readFile = readFileSync,
  platform = process.platform,
  admin = null,
} = {}) {
  if (admin == null) {
    try { admin = adminDir(root, git); } catch { return []; }
  }
  const parent = (platform === 'win32' ? win32 : posix).dirname;
  return adminEntries(admin, { readdir, readFile, platform })
    .map(e => e.checkout)
    .filter(path => samePath(parent(path), dir, platform));
}

export function removeWorktree(path, root, {
  run = args => {
    try { execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' }); return true; }
    catch { return false; }
  },
  sleep = sleepSync,
} = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (run(['worktree', 'remove', '--force', '--force', path])) return true;
    run(['worktree', 'unlock', path]);
    if (run(['worktree', 'remove', '--force', '--force', path])) return true;
    if (attempt < 2) sleep(25 * (attempt + 1));
  }
  rmSync(path, { recursive: true, force: true });
  let admin = null;
  try { admin = adminDir(root); } catch { /* no admin dir to repair */ }
  if (admin) { try { dropAdminEntries(admin, path); } catch { /* checked below */ } }
  for (let attempt = 0; attempt < 3; attempt++) {
    if (run(['worktree', 'prune', '--expire', 'now'])) break;
    if (attempt < 2) sleep(25 * (attempt + 1));
  }
  // Removed only when git no longer records it (prune exits 0 even when it skipped a locked one).
  return !admin || !adminEntries(admin).some(e => samePath(e.checkout, path));
}

export function removeOwnWorktrees(dir, root, {
  list = listOwnWorktrees,
  remove = removeWorktree,
  ...opts
} = {}) {
  try {
    let paths = [];
    try { paths = list(dir, { root, ...opts }); } catch { /* still remove our temp dir below */ }
    for (const path of paths) {
      try { remove(path, root, opts); } catch { /* keep removing the rest */ }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
