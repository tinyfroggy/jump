// V2-beginner-3: one shortcut table, single-sourced (editor/shared/shortcut-table.js).
// Every advertised brush/freind shortcut must be true: a tile may only say "press X" when
// pressing X in Tiles mode really selects that brush, and no two actions share a key in
// the Tiles context (the resolver picks exactly one, by the documented precedence).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS } from '../../editor/shared/common.js';
import { FOE_GLYPH_POOL } from '../../editor/shared/foe-core.js';
import { TOOL_KEYS, TOOL_KEY_OF, TOOL_FOR_KEY, EDITOR_KEYS, resolveTilesKey, advertisedBrushKey, advertisedBrushKeys, paintKeyText } from '../../editor/shared/shortcut-table.js';

test('V2-beginner-3: tool keys are the single source rooms.js builds its toolbar from', () => {
  assert.deepEqual(TOOL_KEYS.map(([t, , k]) => [t, k]), [
    ['pencil', 'B'], ['select', 'S'], ['rect', 'R'], ['box', 'O'],
    ['line', 'L'], ['fill', 'F'], ['pick', 'I'], ['pan', 'H'],
  ]);
  assert.equal(TOOL_KEY_OF.rect, 'R');
  assert.equal(TOOL_FOR_KEY.o, 'box');
  const keys = TOOL_KEYS.map(([, , k]) => k.toLowerCase());
  assert.equal(new Set(keys).size, keys.length, 'tool keys are unique');
  for (const k of keys) assert.equal(EDITOR_KEYS[k], undefined, `tool key ${k} is not also an editor toggle`);
});

test('V2-beginner-3: R and O are tools, so Rest and Heart tiles advertise no false key', () => {
  assert.deepEqual(resolveTilesKey('r'), { action: 'tool', id: 'rect', via: 'r' });
  assert.deepEqual(resolveTilesKey('O'), { action: 'tool', id: 'box', via: 'O' });
  assert.equal(advertisedBrushKey('r'), null, 'Rest (r) is claimed by Fill rect: tile shows no key');
  assert.equal(advertisedBrushKey('o'), null, 'Heart (o) is claimed by Box: tile shows no key');
  assert.match(paintKeyText('r', 'Rest'), /pick its tile in the Room editor/, 'honest fallback words');
});

test('V2-beginner-3: every advertised brush key resolves back to that brush, uniquely', () => {
  const pairs = advertisedBrushKeys();
  const byKey = new Map();
  for (const [k, ch] of pairs) {
    assert.ok(!byKey.has(k), `key ${k} advertised twice (${byKey.get(k)} and ${ch})`);
    byKey.set(k, ch);
    const r = resolveTilesKey(k);
    assert.equal(r.action, 'brush', `advertised key ${k} resolves to a brush`);
    assert.equal(r.ch, ch, `advertised key ${k} resolves to ${ch}, got ${r.ch}`);
  }
  // Terrain explicit keys stay advertised (1-7, E for Air).
  for (const [k, ch] of [['1', '#'], ['2', '='], ['7', '~'], ['E', '.']]) {
    assert.equal(advertisedBrushKey(ch), k, `${ch} advertises ${k}`);
  }
  // Unclaimed game-foe glyph letters are advertised (press c selects Salvager).
  assert.equal(advertisedBrushKey('c'), 'c');
  assert.equal(resolveTilesKey('c').ch, 'c');
  // Claimed-by-tool/editor glyph letters are not: b pencil, s select, f bucket, h pan, d playdata, p play.
  for (const ch of ['b', 's', 'f', 'h', 'd', 'p', 'S']) assert.equal(advertisedBrushKey(ch), null, `${ch} is claimed by a tool/editor key`);
});

test('V2-beginner-3: own-enemy paint keys advertise only when unclaimed (digits 1-7 go to terrain)', () => {
  // V4-CON-1 supersedes the old expectation: with NO own-foe context, 'C' advertised would lie
  // (the natural unshifted press 'c' selects the game Salvager), so it advertises nothing; the
  // same glyph WITH an existing own 'C' foe advertises 'C' and the natural press selects it.
  assert.equal(advertisedBrushKey('C'), null, 'no own-foe context: press C would lie (natural c is the game Salvager)');
  assert.equal(advertisedBrushKey('C', { ownFoes: ['C'] }), 'C', 'with your C foe present, its key advertises honestly');
  assert.equal(advertisedBrushKey('2'), null, 'digit 2 is Plank terrain: an own enemy on 2 shows no key');
  assert.match(paintKeyText('2', 'Cogling'), /pick its tile in the Room editor/, 'honest words for a taken key');
  assert.match(paintKeyText('C', 'Cogling'), /pick its tile in the Room editor/, 'honest words when the key would lie');
  assert.match(paintKeyText('C', 'Cogling', { ownFoes: ['C'] }), /press C to paint it/, 'honest words for a free key your foe owns');
  // Pool sanity: every pool glyph either advertises or is claimed by a named higher action.
  for (const g of FOE_GLYPH_POOL) {
    const adv = advertisedBrushKey(g);
    const r = resolveTilesKey(g);
    assert.ok(r, `pool glyph ${g} resolves somewhere`);
    if (adv !== null) assert.equal(r.ch, g);
  }
});

