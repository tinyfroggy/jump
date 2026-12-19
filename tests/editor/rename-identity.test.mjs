// Round-7 rename history identity (rows 225/226):
// - R-ROOMDATA-14: a remembered rename link is bound to the drawing it was made for, not only to
//   its name. A target deleted and drawn again in one save, a drawing renamed onto a freed target
//   name, or a target replaced in custom-data.js outside the server (running or across a restart)
//   drops the link, so a stale save naming the old name is refused instead of silently using the
//   unrelated drawing. An edit in place (or through the link) keeps it.
// - R-DEVX-26: a stale rename of a drawing whose name was renamed away and reused for a new drawing
//   is a rename conflict (422), never a move or overwrite of the new drawing.
// - R-ROOMDATA-15: a rename log that could not be written stays dirty: the save says so, and the
//   next save writes it, so the history survives a restart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe } from '../support/serve-kit.mjs';
import { mergeSections } from '../../editor/shared/save-merge.js';
import * as L from '../../editor/art/art-logic.js';
import { artSaver, saveArtEditor, roomSaver, saveRoomsEditor } from '../../editor/shared/save-paths.js';
import { setLoadedGens } from '../../editor/shared/common.js';
import {
  aliasLogJson, continuedNames, entryPrint, nextAliasHistory, parseAliasLog, resolvedAliases,
} from '../../tools/works/rename-log.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const dataFile = d => `// editor data\nexport default ${JSON.stringify(d, null, 1)};\n`;
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const item = (x, y, name) => ({ art: name, layer: 'back', x, y });
const RENAME_LOG = 'js/works/.custom-data-renames.json';

// --- pure history: identity, not only names ---------------------------------------------------

test('R-ROOMDATA-14: the reported tear counterexample (create, rename, replace the target in one save) drops the alias', () => {
  // Replay token tpbt1_VFBCVAEA2vlcQ1y6GvMNAAEAABQAABQAABQAAQIAARQAABQAABQAAQIAAxQAABQAABQAAAIACAAADQEADQIABAQBAwIEBAQFAwIIBAQJA0BLyG0
  // shrank to [[0,0,0],[1,0,0],[3,0,0]]: create ra, rename ra -> rb, one save puts a new drawing at rb.
  let h = nextAliasHistory(new Map(), null, { ra: 1 });
  h = nextAliasHistory(h, { ra: 'rb' }, { rb: 1 });
  assert.deepEqual([...h], [['ra', 'rb']]);
  h = nextAliasHistory(h, null, { rb: 2 });
  assert.deepEqual([...h], [], 'the new rb is not the drawing ra was renamed to');
});

test('R-ROOMDATA-14: same-save recreate, same-save takeover and out-of-band replacement drop the link; edits keep it', () => {
  const start = nextAliasHistory(new Map(), { a: 'b' }, { b: art('#111111'), x: art('#222222') });
  assert.equal(start.prints.get('b'), entryPrint(art('#111111')), 'the link remembers its target');

  // The Art editor deleted b and drew a new b in one save, with the same pixels even.
  const recreated = nextAliasHistory(start, null, { b: art('#111111'), x: art('#222222') }, { recreated: ['b'] });
  assert.deepEqual([...recreated], [], 'recreated target: link dropped');
  assert.deepEqual(resolvedAliases(recreated, { b: 1 }), {});

  // b deleted and x renamed onto b in one save: b is x's drawing now.
  const takeover = nextAliasHistory(start, { x: 'b' }, { b: art('#222222') });
  assert.deepEqual([...takeover], [['x', 'b']], 'only x follows to b; a does not');

  // custom-data.js rewritten outside the server: b now holds something else.
  assert.deepEqual([...nextAliasHistory(start, null, { b: art('#abcdef'), x: art('#222222') })], [], 'replaced target: link dropped');
  assert.deepEqual([...nextAliasHistory(start, null, { b: art('#111111'), x: art('#222222') })], [['a', 'b']], 'untouched target: link kept');

  // A save that edits b in place (b in base and saved, not recreated) keeps the link and moves
  // the fingerprint on; so does a stale save that edited b through the link (base named a).
  const editedNames = { b: art('#00ff00'), x: art('#222222') };
  for (const [label, base, map] of [['in place', { b: art('#111111') }, null], ['through the link', { a: art('#111111') }, { a: 'b' }]]) {
    const continued = continuedNames(base, editedNames, map, []);
    assert.ok(continued.has('b'), `${label}: b continues`);
    const edited = nextAliasHistory(start, null, editedNames, { continued });
    assert.deepEqual([...edited], [['a', 'b']], `${label}: edit keeps the link`);
    assert.equal(edited.prints.get('b'), entryPrint(art('#00ff00')), `${label}: fingerprint follows the edit`);
  }
  // continuedNames never vouches for a recreated name or a takeover target that was not renamed.
  assert.equal(continuedNames({ b: 1 }, { b: 2 }, null, ['b']).has('b'), false);
});

