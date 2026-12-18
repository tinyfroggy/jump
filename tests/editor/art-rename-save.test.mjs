// R-ROOMDATA-5: renaming a drawing that is placed in room art layers must save and move the
// scenery to the new name, alongside another editor's concurrent Room save. The Art editor
// sends the renamed scenery computed from the newest saved data with the pre-rename scenery as
// its base; sending the same mutated object as both made the server treat the scenery as
// unchanged and keep the old name, which the map author gate rejects (HTTP 422).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../../editor/art/art-logic.js';
import { artSaver, saveArtEditor, roomSaver, saveRoomsEditor } from '../../editor/shared/save-paths.js';
import { startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const HEAD = '// editor data\n';
const dataFile = d => `${HEAD}export default ${JSON.stringify(d, null, 1)};\n`;
const borderedMap = () => {
  const rows = Array.from({ length: 17 }, () => '.'.repeat(30).split(''));
  for (let c = 0; c < 30; c++) { rows[0][c] = '#'; rows[16][c] = '#'; }
  for (let r = 0; r < 17; r++) { rows[r][0] = '#'; rows[r][29] = '#'; }
  return rows.map(r => r.join(''));
};
// R-ART-10: the sandbox server shares the machine with the whole suite; keep finite but
// load-tolerant limits (3000 readiness polls, 180 s per request).
const HTTP_TIMEOUT_MS = 180000;
const httpReq = (port, path, { timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end();
});
const quietHistoryWarn = () => {
  const warn = console.warn;
  console.warn = (...a) => { if (/history snapshot failed/.test(String(a[0]))) return; warn(...a); };
  return () => { console.warn = warn; };
};
const routeFetch = port => {
  const native = globalThis.fetch;
  globalThis.fetch = (url, init) => native(new URL(String(url), `http://127.0.0.1:${port}`), init);
  return () => { globalThis.fetch = native; };
};

function seedData() {
  const shipped = parseData(readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8'));
  // bell_flayed is this test's fixture drawing (renamed below), not live content a
  // beginner's copy still holds under that name (V9-BEG-1 sweep): guarantee it exists.
  const sprites = clone(shipped.sprites || {});
  if (!sprites.bell_flayed) sprites.bell_flayed = { palette: { '.': null, a: '#110a17' }, frames: [['aa', 'aa']], fps: 6 };
  const foes = clone(shipped.foes || {});
  // Foe 1 is asserted to follow the bell_flayed rename below, so the fixture world draws
  // it with the fixture drawing even if the live copy renamed its drawing away.
  foes['1'] = foes['1'] ? { ...foes['1'], sprite: 'bell_flayed' } : { name: 'The Bell-Flayed', base: 'bulwark', hp: 12, sprite: 'bell_flayed', air: false, size: 1 };
  return {
    version: 1, rooms: {}, overrides: {}, doors: [], foes,
    sprites, scenery: {
      A1: { items: [{ art: 'bell_flayed', layer: 'back', x: 32, y: 32 }], tiles: {} },
    }, blocks: {}, reskins: {},
  };
}

function fullSandbox(seed) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-art-rename-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared/save-merge.js'), join(dir, 'editor/shared/save-merge.js'));
  writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(seed));
  return dir;
}

test('R-ROOMDATA-5: renameSceneryForSave returns a renamed copy and a separate pre-rename base', () => {
  const scenery = { A1: { items: [{ art: 'bell_flayed', layer: 'back', x: 32, y: 32 }], tiles: {} } };
  const before = clone(scenery);
  const got = L.renameSceneryForSave(scenery, { bell_flayed: 'bell_renamed' }, {});
  assert.deepEqual(scenery, before, 'the input scenery is not changed');
  assert.equal(got.scenery.A1.items[0].art, 'bell_renamed', 'the saved scenery follows the rename');
  assert.equal(got.base.A1.items[0].art, 'bell_flayed', 'the base is the scenery before the rename');
  assert.notEqual(got.scenery, got.base, 'the saved scenery and its base are different objects');
  assert.notEqual(got.scenery.A1, got.base.A1, 'their room entries are different objects too');
});

test('R-ROOMDATA-5: Art rename of a drawing used in room scenery saves, moves the scenery and keeps a concurrent Room edit', async () => {
  const seed = seedData();
  const dir = fullSandbox(seed);
  const { srv, port, up, log } = await startServe({ cwd: dir });
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  const srvErr = log();
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const resetSeed = () => writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(seed));
  try {
    assert.ok(up, `sandbox server starts${srvErr ? `: ${srvErr.slice(0, 300)}` : ''}`);

    // The exact repro: rename bell_flayed -> bell_renamed while A1's art layers use it.
    const artData = clone(seed), art = artSaver(() => artData), renamed = {}, renamedBlocks = {};
    L.renameEditorDrawing(artData, 'bell_flayed', 'bell_renamed', renamed, renamedBlocks, new Set());
    const solo = (await saveArtEditor(art, readDisk(), renamed, renamedBlocks)).r;
    assert.equal(solo.ok, true, `rename save passes the real author gate (${(solo.errors || []).join('; ')})`);
    assert.equal(solo.saved, true, 'rename save wrote the data');
    let disk = readDisk();
    assert.ok(disk.sprites.bell_renamed && !disk.sprites.bell_flayed, 'drawing renamed on disk');
    assert.equal(disk.foes['1']?.sprite, 'bell_renamed', 'foe follows the rename');
    assert.equal(disk.scenery.A1?.items?.[0]?.art, 'bell_renamed', 'room art layer follows the rename on disk');

    // A concurrent Room editor save from the same loaded snapshot: both edits survive.
    resetSeed();
    const artData2 = clone(seed), art2 = artSaver(() => artData2), renamed2 = {}, renamedBlocks2 = {};
    L.renameEditorDrawing(artData2, 'bell_flayed', 'bell_renamed', renamed2, renamedBlocks2, new Set());
    const roomData = clone(seed), room = roomSaver(() => roomData);
    roomData.rooms.A14 = { name: 'Room A14', rects: [[24, 20, 1, 1]], map: borderedMap() };
    const [artRes, roomRes] = await Promise.all([
      saveArtEditor(art2, readDisk(), renamed2, renamedBlocks2).then(x => x.r),
      saveRoomsEditor(room),
    ]);
    assert.equal(artRes.ok, true, `concurrent rename save succeeds (${(artRes.errors || []).join('; ')})`);
    assert.equal(roomRes.ok, true, `concurrent Room save succeeds (${(roomRes.errors || []).join('; ')})`);
    assert.equal(artRes.saved && roomRes.saved, true, 'both saves wrote');
    disk = readDisk();
    assert.ok(disk.sprites.bell_renamed && !disk.sprites.bell_flayed, 'drawing renamed with concurrent Room save');
    assert.equal(disk.scenery.A1?.items?.[0]?.art, 'bell_renamed', 'scenery renamed with concurrent Room save');
    assert.equal(disk.rooms?.A14?.name, 'Room A14', 'concurrent Room editor edit survived');
    assert.ok(disk.rooms?.A14?.map?.length === 17, 'concurrent Room editor map survived');
  } finally {
    restoreFetch();
    restoreWarn();
    srv.kill();
    await new Promise(r => setTimeout(r, 100));
    rmSync(dir, { recursive: true, force: true });
  }
});
