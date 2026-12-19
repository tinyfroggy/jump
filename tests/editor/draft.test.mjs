// Shared reload drafts (V2-coverage-1): the Rooms draft rules generalised for the other
// editors — kept while dirty in this browser only, adopted only when the saved data is
// still exactly what the draft was taken against, cleared by any successful save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snapshotOf, draftAdoptable, createDraftStore } from '../../editor/shared/draft.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const memStorage = () => {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    dump: () => [...m.entries()],
  };
};

test('V2-coverage-1: snapshotOf is key-order independent and only sees the picked sections', () => {
  const a = { foes: { 1: { name: 'A', hp: 3 } }, sprites: { x: 1 } };
  const b = { sprites: { x: 2 }, foes: { 1: { hp: 3, name: 'A' } } };
  assert.equal(snapshotOf(a, ['foes']), snapshotOf(b, ['foes']), 'same foes in any key order snapshot equal (sprites change ignored)');
  assert.notEqual(snapshotOf(a, ['foes']), snapshotOf({ foes: { 1: { name: 'A', hp: 4 } } }, ['foes']), 'a change inside the picked sections changes the snapshot');
  assert.equal(snapshotOf({}, ['foes']), snapshotOf({ foes: {} }, ['foes']), 'a missing section snapshots as empty');
});

test('V2-coverage-1: draftAdoptable needs an exact snapshot match and a sections object', () => {
  const good = { v: 1, savedSnapshot: 'abc', sections: { foes: {} } };
  assert.equal(draftAdoptable(good, 'abc'), true);
  assert.equal(draftAdoptable(good, 'abcd'), false, 'saved data moved on: stale draft loses');
  assert.equal(draftAdoptable(null, 'abc'), false);
  assert.equal(draftAdoptable('x', 'abc'), false);
  assert.equal(draftAdoptable({ savedSnapshot: 'abc' }, 'abc'), false, 'no sections: not adoptable');
  assert.equal(draftAdoptable({ savedSnapshot: 3, sections: {} }, '3'), false, 'snapshot must be a string');
});

test('V2-coverage-1: store round-trips, adopts only when fresh, stale drafts are cleared', () => {
  const storage = memStorage();
  const store = createDraftStore('jump-editor:draft:enemies', { storage, now: () => 4242 });
  assert.equal(store.adopt('snap1'), null, 'nothing kept yet');
  assert.equal(store.write({ savedSnapshot: 'snap1', sections: { foes: { 1: { name: 'Drafty' } } }, extra: { glyph: '1' } }), true);
  const adopted = store.adopt('snap1');
  assert.equal(adopted.sections.foes['1'].name, 'Drafty');
  assert.equal(adopted.extra.glyph, '1');
  assert.equal(adopted.ts, 4242);
  assert.equal(store.adopt('snap2'), null, 'saved data moved on since the draft: discarded');
  assert.equal(storage.getItem('jump-editor:draft:enemies'), null, 'stale draft removed');
  store.write({ savedSnapshot: 'snap3', sections: { foes: {} } });
  store.clear();
  assert.equal(store.read(), null, 'clear (a successful save) drops the draft');
});

test('V2-coverage-1: schedule debounces to the latest payload; clear cancels a pending write', async () => {
  const storage = memStorage();
  const store = createDraftStore('k', { storage, delay: 15 });
  store.schedule(() => ({ savedSnapshot: 's', sections: { foes: { v: 1 } } }));
  store.schedule(() => ({ savedSnapshot: 's', sections: { foes: { v: 2 } } }));
  await new Promise(r => setTimeout(r, 60));
  assert.equal(store.read().sections.foes.v, 2, 'only the latest payload was written');
  store.schedule(() => ({ savedSnapshot: 's', sections: { foes: { v: 3 } } }));
  store.clear();
  await new Promise(r => setTimeout(r, 60));
  assert.equal(store.read(), null, 'a save landing inside the debounce window cancels the pending draft write');
});

test('V2-coverage-1: a failing storage reports once and never throws into the editor', () => {
  let calls = 0;
  const bad = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
  const store = createDraftStore('k', { storage: bad, onFail: () => { calls++; } });
  assert.equal(store.write({ savedSnapshot: 's', sections: {} }), false);
  assert.equal(store.write({ savedSnapshot: 's', sections: {} }), false);
  assert.equal(calls, 1, 'the one-time plain warning fires once');
});

