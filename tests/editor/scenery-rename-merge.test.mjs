// R-ROOMDATA-7: an Art editor drawing/block rename that overlaps a Room editor save using the old
// names — a new scenery room, or an edit to the same room's art layers — and two Art renames
// touching one room must both save without 422 in every order. The Art save carries its rename
// maps (validated by the dev server), the server applies them to the merged scenery and to every
// section that references drawings/blocks (foes, blocks, reskins, scenery items and tiles), and a
// later stale save follows renames already saved. Pure merge test + real sandbox serve + author gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeSections, applyRenamesToData } from '../../editor/shared/save-merge.js';
import * as L from '../../editor/art/art-logic.js';
import { artSaver, saveArtEditor, roomSaver, saveRoomsEditor } from '../../editor/shared/save-paths.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const HEAD = '// editor data\n';
const dataFile = d => `${HEAD}export default ${JSON.stringify(d, null, 1)};\n`;
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const item = (x, y, name) => ({ art: name, layer: 'back', x, y });
const borderedMap = () => {
  const rows = Array.from({ length: 17 }, () => '.'.repeat(30).split(''));
  for (let c = 0; c < 30; c++) { rows[0][c] = '#'; rows[16][c] = '#'; }
  for (let r = 0; r < 17; r++) { rows[r][0] = '#'; rows[r][29] = '#'; }
  return rows.map(r => r.join(''));
};
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const HTTP_TIMEOUT_MS = 30000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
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
  return {
    version: 1, rooms: {}, overrides: {}, doors: [],
    foes: { ...clone(shipped.foes || {}), 2: { name: 'Rename Foe', base: 'crawler', hp: 4, sprite: 'ren_a' } },
    sprites: { ...clone(shipped.sprites || {}), ren_a: art('#aabbcc'), ren_b: art('#ccbbaa') },
    scenery: {
      A1: { items: [item(8, 8, 'ren_a'), item(16, 16, 'ren_b')], tiles: { '4,4': 'ren_a' } },
      A2: { items: [item(4, 4, 'ren_b')], tiles: {} },
    },
    blocks: { ren_a: { art: 'ren_a', base: '#' } },
    reskins: { wk_salvager: 'ren_b' },
  };
}

function referenceProblems(d) {
  const out = [], sprites = d.sprites || {}, blocks = d.blocks || {};
  for (const [id, sc] of Object.entries(d.scenery || {})) {
    if (!sc || typeof sc !== 'object') continue;
    (Array.isArray(sc.items) ? sc.items : []).forEach((it, i) => {
      if (it && it.art != null && !Object.hasOwn(sprites, it.art)) out.push(`scenery ${id} #${i + 1}: missing drawing ${it.art}`);
    });
    for (const [at, name] of Object.entries(sc.tiles || {})) if (!Object.hasOwn(blocks, name)) out.push(`scenery ${id} tile ${at}: missing block ${name}`);
  }
  for (const [name, b] of Object.entries(d.blocks || {})) if (b && b.art != null && !Object.hasOwn(sprites, b.art)) out.push(`block ${name}: missing drawing ${b.art}`);
  for (const [g, f] of Object.entries(d.foes || {})) if (f && f.sprite && !Object.hasOwn(sprites, f.sprite)) out.push(`enemy ${g}: missing drawing ${f.sprite}`);
  for (const [target, name] of Object.entries(d.reskins || {})) if (typeof name === 'string' && !Object.hasOwn(sprites, name)) out.push(`reskin ${target}: missing drawing ${name}`);
  return out;
}

function fullSandbox(seed) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-scenery-rename-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared/save-merge.js'), join(dir, 'editor/shared/save-merge.js'));
  writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(seed));
  return dir;
}

