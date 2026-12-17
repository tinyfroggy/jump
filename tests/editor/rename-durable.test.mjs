// Round-5 rename durability and merge edges (rows 174/175/176/182/184/186/191):
// - a freed drawing name reused in the same save keeps the new references (R-ROOMDATA-8/-DEVX-19);
// - a concurrent pixel edit to a renamed drawing lands on the new name, never a duplicate (R-ROOMDATA-9);
// - rename maps without a base are refused with 400 and write nothing (R-ROOMDATA-10);
// - rename knowledge survives a dev-server restart (R-GAMEPLAY-10 / R-PLAY-10);
// - chains and rename-backs resolve the intermediate stale name (R-ART-14).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeSections } from '../../editor/shared/save-merge.js';
import * as L from '../../editor/art/art-logic.js';
import { artSaver, saveArtEditor, roomSaver, saveRoomsEditor } from '../../editor/shared/save-paths.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const HEAD = '// editor data\n';
const dataFile = d => `${HEAD}export default ${JSON.stringify(d, null, 1)};\n`;
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const item = (x, y, name) => ({ art: name, layer: 'back', x, y });
const RENAME_LOG = 'js/works/.custom-data-renames.json';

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
  const dir = mkdtempSync(join(tmpdir(), 'jump-rename-durable-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared/save-merge.js'), join(dir, 'editor/shared/save-merge.js'));
  writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(seed));
  try { unlinkSync(join(dir, RENAME_LOG)); } catch { /* no old log in a fresh sandbox */ }
  return dir;
}

function prepareRename(data, oldName, newName) {
  const d = clone(data), saver = artSaver(() => d), renamed = {}, renamedBlocks = {};
  L.renameEditorDrawing(d, oldName, newName, renamed, renamedBlocks, new Set());
  return { data: d, saver, renamed, renamedBlocks };
}

// --- pure merge semantics (R-ROOMDATA-9 tear property, R-DEVX-19 scoping) ---------------------
test('R-ROOMDATA-9: a concurrent edit to a renamed drawing lands on the new name, never a duplicate', () => {
  // Mirrors the re-audit tear property (minimal counterexample 0,0,0, replay token
  // tpbt1_VFBCVAEAqABfPXFaDIEDAAQAAAQAAAQAAwAAAQABAQACAbcGxxI) over every name/extra combination.
  const names = ['ren_a', 'ren_b', 'ren_c', 'ren_d'];
  let cases = 0;
  for (let nameMask = 0; nameMask < 4; nameMask++) {
    for (let editMask = 0; editMask < 4; editMask++) {
      for (let extra = 0; extra < 4; extra++) {
        const oldName = names[nameMask & 3], newName = names[(nameMask + 1 + (nameMask >> 1)) & 3];
        if (oldName === newName) continue;
        const oldArt = art('#111111'), editedArt = art('#222222');
        const base = {
          sprites: { [oldName]: oldArt, keep: art('#333333') },
          foes: { 2: { name: 'Foe', base: 'crawler', hp: 4, sprite: oldName } },
          blocks: { [oldName]: { art: oldName, base: '#' } },
          reskins: { wk_salvager: oldName },
          scenery: { A1: { items: [item(8, 8, oldName)], tiles: {} } },
        };
        const latest = {
          sprites: { [newName]: oldArt, keep: art('#333333') },
          foes: { 2: { name: 'Foe', base: 'crawler', hp: 4, sprite: newName } },
          blocks: { [newName]: { art: newName, base: '#' } },
          reskins: { wk_salvager: newName },
          scenery: { A1: { items: [item(8, 8, newName)], tiles: {} } },
        };
        const ours = {
          sprites: { [oldName]: editedArt, keep: art('#333333') },
          foes: clone(base.foes),
          blocks: clone(base.blocks),
          reskins: clone(base.reskins),
          scenery: clone(base.scenery),
        };
        if (editMask & 1) ours.sprites.other = art('#444444');
        if (extra & 1) ours.sprites.extra = art('#555555');
        const merged = mergeSections(latest, ours, base, { renames: { [oldName]: newName } }).sections;
        assert.equal(merged.sprites[newName]?.palette?.a, '#222222',
          `edited pixels must follow ${oldName} -> ${newName} (got ${merged.sprites[newName]?.palette?.a})`);
        assert.equal(Object.hasOwn(merged.sprites, oldName), false,
          `old name ${oldName} must not remain as a duplicate drawing`);
        assert.equal(merged.foes[2].sprite, newName, 'foe keeps pointing at the renamed drawing');
        assert.equal(merged.scenery.A1.items[0].art, newName, 'scenery follows the renamed drawing');
        cases++;
      }
    }
  }
  assert.ok(cases >= 32, `covered ${cases} name/extra combinations`);

  // If the renamed drawing also changed on the other editor's side, the edit still merges at the
  // new name and the conflict is reported there (never a duplicate under the old name).
  const oldName = 'ren_a', newName = 'ren_a2';
  const base = { sprites: { [oldName]: art('#111111') }, foes: {}, blocks: {}, reskins: {} };
  const latest = { sprites: { [newName]: art('#333333') }, foes: {}, blocks: {}, reskins: {} };
  const ours = { sprites: { [oldName]: art('#222222') }, foes: {}, blocks: {}, reskins: {} };
  const r = mergeSections(latest, ours, base, { renames: { [oldName]: newName } });
  assert.equal(r.sections.sprites[newName].palette.a, '#222222');
  assert.equal(Object.hasOwn(r.sections.sprites, oldName), false);
  assert.deepEqual(r.conflicts, [{ section: 'sprites', key: newName, kept: 'ours' }], 'the conflict is reported at the renamed drawing');
});