test('R-ROOMDATA-14: the log keeps fingerprints and reused names; a restart drops links to replaced targets', () => {
  let h = nextAliasHistory(new Map(), { a: 'b' }, { b: art('#111111') });
  h = nextAliasHistory(h, null, { a: art('#999999'), b: art('#111111') }); // a reused
  const blocks = nextAliasHistory(new Map(), { k: 'k2' }, { k2: { art: 'b', base: '#' } });
  const log = JSON.parse(JSON.stringify(aliasLogJson({ drawings: h, blocks })));
  assert.deepEqual(log.drawings, {});
  assert.deepEqual(log.reused.drawings, ['a']);
  const h2 = nextAliasHistory(new Map(), { a: 'b' }, { b: art('#111111') });
  const log2 = JSON.parse(JSON.stringify(aliasLogJson({ drawings: h2, blocks })));
  assert.deepEqual(log2.prints.drawings, { b: entryPrint(art('#111111')) });
  const same = parseAliasLog(log2, { sprites: { b: art('#111111') }, blocks: { k2: { art: 'b', base: '#' } } });
  assert.deepEqual([...same.drawings], [['a', 'b']], 'unchanged target survives a restart');
  assert.deepEqual([...same.blocks], [['k', 'k2']]);
  const replaced = parseAliasLog(log2, { sprites: { b: art('#abcdef') }, blocks: { k2: { art: 'b', base: '#' } } });
  assert.deepEqual([...replaced.drawings], [], 'a target replaced while the server was stopped is dropped on load');
  // A legacy log without fingerprints keeps working and gains them.
  const legacy = parseAliasLog({ version: 1, drawings: { a: 'b' }, blocks: {} }, { sprites: { b: art('#111111') }, blocks: {} });
  assert.deepEqual([...legacy.drawings], [['a', 'b']]);
  assert.equal(legacy.drawings.prints.get('b'), entryPrint(art('#111111')));
  // Key order never changes a fingerprint (a file read back prints the same).
  assert.equal(entryPrint({ fps: 6, frames: [['aa']], palette: { a: '#1', '.': null } }), entryPrint({ palette: { '.': null, a: '#1' }, frames: [['aa']], fps: 6 }));
});

// Deterministic sequences over create / rename / delete / same-save recreate / same-save takeover
// / edit in place / out-of-band replacement, against an identity model: every link must point at
// the very drawing its old name stood for.
test('R-ROOMDATA-14 property: links never follow a name to a different drawing identity', () => {
  const pool = ['ra', 'rb', 'rc', 'rd', 're'];
  let seed = 0x3c6ef372;
  const rnd = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  let checks = 0;
  for (let run = 0; run < 300; run++) {
    const existing = new Map(); // name -> { id, v }
    const expected = new Map(); // stale name -> id
    let nextId = 1, hist = new Map();
    const names = () => Object.fromEntries([...existing].map(([n, e]) => [n, { id: e.id, v: e.v }]));
    for (let step = 0; step < 20; step++) {
      const live = [...existing.keys()], free = pool.filter(n => !existing.has(n));
      const op = rnd(7);
      if (op === 0 && free.length) {
        const n = free[rnd(free.length)];
        existing.set(n, { id: nextId++, v: 0 }); expected.delete(n);
        hist = nextAliasHistory(hist, null, names());
      } else if (op === 1 && live.length && free.length) {
        const from = live[rnd(live.length)], to = free[rnd(free.length)];
        const e = existing.get(from); existing.delete(from); existing.set(to, e);
        expected.delete(to); expected.set(from, e.id);
        const base = names();
        hist = nextAliasHistory(hist, { [from]: to }, names(), { continued: continuedNames({ ...base, [from]: 1 }, names(), { [from]: to }, []) });
      } else if (op === 2 && live.length) {
        const n = live[rnd(live.length)];
        existing.delete(n); expected.delete(n);
        hist = nextAliasHistory(hist, null, names());
      } else if (op === 3 && live.length) { // one Art save: delete n, draw a new n (maybe same pixels)
        const n = live[rnd(live.length)];
        existing.set(n, { id: nextId++, v: existing.get(n).v }); expected.delete(n);
        hist = nextAliasHistory(hist, null, names(), { recreated: [n] });
      } else if (op === 4 && live.length >= 2) { // one save: delete n, rename another onto n
        const n = live[rnd(live.length)], others = live.filter(x => x !== n), from = others[rnd(others.length)];
        const e = existing.get(from); existing.delete(from); existing.set(n, e);
        expected.delete(n); expected.set(from, e.id);
        hist = nextAliasHistory(hist, { [from]: n }, names());
      } else if (op === 5 && live.length) { // edit in place through the server
        const n = live[rnd(live.length)], before = names();
        existing.get(n).v++;
        hist = nextAliasHistory(hist, null, names(), { continued: continuedNames(before, names(), null, []) });
      } else if (op === 6 && live.length) { // out-of-band: the file now has another drawing at n
        const n = live[rnd(live.length)];
        existing.set(n, { id: nextId++, v: 0 }); expected.delete(n);
        hist = nextAliasHistory(hist, null, names());
      }
      const now = names();
      for (const [old, dest] of hist) {
        assert.equal(Object.hasOwn(now, old), false, `run ${run} step ${step}: source ${old} is current`);
        assert.ok(expected.has(old), `run ${run} step ${step}: link ${old} -> ${dest} has no drawing behind it`);
        assert.equal(existing.get(dest)?.id, expected.get(old), `run ${run} step ${step}: ${old} -> ${dest} points at another drawing`);
      }
      for (const [old, id] of expected) {
        const live2 = [...existing].find(([, e]) => e.id === id);
        if (live2 && !existing.has(old)) assert.equal(hist.get(old), live2[0], `run ${run} step ${step}: stale ${old} follows its drawing to ${live2[0]}`);
      }
      checks++;
    }
  }
  assert.ok(checks >= 6000, `covered ${checks} states`);
});

