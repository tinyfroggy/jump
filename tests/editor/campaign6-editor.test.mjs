// Campaign 6 editor findings (E6-1..E6-6): merge/CLI idempotence, art rename/import, door orient.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeWork } from '../../editor/shared/merge.js';
import * as L from '../../editor/art/art-logic.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });

test('E6-3: merging the same work twice does not duplicate a block (identical twin drawings)', () => {
  const mine = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, scenery: {}, reskins: {},
    sprites: { tree: art('#222222'), rock: art('#ff0000') }, blocks: {} };
  const theirs = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, scenery: {}, reskins: {},
    sprites: { tree: art('#ff0000'), tree_2: art('#ff0000') },
    blocks: { tree: { art: 'tree', base: '.' }, rock: { art: 'tree_2', base: '.' } } };
  const once = mergeWork(structuredClone(mine), structuredClone(theirs), { shipped: [] });
  assert.deepEqual(once.data.blocks, { rock: { art: 'tree_2', base: '.' } });
  const twice = mergeWork(structuredClone(once.data), structuredClone(theirs), { shipped: [] });
  assert.deepEqual(twice.data, once.data, 'second identical merge changes nothing');
  assert.deepEqual(twice.notes, [], `no spurious rename note: ${twice.notes}`);
});

test('E6-4: renaming another drawing does not corrupt scenery named "constructor"', () => {
  const scenery = { A1: { items: [{ art: 'constructor', layer: 'back', x: 0, y: 0 }], tiles: { '1,1': 'constructor', '2,2': 'tree' } } };
  const sc = structuredClone(scenery);
  L.followRenamesInScenery(sc, { tree: 'tree_2' });
  assert.deepEqual(sc.A1.tiles, { '1,1': 'constructor', '2,2': 'tree_2' });
  assert.equal(sc.A1.items[0].art, 'constructor');
  assert.equal(JSON.parse(JSON.stringify(sc)).A1.tiles['1,1'], 'constructor', 'survives JSON save');

  const data = { sprites: { tree: art('#111111'), constructor: art('#222222') }, foes: {}, blocks: { constructor: { art: 'constructor', base: '#' } }, reskins: {}, scenery: structuredClone(scenery) };
  L.applyDrawingRename(data, 'tree', 'tree_2');
  assert.deepEqual(data.scenery.A1.tiles, { '1,1': 'constructor', '2,2': 'tree_2' });
  assert.equal(data.scenery.A1.items[0].art, 'constructor');

  // Sibling: renaming "constructor" itself when no block shares the name must not invent a block.
  const noBlock = { sprites: { constructor: art('#222222') }, foes: {}, blocks: {}, reskins: {}, scenery: structuredClone(scenery) };
  L.applyDrawingRename(noBlock, 'constructor', 'oak');
  assert.deepEqual(Object.keys(noBlock.sprites), ['oak']);
  assert.deepEqual(noBlock.blocks, {}, 'no spurious block created from the inherited constructor');
});

test('E6-5: Art editor JSON import is idempotent for drawings', () => {
  const incoming = { sprites: { pine: art('#333333') }, foes: { 1: { name: 'Cat', base: 'pod', hp: 4, sprite: 'pine' } }, blocks: { pine: { art: 'pine', base: '#' } }, reskins: { wk_eye: 'pine' } };
  let cur = { sprites: {}, foes: {}, blocks: {}, reskins: {} };
  const r1 = L.importArtSections(cur, structuredClone(incoming));
  cur = { sprites: r1.sprites, foes: r1.foes, blocks: r1.blocks, reskins: r1.reskins };
  assert.deepEqual(Object.keys(cur.sprites), ['pine']);
  const r2 = L.importArtSections(cur, structuredClone(incoming));
  assert.deepEqual(Object.keys(r2.sprites), ['pine'], 'second import adds no duplicate drawing');
  assert.deepEqual(r2.sprites, cur.sprites);
  assert.deepEqual(r2.blocks, cur.blocks);
  assert.deepEqual(r2.foes, cur.foes);
  assert.deepEqual(r2.reskins, cur.reskins);
  assert.equal(r2.rename.pine, 'pine');

  // Clashing name: second import recognises the drawing under its renamed name.
  const cur2 = { sprites: { pine: art('#111111') }, foes: {}, blocks: {}, reskins: {} };
  const c1 = L.importArtSections(cur2, { sprites: { pine: art('#333333') } });
  assert.deepEqual(Object.keys(c1.sprites).sort(), ['pine', 'pine_2']);
  const c2 = L.importArtSections({ sprites: c1.sprites, foes: {}, blocks: {}, reskins: {} }, { sprites: { pine: art('#333333') } });
  assert.deepEqual(Object.keys(c2.sprites).sort(), ['pine', 'pine_2'], 'no pine_3 on re-import');
  assert.equal(c2.rename.pine, 'pine_2');
});

// --- E6-1 / E6-2: the merge-editor-data CLI -----------------------------------------
const borderedMap = ch => {
  const rows = Array.from({ length: 17 }, () => '.'.repeat(30).split(''));
  for (let c = 0; c < 30; c++) { rows[0][c] = '#'; rows[16][c] = '#'; }
  for (let r = 0; r < 17; r++) { rows[r][0] = '#'; rows[r][29] = '#'; }
  if (ch) rows[5][5] = ch;
  return rows.map(r => r.join(''));
};
const emptyData = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });

