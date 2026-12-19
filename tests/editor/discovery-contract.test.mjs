// The auto-discovery contract (V2-content-3): every reusable definition kind an editor can
// create through the data shape — foes (every tier incl. legacy), drawings, blocks, reskins —
// must appear in every compatible discovery surface with NO per-kind registration: the Library
// catalog, Studio search, foe descriptors (ADR-1), the share gate, and work merges. The Room
// brush groups and Art-layers picker are DOM builders; their generic derivations (groups built
// from Object.keys(data.foes) / data.blocks, picker from Object.keys(data.sprites)) are pinned
// by source assertions so a hardcoded per-kind list fails here. The table at the bottom also
// pins the data sections themselves: a new section in EMPTY() without a surface row fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../support/harness.mjs';
import { EMPTY } from '../../editor/shared/common.js';
import { buildCatalog } from '../../editor/library/catalog.js';
import { buildIndex } from '../../editor/studio/search.js';
import { allFoeDescriptors, customFoeBrushGlyphs } from '../../editor/shared/foe-core.js';
import { resolveTilesKey, advertisedBrushKey } from '../../editor/shared/shortcut-table.js';
import { validateShareData } from '../../editor/shared/share.js';
import { mergeWork } from '../../editor/shared/merge.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const spr = kind => ({ palette: { '.': null, a: '#ff0000' }, frames: [['aa', 'aa']], ...(kind ? { kind } : {}) });

// One of every definition kind, data-only (no registration anywhere).
function fixture() {
  return {
    version: 1, rooms: {}, overrides: {}, doors: [],
    foes: {
      '2': { name: 'Plain Two', base: 'crawler', hp: 3, sprite: 'pic_enemy', size: 1 },
      C: { name: 'Letter Mini', base: 'charger', hp: 120, tier: 'mini', boss: true, reward: 'vessel', sprite: 'pic_boss', size: 2 },
      V: { name: 'Letter Boss', base: 'sentry', hp: 80, tier: 'boss', boss: true, sprite: 'pic_boss', size: 2, fight: { phases: [{ from: 1, moves: [{ move: 'shoot', n: 2 }] }] } },
      '9': { name: 'Legacy Nine', base: 'pod', hp: 500, boss: true, sprite: 'pic_enemy', size: 1 },
    },
    sprites: { pic_enemy: spr('enemy'), pic_boss: spr('boss'), pic_block: spr('block'), pic_char: spr('character') },
    blocks: { myblock: { art: 'pic_block', base: '#' }, otherblk: { art: 'pic_enemy', base: '~' } },
    reskins: { wk_eye: 'pic_enemy' },
    scenery: {},
  };
}
const emptyWork = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });

test('discovery: every definition kind appears in catalog, search and descriptors with no registration', () => {
  const data = fixture();
  const cat = buildCatalog({ data, maps: {}, rooms: {}, game: {} });
  const catIds = new Set(cat.map(e => e.id));
  for (const g of Object.keys(data.foes)) assert.ok(catIds.has(`foe:${g}`), `Library missing foe ${g}`);
  for (const n of Object.keys(data.sprites)) assert.ok(catIds.has(`drawing:${n}`), `Library missing drawing ${n}`);
  for (const n of Object.keys(data.blocks)) assert.ok(catIds.has(`block:${n}`), `Library missing block ${n}`);
  // A reskin shows on the shipped thing's card as your redraw.
  const eye = cat.find(e => e.id === 'enemy:e');
  assert.ok(eye && eye.art && eye.art.from === 'mine' && eye.art.key === 'pic_enemy', 'reskin surfaces on the shipped enemy card');

  const idx = buildIndex(data, {});
  for (const g of Object.keys(data.foes)) assert.ok(idx.some(e => e.id === g && ['enemy', 'boss'].includes(e.kind)), `search missing foe ${g}`);
  for (const n of Object.keys(data.sprites)) assert.ok(idx.some(e => e.kind === 'drawing' && e.id === n), `search missing drawing ${n}`);
  for (const n of Object.keys(data.blocks)) assert.ok(idx.some(e => e.kind === 'block' && e.id === n), `search missing block ${n} (V2-content-3)`);

  const desc = new Set(allFoeDescriptors(data, {}).map(d => d.id));
  for (const g of Object.keys(data.foes)) assert.ok(desc.has(`custom:${g}`), `descriptor missing foe ${g}`);
});

