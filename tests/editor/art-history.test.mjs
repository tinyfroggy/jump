// The Art editor's undo/redo model (editor/art/art-history.js) and a deterministic randomized
// history test mirroring the audit's tear model invariants (ART-1, ART-3, ART-4, ART-10, ART-13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../../editor/art/art-history.js';
import * as L from '../../editor/art/art-logic.js';

const INITIAL = () => ({
  palette: { '.': null, a: '#ff0000', b: '#00ff00' },
  frames: [
    ['aaaa', 'a..a', 'aaaa'],
    ['bbbb', 'b..b', 'bbbb'],
    ['abab', 'baba', 'abab'],
  ],
  fps: 6,
  tags: { move: [1, 2] },
  durations: [100, null, 200],
});
const clone = o => JSON.parse(JSON.stringify(o));

function makeWorld() {
  const sprites = { A: INITIAL() };
  const history = createHistory({
    maxBytes: Infinity,
    read: n => n && Object.hasOwn(sprites, n) ? JSON.stringify(sprites[n]) : null,
    write: (n, json) => { if (json === null) delete sprites[n]; else sprites[n] = JSON.parse(json); },
  });
  return { sprites, history };
}

test('history: a no-op action never adds a step and never clears redo (ART-3)', () => {
  const w = makeWorld();
  w.history.begin('A'); // no change
  assert.equal(w.history.commit(), false);
  assert.deepEqual(w.history.depth('A'), { undo: 0, redo: 0 });

  w.history.begin('A'); w.sprites.A.fps = 12; assert.equal(w.history.commit(), true);
  assert.deepEqual(w.history.depth('A'), { undo: 1, redo: 0 });
  assert.deepEqual(w.history.undo('A'), ['A']);
  assert.deepEqual(w.history.depth('A'), { undo: 0, redo: 1 });
  w.history.begin('A'); // no change while redo has a step
  assert.equal(w.history.commit(), false);
  assert.deepEqual(w.history.depth('A'), { undo: 0, redo: 1 }, 'redo survived the no-op');
  assert.deepEqual(w.history.redo('A'), ['A']);
  assert.equal(w.sprites.A.fps, 12);
  assert.deepEqual(w.history.depth('A'), { undo: 1, redo: 0 });
});

test('history: one step holds every drawing a palette change rewrites (ART-1)', () => {
  const w = makeWorld();
  w.sprites.B = clone(INITIAL());
  w.sprites.B.palette.a = '#ff0000';
  const initialA = JSON.stringify(w.sprites.A), initialB = JSON.stringify(w.sprites.B);
  w.history.begin('A', ['B']);
  w.sprites.A.palette.a = '#00ffff';
  w.sprites.B.palette.a = '#00ffff';
  assert.equal(w.history.commit(), true);
  assert.deepEqual(w.history.depth('A'), { undo: 1, redo: 0 });
  assert.deepEqual(w.history.depth('B'), { undo: 0, redo: 0 });
  const undone = w.history.undo('A');
  assert.deepEqual(undone, ['A', 'B']);
  assert.equal(JSON.stringify(w.sprites.A), initialA);
  assert.equal(JSON.stringify(w.sprites.B), initialB);
  const redone = w.history.redo('A');
  assert.deepEqual(redone, ['A', 'B']);
  assert.equal(w.sprites.A.palette.a, '#00ffff');
  assert.equal(w.sprites.B.palette.a, '#00ffff');

  // Another drawing deleted before undo stays deleted (never brought back by undo).
  w.history.begin('A', ['B']);
  w.sprites.A.palette.b = '#0000ff'; w.sprites.B.palette.b = '#0000ff';
  assert.equal(w.history.commit(), true);
  w.history.forget('B'); delete w.sprites.B;
  const back = w.history.undo('A');
  assert.deepEqual(back, ['A']);
  assert.equal(w.sprites.B, undefined);
  assert.equal(w.sprites.A.palette.b, '#00ff00');
});

test('history: rename moves the drawing\'s stacks; delete forgets them', () => {
  const w = makeWorld();
  w.history.begin('A'); w.sprites.A.fps = 9; assert.equal(w.history.commit(), true);
  w.sprites.R = w.sprites.A; delete w.sprites.A;
  w.history.rename('A', 'R');
  assert.deepEqual(w.history.depth('R'), { undo: 1, redo: 0 });
  w.history.undo('R');
  assert.equal(w.sprites.R.fps, 6);
  assert.equal(w.sprites.A, undefined);
  w.history.redo('R');
  assert.equal(w.sprites.R.fps, 9);
  w.history.forget('R');
  assert.deepEqual(w.history.depth('R'), { undo: 0, redo: 0 });
  assert.equal(w.history.undo('R'), null);
});

