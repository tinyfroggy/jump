// QA campaign 2 (D2-13): running tools/works/foes-plan.mjs twice without
// tools/works/author-works.mjs in between used to silently collapse the planned foe
// counts (the previous plan is erased from the generated maps only "if stamped", and a
// plan that was never stamped makes the erasure a no-op while the older stamped foes
// block the spots). The planner must refuse a desynced map instead of shrinking the plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

test('tools QA2: re-running foes-plan without stamping first is refused, not silently shrinking (D2-13)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-foes-plan-'));
  mkdirSync(join(dir, 'tools/works'), { recursive: true });
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  for (const f of ['foes-plan.mjs', 'foes-added.mjs', 'cli.mjs']) cpSync(join(ROOT, 'tools/works', f), join(dir, 'tools/works', f));
  const run = () => spawnSync(process.execPath, ['tools/works/foes-plan.mjs'], { cwd: dir, encoding: 'utf8' });
  const addedFile = join(dir, 'tools/works/foes-added.mjs');
  try {
    // First run against the committed maps (whose stamped foes match foes-added.mjs): fine.
    const first = run();
    assert.equal(first.status, 0, `first plan succeeds:\n${first.stdout}${first.stderr}`);
    const afterFirst = readFileSync(addedFile, 'utf8');
    const countOf = text => (text.match(/\[(\d+),(\d+),"/g) || []).length;
    assert.ok(countOf(afterFirst) > 0, 'first plan wrote foe entries');
    // A plan that was never stamped: this used to arise from a second run after a first
    // run rewrote the plan, but since D3-8 the committed plan is reproducible (a run on
    // an in-sync tree is idempotent, so no desync arises by itself). Construct the same
    // state explicitly: move one planned foe to an empty cell, as a planner run after a
    // map edit would. The next run cannot tell this plan's foes from the maps' own, so
    // it must refuse by name and leave foes-added.mjs untouched, count intact.
    const unstamped = afterFirst.replace('[15,12,"t"]', '[1,1,"t"]'); // [1,1] in A3 is not that foe
    assert.notEqual(unstamped, afterFirst, 'constructed an unstamped plan');
    writeFileSync(addedFile, unstamped);
    const second = run();
    assert.notEqual(second.status, 0, `second plan is refused:\n${second.stdout}${second.stderr}`);
    assert.match(`${second.stdout}${second.stderr}`, /author-works/, 'the refusal names the missing step');
    assert.equal(readFileSync(addedFile, 'utf8'), unstamped, 'foes-added.mjs unchanged after the refused run');
    assert.equal(countOf(readFileSync(addedFile, 'utf8')), countOf(unstamped), 'planned foe count did not collapse');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test('tools QA3: the committed foes plan is reproducible and --check catches drift without writing (D3-8)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-foes-plan-check-'));
  mkdirSync(join(dir, 'tools/works'), { recursive: true });
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  for (const f of ['foes-plan.mjs', 'foes-added.mjs', 'cli.mjs']) cpSync(join(ROOT, 'tools/works', f), join(dir, 'tools/works', f));
  const addedFile = join(dir, 'tools/works/foes-added.mjs');
  const check = () => spawnSync(process.execPath, ['tools/works/foes-plan.mjs', '--check'], { cwd: dir, encoding: 'utf8' });
  try {
    const before = readFileSync(addedFile, 'utf8');
    const ok = check();
    assert.equal(ok.status, 0, `committed plan matches the planner:\n${ok.stdout}${ok.stderr}`);
    assert.equal(readFileSync(addedFile, 'utf8'), before, '--check writes nothing on a clean plan');
    // Drift, two ways. --check must refuse by name and write nothing in both (a plain run
    // used to silently rewrite the file, hiding the drift): a changed foe glyph (the plan
    // no longer matches the stamped maps), and a stray comment (the file is no longer
    // byte-for-byte what the planner writes).
    for (const tampered of [
      before.replace('[15,12,"t"]', '[15,12,"c"]'),
      `// stray drift\n${before}`,
    ]) {
      assert.notEqual(tampered, before, 'tamper actually changed the plan');
      writeFileSync(addedFile, tampered);
      const bad = check();
      assert.notEqual(bad.status, 0, `drifted plan is refused:\n${bad.stdout}${bad.stderr}`);
      assert.match(`${bad.stdout}${bad.stderr}`, /foes-added\.mjs does not match/, 'the refusal names the drift');
      assert.equal(readFileSync(addedFile, 'utf8'), tampered, '--check writes nothing on a drifted plan');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
