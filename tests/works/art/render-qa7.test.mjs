// Campaign 7 render regressions (R7-4, R7-5):
//   R7-4: a cached plate state mutated after plateSet (Astra's lazy far plate in
//         js/works/art/astra/world.js back(): st.far = st.farPaint()) was never
//         re-accounted, so the shared plate budget under-reported retained bytes.
//   R7-5: gridSignature's cache validation included gatesOpen but the hash never
//         mixed it (painted mode), so a gate flip recomputed the same signature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlateBudget, makePlateCache, plateGet, plateSet } from '../../../js/works/art/plate-cache.js';
import { canvasBytes } from '../../../js/core/art.js';
import { gridSignature, richGrid } from '../../../js/works/art/grid.js';

const fakeCanvas = (w, h) => ({ width: w, height: h, getContext: () => ({}) }); // w*h*4 bytes

test('R7-4: plateGet re-accounts a cached state mutated after plateSet (lazy far plate)', () => {
  const budget = makePlateBudget(1024);
  const cache = makePlateCache(budget, 1024);
  // The Astra pattern: bake returns { far: null, farPaint, wall } for an opaque-wall
  // room; back() later assigns st.far = st.farPaint() (40x40 = 6400 bytes).
  const st = { far: null, farPaint: () => fakeCanvas(40, 40), wall: fakeCanvas(10, 10) }; // wall = 400 B
  plateSet(cache, 'A2|sig', st);
  assert.equal(budget.bytes, 400, 'at insert only the wall canvas is retained');
  st.far = st.farPaint(); // world.js:491 pattern
  plateGet(cache, 'A2|sig');
  assert.equal(canvasBytes(st), 6800, 'far plate now retained beside the wall');
  assert.equal(budget.bytes, 6800, 'budget re-accounts the lazy far plate on get, not the stale 400 B snapshot');
  assert.equal(cache.bytes, 6800, 'per-cache bytes agree with the global budget');
});

test('R7-4: re-accounting on get evicts the oldest other plate when the grown state busts the budget', () => {
  const budget = makePlateBudget(1024);
  const cache = makePlateCache(budget, 1024);
  const st = { far: null, farPaint: () => fakeCanvas(40, 40), wall: fakeCanvas(10, 10) };
  plateSet(cache, 'grown', st); // 400 B
  const other = fakeCanvas(10, 10); // 400 B
  plateSet(cache, 'other', other);
  assert.equal(budget.bytes, 800, 'both plates fit before the lazy paint');
  st.far = st.farPaint(); // +6400 B retained, unaccounted until the next get
  plateGet(cache, 'grown'); // promotes 'grown' and re-accounts it: 'other' is now the oldest over-budget victim
  assert.equal(plateGet(cache, 'other'), undefined, 'the oldest plate is evicted once the grown state is accounted');
  assert.equal(budget.bytes, 6800, 'a lone oversized state is kept (single-entry rule) and fully accounted');
  assert.equal(plateGet(cache, 'grown'), st, 'the just-read state itself is never the victim of its own growth');
});

function mkLevel(over = {}) {
  const cols = 6, rows = 4;
  const kind = new Uint8Array(cols * rows).fill(1);
  kind[14] = 3; // crumble at (2,2)
  return {
    def: { id: 'ZZQA7' }, cols, rows,
    glyph: ['######', '#....#', '#.%..#', '######'],
    kind, solid: new Uint8Array(cols * rows).fill(1),
    cracked: [], crumbles: new Map(), gatesOpen: false,
    ...over,
  };
}

test('R7-5: richGrid (painted) signature changes when gatesOpen flips, and restores when it flips back', () => {
  const level = mkLevel();
  const closed = richGrid(level).sig;
  level.gatesOpen = true; // no solid-flag change: the boolean alone must move the signature
  assert.notEqual(richGrid(level).sig, closed, 'gatesOpen is mixed into the painted-mode hash');
  level.gatesOpen = false;
  assert.equal(richGrid(level).sig, closed, 'closing the gates again restores the original signature');
});

test('R7-5: full gridSignature changes on a gatesOpen flip alone', () => {
  const level = mkLevel();
  const closed = gridSignature(level);
  level.gatesOpen = true;
  assert.notEqual(gridSignature(level), closed, 'full mode mixes gatesOpen too, not only gate-cell solid flags');
});

test('R7-5 sibling: signature validation keys broken-wall positions, not only list indices', () => {
  const level = mkLevel({ cracked: [{ c: 3, r: 2, broken: true }] });
  const before = richGrid(level).sig;
  level.cracked = [{ c: 1, r: 1, broken: true }]; // same broken indices, different wall
  assert.notEqual(richGrid(level).sig, before, 'the hash mixes broken-wall c/r, so the validation key must too');
});

test('R7-5 sibling: painted signature still ignores unpainted crumble flips (R2-6 optimization preserved)', () => {
  const level = mkLevel();
  const up = richGrid(level).sig;
  level.solid[14] = 0; // crumble gone, no custom %-block painted on it
  assert.equal(richGrid(level).sig, up, 'shipped painters draw crumbles as air either way: no repaint storm');
  level.solid[14] = 1;
  assert.equal(richGrid(level).sig, up, 'crumble returning also leaves the painted signature unchanged');
});
