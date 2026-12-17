// R-ART-22: tools/check.mjs makes its jump-check-* temporary directory before the PR probe and the
// origin/main fetch. An early exit there (a PR that is not open, a signal during the fetch) used
// to leave that directory behind in the user's temp folder on every such run.
// Round 8 (R-ART-27): the same for a signal during the PR probe itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CHECK = join(ROOT, 'tools/check.mjs');
const leftovers = dir => readdirSync(dir).filter(n => n.startsWith('jump-check-'));
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
// A tiny repository whose origin is a local path, so the test never touches the network.
function tinyRepo(base) {
  const repo = join(base, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'topic');
  git(repo, 'config', 'user.email', 'test@example.invalid');
  git(repo, 'config', 'user.name', 'test');
  git(repo, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(repo, 'add', 'a.txt');
  git(repo, 'commit', '-q', '-m', 'a');
  const remote = join(base, 'remote.git');
  git(base, 'clone', '-q', '--bare', repo, remote);
  git(repo, 'remote', 'add', 'origin', remote);
  return { repo, remote };
}

test('R-ART-22: check --pr for a PR that is not open removes its temporary directory', { timeout: 120000 }, () => {
  const base = mkdtempSync(join(tmpdir(), 'jump-r22-pr-'));
  try {
    const tmp = join(base, 'tmp'); mkdirSync(tmp);
    const bin = join(base, 'bin'); mkdirSync(bin);
    // A stand-in gh that says the PR does not exist (as the real one does for a closed number).
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho "no pull requests found for 999999999" >&2\nexit 1\n');
    chmodSync(join(bin, 'gh'), 0o755);
    const r = spawnSync(process.execPath, [CHECK, '--pr', '999999999'], {
      cwd: ROOT, encoding: 'utf8', timeout: 90000,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
    });
    assert.equal(r.status, 1, `exits 1:\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /PR #999999999 is not open/);
    assert.deepEqual(leftovers(tmp), [], 'no jump-check-* directory is left behind');
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('R-ART-22: a signal during the origin/main fetch removes the temporary directory', { timeout: 120000 }, async () => {
  const base = mkdtempSync(join(tmpdir(), 'jump-r22-fetch-'));
  try {
    const { repo } = tinyRepo(base);
    const tmp = join(base, 'tmp'); mkdirSync(tmp);
    // The fetch reaches a stand-in upload-pack that marks itself and then hangs, so the check is
    // signalled while it waits for origin/main.
    const marker = join(base, 'fetching');
    const hang = join(base, 'hang-upload-pack');
    writeFileSync(hang, `#!/bin/sh\ntouch '${marker}'\nexec sleep 60\n`);
    chmodSync(hang, 0o755);
    git(repo, 'config', 'remote.origin.uploadpack', hang);
    const child = spawn(process.execPath, [CHECK], {
      cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp, GIT_TERMINAL_PROMPT: '0' },
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    const exited = new Promise(r => child.once('exit', (code, sig) => r({ code, sig })));
    const deadline = Date.now() + 60000;
    while (!existsSync(marker) && child.exitCode === null && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
    assert.ok(existsSync(marker), `the check reached the fetch:\n${out}`);
    assert.equal(leftovers(tmp).length, 1, 'the temporary directory exists while fetching');
    child.kill('SIGTERM');
    const { code } = await exited;
    assert.equal(code, 143, `the check exits 143 on SIGTERM:\n${out}`);
    assert.deepEqual(leftovers(tmp), [], 'no jump-check-* directory is left behind');
  } finally { rmSync(base, { recursive: true, force: true }); }
});

// R-ART-27 / R-DEVX-32 / R-GAMEPLAY-17: a signal while the PR probe (`gh pr view`) is still
// running exits at once, stops gh, and removes the temporary directory.
for (const [sig, want] of [['SIGTERM', 143], ['SIGINT', 130]]) {
  test(`R-ART-27: ${sig} during a slow gh pr view removes the temporary directory and stops gh`, { timeout: 120000 }, async () => {
    const base = mkdtempSync(join(tmpdir(), 'jump-r27-gh-'));
    try {
      const tmp = join(base, 'tmp'); mkdirSync(tmp);
      const bin = join(base, 'bin'); mkdirSync(bin);
      const marker = join(base, 'gh-started');
      writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho $$ > '${marker}.pid'\ntouch '${marker}'\nexec sleep 30\n`);
      chmodSync(join(bin, 'gh'), 0o755);
      const child = spawn(process.execPath, [CHECK, '--pr', '999999999'], {
        cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
      });
      let out = '';
      child.stdout.on('data', d => { out += d; });
      child.stderr.on('data', d => { out += d; });
      const exited = new Promise(r => child.once('exit', (code, signal) => r({ code, signal })));
      const deadline = Date.now() + 60000;
      while (!existsSync(marker) && child.exitCode === null && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
      assert.ok(existsSync(marker), `the check reached the PR probe:\n${out}`);
      assert.equal(leftovers(tmp).length, 1, 'the temporary directory exists during the probe');
      const t0 = Date.now();
      child.kill(sig);
      const { code } = await exited;
      assert.equal(code, want, `the check exits ${want} on ${sig}:\n${out}`);
      assert.ok(Date.now() - t0 < 15000, 'it does not wait for gh to finish');
      assert.deepEqual(leftovers(tmp), [], 'no jump-check-* directory is left behind');
      const pid = Number(readFileSync(`${marker}.pid`, 'utf8'));
      let alive = true;
      for (let k = 0; k < 100 && alive; k++) {
        try { process.kill(pid, 0); await new Promise(r => setTimeout(r, 50)); } catch { alive = false; }
      }
      if (alive) { try { process.kill(pid, 'SIGKILL'); } catch { /* raced */ } }
      assert.equal(alive, false, 'gh was stopped with the check');
    } finally { rmSync(base, { recursive: true, force: true }); }
  });
}
