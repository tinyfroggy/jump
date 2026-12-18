// Wave 5 global undo (V3-content-2/3): stepLatest must be lossless in every key sequence
// (stray presses past either end, undo×2→redo×2, deletes) and stacks restored from a reload
// draft must stay fully undoable. Reference-model sequence test at the bottom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../../editor/art/art-history.js';

function rig() {
  const store = { a: { v: 'a0' }, b: { v: 'b0' }, c: { v: 'c0' } };
  const hist = createHistory({
    read: n => (store[n] ? JSON.stringify(store[n]) : null),
    write: (n, j) => { if (j === null) delete store[n]; else store[n] = JSON.parse(j); },
  });
  const edit = (n, v) => { hist.begin(n); store[n] = { v }; hist.commit(); };
  return { store, hist, edit };
}

test('V3-2 H1b: stray undo past the end does not destroy redo', () => {
  const { store, hist, edit } = rig();
  edit('a', 'a1');
  assert.deepEqual(hist.stepLatest(false), ['a']);
  assert.equal(hist.stepLatest(false), null, 'nothing more to undo');
  assert.deepEqual(hist.stepLatest(true), ['a'], 'redo still works after stray undo');
  assert.equal(store.a.v, 'a1');
});

test('V3-2 H1a: stray redo does not destroy live undo steps', () => {
  const { store, hist, edit } = rig();
  edit('a', 'a1'); edit('b', 'b1');
  assert.deepEqual(hist.stepLatest(false), ['b']);
  assert.deepEqual(hist.stepLatest(true), ['b']);
  assert.equal(hist.stepLatest(true), null, 'no redo left');
  assert.deepEqual(hist.stepLatest(false), ['b'], 'undo after stray redo still finds b');
  assert.deepEqual(hist.stepLatest(false), ['a'], 'then a');
  assert.equal(store.a.v, 'a0'); assert.equal(store.b.v, 'b0');
});

test('V3-2 H1d: undo everything, redo everything, undo again round-trips', () => {
  const { store, hist, edit } = rig();
  edit('a', 'a1'); edit('b', 'b1');
  hist.stepLatest(false); hist.stepLatest(false);
  hist.stepLatest(true); hist.stepLatest(true);
  assert.equal(store.a.v, 'a1'); assert.equal(store.b.v, 'b1');
  assert.deepEqual(hist.stepLatest(false), ['b']);
  assert.deepEqual(hist.stepLatest(false), ['a']);
  assert.equal(store.a.v, 'a0'); assert.equal(store.b.v, 'b0');
});

test('V3-2 interleaved edits undo in global order and redo in the same order back', () => {
  const { store, hist, edit } = rig();
  edit('a', 'a1'); edit('b', 'b1'); edit('a', 'a2'); edit('c', 'c1');
  for (const [n, v] of [['c', 'c0'], ['a', 'a1'], ['b', 'b0'], ['a', 'a0']]) {
    assert.deepEqual(hist.stepLatest(false), [n]);
    assert.equal(store[n].v, v);
  }
  assert.equal(hist.stepLatest(false), null);
  for (const [n, v] of [['a', 'a1'], ['b', 'b1'], ['a', 'a2'], ['c', 'c1']]) {
    assert.deepEqual(hist.stepLatest(true), [n], `redo ${n}`);
    assert.equal(store[n].v, v);
  }
  assert.equal(hist.stepLatest(true), null);
});

test('V3-3 H2: stacks round-tripped through JSON (the draft path) still undo via stepLatest', () => {
  const { store, hist, edit } = rig();
  edit('a', 'a1'); edit('b', 'b1');
  const savedStacks = {};
  for (const [k, st] of Object.entries(hist.stacks)) savedStacks[k] = { undo: st.undo.slice(-50), redo: st.redo.slice(-50) };
  const round = JSON.parse(JSON.stringify(savedStacks));
  const hist2 = createHistory({
    read: n => (store[n] ? JSON.stringify(store[n]) : null),
    write: (n, j) => { if (j === null) delete store[n]; else store[n] = JSON.parse(j); },
  });
  hist2.adoptStacks(round);
  assert.equal(hist2.depth('b').undo, 1);
  assert.deepEqual(hist2.stepLatest(false), ['b'], 'Ctrl+Z after draft adoption undoes the last step');
  assert.equal(store.b.v, 'b0');
  assert.deepEqual(hist2.stepLatest(true), ['b'], 'and redo brings it back');
  assert.equal(store.b.v, 'b1');
  assert.deepEqual(hist2.stepLatest(false), ['b']);
  assert.deepEqual(hist2.stepLatest(false), ['a'], 'older steps survive adoption too');
});

