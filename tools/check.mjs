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
//   4. the foes plan is what the deterministic planner produces from the maps
//   5. room ids: no room this branch adds is on main or added by an older open PR
//   6. no generated or personal files (AGENTS.md rule 7)
// and warns when the branch is behind main. Exit 0 only when all pass. See AGENTS.md › Workflow.
//
// A bad --at sha or a missing origin/main is a named FAIL step, never a stack trace, and the
// remaining steps and summary still print. Ctrl-C / SIGTERM stops the running suite (its whole
// process group) and removes the temporary worktree, so an interrupted check orphans nothing;
// the same holds when the output pipe closes early (EPIPE, e.g. `npm run check | head`).
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { personalInCommit } from './works/personal.mjs';
import { childEnv } from './git-env.mjs';
import { dropAdminEntries, staleCheckEntries } from './worktree-admin.mjs';

// Steps run without the hook's GIT_DIR & co, so a test's fixture repository never acts on
// the repository being pushed (tools/git-env.mjs).
const CHILD_ENV = childEnv(process.env);

const opt = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
// Local git calls are fast; a finite timeout keeps a wedged repository from hanging forever.
// The optional origin/main fetch gets a shorter bound (R-DEVX-13): an unreachable origin must
// not block the check, it warns and continues with the last fetched origin/main.
const GIT_TIMEOUT_MS = 30000;
// `git worktree add` checks out the whole tree; under heavy parallel load that took ~30 s
// (R-DEVX-24), so it gets a wider finite bound and runs as an interruptible child (below).
const WORKTREE_TIMEOUT_MS = 180000;
const FETCH_TIMEOUT_MS = 15000;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL' }).trim();
// Worktree add/remove can be slow under load and operate on a directory we may have to remove
// right after interrupting them; keep them on their own wider bound.
const gitWorktree = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: WORKTREE_TIMEOUT_MS, killSignal: 'SIGKILL' }).trim();
// Run `git worktree add` as an interruptible child (its own process group): a signal or a closed
// output pipe during the checkout can kill git at once instead of waiting for the synchronous
// checkout to finish, and a timeout can never leave the checkout running. Cleanup removes the
// locked "initializing" admin dir a killed add leaves behind.
let activeWorktreeAdd = null;
function killProc(p, sig = 'SIGKILL') {
  if (!p || p.exitCode !== null || p.pid == null) return;
  try { process.kill(-p.pid, sig); } catch { try { p.kill(sig); } catch { /* already gone */ } }
}
function addWorktree(dir, sha) {
  return new Promise((resolve, reject) => {
    let c;
    try {
      c = spawn('git', ['worktree', 'add', '-q', '--detach', dir, sha], { detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    } catch (e) { reject(e); return; }
    activeWorktreeAdd = c;
    let err = '', settled = false;
    const finish = (ok, why) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (activeWorktreeAdd === c) activeWorktreeAdd = null;
      if (ok) resolve();
      else reject(new Error(why || err.trim().split('\n')[0] || 'git worktree add failed'));
    };
    const timer = setTimeout(() => {
      killProc(c, 'SIGKILL');
      finish(false, `git worktree add timed out after ${WORKTREE_TIMEOUT_MS / 1000} s`);
    }, WORKTREE_TIMEOUT_MS);
    c.stdout.resume();
    c.stderr.on('data', d => err += d);
    c.on('error', e => finish(false, e.message));
    c.on('close', code => finish(code === 0, `git worktree add exited ${code}`));
  });
}
// The PR probe runs as a killable child (R-ART-27): a synchronous probe left a signal waiting
// until gh returned (up to 30 s), and with no handler yet the default exit left the temp dir.
let activeGh = null;
function ghPrView(pr) {
  return new Promise(done => {
    let c;
    try { c = spawn('gh', ['pr', 'view', pr, '--json', 'number'], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch { done({ ok: false, text: '' }); return; }
    activeGh = c;
    let text = '', settled = false;
    const finish = ok => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (activeGh === c) activeGh = null;
      done({ ok, text });
    };
    const timer = setTimeout(() => { killProc(c, 'SIGKILL'); finish(false); }, 30000);
    c.stdout.on('data', d => { text += d; });
    c.stderr.on('data', d => { text += d; });
    c.on('error', () => finish(false));
    c.on('close', code => finish(code === 0));
  });
}
// A bounded origin/main fetch (R-DEVX-13). Run git in its own process group so a timeout kills
// the network helper too (git remote helpers otherwise survive a kill of their parent).
let activeFetchGroup = null;
function killFetchGroup() {
  const pid = activeFetchGroup;
  activeFetchGroup = null;
  if (pid == null) return;
  try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
}
function fetchMain(onAbort = () => {}) {
  return new Promise(resolve => {
    let child;
    try {
      child = spawn('git', ['fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main'], { detached: true, stdio: 'ignore', env: CHILD_ENV });
    } catch { resolve({ ok: false, timedOut: false }); return; }
    activeFetchGroup = child.pid ?? null;
    let settled = false;
    let timer;
    const onSignal = sig => { killFetchGroup(); try { onAbort(); } catch { /* best effort */ } process.exit(sig === 'SIGINT' ? 130 : 143); };
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.removeListener('SIGINT', onSignal);
      process.removeListener('SIGTERM', onSignal);
      if (activeFetchGroup === child.pid) activeFetchGroup = null;
      resolve(result);
    };
    timer = setTimeout(() => { killFetchGroup(); finish({ ok: false, timedOut: true }); }, FETCH_TIMEOUT_MS);
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);
    child.on('error', () => finish({ ok: false, timedOut: false }));
    child.on('close', code => finish({ ok: code === 0, timedOut: false }));
  });
}

