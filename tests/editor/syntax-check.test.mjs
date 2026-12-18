// Every browser module in the editors and the game must parse. The rest of the suite imports
// only the pure helpers, so a syntax error in an editor's page script (for example a name
// imported twice after two branches merged) would otherwise pass every test while the editor
// fails to load in the browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = execFileSync('git', ['ls-files', '-z', '--', 'editor/*.js', 'js/*.js'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean);

function check(file) {
  return new Promise(resolve => {
    execFile(process.execPath, ['--check', file], { cwd: root }, (err, _out, stderr) =>
      resolve(err ? `${file}\n${String(stderr).trim().split('\n').slice(0, 4).join('\n')}` : null));
  });
}

test('every editor and game script parses (node --check)', async () => {
  assert.ok(files.some(f => f === 'editor/art/art.js'), 'the file list includes the editors');
  const failures = [];
  const queue = [...files];
  const workers = Array.from({ length: Math.max(2, Math.min(8, availableParallelism())) }, async () => {
    while (queue.length) {
      const bad = await check(queue.shift());
      if (bad) failures.push(bad);
    }
  });
  await Promise.all(workers);
  assert.deepEqual(failures, [], `scripts that do not parse:\n${failures.join('\n\n')}`);
});
