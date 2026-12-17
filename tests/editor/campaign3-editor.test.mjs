// Campaign 3 editor findings (E3-1..E3-12): regressions for merge idempotence and
// district-full room ids, art import dangling references and foe/block-only files,
// history pruning across DST, scenery sky / drawing / item-fps validation at the
// share and author gates (plus runtime guards), the dev server's key rule and
// JUMP_WORK load path, semantic share validation, and silent-misbehave types.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { mergeWork } from '../../editor/shared/merge.js';
import { parseShareFile, validateShareData } from '../../editor/shared/share.js';
import * as L from '../../editor/art/art-logic.js';
import { pruneSnapshots } from '../../editor/shared/history-logic.js';
import { pickFrame } from '../../js/works/custom/art-anim.js';
import { drawItem, drawSky, forgetArt } from '../../js/works/custom/art.js';
import { spriteCanvas, CUSTOM } from '../../js/works/custom/custom.js';
import { rowsCanvas } from '../../editor/shared/common.js';
import { buildIndex } from '../../editor/studio/search.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const oneCellMap = (ch = '.') => Array.from({ length: 17 }, (_, r) => Array.from({ length: 30 }, (_, c) => (r === 0 || r === 16 || c === 0 || c === 29 ? '#' : ch)).join(''));

// --- E3-1 / E3-7 (merge.js) ---------------------------------------------------

test('E3-1: re-merging work with two rooms at the same rects is a no-op', () => {
  const shipped = ['A1', 'A2', 'A3'];
  const mine = { ...empty(), rooms: { A9: { name: 'Mine9', rects: [[7, 10, 1, 1]], map: ['#'] }, A10: { name: 'Mine10', rects: [[30, 2, 1, 1]], map: ['#'] } } };
  const theirs = { ...empty(), rooms: { A10: { name: 'Theirs10', rects: [[1, 1, 1, 1]], map: ['.'] }, A9: { name: 'Theirs9', rects: [[1, 1, 1, 1]], map: ['.'] } }, doors: [['A3', 'A9', {}]] };
  const once = mergeWork(mine, theirs, { shipped });
  const twice = mergeWork(once.data, theirs, { shipped });
  assert.deepEqual(twice.data, once.data, 'second merge changes nothing');
  assert.deepEqual(twice.conflicts, [], `no false conflict (got ${twice.conflicts})`);
  assert.deepEqual(twice.data.doors, once.data.doors, 'no spurious door to the wrong room');
});

