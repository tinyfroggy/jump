// Campaign 6 editor findings E6-7..E6-12: the preview gate (editor/shared/share.js), the
// author/save gate (tools/works/custom-apply.mjs via tools/works/author-works.mjs in a
// throwaway copy), the Art editor import (editor/art/art-logic.js), the Text editor logic
// (editor/texts/texts-core.js) and the Enemies editor (editor/enemies/enemies.js) must agree
// and must not silently lose or rewrite valid data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateShareData, stripPersonal } from '../../editor/shared/share.js';
import { importArtSections } from '../../editor/art/art-logic.js';
import { collectTexts } from '../../editor/texts/texts-core.js';
import { normalizeFoe, foeToSave } from '../../editor/enemies/enemies.js';
import { mergeWork } from '../../editor/shared/merge.js';
import { RECTS } from '../../js/works/world/layout.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const SHIPPED = Object.keys(RECTS);
const OPTS = { shippedRooms: SHIPPED, knownRooms: SHIPPED, knownSprites: [], knownBlocks: [], knownFoes: [], knownWorldStarts: [] };
const ART = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });

// The author tool in a throwaway copy of js/ + tools/ (the custom.test.mjs pattern).
function authorCheck(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c6b-'));
  try {
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
    try {
      const out = execFileSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
      return { ok: true, out };
    } catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('E6-7: non-array scenery items are refused by the author gate, not silently dropped (and mergeWork names them)', () => {
  const data = { ...structuredClone(EMPTY), scenery: { A2: { items: 'oops', tiles: 5 } } };
  // The preview gate already refuses this shape.
  assert.ok(validateShareData(data, OPTS).length > 0, 'preview gate refuses non-array scenery items');
  const r = authorCheck(data);
  assert.equal(r.ok, false, `author gate refuses: ${r.out}`);
  assert.match(r.out, /scenery A2.*items must be a list/);
  assert.match(r.out, /scenery A2.*tiles must be a list of named blocks/);
  // Merging the same shape in names what was left out instead of silently emptying it.
  const m = mergeWork(structuredClone(EMPTY), structuredClone(data));
  assert.deepEqual(m.data.scenery.A2.items, []);
  assert.ok(m.notes.some(n => /A2/.test(n) && /picture|items/i.test(n)), `merge notes name the dropped pictures: ${JSON.stringify(m.notes)}`);
});
