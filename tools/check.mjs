// The one validation command for every branch, run on your own computer (free, no CI needed):
//
//   npm run check                       the last commit (HEAD) of this branch
//   node tools/check.mjs --at <sha>     another commit (the pre-push hook passes what it pushes)
//   node tools/check.mjs --pr <n>       PR #n's room ids (tools/merge-pr.mjs passes it)
//
// It tests a clean temporary copy of that commit, never your folder, so uncommitted editor work
// or stray files can neither break nor fake a result. It runs, in order:
//   1. Node 22 or newer
//   2. the whole test suite (npm test)
//   3. the door audit (every boss gate and shutter sealed while shut)
//   4. room ids: no room this branch adds is on main or added by an older open PR
//   5. no generated or personal files (AGENTS.md rule 7)
// and warns when the branch is behind main. Exit 0 only when all pass. See AGENTS.md › Workflow.
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const opt = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const root = git('rev-parse', '--show-toplevel');
const sha = git('rev-parse', `${opt('--at') || 'HEAD'}^{commit}`);
const branch = opt('--branch') ?? git('branch', '--show-current');
const pr = opt('--pr');
const results = [];
const step = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`); };

console.log(`check: ${sha.slice(0, 10)}${branch ? ` (${branch})` : ''}${pr ? `, PR #${pr}` : ''}`);
try { git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main'); } catch { console.log('check: could not fetch main, using the last one fetched'); }

const dir = mkdtempSync(join(tmpdir(), 'jump-check-'));
try {
  git('worktree', 'add', '-q', '--detach', dir, sha);
  const run = (args, quiet) => spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit' });

  const major = Number(process.versions.node.split('.')[0]);
  step('Node 22 or newer', major >= 22, `node ${process.versions.node}`);

  const t0 = Date.now();
  const tests = run(['--test', '--test-reporter=dot', 'tests/**/*.test.mjs']);
  step('test suite', tests.status === 0, `${Math.round((Date.now() - t0) / 1000)} s`);

  const door = run(['tools/works/door-audit.mjs'], true);
  if (door.status !== 0) process.stdout.write(door.stdout + door.stderr);
  step('door audit', door.status === 0);

  // Room ids run from the real repository (they fetch open PRs into it), on the tested commit.
  const ids = spawnSync(process.execPath, [join(root, 'tools/works/room-ids.mjs'), ...(pr ? ['--pr', pr] : ['--head', sha, '--branch', branch])],
    { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  process.stdout.write((ids.stdout + ids.stderr).split('\n').filter(Boolean).map(l => `      ${l}\n`).join(''));
  step('room ids', ids.status === 0);

  const base = git('merge-base', sha, 'origin/main');
  const added = git('diff', '--name-only', '--diff-filter=AR', base, sha).split('\n').filter(Boolean);
  const bad = added.filter(f => /^dist\/|\.(zip|mp4|webm|mov)$|custom-data\.shipped\.json$|^(BIT-TASKS|JUMP-CURRENT-STATE|MASTER-PLAN|M4)\.md$/.test(f));
  let personal = '';
  try { personal = git('grep', '-nIE', '/home/[a-z0-9_-]+/|C:\\\\Users\\\\[A-Za-z0-9_ -]+\\\\', sha, '--', ':!reports/'); } catch { /* no match */ }
  if (bad.length) console.log(`      generated or personal files added: ${bad.join(', ')}`);
  if (personal) console.log(personal.split('\n').map(l => `      personal path: ${l}`).join('\n') + '\n      use relative paths, ~/ or /path/to/');
  step('no generated or personal files', !bad.length && !personal);

  let behind = false;
  try { git('merge-base', '--is-ancestor', 'origin/main', sha); } catch { behind = true; }
  if (behind) console.log('note  behind main: rebase before asking for review (git fetch origin && git rebase origin/main)');
} finally {
  try { git('worktree', 'remove', '--force', dir); } catch { rmSync(dir, { recursive: true, force: true }); git('worktree', 'prune'); }
}

const failed = results.filter(r => !r.ok);
console.log(failed.length ? `check: FAILED (${failed.map(r => r.name).join(', ')})` : 'check: all passed');
process.exit(failed.length ? 1 : 0);
