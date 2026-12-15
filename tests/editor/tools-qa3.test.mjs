// QA campaign 3 (tools): D3-1..D3-12 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const run = (script, args = [], env = {}) => spawnSync(process.execPath, [script, ...args],
  { cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, ...env } });
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);

// D3-1: a tool invoked through a symlink (or a path needing URL encoding) must
// run its main block, not import silently and exit 0.
test('tools QA3: tools run when invoked via a symlink or an encoded path (D3-1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-main-'));
  try {
    const spaced = join(dir, 'space dir #1');
    mkdirSync(spaced, { recursive: true });
    const doorLink = join(spaced, 'door-audit-link.mjs');
    symlinkSync(join(ROOT, 'tools/works/door-audit.mjs'), doorLink);
    const door = run(doorLink);
    assert.equal(door.status, 0, `door-audit via symlink runs:\n${out(door).slice(0, 400)}`);
    assert.match(out(door), /gate|shutter/, 'door-audit printed its audit through the symlink');

    const analyzeLink = join(dir, 'analyze-link.mjs');
    symlinkSync(join(ROOT, 'tools/works/audio/analyze.mjs'), analyzeLink);
    const analyze = run(analyzeLink, [join(dir, 'no-such.wav')]);
    assert.notEqual(analyze.status, 0, 'analyze via symlink runs (and fails on the missing file)');
    assert.match(out(analyze), /no audio files/, `analyze named the problem:\n${out(analyze)}`);

    const traceLink = join(dir, 'trace-link.mjs');
    symlinkSync(join(ROOT, 'tools/capture/trace.mjs'), traceLink);
    const trace = run(traceLink, ['--json', '01-sword']);
    assert.equal(trace.status, 0, `trace via symlink runs:\n${out(trace).slice(0, 400)}`);
    assert.match(out(trace), /01-sword-independent/, 'trace printed the scenario through the symlink');

    // spoiler-map's main launches a browser; with a bogus PLAYWRIGHT_CORE it must
    // at least attempt that (a named playwright error) instead of exiting 0 silently.
    const spoilerLink = join(dir, 'spoiler-link.mjs');
    symlinkSync(join(ROOT, 'tools/works/spoiler-map.mjs'), spoilerLink);
    const spoiler = run(spoilerLink, [], { PLAYWRIGHT_CORE: '/nonexistent-playwright-core-qa3' });
    assert.notEqual(spoiler.status, 0, 'spoiler-map via symlink attempts its main block');
    assert.match(out(spoiler), /playwright-core not found/, `spoiler-map attempted chromium:\n${out(spoiler).slice(0, 400)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

