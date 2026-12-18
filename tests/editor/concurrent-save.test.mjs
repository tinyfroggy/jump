// R-ART-2: simultaneous saves from two editors must never lose one editor's entry. The editors
// send { sections, base } and tools/serve.mjs merges them against the saved file inside its busy
// queue; this runs a real server in a throwaway copy of js/ + tools/ and fires overlapping saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest, createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));

// R-ART-10: finite, load-tolerant dev-server waits (180 s requests, 3000 readiness polls).
// R-ART-obs6 / R-DEVX-24: the server serializes saves in one queue, so a request can wait for
// every save ahead of it. A fixed per-request wall-clock timer charged that queue wait to the
// waiting request and timed out under host load even though the server was still answering the
// earlier saves. The timeout now means "no response from the server for timeoutMs": any
// completed response is progress for every waiting request. When the event loop itself was
// starved, the verdict is deferred one poll turn so an already-arrived response wins.
const HTTP_TIMEOUT_MS = 180000;
let lastActivity = Date.now();
const noteActivity = () => { lastActivity = Date.now(); };
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  let done = false;
  const finish = (fn, value) => { if (done) return; done = true; fn(value); };
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => { noteActivity(); t += d; }); r.on('end', () => { noteActivity(); finish(res, { status: r.statusCode, body: t }); });
  });
  const onIdle = () => {
    if (done) return;
    const idle = Date.now() - lastActivity;
    if (idle < timeoutMs) { q.setTimeout(Math.max(1, timeoutMs - idle), onIdle); return; }
    setImmediate(() => {
      if (done) return;
      const late = Date.now() - lastActivity;
      if (late < timeoutMs) { q.setTimeout(Math.max(1, timeoutMs - late), onIdle); return; }
      q.destroy(new Error(`request timed out: ${path}`));
    });
  };
  q.setTimeout(timeoutMs, onIdle);
  q.on('error', e => finish(rej, e));
  q.end(body);
});
// The helper itself: a single slow response must fail, while a second request waiting behind a
// first that completes within the window is still making progress and must pass.
test('R-ART-obs6: httpReq timeout measures server inactivity, not accumulated queue wait', async () => {
  const srv = createHttpServer((req, res) => {
    if (req.url === '/hang') return; // never answers
    if (req.url === '/first') return void setTimeout(() => { res.writeHead(200); res.end('one'); }, 600);
    if (req.url === '/second') return void setTimeout(() => { res.writeHead(200); res.end('two'); }, 1200);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  try {
    const started = Date.now();
    const both = await Promise.all([
      httpReq(port, '/first', { timeoutMs: 1000 }),
      httpReq(port, '/second', { timeoutMs: 1000 }),
    ]);
    assert.deepEqual(both.map(r => r.body), ['one', 'two']);
    assert.ok(Date.now() - started >= 1100, 'the second response arrived past the first deadline');
    await assert.rejects(httpReq(port, '/hang', { timeoutMs: 300 }), /request timed out: \/hang/);
  } finally {
    await new Promise(r => srv.close(r));
  }
});

function serveSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-r2-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared/save-merge.js'), join(dir, 'editor/shared/save-merge.js'));
  // Start from the shipped drawing and enemy only: this copy may already hold
  // editor-made foes in glyph slots 2-5, which are the slots the race below fills.
  // The shipped pair is a fixture, not live content (V9-BEG-1 sweep): a beginner may have
  // renamed/deleted the shipped drawing or enemy in their copy, so guarantee bell_flayed +
  // foe 1 (drawing foe 1 with it) instead of assuming the live keys still exist.
  const shipped = parseData(readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8'));
  const bellFlayed = shipped.sprites?.bell_flayed ? clone(shipped.sprites.bell_flayed) : { palette: { '.': null, a: '#445566' }, frames: [['aa']], fps: 6 };
  const foe1 = shipped.foes?.['1'] ? { ...clone(shipped.foes['1']), sprite: 'bell_flayed' } : { name: 'The Bell-Flayed', base: 'bulwark', hp: 12, sprite: 'bell_flayed', air: false, size: 1 };
  const base = {
    version: 1, rooms: {}, overrides: {}, doors: [],
    foes: { 1: foe1 },
    sprites: { bell_flayed: bellFlayed },
    scenery: {}, blocks: {}, reskins: {},
  };
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(base)};\n`);
  return dir;
}

test('R-ART-2: overlapping saves from the Art and Enemy editors both keep their entries at the server', async () => {
  const dir = serveSandbox();
  const { srv, port, up } = await startServe({ cwd: dir });
  const post = body => httpReq(port, '/__dev/custom', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const disk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  try {
    assert.ok(up, 'server starts');

    const initial = disk();
    assert.ok(initial.sprites.bell_flayed, 'sandbox starts with the shipped drawing');
    assert.equal(initial.foes['1'] !== undefined, true, 'sandbox starts with the shipped enemy');
    const glyphs = ['2', '3', '4', '5'];
    for (const g of glyphs) assert.equal(initial.foes[g], undefined, `enemy slot ${g} is free`);

    // Four rounds, each with an Art-editor save and an Enemy-editor save fired together from the
    // same base (the order the server handles them is whatever the event loop gives us).
    for (let i = 0; i < glyphs.length; i++) {
      const cur = disk();
      const base = clone({ sprites: cur.sprites, foes: cur.foes, blocks: cur.blocks, reskins: cur.reskins });
      const artName = `race_art_${i}`;
      const artSections = clone(base);
      artSections.sprites[artName] = { palette: { '.': null, a: '#445566' }, frames: [['aa']], fps: 6 };
      // The Enemies editor saves only foes, with a new enemy; its sprites copy is not sent.
      const enemySections = { foes: { ...clone(base.foes), [glyphs[i]]: { name: `Race Foe ${i}`, base: 'crawler', hp: 3, sprite: 'bell_flayed' } } };
      const [a, e] = await Promise.all([
        post({ sections: artSections, base, check: false }),
        post({ sections: enemySections, base, check: false }),
      ]);
      const ar = JSON.parse(a.body), er = JSON.parse(e.body);
      assert.equal(a.status, 200, `Art save ${i} succeeds: ${a.body.slice(0, 300)}`);
      assert.equal(e.status, 200, `Enemy save ${i} succeeds: ${e.body.slice(0, 300)}`);
      assert.equal(ar.ok && ar.saved, true);
      assert.equal(er.ok && er.saved, true);
      assert.deepEqual(ar.conflicts, [], 'different entries do not conflict');
      assert.deepEqual(er.conflicts, [], 'different entries do not conflict');
      assert.equal(ar.sections.sprites[artName].palette.a, '#445566', 'Art response carries its merged drawing');
      assert.ok(er.sections.foes[glyphs[i]], 'Enemy response carries its new enemy');

      const saved = disk();
      for (let j = 0; j <= i; j++) {
        assert.equal(saved.sprites[`race_art_${j}`]?.palette?.a, '#445566', `round ${i}: drawing race_art_${j} kept`);
        assert.equal(saved.foes[glyphs[j]]?.name, `Race Foe ${j}`, `round ${i}: enemy ${glyphs[j]} kept`);
      }
      assert.ok(saved.sprites.bell_flayed && saved.foes['1'], `round ${i}: shipped entries still there`);
    }

    // A whole-section save without a base (as the Room editor does: rooms, overrides, doors,
    // scenery) overlapped with an Art save must not put back the old sprites either.
    const cur = disk();
    const artName = 'race_art_room';
    const artSections = clone({ sprites: cur.sprites, foes: cur.foes, blocks: cur.blocks, reskins: cur.reskins });
    artSections.sprites[artName] = { palette: { '.': null, a: '#778899' }, frames: [['aa']], fps: 6 };
    const roomSections = clone({ rooms: cur.rooms, overrides: cur.overrides, doors: cur.doors, scenery: cur.scenery });
    const [a, room] = await Promise.all([
      post({ sections: artSections, base: clone({ sprites: cur.sprites, foes: cur.foes, blocks: cur.blocks, reskins: cur.reskins }), check: false }),
      post({ sections: roomSections, check: false }),
    ]);
    assert.equal(a.status, 200, `Art save succeeds: ${a.body.slice(0, 300)}`);
    assert.equal(room.status, 200, `Room save succeeds: ${room.body.slice(0, 300)}`);
    const saved = disk();
    assert.equal(saved.sprites[artName]?.palette?.a, '#778899', 'the drawing saved alongside a whole-section save is kept');
    assert.ok(saved.foes['1'] && saved.foes['5'], 'enemies from earlier rounds are kept');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