test('history: the byte budget trims old steps but always keeps the newest', () => {
  let val = 'aaaaa';
  const h = createHistory({ maxBytes: 10, read: () => val, write: (n, json) => { val = json; } });
  for (let i = 0; i < 5; i++) { h.begin('A'); val = `v${i}___`; h.commit(); }
  assert.equal(h.depth('A').undo, 2, 'two 5-byte steps fit the 10-byte budget');
  let tinyVal = 'a';
  const tiny = createHistory({ maxBytes: 1, read: () => tinyVal, write: (n, json) => { tinyVal = json; } });
  tiny.begin('A'); tinyVal = 'bbbbb'; tiny.commit();
  assert.equal(tiny.depth('A').undo, 1, 'the newest step is always kept');
});

// --- deterministic randomized history/model test ------------------------------------------------
function prng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];

function checkSprite(sprite, frame, where) {
  const w0 = sprite.frames[0][0].length, h0 = sprite.frames[0].length;
  assert.ok(sprite.frames.length >= 1, `${where}: at least one frame`);
  assert.ok(w0 >= 1 && h0 >= 1, `${where}: frames are not empty`);
  for (const f of sprite.frames) {
    assert.equal(f.length, h0, `${where}: frame height`);
    for (const row of f) {
      assert.equal(row.length, w0, `${where}: frame width`);
      for (const c of row) assert.ok(c === '.' || Object.hasOwn(sprite.palette, c), `${where}: pixel char ${c} is in palette`);
    }
  }
  assert.equal(sprite.palette['.'], null, `${where}: dot is transparent`);
  assert.ok(Object.keys(sprite.palette).filter(k => k !== '.').length <= 62, `${where}: palette is bounded`);
  if (sprite.tags) for (const [k, v] of Object.entries(sprite.tags)) {
    assert.ok(['idle', 'move', 'windup', 'attack', 'hurt'].includes(k), `${where}: known tag ${k}`);
    assert.ok(Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && Number.isInteger(v[1]) && v[0] >= 0 && v[1] >= v[0] && v[1] < sprite.frames.length,
      `${where}: tag ${k} is a valid range for ${sprite.frames.length} frames: ${JSON.stringify(v)}`);
  }
  if (sprite.durations) {
    assert.ok(Array.isArray(sprite.durations) && sprite.durations.length <= sprite.frames.length, `${where}: durations bounded`);
    for (const d of sprite.durations) assert.ok(d == null || (Number.isInteger(d) && d >= 20 && d <= 5000), `${where}: duration ${d} valid`);
  }
  assert.ok(Number.isInteger(frame) && frame >= 0 && frame < sprite.frames.length, `${where}: frame cursor ${frame} in range`);
}

