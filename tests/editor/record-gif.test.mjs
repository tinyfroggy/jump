// DEVX-9: record.mjs checks ffmpeg before recording (with a clear install hint) and accepts --gif.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'tools/works/record.mjs');

test('record: missing ffmpeg fails fast before recording and names the install step (DEVX-9)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-record-'));
  const emptyBin = join(dir, 'bin'); mkdirSync(emptyBin);
  const out = join(dir, 'clips');
  try {
    const r = spawnSync(process.execPath, [CLI, 'a5-pistol', '--gif', '--out', out], {
      cwd: ROOT, encoding: 'utf8', timeout: 15000,
      env: { ...process.env, PATH: emptyBin, PLAYWRIGHT_CORE: '/nonexistent-record-pw', JUMP_URL: 'http://127.0.0.1:1/' },
    });
    const s = `${r.stdout}${r.stderr}`;
    assert.notEqual(r.status, 0, 'exits non-zero without ffmpeg');
    assert.match(s, /record: ffmpeg not found/);
    assert.match(s, /winget install Gyan\.FFmpeg/);
    assert.match(s, /apt install ffmpeg/);
    assert.match(s, /sprite-sheet\.mjs/);
    assert.equal(existsSync(out), false, 'no recording/output folder started');
    assert.doesNotMatch(s, /page\.goto|chromium|Executable doesn't exist/, 'ffmpeg check runs before any browser launch');
    assert.doesNotMatch(s, /\n\s+at\s+/, 'one plain line');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('record: --gif is accepted by the CLI parser before the ffmpeg check (DEVX-9)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-record-'));
  const emptyBin = join(dir, 'bin'); mkdirSync(emptyBin);
  try {
    const r = spawnSync(process.execPath, [CLI, 'a5-pistol', '--gif', '--out', join(dir, 'c')], {
      cwd: ROOT, encoding: 'utf8', timeout: 15000, env: { ...process.env, PATH: emptyBin },
    });
    assert.doesNotMatch(`${r.stdout}${r.stderr}`, /unknown option "--gif"/);
    assert.match(r.stderr, /ffmpeg not found/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
