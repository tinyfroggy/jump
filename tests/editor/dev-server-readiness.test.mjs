// R-ART-10: editor tests start child dev servers (and tools/check.mjs) in parallel with the rest
// of the suite and other jobs. A fixed ~8 s (80 x 100 ms) readiness loop or a 5 s HTTP timeout
// flaked once under load, so every such test must keep a finite but load-tolerant budget: at
// least 400 readiness polls and a 30 s request timeout. This guard catches the old pattern in any
// test file, including new ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const MIN_READY_TRIES = 400;
const MIN_REQUEST_TIMEOUT_MS = 30000;

function testFiles(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) testFiles(full, out);
    else if (name.endsWith('.test.mjs')) out.push(full);
  }
  return out;
}

test('R-ART-10: every dev-server test has load-tolerant, finite readiness and request limits', () => {
  const problems = [];
  for (const file of testFiles(join(ROOT, 'tests'))) {
    const rel = relative(ROOT, file);
    const src = readFileSync(file, 'utf8');
    const spawnsServe = /spawn\([^\n]*\['tools\/serve\.mjs'\]/.test(src);
    // Catch any short readiness loop in any test, server or not.
    for (const m of src.matchAll(/for \(let i = 0; i < (\d+) && !up/g)) {
      if (Number(m[1]) < MIN_READY_TRIES) problems.push(`${rel}: readiness loop uses ${m[1]} tries (need >= ${MIN_READY_TRIES})`);
    }
    if (!spawnsServe) continue;
    if (!/\.setTimeout\(/.test(src)) problems.push(`${rel}: dev-server HTTP requests have no finite timeout`);
    const tm = /const HTTP_TIMEOUT_MS = (\d+);/.exec(src);
    if (!tm || Number(tm[1]) < MIN_REQUEST_TIMEOUT_MS) {
      problems.push(`${rel}: HTTP_TIMEOUT_MS must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms`);
    }
  }
  // The nested tools/check.mjs child in check-signal.test.mjs also needs a generous finite window
  // to register its temp worktree and to exit on a signal under CPU load.
  const signal = readFileSync(join(ROOT, 'tests/editor/check-signal.test.mjs'), 'utf8');
  for (const m of signal.matchAll(/Date\.now\(\) \+ (\d+)/g)) {
    if (Number(m[1]) < 120000) problems.push(`tests/editor/check-signal.test.mjs: check worktree deadline ${m[1]} ms (need >= 120000)`);
  }
  for (const m of signal.matchAll(/res\('timeout'\)[^\n]*\}, (\d+)\)/g)) {
    if (Number(m[1]) < 60000) problems.push(`tests/editor/check-signal.test.mjs: signal exit timeout ${m[1]} ms (need >= 60000)`);
  }
  assert.deepEqual(problems, []);
});