test('R-DEVX-26: a stale rename of a reused name is a rename conflict and never moves the new drawing', () => {
  // Pure repro from the report (tear token tpbt1_VFBCVAEAKYZGmRFxS9YDAgQAAAQAAQIAAwAAAQABAQACAeL-GPY).
  const base = { sprites: { a: art('#111111'), keep: art('#333333') }, foes: {}, blocks: {}, reskins: {}, scenery: {} };
  const latest = { sprites: { b: art('#111111'), a: art('#999999'), keep: art('#333333') }, foes: {}, blocks: {}, reskins: {}, scenery: {} };
  for (const editColor of ['#111111', '#222222']) {
    const ours = { sprites: { c: art(editColor), keep: art('#333333') }, foes: {}, blocks: {}, reskins: {}, scenery: {} };
    const r = mergeSections(latest, ours, base, { renames: { a: 'c' } });
    assert.deepEqual(r.renameConflicts, [{ section: 'sprites', old: 'a', new: 'c' }], `edit ${editColor}: conflict reported`);
  }
  // b also edited after the rename: only the server's reused list can tell, and it does.
  const latestEdited = { ...latest, sprites: { ...latest.sprites, b: art('#444444') } };
  const ours = { sprites: { c: art('#111111'), keep: art('#333333') }, foes: {}, blocks: {}, reskins: {}, scenery: {} };
  assert.equal(mergeSections(latestEdited, ours, base, { renames: { a: 'c' } }).renameConflicts, undefined, 'without history the pure merge cannot know');
  assert.deepEqual(mergeSections(latestEdited, ours, base, { renames: { a: 'c' }, reused: { sprites: ['a'] } }).renameConflicts,
    [{ section: 'sprites', old: 'a', new: 'c' }], 'with the reused list it refuses');
  // A plain concurrent edit of a (never renamed away) still merges onto the renamed drawing.
  const latestPlain = { ...base, sprites: { a: art('#555555'), keep: art('#333333') } };
  const plain = mergeSections(latestPlain, ours, base, { renames: { a: 'c' } });
  assert.equal(plain.renameConflicts, undefined);
  assert.equal(plain.sections.sprites.c.palette.a, '#555555', 'the concurrent edit lands on c');
});

// --- the real dev server ----------------------------------------------------------------------

const HTTP_TIMEOUT_MS = 180000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});

function seedData() {
  const shipped = parseData(readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8'));
  return {
    version: 1, rooms: {}, overrides: {}, doors: [],
    foes: clone(shipped.foes || {}),
    sprites: { ...clone(shipped.sprites || {}), ren_a: art('#aabbcc'), ren_b: art('#ccbbaa') },
    scenery: { A1: { items: [], tiles: {} } },
    blocks: {}, reskins: {},
  };
}

async function openSandbox(seed) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-rename-identity-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared/save-merge.js'), join(dir, 'editor/shared/save-merge.js'));
  let port = 0; // set by start(); serve-kit may move to a fresh port on every (re)start
  const native = globalThis.fetch, warn = console.warn;
  globalThis.fetch = (url, init) => native(new URL(String(url), `http://127.0.0.1:${port}`), init);
  console.warn = (...a) => { if (/history snapshot failed/.test(String(a[0]))) return; warn(...a); };
  let srv = null, srvErr = '';
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const readLog = () => { try { return JSON.parse(readFileSync(join(dir, RENAME_LOG), 'utf8')); } catch { return null; } };
  const stop = async () => {
    if (!srv) return;
    const s = srv; srv = null;
    if (s.exitCode === null) await new Promise(r => { s.once('exit', r); s.kill(); setTimeout(r, 1000); });
  };
  const start = async () => {
    srvErr = '';
    const started = await startServe({ cwd: dir, stdio: 'pipe' });
    srv = started.srv; port = started.port;
    srvErr = started.log();
    if (srv) srv.stderr.on('data', d => srvErr += d);
    assert.ok(started.up, `sandbox server starts${srvErr ? `: ${srvErr.slice(0, 300)}` : ''}`);
  };
  const fresh = async d => {
    await stop();
    writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(d));
    rmSync(join(dir, RENAME_LOG), { recursive: true, force: true });
    await start();
  };
  const errors = r => (r.errors || []).filter(l => !/MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings/.test(l)).join('; ');
  // The generations the dev server hands out now (GET /__dev/names), as an editor loads them.
  const names = async () => { const r = await fetch('/__dev/names', { cache: 'no-store' }); assert.equal(r.status, 200); return (await r.json()).gens; };
  // A saver built while `gens` are the loaded generations (undefined: none, as without the server's
  // answer), as loadData() leaves them for the editor that loaded.
  const withGens = (gens, make) => { setLoadedGens(gens || null); try { return make(); } finally { setLoadedGens(null); } };
  // The Art editor, as art.js does it: loaded from disk now, with its own pending maps.
  const artEditor = (gens, data = readDisk()) => {
    const saver = withGens(gens, () => artSaver(() => data)), renamed = {}, renamedBlocks = {}, gone = new Set();
    return {
      data,
      rename: (from, to) => L.renameEditorDrawing(data, from, to, renamed, renamedBlocks, gone),
      del: n => { delete data.blocks[n]; gone.add(n); delete data.sprites[n]; },
      draw: (n, c) => { data.sprites[n] = art(c); },
      save: async () => (await saveArtEditor(saver, readDisk(), renamed, renamedBlocks, [...gone].filter(k => Object.hasOwn(data.sprites, k)))).r,
    };
  };
  const saveOk = async (ed, what) => { const r = await ed.save(); assert.equal(r.ok && r.saved, true, `${what} saves (${errors(r)})`); return r; };
  // A Room editor loaded from `seed` (before every rename) adding an art item naming `name`.
  const staleRoomItem = async (name, x, gens) => {
    const roomData = clone(seed), room = withGens(gens, () => roomSaver(() => roomData));
    roomData.scenery.A1.items.push(item(x, 4, name));
    const r = await saveRoomsEditor(room);
    const it = r.ok ? (readDisk().scenery.A1.items || []).find(i => i.x === x) : null;
    return { r, art: it && it.art };
  };
  await start();
  return {
    dir, readDisk, readLog, stop, start, fresh, errors, artEditor, saveOk, staleRoomItem, names,
    get srvErr() { return srvErr; },
    cleanup: async () => { await stop(); globalThis.fetch = native; console.warn = warn; rmSync(dir, { recursive: true, force: true }); },
  };
}

