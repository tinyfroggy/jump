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
const SERVE_KIT = join(ROOT, 'tests/support/serve-kit.mjs');
const MIN_READY_TRIES = 400;
const MIN_REQUEST_TIMEOUT_MS = 30000;
// Deliberate listen-failure tests keep their direct spawns: a port held open (EADDRINUSE) and
// an invalid PORT. Every other test starts the server through tests/support/serve-kit.mjs.
const DIRECT_SERVE_ALLOWED = new Map([
  ['tests/editor/tools-qa3.test.mjs', 'deliberate EADDRINUSE test with a held port'],
  ['tests/editor/dev-tools.test.mjs', 'deliberate invalid PORT test'],
]);
const DIRECT_SERVE_ARRAY = /\[\s*['"]tools\/serve\.mjs['"]\s*(?:,|\])/;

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
    const usesServeKit = /from ['"][^'"]*support\/serve-kit\.mjs['"]/.test(src);
    // Catch any short readiness loop in any test, server or not.
    for (const m of src.matchAll(/for \(let i = 0; i < (\d+) && !up/g)) {
      if (Number(m[1]) < MIN_READY_TRIES) problems.push(`${rel}: readiness loop uses ${m[1]} tries (need >= ${MIN_READY_TRIES})`);
    }
    if (DIRECT_SERVE_ARRAY.test(src) && !DIRECT_SERVE_ALLOWED.has(rel)) {
      problems.push(`${rel}: spawns tools/serve.mjs directly with a pre-picked port; use tests/support/serve-kit.mjs`);
    }
    if (!spawnsServe && !usesServeKit) continue;
    if (!/\.setTimeout\(/.test(src)) problems.push(`${rel}: dev-server HTTP requests have no finite timeout`);
    const tm = /const HTTP_TIMEOUT_MS = (\d+);/.exec(src);
    if (!tm || Number(tm[1]) < MIN_REQUEST_TIMEOUT_MS) {
      problems.push(`${rel}: HTTP_TIMEOUT_MS must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms`);
    }
  }
  for (const [rel, why] of DIRECT_SERVE_ALLOWED) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    if (!DIRECT_SERVE_ARRAY.test(src)) problems.push(`${rel}: expected a direct tools/serve.mjs spawn for ${why}`);
  }
  // The shared helper owns the retry loop; it must stay load-tolerant, finite and retry a lost port.
  const kit = readFileSync(SERVE_KIT, 'utf8');
  const ready = /const READY_TRIES = (\d+);/.exec(kit);
  if (!ready || Number(ready[1]) < MIN_READY_TRIES) {
    problems.push(`tests/support/serve-kit.mjs: READY_TRIES must be a finite limit >= ${MIN_READY_TRIES} (got ${ready ? ready[1] : 'none'})`);
  }
  if (!/for \(let i = 0; i < readyTries && !up/.test(kit)) {
    problems.push('tests/support/serve-kit.mjs: readiness loop must use the readyTries budget');
  }
  if (!/\.setTimeout\(/.test(kit)) problems.push('tests/support/serve-kit.mjs: ping requests have no finite timeout');
  const ping = /const PING_TIMEOUT_MS = (\d+);/.exec(kit);
  if (!ping || !(Number(ping[1]) > 0 && Number(ping[1]) <= MIN_REQUEST_TIMEOUT_MS)) {
    problems.push(`tests/support/serve-kit.mjs: PING_TIMEOUT_MS must be a finite limit (got ${ping ? ping[1] : 'none'})`);
  }
  const attempts = /const MAX_ATTEMPTS = (\d+);/.exec(kit);
  if (!attempts || !(Number(attempts[1]) >= 2 && Number(attempts[1]) <= 32)) {
    problems.push(`tests/support/serve-kit.mjs: MAX_ATTEMPTS must be a small finite retry count (got ${attempts ? attempts[1] : 'none'})`);
  }
  for (const m of kit.matchAll(/for \(let i = 0; i < (\d+) && !up/g)) {
    if (Number(m[1]) < MIN_READY_TRIES) problems.push(`tests/support/serve-kit.mjs: readiness loop uses ${m[1]} tries (need >= ${MIN_READY_TRIES})`);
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
