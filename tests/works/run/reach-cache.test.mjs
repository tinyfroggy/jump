// The reach capture cache (tools/works/reach-capture.mjs): the jump arcs the reachability
// analyzer, the route bots and the editor's way-back / share checks plan with are captured once
// per version of the game's code and reused. Reusing them is only safe if the cache key holds
// everything the capture depends on, so this file proves the two things the key relies on:
//   - editor work (rooms, drawings, a redrawn hero, blocks, foes, scenery) never changes the
//     capture, which is why js/works/custom-data.js and js/works/room-maps.js are left out;
//   - a change to the movement code, or to the simulation driver the capture plays through,
//     does change the key.
// tests/works/run/routes-seed.test.mjs proves a cached capture equals a fresh one (all moves);
// this file does the same for the sword-only set the editor checks use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECTS, CW, CH } from '../../../js/works/world/layout.js';
import { CUSTOM, customRoomIds } from '../../../js/works/custom/custom.js';
import { captureAll, sourceFiles, sourceHash } from '../../../tools/works/reach-capture.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

// A scratch copy of the game whose files this test may change.
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-reach-cache-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
  for (const part of ['js', 'tools']) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
  cpSync(join(ROOT, 'tests/support'), join(dir, 'tests/support'), { recursive: true });
  cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
  return dir;
}

// In a fresh process at `dir`: the sword-only capture (never from a cache: a new empty folder
// each time) as one fingerprint, and the cache key. Editor data is read once when the game's
// modules load, so a different world needs its own process.
function captureIn(dir) {
  const cache = mkdtempSync(join(tmpdir(), 'jump-reach-cold-'));
  try {
    const script = `
      const { createHash } = await import('node:crypto');
      const m = await import(${JSON.stringify(join(dir, 'tools/works/reach-capture.mjs'))});
      const trajs = m.captureAll({ swordOnly: true, cacheDir: ${JSON.stringify(cache)} });
      const h = createHash('sha1');
      for (const t of trajs) h.update(JSON.stringify({ ...t, xs: Array.from(t.xs), ys: Array.from(t.ys) }));
      console.log(JSON.stringify({ n: trajs.length, print: h.digest('hex'), key: m.sourceHash() }));`;
    return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: dir, encoding: 'utf8', timeout: 120000 }));
  } finally { rmSync(cache, { recursive: true, force: true }); }
}

