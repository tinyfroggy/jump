// V6-tests-2: without PLAYWRIGHT_CORE the browser tests skip, and `node tools/check.mjs` used
// to print "ok test suite" and "all passed" without ever saying so. The reporter now counts
// skips (browser skips are the ones whose reason names PLAYWRIGHT_CORE) and check puts the
// count on its test-suite step. Skipping still does not fail check: whether a browser is
// required is the owner's call, not this test's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import reporter from '../../tools/test-reporter.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

async function runReporter(events) {
  async function* source() { yield* events; }
  let out = '';
  for await (const s of reporter(source())) out += s;
  return out;
}
const complete = (name, extra = {}) => ({ type: 'test:complete', data: { name, nesting: 0, file: '/x/sample.test.mjs', details: { duration_ms: 1 }, ...extra } });

test('V6-tests-2: the reporter counts browser skips and other skips, nested included', async () => {
  const out = await runReporter([
    complete('passes'),
    complete('browser skip by option', { skip: 'needs PLAYWRIGHT_CORE pointing at a playwright-core install' }),
    complete('browser skip by t.skip', { skip: 'PLAYWRIGHT_CORE not set' }),
    complete('nested browser skip', { nesting: 1, skip: 'needs PLAYWRIGHT_CORE nested' }),
    complete('other skip', { skip: 'only on Windows' }),
    complete('reasonless skip', { skip: true }),
  ]);
  assert.match(out, /skipped tests: 3 need a browser \(set PLAYWRIGHT_CORE to run them\); 2 skipped for other reasons/,
    `reporter names both counts:\n${out}`);
});

test('V6-tests-2: the reporter says nothing about skips when nothing skipped', async () => {
  const out = await runReporter([complete('passes')]);
  assert.doesNotMatch(out, /skipped tests/, `no skip line:\n${out}`);
});

test('V6-tests-2: the reporter counts skips from a real node --test run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-reporter-'));
  try {
    writeFileSync(join(dir, 'sample.test.mjs'), [
      "import test from 'node:test';",
      "import assert from 'node:assert/strict';",
      "test('passes', () => assert.equal(1, 1));",
      "test('browser skip', { skip: 'needs PLAYWRIGHT_CORE here' }, () => {});",
      "test('other skip', { skip: 'needs Windows' }, () => {});",
      '',
    ].join('\n'));
    // NODE_TEST_CONTEXT would make the nested runner skip its files as a recursive run.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, ['--test', `--test-reporter=${join(ROOT, 'tools/test-reporter.mjs')}`, join(dir, 'sample.test.mjs')],
      { cwd: dir, encoding: 'utf8', timeout: 60000, env });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    assert.equal(r.status, 0, `sample suite passes:\n${out}`);
    assert.match(out, /skipped tests: 1 need a browser \(set PLAYWRIGHT_CORE to run them\); 1 skipped for other reasons/,
      `real run is counted:\n${out}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A tiny repo whose only tests are the ones named, checked by the working tree's own
// check.mjs + reporter (copied in and committed, the way tools-qa4/tools-qa5 do it): the
// other check steps fail in the tiny repo, which is fine — this test reads the test-suite
// step line only.
function checkTinyRepo(t, testSource) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-check-skips-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, 'tools/works'), { recursive: true });
  mkdirSync(join(repo, 'tests'), { recursive: true });
  for (const f of ['tools/check.mjs', 'tools/git-env.mjs', 'tools/worktree-admin.mjs', 'tools/run-tests.mjs', 'tools/test-reporter.mjs', 'tools/works/personal.mjs']) {
    cpSync(join(ROOT, f), join(repo, f));
  }
  writeFileSync(join(repo, 'tools/works/room-ids.mjs'), '');
  writeFileSync(join(repo, 'tools/works/door-audit.mjs'), '');
  writeFileSync(join(repo, 'tests/tiny.test.mjs'), testSource);
  const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
  for (const args of [['init', '-q', '-b', 'main'], ['config', 'user.email', 'probe@example.invalid'], ['config', 'user.name', 'Probe']]) {
    assert.equal(git(...args).status, 0);
  }
  git('add', '-A');
  assert.equal(git('commit', '-qm', 'tiny').status, 0);
  const env = { ...process.env };
  delete env.PLAYWRIGHT_CORE;
  delete env.NODE_TEST_CONTEXT; // otherwise check's own suite is skipped as a recursive run
  const r = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'HEAD'], { cwd: repo, encoding: 'utf8', timeout: 120000, env });
  return `${r.stdout || ''}${r.stderr || ''}`;
}

test('V6-tests-2: check puts the skipped counts on its test-suite step, and still passes that step', t => {
  const out = checkTinyRepo(t, [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "test('passes', () => assert.equal(1, 1));",
    "test('browser skip 1', { skip: 'needs PLAYWRIGHT_CORE pointing at a playwright-core install' }, () => {});",
    "test('browser skip 2', t2 => t2.skip('PLAYWRIGHT_CORE not set'));",
    "test('other skip', { skip: 'only on Windows' }, () => {});",
    '',
  ].join('\n'));
  assert.match(out, /ok\s+test suite - \d+ s - 2 skipped: no browser \(set PLAYWRIGHT_CORE to run them\) - 1 skipped for other reasons/,
    `the step line carries the counts plainly:\n${out.slice(0, 1200)}`);
  assert.match(out, /skipped tests: 2 need a browser \(set PLAYWRIGHT_CORE to run them\)/,
    `the reporter itself also says so:\n${out.slice(0, 1200)}`);
});

test('V6-tests-2: check adds no skipped detail when nothing skipped', t => {
  const out = checkTinyRepo(t, [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "test('passes', () => assert.equal(1, 1));",
    '',
  ].join('\n'));
  assert.match(out, /ok\s+test suite - \d+ s\n/, `plain step line:\n${out.slice(0, 1200)}`);
  assert.doesNotMatch(out, /skipped tests:|skipped:/, `nothing about skips:\n${out.slice(0, 1200)}`);
});
