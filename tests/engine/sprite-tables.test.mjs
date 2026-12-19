// DEVX-12: one table (js/core/sprite-defaults.js) feeds both the game's baked sprite defaults
// (js/core/art.js) and tools/sprite-sheet.mjs, and the chapter sprite script must match it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { ART_DEFAULTS, CHAPTER_SPRITE_DEFAULTS } from '../../js/core/sprite-defaults.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

function loadSprites(files) {
  const ctx = createContext({ window: {} });
  for (const file of files) {
    runInContext(readFileSync(join(ROOT, 'js/sprites', file), 'utf8'), ctx, { filename: file });
  }
  return ctx.window.SPRITES;
}

test('sprite tables: chapter.js agrees with CHAPTER_SPRITE_DEFAULTS and ART_DEFAULTS (DEVX-12)', () => {
  const base = loadSprites(['base.js']);
  const all = loadSprites(['base.js', 'chapter.js']);
  const chapterKeys = Object.keys(all).filter(k => !Object.hasOwn(base, k)).sort();
  assert.deepEqual(chapterKeys, Object.keys(CHAPTER_SPRITE_DEFAULTS).sort(),
    'chapter.js sprites and CHAPTER_SPRITE_DEFAULTS (js/core/sprite-defaults.js) must list the same keys');
  for (const [key, [w, h, count]] of Object.entries(CHAPTER_SPRITE_DEFAULTS)) {
    assert.deepEqual(ART_DEFAULTS[key], CHAPTER_SPRITE_DEFAULTS[key], `${key}: ART_DEFAULTS must share the chapter default`);
    const { frames } = all[key];
    assert.equal(frames.length, count, `${key}: frame count`);
    for (const [i, frame] of frames.entries()) {
      assert.equal(frame.length, h, `${key} frame ${i + 1}: height`);
      for (const row of frame) assert.equal(row.length, w, `${key} frame ${i + 1}: width`);
    }
  }
  // The two consumers read the shared module rather than keeping their own copies of the table.
  const artSource = readFileSync(join(ROOT, 'js/core/art.js'), 'utf8');
  assert.match(artSource, /from '\.\/sprite-defaults\.js'/, 'js/core/art.js imports ART_DEFAULTS from sprite-defaults.js');
  assert.doesNotMatch(artSource, /\bch_tile_wall\s*:/, 'js/core/art.js does not carry its own chapter table');
  const toolSource = readFileSync(join(ROOT, 'tools/sprite-sheet.mjs'), 'utf8');
  assert.match(toolSource, /CHAPTER_SPRITE_DEFAULTS/, 'tools/sprite-sheet.mjs reads the chapter table from sprite-defaults.js');
  assert.doesNotMatch(toolSource, /\bch_tile_wall\s*:/, 'tools/sprite-sheet.mjs has no hard-coded chapter table');
});

test('sprite tables: sprite-sheet.mjs fails when chapter.js or the shared table drifts (DEVX-12)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-sprite-tables-'));
  try {
    for (const d of ['js/sprites', 'js/core', 'tools']) mkdirSync(join(dir, d), { recursive: true });
    for (const f of ['tools/sprite-sheet.mjs', 'js/core/sprite-defaults.js', 'js/sprites/base.js', 'js/sprites/chapter.js']) {
      cpSync(join(ROOT, f), join(dir, f));
    }
    const run = () => spawnSync(process.execPath, ['tools/sprite-sheet.mjs'], { cwd: dir, encoding: 'utf8' });
    const good = run();
    assert.equal(good.status, 0, `current tables pass:\n${good.stdout}${good.stderr}`);

    const chapterFile = join(dir, 'js/sprites/chapter.js');
    const chapter = readFileSync(chapterFile, 'utf8');
    writeFileSync(chapterFile, chapter.replace('Object.assign(window.SPRITES, {',
      "Object.assign(window.SPRITES, {\n  ch_probe_drift: { palette: { '.': null }, frames: [['.']] },"));
    const added = run();
    assert.notEqual(added.status, 0, 'a chapter sprite missing from the shared table is refused');
    assert.match(added.stderr, /ch_probe_drift|chapter sprite keys/, 'names the drifted sprite table');
    writeFileSync(chapterFile, chapter);

    const defaultsFile = join(dir, 'js/core/sprite-defaults.js');
    const defaults = readFileSync(defaultsFile, 'utf8');
    writeFileSync(defaultsFile, defaults.replace('ch_tile_wall: [16, 16, 4,', 'ch_tile_wall: [16, 16, 3,'));
    const changed = run();
    assert.notEqual(changed.status, 0, 'a shared-table frame count that disagrees with chapter.js is refused');
    assert.match(changed.stderr, /ch_tile_wall.*frame count/, 'names the drifted sprite');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
