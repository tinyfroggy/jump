// Round-6 rename history model (rows 193/194/195/196/198): flat old -> live target aliases,
// chains followed to the live end, deleted targets killing their aliases, reused names never
// capturing stale references, and legacy raw-edge logs flattened/pruned on load.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aliasTarget, composeRenames, nextAliasHistory, parseAliasLog, resolvedAliases,
} from '../../tools/works/rename-log.mjs';

const namesOf = (...names) => Object.fromEntries(names.map(n => [n, 1]));

test('R-ROOMDATA-11: rename histories flatten chains to the live end and drop recreated sources', () => {
  let h = nextAliasHistory(new Map(), { a: 'b' }, namesOf('b'));
  assert.deepEqual([...h], [['a', 'b']]);
  h = nextAliasHistory(h, { b: 'c' }, namesOf('c'));
  assert.deepEqual([...h].sort(), [['a', 'c'], ['b', 'c']], 'chain A->B->C is stored as A->C and B->C');

  // Intermediate B reused for a brand-new drawing: B is no longer an alias source, A still C.
  h = nextAliasHistory(h, null, namesOf('b', 'c'));
  assert.deepEqual([...h], [['a', 'c']], 'recreated intermediate B is not an alias; A follows to C');

  // Same-save rename B->C while recreating B.
  let h2 = nextAliasHistory(new Map([['a', 'b']]), { b: 'c' }, namesOf('b', 'c'));
  assert.deepEqual([...h2], [['a', 'c']], 'A follows the same-save rename to C; recreated B is not a source');

  // Rename back: A->B then B->A leaves only the intermediate B->A alias.
  const back = nextAliasHistory(new Map([['a', 'b']]), { b: 'a' }, namesOf('a'));
  assert.deepEqual([...back], [['b', 'a']]);
});

test('R-ROOMDATA-12 / R-ART-18: deleting the target kills its aliases; reuse never reactivates them', () => {
  let h = nextAliasHistory(new Map(), { a: 'b' }, namesOf('b'));
  assert.deepEqual([...h], [['a', 'b']]);
  h = nextAliasHistory(h, null, namesOf()); // b deleted
  assert.deepEqual([...h], [], 'deleting b removes a -> b');
  h = nextAliasHistory(h, null, namesOf('b')); // unrelated new b
  assert.deepEqual([...h], [], 'a later unrelated b has no alias from the deleted drawing');
  assert.equal(aliasTarget(h, 'a', namesOf('b')), null, 'stale a does not resolve to the new b');
});

test('rename history resolves only stale names to live current names and composes cleanly', () => {
  const existing = namesOf('b', 'c');
  const h = new Map([['a', 'c'], ['b', 'c']]);
  assert.equal(aliasTarget(h, 'a', existing), 'c');
  assert.equal(aliasTarget(h, 'b', existing), null, 'a current name is never rewritten');
  assert.equal(aliasTarget(h, 'x', existing), null);
  assert.deepEqual(resolvedAliases(h, existing), { a: 'c' });
  assert.deepEqual(composeRenames(new Map([['a', 'c']]), { c: 'd' }), { a: 'd', c: 'd' });
  assert.deepEqual(composeRenames(new Map([['a', 'b']]), { a: 'c' }), { a: 'c' });
});

test('parseAliasLog flattens legacy raw logs, drops cycles/invalid entries and prunes missing targets', () => {
  const existing = { sprites: namesOf('c'), blocks: namesOf('k2') };
  const parsed = parseAliasLog({
    version: 1,
    drawings: { a: 'b', b: 'c', gone: 'missing', cyc1: 'cyc2', cyc2: 'cyc1', 'Bad Name': 'c', arr: 7 },
    blocks: ['not', 'a', 'map'],
  }, existing);
  assert.deepEqual([...parsed.drawings].sort(), [['a', 'c'], ['b', 'c']]);
  assert.deepEqual([...parsed.blocks], []);
  const withMissing = parseAliasLog({ version: 1, drawings: { a: 'c', x: 'missing' }, blocks: {} }, existing);
  assert.deepEqual([...withMissing.drawings].sort(), [['a', 'c']], 'aliases to absent targets are dropped on load');
});

// Deterministic pseudo-random sequences over create / rename / delete / reuse. Maintains the
// real drawing identity model and asserts after every accepted save that:
// - every alias source is absent and every target exists;
// - an alias never points at a different identity (reused name) than the one it was made for;
// - a stale old name resolves exactly to its live drawing, or resolves to nothing if deleted;
// - renaming a chain always follows to the live end (never an intermediate or reused name).
test('R-ROOMDATA-11..13 property: random rename/delete/reuse sequences keep every alias valid and correctly directed', () => {
  const pool = ['ra', 'rb', 'rc', 'rd', 're'];
  let seed = 0x6a09e667;
  const rnd = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  let checks = 0;
  for (let run = 0; run < 250; run++) {
    const existing = new Map(); // name -> identity
    let nextId = 1;
    let hist = new Map();
    const expectedId = new Map(); // stale old name -> identity it referred to
    for (let step = 0; step < 24; step++) {
      const free = pool.filter(n => !existing.has(n));
      const live = [...existing.keys()];
      const op = rnd(4); // 0 create, 1 rename, 2 delete, 3 rename chain op
      if (op === 0 && free.length) {
        const name = free[rnd(free.length)];
        existing.set(name, nextId++);
        expectedId.delete(name);
        hist = nextAliasHistory(hist, null, Object.fromEntries(existing));
      } else if ((op === 1 || op === 3) && live.length && free.length) {
        const from = live[rnd(live.length)];
        const to = free[rnd(free.length)];
        const id = existing.get(from);
        existing.delete(from);
        existing.set(to, id);
        expectedId.delete(to);
        expectedId.set(from, id);
        hist = nextAliasHistory(hist, { [from]: to }, Object.fromEntries(existing));
      } else if (op === 2 && live.length) {
        const name = live[rnd(live.length)];
        existing.delete(name);
        expectedId.delete(name);
        hist = nextAliasHistory(hist, null, Object.fromEntries(existing));
      }
      const names = Object.fromEntries(existing);
      for (const [old, dest] of hist) {
        assert.equal(Object.hasOwn(names, old), false, `run ${run} step ${step}: alias source ${old} is current`);
        assert.equal(Object.hasOwn(names, dest), true, `run ${run} step ${step}: alias ${old} -> ${dest} target missing`);
        if (expectedId.has(old)) {
          assert.equal(existing.get(dest), expectedId.get(old),
            `run ${run} step ${step}: alias ${old} -> ${dest} must not point at an unrelated reused name`);
        }
      }
      for (const [old, id] of expectedId) {
        const current = [...existing].find(([, v]) => v === id);
        if (!current) {
          assert.equal(hist.has(old), false, `run ${run} step ${step}: deleted drawing ${old} must have no alias`);
        } else if (current[0] !== old && !existing.has(old)) {
          assert.equal(hist.get(old), current[0],
            `run ${run} step ${step}: stale ${old} must resolve to its live drawing ${current[0]}`);
        }
      }
      const resolved = resolvedAliases(hist, names);
      for (const [old, dest] of Object.entries(resolved)) {
        assert.ok(Object.hasOwn(names, dest), `run ${run} step ${step}: resolved ${old} -> ${dest} exists`);
        if (expectedId.has(old)) assert.equal(existing.get(dest), expectedId.get(old), `run ${run} step ${step}: resolved alias ${old} identity`);
      }
      checks++;
    }
  }
  assert.ok(checks >= 4000, `covered ${checks} random history states`);
});