test('R-DEVX-19: a rename map does not rewrite references to a newly created reused drawing in the same save', () => {
  const base = {
    sprites: { ren_a: art('#aabbcc'), keep: art('#ccbbaa') },
    foes: { 2: { name: 'Old', base: 'crawler', hp: 4, sprite: 'ren_a' } },
    blocks: { ren_a: { art: 'ren_a', base: '#' } },
    reskins: {}, scenery: { A1: { items: [item(8, 8, 'ren_a')], tiles: { '1,1': 'ren_a' } } },
  };
  const ours = clone(base);
  L.renameEditorDrawing(ours, 'ren_a', 'ren_b2', {}, {}, new Set());
  // Recreate the freed name with a new drawing, enemy, block and scenery tile in the same save.
  ours.sprites.ren_a = art('#123456');
  ours.foes['3'] = { name: 'New Foe', base: 'crawler', hp: 3, sprite: 'ren_a' };
  ours.blocks.ren_a = { art: 'ren_a', base: '#' };
  ours.scenery.A1.items.push(item(9, 9, 'ren_a'));
  const merged = mergeSections(base, ours, base, { renames: { ren_a: 'ren_b2' }, renamedBlocks: { ren_a: 'ren_b2' } }).sections;
  assert.equal(merged.foes['2'].sprite, 'ren_b2', 'existing enemy follows the rename');
  assert.equal(merged.foes['3'].sprite, 'ren_a', 'new enemy keeps the new drawing name');
  assert.equal(merged.blocks.ren_b2.art, 'ren_b2', 'renamed block follows the drawing');
  assert.equal(merged.blocks.ren_a.art, 'ren_a', 'new block keeps the new drawing name');
  assert.equal(merged.sprites.ren_a.palette.a, '#123456', 'new drawing kept');
  assert.equal(merged.sprites.ren_b2.palette.a, '#aabbcc', 'old drawing kept under the new name');
  assert.deepEqual(merged.scenery.A1.items.map(it => it.art), ['ren_b2', 'ren_a'], 'new scenery item keeps the new drawing name');
  assert.deepEqual(referenceProblems(merged), []);
});

