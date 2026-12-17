// Room ids are global: two branches that each add a room called A14 would both pass alone, then
// collide on main (in a shared list, the second A14 silently replaces the first). This finds that
// before merging. It compares the rooms each open PR adds, read from the game's own room list
// (js/works/rooms.js ROOM_ORDER, editor rooms included) at each branch, never from the text.
//
//   node tools/works/room-ids.mjs                        this branch (HEAD) against main and every open PR
//   node tools/works/room-ids.mjs --head <sha> --branch <name>   a commit of that branch (npm run check)
//   node tools/works/room-ids.mjs --pr 57                PR #57 (tools/merge-pr.mjs)
//
// Fails when a room this branch adds is already on main, or is added by an open PR with a lower
// number (the PR opened first keeps the id). Runs on your computer, through `npm run check`, the
// pre-push hook and tools/merge-pr.mjs. Needs git, tar and `gh` (logged in). Open PRs from forks
// are listed but their code is not run here (it is untrusted until the owner has read it).
// See AGENTS.md › Avoiding conflicts between branches.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { guardCli } from './cli.mjs';

guardCli('room-ids', join(dirname(fileURLToPath(import.meta.url)), '..', '..'));

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, ...opts }).trim();
const git = (...args) => run('git', args);
const fail = msg => { console.error(`room-ids: ${msg}`); process.exit(2); };

const opt = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
// --flag=value reaches the spaced form (D5-14), never silently the default.
for (let i = process.argv.length - 1; i >= 2; i--) {
  const a = process.argv[i], eq = a.indexOf('=');
  if (eq > 0 && ['--pr', '--head', '--branch'].includes(a.slice(0, eq))) process.argv.splice(i, 1, a.slice(0, eq), a.slice(eq + 1));
}
for (const flag of ['--pr', '--head', '--branch']) {
  const i = process.argv.indexOf(flag);
  if (i > 0 && (process.argv[i + 1] === undefined || process.argv[i + 1] === '' || process.argv[i + 1].startsWith('-'))) fail(`usage: ${flag} needs a value (room-ids.mjs [--pr <number> | --head <sha> --branch <name>])`);
}
// Unknown flags and stray positionals are a usage error, not a silent default run (D6-3).
{
  const valued = new Set(['--pr', '--head', '--branch']);
  const seen = new Set();
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (valued.has(a)) {
      if (seen.has(a)) fail(`usage: ${a} given more than once (room-ids.mjs [--pr <number> | --head <sha> --branch <name>])`);
      seen.add(a);
      i++; continue;
    }
    fail(`usage: unknown option "${a}" (room-ids.mjs [--pr <number> | --head <sha> --branch <name>])`);
  }
}
// Digits only (D5-15): Number('1e3') used to read as PR #1000.
const prRaw = opt('--pr');
const prNumber = prRaw == null ? null : (/^\d+$/.test(prRaw) && Number.isSafeInteger(+prRaw) && +prRaw > 0 ? +prRaw : NaN);
if (prNumber !== null && !(prNumber > 0)) fail('usage: room-ids.mjs [--pr <number> | --head <sha> --branch <name>]');

let open;
try {
  open = JSON.parse(run('gh', ['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title,baseRefName,headRefName,isCrossRepository']));
} catch (e) { fail(`cannot list open PRs with gh (${String(e.stderr || e.message).split('\n')[0]})`); }
const self = prNumber ? open.find(p => p.number === prNumber) : null;
if (prNumber && !self) fail(`PR #${prNumber} is not open`);

// Every commit we need: main, each open PR's head and its base branch.
git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main',
  ...open.map(p => `+refs/pull/${p.number}/head:refs/room-ids/pr/${p.number}`),
  ...[...new Set(open.map(p => p.baseRefName))].filter(b => b !== 'main').map(b => `+refs/heads/${b}:refs/remotes/origin/${b}`));

// The game's room list at a commit: extract js/ and import rooms.js in a separate node process.
const tmp = mkdtempSync(join(tmpdir(), 'room-ids-'));
const cache = new Map();
function roomsAt(ref) {
  const sha = git('rev-parse', `${ref}^{commit}`);
  if (cache.has(sha)) return cache.get(sha);
  const dir = join(tmp, sha);
  mkdirSync(dir);
  const tar = execFileSync('git', ['archive', '--format=tar', sha, 'js'], { maxBuffer: 1 << 30, windowsHide: true });
  execFileSync('tar', ['-x'], { cwd: dir, input: tar, windowsHide: true });
  const file = join(dir, 'js/works/rooms.js');
  let ids = [];
  if (existsSync(file)) {
    const code = `const m = await import(${JSON.stringify(pathToFileURL(file).href)}); console.log(JSON.stringify(m.ROOM_ORDER || []));`;
    ids = JSON.parse(run(process.execPath, ['--input-type=module', '-e', code], { cwd: dir }));
  }
  cache.set(sha, ids);
  return ids;
}
// The rooms a branch adds: in its head, not where it left its base branch.
function added(head, baseRef) {
  const base = git('merge-base', head, baseRef);
  const before = new Set(roomsAt(base));
  return roomsAt(head).filter(id => !before.has(id));
}

let problems = [];
try {
  const branch = self ? null : (opt('--branch') ?? git('branch', '--show-current'));
  const head = self ? `refs/room-ids/pr/${self.number}` : (opt('--head') || 'HEAD');
  const own = self || open.find(p => p.headRefName === branch && !p.isCrossRepository); // a stacked PR counts from its base
  const base = `origin/${own ? own.baseRefName : 'main'}`;
  const mine = added(head, base);
  const label = self ? `PR #${self.number}` : 'this branch';
  console.log(`room-ids: ${label} adds ${mine.length ? mine.join(', ') : 'no rooms'}`);
  if (mine.length) {
    // Already on main (another PR with this id merged since this branch started).
    const onMain = new Set(roomsAt('origin/main'));
    const hadAtStart = new Set(roomsAt(git('merge-base', head, 'origin/main')));
    for (const id of mine) if (onMain.has(id) && !hadAtStart.has(id)) problems.push(`${id} is already on main (another PR added it). Rename your room.`);
    // Added by another open PR. The PR opened first (lower number) keeps the id.
    for (const p of open) {
      if (self && p.number === self.number) continue;
      if (!self && p.headRefName === branch && !p.isCrossRepository) continue; // this branch's own PR
      if (p.isCrossRepository) { console.log(`room-ids: note: PR #${p.number} comes from a fork; its rooms are checked when it is merged.`); continue; }
      const theirs = added(`refs/room-ids/pr/${p.number}`, `origin/${p.baseRefName}`);
      const both = mine.filter(id => theirs.includes(id));
      if (!both.length) continue;
      const msg = `${both.join(', ')} also added by PR #${p.number} (${p.title})`;
      if (!self || p.number < self.number) problems.push(`${msg}. That PR was opened first and keeps the id: rename your room.`);
      else console.log(`room-ids: note: ${msg}, opened later; that PR must rename.`);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
  for (const p of open) { try { git('update-ref', '-d', `refs/room-ids/pr/${p.number}`); } catch {} }
}

if (problems.length) {
  for (const p of problems) console.error(`room-ids: ${p}`);
  process.exit(1);
}
console.log('room-ids: no clashes with main or open PRs');