async function main() {
  // --flag=value reaches the spaced form (D5-14): expand the valued flags
  // before parsing, so `--at=...` / `--pr=...` are validated, never ignored.
  for (let i = process.argv.length - 1; i >= 2; i--) {
    const a = process.argv[i], eq = a.indexOf('=');
    if (eq > 0 && ['--at', '--branch', '--pr'].includes(a.slice(0, eq))) process.argv.splice(i, 1, a.slice(0, eq), a.slice(eq + 1));
  }
  // A closed output pipe (EPIPE) is an interruption like SIGTERM, not a crash: without a
  // handler, the stream 'error' event kills the process before the finally below can
  // remove the temporary worktree, orphaning its registration (D3-12). Handle it from
  // the first line, through the cleanup hooks assigned once they exist.
  let cleanupWorktree = () => {}, killRunningChild = () => {}, piping = false;
  const onPipeError = () => {
    if (piping) return;
    piping = true;
    try { killProc(activeGh, 'SIGKILL'); } catch { /* already gone */ }
    try { killFetchGroup(); } catch { /* already gone */ }
    try { killRunningChild(); } catch { /* already gone */ }
    try { cleanupWorktree(); } catch { /* already gone */ }
    process.exit(1);
  };
  process.stdout.on('error', onPipeError);
  process.stderr.on('error', onPipeError);
  let root;
  try { root = git('rev-parse', '--show-toplevel'); }
  catch { console.log('FAIL  check repository - not inside a git repository'); console.log('check: FAILED (check repository)'); process.exit(1); }
  // Where git keeps its worktree records, for the cleanup git itself cannot do (R-ART-26).
  let worktreeAdmin = null;
  try { worktreeAdmin = resolve(process.cwd(), git('rev-parse', '--git-common-dir'), 'worktrees'); } catch { /* no cleanup fallback */ }
  // Unknown flags and stray positionals are a named usage error at once —
  // a typo'd --ta used to check HEAD and could report green (D6-3). Kept in
  // check's FAIL style; exit 2 is the usage-error code (tools/pack-windows.mjs).
  {
    const valued = new Set(['--at', '--branch', '--pr']);
    const seen = new Set();
    for (let i = 2; i < process.argv.length; i++) {
      const a = process.argv[i];
      if (valued.has(a)) {
        // A repeated valued flag used to be silently dropped (first wins via
        // indexOf), so `--at good --at other` checked a commit never named
        // last (D7-3).
        if (seen.has(a)) {
          console.log(`FAIL  check commit - ${a} given more than once`);
          console.log('check: FAILED (check commit)');
          process.exit(2);
        }
        seen.add(a);
        i++; continue;
      }
      console.log(`FAIL  check commit - unknown option "${a}"`);
      console.log('check: FAILED (check commit)');
      process.exit(2);
    }
  }
  // A valued flag with no value (trailing, or followed by another flag) is a
  // usage error named at once — never silently "the next flag, or HEAD" (D4-11).
  for (const flag of ['--at', '--branch', '--pr']) {
    const i = process.argv.indexOf(flag);
    // Any dash-leading value counts as no value (D5-3): `-h` used to slip
    // through, rev-parse echoed it back as a fake sha, and the suite then
    // "passed" vacuously in an empty temp dir before dying with a stack.
    if (i > 0 && (process.argv[i + 1] === undefined || process.argv[i + 1] === '' || process.argv[i + 1].startsWith('-'))) {
      console.log(`FAIL  check commit - ${flag} needs a value`);
      console.log('check: FAILED (check commit)');
      process.exit(1);
    }
  }
  // --pr is validated up front (D5-15): a bad shape used to burn the whole
  // suite (~50 s) before the room-ids step named it. Digits only — Number()
  // coercion (`1e3` is PR #1000) is a usage error here and in room-ids.
  const prArg = opt('--pr');
  if (prArg !== undefined && (!/^\d+$/.test(prArg) || !Number.isSafeInteger(+prArg) || +prArg < 1)) {
    console.log(`FAIL  check commit - --pr needs a positive whole number (got "${prArg}")`);
    console.log('check: FAILED (check commit)');
    process.exit(1);
  }
  const at = opt('--at') || 'HEAD';
  let sha;
  try { sha = git('rev-parse', '--verify', '-q', '--end-of-options', `${at}^{commit}`); }
  catch {
    console.log(`FAIL  check commit - cannot resolve "${at}" to a commit`);
    console.log('check: FAILED (check commit)');
    process.exit(1);
  }
  let branch = opt('--branch');
  if (branch == null) { try { branch = git('branch', '--show-current'); } catch { branch = ''; } }
  const pr = opt('--pr');
  const results = [];
  const step = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`); };

  console.log(`check: ${sha.slice(0, 10)}${branch ? ` (${branch})` : ''}${pr ? `, PR #${pr}` : ''}`);
  // Validate the temporary directory (and create the worktree path) before any network call
  // (R-DEVX-13): a bad TMPDIR used to wait through the bounded or unbounded fetch first.
  let dir, dirReal;
  try { dir = mkdtempSync(join(tmpdir(), 'jump-check-')); dirReal = realpathSync(dir); }
  catch (e) {
    console.log(`FAIL  check temporary directory - cannot create one in ${tmpdir()} (${String(e.message || e).split('\n')[0]})`);
    console.log('check: FAILED (check temporary directory)');
    process.exit(1);
  }
  // R-ART-22: from here on every early exit (PR not open, a signal during the fetch, a broken
  // output pipe) removes the still-empty temporary directory; the worktree cleanup below
  // replaces this once the worktree is being created.
  cleanupWorktree = () => rmSync(dir, { recursive: true, force: true });
  // R-ART-27: a signal from here until the main handler below (during the PR probe or the fetch)
  // stops what is running and removes the temporary directory.
  const onEarlySignal = sig => {
    try { killProc(activeGh, 'SIGKILL'); } catch { /* already gone */ }
    try { killFetchGroup(); } catch { /* already gone */ }
    try { cleanupWorktree(); } catch { /* best effort */ }
    process.exit(sig === 'SIGINT' ? 130 : 143);
  };
  process.on('SIGINT', onEarlySignal);
  process.on('SIGTERM', onEarlySignal);
  // A syntactically valid PR that gh can positively say does not exist is
  // named here, before the suite (D5-15). Any other gh failure (missing,
  // logged out, offline) falls through: the room-ids step names it later.
  if (pr) {
    const probe = await ghPrView(pr);
    if (!probe.ok && /could not resolve|not found|not open|no pull/i.test(probe.text)) {
      console.log(`FAIL  check commit - PR #${pr} is not open`);
      console.log('check: FAILED (check commit)');
      cleanupWorktree();
      process.exit(1);
    }
  }
  // The optional origin/main fetch is bounded (R-DEVX-13). On timeout or any other failure it
  // warns and continues with the last fetched origin/main (see DEVELOPMENT.md › Test); a missing
  // origin/main is then named by the personal-files step instead of hanging the check.
  // R-ART-22: a signal during the fetch removes the still-empty temporary directory too.
  const fetched = await fetchMain(() => cleanupWorktree());
  if (!fetched.ok) console.log(`check: could not fetch main${fetched.timedOut ? ` within ${FETCH_TIMEOUT_MS / 1000} s` : ''}, using the last one fetched`);
  let child = null;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    // A worktree interrupted during `git worktree add` is locked ("initializing"); git refuses
    // it with a single --force and `prune` also skips locked entries. Double --force unlocks and
    // removes it; if that still fails, unlock, delete the checkout and prune expire-now.
    const remove = () => gitWorktree('worktree', 'remove', '--force', '--force', dir);
    try { remove(); return; } catch { /* locked or already gone */ }
    try { gitWorktree('worktree', 'unlock', dir); } catch { /* already unlocked or gone */ }
    try { remove(); return; } catch { /* fall back to deleting the checkout and pruning */ }
    rmSync(dir, { recursive: true, force: true });
    // R-ART-26: an add killed while initializing leaves a locked entry with an empty commondir
    // that remove/unlock/prune cannot clear and that breaks every later worktree command: it is
    // ours, so delete it directly.
    if (worktreeAdmin) {
      try { dropAdminEntries(worktreeAdmin, dir); dropAdminEntries(worktreeAdmin, dirReal); } catch { /* best effort */ }
    }
    try { gitWorktree('worktree', 'prune', '--expire', 'now'); } catch { /* already gone */ }
  };
  const killChild = () => {
    killProc(activeWorktreeAdd, 'SIGKILL');
    if (!child || child.exitCode !== null || child.pid == null) return;
    try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch { /* already gone */ } }
  };
  cleanupWorktree = cleanup;
  killRunningChild = killChild;
  // An entry an earlier interrupted check left locked would make `git worktree add` fail too.
  if (worktreeAdmin) {
    for (const e of staleCheckEntries(worktreeAdmin)) {
      try { rmSync(join(worktreeAdmin, e.name), { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }
  let signalled = null;
  const onSignal = sig => {
    if (signalled) return;
    signalled = sig;
    killChild();
    cleanup();
    process.exit(sig === 'SIGINT' ? 130 : 143);
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  process.removeListener('SIGINT', onEarlySignal);
  process.removeListener('SIGTERM', onEarlySignal);

  // Children run detached (their own process group) and tracked, so a signal can take the
  // whole tree — the test runner's own children included — down with this process.
  // tee: capture the output like quiet, but also forward it live, so a closed output pipe
  // (EPIPE) is noticed at once, exactly as with the inherited stream (D3-12).
  const run = (args, quiet, cwd = dir, tee = false) => new Promise(done => {
    const c = spawn(process.execPath, args, { cwd, detached: true, stdio: quiet ? 'pipe' : 'inherit', env: CHILD_ENV });
    child = c;
    let stdout = '', stderr = '';
    if (quiet) {
      c.stdout.on('data', d => { stdout += d; if (tee) process.stdout.write(d); });
      c.stderr.on('data', d => { stderr += d; if (tee) process.stderr.write(d); });
    }
    c.on('error', () => { if (child === c) child = null; done({ status: 1, stdout, stderr }); });
    c.on('close', code => { if (child === c) child = null; done({ status: code ?? 1, stdout, stderr }); });
  });

  try {
    await addWorktree(dir, sha);
    const major = Number(process.versions.node.split('.')[0]);
    step('Node 22 or newer', major >= 22, `node ${process.versions.node}`);

    const t0 = Date.now();
    // Custom reporter (tools/test-reporter.mjs): same quiet stream, plus the slowest per-file
    // durations and failure details, so a slowdown is visible in the one gate everyone runs.
    // Its output is teed live and kept, so the skipped count it prints (V6-tests-2) can go on
    // this step too: a pass that skipped the browser tests must say so, not hide behind "all
    // passed". Skipping never fails the step — whether a browser is required is the owner's call.
    const tests = await run(['--test', '--test-reporter=' + join(dir, 'tools/test-reporter.mjs'), 'tests/**/*.test.mjs'], true, dir, true);
    let skipDetail = '';
    const skipBrowser = /^skipped tests: (\d+) need a browser \(set PLAYWRIGHT_CORE to run them\)(?:; (\d+) skipped for other reasons)?$/m.exec(tests.stdout);
    const skipOther = /^skipped tests: (\d+) skipped for other reasons$/m.exec(tests.stdout);
    if (skipBrowser) {
      skipDetail += ` - ${skipBrowser[1]} skipped: no browser (set PLAYWRIGHT_CORE to run them)`;
      if (skipBrowser[2]) skipDetail += ` - ${skipBrowser[2]} skipped for other reasons`;
    } else if (skipOther) skipDetail += ` - ${skipOther[1]} skipped for other reasons`;
    step('test suite', tests.status === 0, `${Math.round((Date.now() - t0) / 1000)} s${skipDetail}`);

    const door = await run(['tools/works/door-audit.mjs'], true);
    if (door.status !== 0) process.stdout.write(door.stdout + door.stderr);
    step('door audit', door.status === 0);

    // The committed foes plan must be what the deterministic planner produces from the
    // committed maps (D3-8): --check writes nothing and fails by name on drift.
    const foes = await run(['tools/works/foes-plan.mjs', '--check'], true);
    if (foes.status !== 0) process.stdout.write(foes.stdout + foes.stderr);
    step('foes plan up to date', foes.status === 0);

    // The author gate in strict mode: quality warnings (unsealed boss gates, boxed
    // foes, over-cap health, deep-door pockets…) fail here in plain words, for
    // shipped, main-map and separate-map rooms alike. Saves and boot only warn.
    const authorStrict = await run(['tools/works/author-works.mjs', '--check', '--strict'], true);
    if (authorStrict.status !== 0) process.stdout.write(authorStrict.stdout + authorStrict.stderr);
    step('author gate (strict)', authorStrict.status === 0);

    // Room ids run from the real repository (they fetch open PRs into it), but the
    // script itself is the tested commit's copy: an uncommitted weakening of the
    // working-tree room-ids.mjs must not green-light a push (D4-2).
    // An empty branch (detached HEAD) is omitted, not passed as `--branch ''`:
    // room-ids rightly refuses an empty flag value (D5-15 follow-up).
    const ids = await run([join(dir, 'tools/works/room-ids.mjs'), ...(pr ? ['--pr', pr] : ['--head', sha, ...(branch ? ['--branch', branch] : [])])], true, root);
    process.stdout.write((ids.stdout + ids.stderr).split('\n').filter(Boolean).map(l => `      ${l}\n`).join(''));
    step('room ids', ids.status === 0);

    // Generated or personal files (tools/works/personal.mjs): a missing origin/main fails
    // this step by name and the summary below still prints.
    const files = personalInCommit(root, sha);
    if (files.error) step('no generated or personal files', false, files.error);
    else {
      if (files.bad.length) console.log(`      generated or personal files added: ${files.bad.join(', ')}`);
      if (files.personal.length) console.log(files.personal.map(l => `      personal path: ${l}`).join('\n') + '\n      use relative paths, ~/ or /path/to/');
      step('no generated or personal files', files.ok);
    }

    let behind = false;
    try {
      git('rev-parse', '-q', '--verify', 'origin/main');
      try { git('merge-base', '--is-ancestor', 'origin/main', sha); } catch { behind = true; }
    } catch { /* no origin/main fetched: the files step above already said so */ }
    if (behind) console.log('note  behind main: rebase before asking for review (git fetch origin && git rebase origin/main)');
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    cleanup();
  }

  const failed = results.filter(r => !r.ok);
  console.log(failed.length ? `check: FAILED (${failed.map(r => r.name).join(', ')})` : 'check: all passed');
  process.exit(failed.length ? 1 : 0);
}

const isMain = (() => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) await main();
