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

// --- Round 6 rename-log history (rows 193-196): flatten chains, kill deleted targets, keep
// the JUMP_WORK log beside my-work.json, and surface conflicting concurrent renames. -----------

async function openSandbox(seed) {
  const dirs = [fullSandbox(seed)];
  let dir = dirs[0];
  const port = await freePort();
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  let srv = null, srvErr = '';
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const readLog = () => { try { return JSON.parse(readFileSync(join(dir, RENAME_LOG), 'utf8')); } catch { return null; } };
  const reset = d => {
    writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(d));
    try { unlinkSync(join(dir, RENAME_LOG)); } catch { /* none yet */ }
  };
  const stop = async () => {
    if (!srv) return;
    const s = srv; srv = null;
    if (s.exitCode === null) await new Promise(r => { s.once('exit', r); s.kill(); setTimeout(r, 1000); });
  };
  const start = async (extraEnv = {}) => {
    srvErr = '';
    srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port), ...extraEnv }, stdio: 'pipe' });
    srv.stderr.on('data', d => srvErr += d);
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, `sandbox server starts${srvErr ? `: ${srvErr.slice(0, 300)}` : ''}`);
  };
  const fresh = async (d, extraEnv = {}) => { await stop(); reset(d); await start(extraEnv); };
  const useDir = next => { dirs.push(next); dir = next; };
  const post = body => httpReq(port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const errors = r => (r.errors || []).filter(l => !/MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings/.test(l)).join('; ');
  await start();
  return {
    get dir() { return dir; }, port, readDisk, readLog, reset, stop, start, fresh, useDir, post, errors,
    cleanup: async () => { await stop(); restoreFetch(); restoreWarn(); for (const d of dirs) rmSync(d, { recursive: true, force: true }); },
  };
}

function assertAliasLogValid(log, d) {
  assert.ok(log && typeof log === 'object', 'rename log exists and is an object');
  for (const [label, names] of [['drawings', d.sprites || {}], ['blocks', d.blocks || {}]]) {
    const map = log[label] || {};
    for (const [old, to] of Object.entries(map)) {
      assert.equal(Object.hasOwn(names, old), false, `${label} alias source ${old} must not be a current name`);
      assert.equal(Object.hasOwn(names, to), true, `${label} alias ${old} -> ${to} must point at an existing name`);
    }
  }
}

function roomSaveHelpers(sb, seed) {
  const disk = () => sb.readDisk();
  const rename = async (oldName, newName) => {
    const ed = prepareRename(disk(), oldName, newName);
    const r = (await saveArtEditor(ed.saver, disk(), ed.renamed, ed.renamedBlocks)).r;
    assert.equal(r.ok && r.saved, true, `rename ${oldName} -> ${newName} saves (${sb.errors(r)})`);
    return r;
  };
  const staleRoomItem = async (artName, x) => {
    const roomData = clone(seed), room = roomSaver(() => roomData);
    roomData.scenery.A1.items.push(item(x, 4, artName));
    const r = await saveRoomsEditor(room);
    const d = sb.readDisk();
    const it = r.ok ? (d.scenery.A1.items || []).find(i => i.x === x) : null;
    return { r, art: it && it.art, d };
  };
  return { rename, staleRoomItem };
}

test('R-ART-16: mergeSections reports a superseded concurrent rename instead of dropping it silently', () => {
  const oldArt = art('#aabbcc');
  const base = {
    sprites: { ren_a: oldArt }, foes: { 2: { name: 'Foe', base: 'crawler', hp: 4, sprite: 'ren_a' } },
    blocks: {}, reskins: {}, scenery: {},
  };
  const latest = clone(base);
  L.renameEditorDrawing(latest, 'ren_a', 'ren_b', {}, {}, new Set());
  const ours = clone(base);
  L.renameEditorDrawing(ours, 'ren_a', 'ren_c', {}, {}, new Set());
  const merged = mergeSections(latest, ours, base, { renames: { ren_a: 'ren_c' } });
  assert.ok(Array.isArray(merged.renameConflicts), 'merge result reports superseded renames');
  assert.ok(merged.renameConflicts.some(c => c.section === 'sprites' && c.old === 'ren_a' && c.new === 'ren_c'),
    `the conflicting rename ren_a -> ren_c is reported (got ${JSON.stringify(merged.renameConflicts)})`);
});

