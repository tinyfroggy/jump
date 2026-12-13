import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

function resolvePath(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  const file = normalize(join(ROOT, pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  return file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) ? file : null;
}

// --- developer editors (editor/) -----------------------------------------------------------------
// POST /__dev/custom { data, check }: writes js/works/custom-data.js and runs the map author tool
// (tools/works/author-works.mjs, which validates and regenerates js/works/room-maps.js). With
// `check`, or when the author tool fails, the previous data is put back. Loopback only, same origin
// only (a web page elsewhere cannot write here), one request at a time.
const CUSTOM_FILE = join(ROOT, 'js/works/custom-data.js');
const CUSTOM_KEYS = ['version', 'rooms', 'overrides', 'doors', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
const HEAD = '// The developer editors\' data (editor/). Written by the dev server (tools/serve.mjs, POST /__dev/custom)\n' +
  '// as plain JSON after `export default`; edit with the editors, not by hand. Empty = the shipped game.\n';
let busy = Promise.resolve();

const loopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const sameOrigin = req => !req.headers.origin || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.origin) && req.headers.origin.endsWith(`:${PORT}`);
const json = (res, code, body) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
const author = args => new Promise(done => execFile(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: ROOT, timeout: 60000 },
  (err, stdout, stderr) => done({ ok: !err, out: String(stdout), errors: String(stderr).split('\n').filter(l => l && !/^\d+ errors$/.test(l)) })));

function readBody(req, limit = 8 << 20) {
  return new Promise((ok, fail) => {
    let n = 0; const parts = [];
    req.on('data', b => { n += b.length; if (n > limit) { fail(new Error('too large')); req.destroy(); } else parts.push(b); });
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8')));
    req.on('error', fail);
  });
}

async function devApi(req, res) {
  if (!loopback(req) || !sameOrigin(req)) return json(res, 403, { ok: false, errors: ['loopback and same origin only'] });
  if (req.url === '/__dev/ping') return json(res, 200, { ok: true, editor: 1 });
  if (req.url !== '/__dev/custom' || req.method !== 'POST') return json(res, 404, { ok: false, errors: ['unknown'] });
  if (!/application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { ok: false, errors: ['send JSON'] });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { return json(res, 400, { ok: false, errors: [`bad JSON: ${e.message}`] }); }
  const data = body && body.data;
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(k => !CUSTOM_KEYS.includes(k)))
    return json(res, 400, { ok: false, errors: [`data must be an object with only: ${CUSTOM_KEYS.join(', ')}`] });
  const run = busy.then(async () => {
    const before = await readFile(CUSTOM_FILE, 'utf8');
    await writeFile(CUSTOM_FILE, `${HEAD}export default ${JSON.stringify({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {}, ...data }, null, 1)};\n`);
    const r = await author(body.check ? ['--check'] : []);
    if (body.check || !r.ok) await writeFile(CUSTOM_FILE, before);
    return r;
  });
  busy = run.catch(() => {});
  try { const r = await run; json(res, r.ok ? 200 : 422, { ok: r.ok, saved: r.ok && !body.check, out: r.out, errors: r.errors }); }
  catch (e) { json(res, 500, { ok: false, errors: [e.message] }); }
}

const server = createServer(async (req, res) => {
  if (req.url.startsWith('/__dev/')) return devApi(req, res);
  const file = resolvePath(req.url);
  if (!file) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (e) {
    // A folder without its trailing slash (/editor): send the browser to /editor/ so relative links work.
    if (e.code === 'EISDIR') {
      const u = new URL(req.url, 'http://localhost');
      res.writeHead(301, { Location: `${u.pathname}/${u.search}` }).end();
      return;
    }
    res.writeHead(404).end('Not found');
  }
});

server.listen(PORT, HOST, () => console.log(`Jump running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
