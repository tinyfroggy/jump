// Git's own records of the temporary worktrees tools/check.mjs makes (`<common git dir>/worktrees/
// <name>/`), for the cases git cannot clean up itself.
//
// A `git worktree add` killed while it is still initializing leaves an admin entry that is locked
// ("initializing") with an empty `commondir`. `git worktree remove` and `unlock` then fail, `prune`
// skips the locked entry, and every later `git worktree` command in the repository exits 128
// ("failed to read .../commondir") until the entry is deleted by hand (R-ART-26). The entry is our
// own temporary worktree's, so cleanup deletes it directly once git has failed to.
//
// Paths are compared the way the platform does (R-DEVX-33): on Windows git writes `gitdir` with
// forward slashes while Node's temp paths use backslashes, and case does not matter.
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const pathsOf = platform => (platform === 'win32' ? path.win32 : path.posix);

export function samePath(a, b, platform = process.platform) {
  const p = pathsOf(platform);
  const norm = s => { const r = p.resolve(String(s)); return platform === 'win32' ? r.toLowerCase() : r; };
  return norm(a) === norm(b);
}

// The checkout an admin entry belongs to, from its `gitdir` file (`<checkout>/.git`).
export function entryCheckout(admin, name, gitdir, platform = process.platform) {
  const p = pathsOf(platform);
  return p.dirname(p.isAbsolute(gitdir) ? gitdir : p.resolve(admin, name, gitdir));
}

// [{ name, checkout }] for every readable entry under `admin` (`<common git dir>/worktrees`).
export function adminEntries(admin, {
  readdir = readdirSync,
  readFile = readFileSync,
  platform = process.platform,
} = {}) {
  let names;
  try { names = readdir(admin); } catch { return []; }
  const out = [];
  for (const name of [...names].sort()) {
    let gitdir;
    try { gitdir = String(readFile(pathsOf(platform).join(admin, name, 'gitdir'), 'utf8')).trim(); }
    catch { continue; } // removed by another check while we scanned it, or never written
    if (gitdir) out.push({ name, checkout: entryCheckout(admin, name, gitdir, platform) });
  }
  return out;
}

// Delete the admin entries of `checkout` (after git failed to remove it). Returns how many.
export function dropAdminEntries(admin, checkout, { remove = p => rmSync(p, { recursive: true, force: true }), ...opts } = {}) {
  let n = 0;
  for (const e of adminEntries(admin, opts)) {
    if (!samePath(e.checkout, checkout, opts.platform)) continue;
    try { remove(pathsOf(opts.platform || process.platform).join(admin, e.name)); n++; } catch { /* already gone */ }
  }
  return n;
}

// Entries an interrupted check left behind: named jump-check-*, checkout already deleted. Git
// prunes such entries unless they are locked, and the locked ones block every worktree command.
// A check still running has its checkout directory (made before `git worktree add`), so it is
// never touched.
export function staleCheckEntries(admin, { exists = existsSync, ...opts } = {}) {
  return adminEntries(admin, opts)
    .filter(e => /^jump-check-/.test(e.name) && /^jump-check-/.test(pathsOf(opts.platform || process.platform).basename(e.checkout)) && !exists(e.checkout));
}