test('R-ROOMDATA-14: at the real server, stale saves never attach to a recreated, taken-over or replaced target', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    // Control: a rename, then an edit of the renamed drawing (in place, then through the link by a
    // stale editor): the stale Room save still follows.
    let ed = sb.artEditor(); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'rename');
    const stale = clone(seed), staleSaver = artSaver(() => stale);
    stale.sprites.ren_a.palette.a = '#040506';
    const rStale = (await saveArtEditor(staleSaver, sb.readDisk(), {}, {})).r;
    assert.equal(rStale.ok && rStale.saved, true, `stale edit through the link saves (${sb.errors(rStale)})`);
    assert.equal(sb.readDisk().sprites.ren_a2.palette.a, '#040506');
    assert.equal(sb.readLog().drawings.ren_a, 'ren_a2', 'an edit through the link keeps it');
    ed = sb.artEditor(); ed.data.sprites.ren_a2.palette.a = '#010203'; await sb.saveOk(ed, 'edit in place');
    assert.equal(sb.readLog().drawings.ren_a, 'ren_a2', 'an edit in place keeps it');
    let res = await sb.staleRoomItem('ren_a', 5);
    assert.equal(res.art, 'ren_a2', 'edited target keeps the link');
    await sb.stop(); await sb.start();
    res = await sb.staleRoomItem('ren_a', 6);
    assert.equal(res.art, 'ren_a2', 'edited target keeps the link after a restart');

    // (1) one Art save deletes ren_a2 and draws an unrelated ren_a2.
    await sb.fresh(seed);
    ed = sb.artEditor(); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'rename');
    ed = sb.artEditor(); ed.del('ren_a2'); ed.draw('ren_a2', '#654321'); await sb.saveOk(ed, 'delete + draw again');
    assert.equal(Object.hasOwn(sb.readLog().drawings, 'ren_a'), false, 'recreate: link gone from the log');
    res = await sb.staleRoomItem('ren_a', 7);
    assert.equal(res.r.ok, false, 'recreate: a stale save naming ren_a is refused, not attached to the new ren_a2');
    assert.match(sb.errors(res.r), /no drawing called 'ren_a'/);
    await sb.stop(); await sb.start();
    assert.equal((await sb.staleRoomItem('ren_a', 8)).r.ok, false, 'recreate: still refused after a restart');
    assert.equal(sb.readDisk().sprites.ren_a2.palette.a, '#654321', 'the new drawing is untouched');

    // (2) one Art save deletes ren_a2 and renames ren_b onto it.
    await sb.fresh(seed);
    ed = sb.artEditor(); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'rename');
    ed = sb.artEditor(); ed.del('ren_a2'); ed.rename('ren_b', 'ren_a2'); await sb.saveOk(ed, 'delete + rename onto');
    assert.deepEqual(sb.readLog().drawings, { ren_b: 'ren_a2' }, 'takeover: only ren_b points at ren_a2');
    assert.equal((await sb.staleRoomItem('ren_a', 9)).r.ok, false, 'takeover: stale ren_a refused');
    assert.equal((await sb.staleRoomItem('ren_b', 10)).art, 'ren_a2', 'takeover: stale ren_b follows its drawing');

    // (3) custom-data.js replaced outside the server, running and across a restart.
    await sb.fresh(seed);
    ed = sb.artEditor(); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'rename');
    const same = readFileSync(join(sb.dir, 'js/works/custom-data.js'), 'utf8');
    writeFileSync(join(sb.dir, 'js/works/custom-data.js'), same); // rewritten, same content
    assert.equal((await sb.staleRoomItem('ren_a', 11)).art, 'ren_a2', 'an untouched target keeps the link');
    const swapped = sb.readDisk(); swapped.sprites.ren_a2 = art('#abcdef');
    writeFileSync(join(sb.dir, 'js/works/custom-data.js'), dataFile(swapped));
    res = await sb.staleRoomItem('ren_a', 12);
    assert.equal(res.r.ok, false, 'out of band, running: stale ren_a refused');
    assert.equal(Object.hasOwn(sb.readLog().drawings, 'ren_a'), false, 'out of band, running: the log drops the link');
    await sb.fresh(seed);
    ed = sb.artEditor(); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'rename');
    await sb.stop();
    const swapped2 = sb.readDisk(); swapped2.sprites.ren_a2 = art('#abcdef');
    writeFileSync(join(sb.dir, 'js/works/custom-data.js'), dataFile(swapped2));
    await sb.start();
    assert.equal(Object.hasOwn(sb.readLog().drawings, 'ren_a'), false, 'out of band, stopped: the log is pruned at boot');
    assert.equal((await sb.staleRoomItem('ren_a', 13)).r.ok, false, 'out of band, stopped: stale ren_a refused');
  } finally { await sb.cleanup(); }
});

