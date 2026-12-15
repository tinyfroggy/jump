// QA-2026-12-15 tools findings (E1, E3, E5, E6, E9, E10, E13, W5): the dev server
// (tools/serve.mjs) and the map author tool (tools/works/author-works.mjs +
// custom-apply.mjs) must refuse malformed data with named errors, never crash, never
// leak absolute paths, and never write broken door tables. The author tool runs in a
// throwaway copy (pattern of custom.test.mjs); the server runs on a free loopback port
// and is only sent check-mode / refused requests, with custom-data.js restored after.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../../js/works/room-maps.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const CW = 30, CH = 17;
const ART = { pic: { palette: { '.': null, a: '#ff0000' }, frames: [['aa', 'a.']] } };

function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-devtools-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const author = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  };
  return { dir, author, done: () => rmSync(dir, { recursive: true, force: true }) };
}
function oneCell(extra = []) {
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) => (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')));
  for (let c = 8; c < 14; c++) g[10][c] = '=';
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
}
const A9 = (extra) => ({ name: 'Test Annex', rects: [[1, 11, 1, 1]], map: oneCell(extra), params: {} });
const noStack = out => assert.doesNotMatch(out, /file:\/\/|at \S+ \(.+:\d+:\d+\)|TypeError|URIError/, 'no stack trace or absolute path leaks');

test('tools QA: invalid door options are refused with a named door error (E3)', () => {
  const cases = [
    [{ cell: 99 }, /door A9-A6: cell/],
    [{ cell: -1 }, /door A9-A6: cell/],
    [{ cell: 1.5 }, /door A9-A6: cell/],
    [{ off: 9999 }, /door A9-A6: off/],
    [{ off: -100 }, /door A9-A6: off/],
    [{ off: 2.5 }, /door A9-A6: off/],
    [{ off: 0 }, /door A9-A6: off/],
    [{ size: 0 }, /door A9-A6: size/],
    [{ size: -2 }, /door A9-A6: size/],
    [{ size: 999 }, /door A9-A6: (size|off)/],
    [{ size: 2.5 }, /door A9-A6: size/],
    [{ size: '4' }, /door A9-A6: size/],
  ];
  for (const [opts, want] of cases) {
    const s = sandbox({ ...EMPTY, rooms: { A9: A9() }, doors: [['A9', 'A6', opts]] });
    try {
      const r = s.author('--check');
      assert.equal(r.ok, false, `refused: ${JSON.stringify(opts)} -> ${r.out}`);
      assert.match(r.out, want, JSON.stringify(opts));
      noStack(r.out);
    } finally { s.done(); }
  }
  // A valid door still passes, and a malformed door entry is a named error, not a throw.
  const good = sandbox({ ...EMPTY, rooms: { A9: A9() }, doors: [['A9', 'A6', { cell: 0, off: 3, size: 3 }]] });
  try { assert.ok(good.author('--check').ok); } finally { good.done(); }
  for (const [doors, want] of [
    [[5], /not a door/],
    [[null], /not a door/],
    [['A9A6'], /not a door/],
    [[['A9']], /not a door/],
    [[['A9', 'A6', 5]], /door A9-A6: options/],
    [{}, /doors: must be a list/],
  ]) {
    const s = sandbox({ ...EMPTY, rooms: { A9: A9() }, doors });
    try {
      const r = s.author('--check');
      assert.equal(r.ok, false, `refused doors ${JSON.stringify(doors)}`);
      assert.match(r.out, want);
      noStack(r.out);
    } finally { s.done(); }
  }
});

