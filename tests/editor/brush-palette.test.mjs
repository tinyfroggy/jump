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

// The Bosses group: every game boss and mini boss is a brush, built from GAME_BOSSES alone, so a
// boss added to the game's list shows up here with no other registration.
test('every game boss and mini boss is a brush in the Bosses group', async () => {
  const { GAME_BOSSES, GAME_BOSS_INFO } = await import('../../editor/shared/game-things.js');
  const { bossBrushItems, bossOfBrush } = await import('../../editor/rooms/brush-palette.js');
  const items = bossBrushItems(GAME_BOSSES, GAME_BOSS_INFO);
  assert.deepEqual(items.map(i => i.ch), GAME_BOSSES.map(k => `boss:${k}`));
  assert.ok(GAME_BOSSES.some(k => GAME_BOSS_INFO[k].mini), 'the mini bosses are on the list too');
  for (const it of items) {
    assert.equal(bossOfBrush(it.ch, GAME_BOSSES), it.ch.slice(5));
    assert.ok(it.name && it.label && !/^The /.test(it.label), `${it.ch} has a name and a short label`);
    assert.match(it.title, /mini boss|boss/);
  }
  assert.equal(filterBrushGroups([{ id: 'boss', title: 'Bosses', items }], 'matron')[0].items.length, 1, 'search finds a boss by name');
  assert.equal(bossOfBrush('boss:nobody', GAME_BOSSES), null);
  assert.equal(bossOfBrush('K', GAME_BOSSES), null);
  assert.equal(bossOfBrush('blk:x', GAME_BOSSES), null);
});

// The palette splits them: Mini bosses and Bosses, together every one of them, each once.
test('brush palette: the Mini bosses and Bosses groups split the game bosses, the Vesper Regent included', async () => {
  const { GAME_BOSSES, GAME_BOSS_INFO } = await import('../../editor/shared/game-things.js');
  const { bossBrushItems } = await import('../../editor/rooms/brush-palette.js');
  const mini = bossBrushItems(GAME_BOSSES, GAME_BOSS_INFO, true).map(i => i.ch);
  const big = bossBrushItems(GAME_BOSSES, GAME_BOSS_INFO, false).map(i => i.ch);
  assert.deepEqual([...mini, ...big].sort(), GAME_BOSSES.map(k => `boss:${k}`).sort());
  assert.ok(mini.includes('boss:matron') && big.includes('boss:vesper') && big.includes('boss:counterweight'));
});

test('the kind chips: every brush group the Room editor builds sits under exactly one chip', async () => {
  const { BRUSH_CATS, groupsInCat, catOfGroup, countByCat, brushCatOk } = await import('../../editor/rooms/brush-palette.js');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  const defs = /const defs = \[(.*)\];/.exec(src);
  assert.ok(defs, 'buildBrushes still lists its groups in one defs line');
  const ids = [...defs[1].matchAll(/\['([a-z]+)'/g)].map(m => m[1]);
  assert.ok(ids.length >= 9, 'the groups are read');
  for (const id of ids) {
    const homes = BRUSH_CATS.filter(c => c.groups && c.groups.includes(id));
    assert.equal(homes.length, 1, `group ${id} has one chip`);
    assert.equal(catOfGroup(id), homes[0].id);
  }
  const groups = ids.map((id, i) => ({ id, items: Array.from({ length: i + 1 }, (_, k) => ({ ch: `${id}${k}` })) }));
  assert.deepEqual(groupsInCat(groups, 'all'), groups, 'All shows every group');
  assert.deepEqual(groupsInCat(groups, 'yours').map(g => g.id), ['blocks', 'custom'], 'Yours: your blocks and your enemies');
  assert.deepEqual(groupsInCat(groups, 'pieces'), [], 'Pieces shows the saved pieces, no brushes');
  const n = countByCat(groups);
  assert.equal(n.all, groups.reduce((s, g) => s + g.items.length, 0));
  assert.equal(n.boss, groups.find(g => g.id === 'boss').items.length);
  assert.ok(brushCatOk('mini') && !brushCatOk('nope'));
});
