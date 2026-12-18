// Dev-server cache headers (perf wave 2): a play-test re-loads ~250 modules, so repeat Play
// clicks must not re-download them all — but the editor's data files (rewritten in place by
// every save) must always be fresh. Game code under /js/ gets a short max-age + ETag
// revalidation; data files and HTML stay no-cache (ETag-revalidated, so an unchanged file
// still answers 304 while any save is seen immediately).
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { startServe } from '../support/serve-kit.mjs';

const HTTP_TIMEOUT_MS = 30000;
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
  const { srv, port, up } = await startServe({});
  assert.ok(up, 'dev server started');
  try {
    const code = await get(port, '/js/main.js');
    assert.equal(code.status, 200);
    assert.match(code.headers['cache-control'] || '', /max-age=60/, 'game code gets the short repeat-play window');
    assert.ok(code.headers.etag, 'game code carries an ETag');
    assert.ok(code.body.length > 1000, 'body served on first fetch');

    const code304 = await get(port, '/js/main.js', { 'if-none-match': code.headers.etag });
    assert.equal(code304.status, 304, 'unchanged code revalidates to 304');
    assert.equal(code304.body.length, 0);

    for (const p of ['/js/works/custom-data.js', '/js/works/room-maps.js', '/index.html']) {
      const r = await get(port, p);
      assert.equal(r.status, 200, `${p} served`);
      assert.equal(r.headers['cache-control'], 'no-cache', `${p}: never max-age (saves must be seen at once)`);
      assert.ok(r.headers.etag, `${p}: ETag revalidation`);
      const r304 = await get(port, p, { 'if-none-match': r.headers.etag });
      assert.equal(r304.status, 304, `${p}: unchanged answers 304`);
    }

    const missing = await get(port, '/js/no-such-file.js');
    assert.equal(missing.status, 404, 'missing files still 404 under the new headers');
  } finally {
    srv.kill();
  }
});
