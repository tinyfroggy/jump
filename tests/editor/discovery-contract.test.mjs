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
import { allFoeDescriptors } from '../../editor/shared/foe-core.js';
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

test('discovery: brush groups and art picker derive generically from the data (no per-kind lists)', () => {
  const rooms = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.match(rooms, /Object\.keys\(data\.blocks\)\.filter\(n => Object\.hasOwn\(data\.sprites, data\.blocks\[n\]\.art\)\)/, 'Your blocks brush group derives from data.blocks');
  assert.match(rooms, /grp === 'custom' \? Object\.keys\(data\.foes\)\.sort\(\)/, 'Your enemies brush group derives from data.foes');
  const artLayers = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.ok(artLayers.includes('Object.keys(data.sprites)'), 'drawing pickers derive from data.sprites');
});

// The section registry: every section of the editor-data shape must name its discovery
// surfaces here. Adding a section to EMPTY() (common.js) without a row fails this test —
// that is what would have caught blocks-missing-from-search and unsorted room fields.
const SURFACE_ROWS = {
  version: 'the file version every gate reads (share.js SECTIONS check + custom.js CUSTOM.version)',
  rooms: 'Studio search kind room; catalog used-in maps; merge rooms',
  overrides: 'Studio search (changed room); catalog maps; merge overrides',
  doors: 'merge doors; author gate door specs',
  foes: 'catalog foe:; search enemy/boss; descriptors custom:; room brushes custom group',
  sprites: 'catalog drawing:; search drawing; art layers picker; foe/block art references',
  scenery: 'catalog rooms-showing; room art layers',
  blocks: 'catalog block:; search block; room brushes blocks group',
  reskins: 'catalog redrawn marks (art.from mine); runtime reskin lookups',
};
test('discovery: every data section has a named discovery surface row', () => {
  for (const section of Object.keys(EMPTY())) {
    assert.ok(Object.hasOwn(SURFACE_ROWS, section), `data section '${section}' has no discovery-surface row in tests/editor/discovery-contract.test.mjs — give it one (catalog/search/brushes/descriptors/gate) or remove the section`);
  }
});
