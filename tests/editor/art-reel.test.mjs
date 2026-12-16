// DEVX-4 / IMP-3: reel.mjs covers every foe through the SHEETS registry and rejects unknown
// --only names and groups by name instead of exiting 0 having written nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCast, allSheets } from '../../tools/works/art/cast.mjs';
import { parseReelArgs, USAGE } from '../../tools/works/art/reel.mjs';
import { decodePng } from '../../tools/works/art/png.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'tools/works/art/reel.mjs');
const run = args => spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
const tmp = () => mkdtempSync(join(tmpdir(), 'jump-reel-'));

test('reel: all foes are drawn by the real hooks and written as PNGs (DEVX-4)', async () => {
  const dir = tmp();
  try {
    const r = run(['foes', '--out', dir]);
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const cast = await loadCast();
    const foes = Object.values(allSheets(cast)).filter(s => s.group === 'foe').map(s => s.id);
    assert.ok(foes.includes('wk_hound'), 'the Bell Hound is included');
    const files = new Set(readdirSync(join(dir, 'reel')));
    for (const id of foes) {
      assert.ok(files.has(`${id}.png`), `${id}.png written`);
      assert.ok(files.has(`${id}@3x.png`), `${id}@3x.png written`);
    }
    const png = decodePng(readFileSync(join(dir, 'reel', 'wk_hound.png')));
    assert.ok(png.width > 0 && png.height > 0);
    assert.match(r.stdout, /reel\/wk_hound\.png/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('reel: --only accepts short names and unknown names/groups fail by name (DEVX-4, IMP-3)', () => {
  const dir = tmp();
  try {
    const ok = run(['foes', '--only', 'hound', '--out', dir]);
    assert.equal(ok.status, 0, `${ok.stdout}${ok.stderr}`);
    assert.deepEqual(readdirSync(join(dir, 'reel')).sort(), ['wk_hound.png', 'wk_hound@3x.png']);

    const dir2 = tmp();
    try {
      const bad = run(['foes', '--only', 'wk_bogus', '--out', dir2]);
      const s = `${bad.stdout}${bad.stderr}`;
      assert.notEqual(bad.status, 0, 'unknown --only exits non-zero');
      assert.match(s, /reel: unknown --only name "wk_bogus"/);
      assert.equal(readdirSync(dir2).length, 0, 'no output folder created');
    } finally { rmSync(dir2, { recursive: true, force: true }); }

    const g = run(['bogus', '--out', dir]);
    assert.equal(g.status, 2);
    assert.match(g.stderr, /reel: unknown group "bogus"/);
    const u = run(['--bogus']);
    assert.equal(u.status, 2);
    assert.match(u.stderr, /reel: unknown option "--bogus"/);
    const empty = run(['hero', '--only', 'hound', '--out', dir]);
    assert.equal(empty.status, 2);
    assert.match(empty.stderr, /reel: nothing selected/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('reel: parseReelArgs validates values and defaults', () => {
  const d = parseReelArgs([]);
  assert.deepEqual(d.groups, ['foes', 'boss', 'npcs', 'props', 'hero']);
  assert.equal(d.bg, '#0d0a12');
  const o = parseReelArgs(['foes,traps', '--only=wk_hound,registrar', '--out', 'x', '--bg=#112233']);
  assert.deepEqual(o.groups, ['foes', 'traps']);
  assert.deepEqual(o.only, ['wk_hound', 'registrar']);
  assert.equal(o.out, 'x'); assert.equal(o.bg, '#112233');
  for (const bad of [['a', 'b'], ['--only'], ['--only', ','], ['--out'], ['--bg', 'red'], ['--only', 'a', '--only', 'b']]) {
    assert.throws(() => parseReelArgs(bad), Error, bad.join(' '));
  }
  assert.match(USAGE, /--only/);
});