test('R-ROOMDATA-11: flattened rename history follows chains after an intermediate name is reused (second save and same save)', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    const { rename, staleRoomItem } = roomSaveHelpers(sb, seed);
    // (a) chain A -> B -> C saved, then B is reused for a brand-new drawing.
    await sb.fresh(seed);
    await rename('ren_a', 'ren_b2');
    await rename('ren_b2', 'ren_c');
    let log = sb.readLog();
    assert.equal(log?.drawings?.ren_a, 'ren_c', 'rename history is flattened to the live end after the chain');
    assertAliasLogValid(log, sb.readDisk());
    let d = sb.readDisk();
    assert.equal(d.sprites.ren_c.palette.a, '#aabbcc', 'the renamed drawing lives at ren_c');
    const nd = clone(d), sv = artSaver(() => nd);
    nd.sprites.ren_b2 = art('#123456');
    const rNew = (await saveArtEditor(sv, sb.readDisk(), {}, {})).r;
    assert.equal(rNew.ok && rNew.saved, true, `reuse of intermediate name saves (${sb.errors(rNew)})`);
    log = sb.readLog();
    assert.equal(Object.hasOwn(log?.drawings || {}, 'ren_b2'), false, 'recreated intermediate name is not an alias source');
    assert.equal(log?.drawings?.ren_a, 'ren_c', 'older alias still points at the live renamed drawing');
    assertAliasLogValid(log, sb.readDisk());
    let res = await staleRoomItem('ren_a', 20);
    assert.equal(res.r.ok && res.r.saved, true, `stale save naming ren_a still saves (${sb.errors(res.r)})`);
    assert.equal(res.art, 'ren_c', 'stale reference naming ren_a resolves to ren_c, not the new ren_b2');
    d = sb.readDisk();
    assert.equal(d.sprites.ren_b2.palette.a, '#123456', 'the new drawing under the reused name is untouched');
    assert.equal(d.scenery.A1.tiles['4,4'], 'ren_c', 'stale block tile follows the renamed block');
    assert.deepEqual(referenceProblems(d), []);

    // (b) one save renames B -> C while recreating B with new pixels and a new foe using B.
    await sb.fresh(seed);
    await rename('ren_a', 'ren_b2');
    const ed = prepareRename(sb.readDisk(), 'ren_b2', 'ren_c');
    ed.data.sprites.ren_b2 = art('#abcdef');
    ed.data.foes['3'] = { name: 'New Foe', base: 'crawler', hp: 3, sprite: 'ren_b2' };
    const rSame = (await saveArtEditor(ed.saver, sb.readDisk(), ed.renamed, ed.renamedBlocks)).r;
    assert.equal(rSame.ok && rSame.saved, true, `same-save rename+reuse saves (${sb.errors(rSame)})`);
    d = sb.readDisk();
    assert.equal(d.sprites.ren_c.palette.a, '#aabbcc', 'renamed drawing moved to ren_c');
    assert.equal(d.sprites.ren_b2.palette.a, '#abcdef', 'recreated intermediate name is the new drawing');
    assert.equal(d.foes['3'].sprite, 'ren_b2', 'new foe uses the recreated drawing');
    log = sb.readLog();
    assert.equal(log?.drawings?.ren_a, 'ren_c', 'older alias follows the same-save rename to ren_c');
    assert.equal(Object.hasOwn(log?.drawings || {}, 'ren_b2'), false, 'recreated source is not kept as an alias');
    assertAliasLogValid(log, d);
    res = await staleRoomItem('ren_a', 24);
    assert.equal(res.r.ok && res.r.saved, true, `stale save naming ren_a saves after same-save reuse (${sb.errors(res.r)})`);
    assert.equal(res.art, 'ren_c', 'stale ren_a follows the chain to ren_c, not the recreated B');
    await sb.stop(); await sb.start();
    res = await staleRoomItem('ren_a', 26);
    assert.equal(res.art, 'ren_c', 'flattened history survives a server restart');
  } finally { await sb.cleanup(); }
});

