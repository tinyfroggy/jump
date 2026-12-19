// DEVX-7: the fast lane excludes the six slow files by name and says it is not a gate; area
// scripts exist alongside the unchanged full suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectFast, SLOW, ROOT } from '../../tools/test-fast.mjs';

test('fast lane: selects tests but excludes the six named slow files (DEVX-7)', () => {
  const s = selectFast();
  assert.deepEqual(s.excluded.sort(), [...SLOW].sort());
  assert.ok(s.selected.length > 10);
  for (const slow of SLOW) assert.ok(!s.selected.includes(slow), `${slow} excluded`);
  assert.ok(s.selected.includes('tests/editor/art-tools.test.mjs'));
  const r = spawnSync(process.execPath, ['tools/test-fast.mjs', '--list'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /excluded \(6 slow\)/);
  assert.match(r.stdout, /tests\/works\/world\/reach\.test\.mjs/);
  assert.match(r.stdout, /tests\/editor\/art-tools\.test\.mjs/);
  const h = spawnSync(process.execPath, ['tools/test-fast.mjs', '--help'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(h.status, 0);
  assert.match(h.stdout, /NOT a substitute for npm run check/);
  const b = spawnSync(process.execPath, ['tools/test-fast.mjs', '--bogus'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(b.status, 2);
  assert.match(b.stderr, /unknown option "--bogus"/);
});

test('fast lane: package scripts add test:fast and area lanes without changing npm test (DEVX-7)', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.test, 'node --test "tests/**/*.test.mjs"');
  assert.equal(pkg.scripts['test:fast'], 'node tools/test-fast.mjs');
  assert.match(pkg.scripts['test:editor'], /tests\/editor/);
  assert.match(pkg.scripts['test:engine'], /tests\/engine/);
  assert.match(pkg.scripts['test:works'], /tests\/works/);
  assert.equal(pkg.dependencies, undefined, 'still zero dependencies');
});
