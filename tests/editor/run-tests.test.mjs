// The check's test runner (tools/run-tests.mjs) runs exactly the files `node --test
// "tests/**/*.test.mjs"` runs, each once, and only changes their order: the known slow files
// first, so the suite does not wait on them at the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { orderedTestFiles, SLOW_FIRST, PATTERN, ROOT, CONCURRENCY } from '../../tools/run-tests.mjs';

// Every *.test.mjs under tests/, found by walking the folders (independent of the glob).
function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.test.mjs')) out.push(relative(ROOT, p).split(sep).join('/'));
  }
  return out;
}

test('run-tests: the same files as npm test, each exactly once', () => {
  const files = orderedTestFiles();
  assert.equal(new Set(files).size, files.length, 'no file is listed twice');
  assert.deepEqual([...files].sort(), walk(join(ROOT, 'tests')).sort(), 'every tests/**/*.test.mjs file, and nothing else');
  assert.deepEqual([...files].sort(), globSync(PATTERN, { cwd: ROOT }).map(f => f.split('\\').join('/')).sort());
  assert.ok(files.includes('tests/editor/run-tests.test.mjs'), 'this file runs too');
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.test, `node --test "${PATTERN}"`, 'npm test uses the same pattern');
});

test('run-tests: the slow files start first, the rest follow in name order', () => {
  const files = orderedTestFiles();
  assert.deepEqual(files.slice(0, SLOW_FIRST.length), SLOW_FIRST);
  const rest = files.slice(SLOW_FIRST.length);
  assert.deepEqual(rest, [...rest].sort());
  assert.ok(CONCURRENCY >= 1);
});

test('run-tests: every SLOW_FIRST name is a test file (rename it there when the file moves)', () => {
  const all = new Set(walk(join(ROOT, 'tests')));
  for (const f of SLOW_FIRST) assert.ok(all.has(f), `${f} is in SLOW_FIRST in tools/run-tests.mjs but is not a test file`);
  assert.equal(new Set(SLOW_FIRST).size, SLOW_FIRST.length, 'SLOW_FIRST has no duplicates');
});

test('run-tests: --list prints the order, an unknown option is a usage error', () => {
  const r = spawnSync(process.execPath, ['tools/run-tests.mjs', '--list'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), orderedTestFiles());
  const b = spawnSync(process.execPath, ['tools/run-tests.mjs', '--bogus'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(b.status, 2);
  assert.match(b.stderr, /unknown option "--bogus"/);
});

test('run-tests: check runs the suite through it', () => {
  const check = readFileSync(join(ROOT, 'tools/check.mjs'), 'utf8');
  assert.match(check, /run\(\['tools\/run-tests\.mjs'\]/);
});