test('tools QA: malformed sections and rooms are named errors, never stack traces (E6)', () => {
  const cases = [
    [{ ...EMPTY, rooms: [] }, /rooms: must be an object/],
    [{ ...EMPTY, rooms: null }, /rooms: must be an object/],
    [{ ...EMPTY, rooms: { A9: null } }, /A9: not a room/],
    [{ ...EMPTY, rooms: { A9: 5 } }, /A9: not a room/],
    [{ ...EMPTY, rooms: { A9: {} } }, /A9:.*rects/],
    [{ ...EMPTY, rooms: { A9: { rects: 'x', map: [] } } }, /A9:.*rects/],
    [{ ...EMPTY, rooms: { A9: { rects: [[1, 11, 'w', 1]], map: [] } } }, /A9:.*rects/],
    [{ ...EMPTY, overrides: [] }, /overrides: must be an object/],
    [{ ...EMPTY, overrides: { A1: null } }, /A1: not a repainted room/],
    [{ ...EMPTY, foes: null }, /foes: must be an object/],
    [{ ...EMPTY, foes: [] }, /foes: must be an object/],
    [{ ...EMPTY, sprites: null }, /sprites: must be an object/],
    [{ ...EMPTY, scenery: [] }, /scenery: must be an object/],
    [{ ...EMPTY, blocks: [] }, /blocks: must be an object/],
    [{ ...EMPTY, reskins: null }, /reskins: must be an object/],
    [{ ...EMPTY, sprites: { x: null } }, /drawing x: not a drawing/],
    [{ ...EMPTY, sprites: { x: 5 } }, /drawing x: not a drawing/],
  ];
  for (const [data, want] of cases) {
    const s = sandbox(data);
    try {
      const r = s.author('--check');
      assert.equal(r.ok, false, `refused: ${want} -> ${r.out.slice(0, 200)}`);
      assert.match(r.out, want);
      noStack(r.out);
    } finally { s.done(); }
  }
});

test('tools QA: invalid custom foes are refused instead of silently dropped (E9)', () => {
  const foe = (x) => ({ name: 'F', base: 'crawler', hp: 3, sprite: 'pic', ...x });
  const cases = [
    [{ 1: foe({ base: 'bogus' }) }, /enemy 1: unknown behaviour 'bogus'/],
    [{ 1: foe({ sprite: 'nope' }) }, /enemy 1: no drawing called 'nope'/],
    [{ 0: foe({}) }, /enemy 0: glyph must be a digit 1 to 9/],
    [{ 10: foe({}) }, /enemy 10: glyph must be a digit 1 to 9/],
    [{ x: foe({}) }, /enemy x: glyph must be a digit 1 to 9/],
    [{ 1: null }, /enemy 1: not an enemy/],
    [{ 1: 5 }, /enemy 1: not an enemy/],
  ];
  for (const [foes, want] of cases) {
    const s = sandbox({ ...EMPTY, sprites: ART, foes });
    try {
      const r = s.author('--check');
      assert.equal(r.ok, false, `refused foe ${JSON.stringify(foes)}`);
      assert.match(r.out, want);
      noStack(r.out);
    } finally { s.done(); }
  }
  // A foe with no drawing named keeps the base art fallback and stays valid.
  const ok = sandbox({ ...EMPTY, sprites: ART, foes: { 1: { name: 'Plain', base: 'crawler', hp: 3 } } });
  try { assert.ok(ok.author('--check').ok); } finally { ok.done(); }
});

test('tools QA: two P spawn tiles in an A1 override are refused (E10)', () => {
  const rows = MAPS.A1.map(l => [...l]);
  let placed = false;
  outer: for (let y = 1; y < rows.length; y++) for (let x = 1; x < rows[y].length; x++) if (rows[y][x] === '.') { rows[y][x] = 'P'; placed = true; break outer; }
  assert.ok(placed);
  const s = sandbox({ ...EMPTY, overrides: { A1: { map: rows.map(r => r.join('')) } } });
  try {
    const r = s.author('--check');
    assert.equal(r.ok, false, r.out);
    assert.match(r.out, /A1: exactly one player start P \(has 2\)/);
    noStack(r.out);
  } finally { s.done(); }
});

