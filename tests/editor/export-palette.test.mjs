// R-DEVX-3: the exporter covers every actor's states, including a state with more than the Art
// Editor's 62 palette colours (the Stitch Matron's thread/lunge frames): it keeps the 62 most-used
// colours, merges the excess into the nearest kept colour, reports the merge and emits a valid,
// pixel-verified Art Editor import instead of failing on palette overflow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCast, allSheets } from '../../tools/works/art/cast.mjs';
import { installDom } from '../../tools/works/art/pixel-canvas.mjs';
import { decodePng } from '../../tools/works/art/png.mjs';
import { exportState } from '../../.agents/skills/jump-enemy-art/scripts/export.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, '.agents/skills/jump-enemy-art/scripts/export.mjs');

test('enemy export: every sheet and state exports within 62 colours, merging overflow (R-DEVX-3)', async () => {
  const cast = await loadCast();
  const sheets = { ...allSheets(cast), ...cast.b3Sheets };
  installDom();
  const { frameCanvas } = await import('../../editor/shared/common.js');
  let matronThread = null;
  for (const [id, sh] of Object.entries(sheets)) {
    for (const [state, count] of Object.entries(sh.states)) {
      const r = exportState(sh, { state, frameState: state, count, fps: 12 }, frameCanvas, id);
      assert.equal(r.frames.length, count, `${id}.${state}: all frames exported`);
      const colours = Object.keys(r.palette).length - 1;
      assert.ok(colours >= 1 && colours <= 62, `${id}.${state}: ${colours} palette colours <= 62`);
      if (id === 'matron' && state === 'thread') matronThread = r;
    }
  }
  assert.ok(matronThread, 'matron thread exported');
  assert.equal(Object.keys(matronThread.palette).length - 1, 62, 'matron thread fits 62 colours');
  assert.equal(matronThread.merged, 2, 'matron thread reports its two merged colours');
});

test('enemy export: matron exports from the CLI with a valid JSON + PNGs (R-DEVX-3)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-export-matron-'));
  try {
    const r = spawnSync(process.execPath, [CLI, 'matron', '--out', dir], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /40 frames verified \(5 sprites\)/);
    assert.match(r.stdout, /merged into nearest/);
    const files = readdirSync(dir);
    assert.ok(files.includes('matron.json'));
    assert.ok(files.includes('thread0.png'));
    const json = JSON.parse(readFileSync(join(dir, 'matron.json'), 'utf8'));
    for (const [key, sp] of Object.entries(json.sprites)) {
      const colours = Object.keys(sp.palette).filter(k => sp.palette[k] !== null).length;
      assert.ok(colours <= 62, `${key}: ${colours} colours <= 62`);
    }
    assert.equal(json.sprites.matron_thread.frames.length, 8);
    const png = decodePng(readFileSync(join(dir, 'thread0.png')));
    assert.equal(png.width, 162); assert.equal(png.height, 128);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
