// Merge one pull request safely, with every check run here on this computer (no CI minutes):
//
//   node tools/merge-pr.mjs <n>              check PR #n on top of the latest main, then merge it
//   node tools/merge-pr.mjs <n> --dry-run    everything except posting the result and merging
//   node tools/merge-pr.mjs <n> --reviewed   also for a PR from a fork, after you read its code
//
// Only the owner (or the owner's agent, when the owner says so) runs it. In order:
//   1. The PR is open, targets main, is not a draft and has no conflicts. A contributor's PR is approved.
//   2. It contains the latest main. If not, `gh pr update-branch` merges main into it (no force-push).
//   3. `node tools/check.mjs` tests exactly that commit: tests, door audit, room ids, no generated files.
//   4. The result is posted on the commit as the `local-check` status, which GitHub requires before a merge.
//   5. If main moved meanwhile, it starts again from step 2. Otherwise it merges exactly the tested commit.
//   6. It checks that the new main is exactly what was tested (if not, it runs the checks on main).
// The owner's own PR merges with `--admin` (it needs no approval), contributors' PRs without it. See AGENTS.md.
import { execFileSync, spawnSync } from 'node:child_process';

// One plain named line when gh/git fails (a PR that does not exist, no gh on PATH, no
// network label from GitHub itself), never an execFileSync stack trace (D3-11).
const plain = e => {
  const s = e && e.stderr ? String(e.stderr).trim() : String((e && e.message) || e);
  const l = s.split('\n').filter(x => x.trim() && !/^\s+at\s/.test(x) && !/^Command failed:/.test(x));
  return l[0] || 'internal error';
};
const guardFail = e => { console.error(`merge-pr: ${plain(e)}`); process.exit(1); };
process.on('uncaughtException', guardFail);
process.on('unhandledRejection', guardFail);

const n = process.argv[2];
const dry = process.argv.includes('--dry-run');
const reviewed = process.argv.includes('--reviewed');
// PR 0 slipped past the digits test into a gh call (D7-3): a PR number is a
// positive safe integer, validated here like check/room-ids validate --pr.
if (!/^\d+$/.test(n ?? '') || !Number.isSafeInteger(Number(n)) || Number(n) < 1) { console.error('usage: node tools/merge-pr.mjs <pr-number> [--dry-run] [--reviewed]'); process.exit(2); }
// Anything past the PR number that is not a known flag is named before any
// gh work — a typo'd --dryrun used to merge for real (D6-3 sibling).
const seenFlags = new Set();
for (const a of process.argv.slice(3)) {
  if (a === '--dry-run' || a === '--reviewed') {
    if (seenFlags.has(a)) {
      console.error(`merge-pr: ${a} given more than once (usage: node tools/merge-pr.mjs <pr-number> [--dry-run] [--reviewed])`);
      process.exit(2);
    }
    seenFlags.add(a);
    continue;
  }
  console.error(`merge-pr: unknown option "${a}" (usage: node tools/merge-pr.mjs <pr-number> [--dry-run] [--reviewed])`);
  process.exit(2);
}

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const git = (...a) => sh('git', a);
const gh = (...a) => sh('gh', a);
const stop = msg => { console.error(`merge-pr #${n}: ${msg}`); process.exit(1); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const repo = gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner');
const me = gh('api', 'user', '--jq', '.login');
const fields = 'state,baseRefName,isDraft,mergeable,headRefOid,headRefName,author,reviewDecision,isCrossRepository,title';
const view = () => JSON.parse(gh('pr', 'view', n, '--json', fields));
const fetchMain = () => git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main');
const contains = (sha, ref) => { try { git('merge-base', '--is-ancestor', ref, sha); return true; } catch { return false; } };

async function ready() { // the PR, once GitHub knows whether it conflicts
  for (let i = 0; i < 20; i++) {
    const pr = view();
    if (pr.mergeable !== 'UNKNOWN' || pr.state !== 'OPEN') return pr;
    await wait(3000);
  }
  stop('GitHub has not worked out whether it conflicts; try again in a minute');
}

let pr = await ready();
console.log(`merge-pr #${n}: "${pr.title}" by ${pr.author.login} (${pr.headRefName})`);
if (pr.state !== 'OPEN') stop(`it is ${pr.state}, not open`);
if (pr.baseRefName !== 'main') stop(`it targets ${pr.baseRefName}; merge that PR first, then this one moves onto main`);
if (pr.isDraft) stop('it is a draft');
if (pr.mergeable === 'CONFLICTING') stop('it conflicts with main; its branch must be updated first (AGENTS.md › Editor data for the data files)');
if (pr.isCrossRepository && !reviewed) stop('it comes from a fork, so its code would run on this computer: read the diff, then add --reviewed');
const own = pr.author.login === me;
if (!own && pr.reviewDecision !== 'APPROVED') stop(`it needs an approving review first (review: ${pr.reviewDecision || 'none'})`);

for (let round = 1; round <= 5; round++) {
  fetchMain();
  git('fetch', '-q', 'origin', `+refs/pull/${n}/head:refs/merge-pr/${n}`);
  let sha = git('rev-parse', `refs/merge-pr/${n}`);
  if (!contains(sha, 'origin/main')) {
    if (dry) { console.log('merge-pr: behind main; a real run would update the branch first. Checking it as it is.'); }
    else {
      console.log('merge-pr: behind main, merging main into the branch (gh pr update-branch)');
      gh('pr', 'update-branch', n);
      for (let i = 0; i < 40 && view().headRefOid === sha; i++) await wait(3000);
      pr = await ready();
      if (pr.headRefOid === sha) stop('the branch did not update; try again');
      if (pr.mergeable === 'CONFLICTING') stop('it conflicts with main after the update');
      continue; // fetch the updated head and test that
    }
  }

  const check = spawnSync(process.execPath, ['tools/check.mjs', '--at', sha, '--pr', n], { stdio: 'inherit' });
  const ok = check.status === 0;
  if (!dry) gh('api', '-X', 'POST', `repos/${repo}/statuses/${sha}`, '-f', `state=${ok ? 'success' : 'failure'}`,
    '-f', 'context=local-check', '-f', `description=npm run check ${ok ? 'passed' : 'failed'} (tests, door audit, room ids, files)`);
  if (!ok) stop('the checks failed; nothing was merged');
  if (dry) { console.log('merge-pr: dry run, all checks passed; nothing was posted or merged'); process.exit(0); }

  fetchMain();
  if (!contains(sha, 'origin/main')) { console.log('merge-pr: main moved while checking, starting again'); continue; }
  if (view().headRefOid !== sha) stop('the branch changed while checking; run it again');

  const args = ['pr', 'merge', n, '--merge', '--match-head-commit', sha];
  if (own) args.push('--admin'); // the owner's own PR needs no approval (unchanged rule); contributors' PRs never get it
  gh(...args);
  console.log(`merge-pr: merged #${n} at ${sha.slice(0, 10)}`);

  fetchMain();
  if (git('rev-parse', 'origin/main^{tree}') === git('rev-parse', `${sha}^{tree}`)) {
    console.log('merge-pr: main is exactly the tested commit; main is green');
    try { git('update-ref', '-d', `refs/merge-pr/${n}`); } catch {}
    process.exit(0);
  }
  console.log('merge-pr: main differs from the tested commit, checking main');
  const main = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'origin/main'], { stdio: 'inherit' });
  if (main.status !== 0) stop('MAIN IS RED after this merge. Stop merging and fix it in a fix/ PR first.');
  process.exit(0);
}
stop('main kept moving; try again');
