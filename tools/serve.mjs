import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rename, copyFile, readdir, stat, unlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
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

const ROOT_PREFIX = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
// Throws URIError on malformed percent-encoding (the request handler answers 400); returns
// null for paths outside ROOT and for dot-paths (.git/…, .agents/…), which are never served.
function resolvePath(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  const file = normalize(join(ROOT, pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  if (!file.startsWith(ROOT_PREFIX)) return null;
  if (file.slice(ROOT_PREFIX.length).split(sep).some(s => s.startsWith('.'))) return null;
  return file;
}
// An error safe to show in the browser: no absolute path of this copy, no stack frames.
function cleanLines(text) {
  const out = []; let skip = 0;
  for (const l of String(text).split('\n')) {
    if (skip > 0) { skip--; continue; } // the source line and caret under a file:// location line
    if (l.includes(ROOT_PREFIX) || /^file:\/\//.test(l)) { skip = 2; continue; }
    if (/^\s+(at\s|\^+)/.test(l)) continue;
    const c = l.split(ROOT_PREFIX).join('').split(ROOT).join('').split(WORK || '\0').join('');
    if (c.trim() && !/^\d+ errors$/.test(c) && !/^Node\.js v/.test(c)) out.push(c);
  }
  return out;
}
const publicError = e => cleanLines((e && e.message) || String(e)).join('\n') || 'internal error';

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
const dataFile = d => `${HEAD}export default ${JSON.stringify(d, null, 1)};\n`;
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));

// --- your work outside this copy (JUMP_WORK) ------------------------------------------------------
// With JUMP_WORK=<folder> (START-EDITOR.bat in a shared build sets it), what you make in the editors
// is also kept in <folder>/my-work.json, as the difference from the data this copy came with: your new
// and changed things, and the names of shipped things you removed. A newer copy of the game started
// with the same JUMP_WORK takes your work back in on start, on top of its own data. Older my-work.json
// files are kept in <folder>/backups (one every 10 minutes at most, the newest 30).
const WORK = process.env.JUMP_WORK ? resolve(process.env.JUMP_WORK) : null;
const WORK_FILE = WORK && join(WORK, 'my-work.json');
const SHIPPED_FILE = join(ROOT, 'js/works/custom-data.shipped.json');
const MAPS = ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
let SHIPPED = null; // this copy's own data, before your work was added
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function workOf(data, base) {
  const out = { version: 1, doors: [], removed: {} };
  for (const k of MAPS) {
    out[k] = {};
    for (const [id, v] of Object.entries(data[k] || {})) if (!same(v, (base[k] || {})[id])) out[k][id] = v;
    const gone = Object.keys(base[k] || {}).filter(id => !(id in (data[k] || {})));
    if (gone.length) out.removed[k] = gone;
  }
  const had = new Set((base.doors || []).map(d => JSON.stringify(d))), now = new Set((data.doors || []).map(d => JSON.stringify(d)));
  out.doors = (data.doors || []).filter(d => !had.has(JSON.stringify(d)));
  const goneDoors = (base.doors || []).filter(d => !now.has(JSON.stringify(d)));
  if (goneDoors.length) out.removed.doors = goneDoors;
  return out;
}
function withWork(base, work) {
  const out = JSON.parse(JSON.stringify(base));
  for (const k of MAPS) {
    out[k] = { ...(out[k] || {}), ...(work[k] || {}) };
    for (const id of (work.removed || {})[k] || []) if (!(work[k] || {})[id]) delete out[k][id];
  }
  const gone = new Set(((work.removed || {}).doors || []).map(d => JSON.stringify(d)));
  const doors = (out.doors || []).filter(d => !gone.has(JSON.stringify(d)));
  for (const d of work.doors || []) if (!doors.some(e => same(e, d))) doors.push(d);
  out.doors = doors;
  return out;
}
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
async function backup(tag = '') {
  const dir = join(WORK, 'backups');
  await mkdir(dir, { recursive: true });
  const old = (await readdir(dir)).filter(n => /^my-work-\d{8}-\d{6}\.json$/.test(n)).sort(); // the -did-not-fit / -unread ones are never removed
  if (!tag && old.length) { const last = await stat(join(dir, old[old.length - 1])); if (Date.now() - last.mtimeMs < 10 * 60e3) return; }
  try { await copyFile(WORK_FILE, join(dir, `my-work-${stamp()}${tag}.json`)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  for (const n of old.slice(0, Math.max(0, old.length + 1 - 30))) await unlink(join(dir, n)).catch(() => {});
}
async function keepWork(data) {
  await mkdir(WORK, { recursive: true });
  await backup();
  const tmp = `${WORK_FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(workOf(data, SHIPPED), null, 1));
  await rename(tmp, WORK_FILE);
}
async function loadWork() {
  // This copy's own data: custom-data.shipped.json (written by tools/pack-windows.mjs, replaced with
  // each new copy), else the data file as it is on the first start with JUMP_WORK.
  try { SHIPPED = JSON.parse(await readFile(SHIPPED_FILE, 'utf8')); }
  catch { SHIPPED = parseData(await readFile(CUSTOM_FILE, 'utf8')); await writeFile(SHIPPED_FILE, JSON.stringify(SHIPPED, null, 1)); }
  const here = parseData(await readFile(CUSTOM_FILE, 'utf8'));
  let work;
  try { work = JSON.parse(await readFile(WORK_FILE, 'utf8')); } catch (e) {
    if (e.code !== 'ENOENT') { console.error(`${WORK_FILE} could not be read (${e.message}): a copy is kept in backups.`); await backup('-unread'); }
    // No work file (yet): what this copy already holds beyond its own data becomes your work.
    if (!same(here, SHIPPED)) await keepWork(here);
    return console.log(`Your editor work is kept in ${WORK_FILE}`);
  }
  await writeFile(CUSTOM_FILE, dataFile(withWork(SHIPPED, work)));
  const r = await author([]);
  if (r.ok) return console.log(`Your editor work is back in (from ${WORK_FILE}).`);
  // It does not fit this version (a room now overlaps, say): keep it safe and start from this copy's data.
  await writeFile(CUSTOM_FILE, dataFile(SHIPPED));
  await author([]);
  await backup('-did-not-fit');
  console.error(`Your editor work does not fit this version of the game, so the editors start from its own data.\n${r.errors.join('\n')}\nYour work is kept in ${join(WORK, 'backups')} (the file ending in -did-not-fit): send it to the game's developer.`);
}

const loopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const sameOrigin = req => !req.headers.origin || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.origin) && req.headers.origin.endsWith(`:${PORT}`);
const json = (res, code, body) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
const author = args => new Promise(done => execFile(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: ROOT, timeout: 60000 },
  (err, stdout, stderr) => done({ ok: !err, out: String(stdout), errors: cleanLines(stderr) })));

// Reads the whole body, discarding (not storing) anything past the limit so an oversized
// save is drained and answered 413 JSON instead of resetting the connection (E13).
function readBody(req, limit = 8 << 20) {
  return new Promise((ok, fail) => {
    let n = 0, tooLarge = false; const parts = [];
    req.on('data', b => { n += b.length; if (n > limit) tooLarge = true; else if (!tooLarge) parts.push(b); });
    req.on('end', () => {
      if (!tooLarge) return ok(Buffer.concat(parts).toString('utf8'));
      const e = new Error('too large'); e.code = 'TOO_LARGE'; fail(e);
    });
    req.on('error', fail);
  });
}
const bodyError = e => e && e.code === 'TOO_LARGE'
  ? [413, 'request too large']
  : [400, `bad JSON: ${publicError(e)}`];

// POST /__dev/analytics { kind: 'game' | 'editor', data }: the browser's local play / editor log,
// copied into JUMP_WORK/play-data/<kind>.json (only with JUMP_WORK). A log started afresh (another
// browser, cleared data) does not overwrite the old one: that is kept as <kind>-<its start>.json.
async function playData(req, res) {
  if (!WORK) return json(res, 200, { ok: true, saved: false });
  let body;
  try { body = JSON.parse(await readBody(req, 32 << 20)); } catch (e) { const [c, m] = bodyError(e); return json(res, c, { ok: false, errors: [m] }); }
  const kind = body && body.kind, data = body && body.data;
  if (!['game', 'editor'].includes(kind) || !data || typeof data !== 'object' || !Array.isArray(data.events))
    return json(res, 400, { ok: false, errors: ['kind must be game or editor, data an exported log'] });
  try {
    const dir = join(WORK, 'play-data'), file = join(dir, `${kind}.json`);
    await mkdir(dir, { recursive: true });
    let had = null;
    try { had = JSON.parse(await readFile(file, 'utf8')); } catch { /* none yet */ }
    if (had && had.created && had.created !== data.created) {
      const tag = String(had.created).replace(/[^0-9]/g, '').slice(0, 14) || stamp();
      await rename(file, join(dir, `${kind}-${tag}.json`));
    }
    const tmp = `${file}.${process.pid}-${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify(data));
    await rename(tmp, file);
    json(res, 200, { ok: true, saved: true });
  } catch (e) { json(res, 500, { ok: false, errors: [publicError(e)] }); }
}

// Every section present must have its promised type (E5): maps are plain objects, doors a
// list, version a number. A wrong-typed section ({"rooms":[]}) must never be written, where
// it would silently reset the other sections to their empty defaults.
const SECTION_TYPES = { version: 'number', rooms: 'object', overrides: 'object', doors: 'array', foes: 'object', sprites: 'object', scenery: 'object', blocks: 'object', reskins: 'object' };
function customDataError(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return `data must be an object with only: ${CUSTOM_KEYS.join(', ')}`;
  for (const k of Object.keys(data)) if (!CUSTOM_KEYS.includes(k)) return `data must be an object with only: ${CUSTOM_KEYS.join(', ')}`;
  for (const [k, t] of Object.entries(SECTION_TYPES)) {
    if (!(k in data)) continue;
    const v = data[k];
    if (t === 'number' && !(typeof v === 'number' && Number.isFinite(v))) return `data.${k} must be a number`;
    if (t === 'array' && !Array.isArray(v)) return `data.${k} must be a list`;
    if (t === 'object' && (!v || typeof v !== 'object' || Array.isArray(v))) return `data.${k} must be an object`;
  }
  return null;
}

async function devApi(req, res) {
  if (!loopback(req) || !sameOrigin(req)) return json(res, 403, { ok: false, errors: ['loopback and same origin only'] });
  if (req.url === '/__dev/ping') return json(res, 200, { ok: true, editor: 1, work: !!WORK });
  if (req.url === '/__dev/analytics' && req.method === 'POST') return playData(req, res);
  if (req.url !== '/__dev/custom' || req.method !== 'POST') return json(res, 404, { ok: false, errors: ['unknown'] });
  if (!/application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { ok: false, errors: ['send JSON'] });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { const [c, m] = bodyError(e); return json(res, c, { ok: false, errors: [m] }); }
  const data = body && body.data;
  const shapeError = customDataError(data);
  if (shapeError) return json(res, 400, { ok: false, errors: [shapeError] });
  const run = busy.then(async () => {
    const before = await readFile(CUSTOM_FILE, 'utf8');
    const full = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {}, ...data };
    await writeFile(CUSTOM_FILE, dataFile(full));
    const r = await author(body.check ? ['--check'] : []);
    if (body.check || !r.ok) await writeFile(CUSTOM_FILE, before);
    else if (WORK) await keepWork(full).catch(e => console.error(`Could not write ${WORK_FILE}: ${e.message}`));
    return r;
  });
  busy = run.catch(() => {});
  try { const r = await run; json(res, r.ok ? 200 : 422, { ok: r.ok, saved: r.ok && !body.check, out: r.out, errors: r.errors }); }
  catch (e) { json(res, 500, { ok: false, errors: [publicError(e)] }); }
}

// The editors moved into one folder each and into the Studio (editor/index.html): old bookmarks
// and links still land in the right place (the browser keeps the #room=A4 part).
const OLD_EDITOR_PAGES = {
  '/editor/rooms.html': '/editor/rooms/', '/editor/sprites.html': '/editor/art/', '/editor/enemies.html': '/editor/enemies/',
  '/editor/bosses.html': '/editor/bosses/', '/editor/texts.html': '/editor/texts/', '/editor/progress.html': '/editor/progress/',
  '/editor/analytics.html': '/editor/play-data/', '/editor/index.html': '/editor/',
};

// No request handler error may kill the process (E1): a malformed URL is a 400, anything
// unexpected is a 500, and the server keeps serving.
const server = createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/__dev/')) return await devApi(req, res);
    const moved = OLD_EDITOR_PAGES[new URL(req.url, 'http://localhost').pathname];
    if (moved) { res.writeHead(301, { Location: moved + new URL(req.url, 'http://localhost').search }).end(); return; }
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
  } catch (e) {
    if (e instanceof URIError) { if (!res.headersSent) res.writeHead(400).end('Bad request'); return; }
    console.error(e);
    if (!res.headersSent) res.writeHead(500).end('Internal error');
    else if (!res.writableEnded) res.end();
  }
});

if (WORK) await loadWork();
server.listen(PORT, HOST, () => console.log(`Jump running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
