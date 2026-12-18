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
    opts: { extraBase: { sprites: { theirs: { n: 2 } } }, deferWarnings: true },
  }], 'the copy rides over the newest drawings, deferring warnings to the combined toast (wave 11)');
});

test('NEW-studio-1: a name saved meanwhile keeps the saved drawing, and no drawings means a plain save', async () => {
  const saver = fakeSaver();
  await saveEnemiesWithCopies(saver, { taken: { n: 1 } }, { taken: { n: 2 } });
  await saveEnemiesWithCopies(saver);
  assert.deepEqual(saver.calls, [{ extra: {}, opts: { deferWarnings: true } }, { extra: {}, opts: { deferWarnings: true } }], 'both take the plain save path (no copied drawing rides along), deferring warnings to the combined toast (wave 11)');
});

test('Wave 8 wiring: both foe editors fill the name box on save, and Texts and Art restore their drafts', () => {
  const enemies = srcOf('editor/enemies/enemies.js');
  assert.match(enemies, /fillEmptyName\(\$\('#foeName'\), 'Enemy'\)[\s\S]*?const mark = edits;/, 'Enemies names the foe before it marks what it sends');
  const bosses = srcOf('editor/bosses/bosses.js');
  assert.match(bosses, /async function saveNow\([^)]*\) \{\s*settleNames\(\);/, 'every Bosses save settles the names first (saveNow is the queued save body, wave 11)');
  // V6-content-1: settling inside save() must not queue a second identical auto-save.
  assert.match(bosses, /if \(auto && !settlingName\) auto\.poke\(\);/, 'Bosses: settling does not poke auto-save');
  assert.match(bosses, /settlingName = !saving;\s*markDirty\(\); settlingName = false;/, 'Bosses: settleNames suppresses the poke only for the save that carries it');
  assert.match(enemies, /if \(v && auto && !settlingName\) auto\.poke\(\);/, 'Enemies: settling does not poke auto-save');
  assert.match(enemies, /settlingName = true; commit\(\{ name: 'Enemy' \}\); settlingName = false;/, 'Enemies: the filled name is committed without poking');
  assert.match(srcOf('editor/texts/texts.js'), /for \(const s of DRAFT_SECTIONS\) if \(adoptedDraft\.sections\[s\]\) data\[s\] = adoptedDraft\.sections\[s\];/, 'Texts restores the drafted rooms and copies');
  const art = srcOf('editor/art/art.js');
  assert.match(art, /gone: \[\.\.\.gone\]/, 'the Art draft keeps what was deleted');
  assert.match(art, /Object\.assign\(renamed, x\.renamed\)/, 'the Art draft keeps what was renamed');
});

test('V5-beginner-7: sizeFit says one of bigger or smaller, counted from the body', async () => {
  const { sizeFit } = await import('../../editor/shared/foe-core.js');
  assert.match(sizeFit([64, 64], [16, 16], 'Husk').text, /the Husk's is 16 × 16 — yours will look about 4× bigger than its body\./);
  assert.match(sizeFit([4, 4], [16, 8], 'Husk').text, /about 2× smaller than its body\./, 'the nearer side decides, as before');
  assert.equal(sizeFit([4, 4], [16, 16], 'Husk').odd, true);
  assert.deepEqual(sizeFit([16, 12], [16, 16], 'Husk'), { odd: false, text: 'Drawing 16 × 12 — about the same size as the body it fights with.' });
});

test('V6-beginner-3 wiring: move cards and addMove are Boss-only, with no false “was a boss” history', () => {
  const bosses = srcOf('editor/bosses/bosses.js');
  const addMove = bosses.slice(bosses.indexOf('function addMove'), bosses.indexOf('function renderPhases'));
  assert.match(addMove, /foeTier\(f\) !== 'boss'/, 'addMove checks the tier');
  assert.ok(addMove.indexOf("!== 'boss'") < addMove.indexOf('editFight'), 'the check comes before any fight edit');
  const palette = bosses.slice(bosses.indexOf('function renderPalette'), bosses.indexOf('function addMove'));
  assert.match(palette, /foeTier/, 'the palette itself is tier-aware, not only the click handler');
  assert.doesNotMatch(bosses, /from when it was a boss/, 'a saved plan on a mini-boss is not claimed to be a leftover from boss days');
});

test('V5-beginner-11: whileLocked locks its parts until the work is done, and turns away a second press', async () => {
  const { whileLocked } = await import('../../editor/shared/form-lock.js');
  const parts = [{ inert: false, style: { opacity: '' } }, { inert: false, style: { opacity: '' } }];
  let finish, runs = 0;
  const first = whileLocked(parts, () => { runs++; return new Promise(done => { finish = done; }); });
  assert.deepEqual(parts.map(p => p.inert), [true, true]);
  await whileLocked(parts, async () => { runs++; });
  assert.equal(runs, 1);
  finish('made');
  assert.equal(await first, 'made');
  assert.deepEqual(parts.map(p => [p.inert, p.style.opacity]), [[false, ''], [false, '']]);
  await assert.rejects(whileLocked(parts, async () => { throw new Error('no'); }));
  assert.deepEqual(parts.map(p => p.inert), [false, false], 'a failure unlocks too');
});