test('reach cache: editor work never changes the captured jump arcs, so it stays out of the key', t => {
  const empty = scratch(t);
  writeFileSync(join(empty, 'js/works/custom-data.js'), 'export default {};\n');

  // As much editor work as the editors can make: a new room on a free map cell, the hero
  // redrawn in every pose at an odd size, a drawn block on solid rock, a custom foe, scenery.
  const full = scratch(t);
  const taken = new Set([...Object.keys(RECTS), ...customRoomIds()]);
  const id = Array.from({ length: 91 }, (_, i) => `A${i + 9}`).find(r => !taken.has(r));
  const map = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) =>
    (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')).join(''));
  const big = { palette: { '.': null, a: '#ffca42', b: '#171931' }, frames: [Array.from({ length: 30 }, (_, r) => (r % 2 ? 'ab' : 'ba').repeat(10))], fps: 6 };
  const data = JSON.parse(JSON.stringify(CUSTOM)); // the repository's own editor work, plus the probes below
  data.rooms = { ...data.rooms, [id]: { name: 'Cache probe', rects: [[30, 30, 1, 1]], map, params: {} } };
  data.sprites = { ...data.sprites, cache_probe_big: big, cache_probe_block: { palette: { '.': null, a: '#88fffa' }, frames: [Array(16).fill('a'.repeat(16))], fps: 1 } };
  data.reskins = { ...data.reskins, ...Object.fromEntries(['player_idle', 'player_run', 'player_jump', 'player_fall', 'player_wall', 'player_dash'].map(k => [k, 'cache_probe_big'])) };
  data.blocks = { ...data.blocks, cache_probe_rock: { art: 'cache_probe_block', base: '#' } };
  data.foes = { ...data.foes, 9: { name: 'Cache Probe', base: 'charger', hp: 20, size: 4 } };
  data.scenery = { ...data.scenery, [id]: { items: [{ art: 'cache_probe_big', layer: 'front', x: 40, y: 40 }] } };
  writeFileSync(join(full, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  // Rebuild the scratch copy's maps from that data, as an editor save does.
  execFileSync(process.execPath, ['tools/works/author-works.mjs'], { cwd: full, encoding: 'utf8', timeout: 120000 });
  assert.match(readFileSync(join(full, 'js/works/room-maps.js'), 'utf8'), new RegExp(`\\b${id}\\b`), 'the probe room was built into the maps');

  const shipped = captureIn(ROOT), none = captureIn(empty), lots = captureIn(full);
  assert.ok(shipped.n > 100, `a real capture (${shipped.n} arcs)`);
  assert.deepEqual(none, shipped, 'no editor work: the same arcs and the same key');
  assert.deepEqual(lots, shipped, 'a full editor world (new room, redrawn hero, block, foe, scenery): the same arcs and the same key');
});

test('reach cache: the key covers movement code and the simulation driver, not the editor data', t => {
  const files = sourceFiles();
  for (const f of ['js/core/math.js', 'js/config.js', 'js/tuning.js', 'js/game.js', 'tools/works/headless.mjs', 'tests/support/harness.mjs', 'tools/works/reach-capture.mjs']) {
    assert.ok(files.includes(f), `the key covers ${f}`);
  }
  for (const f of ['js/works/custom-data.js', 'js/works/room-maps.js']) assert.ok(!files.includes(f), `the key leaves out ${f}`);

  const dir = scratch(t);
  const key = () => execFileSync(process.execPath, ['--input-type=module', '-e',
    `const m = await import(${JSON.stringify(join(dir, 'tools/works/reach-capture.mjs'))}); console.log(m.sourceHash());`], { cwd: dir, encoding: 'utf8' }).trim();
  const base = key();
  assert.equal(base, sourceHash(), 'a copy of the same code has the same key');
  appendFileSync(join(dir, 'js/works/custom-data.js'), '// an editor save\n');
  assert.equal(key(), base, 'saving editor work keeps the key');
  appendFileSync(join(dir, 'tools/works/headless.mjs'), '// a change to the simulation driver\n');
  const driver = key();
  assert.notEqual(driver, base, 'a change to tools/works/headless.mjs changes the key');
  appendFileSync(join(dir, 'js/core/math.js'), '// a change to the movement maths\n');
  assert.notEqual(key(), driver, 'a change to js/core/math.js changes the key');
});

test('reach cache: the sword-only set is cached on its own, a hit equals a capture, a bad folder only costs time', t => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-reach-sword-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
  const logs = [];
  const cold = captureAll({ swordOnly: true, cacheDir: dir, log: m => logs.push(m) });
  assert.ok(existsSync(join(dir, 'reach-trajectories-sword.json')), 'the sword-only set has its own file');
  assert.ok(!existsSync(join(dir, 'reach-trajectories.json')), 'and does not take the full set\'s place');
  assert.match(logs.join('\n'), /captured/);
  const warm = captureAll({ swordOnly: true, cacheDir: dir, log: m => logs.push(m) });
  assert.match(logs.at(-1), /cache hit/, 'the second call reads the cache');
  const key = a => JSON.stringify({ ...a, xs: Array.from(a.xs), ys: Array.from(a.ys) });
  assert.equal(warm.length, cold.length);
  for (let i = 0; i < cold.length; i++) assert.equal(key(warm[i]), key(cold[i]), `arc ${i} (${cold[i].name || ''})`);
  assert.ok(cold.every(a => a.xs instanceof Float32Array && a.ys instanceof Float32Array), 'typed like a fresh capture');

  // A cache of another version of the code is never used: it is captured again and replaced.
  const file = join(dir, 'reach-trajectories-sword.json');
  const stale = JSON.parse(readFileSync(file, 'utf8'));
  stale.hash = 'not-this-code';
  stale.trajs = stale.trajs.slice(0, 1);
  writeFileSync(file, JSON.stringify(stale));
  const again = captureAll({ swordOnly: true, cacheDir: dir, log: m => logs.push(m) });
  assert.match(logs.at(-1), /captured/, 'a stale cache is captured again');
  assert.equal(again.length, cold.length);
  writeFileSync(file, '{ half a file');
  assert.equal(captureAll({ swordOnly: true, cacheDir: dir }).length, cold.length, 'a broken cache file is captured again');

  // A folder that cannot be made (a file is in the way): the capture still comes back, unchanged.
  const blocked = join(dir, 'a-file');
  writeFileSync(blocked, 'x');
  const out = captureAll({ swordOnly: true, cacheDir: join(blocked, 'cache'), log: m => logs.push(m) });
  assert.match(logs.at(-1), /cache not written/);
  assert.equal(out.length, cold.length);
});

test('reach cache: JUMP_REACH_CACHE picks the folder, and npm run check points it inside its clean copy', t => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-reach-env-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
  execFileSync(process.execPath, ['--input-type=module', '-e',
    `const m = await import(${JSON.stringify(join(ROOT, 'tools/works/reach-capture.mjs'))}); m.captureAll({ swordOnly: true });`],
    { cwd: ROOT, encoding: 'utf8', env: { ...process.env, JUMP_REACH_CACHE: dir } });
  assert.ok(existsSync(join(dir, 'reach-trajectories-sword.json')), 'the capture went to JUMP_REACH_CACHE');

  const check = readFileSync(join(ROOT, 'tools/check.mjs'), 'utf8');
  assert.match(check, /CHILD_ENV\.JUMP_REACH_CACHE = join\(dir, 'dist', 'works'\);/, 'check gives its steps one cache inside its temporary copy');
  assert.match(check, /env: CHILD_ENV/, 'and every step gets that environment');
});
