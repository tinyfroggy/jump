// tools/check.mjs runs inside the pre-push hook, where git exports GIT_DIR (and friends) for the
// repository being pushed. Children inherited them, so a test's `git -C <tmp> init/config/commit`
// fixture acted on the real repository instead: it set core.bare, wrote a fixture user.name and
// user.email into the repo config, committed fixtures onto the pushing worktree's HEAD and left
// fixture branches and tags behind. check.mjs now starts every child without git's
// repository-locating variables, so each child finds its repository from its own folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { childEnv, GIT_REPO_VARS } from '../../tools/git-env.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clean = childEnv(process.env);
const git = (env, ...a) => spawnSync('git', a, { encoding: 'utf8', env });

test('childEnv drops the git repository variables and keeps everything else', () => {
  const env = { PATH: '/bin', HOME: '/h', GIT_DIR: '/x/.git', GIT_WORK_TREE: '/x', GIT_INDEX_FILE: '/x/.git/index', GIT_TERMINAL_PROMPT: '0', PLAYWRIGHT_CORE: '/pw' };
  const out = childEnv(env);
  for (const k of GIT_REPO_VARS) assert.ok(!(k in out), `${k} removed`);
  assert.deepEqual(out, { PATH: '/bin', HOME: '/h', GIT_TERMINAL_PROMPT: '0', PLAYWRIGHT_CORE: '/pw' });
  assert.equal(env.GIT_DIR, '/x/.git', 'the input is not changed');
});

test('a fixture repo made under a hook-style GIT_DIR stays out of the real repository', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'jump-gitenv-'));
  try {
    const real = join(tmp, 'real'), fixture = join(tmp, 'fixture');
    assert.equal(git(clean, 'init', '-q', '-b', 'main', real).status, 0);
    mkdirSync(fixture);
    const hookEnv = { ...clean, GIT_DIR: join(real, '.git') };
    // The mechanism: with the inherited variable, a fixture's config lands in the real repo
    // (and `init --bare` there marks the real repo bare).
    assert.equal(git(hookEnv, '-C', fixture, 'config', 'user.name', 'Fixture').status, 0);
    assert.match(readFileSync(join(real, '.git', 'config'), 'utf8'), /name = Fixture/, 'control: inherited GIT_DIR hits the real repo');
    git(hookEnv, '-C', fixture, 'init', '-q', '--bare');
    assert.match(readFileSync(join(real, '.git', 'config'), 'utf8'), /bare = true/, 'control: init --bare marks the real repo bare');
    assert.equal(git(clean, '-C', real, 'config', 'core.bare', 'false').status, 0);
    assert.equal(git(clean, '-C', real, 'config', '--unset', 'user.name').status, 0);
    // What check.mjs's children now get: the fixture repo is made where it was asked for.
    const env = childEnv(hookEnv);
    assert.equal(git(env, 'init', '-q', '-b', 'main', fixture).status, 0);
    assert.equal(git(env, '-C', fixture, 'config', 'user.name', 'Fixture').status, 0);
    assert.equal(git(env, 'init', '-q', '--bare', join(tmp, 'remote.git')).status, 0);
    assert.ok(existsSync(join(fixture, '.git')), 'the fixture has its own repository');
    const cfg = readFileSync(join(real, '.git', 'config'), 'utf8');
    assert.doesNotMatch(cfg, /bare = true/, 'the real repository is not made bare');
    assert.doesNotMatch(cfg, /Fixture/, 'the fixture identity is not written into the real repository');
  } finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

test('check.mjs starts its children with childEnv', () => {
  const src = readFileSync(join(ROOT, 'tools/check.mjs'), 'utf8');
  assert.match(src, /import \{ childEnv \} from '\.\/git-env\.mjs'/);
  const spawns = src.match(/spawn\(process\.execPath[^\n]*/g) || [];
  assert.ok(spawns.length > 0, 'check.mjs spawns its steps');
  for (const s of spawns) assert.match(s, /env: CHILD_ENV/, `child gets the cleaned env: ${s.trim()}`);
});