test('R-ROOMDATA-12 / R-ART-18: deleting a renamed drawing kills its aliases; a later reuse never captures stale saves', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    const { rename, staleRoomItem } = roomSaveHelpers(sb, seed);
    await rename('ren_a', 'ren_a2');
    // Delete ren_a2 through a real merged save and rewire every reference to ren_b.
    const d = sb.readDisk(), gone = clone(d);
    delete gone.sprites.ren_a2;
    for (const f of Object.values(gone.foes || {})) if (f && f.sprite === 'ren_a2') f.sprite = 'ren_b';
    for (const sc of Object.values(gone.scenery || {})) for (const it of sc.items || []) if (it.art === 'ren_a2') it.art = 'ren_b';
    for (const k of Object.keys(gone.reskins || {})) if (gone.reskins[k] === 'ren_a2') gone.reskins[k] = 'ren_b';
    for (const b of Object.values(gone.blocks || {})) if (b && b.art === 'ren_a2') b.art = 'ren_b';
    const rDel = await sb.post({ sections: gone, base: d });
    assert.equal(rDel.status, 200, `delete save passes the gate (${rDel.body.slice(0, 200)})`);
    let log = sb.readLog();
    assert.equal(Object.hasOwn(log?.drawings || {}, 'ren_a'), false, 'deleted target removes the drawing alias');
    assertAliasLogValid(log, sb.readDisk());
    // A brand-new unrelated drawing reuses the freed target name.
    const nd = clone(sb.readDisk()), sv = artSaver(() => nd);
    nd.sprites.ren_a2 = art('#654321');
    const rNew = (await saveArtEditor(sv, sb.readDisk(), {}, {})).r;
    assert.equal(rNew.ok && rNew.saved, true, `recreated target name saves (${sb.errors(rNew)})`);
    log = sb.readLog();
    assert.equal(Object.hasOwn(log?.drawings || {}, 'ren_a'), false, 'deleted alias does not reactivate for the reused name');
    assertAliasLogValid(log, sb.readDisk());
    // Stale Room save naming the old name must be refused with a clear missing-drawing error.
    const res = await staleRoomItem('ren_a', 22);
    assert.equal(res.r.ok, false, 'stale Room reference to the deleted drawing is refused, not captured');
    assert.match(sb.errors(res.r), /no drawing called 'ren_a'/, 'the error names the missing drawing');
    // A stale Art pixel edit must not modify the unrelated drawing that reused the target name.
    const bData = clone(seed), bSaver = artSaver(() => bData);
    bData.sprites.ren_a.palette.a = '#ff0000';
    const rEdit = (await saveArtEditor(bSaver, sb.readDisk(), {}, {})).r;
    const d2 = sb.readDisk();
    assert.equal(d2.sprites.ren_a2.palette.a, '#654321', 'unrelated recreated drawing keeps its own pixels');
    assert.ok(!rEdit.ok || (rEdit.conflicts || []).some(c => c.section === 'sprites' && c.key === 'ren_a'),
      `stale Art edit reports a conflict or is refused (${JSON.stringify({ ok: rEdit.ok, conflicts: rEdit.conflicts })})`);
  } finally { await sb.cleanup(); }
});

test('R-ROOMDATA-13: in JUMP_WORK mode the rename log lives beside my-work.json and survives a fresh copy', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  const work = mkdtempSync(join(tmpdir(), 'jump-rename-work-'));
  try {
    const { rename, staleRoomItem } = roomSaveHelpers(sb, seed);
    await sb.stop(); sb.reset(seed); await sb.start({ JUMP_WORK: work });
    await rename('ren_a', 'ren_a2');
    assert.ok(existsSync(join(work, 'my-work.json')), 'my-work.json is written in JUMP_WORK');
    assert.ok(existsSync(join(work, '.custom-data-renames.json')), 'rename log is written beside my-work.json');
    const log = JSON.parse(readFileSync(join(work, '.custom-data-renames.json'), 'utf8'));
    assert.equal(log.drawings.ren_a, 'ren_a2', 'work rename log has the drawing alias');
    // Same copy restart keeps stale saves working.
    await sb.stop(); await sb.start({ JUMP_WORK: work });
    let res = await staleRoomItem('ren_a', 30);
    assert.equal(res.r.ok && res.r.saved, true, `same-copy stale save saves (${sb.errors(res.r)})`);
    assert.equal(res.art, 'ren_a2', 'same-copy restart follows the rename');
    // A fresh copy started with the same JUMP_WORK restores the work AND the rename history.
    await sb.stop();
    const freshDir = fullSandbox(seed);
    sb.useDir(freshDir);
    await sb.start({ JUMP_WORK: work });
    let d = sb.readDisk();
    assert.ok(d.sprites.ren_a2 && !d.sprites.ren_a, 'fresh copy restores the renamed drawing from my-work.json');
    res = await staleRoomItem('ren_a', 32);
    assert.equal(res.r.ok && res.r.saved, true, `fresh-copy stale save saves (${sb.errors(res.r)})`);
    assert.equal(res.art, 'ren_a2', 'fresh copy with the same JUMP_WORK follows the restored rename');
    d = sb.readDisk();
    assert.equal(d.scenery.A1.tiles['4,4'], 'ren_a2', 'fresh-copy stale block tile follows the restored rename');
    assert.deepEqual(referenceProblems(d), []);
  } finally { await sb.cleanup(); rmSync(work, { recursive: true, force: true }); }
});