test('V2-beginner-3: editor toggles and play win their keys', () => {
  assert.equal(resolveTilesKey('p').id, 'play');
  assert.equal(resolveTilesKey('P').id, 'play');
  assert.equal(resolveTilesKey('g').id, 'grid');
  assert.equal(resolveTilesKey('j').id, 'jumpguide');
  assert.equal(resolveTilesKey('0').id, 'fit');
  assert.equal(resolveTilesKey('+').id, 'zoomin');
  assert.equal(resolveTilesKey('e').ch, '.', 'lowercase e is Air (explicit key), not Eye');
  assert.equal(resolveTilesKey('E').ch, '.');
});

test('V4-coverage-1: paintKeyText claims the advertised key, never an editor-owned glyph char', () => {
  assert.equal(resolveTilesKey('=').action, 'editor', '= zooms in');
  assert.equal(advertisedBrushKey('='), '2', 'Plank advertises its explicit key 2');
  assert.equal(paintKeyText('=', 'Plank'), 'Plank — press 2 to paint it', 'never "press = to paint it"');
  assert.equal(paintKeyText('=', ''), 'press 2 to paint it');
  // A taken digit flips honestly both ways: with an own foe on 2, Plank advertises nothing
  // and the foe claims the digit press.
  assert.equal(advertisedBrushKey('=', { ownFoes: ['2'] }), null);
  assert.equal(paintKeyText('2', 'Cogling', { ownFoes: ['2'] }), 'Cogling — press 2 to paint it');
  assert.equal(resolveTilesKey('2', { ownFoes: ['2'] }).own, true);
  // No glyph ever claims a press that resolves elsewhere (the verifier enumeration):
  for (const ch of [...Object.keys(GLYPHS), ...'123456789CDEIJNOQTUVWZ']) {
    const text = paintKeyText(ch, 'Thing', { ownFoes: ['2', 'C'] });
    const m = /press (\S+) to paint it/.exec(text);
    if (m) {
      const r = resolveTilesKey(m[1], { ownFoes: ['2', 'C'] });
      assert.ok(r && r.action === 'brush' && r.ch === ch, `${ch}: claims press ${m[1]} but resolves ${JSON.stringify(r)}`);
    }
  }
});

test('V2-beginner-3: GLYPHS keys referenced by tiles still exist', () => {
  for (const ch of Object.keys(GLYPHS)) assert.ok(ch.length >= 1);
});

test('V4-CON-1: every advertised key resolves under the natural (unshifted) press, for any own-foe set', () => {
  const natural = k => (/^[A-Z]$/.test(k) ? k.toLowerCase() : k);
  const sets = [[], [...FOE_GLYPH_POOL], ...[...FOE_GLYPH_POOL].map(g => [g])];
  for (const ownFoes of sets) {
    const opts = { ownFoes };
    const pairs = advertisedBrushKeys(opts);
    const seen = new Set();
    for (const [k, ch] of pairs) {
      assert.ok(!seen.has(k), `key ${k} advertised twice for ownFoes=${ownFoes.join(',')}`);
      seen.add(k);
      assert.equal(resolveTilesKey(k, opts)?.ch, ch, `advertised ${k}->${ch} resolves as typed (ownFoes=${ownFoes.join(',')})`);
      assert.equal(resolveTilesKey(natural(k), opts)?.ch, ch, `advertised press ${k} for ${ch}: the natural unshifted press must select it (ownFoes=${ownFoes.join(',')})`);
    }
  }
  // The verifier's minimal case: game Y advertises nothing (unshifted y is the Mimic).
  assert.equal(advertisedBrushKey('Y'), null);
  assert.equal(resolveTilesKey('y').ch, 'y');
  // An own uppercase foe wins its natural letter key while it exists.
  assert.equal(resolveTilesKey('c', { ownFoes: ['C'] })?.ch, 'C');
  assert.equal(advertisedBrushKey('C', { ownFoes: ['C'] }), 'C');
  assert.equal(advertisedBrushKey('c', { ownFoes: ['C'] }), null, "the game's c tile stops advertising while your C owns the key");
});
