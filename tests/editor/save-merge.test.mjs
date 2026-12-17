// Two editors saving at once (ART-9): editor/shared/save-merge.js merges shared sections entry
// by entry (base = what this editor last loaded/saved, ours = its copy, latest = saved now), and
// the Art, Enemies and Boss editors save through common.js's sectionSaver.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeSection, mergeSections, adoptSaved, adoptSavedDetailed, applyInPlace, conflictText, sameValue } from '../../editor/shared/save-merge.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');
const clone = o => JSON.parse(JSON.stringify(o));

test('ART-9: mergeSection keeps another editor\'s additions/edits/deletions, ours for our own edits, reports true conflicts', () => {
  const base = { 1: { hp: 3 }, 2: { hp: 3 }, 3: { hp: 3 }, 4: { hp: 3 } };
  const latest = { 1: { hp: 3 }, 2: { hp: 4 }, 3: { hp: 5 }, 5: { hp: 6 } }; // deleted 4, added 5
  const ours = { 1: { hp: 7 }, 2: { hp: 3 }, 3: { hp: 5 }, 4: { hp: 3 } }; // changed 1, coincidentally same 3
  const r = mergeSection(latest, ours, base);
  assert.deepEqual(r.value, {
    1: { hp: 7 }, // changed only here
    2: { hp: 4 }, // changed only there
    3: { hp: 5 }, // both changed to the same thing: no conflict
    5: { hp: 6 }, // added there
  });
  assert.deepEqual(r.conflicts, [], 'no conflict for one-sided or identical changes');

  // Both changed one entry differently: ours is what the person is looking at; kids/saved reported.
  const both = mergeSection(latest, { ...ours, 2: { hp: 9 } }, base);
  assert.equal(both.value[2].hp, 9, 'ours wins a real conflict');
  assert.deepEqual(both.conflicts, [{ key: '2', kept: 'ours' }]);

});

test('ART-9: deleted-here but changed-there keeps the saved entry and says so; deleted-there stays deleted', () => {
  const base = { 1: { hp: 3 }, 2: { hp: 3 } };
  const latest = { 1: { hp: 9 } }; // 2 deleted there; 1 changed there
  const ours = { 2: { hp: 3 } }; // 1 deleted here; 2 unchanged here
  const r = mergeSection(latest, ours, base);
  assert.deepEqual(r.value, { 1: { hp: 9 } }, '2 is deleted there; 1 deleted here but changed there is kept');
  assert.deepEqual(r.conflicts, [{ key: '1', kept: 'theirs' }], 'deletion here vs change there is reported; deletion there vs unchanged here is not');

  const changedThereDeletedHere = mergeSection({ 1: { hp: 9 } }, {}, { 1: { hp: 3 } });
  assert.deepEqual(changedThereDeletedHere.value, { 1: { hp: 9 } }, 'the changed one is kept');
  assert.deepEqual(changedThereDeletedHere.conflicts, [{ key: '1', kept: 'theirs' }]);

  const changedHereDeletedThere = mergeSection({}, { 1: { hp: 7 } }, { 1: { hp: 3 } });
  assert.deepEqual(changedHereDeletedThere.value, { 1: { hp: 7 } }, 'our newer edit is kept');
  assert.deepEqual(changedHereDeletedThere.conflicts, [{ key: '1', kept: 'ours' }]);
});

test('ART-9: mergeSections leaves sections with no base whole and prefixes conflicts by section', () => {
  const base = { foes: { 1: { hp: 1 } }, sprites: { tree: { frames: [['a']] } } };
  const ours = { foes: { 1: { hp: 2 } }, sprites: { tree: { frames: [['b']] } }, scenery: { A9: { items: [] } } };
  const latest = { foes: { 1: { hp: 3 }, 2: { hp: 1 } }, sprites: { tree: { frames: [['c']] } }, scenery: { A1: { items: [] } } };
  const r = mergeSections(latest, ours, base);
  assert.equal(r.sections.foes[1].hp, 2);
  assert.equal(r.sections.foes[2].hp, 1, 'newer foe from the other editor kept');
  assert.equal(r.sections.sprites.tree.frames[0][0], 'b');
  assert.deepEqual(r.sections.scenery, { A9: { items: [] } }, 'a section without a base is still saved whole');
  assert.deepEqual(r.conflicts, [
    { section: 'foes', key: '1', kept: 'ours' },
    { section: 'sprites', key: 'tree', kept: 'ours' },
  ]);
  assert.match(conflictText(r.conflicts), /enemy 1.*drawing tree/s);
  assert.match(conflictText([{ section: 'foes', key: '2', kept: 'theirs' }]), /enemy 2.*changed in another editor/);
  assert.equal(conflictText([]), '');
});

