// Locate and remove only the temporary worktrees a nested tools/check.mjs created under a test's
// private TMPDIR. `git worktree list` scans every checkout registered in the shared common git
// dir and exits 128 when a concurrent check removes its own worktree mid-scan (R-DEVX-28);
// reading the admin dir's `gitdir` files directly lets vanished foreign entries be skipped.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

const sleepCell = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) { Atomics.wait(sleepCell, 0, 0, ms); }

export function listOwnWorktrees(dir, {
  root,
  git = execFileSync,
  readdir = readdirSync,
  readFile = readFileSync,
} = {}) {
  let admin;
  try {
    const common = git('git', ['-C', root, 'rev-parse', '--git-common-dir'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    admin = resolve(root, common, 'worktrees');
  } catch { return []; }
  let names;
  try { names = readdir(admin); } catch { return []; }
  const found = [];
  for (const name of [...names].sort()) {
    let gitdir;
    try { gitdir = String(readFile(join(admin, name, 'gitdir'), 'utf8')).trim(); }
    catch { continue; } // the entry was removed by another check while we scanned it
    if (!gitdir) continue;
    const path = dirname(isAbsolute(gitdir) ? gitdir : resolve(admin, name, gitdir));
    if (dirname(path) === dir) found.push(path);
  }
  return found;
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
  for (let attempt = 0; attempt < 3; attempt++) {
    if (run(['worktree', 'prune', '--expire', 'now'])) return true;
    if (attempt < 2) sleep(25 * (attempt + 1));
  }
  return false;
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