test('tools QA: the spoiler map lists every foe kind from FOE_OF, and no doc pins a room count (W5)', async () => {
  const { GLYPH, FOE, facts } = await import('../../tools/works/spoiler-map.mjs');
  const { FOE_OF } = await import('../../js/works/foes/roles.js');
  for (const glyph of Object.keys(FOE_OF)) {
    assert.equal(GLYPH[glyph], 'foe', `glyph ${glyph} (${FOE_OF[glyph]}) is a foe in the spoiler map`);
    assert.equal(FOE[glyph], FOE_OF[glyph].replace(/^wk_/, ''), `facts name for glyph ${glyph}`);
  }
  const foeKinds = new Set(facts.rooms.flatMap(r => r.foes.map(f => f.split(' x')[0])));
  for (const kind of ['veil', 'hound', 'flayer', 'kiln', 'lantern']) assert.ok(foeKinds.has(kind), `facts list the extra foe kind ${kind} (got ${[...foeKinds].join(', ')})`);
  // Sibling of E1 in the browser editors: a malformed address hash decodes to the raw text
  // (an unknown view) instead of throwing URIError while the page loads.
  const { parseStudioHash } = await import('../../editor/studio/workspaces.js');
  assert.deepEqual(parseStudioHash('#%E0%A4%A'), { view: 'home', inner: '' });
  const docs = ['tools/works/spoiler-map.mjs', 'tools/works/perf.mjs', 'js/works/run.js', 'js/works/art/BIBLE.md', 'DEVELOPMENT.md', 'AGENTS.md'];
  for (const f of docs) assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /\b24 rooms\b|\b25 rooms\b|24 tile maps/, `${f} must not pin a stale room count`);
});

// --- the dev server (E1, E5, E6 over HTTP, E13, dot-paths) -------------------
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const httpReq = (port, path, { method = 'GET', body = null, headers = {} } = {}) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.on('error', rej);
  q.end(body);
});

test('tools QA: dev server survives bad URLs, refuses dot-paths and bad saves, answers 413 (E1, E5, E6, E13)', async () => {
  const port = await freePort();
  const customFile = join(ROOT, 'js/works/custom-data.js');
  const beforeBytes = readFileSync(customFile);
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  const post = (data, extra = {}) => httpReq(port, '/__dev/custom', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, ...extra }),
  });
  try {
    // Wait for the server to answer.
    let up = false;
    for (let i = 0; i < 50 && !up; i++) {
      try { up = (await httpReq(port, '/__dev/ping')).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'server starts');
    // E1: malformed percent-encoding is a 400, and the server stays up.
    const bad = await httpReq(port, '/%E0%A4%A');
    assert.equal(bad.status, 400, `bad percent-encoding -> ${bad.status}`);
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'server survives a malformed URL');
    assert.equal(srv.exitCode, null, 'server process still running');
    // Dot-paths are never served.
    for (const p of ['/.gitignore', '/.git/config', '/.agents/skills/x']) {
      const r = await httpReq(port, p);
      assert.ok([403, 404].includes(r.status), `${p} -> ${r.status}`);
    }
    // E5: every section's type is validated before anything is written.
    for (const [data, want] of [
      [{ rooms: [] }, /data\.rooms must be an object/],
      [{ sprites: [] }, /data\.sprites must be an object/],
      [{ doors: {} }, /data\.doors must be a list/],
      [{ foes: [] }, /data\.foes must be an object/],
      [{ version: 'x' }, /data\.version must be a number/],
      [{ rooms: null }, /data\.rooms must be an object/],
      [{ reskins: 'x' }, /data\.reskins must be an object/],
    ]) {
      const r = await post(data, { check: true });
      assert.equal(r.status, 400, `${JSON.stringify(data)} -> ${r.status} ${r.body}`);
      assert.match(r.body, want);
    }
    // E6 over HTTP: a null room is a named 422, with no absolute path or stack.
    const full = { ...EMPTY, rooms: { A9: null } };
    const r6 = await post(full, { check: true });
    assert.equal(r6.status, 422, r6.body);
    assert.match(r6.body, /A9: not a room/);
    noStack(r6.body);
    assert.doesNotMatch(r6.body, new RegExp(ROOT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path in the reply');
    // E13: an oversized save is a 413 JSON answer, not a reset connection.
    const bigBody = JSON.stringify({ data: { sprites: { x: 'A'.repeat(9 << 20) } }, check: true });
    const big = await httpReq(port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' } , body: bigBody });
    assert.equal(big.status, 413, `oversized -> ${big.status} ${big.body.slice(0, 120)}`);
    assert.match(big.body, /too large/);
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'server survives an oversized save');
  } finally {
    srv.kill();
    if (!readFileSync(customFile).equals(beforeBytes)) writeFileSync(customFile, beforeBytes);
  }
});
