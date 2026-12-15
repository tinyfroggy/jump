// QA campaign 2 (D2-13): running tools/works/foes-plan.mjs twice without
// tools/works/author-works.mjs in between used to silently collapse the planned foe
// counts (the previous plan is erased from the generated maps only "if stamped", and a
// plan that was never stamped makes the erasure a no-op while the older stamped foes
// block the spots). The planner must refuse a desynced map instead of shrinking the plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

test('tools QA2: re-running foes-plan without stamping first is refused, not silently shrinking (D2-13)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-foes-plan-'));
  mkdirSync(join(dir, 'tools/works'), { recursive: true });
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  for (const f of ['foes-plan.mjs', 'foes-added.mjs']) cpSync(join(ROOT, 'tools/works', f), join(dir, 'tools/works', f));
  const run = () => spawnSync(process.execPath, ['tools/works/foes-plan.mjs'], { cwd: dir, encoding: 'utf8' });
  const addedFile = join(dir, 'tools/works/foes-added.mjs');
  try {
    // First run against the committed maps (whose stamped foes match foes-added.mjs): fine.
    const first = run();
    assert.equal(first.status, 0, `first plan succeeds:\n${first.stdout}${first.stderr}`);
    const afterFirst = readFileSync(addedFile, 'utf8');
    const countOf = text => (text.match(/\[(\d+),(\d+),"/g) || []).length;
    assert.ok(countOf(afterFirst) > 0, 'first plan wrote foe entries');
    // Second run, no author-works in between: the plan in foes-added.mjs is not stamped
    // into room-maps.js, so the planner cannot tell the plan's foes from the maps' own.
    // It must say so and leave foes-added.mjs untouched.
    const second = run();
    assert.notEqual(second.status, 0, `second plan is refused:\n${second.stdout}${second.stderr}`);
    assert.match(`${second.stdout}${second.stderr}`, /author-works/, 'the refusal names the missing step');
    assert.equal(readFileSync(addedFile, 'utf8'), afterFirst, 'foes-added.mjs unchanged after the refused run');
    assert.equal(countOf(readFileSync(addedFile, 'utf8')), countOf(afterFirst), 'planned foe count did not collapse');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
