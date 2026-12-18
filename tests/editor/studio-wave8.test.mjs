// Wave 8 (V5-content-3/4/5): empty names get a visible stand-in on every save, and a reload draft
// gives back everything an editor needs to finish its work. studio-wave8.browser.test.mjs drives
// the same fixes with real keys; these run without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fillEmptyName } from '../../editor/shared/name-box.js';
import { saveEnemiesWithCopies } from '../../editor/shared/save-paths.js';

const srcOf = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const box = value => ({ value, selected: false, select() { this.selected = true; } });

test('V5-content-4/5: an empty or blank name box shows the stand-in name; a typed one is left alone', () => {
  for (const empty of ['', '   ']) {
    const b = box(empty);
    assert.equal(fillEmptyName(b, 'Boss', { activeElement: null }), true);
    assert.equal(b.value, 'Boss');
    assert.equal(b.selected, false, 'a box without the focus is not selected');
  }
  const typed = box('Ogre');
  assert.equal(fillEmptyName(typed, 'Enemy', { activeElement: typed }), false);
  assert.equal(typed.value, 'Ogre');
  assert.equal(fillEmptyName(null, 'Enemy', { activeElement: null }), false, 'no box on screen');
});

test('V5-content-5: the focused box is selected, so typing on replaces the stand-in name', () => {
  const b = box('');
  fillEmptyName(b, 'Enemy', { activeElement: b });
  assert.equal(b.selected, true);
});

const fakeSaver = () => {
  const calls = [];
  return { calls, save: async (extra, opts) => { calls.push({ extra, opts }); return { ok: true }; } };
};

test('NEW-studio-1: a copied drawing no save has taken rides over the newest saved drawings', async () => {
  const saver = fakeSaver();
  await saveEnemiesWithCopies(saver, { my_copy: { n: 1 } }, { theirs: { n: 2 } });
  assert.deepEqual(saver.calls, [{
    extra: { sprites: { theirs: { n: 2 }, my_copy: { n: 1 } } },
    opts: { extraBase: { sprites: { theirs: { n: 2 } } } },
  }]);
});

test('NEW-studio-1: a name saved meanwhile keeps the saved drawing, and no drawings means a plain save', async () => {
  const saver = fakeSaver();
  await saveEnemiesWithCopies(saver, { taken: { n: 1 } }, { taken: { n: 2 } });
  await saveEnemiesWithCopies(saver);
  assert.deepEqual(saver.calls, [{ extra: undefined, opts: undefined }, { extra: undefined, opts: undefined }]);
});

test('Wave 8 wiring: both foe editors fill the name box on save, and Texts and Art restore their drafts', () => {
  const enemies = srcOf('editor/enemies/enemies.js');
  assert.match(enemies, /fillEmptyName\(\$\('#foeName'\), 'Enemy'\)[\s\S]*?const mark = edits;/, 'Enemies names the foe before it marks what it sends');
  const bosses = srcOf('editor/bosses/bosses.js');
  assert.match(bosses, /async function save\([^)]*\) \{\s*settleNames\(\);/, 'every Bosses save settles the names first');
  assert.match(srcOf('editor/texts/texts.js'), /for \(const s of DRAFT_SECTIONS\) if \(adoptedDraft\.sections\[s\]\) data\[s\] = adoptedDraft\.sections\[s\];/, 'Texts restores the drafted rooms and copies');
  const art = srcOf('editor/art/art.js');
  assert.match(art, /gone: \[\.\.\.gone\]/, 'the Art draft keeps what was deleted');
  assert.match(art, /Object\.assign\(renamed, x\.renamed\)/, 'the Art draft keeps what was renamed');
});
