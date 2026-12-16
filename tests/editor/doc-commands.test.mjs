// R-DEVX-2: every documented example command actually runs against the current tool state
// tables. The commands are read from the docs themselves, so an edited doc example cannot drift
// back into a stale frame count or alias without this test failing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const run = (args, label) => {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, `${label} must run:\n${r.stdout}${r.stderr}`);
  return r;
};

test('docs: every documented art-tool example command runs (R-DEVX-2)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-doc-cmds-'));
  try {
    // export.mjs header examples (skip the usage line with <placeholders>).
    const exportSrc = read('.agents/skills/jump-enemy-art/scripts/export.mjs');
    const header = exportSrc.split('\n').slice(0, 20).join('\n');
    const headerCmds = [...header.matchAll(/\/\/\s+(node \.agents\/skills\/jump-enemy-art\/scripts\/export\.mjs [^\n]+)/g)]
      .map(m => m[1].replace(/\s+\(.*$/, '').trim()).filter(c => !c.includes('<'));
    assert.ok(headerCmds.length >= 1, 'export.mjs header documents a runnable example');
    headerCmds.forEach((cmd, i) => {
      const [bin, ...args] = cmd.split(/\s+/);
      assert.equal(bin, 'node');
      run([...args, '--out', join(dir, `header-${i}`)], `export.mjs header example: ${cmd}`);
    });

    // The drawing workshop reference-frame block.
    const workshop = read('.agents/skills/jump-enemy-art/references/workshop.md');
    const block = /## Reproduce the reference frames[\s\S]*?```sh\n([\s\S]*?)```/.exec(workshop);
    assert.ok(block, 'workshop.md has the reference-frame command block');
    const p = '.agents/skills/jump-enemy-art/scripts/export.mjs';
    const wsCmds = block[1].split('\n').map(l => /^node "\$p"\s+(.*?)(?:\s+#.*)?$/.exec(l.trim()))
      .filter(Boolean).map(m => m[1].trim());
    assert.ok(wsCmds.length >= 4, 'workshop examples were extracted');
    wsCmds.forEach((args, i) => {
      const list = args.split(/\s+/);
      run([p, ...list, '--out', join(dir, `ws-${i}`)], `workshop example: node "$p" ${args}`);
    });

    // Inline tool examples in tools/README.md.
    const idx = read('tools/README.md');
    const readmeCmds = [...idx.matchAll(/`(node tools\/works\/art\/[a-z-]+\.mjs [^`]+)`/g)].map(m => m[1].trim());
    assert.ok(readmeCmds.length >= 1, 'tools/README.md documents a runnable art-tool example');
    readmeCmds.forEach((cmd, i) => {
      const [bin, ...args] = cmd.split(/\s+/);
      assert.equal(bin, 'node');
      run([...args, '--out', join(dir, `readme-${i}`)], `tools/README.md example: ${cmd}`);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