test('discovery: the fixture passes the share gate and survives a merge into empty work whole', () => {
  const data = fixture();
  assert.deepEqual(validateShareData(data, { knownRooms: ['A1'], shippedRooms: ['A1'] }), []);
  const { data: merged } = mergeWork(emptyWork(), structuredClone(data), { shipped: ['A1'] });
  assert.deepEqual(validateShareData(merged, { knownRooms: ['A1'], shippedRooms: ['A1'] }), []);
  for (const g of Object.keys(data.foes)) assert.ok(merged.foes[g], `merged foe ${g} lost`);
  for (const n of Object.keys(data.sprites)) assert.ok(merged.sprites[n], `merged drawing ${n} lost`);
  for (const n of Object.keys(data.blocks)) assert.ok(merged.blocks[n], `merged block ${n} lost`);
  assert.equal(merged.reskins.wk_eye, 'pic_enemy', 'merged reskin kept');
});

test('discovery: every placeable kind is placeable in the Room editor (brush list + digit key, V2-beginner-2)', () => {
  const data = fixture();
  const glyphs = customFoeBrushGlyphs(data);
  for (const g of Object.keys(data.foes)) assert.ok(glyphs.includes(g), `foe ${g} (${data.foes[g].tier || 'enemy'}) has no Room brush`);
  for (const g of Object.keys(data.foes)) {
    if (/^[1-9]$/.test(g)) assert.equal(resolveTilesKey(g, { ownFoes: Object.keys(data.foes) })?.ch, g, `digit foe ${g} is not picked by its key`);
  }
  // No key silently means two things: while own foe '2' exists its digit resolves to it and
  // Plank ('=') advertises no digit; with no such foe, Plank advertises '2' again (studio default).
  assert.equal(advertisedBrushKey('2', { ownFoes: Object.keys(data.foes) }), '2');
  assert.notEqual(advertisedBrushKey('=', { ownFoes: Object.keys(data.foes) }), '2', 'terrain must not advertise a digit an own foe owns');
  assert.equal(advertisedBrushKey('='), '2', 'without that foe, Plank advertises 2 (studio default)');
  assert.equal(resolveTilesKey('5', { ownFoes: Object.keys(data.foes) })?.ch, 'A', 'a free digit stays its terrain key (5 = Hook anchor)');
});

test('discovery: brush groups and art picker derive generically from the data (no per-kind lists)', () => {
  const rooms = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.match(rooms, /Object\.keys\(data\.blocks\)\.filter\(n => Object\.hasOwn\(data\.sprites, data\.blocks\[n\]\.art\)\)/, 'Your blocks brush group derives from data.blocks');
  assert.match(rooms, /customFoeBrushGlyphs\(data\)/, 'Your enemies brush group derives from data.foes via the shared helper');
  const artLayers = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.ok(artLayers.includes('Object.keys(data.sprites)'), 'drawing pickers derive from data.sprites');
});