test('R-DEVX-26: at the real server a stale rename of a reused name is refused 422 and the new drawing stays', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    for (const [label, editStale, editRenamed] of [['plain', false, false], ['stale edit', true, false], ['renamed drawing edited', true, true]]) {
      await sb.fresh(seed);
      const stale = sb.artEditor(); // loaded before everything below
      let ed = sb.artEditor(); ed.rename('ren_a', 'ren_old'); await sb.saveOk(ed, `${label}: rename`);
      if (editRenamed) { ed = sb.artEditor(); ed.data.sprites.ren_old.palette.a = '#444444'; await sb.saveOk(ed, `${label}: edit renamed`); }
      ed = sb.artEditor(); ed.draw('ren_a', '#999999'); await sb.saveOk(ed, `${label}: new ren_a`);
      stale.rename('ren_a', 'ren_c');
      if (editStale) stale.data.sprites.ren_c.palette.a = '#222222';
      const r = await stale.save();
      assert.equal(r.ok, false, `${label}: stale rename refused`);
      assert.deepEqual(r.conflicts, [{ section: 'sprites', old: 'ren_a', new: 'ren_c' }]);
      assert.match(sb.errors(r), /ren_a.*renamed or deleted in another editor/);
      const d = sb.readDisk();
      assert.equal(d.sprites.ren_a.palette.a, '#999999', `${label}: the new ren_a is kept`);
      assert.equal(Object.hasOwn(d.sprites, 'ren_c'), false, `${label}: nothing saved as ren_c`);
      assert.equal(d.sprites.ren_old.palette.a, editRenamed ? '#444444' : '#aabbcc', `${label}: the renamed drawing is untouched`);
    }
  } finally { await sb.cleanup(); }
});

test('R-ROOMDATA-15: a rename log that cannot be written is retried by the next save and survives a restart', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    mkdirSync(join(sb.dir, RENAME_LOG)); // a directory where the log goes: every write fails
    let ed = sb.artEditor(); ed.rename('ren_a', 'ren_a2');
    const r = await ed.save();
    assert.equal(r.ok && r.saved, true, `the rename itself saves (${sb.errors(r)})`);
    assert.match((r.warnings || []).join(' '), /rename history could not be written/, 'the save says the history was not written');
    assert.match(sb.srvErr, /Could not write rename history/);
    assert.equal((await sb.staleRoomItem('ren_a', 5)).art, 'ren_a2', 'the history works in memory meanwhile');
    rmSync(join(sb.dir, RENAME_LOG), { recursive: true, force: true });
    // A plain save that changes no rename still writes the history that is behind.
    ed = sb.artEditor(); ed.data.sprites.ren_b.palette.a = '#0a0b0c';
    const r2 = await sb.saveOk(ed, 'plain edit');
    assert.equal(r2.warnings, undefined, 'no warning once the log is written');
    assert.ok(existsSync(join(sb.dir, RENAME_LOG)), 'the next save wrote the log');
    assert.equal(sb.readLog().drawings.ren_a, 'ren_a2');
    await sb.stop(); await sb.start();
    assert.equal((await sb.staleRoomItem('ren_a', 6)).art, 'ren_a2', 'after a restart the rename history is there');
  } finally { await sb.cleanup(); }
});

test('the save path sends drawings drawn again, and the server refuses a malformed list', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    const post = body => fetch('/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
    const sections = { sprites: clone(seed.sprites) };
    for (const body of [{ sections, base: sections, recreated: 'ren_a' }, { sections, base: sections, recreated: ['Bad Name'] }, { sections, recreated: ['ren_a'] }]) {
      const r = await post(body);
      assert.equal(r.status, 400, `malformed or base-less recreated list refused: ${JSON.stringify(r.body).slice(0, 200)}`);
    }
    const sent = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (url, init) => { if (init && init.body) sent.push(JSON.parse(init.body)); return realFetch(url, init); };
    try {
      const ed = sb.artEditor(); ed.del('ren_b'); ed.draw('ren_b', '#123456');
      await sb.saveOk(ed, 'delete + draw again');
    } finally { globalThis.fetch = realFetch; }
    assert.deepEqual(sent.find(b => b.sections)?.recreated, ['ren_b'], 'the Art editor names ren_b as drawn again');
  } finally { await sb.cleanup(); }
});

// --- round 8: generations (R-ROOMDATA-16/-17/-18) ----------------------------------------------
// Names and fingerprints cannot tell swapped drawings or identical copies apart. An editor that
// loaded generations (GET /__dev/names) sends them back, and the server refuses a save that would
// put an edit or a reference on a drawing that changed identity since; a plain rename is followed.

const colour = (d, n) => d.sprites[n] && d.sprites[n].palette.a;