test('E3-7: a full district leaves the room out instead of minting invalid A100', () => {
  const mine = empty();
  for (let n = 9; n <= 99; n++) mine.rooms[`A${n}`] = { name: `R${n}`, rects: [[1000 + n, 1000, 1, 1]], map: ['...'] };
  const theirs = { ...empty(), rooms: { A9: { name: 'Theirs', rects: [[30, 2, 1, 1]], map: ['...'] } }, doors: [['A3', 'A9', {}]], scenery: { A9: { items: [], tiles: {} } } };
  const r = mergeWork(mine, theirs, { shipped: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'] });
  assert.ok(!Object.hasOwn(r.data.rooms, 'A100'), 'no invalid A100 minted');
  assert.ok(!Object.values(r.data.rooms).some(room => room.name === 'Theirs'), 'room left out');
  assert.ok(!Object.hasOwn(r.data.scenery, 'A100') && !Object.hasOwn(r.data.scenery, 'A9'), 'its scenery not kept under a wrong id');
  assert.ok(!r.data.doors.some(d => d[0] === 'A100' || d[1] === 'A100' || d[1] === 'A9'), 'its door not kept');
  assert.match(r.notes.join('\n'), /no free.*A|district/i, `note explains: ${r.notes}`);
});

// --- E3-8 / E3-9 (art import) -------------------------------------------------

test('E3-8: art import leaves out foe/reskin references to drawings that do not exist', () => {
  const r = L.importArtSections(
    { sprites: { mine: art('#111111') }, foes: {}, blocks: {}, reskins: {} },
    { sprites: { good: art('#222222') }, foes: { 2: { name: 'Ghost', base: 'crawler', hp: 3, sprite: 'missing_drawing' } }, blocks: {}, reskins: { wk_eye: 'missing_drawing' } });
  assert.equal(r.imported, 1);
  assert.equal(r.foes[2], undefined, 'dangling foe left out');
  assert.equal(r.reskins.wk_eye, undefined, 'dangling reskin left out');
  assert.match(r.notes.join('\n'), /missing_drawing/);
  // A reference to an already-owned drawing still imports.
  const ok = L.importArtSections(
    { sprites: { mine: art('#111111') }, foes: {}, blocks: {}, reskins: {} },
    { sprites: {}, foes: { 2: { name: 'New', base: 'crawler', hp: 3, sprite: 'mine' } }, blocks: {}, reskins: { wk_eye: 'mine' } });
  assert.equal(ok.foes[2].sprite, 'mine');
  assert.equal(ok.reskins.wk_eye, 'mine');
});

test('E3-9: a foe/block-only art import is not discarded by the Art editor', () => {
  const r = L.importArtSections(
    { sprites: { mine: art('#111111') }, foes: {}, blocks: {}, reskins: {} },
    { sprites: {}, foes: { 2: { name: 'New', base: 'crawler', hp: 3, sprite: 'mine' } }, blocks: { newblock: { art: 'mine', base: '~' } }, reskins: {} });
  assert.equal(r.imported, 0);
  assert.ok(r.foes[2] && r.blocks.newblock, 'logic returns the foe and block');
  const src = readFileSync(join(ROOT, 'editor/art/art.js'), 'utf8');
  const at = src.indexOf('importArtSections');
  const guard = src.slice(at, at + 900);
  assert.doesNotMatch(guard, /if \(!r\.imported\) return toast/, 'the bare imported==0 early return is gone');
  assert.match(guard, /foes|blocks/, 'art.js keeps foe/block imports even when no drawing came in');
});

// --- E3-10 (history pruning across DST) ---------------------------------------

test('E3-10: history pruning keeps the boundary day across a DST fall-back', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-hist-'));
  try {
    const script = join(dir, 'probe.mjs');
    writeFileSync(script, `
      import { pruneSnapshots } from ${JSON.stringify(pathToFileURL(join(ROOT, 'editor/shared/history-logic.js')).href)};
      const now = new Date(2026, 10, 15, 12, 0, 0).getTime();
      const snaps = [];
      for (let i = 0; i < 250; i++) snaps.push({ id: 'today-' + i, time: now - i * 1000 });
      snaps.push({ id: 'oct17', time: new Date(2026, 9, 17, 12, 0, 0).getTime() });
      snaps.push({ id: 'oct16', time: new Date(2026, 9, 16, 12, 0, 0).getTime() });
      const kept = pruneSnapshots(snaps, now);
      console.log(JSON.stringify({ oct17: kept.some(s => s.id === 'oct17'), oct16: kept.some(s => s.id === 'oct16') }));
    `);
    const out = execFileSync(process.execPath, [script], { encoding: 'utf8', env: { ...process.env, TZ: 'America/New_York' } });
    const got = JSON.parse(out.trim().split('\n').pop());
    assert.equal(got.oct17, true, '29 calendar days before is inside the 30-day window');
    assert.equal(got.oct16, false, '30 calendar days before is outside');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// --- E3-2 / E3-3 / E3-4 / E3-12 (share validation) ----------------relevant---

const shareBad = (label, mut, want) => {
  const d = empty();
  mut(d);
  const errors = validateShareData(d);
  assert.ok(errors.length, `${label} refused at share validation`);
  if (want) assert.match(errors.join('\n'), want, label);
  assert.equal(parseShareFile(JSON.stringify(d)).ok, false, `${label} refused by parseShareFile`);
};

test('E3-2: bogus scenery sky colours are refused by share validation', () => {
  for (const sky of [['bogus', 'also-bogus'], [123, null], 'bogus', ['#000000', 5], [null, null], []]) {
    shareBad(`sky ${JSON.stringify(sky)}`, d => { d.scenery = { A2: { hideSky: true, sky, items: [], tiles: {} } }; }, /sky/i);
  }
  const good = { ...empty(), scenery: { A2: { hideSky: true, sky: ['#000000', '#223344'], items: [], tiles: {} } } };
  assert.deepEqual(validateShareData(good), [], 'valid sky colours pass');
});

test('E3-3/E3-12: zero-size, uneven and badly-typed drawings are refused by share validation', () => {
  shareBad('zero-width row', d => { d.sprites = { x: { palette: { '.': null, a: '#111111' }, frames: [['']], fps: 6 } }; }, /Drawing|frames|picture/i);
  shareBad('zero rows', d => { d.sprites = { x: { palette: { '.': null, a: '#111111' }, frames: [[]], fps: 6 } }; });
  shareBad('uneven rows in a frame', d => { d.sprites = { x: { palette: { '.': null, a: '#111111' }, frames: [['aa', 'a']], fps: 6 } }; });
  shareBad('frames of different sizes', d => { d.sprites = { x: { palette: { '.': null, a: '#111111' }, frames: [['aa'], ['a']], fps: 6 } }; });
  shareBad('bogus palette value', d => { d.sprites = { x: { palette: { '.': null, a: 'bogus' }, frames: [['aa']], fps: 6 } }; }, /palette|colour|color/i);
  shareBad('numeric palette value', d => { d.sprites = { x: { palette: { '.': null, a: 12345 }, frames: [['aa']], fps: 6 } }; });
  shareBad('string sprite fps', d => { d.sprites = { x: { ...art('#111111'), fps: 'fast' } }; }, /fps|speed/i);
  shareBad('40-char drawing name', d => { d.sprites = { ['x'.repeat(40)]: art('#111111') }; }, /name/i);
  shareBad('drawing name with spaces', d => { d.sprites = { 'My Tree!': art('#111111') }; });
  shareBad('drawing name with &', d => { d.sprites = { 'a&b': art('#111111') }; });
  shareBad('numeric foe name', d => { d.foes = { 1: { name: 123, base: 'crawler' } }; }, /name/i);
  shareBad('non-string block name key is fine but bad base type', d => { d.sprites = { x: art('#111111') }; d.blocks = { b: { art: 'x', base: 5 } }; });
});

test('E3-4: a string scenery-item fps is refused by share validation', () => {
  shareBad('item fps string', d => {
    d.sprites = { pic: art('#111111') };
    d.scenery = { A2: { items: [{ art: 'pic', layer: 'back', x: 0, y: 0, fps: 'fast' }], tiles: {} } };
  }, /fps/i);
  shareBad('item layer bogus', d => {
    d.sprites = { pic: art('#111111') };
    d.scenery = { A2: { items: [{ art: 'pic', layer: 'middle', x: 0, y: 0 }], tiles: {} } };
  }, /layer/i);
});

test('E3-11: share validation refuses semantically broken rooms and doors', () => {
  shareBad('room id tree', d => { d.rooms = { tree: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap() } }; }, /room/i);
  shareBad('room id a9', d => { d.rooms = { a9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap() } }; });
  shareBad('room id A100', d => { d.rooms = { A100: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap() } }; });
  shareBad('room missing rects', d => { d.rooms = { A9: { name: 'T', map: oneCellMap() } }; }, /rects|place/i);
  shareBad('room map wrong size for rects', d => { d.rooms = { A9: { name: 'T', rects: [[20, 20, 2, 2]], map: oneCellMap() } }; }, /map|tiles|size/i);
  shareBad('room map unknown glyph', d => { d.rooms = { A9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap('?') } }; }, /tile|glyph|character/i);
  shareBad('room entries not an object', d => { d.rooms = { A9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap(), entries: ['x'] } }; });
  shareBad('room params not an object', d => { d.rooms = { A9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap(), params: 'hello' } }; });
  shareBad('self door', d => { d.rooms = { A9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap() } }; d.doors = [['A9', 'A9', {}]]; }, /itself|door/i);
  shareBad('door to unknown district', d => { d.doors = [['Z9', 'Q9', {}]]; }, /door/i);
  shareBad('door opts size 0', d => { d.rooms = { A9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap() } }; d.doors = [['A9', 'A3', { size: 0 }]]; }, /size/i);
  shareBad('door opts negative cell/off', d => { d.doors = [['A9', 'A3', { cell: -1, off: -5 }]]; });
  shareBad('door opts fractional', d => { d.doors = [['A9', 'A3', { size: 2.5 }]]; });
  // With the shipped rooms known, endpoints and overrides are checked against them.
  const unknownDoor = { ...empty(), doors: [['A9', 'A7', {}]] };
  assert.ok(validateShareData(unknownDoor, { shippedRooms: ['A1', 'A2', 'A3'] }).length, 'door to a room that is neither shipped nor in the file refused');
  assert.deepEqual(validateShareData(unknownDoor, { shippedRooms: ['A1', 'A2', 'A3', 'A7', 'A9'] }), [], 'door to a shipped room passes');
  // With the local drawings known, references to drawings that exist nowhere are refused too.
  const dangling = { ...empty(), foes: { 1: { name: 'X', base: 'crawler', sprite: 'nope' } }, reskins: { wk_eye: 'nope' } };
  assert.ok(validateShareData(dangling, { knownSprites: ['mine'] }).length, 'foe/reskin drawing references checked when local drawings are known');
  assert.deepEqual(validateShareData(dangling, { knownSprites: ['nope'] }), [], 'a reference to an already-owned drawing passes');
  const badOverride = { ...empty(), rooms: { A9: { name: 'T', rects: [[20, 20, 1, 1]], map: oneCellMap() } }, overrides: { A9: { map: oneCellMap() } } };
  assert.ok(validateShareData(badOverride, { shippedRooms: ['A1', 'A2'] }).length, 'override of a new (non-shipped) room refused');
  // A well-formed new room still passes.
  const goodRoom = { ...empty(), rooms: { A9: { name: 'T', rects: [[5, 9, 1, 1]], map: oneCellMap() } }, doors: [['A9', 'A3', {}]] };
  assert.deepEqual(validateShareData(goodRoom, { shippedRooms: ['A3'] }), [], 'valid room + door pass');
});