test('V3-3: stacks assigned directly (legacy draft shape) still step via the seq fallback', () => {
  const { store, hist, edit } = rig();
  edit('a', 'a1'); edit('b', 'b1');
  const round = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(hist.stacks).map(([k, st]) => [k, { undo: st.undo, redo: st.redo }]))));
  const hist2 = createHistory({
    read: n => (store[n] ? JSON.stringify(store[n]) : null),
    write: (n, j) => { if (j === null) delete store[n]; else store[n] = JSON.parse(j); },
  });
  for (const [k, st] of Object.entries(round)) hist2.stacks[k] = { undo: st.undo, redo: st.redo };
  assert.deepEqual(hist2.stepLatest(false), ['b']);
  assert.deepEqual(hist2.stepLatest(false), ['a'], 'fallback walks restored seq order to the bottom');
  assert.deepEqual(hist2.stepLatest(true), ['a']);
  assert.deepEqual(hist2.stepLatest(true), ['b']);
  assert.equal(store.b.v, 'b1');
});

test('V3-2 reference model: seeded random edit/undo/redo/delete sequences match a timeline model', () => {
  // Reference model: one global timeline of single-drawing steps {name,before,after} with a
  // pointer. Undo applies before (null deletes), redo applies after; a new edit truncates the
  // redo tail. Deletes are edits to null whose before restores the drawing.
  let seed = 123456789;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let trial = 0; trial < 12; trial++) {
    const store = { a: { v: 0 }, b: { v: 0 }, c: { v: 0 } };
    const hist = createHistory({
      read: n => (store[n] ? JSON.stringify(store[n]) : null),
      write: (n, j) => { if (j === null) delete store[n]; else store[n] = JSON.parse(j); },
    });
    const timeline = []; let ptr = 0; const versions = { a: 0, b: 0, c: 0 };
    const model = { a: { v: 0 }, b: { v: 0 }, c: { v: 0 } };
    const names = ['a', 'b', 'c'];
    for (let step = 0; step < 60; step++) {
      const r = rnd(), n = names[Math.floor(rnd() * 3)];
      if (r < 0.5) { // edit (or delete when at version>0 and r<0.12)
        const del = rnd() < 0.24 && model[n];
        const before = model[n] ? JSON.stringify(model[n]) : null;
        hist.begin(n);
        if (del) delete store[n]; else store[n] = { v: ++versions[n] };
        hist.commit();
        if (JSON.stringify(store[n] ?? null) !== before) {
          timeline.length = ptr;
          timeline.push({ n, before, after: store[n] ? JSON.stringify(store[n]) : null });
          ptr++;
          if (del) delete model[n]; else model[n] = { ...store[n] };
        }
      } else if (r < 0.75) { // undo
        const got = hist.stepLatest(false);
        if (ptr === 0) assert.equal(got, null, `trial ${trial} step ${step}: undo at bottom`);
        else {
          ptr--;
          const e = timeline[ptr];
          assert.deepEqual(got, [e.n], `trial ${trial} step ${step}`);
          if (e.before === null) delete model[e.n]; else model[e.n] = JSON.parse(e.before);
        }
      } else { // redo
        const got = hist.stepLatest(true);
        if (ptr >= timeline.length) assert.equal(got, null, `trial ${trial} step ${step}: redo at top`);
        else {
          const e = timeline[ptr]; ptr++;
          assert.deepEqual(got, [e.n], `trial ${trial} step ${step}`);
          if (e.after === null) delete model[e.n]; else model[e.n] = JSON.parse(e.after);
        }
      }
      assert.deepEqual(JSON.parse(JSON.stringify(store)), model, `trial ${trial} step ${step} store==model`);
    }
  }
});
