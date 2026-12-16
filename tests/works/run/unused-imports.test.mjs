// R-DEVX-4: after the run.js / render.js splits, unused named imports were left behind. Guard the
// files cleaned by the split so a dead binding cannot creep back in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const CLEAN_FILES = ['js/works/run.js', 'js/works/view/render.js', 'js/works/foes/roles.js'];

test('R-DEVX-4: split Works modules have no unused named imports', () => {
  const problems = [];
  for (const file of CLEAN_FILES) {
    const source = readFileSync(`${ROOT}/${file}`, 'utf8');
    const lines = source.split('\n');
    const body = lines.filter(l => !l.trimStart().startsWith('import ')).join('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trimStart().startsWith('import ')) continue;
      const m = /\{([^}]*)\}/.exec(line);
      if (!m) continue;
      for (const raw of m[1].split(',')) {
        const name = raw.trim().split(/\s+as\s+/).pop().trim();
        if (!name || name.startsWith('...')) continue;
        if (!new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(body)) problems.push(`${file}:${i + 1}: unused import ${name}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