test('R-ROOMDATA-16: after a name swap, stale Room and Art saves are refused; fresh editors and plain renames still save', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    const g0 = await sb.names();
    const staleArt = sb.artEditor(g0); // loaded before the swap
    // Swap ren_a and ren_b through a temporary name, as a person reorders names.
    let ed = sb.artEditor(await sb.names()); ed.rename('ren_a', 'ren_tmp'); await sb.saveOk(ed, 'a -> tmp');
    ed = sb.artEditor(await sb.names()); ed.rename('ren_b', 'ren_a'); await sb.saveOk(ed, 'b -> a');
    ed = sb.artEditor(await sb.names()); ed.rename('ren_tmp', 'ren_b'); await sb.saveOk(ed, 'tmp -> b');
    let d = sb.readDisk();
    assert.deepEqual([colour(d, 'ren_a'), colour(d, 'ren_b')], ['#ccbbaa', '#aabbcc'], 'swapped');

    const room = await sb.staleRoomItem('ren_a', 5, g0);
    assert.equal(room.r.ok, false, 'a stale Room item naming the old ren_a is refused');
    assert.match(sb.errors(room.r), /Drawing 'ren_a' was renamed, and its name given to another one,.*Reload the editor/);
    assert.deepEqual(room.r.identityConflicts, [{ label: 'drawings', name: 'ren_a', why: 'taken' }]);
    staleArt.data.sprites.ren_a.palette.a = '#000001';
    const art1 = await staleArt.save();
    assert.equal(art1.ok, false, 'a stale Art edit of the old ren_a is refused');
    d = sb.readDisk();
    assert.deepEqual([colour(d, 'ren_a'), colour(d, 'ren_b')], ['#ccbbaa', '#aabbcc'], 'neither drawing changed');
    assert.equal((d.scenery.A1.items || []).some(i => i.x === 5), false, 'no stale item saved');

    // Editors loaded after the swap save normally.
    const fresh = sb.artEditor(await sb.names());
    fresh.data.sprites.ren_a.palette.a = '#000002';
    await sb.saveOk(fresh, 'fresh edit of ren_a');
    assert.equal(colour(sb.readDisk(), 'ren_a'), '#000002');
    const roomData = sb.readDisk(), g = await sb.names();
    const roomEd = (() => { setLoadedGens(g); try { return roomSaver(() => roomData); } finally { setLoadedGens(null); } })();
    roomData.scenery.A1.items.push(item(6, 4, 'ren_a'));
    const r = await saveRoomsEditor(roomEd);
    assert.equal(r.ok && r.saved, true, `a fresh Room item naming ren_a saves (${sb.errors(r)})`);

    // A plain rename is still followed by an editor loaded before it.
    await sb.fresh(seed);
    const h0 = await sb.names();
    const staleEdit = sb.artEditor(h0);
    ed = sb.artEditor(await sb.names()); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'plain rename');
    const followed = await sb.staleRoomItem('ren_a', 7, h0);
    assert.equal(followed.art, 'ren_a2', `the stale Room item follows the rename (${sb.errors(followed.r)})`);
    staleEdit.data.sprites.ren_a.palette.a = '#0a0a0a';
    await sb.saveOk(staleEdit, 'stale edit through the rename');
    d = sb.readDisk();
    assert.equal(colour(d, 'ren_a2'), '#0a0a0a', 'the stale edit lands on the renamed drawing');
    assert.equal(Object.hasOwn(d.sprites, 'ren_a'), false);
  } finally { await sb.cleanup(); }
});

test('R-ROOMDATA-17: an identical copy renamed onto a deleted renamed target ends the old link, with or without generations', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    const g0 = await sb.names();
    let ed = sb.artEditor(await sb.names()); ed.rename('ren_a', 'ren_a2'); await sb.saveOk(ed, 'rename');
    ed = sb.artEditor(await sb.names()); ed.draw('ren_c', '#aabbcc'); await sb.saveOk(ed, 'identical copy');
    assert.deepEqual(sb.readDisk().sprites.ren_c, sb.readDisk().sprites.ren_a2, 'the copy has the same pixels');
    ed = sb.artEditor(await sb.names()); ed.del('ren_a2'); ed.rename('ren_c', 'ren_a2'); await sb.saveOk(ed, 'delete + rename the copy onto it');
    const log = sb.readLog();
    assert.equal(Object.hasOwn(log.drawings, 'ren_a'), false, `the history drops ren_a -> ren_a2 (${JSON.stringify(log.drawings)})`);
    assert.equal(log.drawings.ren_c, 'ren_a2', 'the copy follows to its new name');
    const withG = await sb.staleRoomItem('ren_a', 5, g0);
    assert.equal(withG.r.ok, false, 'a stale item naming the deleted ren_a is refused (generations)');
    assert.deepEqual(withG.r.identityConflicts, [{ label: 'drawings', name: 'ren_a', why: 'deleted' }]);
    const without = await sb.staleRoomItem('ren_a', 6);
    assert.equal(without.r.ok, false, 'and refused without generations (history)');
    await sb.stop(); await sb.start();
    assert.equal((await sb.staleRoomItem('ren_a', 7, g0)).r.ok, false, 'and after a restart');
  } finally { await sb.cleanup(); }
});

