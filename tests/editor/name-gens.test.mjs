// Drawing identities (tools/works/name-gens.mjs), round 8 (R-ROOMDATA-16/-17/-18): every name has
// a generation that changes whenever the drawing under it changes identity, and moves are kept so
// an editor that loaded an older generation can follow its drawing, or is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_MOVES, checkSave, createGens, currentGens, gensAfterSave, gensJson, parseGens, routeName, syncGens } from '../../tools/works/name-gens.mjs';

const A = { palette: { a: '#aabbcc' }, frames: [['a']] };
const B = { palette: { a: '#ccbbaa' }, frames: [['a']] };
const only = name => ({ drawings: new Set([name]), blocks: new Set() });

test('name-gens: a swap through a temporary name is followed both ways, and a stale use of a swapped name is refused', () => {
  const d0 = { sprites: { a: A, b: B } };
  const st = createGens(d0, 1);
  const g0 = currentGens(st);
  const d1 = { sprites: { tmp: A, b: B } }; gensAfterSave(st, d0, d1, { drawings: { a: 'tmp' } });
  const d2 = { sprites: { tmp: A, a: B } }; gensAfterSave(st, d1, d2, { drawings: { b: 'a' } });
  const d3 = { sprites: { b: A, a: B } }; gensAfterSave(st, d2, d3, { drawings: { tmp: 'b' } });
  assert.equal(routeName(st, 'drawings', 'a', g0.drawings.a), 'b', 'the drawing loaded as a lives at b now');
  assert.equal(routeName(st, 'drawings', 'b', g0.drawings.b), 'a', 'the drawing loaded as b lives at a now');
  const stale = checkSave(st, g0, only('a'), d3);
  assert.deepEqual(stale.refused, [{ label: 'drawings', name: 'a', why: 'taken' }], 'a stale save naming a is refused: a holds the other drawing');
  assert.deepEqual(checkSave(st, currentGens(st), only('a'), d3).refused, [], 'an editor that loaded after the swap saves');
});

test('name-gens: a plain rename is followed; edits in place keep the generation', () => {
  const st = createGens({ sprites: { a: A } }, 1);
  const g0 = currentGens(st);
  gensAfterSave(st, { sprites: { a: A } }, { sprites: { a: B } });
  assert.equal(currentGens(st).drawings.a, g0.drawings.a, 'an edit keeps the generation');
  gensAfterSave(st, { sprites: { a: B } }, { sprites: { c: B } }, { drawings: { a: 'c' } });
  const r = checkSave(st, g0, only('a'), { sprites: { c: B } });
  assert.deepEqual(r, { refused: [], routes: { drawings: { a: 'c' }, blocks: {} } });
});

test('name-gens: an identical copy renamed onto a deleted name is a different drawing (R-ROOMDATA-17)', () => {
  const d0 = { sprites: { b: A, copy: A } };
  const st = createGens(d0, 1);
  const g0 = currentGens(st);
  const d1 = { sprites: { copy: A } }; gensAfterSave(st, d0, d1);
  const d2 = { sprites: { b: A } }; gensAfterSave(st, d1, d2, { drawings: { copy: 'b' } });
  assert.deepEqual(checkSave(st, g0, only('b'), d2).refused, [{ label: 'drawings', name: 'b', why: 'replaced' }]);
  assert.deepEqual(checkSave(st, g0, only('copy'), d2).routes.drawings, { copy: 'b' }, 'the copy itself is followed');
});

test('name-gens: deleted, drawn again and outside changes all count as a new identity', () => {
  const st = createGens({ sprites: { a: A, b: B } }, 1);
  const g0 = currentGens(st);
  gensAfterSave(st, { sprites: { a: A, b: B } }, { sprites: { b: B } });
  assert.deepEqual(checkSave(st, g0, only('a'), { sprites: { b: B } }).refused, [{ label: 'drawings', name: 'a', why: 'deleted' }]);
  gensAfterSave(st, { sprites: { b: B } }, { sprites: { b: A } }, {}, { drawings: ['b'] });
  assert.notEqual(currentGens(st).drawings.b, g0.drawings.b, 'drawn again: new generation');
  const g1 = currentGens(st);
  syncGens(st, { sprites: { b: B } });
  assert.notEqual(currentGens(st).drawings.b, g1.drawings.b, 'changed while the server was not looking: new generation');
  const g2 = currentGens(st);
  syncGens(st, { sprites: { b: B } });
  assert.deepEqual(currentGens(st), g2, 'unchanged data keeps every generation');
});