test('R-ART-16: two concurrent conflicting renames of one drawing surface a conflict and never poison the log', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    const { staleRoomItem } = roomSaveHelpers(sb, seed);
    const a = prepareRename(sb.readDisk(), 'ren_a', 'ren_a2');
    const b = prepareRename(seed, 'ren_a', 'ren_a3');
    const r1 = (await saveArtEditor(a.saver, sb.readDisk(), a.renamed, a.renamedBlocks)).r;
    assert.equal(r1.ok && r1.saved, true, `first rename saves (${sb.errors(r1)})`);
    const r2 = (await saveArtEditor(b.saver, sb.readDisk(), b.renamed, b.renamedBlocks)).r;
    assert.equal(r2.ok, false, 'the conflicting second rename is refused, not silently dropped');
    assert.equal(r2.saved, false, 'a refused conflicting rename saves nothing');
    assert.match(sb.errors(r2), /ren_a.*renamed|ren_a.*no longer|another editor/i, `conflict message names the rename (${sb.errors(r2)})`);
    assert.match(sb.errors(r2), /ren_a3/, 'conflict message names the requested new name');
    let d = sb.readDisk();
    assert.ok(d.sprites.ren_a2 && !d.sprites.ren_a3 && !d.sprites.ren_a, 'disk keeps the first rename only');
    assert.equal(d.sprites.ren_a2.palette.a, '#aabbcc');
    assert.deepEqual(referenceProblems(d), []);
    const log = sb.readLog();
    assert.equal(log?.drawings?.ren_a, 'ren_a2', 'log still points ren_a at the saved rename ren_a2');
    assert.equal(Object.hasOwn(log?.drawings || {}, 'ren_a3'), false, 'log has no entry for the dropped rename');
    assertAliasLogValid(log, d);
    // A stale Room save after both renames still follows the real rename, and a stale pixel edit
    // edits the renamed drawing without creating a duplicate.
    let res = await staleRoomItem('ren_a', 20);
    assert.equal(res.r.ok && res.r.saved, true, `stale Room save follows ren_a -> ren_a2 (${sb.errors(res.r)})`);
    assert.equal(res.art, 'ren_a2');
    const bData = clone(seed), bSaver = artSaver(() => bData);
    bData.sprites.ren_a.palette.a = '#ff0000';
    const rEdit = (await saveArtEditor(bSaver, sb.readDisk(), {}, {})).r;
    assert.equal(rEdit.ok && rEdit.saved, true, `stale pixel edit saves (${sb.errors(rEdit)})`);
    d = sb.readDisk();
    assert.equal(d.sprites.ren_a2.palette.a, '#ff0000', 'stale edit lands on ren_a2');
    assert.equal(Object.hasOwn(d.sprites, 'ren_a'), false, 'no duplicate ren_a drawing');
    assert.equal(Object.hasOwn(d.sprites, 'ren_a3'), false, 'no phantom ren_a3 drawing');
    await sb.stop(); await sb.start();
    res = await staleRoomItem('ren_a', 22);
    assert.equal(res.art, 'ren_a2', 'the valid alias survives a restart');
  } finally { await sb.cleanup(); }
});