test('R-ROOMDATA-18: a stale rename of a name reused by an identical copy is refused; a fresh one saves', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    for (const mode of ['generations', 'none']) {
      await sb.fresh(seed);
      const g0 = await sb.names();
      const stale = sb.artEditor(mode === 'generations' ? g0 : undefined);
      let ed = sb.artEditor(await sb.names()); ed.rename('ren_a', 'ren_old'); await sb.saveOk(ed, `${mode}: rename`);
      ed = sb.artEditor(await sb.names()); ed.draw('ren_a', '#aabbcc'); await sb.saveOk(ed, `${mode}: identical copy takes the freed name`);
      stale.rename('ren_a', 'ren_c');
      const r = await stale.save();
      assert.equal(r.ok, false, `${mode}: stale rename refused`);
      const d = sb.readDisk();
      assert.equal(colour(d, 'ren_a'), '#aabbcc', `${mode}: ren_a kept`);
      assert.equal(colour(d, 'ren_old'), '#aabbcc', `${mode}: ren_old kept`);
      assert.equal(Object.hasOwn(d.sprites, 'ren_c'), false, `${mode}: nothing moved to ren_c`);
    }
    // An editor that loaded after the copy took the name renames it normally (generations).
    const fresh = sb.artEditor(await sb.names());
    fresh.rename('ren_a', 'ren_c');
    await sb.saveOk(fresh, 'fresh rename of the reused name');
    const d = sb.readDisk();
    assert.equal(colour(d, 'ren_c'), '#aabbcc');
    assert.equal(Object.hasOwn(d.sprites, 'ren_a'), false);
  } finally { await sb.cleanup(); }
});

test('R-ROOMDATA-16: /__dev/names is a GET read, saves return the new generations, malformed ones are refused', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    const g0 = await sb.names();
    assert.ok(Number.isSafeInteger(g0.drawings.ren_a) && Number.isSafeInteger(g0.drawings.ren_b), 'every drawing has a generation');
    assert.equal((await fetch('/__dev/names', { method: 'POST' })).status, 405);
    const ed = sb.artEditor(g0); ed.data.sprites.ren_b.palette.a = '#0b0b0b';
    const r = await sb.saveOk(ed, 'edit in place');
    assert.equal(r.gens.drawings.ren_b, g0.drawings.ren_b, 'an edit in place keeps the generation');
    const ed2 = sb.artEditor(await sb.names()); ed2.rename('ren_b', 'ren_b2');
    const r2 = await sb.saveOk(ed2, 'rename');
    assert.equal(Object.hasOwn(r2.gens.drawings, 'ren_b'), false);
    assert.ok(r2.gens.drawings.ren_b2 > g0.drawings.ren_b, 'the renamed drawing gets a new generation under its new name');
    const post = body => fetch('/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async x => ({ status: x.status, body: await x.json() }));
    const sections = { sprites: clone(sb.readDisk().sprites) };
    for (const gens of [[], { drawings: { ren_a: 0 } }, { drawings: { 'Bad Name': 3 } }, { blocks: [] }]) {
      const x = await post({ sections, base: sections, gens });
      assert.equal(x.status, 400, `malformed gens refused: ${JSON.stringify(gens)}`);
    }
    // Deleting a drawing another editor already deleted is no conflict.
    const a = sb.artEditor(await sb.names()), b = sb.artEditor(await sb.names());
    a.del('ren_a'); await sb.saveOk(a, 'first delete');
    b.del('ren_a'); await sb.saveOk(b, 'second delete of the same drawing');
  } finally { await sb.cleanup(); }
});

// --- re-audit 8, second batch: swaps in one save, redraw + rename, stale edits of reused names ---

test('R-ART-23 / R-ART-24 (r8): the Art editor records only moves of loaded drawings and saves between the steps of a swap', () => {
  const data = { sprites: { a: art('#111111'), b: art('#222222') }, blocks: {}, foes: {}, reskins: {}, scenery: {} };
  const renamed = {}, renamedBlocks = {}, gone = new Set();
  L.renameEditorDrawing(data, 'a', 'tmp', renamed, renamedBlocks, gone);
  assert.equal(L.renameNeedsSaveFirst(renamed, 'b', 'a'), true, 'giving a\'s old name to b waits for a save');
  assert.equal(L.renameNeedsSaveFirst(renamed, 'tmp', 'a'), false, 'renaming a back to its own name does not');
  assert.equal(L.renameNeedsSaveFirst(renamed, 'b', 'c'), false, 'a fresh name does not');
  L.renameEditorDrawing(data, 'tmp', 'a', renamed, renamedBlocks, gone);
  assert.deepEqual(renamed, { a: 'a' }, 'renamed back: no move, and no stray tmp entry');

  // Deleted, drawn again, renamed: the new drawing never moved from the loaded name.
  const d2 = { sprites: { z: art('#111111') }, blocks: {}, foes: {}, reskins: {}, scenery: {} };
  const r2 = {}, rb2 = {}, g2 = new Set();
  delete d2.sprites.z; g2.add('z');
  d2.sprites.z = art('#654321');
  L.renameEditorDrawing(d2, 'z', 'w', r2, rb2, g2);
  assert.deepEqual(r2, {}, 'no z -> w move: the drawing loaded as z was deleted');
  assert.deepEqual(rb2, {});

  // A drawing renamed twice carries only its loaded name.
  const d3 = { sprites: { a: art('#111111') }, blocks: {}, foes: {}, reskins: {}, scenery: {} };
  const r3 = {}, g3 = new Set();
  L.renameEditorDrawing(d3, 'a', 'b', r3, {}, g3);
  L.renameEditorDrawing(d3, 'b', 'c', r3, {}, g3);
  assert.deepEqual(r3, { a: 'c' });
});