test('V2-coverage-1: every editor wires the shared draft store with its own key and clears it on save', () => {
  const cases = [
    ['editor/enemies/enemies.js', 'jump-editor:draft:enemies'],
    ['editor/bosses/bosses.js', 'jump-editor:draft:bosses'],
    ['editor/texts/texts.js', 'jump-editor:draft:texts'],
    ['editor/art/art.js', 'jump-editor:draft:art'],
  ];
  for (const [rel, key] of cases) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    assert.match(src, new RegExp(`createDraftStore\\('${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`), `${rel} creates its draft store`);
    assert.match(src, /draftStore\.adopt\(\)/, `${rel} adopts against the store-owned saved marker`);
    assert.match(src, /draftStore\.clear\(\)/, `${rel} clears the draft on a successful save`);
    assert.match(src, /draftStore\.beginSave\(data\)/, `${rel} captures what the save sends before sending it (V3-PER-1)`);
    assert.match(src, /draftStore\.markSavedTo\(/, `${rel} advances the marker to the adopted saved sections (V4-PER-1)`);
    assert.doesNotMatch(src, /savedSnapshot = snapshotOf\(data, DRAFT_SECTIONS\)/, `${rel} never recomputes the marker from live data after a save`);
    assert.match(src, /draftStore\.guardUnload\(\(\) => dirty, draftPayload\)/, `${rel} flushes its draft on unload while dirty (V2-beginner-5)`);
    assert.match(src, /function flushDraft\(\)/, `${rel} can write its draft synchronously on creation`);
  }
});

test('V3-PER-1: the saved marker advances to what was SENT, not to live data with during-flight edits', () => {
  const storage = memStorage();
  const store = createDraftStore('jump-editor:draft:enemies', { storage, sections: ['foes'] });
  store.init({ foes: { 1: { name: 'Alpha' } } });
  assert.equal(store.savedSnapshot, snapshotOf({ foes: { 1: { name: 'Alpha' } } }, ['foes']));
  // Save flight: snapshot captured at send time; the user edits during the flight.
  const sent = store.beginSave({ foes: { 1: { name: 'Alpha' } } });
  const live = { foes: { 1: { name: 'Beta' } } };
  store.markSaved(sent);
  assert.equal(store.savedSnapshot, sent, 'marker is the sent snapshot, not the live (Beta) data');
  assert.notEqual(store.savedSnapshot, snapshotOf(live, ['foes']));
  // The draft written after the ack therefore stays adoptable against the server's saved
  // data (Alpha): reload adopts Beta instead of discarding the draft as stale.
  store.write({ savedSnapshot: store.savedSnapshot, sections: { foes: { 1: { name: 'Beta' } } } });
  const adopted = store.adopt();
  assert.equal(adopted.sections.foes['1'].name, 'Beta', 'during-flight edit adopted after reload');
  // A clean save (no during-flight edits) advances the marker to the new saved state and
  // the next draft is keyed to it.
  const sent2 = store.beginSave(live);
  store.markSaved(sent2);
  assert.equal(store.savedSnapshot, snapshotOf(live, ['foes']));
  assert.equal(store.adopt(), null, 'after a clean save and clear-on-save flow no adoptable draft remains once cleared');
});

test('V2-beginner-5: flush writes the draft NOW (no debounce wait) — a crash right after creation still restores', () => {
  const storage = memStorage();
  const store = createDraftStore('k', { storage, sections: ['foes'], delay: 60000 });
  store.init({ foes: {} });
  store.schedule(() => ({ savedSnapshot: store.savedSnapshot, sections: { foes: { 2: { name: 'New enemy' } } } }));
  assert.equal(store.read(), null, 'debounced write has not happened yet');
  store.flush(() => ({ savedSnapshot: store.savedSnapshot, sections: { foes: { 2: { name: 'New enemy' } } } }));
  assert.equal(store.read().sections.foes['2'].name, 'New enemy', 'flush wrote synchronously');
  assert.equal(store.adopt().sections.foes['2'].name, 'New enemy', 'adoptable against the saved marker');
});

test('V2-beginner-5: guardUnload flushes only while dirty, and unregisters cleanly', () => {
  const storage = memStorage();
  const store = createDraftStore('k', { storage, sections: ['foes'] });
  store.init({ foes: {} });
  const listeners = {};
  const target = {
    addEventListener: (n, fn) => { listeners[n] = fn; },
    removeEventListener: (n) => { delete listeners[n]; },
  };
  let dirty = false;
  const off = store.guardUnload(() => dirty, () => ({ savedSnapshot: store.savedSnapshot, sections: { foes: { 2: { name: 'Made' } } } }), target);
  listeners.beforeunload();
  assert.equal(store.read(), null, 'clean: unload writes nothing');
  dirty = true;
  listeners.beforeunload();
  assert.equal(store.read().sections.foes['2'].name, 'Made', 'dirty: unload flushes the draft before the page goes');
  off();
  assert.equal(listeners.beforeunload, undefined, 'unregistered');
});

