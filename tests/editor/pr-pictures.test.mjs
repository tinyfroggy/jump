// DEVX-16 / IMP-4: pr-pictures validates arguments, resolves rooms/actors, supports --dry-run,
// and renders a before (worktree of --ref) and after (current tree) picture pair locally.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, resolveTarget, USAGE } from '../../tools/works/pr-pictures.mjs';
import { decodePng } from '../../tools/works/art/png.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'tools/works/pr-pictures.mjs');
// R-ART-10: finite but load-tolerant (dev-server-readiness.test.mjs pins >= 180 s). The render
// below spawns two dev servers and headless-Chromium renders; at its old 120 s limit it flaked
// under full-suite load (alone it takes ~25 s). Finite still: a hung render fails at 180 s.
const CLI_TIMEOUT_MS = 180000;
const clip = name => spawnSync(process.execPath, [CLI, ...name], { cwd: ROOT, encoding: 'utf8', timeout: CLI_TIMEOUT_MS, env: { ...process.env, PLAYWRIGHT_CORE: process.env.PLAYWRIGHT_CORE || '/nonexistent-prp-pw' } });

test('pr-pictures: parseArgs validates the target and options', () => {
  const o = parseArgs(['A1']);
  assert.equal(o.target, 'A1'); assert.equal(o.ref, 'origin/main'); assert.equal(o.dryRun, false);
  const o2 = parseArgs(['hound', '--out=dir', '--topic=fix/x', '--ref=HEAD', '--clip=a1-sword-intro', '--port=9000', '--no-push', '--dry-run']);
  assert.equal(o2.out, 'dir'); assert.equal(o2.topic, 'fix/x'); assert.equal(o2.ref, 'HEAD');
  assert.equal(o2.clip, 'a1-sword-intro'); assert.equal(o2.port, 9000); assert.ok(o2.noPush && o2.dryRun);
  for (const bad of [[], ['A1', 'B2'], ['A1', '--bogus'], ['A1', '--port', '0'], ['A1', '--port', '70000'],
    ['A1', '--port'], ['A1', '--out'], ['A1', '--out', 'a', '--out', 'b'], ['A1', '--clip', 'nope'],
    ['A1', '--topic', '../bad'], ['--help']]) {
    if (bad[0] === '--help') { assert.equal(parseArgs(bad).help, true); continue; }
    assert.throws(() => parseArgs(bad), Error, bad.join(' '));
  }
  assert.match(USAGE, /--clip NAME/);
});

test('pr-pictures: resolves room ids and cast actor/kind names', async () => {
  assert.deepEqual(await resolveTarget('A1'), { type: 'room', id: 'A1' });
  assert.deepEqual(await resolveTarget('B6'), { type: 'room', id: 'B6' });
  const hound = await resolveTarget('hound');
  assert.equal(hound.type, 'actor'); assert.equal(hound.id, 'wk_hound');
  const kind = await resolveTarget('wk_spindle_needle');
  assert.equal(kind.type, 'actor'); assert.equal(kind.id, 'wk_spindle_needle');
  await assert.rejects(() => resolveTarget('NOPE99'), /unknown room, actor or kind/);
});

test('pr-pictures: --dry-run prints the plan and writes nothing (DEVX-16)', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'jump-prp-')), 'out');
  try {
    const r = clip(['hound', '--ref', 'HEAD', '--topic', 'test/hound', '--out', out, '--dry-run']);
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /would render actor wk_hound \(before HEAD -> after current tree\), topic test\/hound/);
    assert.match(r.stdout, /before\.png, after\.png/);
    assert.equal(existsSync(out), false, 'dry run writes no output');
  } finally { rmSync(join(out, '..'), { recursive: true, force: true }); }
});

test('pr-pictures: renders a before/after actor pair from a ref worktree and the current tree (DEVX-16)', { timeout: CLI_TIMEOUT_MS }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-prp-render-'));
  try {
    const r = clip(['hound', '--ref', 'HEAD', '--topic', 'test/hound', '--out', dir]);
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.deepEqual(readdirSync(dir).sort(), ['after.png', 'before.png']);
    const before = decodePng(readFileSync(join(dir, 'before.png')));
    const after = decodePng(readFileSync(join(dir, 'after.png')));
    assert.ok(before.width > 0 && before.height > 0);
    assert.equal(before.width, after.width, 'same size before and after');
    assert.equal(before.height, after.height, 'same size before and after');
    assert.match(r.stdout, /before: /);
    assert.match(r.stdout, /after: /);
    assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at\s+\S+.*:\d+:\d+/, 'no stack trace');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
