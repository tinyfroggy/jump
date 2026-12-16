// R-DEVX-5: fit-hitboxes validates its own options. A typo (--chek) or --help must not silently
// rewrite js/entities/hitboxes.js; bad arguments exit 2 before any work, and --help prints usage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, USAGE } from '../../tools/works/art/fit-hitboxes.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'tools/works/art/fit-hitboxes.mjs');
const TARGET = join(ROOT, 'js/entities/hitboxes.js');
const run = args => spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
const mtimeNs = () => statSync(TARGET, { bigint: true }).mtimeNs;

test('fit-hitboxes: argument parser accepts only documented flags (R-DEVX-5)', () => {
  assert.deepEqual(parseArgs([]), { check: false, statsOnly: false, help: false });
  assert.deepEqual(parseArgs(['--check']), { check: true, statsOnly: false, help: false });
  assert.deepEqual(parseArgs(['--stats']), { check: false, statsOnly: true, help: false });
  assert.deepEqual(parseArgs(['--help']), { check: false, statsOnly: false, help: true });
  for (const bad of [['--chek'], ['--bogus'], ['extra'], ['--check', '--stats'], ['--check', '--check']]) {
    assert.throws(() => parseArgs(bad), Error, bad.join(' '));
  }
  assert.match(USAGE, /--check/);
  assert.match(USAGE, /Exit codes: 0 ok/);
});

test('fit-hitboxes: unknown flags and --help never rewrite hitboxes.js (R-DEVX-5)', () => {
  const before = mtimeNs();

  const typo = run(['--chek']);
  assert.equal(typo.status, 2, `${typo.stdout}${typo.stderr}`);
  assert.match(typo.stderr, /unknown option "--chek"/);
  assert.match(typo.stderr, /Usage:/);
  assert.equal(mtimeNs(), before, '--chek did not write hitboxes.js');
  assert.doesNotMatch(typo.stdout + typo.stderr, /rewrote/);

  const help = run(['--help']);
  assert.equal(help.status, 0, `${help.stdout}${help.stderr}`);
  assert.match(help.stdout, /Usage: node tools\/works\/art\/fit-hitboxes\.mjs/);
  assert.equal(mtimeNs(), before, '--help did not write hitboxes.js');
  assert.doesNotMatch(help.stdout + help.stderr, /rewrote/);

  const stray = run(['--check', 'extra']);
  assert.equal(stray.status, 2, `${stray.stdout}${stray.stderr}`);
  assert.match(stray.stderr, /unexpected argument "extra"/);
  assert.equal(mtimeNs(), before, 'a stray argument did not write hitboxes.js');
});
