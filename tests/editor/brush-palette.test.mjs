// The room editor's brush palette (editor/rooms/brush-palette.js): searching brushes by name, the
// sprite each glyph is drawn with, short tile labels, and remembered collapsed groups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS } from '../../editor/shared/common.js';
import {
  COLLAPSED_GROUPS_KEY, brushFootprint, brushMatches, filterBrushGroups, glyphSpriteName,
  parseCollapsedGroups, serializeCollapsedGroups, shortBrushLabel,
} from '../../editor/rooms/brush-palette.js';

const groups = () => [
  { id: 'terrain', title: 'Terrain', items: [
    { ch: '#', glyph: '#', name: 'Rock', label: 'Rock', key: '1' },
    { ch: 'X', glyph: 'X', name: 'Cracked wall (secret)', label: 'Cracked', key: '4' },
  ] },
  { id: 'foe', title: 'Enemies', items: [
    { ch: 'c', glyph: 'c', name: 'Salvager (crawls)', label: 'Salvager', key: 'c' },
    { ch: 'e', glyph: 'e', name: 'Eye (shoots)', label: 'Eye', key: 'e' },
  ] },
  { id: 'custom', title: 'Your enemies', items: [] },
];

test('search filters brushes by name, ignoring case and surrounding spaces', () => {
  const hits = filterBrushGroups(groups(), '  SALV ').flatMap(g => g.items.map(i => i.ch));
  assert.deepEqual(hits, ['c']);
  assert.equal(brushMatches({ name: 'Rest (checkpoint)', glyph: 'r', ch: 'r', key: 'r' }, 'checkpoint'), true);
  assert.equal(brushMatches({ name: 'Rest (checkpoint)', glyph: 'r', ch: 'r', key: 'r' }, 'lamp'), false);
  // the glyph and the keyboard key are searchable too
  assert.equal(brushMatches({ name: 'Rock', glyph: '#', ch: '#', key: '1' }, '1'), true);
  assert.equal(brushMatches({ name: 'Rock', glyph: '#', ch: '#', key: '1' }, ''), true);
});

test('a search drops groups with no matches; no search keeps empty groups', () => {
  assert.deepEqual(filterBrushGroups(groups(), 'eye').map(g => g.id), ['foe']);
  assert.deepEqual(filterBrushGroups(groups(), '').map(g => g.id), ['terrain', 'foe', 'custom']);
  assert.deepEqual(filterBrushGroups(groups(), 'no such brush'), []);
  assert.deepEqual(filterBrushGroups(null, 'eye'), []);
});

test('every enemy and item glyph has the sprite the game draws it with', () => {
  // the ones named in GLYPHS in common.js, and the ones that only had a letter circle before
  const want = {
    c: 'wk_salvager', e: 'wk_eye', a: 'wk_carrier', p: 'wk_piston', t: 'wk_tracker', q: 'wk_choir',
    h: 'wk_hanged', f: 'wk_flayer', w: 'wk_crier',
    o: 'ch_heart_full', r: 'wk_rest', S: 'obj_sign',
    g: 'wk_pickup', m: 'wk_module', k: 'wk_hook_pickup', l: 'wk_lever', j: 'wk_lift', n: 'wk_keeper',
  };
  for (const [ch, sprite] of Object.entries(want)) assert.equal(glyphSpriteName(ch), sprite, `glyph ${ch}`);
  // a custom enemy's own drawing wins, and glyphs with no sprite stay null (letter fallback)
  assert.equal(glyphSpriteName('1', 'my_enemy'), 'my_enemy');
  assert.equal(glyphSpriteName('i'), null);
  assert.equal(glyphSpriteName('u'), null);
  assert.equal(GLYPHS.h.sprite, undefined); // h is covered by the palette, not common.js
});

test('short tile labels keep the four spikes apart', () => {
  assert.equal(shortBrushLabel('Rock'), 'Rock');
  assert.equal(shortBrushLabel('Cracked wall (secret)'), 'Cracked');
  assert.equal(shortBrushLabel('Spikes (up)'), 'Spikes↑');
  assert.equal(shortBrushLabel('Spikes (down)'), 'Spikes↓');
  assert.equal(shortBrushLabel('Spikes (left)'), 'Spikes←');
  assert.equal(shortBrushLabel('Spikes (right)'), 'Spikes→');
});

test('brushFootprint: terrain and hazards stamp big, everything else exactly one tile (RUX-8)', () => {
  assert.equal(brushFootprint('#', 3), 3);
  assert.equal(brushFootprint('^', 3), 3);
  assert.equal(brushFootprint('.', 2), 2);
  assert.equal(brushFootprint('c', 3), 1, 'an enemy places one tile even at brush size 3');
  assert.equal(brushFootprint('S', 3), 1, 'a sign places one tile');
  assert.equal(brushFootprint('1', 3, { 1: { name: 'mine' } }), 1, 'a custom enemy places one tile');
  assert.equal(brushFootprint('#', 3, new Set(['x'])), 3);
  assert.equal(brushFootprint('c', 1), 1);
});

test('collapsed groups round-trip through storage text, junk reads as none', () => {
  assert.ok(COLLAPSED_GROUPS_KEY.startsWith('jump-editor:'));
  const text = serializeCollapsedGroups(new Set(['foe', 'terrain']));
  assert.deepEqual([...parseCollapsedGroups(text)].sort(), ['foe', 'terrain']);
  assert.deepEqual([...parseCollapsedGroups('not json')], []);
  assert.deepEqual([...parseCollapsedGroups('{"foe":true}')], []);
  assert.deepEqual([...parseCollapsedGroups(JSON.stringify(['foe', 3, null]))], ['foe']);
  assert.deepEqual([...parseCollapsedGroups(null)], []);
});
