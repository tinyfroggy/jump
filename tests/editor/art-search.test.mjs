// Searching the Art editor's picture lists (editor/art/art-search.js, used by the game-sprite picker
// and the Your drawings list in editor/art/art.js): names are snake_case, the search is not fussy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { filterGroups, filterNames, matchesName, KIND_EXAMPLES } from '../../editor/art/art-search.js';
import { KINDS } from '../../editor/shared/common.js';

const names = ['wk_salvager', 'wk_eye', 'my_hero_frame', 'player_idle', 'weapon_pistol'];

test('an empty search matches everything, in order', () => {
  assert.deepEqual(filterNames(names, ''), names);
  assert.deepEqual(filterNames(names, '   '), names);
  assert.equal(matchesName('anything', ''), true);
});

test('the search ignores case and treats _ , - and spaces alike', () => {
  assert.deepEqual(filterNames(names, 'WK_SALV'), ['wk_salvager']);
  assert.deepEqual(filterNames(names, 'wk salv'), ['wk_salvager']);
  assert.deepEqual(filterNames(names, 'My-Hero'), ['my_hero_frame']);
});

test('every word must match, in any order', () => {
  assert.deepEqual(filterNames(names, 'hero my'), ['my_hero_frame']);
  assert.deepEqual(filterNames(names, 'wk pistol'), []);
  assert.deepEqual(filterNames(names, 'wk'), ['wk_salvager', 'wk_eye']);
});

test('grouped search keeps the groups and drops the empty ones', () => {
  const groups = { 'Works foes': ['wk_salvager', 'wk_eye'], Hero: ['player_idle'], Weapons: ['weapon_pistol'] };
  assert.deepEqual(filterGroups(groups, 'wk'), [['Works foes', ['wk_salvager', 'wk_eye']]]);
  assert.deepEqual(filterGroups(Object.entries(groups), ''), Object.entries(groups));
  assert.deepEqual(filterGroups(groups, 'nope'), []);
});

test('vague input never throws', () => {
  assert.deepEqual(filterNames(null, 'x'), []);
  assert.deepEqual(filterGroups(null, 'x'), []);
  assert.equal(matchesName(null, 'x'), false);
  assert.equal(matchesName('wk_eye', null), true);
});

test('every new-drawing kind has an example game sprite', () => {
  assert.deepEqual(Object.keys(KIND_EXAMPLES).sort(), Object.keys(KINDS).sort());
  for (const [kind, sprite] of Object.entries(KIND_EXAMPLES)) assert.match(sprite, /^[a-z0-9_]+$/, `${kind} -> ${sprite}`);
  assert.equal(KIND_EXAMPLES.character, 'player_idle');
});