test('V4-PER-1: markSavedTo tracks the adopted saved sections, not the sent snapshot or live data', () => {
  const storage = memStorage();
  const store = createDraftStore('k', { storage, sections: ['foes'] });
  store.init({ foes: { 1: { name: 'Alpha' } } });
  const sent = store.beginSave({ foes: { 1: { name: 'AyMerged' } } });
  // Ack adopted the merged saved sections (another writer's foe 2 rode along); live data
  // meanwhile gained a during-flight rename.
  const adoptedSaved = { foes: { 1: { name: 'AyMerged' }, 2: { name: 'BeeMerged' } } };
  store.markSavedTo(adoptedSaved, sent);
  assert.equal(store.savedSnapshot, snapshotOf(adoptedSaved, ['foes']), 'marker = adopted saved snapshot');
  assert.notEqual(store.savedSnapshot, sent, 'marker is not the sent snapshot once a merge landed');
  store.write({ savedSnapshot: store.savedSnapshot, sections: { foes: { 1: { name: 'AyAfterMerge' }, 2: { name: 'BeeMerged' } } } });
  const adopted = store.adopt();
  assert.equal(adopted.sections.foes['1'].name, 'AyAfterMerge', 'post-merge unsaved edit draft is adoptable at reload');
});

test('V4-PER-1: markSavedTo falls back to the sent snapshot when no adopted sections are given', () => {
  const storage = memStorage();
  const store = createDraftStore('k', { storage, sections: ['foes'] });
  store.init({ foes: {} });
  const sent = store.beginSave({ foes: { 1: { name: 'A' } } });
  store.markSavedTo(null, sent);
  assert.equal(store.savedSnapshot, sent);
});

// V5-persistence-5: a save lands after the tab is closed. The draft was keyed to the data
// loaded before that save, so the next boot threw it away with the edit typed after the send.
const foesNamed = name => ({ foes: { 1: { name } } });
// One page load: the draft store of an editor, with what it loaded from the game.
const page = (storage, saved) => {
  const store = createDraftStore('k', { storage, sections: ['foes'] });
  store.init(saved);
  const write = data => store.flush(() => ({ savedSnapshot: store.savedSnapshot, sections: { foes: data.foes } }));
  return { store, write };
};
const reopened = (storage, saved) => page(storage, saved).store.adopt()?.sections.foes[1].name ?? null;

test('V5-persistence-5: an edit typed while a save is on its way survives closing the tab', () => {
  for (const [landed, how] of [['sent', 'the save landed'], ['loaded', 'the save never arrived']]) {
    const storage = memStorage();
    const first = page(storage, foesNamed('loaded'));
    first.store.beginSave(foesNamed('sent'));
    first.write(foesNamed('typed after'));
    assert.equal(reopened(storage, foesNamed(landed)), 'typed after', how);
  }
  const storage = memStorage();
  const first = page(storage, foesNamed('loaded'));
  first.store.beginSave(foesNamed('sent'));
  first.write(foesNamed('typed after'));
  assert.equal(reopened(storage, foesNamed('someone else')), null, 'other saved data still wins');
});

test('V5-persistence-5: with a second save queued, the draft matches whichever of them landed', () => {
  for (const landed of ['loaded', 'first', 'second']) {
    const storage = memStorage();
    const one = page(storage, foesNamed('loaded'));
    one.store.beginSave(foesNamed('first'));
    one.store.beginSave(foesNamed('second'));
    one.write(foesNamed('third'));
    assert.equal(reopened(storage, foesNamed(landed)), 'third', landed);
  }
});

test('V5-persistence-5: a draft from before the send is not brought back over what was saved', () => {
  const storage = memStorage();
  const one = page(storage, foesNamed('loaded'));
  one.write(foesNamed('older'));
  one.store.beginSave(foesNamed('sent'));
  assert.equal(reopened(storage, foesNamed('sent')), null);
});

test('V5-persistence-5: an answered save is no longer counted as on its way', () => {
  const storage = memStorage();
  const one = page(storage, foesNamed('loaded'));
  const sent = one.store.beginSave(foesNamed('first'));
  one.store.markSavedTo(foesNamed('first'), sent);
  one.write(foesNamed('later'));
  assert.equal(JSON.parse(storage.getItem('k')).sentMarks, undefined);
});

test('V5-persistence-5: the answer to one of two equal saves does not forget a third still on its way', () => {
  const storage = memStorage();
  const one = page(storage, foesNamed('loaded'));
  const same = [one.store.beginSave(foesNamed('first')), one.store.beginSave(foesNamed('first'))];
  one.store.beginSave(foesNamed('second'));
  for (const sent of same) one.store.markSavedTo(foesNamed('first'), sent);
  one.write(foesNamed('third'));
  assert.equal(reopened(storage, foesNamed('second')), 'third');
});