test('name-gens: the state survives its log, and a lost log never reuses a generation', () => {
  const st = createGens({ sprites: { a: A } }, 1);
  gensAfterSave(st, { sprites: { a: A } }, { sprites: { c: A } }, { drawings: { a: 'c' } });
  const back = parseGens(JSON.parse(JSON.stringify(gensJson(st))));
  assert.deepEqual(gensJson(back), gensJson(st));
  assert.equal(parseGens({ counter: 'x' }), null, 'a malformed log is not read');
  const fresh = createGens({ sprites: { c: A } }, 2);
  assert.ok(currentGens(fresh).drawings.c > Math.max(...Object.values(currentGens(st).drawings)), 'later clock, larger generations');
});

test('name-gens: random histories never send a stale save to a different drawing', () => {
  let seed = 0x5eed;
  const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const NAMES = ['a', 'b', 'c', 'd', 'e'];
  const ART = [A, B];
  for (let run = 0; run < 60; run++) {
    const sprites = {}, idOf = new Map(); let nextId = 1;
    for (const n of NAMES.slice(0, 3)) { sprites[n] = ART[rnd(2)]; idOf.set(n, nextId++); }
    const st = createGens({ sprites }, 1);
    const snaps = [];
    const moved = new Set();
    for (let step = 0; step < 40; step++) {
      if (rnd(4) === 0) snaps.push({ gens: currentGens(st), idOf: new Map(idOf) });
      const before = { sprites: { ...sprites } };
      const used = NAMES.filter(n => n in sprites), free = NAMES.filter(n => !(n in sprites));
      const op = rnd(5), renames = {}, recreated = [];
      if (op === 0 && free.length) { const n = free[rnd(free.length)]; sprites[n] = ART[rnd(2)]; idOf.set(n, nextId++); }
      else if (op === 1 && used.length) { const n = used[rnd(used.length)]; delete sprites[n]; idOf.delete(n); }
      else if (op === 2 && used.length && free.length) {
        const f = used[rnd(used.length)], t = free[rnd(free.length)];
        sprites[t] = sprites[f]; delete sprites[f]; idOf.set(t, idOf.get(f)); idOf.delete(f); moved.add(idOf.get(t));
        renames[f] = t;
      } else if (op === 3 && used.length) { const n = used[rnd(used.length)]; sprites[n] = ART[rnd(2)]; }
      else if (op === 4 && used.length) { const n = used[rnd(used.length)]; sprites[n] = ART[rnd(2)]; idOf.set(n, nextId++); recreated.push(n); }
      const after = { sprites: { ...sprites } };
      gensAfterSave(st, before, after, { drawings: renames }, { drawings: recreated });
      for (const s of snaps) {
        for (const [name, id] of s.idOf) {
          const r = checkSave(st, s.gens, only(name), after);
          if (r.refused.length) {
            if (idOf.get(name) === id && !moved.has(id)) assert.fail(`run ${run} step ${step}: ${name} still holds its drawing yet the save was refused`);
            continue;
          }
          const at = r.routes.drawings[name] ?? name;
          assert.equal(idOf.get(at), id, `run ${run} step ${step}: a save that loaded ${name} lands on ${at}, which holds another drawing`);
        }
      }
    }
  }
});

test('name-gens: old moves are dropped past the limit, newest kept', () => {
  let d = { sprites: { n0: A } };
  const st = createGens(d, 1);
  for (let i = 0; i < MAX_MOVES + 20; i++) {
    const next = { sprites: { [`n${i + 1}`]: A } };
    gensAfterSave(st, d, next, { drawings: { [`n${i}`]: `n${i + 1}` } });
    d = next;
  }
  assert.equal(st.drawings.moves.size, MAX_MOVES);
  const last = `n${MAX_MOVES + 19}`;
  assert.ok([...st.drawings.moves.keys()].some(k => k.startsWith(`${last}#`)), 'the newest move is kept');
  assert.ok(![...st.drawings.moves.keys()].some(k => k.startsWith('n0#')), 'the oldest move is dropped');
});