test('E6-1/E6-2: merge CLI accepts work using the recipient foes/world starts and refuses a second file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c6-cli-'));
  try {
    for (const d of ['js', 'tools', 'editor']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    const dataFile = join(dir, 'js/works/custom-data.js');
    const HEAD = '// editor data\n';
    const base = { ...emptyData(),
      rooms: { B9: { name: 'Cave Mouth', rects: [[20, 20, 1, 1]], world: 'cave', start: true, worldName: 'Cave', map: borderedMap('P') } },
      foes: { 1: { name: 'Local', base: 'bulwark', hp: 12, sprite: 'pic', air: false, size: 1 } },
      sprites: { pic: art('#111111') } };
    writeFileSync(dataFile, `${HEAD}export default ${JSON.stringify(base, null, 1)};\n`);
    const runCli = args => spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', ...args], { cwd: dir, encoding: 'utf8' });
    const writeAdded = (name, data) => { const f = join(dir, name); writeFileSync(f, JSON.stringify(data)); return f; };

    // A room placing foe 1, an enemy defined only in this copy's (the recipient's) data.
    const foeRoom = writeAdded('foe-room.json', { ...emptyData(), rooms: { A9: { name: 'FoeRoom', rects: [[20, 21, 1, 1]], map: borderedMap('1') } } });
    let r = runCli([foeRoom, '--dry-run']);
    assert.equal(r.status, 0, `foe defined only in the recipient is accepted: ${r.stdout} ${r.stderr}`);

    // A second room of a separate map whose start room is only in the recipient's data.
    const caveRoom = writeAdded('cave-room.json', { ...emptyData(),
      rooms: { B10: { name: 'Cave Deep', rects: [[21, 20, 1, 1]], world: 'cave', map: borderedMap(null) } },
      doors: [['B9', 'B10', {}]] });
    r = runCli([caveRoom, '--dry-run']);
    assert.equal(r.status, 0, `world start defined only in the recipient is accepted: ${r.stdout} ${r.stderr}`);

    // The same foe room inside a shared-map wrapper (.jump-map.json) is accepted too.
    const wrapped = writeAdded('wrapped.json', { kind: 'jump-shared-map', format: 1, header: { name: 'W', roomCount: 1 },
      data: { ...emptyData(), rooms: { A9: { name: 'FoeRoom', rects: [[20, 21, 1, 1]], map: borderedMap('1') } } } });
    r = runCli([wrapped, '--dry-run']);
    assert.equal(r.status, 0, `wrapped shared map using the recipient foe is accepted: ${r.stdout} ${r.stderr}`);

    // Two positional files: the second must not be silently ignored.
    const before = readFileSync(dataFile, 'utf8');
    r = runCli([foeRoom, caveRoom, '--dry-run']);
    assert.notEqual(r.status, 0, 'a second positional file is refused');
    assert.match(`${r.stdout}${r.stderr}`, /only one|second|extra/i);
    assert.equal(readFileSync(dataFile, 'utf8'), before, 'nothing written');

    // And a real merge of the foe room passes the author gate in the throwaway copy.
    r = runCli([foeRoom]);
    assert.equal(r.status, 0, `real merge passes the author checks: ${r.stdout} ${r.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// --- E6-6: door orient --------------------------------------------------------------
test('E6-6: a door with orient H is carved on the H wall by the author tool, as the preview shows', () => {
  // An L-shaped room's map fills the quadrant outside its cells with rock; only its own
  // cells are open inside the rock border.
  const lMap = cells => {
    const g = Array.from({ length: 34 }, () => Array(60).fill('#'));
    for (const [x0, y0] of cells) for (let r = y0 * 17; r < (y0 + 1) * 17; r++) for (let c = x0 * 30; c < (x0 + 1) * 30; c++)
      g[r][c] = (r === y0 * 17 || c === x0 * 30 || r === (y0 + 1) * 17 - 1 || c === (x0 + 1) * 30 - 1) ? '#' : '.';
    return g.map(r => r.join(''));
  };
  const mkData = opts => ({ ...emptyData(),
    rooms: {
      A9: { name: 'A', rects: [[20, 20, 2, 1], [20, 21, 1, 1]], map: lMap([[0, 0], [1, 0], [0, 1]]) },
      B9: { name: 'B', rects: [[22, 20, 1, 2], [21, 21, 1, 1]], map: lMap([[1, 0], [1, 1], [0, 1]]) },
    },
    doors: [['A9', 'B9', opts]] });
  const author = data => {
    const dir = mkdtempSync(join(tmpdir(), 'jump-c6-door-'));
    try {
      for (const d of ['js', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
      writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
      const r = spawnSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8' });
      return { status: r.status, out: `${r.stdout}${r.stderr}` };
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
  };
  // off 13 fits an H screen (30 tiles) but not the V wall (17) these rooms also share.
  const withOrient = author(mkData({ orient: 'H', cell: 0, off: 13, size: 4 }));
  assert.equal(withOrient.status, 0, `orient H accepted at save as at preview: ${withOrient.out}`);
  const without = author(mkData({ cell: 0, off: 13, size: 4 }));
  assert.notEqual(without.status, 0, `control without orient still fails on the default V wall: ${without.out}`);
});
