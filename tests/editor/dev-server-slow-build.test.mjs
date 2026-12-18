// A save runs the map builder, which the dev server stops after a time limit. On a busy computer
// that limit was reached, and the editor got a refusal with no reason in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameSandbox, startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HTTP_TIMEOUT_MS = 180000;
const LIMIT = /const AUTHOR_TIMEOUT_MS = (\d+);/;

const httpReq = (port, path, body = null) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {} },
    r => { let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t })); });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body || undefined);
});

test('a save whose map builder never finishes is refused with a plain reason, and nothing is written', { timeout: 300000 }, async () => {
  const source = readFileSync(join(ROOT, 'tools/serve.mjs'), 'utf8');
  assert.ok(Number(LIMIT.exec(source)?.[1]) >= 150000, 'the limit leaves a busy computer time to build the maps');
  const dir = gameSandbox();
  let srv = null;
  try {
    // The same server with a short limit, and a map builder that hangs.
    writeFileSync(join(dir, 'tools/serve.mjs'), source.replace(LIMIT, 'const AUTHOR_TIMEOUT_MS = 500;'));
    writeFileSync(join(dir, 'tools/works/author-works.mjs'), 'setInterval(() => {}, 1000);\n');
    const dataFile = join(dir, 'js/works/custom-data.js'), mapsFile = join(dir, 'js/works/room-maps.js');
    const before = [readFileSync(dataFile, 'utf8'), readFileSync(mapsFile, 'utf8')];
    const data = JSON.parse(before[0].slice(before[0].indexOf('{', before[0].indexOf('export default')), before[0].lastIndexOf('}') + 1));
    const started = await startServe({ cwd: dir });
    srv = started.srv;
    assert.ok(started.up, `server starts:\n${started.log()}`);
    const r = await httpReq(started.port, '/__dev/custom', JSON.stringify({ data, check: false }));
    const answer = JSON.parse(r.body);
    assert.equal(r.status, 422, r.body.slice(0, 400));
    assert.equal(answer.saved, false);
    assert.match(answer.errors.join('\n'), /map builder was stopped after 0\.5 s without finishing.*Nothing was saved/);
    assert.deepEqual([readFileSync(dataFile, 'utf8'), readFileSync(mapsFile, 'utf8')], before, 'nothing was written');
    assert.equal((await httpReq(started.port, '/__dev/ping')).status, 200, 'the server is still there');
  } finally {
    srv?.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
