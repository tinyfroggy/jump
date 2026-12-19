// Wave 7 (V4-coverage-2): Art's used-guard toast names the enemies in human words, shortened
// when there are many -- never a raw glyph list like "Enemy 1, 2, E, D, I uses it".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../editor/art/art-logic.js';

const artJs = readFileSync(new URL('../../editor/art/art.js', import.meta.url), 'utf8');

test('V4-coverage-2: foeNamesText shows names, shortened sensibly when there are many', () => {
  const data = {
    foes: {
      '1': { name: 'The Bell-Flayed' }, '2': { name: 'Salvager' }, '3': { name: 'Cogling' },
      '4': { name: 'Marrow Cantor' }, 'E': { name: 'Eye Custom' }, 'D': {}, '9': { name: '  ' },
    },
  };
  assert.equal(L.foeNamesText(data, []), '');
  assert.equal(L.foeNamesText(data, ['1']), 'The Bell-Flayed');
  assert.equal(L.foeNamesText(data, ['1', '2']), 'The Bell-Flayed and Salvager');
  assert.equal(L.foeNamesText(data, ['1', '2', '3']), 'The Bell-Flayed, Salvager and 1 more');
  assert.equal(L.foeNamesText(data, ['1', '2', '3', '4', 'E', 'D', '9']), 'The Bell-Flayed, Salvager and 5 more');
  assert.equal(L.foeNamesText(data, ['D']), 'D', 'an unnamed foe falls back to its paint key');
  assert.equal(L.foeNamesText(data, ['9']), '9', 'a blank name falls back too');
  assert.equal(L.foeNamesText(null, ['2']), '2', 'missing data degrades to the glyph, never throws');
});

test('V4-coverage-2: the delete guard toast uses foeNamesText, not the raw glyph join', () => {
  assert.match(artJs, /foeNamesText\(data, used\.map/, 'guard names the foes');
  assert.doesNotMatch(artJs, /Enemy \$\{used\.map\(u => u\[0\]\)\.join/, 'no raw glyph list in the toast');
});