test('ART-9: the real two-editor race — Art editor saves stale foes after Enemies/Bosses saved newer ones', () => {
  const enemies = { foes: { 1: { name: 'Old', hp: 3 } }, sprites: { mine: { palette: { a: '#ff0000' }, frames: [['aa']] } }, blocks: {}, reskins: {} };
  const artBase = clone(enemies); // Art opened here
  const latest = clone(enemies); // Enemies editor saved a new enemy meanwhile
  latest.foes[2] = { name: 'New Foe', hp: 4 };
  latest.foes[1].hp = 5;
  const artOurs = clone(artBase); // Art edited its drawing only
  artOurs.sprites.mine.palette.a = '#00ff00';
  const merged = mergeSections(latest, artOurs, artBase);
  assert.equal(merged.sections.foes[2].name, 'New Foe', 'the other editor\'s new enemy is not overwritten');
  assert.equal(merged.sections.foes[1].hp, 5, 'the other editor\'s enemy edit is kept too');
  assert.equal(merged.sections.sprites.mine.palette.a, '#00ff00', 'the Art editor\'s own edit is saved');
  assert.deepEqual(merged.conflicts, [], 'nothing conflicted: different entries');

  // If both changed the same enemy, the Art editor keeps its version and warns.
  const both = clone(artBase); both.foes[1].hp = 9;
  const conflict = mergeSections(latest, both, artBase);
  assert.equal(conflict.sections.foes[1].hp, 9);
  assert.equal(conflict.sections.foes[2].name, 'New Foe');
  assert.deepEqual(conflict.conflicts, [{ section: 'foes', key: '1', kept: 'ours' }]);
});

test('ART-9: adoptSaved brings in saved entries while keeping edits made during the save; applyInPlace keeps entry objects', () => {
  const sent = { foes: { 1: { hp: 1 }, 2: { hp: 1 } }, sprites: { a: { frames: [['a']] } } };
  const saved = { foes: { 1: { hp: 2 }, 2: { hp: 1 }, 3: { hp: 1 } }, sprites: { a: { frames: [['b']] }, b: { frames: [['b']] } } };
  const mine = { foes: { 1: { hp: 9 }, 2: { hp: 1 } }, sprites: { a: { frames: [['a']] } } };
  const adopted = adoptSaved(mine, sent, saved);
  assert.equal(adopted.foes[1].hp, 9, 'edited here while the save was in flight');
  assert.equal(adopted.foes[3].hp, 1, 'added there while the save was in flight');
  assert.equal(adopted.sprites.a.frames[0][0], 'b', 'changed there, untouched here');
  assert.equal(adopted.sprites.b.frames[0][0], 'b', 'added there');
  assert.equal(sameValue({ a: 1, b: [2, { c: 3, d: 4 }] }, { b: [2, { d: 4, c: 3 }], a: 1 }), true, 'object key order does not matter');

  const data = { foes: { 1: { hp: 1 } }, sprites: { keep: { x: 1 }, gone: { x: 1 } }, scenery: { A9: { items: [] } } };
  const keepRef = data.sprites.keep, sceneryRef = data.scenery;
  applyInPlace(data, { foes: { 1: { hp: 1 } }, sprites: { keep: { x: 1 }, added: { x: 2 } }, scenery: { A9: { items: [] } } });
  assert.equal(data.sprites.keep, keepRef, 'unchanged entry keeps the same object');
  assert.equal(data.sprites.keep, keepRef, 'unchanged entry untouched');
  assert.equal(data.scenery, sceneryRef, 'section object kept');
  assert.equal(data.sprites.gone, undefined, 'deleted entry removed');
  assert.deepEqual(data.sprites.added, { x: 2 }, 'new entry added');
});

