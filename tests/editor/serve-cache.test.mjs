// Dev-server cache headers (perf waves 2+3): a play-test re-loads ~250 modules, so repeat Play
// clicks must not re-download them all — but the editor's data files (rewritten in place by
// every save) must always be fresh. Game code under /js/ gets a short max-age + ETag
// revalidation; data files and HTML stay no-cache (ETag-revalidated, so an unchanged file
// still answers 304 while any save is seen immediately). Wave 3 (V4-BG-perf-1): a 304 must
// carry the SAME Cache-Control as the 200 for that path — per RFC 9111 §4.3.4 the cache
// replaces its stored headers with the 304's, so a hard-coded no-cache on 304 silently
// demoted /js/ code to revalidate-always after the first post-expiry revalidation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, symlinkSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { gameSandbox, startServe } from '../support/serve-kit.mjs';

const HTTP_TIMEOUT_MS = 180000;
const get = (port, path, headers = {}) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path, headers, timeout: HTTP_TIMEOUT_MS }, r => {
    const chunks = [];
    r.on('data', c => chunks.push(c));
    r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(chunks) }));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end();
});

test('serve: /js code is briefly cacheable with ETag revalidation; editor data files and HTML are not', async () => {
  const dir = gameSandbox();
  const { srv, port, up } = await startServe({ cwd: dir });
  try {
    assert.ok(up, 'dev server started');
    const code = await get(port, '/js/main.js');
    assert.equal(code.status, 200);
    assert.match(code.headers['cache-control'] || '', /max-age=60/, 'game code gets the short repeat-play window');
    assert.ok(code.headers.etag, 'game code carries an ETag');
    assert.ok(code.body.length > 1000, 'body served on first fetch');

    const code304 = await get(port, '/js/main.js', { 'if-none-match': code.headers.etag });
    assert.equal(code304.status, 304, 'unchanged code revalidates to 304');
    assert.equal(code304.body.length, 0);
    // V4-BG-perf-1: the 304 renews the cache entry — its headers must match the 200's exactly,
    // or the stored max-age window is replaced by no-cache after the first revalidation.
    assert.equal(code304.headers['cache-control'], code.headers['cache-control'], '304 carries the 200 Cache-Control (max-age renews)');
    assert.equal(code304.headers.etag, code.headers.etag, '304 carries the same ETag');

    for (const p of ['/js/works/custom-data.js', '/js/works/room-maps.js', '/index.html']) {
      const r = await get(port, p);
      assert.equal(r.status, 200, `${p} served`);
      assert.equal(r.headers['cache-control'], 'no-cache', `${p}: never max-age (saves must be seen at once)`);
      assert.ok(r.headers.etag, `${p}: ETag revalidation`);
      const r304 = await get(port, p, { 'if-none-match': r.headers.etag });
      assert.equal(r304.status, 304, `${p}: unchanged answers 304`);
      assert.equal(r304.headers['cache-control'], r.headers['cache-control'], `${p}: 304 Cache-Control matches its 200 (still never cached)`);
      assert.equal(r304.headers.etag, r.headers.etag, `${p}: 304 carries the same ETag`);
    }

    const missing = await get(port, '/js/no-such-file.js');
    assert.equal(missing.status, 404, 'missing files still 404 under the new headers');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

// V9-BG-1: the cache policy must follow the file actually served, not the spelling in the URL.
// A symlink inside the tree that aliases an editor data file (e.g. /js/works/alias-data.js ->
// custom-data.js) must still answer no-cache — never the /js/ code window — on its 200 and its
// 304, because saves rewrite the real file in place and a play-test must see them at once. A
// symlink aliasing ordinary code keeps the code policy (DEC-2 unchanged).
test('serve: a symlink alias of editor data is no-cache whatever its name (V9-BG-1)', async () => {
  const dir = gameSandbox();
  symlinkSync('custom-data.js', join(dir, 'js/works/alias-data.js'));
  symlinkSync('room-maps.js', join(dir, 'js/works/alias-maps.js'));
  symlinkSync('main.js', join(dir, 'js/alias-main.js'));
  const { srv, port, up } = await startServe({ cwd: dir });
  try {
    assert.ok(up, 'dev server started');
    for (const p of ['/js/works/alias-data.js', '/js/works/alias-maps.js']) {
      const r = await get(port, p);
      assert.equal(r.status, 200, `${p} served through its alias`);
      assert.equal(r.headers['cache-control'], 'no-cache', `${p}: an alias of editor data is never max-age`);
      assert.ok(r.headers.etag, `${p}: ETag revalidation`);
      const r304 = await get(port, p, { 'if-none-match': r.headers.etag });
      assert.equal(r304.status, 304, `${p}: unchanged answers 304`);
      assert.equal(r304.headers['cache-control'], 'no-cache', `${p}: the 304 must not renew a cache window`);
    }
    const codeAlias = await get(port, '/js/alias-main.js');
    assert.equal(codeAlias.status, 200, 'code alias served');
    assert.match(codeAlias.headers['cache-control'] || '', /max-age=60/, 'a code alias keeps the DEC-2 code window');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
