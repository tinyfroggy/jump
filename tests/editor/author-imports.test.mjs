// V5-persistence-3: the map builder writes js/works/room-maps.js, so it must not import it (or
// js/works/rooms.js, which does): a half-written or conflicted file could then never be rebuilt
// by saving again or by the repair at server start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameSandbox, startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const AUTHOR = 'tools/works/author-works.mjs';
const MAPS = 'js/works/room-maps.js';
const HTTP_TIMEOUT_MS = 180000; // finite and load-tolerant (R-ART-10): a save validates in a sandbox copy
const http = (url, body) => new Promise((res, rej) => {
  const q = request(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' } } : {}, r => {
    let t = ''; r.setEncoding('utf8'); r.on('data', d => { t += d; }); r.on('end', () => res(t));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${url}`)));
  q.on('error', rej);
  q.end(body && JSON.stringify(body));
});

// Every module the author loads: static imports, re-exports and import('literal').
function importGraph(entry) {
  const seen = new Set();
  const visit = file => {
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    const code = readFileSync(file, 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g)) visit(resolve(dirname(file), m[1]));
  };
  visit(join(ROOT, entry));
  return [...seen].map(f => relative(ROOT, f).replaceAll('\\', '/'));
}

test('the map builder never imports the map file it writes', () => {
  const loaded = importGraph(AUTHOR);
  assert.ok(loaded.includes('tools/works/custom-apply.mjs') && loaded.includes('js/works/custom/custom.js'), 'the walk follows imports');
  for (const file of [MAPS, 'js/works/rooms.js']) assert.ok(!loaded.includes(file), `${file} is reached from ${AUTHOR}`);
});

const BROKEN = {
  empty: () => '',
  'half written': good => good.slice(0, good.length >> 1),
  'left with conflict markers': good => `<<<<<<< HEAD\n${good}=======\n${good}>>>>>>> theirs\n`,
  'missing all but the maps': good => good.slice(0, good.indexOf('export const DOORS')),
};

test('a broken map file is rebuilt by the map builder', () => {
  const dir = gameSandbox('jump-broken-maps-');
  const maps = join(dir, MAPS);
  const build = () => spawnSync(process.execPath, [AUTHOR], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  try {
    assert.equal(build().status, 0);
    const good = readFileSync(maps, 'utf8');
    for (const [what, damage] of Object.entries(BROKEN)) {
      writeFileSync(maps, damage(good));
      const r = build();
      assert.equal(r.status, 0, `${what}: ${r.stderr}`);
      assert.equal(readFileSync(maps, 'utf8'), good, `${what}: rebuilt`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a broken map file is repaired at server start and by the next save', async () => {
  const dir = gameSandbox('jump-broken-maps-serve-');
  const maps = join(dir, MAPS);
  const good = readFileSync(maps, 'utf8');
  const half = BROKEN['half written'](good);
  const whole = () => /export const DOOR_GEOM/.test(readFileSync(maps, 'utf8'));
  let srv = null;
  try {
    writeFileSync(maps, half);
    const started = await startServe({ cwd: dir, env: { JUMP_WORK: '' } });
    srv = started.srv;
    assert.ok(started.up, `server starts: ${started.log()}`);
    assert.ok(whole(), `repaired at start: ${started.log()}`);
    const url = `http://127.0.0.1:${started.port}`;
    const served = await http(`${url}/js/works/custom-data.js`);
    const data = JSON.parse(served.slice(served.indexOf('{', served.indexOf('export default')), served.lastIndexOf('}') + 1));
    writeFileSync(maps, half);
    const saved = JSON.parse(await http(`${url}/__dev/custom`, { data, check: false }));
    assert.equal(saved.saved, true, (saved.errors || []).join(' | '));
    assert.ok(whole(), 'repaired by saving');
  } finally {
    if (srv) srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
