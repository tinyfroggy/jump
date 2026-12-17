#!/usr/bin/env node
// The fast inner-loop test lane (DEVX-7): every test file except the six slow ones measured in
// the devx audit. Prints the excluded list and runs node --test on the rest. This is NOT a gate:
// run `npm run check` (or `npm test`) before committing/pushing — the full suite is unchanged.
//
//   node tools/test-fast.mjs [--list] [--help]
//   npm run test:fast
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
export const SLOW = [
  'tests/works/world/reach.test.mjs',
  'tests/engine/m41.test.mjs',
  'tests/engine/seqcourse.test.mjs',
  'tests/works/view/look.test.mjs',
  'tests/works/run/routes-seed.test.mjs',
  'tests/works/audio/audio-sim.test.mjs',
];
export const USAGE = `Usage: node tools/test-fast.mjs [--list] [--help]
Runs every test file except the six slow ones (npm run test:fast).
  --list   print the selected and excluded files and exit
  --help   show this text
This is an inner loop, NOT a substitute for npm run check or npm test before a push.`;

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile() && e.name.endsWith('.test.mjs')) out.push(p);
  }
  return out;
}

export function selectFast(root = ROOT) {
  const slow = new Set(SLOW);
  const all = walk(path.join(root, 'tests'))
    .map(f => path.relative(root, f).split(path.sep).join('/'))
    .sort();
  const selected = all.filter(f => !slow.has(f));
  const excluded = all.filter(f => slow.has(f));
  return { selected, excluded, missing: SLOW.filter(f => !all.includes(f)) };
}

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
// Exit codes go through process.exitCode, never process.exit(): exiting straight after a
// large console.log can drop the end of the output when stdout is a busy pipe (the
// --list output lost its excluded files under load in the merge check).
function main(argv) {
  for (const a of argv) {
    if (a === '--help' || a === '-h') { console.log(USAGE); return 0; }
    if (a === '--list') {
      const s = selectFast();
      console.log([
        `selected (${s.selected.length}):`,
        ...s.selected.map(f => `  ${f}`),
        `excluded (${s.excluded.length} slow):`,
        ...s.excluded.map(f => `  ${f}`),
      ].join('\n'));
      return 0;
    }
    console.error(`test-fast: unknown option "${a}"\n\n${USAGE}`);
    return 2;
  }
  const s = selectFast();
  console.log(`test-fast: ${s.selected.length} files (excluding ${s.excluded.length} slow: ${s.excluded.join(', ')})`);
  console.log('test-fast: inner loop only — run npm run check or npm test before pushing');
  const r = spawnSync(process.execPath, ['--test', ...s.selected], { cwd: ROOT, stdio: 'inherit' });
  return r.status ?? 1;
}
if (isMain) process.exitCode = main(process.argv.slice(2));