test('R-ROOMDATA-7: merged scenery and reference sections follow the rename map; metadata covers the pure merge', () => {
  const base = {
    scenery: {
      A1: { items: [item(1, 1, 'ren_a'), item(2, 2, 'ren_b')], tiles: { '3,3': 'ren_a' } },
    },
    foes: { 2: { name: 'Foe', base: 'crawler', hp: 4, sprite: 'ren_a' } },
    blocks: { b1: { art: 'ren_a', base: '#' } },
    reskins: { wk_salvager: 'ren_b' },
  };
  // Rename map for ren_a -> ren_a2 and block ren_a -> ren_a2 (same-name block moves).
  const renames = { ren_a: 'ren_a2' }, renamedBlocks = { ren_a: 'ren_a2' };
  // Concurrent Room editor: adds room A4 using ren_a and edits A1's art layer adding ren_a.
  const latest = clone(base);
  latest.scenery.A4 = { items: [item(9, 9, 'ren_a')], tiles: { '1,1': 'ren_a' } };
  latest.scenery.A1.items.push(item(7, 7, 'ren_a'));
  const { scenery: renamedScenery, base: sceneryBase } = L.renameSceneryForSave(base.scenery, renames, renamedBlocks);
  const ours = clone(base);
  ours.scenery = renamedScenery;
  ours.blocks = { b1: { art: 'ren_a2', base: '#' } };
  const merged = mergeSections(latest, ours, { scenery: sceneryBase, foes: base.foes, blocks: { ren_a: base.blocks.b1 }, reskins: base.reskins }, { renames, renamedBlocks });
  const sc = merged.sections.scenery;
  assert.equal(sc.A4.items[0].art, 'ren_a2', 'concurrently added scenery room follows the drawing rename');
  assert.equal(sc.A4.tiles['1,1'], 'ren_a2', 'concurrently added tile follows the block rename');
  assert.deepEqual(sc.A1.items.map(it => it.art), ['ren_a2', 'ren_b', 'ren_a2'], 'same-room art layer edit is kept and renamed');
  assert.equal(sc.A1.tiles['3,3'], 'ren_a2', 'existing tile follows the block rename');
  assert.equal(merged.sections.foes[2].sprite, 'ren_a2', 'foe sprite follows the drawing rename');
  assert.equal(merged.sections.blocks.b1.art, 'ren_a2', 'block art follows the drawing rename');
  assert.equal(merged.sections.reskins.wk_salvager, 'ren_b', 'unrenamed reskin stays');

  // The same pure merge gets the rename map from renameSceneryForSave's recorded metadata.
  const latest2 = clone(base);
  latest2.scenery.A4 = { items: [item(9, 9, 'ren_a')], tiles: {} };
  const viaMeta = mergeSections(latest2, { scenery: renamedScenery }, { scenery: sceneryBase }).sections.scenery;
  assert.equal(viaMeta.A4.items[0].art, 'ren_a2', 'metadata on renameSceneryForSave scenery makes a 3-arg merge follow the rename');

  // applyRenamesToData itself updates every reference section, including tiles' block map.
  const data = clone(base);
  applyRenamesToData(data, { ren_a: 'ren_a2' }, { ren_a: 'ren_a2' });
  assert.equal(data.foes[2].sprite, 'ren_a2');
  assert.equal(data.blocks.b1.art, 'ren_a2');
  assert.equal(data.scenery.A1.items[0].art, 'ren_a2');
  assert.equal(data.scenery.A1.tiles['3,3'], 'ren_a2');
});

