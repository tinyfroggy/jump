#!/usr/bin/env node
// The whole test suite, slowest files first (used by tools/check.mjs).
//
//   node tools/run-tests.mjs            run every tests/**/*.test.mjs (the same files as npm test)
//   node tools/run-tests.mjs --list     print the files in the order they start, and exit
//
// Same files, same runner, same per-file processes and the same number of files at once as
// `node --test "tests/**/*.test.mjs"`, with tools/test-reporter.mjs as the reporter. The only
// difference is the order the files start in. `node --test` sorts its files by name, so the
// slowest ones (the route bots in tests/works/run/) started near the end and the whole suite
// waited for them alone. Here the files in SLOW_FIRST start first and every other file follows
// in name order, so the long files run alongside the short ones.
//
// SLOW_FIRST only changes the order. A file missing from it still runs; a name in it that no
// longer exists is ignored. check prints the slowest files after every run: when a new file
// shows up near the top, add it here (tests/editor/run-tests.test.mjs keeps the list honest).
import { globSync, realpathSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from 'node:test';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const PATTERN = 'tests/**/*.test.mjs';

// The slowest files, slowest first (measured on a 12-core machine, December 2026).
export const SLOW_FIRST = [
  'tests/editor/next-room-ids.test.mjs',
  'tests/editor/share-ready.test.mjs',
  'tests/editor/rooms-world.test.mjs',
  'tests/editor/import-accepts-saves.test.mjs',
  'tests/editor/room-templates-wayback.test.mjs',
  'tests/works/run/routes-detour.test.mjs',
  'tests/engine/seqcourse.test.mjs',
  'tests/editor/rename-identity.test.mjs',
  'tests/works/run/routes-traversal-hit.test.mjs',
  'tests/editor/export-palette.test.mjs',
  'tests/works/run/routes-aim.test.mjs',
  'tests/editor/art-sheets.test.mjs',
  'tests/works/art/actor-warm.test.mjs',
  'tests/engine/m41.test.mjs',
  'tests/works/art/sprite-art.test.mjs',
  'tests/editor/art-drawn-shape-sync.test.mjs',
  'tests/editor/dev-tools.test.mjs',
  'tests/works/world/reach.test.mjs',
  'tests/works/run/routes-seed.test.mjs',
  'tests/editor/rename-durable.test.mjs',
  'tests/works/view/look.test.mjs',
  'tests/editor/check-signal.test.mjs',
  'tests/editor/tools-qa4.test.mjs',
  'tests/works/audio/audio-sim.test.mjs',
  'tests/works/run/routes-frame.test.mjs',
];

// Every test file `node --test "tests/**/*.test.mjs"` runs, each exactly once: the known slow
// ones first (in SLOW_FIRST order), then the rest in name order.
export function orderedTestFiles(root = ROOT) {
  const all = globSync(PATTERN, { cwd: root }).map(f => f.split('\\').join('/')).sort();
  const have = new Set(all);
  const first = SLOW_FIRST.filter(f => have.has(f));
  const firstSet = new Set(first);
  return [...first, ...all.filter(f => !firstSet.has(f))];
}

// As many files at once as `node --test` runs by default.
export const CONCURRENCY = Math.max(availableParallelism() - 1, 1);

async function main(argv) {
  for (const a of argv) {
    if (a === '--list') { process.stdout.write(orderedTestFiles().join('\n') + '\n'); return; }
    console.error(`run-tests: unknown option "${a}" (use --list, or no option to run the suite)`);
    process.exitCode = 2;
    return;
  }
  const files = orderedTestFiles(process.cwd()).map(f => join(process.cwd(), f));
  const { default: reporter } = await import(new URL('./test-reporter.mjs', import.meta.url));
  const stream = run({ files, concurrency: CONCURRENCY, cwd: process.cwd() });
  // Pass or fail exactly as `node --test` decides: any summary that is not a success.
  stream.on('test:summary', s => { if (!s.success) process.exitCode = 1; });
  stream.compose(reporter).pipe(process.stdout);
}

const isMain = (() => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) await main(process.argv.slice(2));