test('E3-11: the merge CLI refuses empty plain work instead of reporting success', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-cli-empty-'));
  try {
    for (const [label, text] of [['empty sections', '{"rooms":{}}'], ['only empty doors', '{"doors":[]}'], ['empty rooms key', '{"version":1,"rooms":{}}']]) {
      const f = join(dir, 'in.json');
      writeFileSync(f, text);
      const r = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', f, '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
      assert.notEqual(r.status, 0, `${label} refused (exit ${r.status}): ${r.stdout} ${r.stderr}`);
      assert.match(`${r.stdout}${r.stderr}`, /no editor work|no rooms|empty|nothing/i, label);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// --- runtime guards (drawSky, frameAt via drawItem, pickFrame, canvas helpers) -

function mockDocument() {
  const prev = globalThis.document;
  globalThis.document = {
    createElement(name) {
      assert.equal(name, 'canvas');
      const ctx = {
        createImageData(w, h) {
          if (!(w > 0) || !(h > 0)) throw new Error(`IndexSizeError: createImageData ${w}x${h}`);
          return { data: new Uint8ClampedArray(w * h * 4) };
        },
        putImageData() {}, drawImage() {}, save() {}, restore() {}, setTransform() {},
        createLinearGradient() { return { addColorStop() {} }; }, fillRect() {},
      };
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
  return () => { if (prev === undefined) delete globalThis.document; else globalThis.document = prev; };
}

test('E3-2/E3-4/E3-12: runtime drawing guards never throw on bad colours, zero widths or string fps', () => {
  const restore = mockDocument();
  const oldSprites = CUSTOM.sprites;
  try {
    // drawSky: a bogus-stop gradient must fall back to valid colours.
    const stops = [];
    const g = {
      save() {}, restore() {}, setTransform() {}, fillRect() {},
      createLinearGradient() { return { addColorStop(o, c) { stops.push(c); if (typeof c !== 'string' || !/^#/.test(c)) throw new SyntaxError(`addColorStop ${c}`); } }; },
    };
    drawSky(g, { sky: ['bogus', 'also-bogus'] });
    assert.ok(stops.length === 2 && stops.every(c => /^#/.test(c)), `sky fell back to valid colours: ${stops}`);

    // pickFrame: a string sprite fps must still give a real frame index.
    const spr = { palette: { '.': null, a: '#111111' }, frames: [['aa'], ['aa'], ['aa']], fps: 'fast' };
    for (const t of [0, 0.2, 1]) {
      const i = pickFrame(spr, 'idle', t).i;
      assert.ok(Number.isInteger(i), `pickFrame fps='fast' t=${t} gives an index (got ${i})`);
    }

    // drawItem: a string item fps on a multi-frame drawing must draw frame 0-ish, not throw.
    CUSTOM.sprites = { multi: { palette: { '.': null, a: '#ffffff' }, frames: [['aa', 'aa'], ['bb', 'bb']], fps: 6 } };
    forgetArt();
    const calls = [];
    const gg = {
      globalAlpha: 1, save() {}, restore() {}, translate() {}, scale() {},
      drawImage(img, ...rest) { calls.push([img.width, ...rest]); },
    };
    drawItem(gg, { art: 'multi', layer: 'back', x: 0, y: 0, fps: 'fast' }, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.3);
    assert.ok(calls.length, 'item with string fps still draws');

    // Canvas helpers: zero-width frames return nothing / a 1x1 blank instead of throwing.
    assert.equal(spriteCanvas({ palette: { '.': null, a: '#111111' }, frames: [['']] }), null, 'zero-width sprite canvas is null');
    const blank = rowsCanvas([['']], { '.': null, a: '#111111' });
    assert.equal(blank.width, 1, 'zero-width rows canvas is a 1px blank');
  } finally {
    CUSTOM.sprites = oldSprites;
    forgetArt();
    restore();
  }
});

// --- Studio search links for odd names (E3-12) --------------------------------

test('E3-12: Studio search encodes drawing names in its links', () => {
  const idx = buildIndex({ sprites: { 'a&b': { palette: {}, frames: [['x']] } }, rooms: {}, foes: {} }, {});
  const e = idx.find(x => x.kind === 'drawing');
  assert.equal(e.inner, 'sprite=a%26b', `link encodes &: ${e.inner}`);
});

// --- author gate (E3-2, E3-3, E3-4, E3-12) --------------------------------------

function authorSandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c3-author-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const author = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  };
  return { dir, author, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('E3-2/E3-3/E3-4/E3-12: the author tool refuses bad sky, zero-width frames, string fps and silent-misbehave types', () => {
  const cases = [
    ['sky bogus', { ...empty(), scenery: { A2: { hideSky: true, sky: ['bogus', 'also-bogus'], items: [], tiles: {} } } }, /sky/i],
    ['zero-width frame', { ...empty(), sprites: { x: { palette: { '.': null, a: '#111111' }, frames: [['']], fps: 6 } } }, /drawing x|frames|width|rows/i],
    ['uneven frame widths', { ...empty(), sprites: { x: { palette: { '.': null, a: '#111111' }, frames: [['aa', 'aa'], ['a']], fps: 6 } } }, /drawing x/i],
    ['bogus palette value', { ...empty(), sprites: { x: { palette: { '.': null, a: 'bogus' }, frames: [['aa']], fps: 6 } } }, /drawing x.*palette|colour|color/i],
    ['string sprite fps', { ...empty(), sprites: { x: { ...art('#111111'), fps: 'fast' } } }, /drawing x.*fps|fps/i],
    ['item fps string', { ...empty(), sprites: { pic: art('#111111') }, scenery: { A2: { items: [{ art: 'pic', layer: 'back', x: 0, y: 0, fps: 'fast' }], tiles: {} } } }, /fps/i],
    ['40-char drawing name', { ...empty(), sprites: { ['x'.repeat(40)]: art('#111111') } }, /drawing|name/i],
    ['drawing name with spaces', { ...empty(), sprites: { 'My Tree!': art('#111111') } }, /drawing|name/i],
    ['numeric foe name', { ...empty(), foes: { 1: { name: 123, base: 'crawler' } } }, /enemy 1.*name|name/i],
  ];
  for (const [label, data, want] of cases) {
    const s = authorSandbox(data);
    try {
      const r = s.author('--check');
      assert.equal(r.ok, false, `${label} refused by author`);
      assert.match(r.out, want, `${label}: ${r.out.slice(0, 300)}`);
    } finally { s.done(); }
  }
});

// --- dev server (E3-5, E3-6) ---------------------------------------------------

const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
// R-ART-10: a starved child tools/serve.mjs can take well over the old ~8 s to start under the
// full suite. Keep finite, load-tolerant limits: 400 readiness polls and a 30 s request timeout.
const HTTP_TIMEOUT_MS = 30000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body || undefined);
});
async function spawnServe(env = {}, dir = ROOT) {
  const port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port), ...env }, stdio: 'pipe' });
  let log = '';
  srv.stdout.on('data', d => log += d);
  srv.stderr.on('data', d => log += d);
  let up = false;
  for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
    try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  return { srv, port, up, log: () => log };
}
function serveSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c3-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  return dir;
}

test('E3-5: the dev server accepts constructor/prototype drawing names but still refuses __proto__', async () => {
  const sandboxDir = serveSandbox();
  const { srv, port, up } = await spawnServe({}, sandboxDir);
  const post = data => httpReq(port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, check: true }) });
  try {
    assert.ok(up, 'server starts');
    const ctor = await post({ sprites: { constructor: art('#ff0000') } });
    assert.equal(ctor.status, 200, `constructor drawing saves: ${ctor.status} ${ctor.body.slice(0, 200)}`);
    const protoName = await post({ sprites: { prototype: art('#00ff00') } });
    assert.equal(protoName.status, 200, `prototype drawing saves: ${protoName.status} ${protoName.body.slice(0, 200)}`);
    const proto = await httpReq(port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"data":{"sprites":{"__proto__":{"palette":{},"frames":[["aa"]]}}},"check":true}' });
    assert.equal(proto.status, 400, `__proto__ still refused: ${proto.status} ${proto.body.slice(0, 160)}`);
    assert.match(proto.body, /__proto__/);
  } finally {
    srv.kill();
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('E3-6: a __proto__ sprite in my-work.json falls back to shipped data with a backup, never silently vanishes', async () => {
  const work = mkdtempSync(join(tmpdir(), 'jump-c3-work-'));
  writeFileSync(join(work, 'my-work.json'), '{"version":1,"sprites":{"__proto__":{"palette":{".":null,"a":"#111111"},"frames":[["aa"]],"fps":6}}}');
  const sandboxDir = serveSandbox();
  const { srv, port, up } = await spawnServe({ JUMP_WORK: work }, sandboxDir);
  try {
    assert.ok(up, 'server starts');
    const data = readFileSync(join(sandboxDir, 'js/works/custom-data.js'), 'utf8');
    assert.ok(!data.includes('"__proto__"'), 'custom-data.js holds no literal __proto__ sprite key');
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'server is up on the shipped data');
    const backups = existsSync(join(work, 'backups')) ? readdirSync(join(work, 'backups')) : [];
    assert.ok(backups.some(n => n.endsWith('-did-not-fit.json')), `did-not-fit backup kept: ${backups}`);
  } finally {
    srv.kill();
    rmSync(work, { recursive: true, force: true });
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});