test('R-ART-23 / R-DEVX-31 (r8): a one-save swap map is refused and keeps the history; the swap saved step by step is followed', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    const g0 = await sb.names();
    let ed = sb.artEditor(await sb.names()); ed.rename('ren_a', 'ren_z'); await sb.saveOk(ed, 'a -> z');
    assert.equal(sb.readLog().drawings.ren_a, 'ren_z');

    // An editor page from before this fix sends the swap as one circular map.
    const old = sb.artEditor(await sb.names());
    old.rename('ren_z', 'ren_q'); old.rename('ren_b', 'ren_z'); old.rename('ren_q', 'ren_b');
    const r = await old.save();
    assert.equal(r.ok, false, 'the circular map is refused');
    assert.match(sb.errors(r), /swap names in one save.*Reload the editor/);
    let d = sb.readDisk();
    assert.deepEqual([colour(d, 'ren_z'), colour(d, 'ren_b')], ['#aabbcc', '#ccbbaa'], 'nothing was saved');
    assert.equal(sb.readLog().drawings.ren_a, 'ren_z', 'the earlier rename is still in the history');

    // The editor now saves between the steps (art.js does this when renameNeedsSaveFirst says so).
    ed = sb.artEditor(await sb.names()); ed.rename('ren_z', 'ren_q'); await sb.saveOk(ed, 'z -> q');
    ed = sb.artEditor(await sb.names()); ed.rename('ren_b', 'ren_z'); await sb.saveOk(ed, 'b -> z');
    ed = sb.artEditor(await sb.names()); ed.rename('ren_q', 'ren_b'); await sb.saveOk(ed, 'q -> b');
    d = sb.readDisk();
    assert.deepEqual([colour(d, 'ren_z'), colour(d, 'ren_b')], ['#ccbbaa', '#aabbcc'], 'swapped');
    // A Room editor loaded before everything names ren_a: that drawing is at ren_b now.
    assert.equal((await sb.staleRoomItem('ren_a', 5, g0)).art, 'ren_b', 'with generations: follows to ren_b');
    assert.equal((await sb.staleRoomItem('ren_a', 6)).art, 'ren_b', 'without: the history follows too');
  } finally { await sb.cleanup(); }
});

test('R-ART-24 (r8): delete, draw again and rename in one save never sends the old name to the new drawing', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    await sb.fresh(seed);
    const g0 = await sb.names();
    let ed = sb.artEditor(await sb.names()); ed.rename('ren_a', 'ren_z'); await sb.saveOk(ed, 'a -> z');
    ed = sb.artEditor(await sb.names());
    ed.del('ren_z'); ed.draw('ren_z', '#654321'); ed.rename('ren_z', 'ren_w');
    await sb.saveOk(ed, 'delete + draw again + rename');
    const d = sb.readDisk();
    assert.equal(colour(d, 'ren_w'), '#654321');
    assert.equal(Object.hasOwn(d.sprites, 'ren_z'), false);
    assert.equal(Object.values((sb.readLog() || {}).drawings || {}).includes('ren_w'), false, 'no link leads to the new drawing');
    for (const [gens, x] of [[g0, 5], [null, 6]]) {
      const res = await sb.staleRoomItem('ren_a', x, gens);
      assert.equal(res.r.ok, false, `stale ren_a refused (${gens ? 'generations' : 'none'})`);
      assert.equal((sb.readDisk().scenery.A1.items || []).some(i => i.x === x), false);
    }
  } finally { await sb.cleanup(); }
});

test('R-DEVX-30 / R-GAMEPLAY-15 (r8): stale edits of a reused name are refused; a fresh rename of it after a concurrent edit saves', async () => {
  const seed = seedData();
  const sb = await openSandbox(seed);
  try {
    for (const withGens of [true, false]) {
      const label = withGens ? 'generations' : 'none';
      const gens = async () => (withGens ? sb.names() : null);
      await sb.fresh(seed);
      const stale = sb.artEditor(await gens()); // loaded before the rename and the new drawing
      let ed = sb.artEditor(await gens()); ed.rename('ren_a', 'ren_old'); await sb.saveOk(ed, `${label}: rename`);
      ed = sb.artEditor(await gens()); ed.draw('ren_a', '#999999'); await sb.saveOk(ed, `${label}: new ren_a`);
      stale.data.sprites.ren_a.palette.a = '#00ff00';
      const r = await stale.save();
      assert.equal(r.ok, false, `${label}: the stale edit of the old ren_a is refused`);
      assert.match(sb.errors(r), /ren_a.*Reload the editor/);
      let d = sb.readDisk();
      assert.equal(colour(d, 'ren_a'), '#999999', `${label}: the new ren_a is kept`);
      assert.equal(colour(d, 'ren_old'), '#aabbcc', `${label}: the renamed drawing is untouched`);

      if (!withGens) continue; // without generations the name-only history refuses this too (safe)
      const renamer = sb.artEditor(await gens()); // loaded the new ren_a
      ed = sb.artEditor(await gens()); ed.data.sprites.ren_a.palette.a = '#888888'; await sb.saveOk(ed, 'concurrent edit');
      renamer.rename('ren_a', 'ren_c');
      await sb.saveOk(renamer, 'rename of the edited reused ren_a');
      d = sb.readDisk();
      assert.equal(colour(d, 'ren_c'), '#888888', 'the edited drawing moved to ren_c');
      assert.equal(Object.hasOwn(d.sprites, 'ren_a'), false);
      assert.equal(colour(d, 'ren_old'), '#aabbcc');
    }
  } finally { await sb.cleanup(); }
});