// The section registry (V3-content-5): every section of the editor-data shape names the
// surfaces it must appear on, and each row is a PROBE that really runs those builders on a
// sentinel fixture containing one entry of that section. A row that merely claims a surface
// in words (the planted-'gadgets' experiment: a lying row passed 4/4) fails here, because
// the sentinel entry is in no catalog/search/descriptor/gate/merge output. Adding a section
// to EMPTY() without a working probe fails too.
const SECTION_PROBES = {
  version: {
    sentinel: d => { d.version = 99; },
    // The author gate reads CUSTOM.version from the data file (checkArt), so the wiring pin is
    // its version check; the share preview gate deliberately does not re-check version.
    check: () => /CUSTOM\.version !== 1/.test(readFileSync(join(ROOT, 'tools/works/custom-apply.mjs'), 'utf8')) || 'the author gate does not refuse a non-1 data version',
  },
  rooms: {
    sentinel: d => { d.rooms.A9 = { name: 'Probe Room', rects: [[0, 0, 1, 1]], map: ['.#'] }; },
    check: d => buildIndex(d, {}).some(e => e.kind === 'room' && e.id === 'A9') || 'a new room is not in Studio search',
  },
  overrides: {
    sentinel: d => { d.overrides.A1 = { map: ['.#'] }; },
    check: d => buildIndex(d, { A1: 'Wake' }).some(e => e.kind === 'room' && e.id === 'A1' && /Changed by you/.test(e.sub)) || 'a repainted room is not in Studio search as changed',
  },
  doors: {
    sentinel: d => { d.rooms.A9 = { name: 'Probe Room', rects: [[0, 0, 1, 1]], map: ['.#'] }; d.doors = [['A9', 'A1', {}]]; },
    check: d => mergeWork(emptyWork(), structuredClone(d), { shipped: ['A1'] }).data.doors.length === 1 || 'a door is lost in a work merge',
  },
  foes: {
    sentinel: d => { d.sprites.pic_probe = spr('enemy'); d.foes['2'] = { name: 'Probe Foe', base: 'crawler', hp: 3, sprite: 'pic_probe', size: 1 }; },
    check: d => {
      const catIds = new Set(buildCatalog({ data: d, maps: {}, rooms: {}, game: {} }).map(e => e.id));
      if (!catIds.has('foe:2')) return 'a foe is not in the Library catalog';
      if (!buildIndex(d, {}).some(e => e.id === '2' && e.kind === 'enemy')) return 'a foe is not in Studio search';
      if (!allFoeDescriptors(d, {}).some(x => x.id === 'custom:2')) return 'a foe has no descriptor';
      if (!customFoeBrushGlyphs(d).includes('2')) return 'a foe is not placeable in the Room editor (no brush)';
      if (resolveTilesKey('2', { ownFoes: ['2'] })?.ch !== '2') return 'a digit foe cannot be picked by its number key (shortcut-table rank 4)';
      return true;
    },
  },
  sprites: {
    sentinel: d => { d.sprites.pic_probe = spr('enemy'); },
    check: d => {
      const catIds = new Set(buildCatalog({ data: d, maps: {}, rooms: {}, game: {} }).map(e => e.id));
      if (!catIds.has('drawing:pic_probe')) return 'a drawing is not in the Library catalog';
      if (!buildIndex(d, {}).some(e => e.kind === 'drawing' && e.id === 'pic_probe')) return 'a drawing is not in Studio search';
      return true;
    },
  },
  scenery: {
    sentinel: d => {
      d.sprites.pic_probe = spr('enemy');
      d.rooms.A9 = { name: 'Probe Room', rects: [[0, 0, 1, 1]], map: ['.#'] };
      d.scenery.A9 = { items: [{ art: 'pic_probe', layer: 'back', x: 1, y: 1 }] };
    },
    check: d => {
      const entry = buildCatalog({ data: d, maps: {}, rooms: {}, game: {} }).find(e => e.id === 'drawing:pic_probe');
      return (entry && entry.usedIn.includes('A9')) || 'scenery using a drawing does not surface in the Library (used-in rooms)';
    },
  },
  blocks: {
    sentinel: d => { d.sprites.pic_probe = spr('block'); d.blocks.probeblk = { art: 'pic_probe', base: '#' }; },
    check: d => {
      const catIds = new Set(buildCatalog({ data: d, maps: {}, rooms: {}, game: {} }).map(e => e.id));
      if (!catIds.has('block:probeblk')) return 'a block is not in the Library catalog';
      if (!buildIndex(d, {}).some(e => e.kind === 'block' && e.id === 'probeblk')) return 'a block is not in Studio search';
      return true;
    },
  },
  reskins: {
    sentinel: d => { d.sprites.pic_probe = spr('enemy'); d.reskins = { wk_eye: 'pic_probe' }; },
    check: d => {
      const eye = buildCatalog({ data: d, maps: {}, rooms: {}, game: {} }).find(e => e.id === 'enemy:e');
      return (eye && eye.art && eye.art.from === 'mine' && eye.art.key === 'pic_probe') || 'a reskin does not surface on the shipped enemy card';
    },
  },
};
test('discovery: every data section has a sentinel probe that really runs its surfaces', () => {
  for (const section of Object.keys(EMPTY())) {
    const probe = SECTION_PROBES[section];
    assert.ok(probe, `data section '${section}' has no discovery probe in tests/editor/discovery-contract.test.mjs — add one that RUNS the real catalog/search/descriptor/gate/merge builders on a sentinel entry (a words-only row does not count, V3-content-5)`);
    const data = { ...emptyWork(), rooms: {}, overrides: {} };
    probe.sentinel(data);
    assert.equal(probe.check(data), true, `section '${section}': ${probe.check(data)}`);
  }
});
