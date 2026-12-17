// The dev server validates every editor save in a validation sandbox (a copy of js/ + tools/)
// that it now keeps for the whole server run instead of copying on each save (R-ART-obs6 /
// R-DEVX-24). That copy must follow the code: a contributor may switch branch, pull, or add a
// room or enemy while the server keeps running, and a save checked against the old code would
// write room maps built by the old code. This runs a real server in a throwaway copy, changes
// the map author tool between two saves, and checks the second save ran the changed tool.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const HTTP_TIMEOUT_MS = 60000; // finite and load-tolerant (R-ART-10 guard)
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => { t += d; }); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});

test('dev server: a code change while the server runs is used by the next save (fresh validation sandbox)', { timeout: 300000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-serve-fresh-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared'), join(dir, 'editor/shared'), { recursive: true });
  const port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const disk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  const save = async name => {
    const cur = disk();
    const base = clone({ sprites: cur.sprites });
    const sections = clone(base);
    sections.sprites[name] = { palette: { '.': null, a: '#445566' }, frames: [['aa']], fps: 6 };
    return httpReq(port, '/__dev/custom', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sections, base, check: false }),
    });
  };
  const author = join(dir, 'tools/works/author-works.mjs');
  const original = readFileSync(author, 'utf8');
  try {
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'server starts');

    const first = await save('fresh_one');
    assert.equal(first.status, 200, `first save succeeds: ${first.body.slice(0, 300)}`);

    // The map author tool changes while the server runs (as a branch switch or pull would).
    writeFileSync(author, `throw new Error('planted: map author changed while the server runs');\n${original}`);
    const second = await save('fresh_two');
    assert.equal(second.status, 422, `the save runs the changed tool, not the copy from the first save: ${second.body.slice(0, 300)}`);
    assert.match(second.body, /planted: map author changed while the server runs/);
    assert.equal(disk().sprites.fresh_two, undefined, 'a save refused by the current tool writes nothing');

    // Put the tool back: the next save copies the code again and succeeds.
    writeFileSync(author, original);
    const third = await save('fresh_three');
    assert.equal(third.status, 200, `save after the code is restored succeeds: ${third.body.slice(0, 300)}`);
    assert.ok(disk().sprites.fresh_three, 'the third drawing is saved');
    assert.ok(disk().sprites.fresh_one, 'the first drawing is still saved');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