test('PER-1: adoptSaved keeps an in-flight deletion (and reports it), instead of resurrecting the saved entry', () => {
  // sent {1:v0}, another editor saved {1:v1} meanwhile, and this editor deleted 1 while
  // its save was in flight. The deletion is the newest local intent: it must stay deleted
  // locally (the saved v1 is safe on disk and in History until the next save merges it).
  const adopted = adoptSaved({ foes: {} }, { foes: { 1: { v: 0 } } }, { foes: { 1: { v: 1 } } });
  assert.deepEqual(adopted, { foes: {} }, 'the entry deleted during the save stays deleted in the editor copy');
  // An in-flight edit likewise wins over the saved change, and untouched entries take saved.
  const edited = adoptSaved(
    { foes: { 1: { v: 9 }, 2: { v: 0 } } },
    { foes: { 1: { v: 0 }, 2: { v: 0 } } },
    { foes: { 1: { v: 1 }, 2: { v: 5 }, 3: { v: 7 } } },
  );
  assert.deepEqual(edited.foes, { 1: { v: 9 }, 2: { v: 5 }, 3: { v: 7 } });
  // The both-changed cases come back as conflicts the saver can show (kept: ours).
  const detailed = adoptSavedDetailed(
    { foes: { 2: { v: 0 } } },
    { foes: { 1: { v: 0 }, 2: { v: 0 } } },
    { foes: { 1: { v: 1 }, 2: { v: 5 } } },
  );
  assert.deepEqual(detailed.value, { foes: { 2: { v: 5 } } }, 'in-flight deletion kept, untouched entry takes saved');
  assert.deepEqual(detailed.conflicts, [{ section: 'foes', key: '1', kept: 'ours' }]);
});

test('ART-9: Art, Enemies and Boss editors save through the merged sectionSaver and saveSections accepts a base', () => {
  const common = srcOf('editor/shared/common.js');
  assert.match(common, /export async function saveSections\(sections, \{ check = false, editor = null, base = null, renames = null, renamedBlocks = null, recreated = null, gens = null \} = \{\}\)/, 'saveSections takes the base, rename maps, drawings drawn again and the loaded generations');
  assert.match(common, /const payload = base \? \{ sections: clone\(sections\), base: clone\(base\), check \} : \{ sections: clone\(sections\), check \};/, 'saveSections sends sections (+ base) for the server-side atomic merge (R-ART-2)');
  assert.match(common, /payload\.renames = clone\(renames\)/, 'saveSections sends the drawing rename map (R-ROOMDATA-7)');
  assert.match(common, /return base \? \{ \.\.\.result, sections: result\.sections \?\? clone\(sections\), conflicts: result\.conflicts \|\| \[\] \} : result;/, 'saveSections returns the server merged sections and conflicts');
  assert.match(srcOf('tools/serve.mjs'), /async function mergeSaved\(sections, base, renames, renamedBlocks, \{ gens = null, recreated = null \} = \{\}\)[\s\S]*?mergeSections\(latest, sections, base, \{ renames: optsRenames, renamedBlocks: optsBlocks, reused, identityChecked \}\)/, 'the dev server merges inside its serialised save queue (R-ART-2, R-ROOMDATA-7)');
  assert.match(srcOf('tools/serve.mjs'), /merged = await mergeSaved\(body\.sections, body\.base, body\.renames, body\.renamedBlocks, \{/, 'the merge runs inside the busy save step');
  assert.match(common, /export function sectionSaver\(names, get\)/, 'sectionSaver is shared');
  const paths = srcOf('editor/shared/save-paths.js');
  assert.match(paths, /sectionSaver\(\['sprites', 'foes', 'blocks', 'reskins'\], getData\)/, 'Art editor merges its sections');
  assert.match(paths, /saveArtEditor\(saver, latest, renamed, renamedBlocks, recreated = \[\]\)/, 'Art editor save path exists');
  assert.match(srcOf('editor/art/art.js'), /artSaver\(\(\) => data\)/, 'Art editor creates its saver through the shared path');
  assert.match(srcOf('editor/art/art.js'), /saveArtEditor\(saver, latest, renamed, renamedBlocks, recreated\)/, 'Art editor saves through the shared path');
  assert.match(paths, /sectionSaver\(\['foes'\], getData\)/, 'Enemies/Bosses editors merge foes');
  assert.match(paths, /saveEnemiesEditor\(saver\)/, 'Enemies editor save path exists');
  assert.match(paths, /saveBossesEditor\(saver\)/, 'Boss editor save path exists');
  assert.match(srcOf('editor/enemies/enemies.js'), /enemiesSaver\(\(\) => data\)/, 'Enemies editor uses its shared saver');
  assert.match(srcOf('editor/enemies/enemies.js'), /saveEnemiesEditor\(saver\)/, 'Enemies editor saves through its shared path');
  assert.match(srcOf('editor/bosses/bosses.js'), /bossesSaver\(\(\) => data\)/, 'Boss editor uses its shared saver');
  assert.match(srcOf('editor/bosses/bosses.js'), /saveBossesEditor\(saver\)/, 'Boss editor saves through its shared path');
});
