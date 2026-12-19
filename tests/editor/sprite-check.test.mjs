// QA campaign 2 (D2-14): tools/works/sprite-check-works.mjs must derive its sprite list
// from the game's own sprites (js/sprites/works.js) instead of a stale hardcoded table,
// so adding a sprite never breaks the checker before it checks anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-sprite-check-'));
  mkdirSync(join(dir, 'js/sprites'), { recursive: true });
  mkdirSync(join(dir, 'tools/works'), { recursive: true });
  cpSync(join(ROOT, 'js/sprites/works.js'), join(dir, 'js/sprites/works.js'));
  cpSync(join(ROOT, 'tools/works/sprite-check-works.mjs'), join(dir, 'tools/works/sprite-check-works.mjs'));
  const run = () => spawnSync(process.execPath, ['tools/works/sprite-check-works.mjs'], { cwd: dir, encoding: 'utf8' });
  return { dir, run, done: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}

test('tools QA2: sprite-check-works validates every sprite present, including new ones (D2-14)', () => {
  const s = sandbox();
  try {
    const r = s.run();
    assert.equal(r.status, 0, `checker passes on the current tree:\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /Validated \d+ sprites and \d+ frames/, 'reports what it validated');
    assert.ok(existsSync(join(s.dir, 'dist/works/art/sheet-batch1.png')), 'writes the contact sheet');
    // A brand-new sprite joins the check automatically (no table to update).
    const file = join(s.dir, 'js/sprites/works.js');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\nwindow.SPRITES.wk_probe_extra = { palette: { '.': null, x: '#112233' }, frames: [['xx', 'x.']] };\n`);
    const r2 = s.run();
    assert.equal(r2.status, 0, `checker picks up a new sprite:\n${r2.stdout}${r2.stderr}`);
    assert.match(r2.stdout, /wk_probe_extra/, 'names the new sprite in its output');
    // A malformed new sprite is still caught, by structure rather than by name.
    writeFileSync(file, `${readFileSync(file, 'utf8')}\nwindow.SPRITES.wk_probe_broken = { palette: { '.': null }, frames: [['abc', 'x']] };\n`);
    const r3 = s.run();
    assert.notEqual(r3.status, 0, 'checker refuses a ragged frame');
  } finally {
    s.done();
  }
});
