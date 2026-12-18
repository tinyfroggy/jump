// Wave 4 delete-recovery regressions (V2-coverage-5/6): Art delete is one undo step restoring
// the drawing (not the previous edit of another drawing), Enemies/Bosses share the Ctrl+Z trash
// pattern, and Art's copy-a-sprite picker names sprites in human words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHistory } from '../../editor/art/art-history.js';
import { makeDeleteTrash } from '../../editor/shared/common.js';

const artJs = readFileSync(new URL('../../editor/art/art.js', import.meta.url), 'utf8');
const enemiesJs = readFileSync(new URL('../../editor/enemies/enemies.js', import.meta.url), 'utf8');
const bossesJs = readFileSync(new URL('../../editor/bosses/bosses.js', import.meta.url), 'utf8');

function memHist() {
  const store = { a: JSON.stringify({ v: 'a1' }), b: JSON.stringify({ v: 'b1' }) };
  const hist = createHistory({ read: n => (n in store ? store[n] : null), write: (n, j) => { if (j === null) delete store[n]; else store[n] = j; } });
  return { store, hist };
}

test('V2-5 Art: undo after a delete restores the deleted drawing, not an earlier edit elsewhere', () => {
  const { store, hist } = memHist();
  // Edit A (a paint stroke), then delete B as its own begin→change→commit action.
  hist.begin('a'); store.a = JSON.stringify({ v: 'a2' }); hist.commit();
  hist.begin('b'); delete store.b; hist.commit();
  assert.equal(store.b, undefined);
  // Ctrl+Z is the global latest step (stepLatest): it must bring B back, leaving A's edit alone.
  assert.deepEqual(hist.stepLatest(false), ['b']);
  assert.equal(store.b, JSON.stringify({ v: 'b1' }), 'the deleted drawing is back');
  assert.equal(store.a, JSON.stringify({ v: 'a2' }), 'the earlier edit of A was NOT undone instead');
  // Redo deletes it again; undo again restores it. Then the next undo reaches A's edit.
  assert.deepEqual(hist.stepLatest(true), ['b']);
  assert.equal(store.b, undefined);
  assert.deepEqual(hist.stepLatest(false), ['b']);
  assert.deepEqual(hist.stepLatest(false), ['a']);
  assert.equal(store.a, JSON.stringify({ v: 'a1' }));
  assert.equal(hist.stepLatest(false), null, 'nothing left: null, never a wrong edit');
});

test('V2-5 Art: per-drawing step still never resurrects a deleted other drawing', () => {
  const { store, hist } = memHist();
  hist.begin('a', ['b']); store.a = JSON.stringify({ v: 'a2' }); store.b = JSON.stringify({ v: 'b2' }); hist.commit();
  hist.begin('b'); delete store.b; hist.commit();
  // Undoing in A (per-drawing API) puts A back and leaves B deleted, as designed (ART-3 era rule).
  assert.deepEqual(hist.step('a', false), ['a']);
  assert.equal(store.b, undefined);
});

test('V2-5 shared trash: stash → Ctrl+Z restores once; shift/typing/plain keys do not', () => {
  const notes = [], restored = [];
  const trash = makeDeleteTrash({
    label: 'Enemy 3 ("Probe")',
    canRestore: () => true,
    restore: e => restored.push(e),
    notify: t => notes.push(t),
  });
  const z = (over = {}) => ({ ctrlKey: true, key: 'z', shiftKey: false, preventDefault() {}, target: {}, ...over });
  assert.equal(trash.key(z()), false, 'nothing stashed yet');
  trash.stash({ glyph: '3' });
  assert.match(notes.at(-1), /Ctrl\+Z/, 'the toast names the way back');
  assert.equal(trash.key(z({ shiftKey: true })), false, 'Ctrl+Shift+Z is redo, not this');
  assert.equal(trash.key(z({ key: 'y' })), false);
  assert.equal(trash.key(z({ ctrlKey: false })), false, 'plain z types');
  assert.equal(trash.key(z()), true, 'Ctrl+Z handled');
  assert.deepEqual(restored, [{ glyph: '3' }]);
  assert.equal(trash.key(z()), false, 'restore happens once');
});

test('V2-5 shared trash: a taken-again key refuses honestly and clears', () => {
  const notes = [], restored = [];
  const trash = makeDeleteTrash({
    label: 'Boss "Probe"',
    canRestore: () => false,
    restore: e => restored.push(e),
    notify: t => notes.push(t),
  });
  trash.stash({ glyph: '4' });
  assert.equal(trash.key({ ctrlKey: true, key: 'Z', shiftKey: false, preventDefault() {}, target: {} }), true);
  assert.deepEqual(restored, [], 'not restored over the new occupant');
  assert.match(notes.at(-1), /not restored|taken/i);
});

test('V2-5 wiring: Enemies and Bosses stash deletes and bind Ctrl+Z; confirms name the way back', () => {
  for (const [src, label] of [[enemiesJs, 'Enemies'], [bossesJs, 'Bosses']]) {
    assert.match(src, /makeDeleteTrash/, `${label} uses the shared delete trash`);
    assert.match(src, /[Tt]rash\.stash/, `${label} stashes on delete`);
  }
  assert.match(enemiesJs, /deleted, and erased from[\s\S]{0,200}History/, 'placed erase-delete names History as the way back');
  assert.match(bossesJs, /Ctrl\+Z brings/, 'boss delete / fight-plan confirms name Ctrl+Z recovery');
  assert.doesNotMatch(bossesJs, /This cannot be undone/, 'no more false "cannot be undone" after a delete with recovery');
  assert.doesNotMatch(enemiesJs, /if \(!confirm\(`Delete enemy/, 'no native confirm for the unplaced enemy delete');
});

test('V3-content-3/6: draft adoption rebuilds global order and restores the delete trash', () => {
  assert.match(artJs, /hist\.adoptStacks/, 'Art draft adoption rebuilds the global order (Ctrl+Z promise kept)');
  assert.match(artJs, /deleteTrash \} \}/, 'Art draft persists the delete collateral');
  assert.match(enemiesJs, /trash: foeTrash\.pending/, 'Enemies draft persists its delete trash');
  assert.match(bossesJs, /trash: bossTrash\.pending/, 'Bosses draft persists its delete trash');
  assert.match(enemiesJs, /foeTrash\.restorePending/, 'Enemies adoption restores the trash');
  assert.match(bossesJs, /bossTrash\.restorePending/, 'Bosses adoption restores the trash');
});

test('V2-6: Art copy-a-sprite picker names sprites in human words, key as subtext', () => {
  assert.match(artJs, /humanSpriteName/, 'the picker uses words.js humanSpriteName');
  assert.match(artJs, /ae-sprite-name' \}, humanSpriteName\(k\)/, 'primary label is the human name');
  assert.match(artJs, /ae-sprite-size' \}, `\$\{k\} · \$\{sizeOf\(k\)\}`/, 'the bare key stays as subtext');
});