// --- real dev server: validation, same-save reuse, concurrent edit, restart, chains -------------
test('R-ROOMDATA-10: rename maps without a base (or with base null) are refused 400 and write nothing', async () => {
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
    const sections = { sprites: clone(seed.sprites) };
    for (const body of [
      { sections, renames: { ren_a: 'ren_a2' } },
      { sections, base: null, renames: { ren_a: 'ren_a2' } },
      { sections, renamedBlocks: { ren_a: 'ren_a2' } },
      { sections, base: null, renamedBlocks: { ren_a: 'ren_a2' } },
    ]) {
      const r = await post(body);
      assert.equal(r.status, 400, `rename map without base is refused: ${r.body.slice(0, 200)}`);
      const parsed = JSON.parse(r.body);
      assert.equal(parsed.ok, false);
      assert.match((parsed.errors || []).join(' '), /renames requires sections and base/, 'clear message names sections and base');
    }
    assert.equal(diskText(), before, 'rejected requests write nothing');
  } finally {
    srv.kill();
    await new Promise(r => setTimeout(r, 100));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('R-ROOMDATA-8/-9: reused freed names and concurrent edits to a renamed drawing save correctly at the real server', async () => {
  const seed = seedData();
  const dir = fullSandbox(seed), port = await freePort();
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  let srv = null, srvErr = '';
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const reset = d => {
    writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(d));
    try { unlinkSync(join(dir, RENAME_LOG)); } catch { /* none yet */ }
  };
  const stop = async () => {
    if (!srv) return;
    const s = srv; srv = null;
    if (s.exitCode === null) await new Promise(r => { s.once('exit', r); s.kill(); });
  };
  const start = async () => {
    srvErr = '';
    srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
    srv.stderr.on('data', d => srvErr += d);
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, `sandbox server starts${srvErr ? `: ${srvErr.slice(0, 300)}` : ''}`);
  };
  const fresh = async d => { await stop(); reset(d); await start(); };
  const errors = r => (r.errors || []).filter(l => !/MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings/.test(l)).join('; ');
  const rename = async (oldName, newName) => {
    const ed = prepareRename(readDisk(), oldName, newName);
    const r = (await saveArtEditor(ed.saver, readDisk(), ed.renamed, ed.renamedBlocks)).r;
    assert.equal(r.ok && r.saved, true, `rename ${oldName} -> ${newName} saves (${errors(r)})`);
    return r;
  };
  try {
    // (a) R-ROOMDATA-8 / R-DEVX-19: a second Art save reuses the freed name ren_a with a new
    // drawing, enemy and block that reference it. The old foe/scenery stay on ren_a2, the new
    // references stay on ren_a.
    await fresh(seed);
    await rename('ren_a', 'ren_a2');
    const d1 = readDisk();
    const ns = clone(d1), s1 = artSaver(() => ns);
    ns.sprites.ren_a = art('#123456');
    ns.foes['3'] = { name: 'New Foe', base: 'crawler', hp: 3, sprite: 'ren_a' };
    ns.blocks.ren_a = { art: 'ren_a', base: '#' };
    const r1 = (await saveArtEditor(s1, readDisk(), {}, {})).r;
    assert.equal(r1.ok && r1.saved, true, `reuse save passes the author gate (${errors(r1)})`);
    let d = readDisk();
    assert.equal(d.foes['3']?.sprite, 'ren_a', 'new enemy references the new drawing');
    assert.equal(d.blocks?.ren_a?.art, 'ren_a', 'new block references the new drawing');
    assert.equal(d.foes['2']?.sprite, 'ren_a2', 'old enemy still references the renamed drawing');
    assert.equal(d.sprites?.ren_a?.palette?.a, '#123456', 'new drawing exists');
    assert.equal(d.sprites?.ren_a2?.palette?.a, '#aabbcc', 'renamed drawing kept its pixels');
    assert.deepEqual(referenceProblems(d), [], 'referential integrity after reuse');

    // (b) R-DEVX-19 same-save: rename ren_a -> ren_b2 while recreating ren_a and a new foe
    // referencing it in the SAME save (rename map + reused name + new reference together).
    await fresh(seed);
    const ed = prepareRename(seed, 'ren_a', 'ren_b2');
    ed.data.sprites.ren_a = art('#123456');
    ed.data.foes['3'] = { name: 'New Foe', base: 'crawler', hp: 3, sprite: 'ren_a' };
    const r2 = (await saveArtEditor(ed.saver, readDisk(), ed.renamed, ed.renamedBlocks)).r;
    assert.equal(r2.ok && r2.saved, true, `same-save rename+reuse passes the author gate (${errors(r2)})`);
    d = readDisk();
    assert.equal(d.sprites?.ren_b2?.palette?.a, '#aabbcc', 'renamed drawing got the old pixels');
    assert.equal(d.sprites?.ren_a?.palette?.a, '#123456', 'reused name kept the new pixels');
    assert.equal(d.foes['2']?.sprite, 'ren_b2', 'existing enemy follows the rename');
    assert.equal(d.foes['3']?.sprite, 'ren_a', 'new enemy references the reused new drawing');
    assert.equal(d.blocks?.ren_b2?.art, 'ren_b2', 'same-name block moved with the drawing');
    assert.equal(d.scenery?.A1?.items?.[0]?.art, 'ren_b2', 'scenery follows the rename');
    assert.deepEqual(referenceProblems(d), [], 'referential integrity after same-save rename+reuse');

    // (c) R-ROOMDATA-9: Art editor B loaded before the rename edits the pixels of ren_a and
    // saves without a rename map. The edit lands on ren_a2; no duplicate ren_a is written.
    await fresh(seed);
    await rename('ren_a', 'ren_a2');
    const bData = clone(seed), bSaver = artSaver(() => bData);
    bData.sprites.ren_a.palette.a = '#ff0000';
    const r3 = (await saveArtEditor(bSaver, readDisk(), {}, {})).r;
    assert.equal(r3.ok && r3.saved, true, `stale pixel edit saves (${errors(r3)})`);
    d = readDisk();
    assert.equal(d.sprites?.ren_a2?.palette?.a, '#ff0000', 'edited pixels landed on the renamed drawing');
    assert.equal(Object.hasOwn(d.sprites || {}, 'ren_a'), false, 'no duplicate drawing under the old name');
    assert.equal(d.foes?.['2']?.sprite, 'ren_a2', 'foe still points at the renamed drawing');
    assert.equal(d.scenery?.A1?.items?.[0]?.art, 'ren_a2', 'scenery still points at the renamed drawing');
    assert.deepEqual(referenceProblems(d), []);
  } finally {
    await stop().catch(() => {});
    restoreFetch();
    restoreWarn();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('R-GAMEPLAY-10 / R-ART-14: rename knowledge survives a server restart; chains and rename-backs resolve', async () => {
  const seed = seedData();
  const dir = fullSandbox(seed), port = await freePort();
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  let srv = null, srvErr = '';
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const reset = d => {
    writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(d));
    try { unlinkSync(join(dir, RENAME_LOG)); } catch { /* none yet */ }
  };
  const stop = async () => {
    if (!srv) return;
    const s = srv; srv = null;
    if (s.exitCode === null) await new Promise(r => { s.once('exit', r); s.kill(); });
  };
  const start = async () => {
    srvErr = '';
    srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
    srv.stderr.on('data', d => srvErr += d);
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, `sandbox server starts${srvErr ? `: ${srvErr.slice(0, 300)}` : ''}`);
  };
  const fresh = async d => { await stop(); reset(d); await start(); };
  const restart = async () => { await stop(); await start(); };
  const errors = r => (r.errors || []).filter(l => !/MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings/.test(l)).join('; ');
  const rename = async (oldName, newName) => {
    const ed = prepareRename(readDisk(), oldName, newName);
    const r = (await saveArtEditor(ed.saver, readDisk(), ed.renamed, ed.renamedBlocks)).r;
    assert.equal(r.ok && r.saved, true, `rename ${oldName} -> ${newName} saves (${errors(r)})`);
    return r;
  };
  const staleRoomSaveAddItem = async (artName, x = 4) => {
    const roomData = clone(seed), room = roomSaver(() => roomData);
    roomData.scenery.A1.items.push(item(x, 4, artName));
    const r = await saveRoomsEditor(room);
    assert.equal(r.ok && r.saved, true, `stale Room save naming ${artName} saves after restart (${errors(r)})`);
    const d = readDisk();
    const it = (d.scenery.A1.items || []).find(i => i.x === x);
    return { r, art: it && it.art, d };
  };
  try {
    // (a) R-GAMEPLAY-10 / R-PLAY-10: rename ren_a -> ren_a2, restart the server, then a stale
    // Room save naming ren_a succeeds and follows the rename. A stale Art pixel edit after the
    // restart also lands on ren_a2 without a duplicate.
    await fresh(seed);
    await rename('ren_a', 'ren_a2');
    await restart();
    let res = await staleRoomSaveAddItem('ren_a', 5);
    assert.equal(res.art, 'ren_a2', 'stale Room item follows the rename after restart');
    assert.ok(res.d.sprites?.ren_a2 && !res.d.sprites?.ren_a, 'renamed drawing only after restart save');
    assert.deepEqual(referenceProblems(res.d), []);

    const bData = clone(seed), bSaver = artSaver(() => bData);
    bData.sprites.ren_a.palette.a = '#00ff00';
    // The stale Art editor's base/seed still uses ren_a; its save has no renames.
    const rEdit = (await saveArtEditor(bSaver, readDisk(), {}, {})).r;
    assert.equal(rEdit.ok && rEdit.saved, true, `stale pixel edit after restart saves (${errors(rEdit)})`);
    const edited = readDisk();
    assert.equal(edited.sprites?.ren_a2?.palette?.a, '#00ff00', 'edit landed on the renamed drawing after restart');
    assert.equal(Object.hasOwn(edited.sprites || {}, 'ren_a'), false, 'no duplicate old drawing after restart edit');

    // (b) R-ART-14: rename-back ren_b -> ren_b2 -> ren_b; a stale Room save naming the
    // intermediate ren_b2 resolves to the current ren_b, both before and after a restart.
    await fresh(seed);
    await rename('ren_b', 'ren_b2');
    await rename('ren_b2', 'ren_b');
    res = await staleRoomSaveAddItem('ren_b2', 6);
    assert.equal(res.art, 'ren_b', 'stale intermediate name resolves after rename-back');
    assert.deepEqual(referenceProblems(res.d), []);
    await restart();
    res = await staleRoomSaveAddItem('ren_b2', 7);
    assert.equal(res.art, 'ren_b', 'stale intermediate name resolves after rename-back and restart');

    // (c) chain ren_a -> ren_mid -> ren_end: both old names resolve to ren_end after a restart.
    await fresh(seed);
    await rename('ren_a', 'ren_mid');
    await rename('ren_mid', 'ren_end');
    await restart();
    res = await staleRoomSaveAddItem('ren_a', 8);
    assert.equal(res.art, 'ren_end', 'first name of the chain resolves after restart');
    res = await staleRoomSaveAddItem('ren_mid', 9);
    assert.equal(res.art, 'ren_end', 'intermediate name of the chain resolves after restart');
    assert.ok(res.d.sprites?.ren_end && !res.d.sprites?.ren_a && !res.d.sprites?.ren_mid, 'only the final drawing name remains');
    assert.deepEqual(referenceProblems(res.d), []);
  } finally {
    await stop().catch(() => {});
    restoreFetch();
    restoreWarn();
    rmSync(dir, { recursive: true, force: true });
  }
});