test('R-ROOMDATA-7: concurrent Art rename and Room scenery saves pass the real map author gate in every order', async () => {
  const seed = seedData();
  const dir = fullSandbox(seed), port = await freePort();
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  let srvErr = '';
  srv.stderr.on('data', d => srvErr += d);
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const reset = () => writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(seed));
  const prepareArtRename = (old, next, data = seed) => {
    const artData = clone(data), saver = artSaver(() => artData), renamed = {}, renamedBlocks = {};
    L.renameEditorDrawing(artData, old, next, renamed, renamedBlocks, new Set());
    return { data: artData, saver, renamed, renamedBlocks };
  };
  const saveArt = ed => saveArtEditor(ed.saver, readDisk(), ed.renamed, ed.renamedBlocks).then(x => x.r);
  const runOrder = async (order, a, r) => {
    if (order === 'both at once') return Promise.all([a(), r()]);
    if (order === 'art first') { const ra = await a(); return [ra, await r()]; }
    const rr = await r();
    return [await a(), rr];
  };
  const orders = ['both at once', 'room first', 'art first'];
  try {
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r2 => setTimeout(r2, 100)); }
    }
    assert.ok(up, `sandbox server starts${srvErr ? `: ${srvErr.slice(0, 300)}` : ''}`);

    // (a) New scenery room using the renamed drawing + Room room addition.
    for (const order of orders) {
      reset();
      const artEd = prepareArtRename('ren_a', 'ren_a2');
      const roomData = clone(seed), room = roomSaver(() => roomData);
      roomData.rooms.A14 = { name: 'Added A14', rects: [[24, 20, 1, 1]], map: borderedMap() };
      roomData.scenery.A4 = { items: [item(16, 16, 'ren_a')], tiles: { '1,1': 'ren_a' } };
      const [ra, rr] = await runOrder(order, () => saveArt(artEd), () => saveRoomsEditor(room));
      assert.equal(ra.ok && ra.saved, true, `a/${order}: Art rename save passes the author gate (${(ra.errors || []).join('; ')})`);
      assert.equal(rr.ok && rr.saved, true, `a/${order}: Room save passes the author gate (${(rr.errors || []).join('; ')})`);
      assert.deepEqual(ra.conflicts, [], `a/${order}: no Art conflicts`);
      assert.deepEqual(rr.conflicts, [], `a/${order}: no Room conflicts`);
      const d = readDisk();
      assert.equal(d.rooms?.A14?.name, 'Added A14', `a/${order}: added room survived`);
      assert.equal(d.scenery?.A4?.items?.[0]?.art, 'ren_a2', `a/${order}: new scenery room item follows rename`);
      assert.equal(d.scenery?.A4?.tiles?.['1,1'], 'ren_a2', `a/${order}: new scenery room tile follows block rename`);
      assert.ok(d.sprites.ren_a2 && !d.sprites.ren_a, `a/${order}: drawing renamed on disk`);
      assert.equal(d.scenery.A1.items[0].art, 'ren_a2', `a/${order}: A1 item renamed`);
      assert.equal(d.scenery.A1.tiles['4,4'], 'ren_a2', `a/${order}: A1 tile follows block rename`);
      assert.equal(d.foes?.['2']?.sprite, 'ren_a2', `a/${order}: foe follows rename`);
      assert.equal(d.blocks?.ren_a2?.art, 'ren_a2', `a/${order}: same-name block moved and follows rename`);
      assert.equal(d.blocks?.ren_a, undefined, `a/${order}: old block name gone`);
      assert.deepEqual(referenceProblems(d), [], `a/${order}: referential integrity`);
    }

    // (b) Same-room art layer edit: Room editor adds item ren_a to A1 while Art renames ren_a.
    for (const order of orders) {
      reset();
      const artEd = prepareArtRename('ren_a', 'ren_a2');
      const roomData = clone(seed), room = roomSaver(() => roomData);
      roomData.scenery.A1.items.push(item(24, 10, 'ren_a'));
      const [ra, rr] = await runOrder(order, () => saveArt(artEd), () => saveRoomsEditor(room));
      assert.equal(ra.ok && ra.saved, true, `b/${order}: Art rename save passes the author gate (${(ra.errors || []).join('; ')})`);
      assert.equal(rr.ok && rr.saved, true, `b/${order}: Room save passes the author gate (${(rr.errors || []).join('; ')})`);
      const d = readDisk();
      const items = d.scenery?.A1?.items || [];
      assert.equal(items.length, 3, `b/${order}: room edit and both original items survive (${JSON.stringify(items)})`);
      assert.ok(items.some(it => it.x === 24 && it.art === 'ren_a2'), `b/${order}: the Room editor's added item is kept and renamed (${JSON.stringify(items)})`);
      assert.deepEqual(items.map(it => it.art), ['ren_a2', 'ren_b', 'ren_a2'], `b/${order}: every A1 item follows the rename`);
      assert.deepEqual(referenceProblems(d), [], `b/${order}: referential integrity`);
    }

    // (c) Two Art renames touching one room A1 (ren_a -> ren_a2 and ren_b -> ren_b2), both loaded
    // from the same seed snapshot, saved in every order.
    for (const order of orders) {
      reset();
      const artA = prepareArtRename('ren_a', 'ren_a2');
      const artB = prepareArtRename('ren_b', 'ren_b2');
      const [ra, rb] = await runOrder(order, () => saveArt(artA), () => saveArt(artB));
      assert.equal(ra.ok && ra.saved, true, `c/${order}: first rename save passes the author gate (${(ra.errors || []).join('; ')})`);
      assert.equal(rb.ok && rb.saved, true, `c/${order}: second rename save passes the author gate (${(rb.errors || []).join('; ')})`);
      const d = readDisk();
      assert.ok(d.sprites.ren_a2 && d.sprites.ren_b2 && !d.sprites.ren_a && !d.sprites.ren_b, `c/${order}: both drawings renamed on disk`);
      assert.deepEqual(d.scenery.A1.items.map(it => it.art), ['ren_a2', 'ren_b2'], `c/${order}: both renames reach the same room`);
      assert.equal(d.scenery.A2.items[0].art, 'ren_b2', `c/${order}: second room follows ren_b rename`);
      assert.equal(d.foes?.['2']?.sprite, 'ren_a2', `c/${order}: foe follows ren_a rename`);
      assert.equal(d.reskins?.wk_salvager, 'ren_b2', `c/${order}: reskin follows ren_b rename`);
      assert.deepEqual(referenceProblems(d), [], `c/${order}: referential integrity`);
    }
  } finally {
    restoreFetch();
    restoreWarn();
    srv.kill();
    await new Promise(r => setTimeout(r, 100));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('R-ROOMDATA-7: the dev server rejects malformed rename maps before writing', async () => {
  const seed = seedData();
  const dir = fullSandbox(seed), port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  const diskText = () => readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8');
  const post = body => httpReq(port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'sandbox server starts');
    const before = diskText();
    const base = { sprites: clone(seed.sprites), foes: clone(seed.foes), blocks: clone(seed.blocks), reskins: clone(seed.reskins), scenery: clone(seed.scenery) };
    const bad = [
      { renames: ['ren_a', 'ren_a2'] },
      { renames: 'ren_a' },
      { renames: { ren_a: 7 } },
      { renames: { 'Bad Name': 'ren_a2' } },
      { renames: { ren_a: 'Bad Name' } },
      { renamedBlocks: [] },
      { renamedBlocks: { ren_a: null } },
    ];
    for (const maps of bad) {
      const r = await post({ sections: base, base, ...maps });
      assert.equal(r.status, 400, `malformed ${JSON.stringify(maps)} is refused: ${r.body.slice(0, 200)}`);
      const parsed = JSON.parse(r.body);
      assert.equal(parsed.ok, false);
      assert.ok((parsed.errors || []).length > 0, 'a plain error message is returned');
    }
    // renaming maps without sections/base is refused too
    const plain = await post({ data: seed, renames: { ren_a: 'ren_a2' } });
    assert.equal(plain.status, 400, 'renames on a non-merged save is refused');
    assert.equal(diskText(), before, 'a rejected rename request writes nothing');
  } finally {
    srv.kill();
    await new Promise(r => setTimeout(r, 100));
    rmSync(dir, { recursive: true, force: true });
  }
});