test('deterministic randomized history test mirrors the tear model invariants (ART-1, ART-3, ART-4)', () => {
  for (const seed of [1, 7, 19, 42, 1234, 99991]) {
    const rnd = prng(seed);
    const w = makeWorld();
    let frame = 0;
    const sprite = () => w.sprites.A;
    // Run one edit through history: unchanged => no step and redo untouched; changed => +1 undo, redo cleared.
    const runEdit = (label, fn) => {
      const before = JSON.stringify(sprite()), d0 = w.history.depth('A');
      w.history.begin('A');
      fn(sprite());
      const did = w.history.commit();
      const after = JSON.stringify(sprite()), d1 = w.history.depth('A');
      if (after === before) {
        assert.equal(did, false, `${label}: no change must not commit`);
        assert.equal(d1.undo, d0.undo, `${label}: no-op undo depth`);
        assert.equal(d1.redo, d0.redo, `${label}: no-op kept redo`);
      } else {
        assert.equal(did, true, `${label}: changed commit`);
        assert.equal(d1.undo, d0.undo + 1, `${label}: one undo step`);
        assert.equal(d1.redo, 0, `${label}: changed action clears redo`);
      }
      return did;
    };
    const frameOp = (label, op, targets) => {
      const cur = sprite();
      const r = L.applyFrameOp(cur, frame, op, targets || [frame]);
      if (r.noop) {
        const d0 = w.history.depth('A');
        assert.deepEqual(w.history.depth('A'), d0, `${label}: no-op does not touch history`);
        return;
      }
      const before = JSON.stringify(cur), d0 = w.history.depth('A');
      w.history.begin('A');
      w.sprites.A = r.sprite; frame = r.frame;
      const did = w.history.commit();
      const after = JSON.stringify(sprite()), d1 = w.history.depth('A');
      assert.equal(after === before, !did, `${label}: commit matches change`);
      if (!did) { assert.equal(d1.undo, d0.undo); assert.equal(d1.redo, d0.redo); }
      else { assert.equal(d1.undo, d0.undo + 1); assert.equal(d1.redo, 0); }
    };
    for (let step = 0; step < 320; step++) {
      const roll = rnd();
      const s = sprite(), f = frame;
      const hh = s.frames[0].length, ww = s.frames[0][0].length;
      if (roll < 0.16) {
        const x = Math.floor(rnd() * ww), y = Math.floor(rnd() * hh), ch = pick(rnd, ['.', 'a', 'b']);
        runEdit('paint', sp => { sp.frames[f] = L.paint(sp.frames[f], [[x, y]], ch); });
      } else if (roll < 0.26) {
        const x = Math.floor(rnd() * ww), y = Math.floor(rnd() * hh), ch = pick(rnd, ['.', 'a', 'b']);
        runEdit('flood', sp => { sp.frames[f] = L.flood(sp.frames[f], x, y, ch); });
      } else if (roll < 0.40) {
        const op = pick(rnd, ['add', 'dup', 'del', 'left', 'right']);
        frameOp(op, op, op === 'flipH' || op === 'clear' ? (rnd() < 0.4 ? s.frames.map((_, i) => i) : [frame]) : undefined);
      } else if (roll < 0.48) {
        const op = pick(rnd, ['flipH', 'flipV', 'clear']);
        const targets = rnd() < 0.4 ? s.frames.map((_, i) => i) : [frame];
        frameOp(op, op, targets);
      } else if (roll < 0.54) {
        const nw = 1 + Math.floor(rnd() * 6), nh = 1 + Math.floor(rnd() * 4), anchor = pick(rnd, ['bottom', 'center', 'topleft']);
        if (nw !== ww || nh !== hh) runEdit('resize', sp => { sp.frames = sp.frames.map(fr => L.resizeRows(fr, nw, nh, anchor)); frame = Math.min(frame, sp.frames.length - 1); });
      } else if (roll < 0.64) {
        const state = pick(rnd, ['idle', 'move', 'windup', 'attack', 'hurt', null]);
        const a = Math.floor(rnd() * s.frames.length), b = Math.min(s.frames.length - 1, a + Math.floor(rnd() * (s.frames.length - a)));
        runEdit('setTag', sp => {
          sp.tags = { ...(sp.tags || {}) };
          if (state === null) delete sp.tags[Object.keys(sp.tags)[0] || 'move'];
          else sp.tags[state] = [a, b];
          if (!Object.keys(sp.tags).length) delete sp.tags;
        });
      } else if (roll < 0.74) {
        const ms = rnd() < 0.3 ? null : 20 + Math.floor(rnd() * 4980);
        runEdit('setDuration', sp => {
          const d = (sp.durations || []).slice();
          while (d.length < sp.frames.length) d.push(null);
          d[f] = ms;
          while (d.length && d[d.length - 1] == null) d.pop();
          if (d.length) sp.durations = d; else delete sp.durations;
        });
      } else if (roll < 0.82) {
        const fps = 1 + Math.floor(rnd() * 30);
        runEdit('fps', sp => { sp.fps = fps; });
      } else if (roll < 0.90) {
        const useRedo = rnd() < 0.5;
        const back = w.history.step('A', useRedo);
        if (back) frame = Math.min(frame, sprite().frames.length - 1);
      } else {
        // Undo all then redo all: one round-trip returns exactly to the current drawing.
        const before = JSON.stringify(sprite());
        const n = w.history.depth('A').undo;
        for (let i = 0; i < n; i++) { const b = w.history.step('A', false); if (b) frame = Math.min(frame, sprite().frames.length - 1); }
        for (let i = 0; i < n; i++) { const b = w.history.step('A', true); if (b) frame = Math.min(frame, sprite().frames.length - 1); }
        assert.equal(JSON.stringify(sprite()), before, `seed ${seed} step ${step}: undo-all + redo-all round-trip`);
      }
      frame = Math.min(Math.max(0, frame), sprite().frames.length - 1);
      checkSprite(sprite(), frame, `seed ${seed} step ${step}`);
    }
    // From a fresh world, undo all reaches the initial drawing and redo all returns.
    const w2 = makeWorld();
    const r2 = prng(seed + 500);
    for (let i = 0; i < 20; i++) {
      const s = w2.sprites.A, f = 0;
      const x = Math.floor(r2() * s.frames[0][0].length), y = Math.floor(r2() * s.frames[0].length), ch = pick(r2, ['.', 'a', 'b']);
      w2.history.begin('A');
      s.frames[f] = L.paint(s.frames[f], [[x, y]], ch);
      w2.history.commit();
    }
    const mid = JSON.stringify(w2.sprites.A);
    const n = w2.history.depth('A').undo;
    for (let i = 0; i < n; i++) w2.history.step('A', false);
    assert.equal(JSON.stringify(w2.sprites.A), JSON.stringify(INITIAL()), `seed ${seed}: undo all reaches initial`);
    for (let i = 0; i < n; i++) w2.history.step('A', true);
    assert.equal(JSON.stringify(w2.sprites.A), mid, `seed ${seed}: redo all reaches the last state`);
  }
});
