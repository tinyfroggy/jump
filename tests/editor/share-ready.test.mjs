// Share-ready (V2-BEG-12): a beginner's whole world, built only through the editor's
// data shape — a separate map (start room, a wide room, a tall room, a boss room with a
// sealed gate and a two-phase fight plan, a doorless duplicate copy), a room added to
// the main map, a drawn enemy with animation frames, a placed copy tuned per room, a
// borrowed wall, art layers, lights' scenery, a rest lamp, a goal — must pass every
// gate a shared copy runs: the map author, share validation, sorted room fields, the
// door audit, the foes plan, and the editor's own boss-gate checklist. Before this
// lane, committing that content broke 26 tests that pinned the shipped world, so a
// person with no code could not share their work (AGENTS.md: editor work is shared by
// committing custom-data.js + room-maps.js behind a green `npm run check`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { MAPS } from '../../js/works/room-maps.js';
import { customRoomIds } from '../../js/works/custom/custom.js';
import { validateShareData, shareProblems, shareRefusal, unsealedGateErrors, foeSpotErrors } from '../../editor/shared/share.js';
import { FOE_NAMES } from '../../js/works/foes/glyphs.js';
import { GAME_ENEMIES } from '../../editor/shared/game-things.js';
import { unknownRoomFields } from '../../editor/shared/room-refs.js';
import { bossGatesSealed, levelChecklist } from '../../editor/rooms/level-checklist.js';
import { loadWayBackGame, roomWayBack } from '../../editor/rooms/way-back.js';
import { auditRoom } from '../../tools/works/door-audit.mjs';
import { entrySpawn } from '../../js/works/run/run-room.js';
import { gateComponents } from '../../js/works/world/gate-seal.js';
import { startServe } from '../support/serve-kit.mjs';
import { legacyWork, LEGACY_WARNINGS } from '../support/legacy-work.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const REAL_ID = /^[ABC][0-9]{1,2}$/;
const HTTP_TIMEOUT_MS = 180000; // R-ART-10: load-tolerant like every dev-server test (dev-server-readiness.test.mjs)

// A fetch-shaped loopback request with a finite limit (R-ART-10).
const http = (port, path, { method = 'GET', headers = {}, body } = {}) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers }, r => {
    let text = '';
    r.setEncoding('utf8');
    r.on('data', d => { text += d; });
    r.on('end', () => res({ status: r.statusCode, ok: r.statusCode < 300, text: async () => text, json: async () => JSON.parse(text) }));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});
const shippedIds = () => Object.keys(RECTS).filter(id => REAL_ID.test(id) && !customRoomIds().includes(id));

// A bordered room of w x h cells (rock shell, two-row floor) with the given tiles.
function roomMap(w, h, tiles = []) {
  const g = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) =>
    (r === 0 || c === 0 || c === w - 1 || r >= h - 2 ? '#' : '.')));
  for (const { c, r, ch } of tiles) g[r][c] = ch;
  return g.map(l => l.join(''));
}

// A 14x12 drawing with four frames (idle/move/attack/death), the Art editor's shape.
function coglingSprite() {
  const frame = variant => Array.from({ length: 12 }, (_, r) =>
    Array.from({ length: 14 }, (_, c) => {
      if (variant === 3) return (r >= 8 && r <= 9 && c >= 3 && c <= 10) || (r === 9 && (c === 4 || c === 9)) ? 'a' : '.';
      const body = r >= 2 && r <= 9 && c >= 3 && c <= 10;
      if (!body) return '.';
      if (r === 4 && (c === 5 || c === 8)) return 'b';
      if (variant === 2 && r === 6 && c >= 11 && c <= 12) return 'b';
      return 'a';
    }).join(''));
  return {
    palette: { '.': null, a: '#ffca42', b: '#171931' },
    frames: [0, 1, 2, 3].map(frame),
    fps: 6, kind: 'enemy',
    tags: { idle: [0, 0], move: [1, 1], attack: [2, 2], death: [3, 3] },
  };
}

function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-share-ready-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const exec = args => {
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 120000 });
    return { ok: r.status === 0, status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
  };
  const maps = () => import(`${pathToFileURL(join(dir, 'js/works/room-maps.js')).href}?t=${Math.random()}`);
  return { dir, exec, maps, done: () => rmSync(dir, { recursive: true, force: true }) };
}

// Six fresh room ids (none a shipped room, none already held by this copy).
function freshIds(n) {
  const taken = new Set([...Object.keys(RECTS), ...customRoomIds()]);
  const out = [];
  for (let i = 9; out.length < n && i <= 99; i++) if (!taken.has(`A${i}`)) out.push(`A${i}`);
  assert.equal(out.length, n, 'enough free room ids');
  return out;
}

// A free main-map cell touching a shipped room, with that room's id.
function mainNeighbour() {
  const cells = Object.values(RECTS).flat();
  const overlaps = ([x, y, w, h]) => cells.some(([a, b, aw, bh]) => x < a + aw && a < x + w && y < b + bh && b < y + h);
  for (const id of shippedIds()) for (const [x, y, w, h] of RECTS[id]) {
    for (const cand of [[x + w, y, 1, 1], [x, y + h, 1, 1], [x - 1, y, 1, 1], [x, y - 1, 1, 1]]) {
      if (cand[0] >= 0 && cand[1] >= 0 && !overlaps(cand)) return { id, rect: cand };
    }
  }
  throw new Error('no free cell next to a shipped room');
}

test('share-ready: a beginner world (separate map + main-map room) passes author, share, audit and foes-plan gates', async () => {
  const [sepStart, sepWide, sepTall, sepBoss, sepCopy, mainRoom] = freshIds(6);
  const neighbour = mainNeighbour();
  const W = 'beginner-map';
  // The boss gate: a shut column of G from the slab above to the floor, flush both ends.
  // It stands clear of the door tunnel the author carves at the opening's floor row
  // (six tiles in from the wall), which would otherwise cut the gate's bottom tile.
  const gateTiles = [];
  for (let r = 0; r <= 10; r++) gateTiles.push({ c: 20, r, ch: '#' });
  for (let r = 11; r <= 14; r++) gateTiles.push({ c: 20, r, ch: 'G' });
  const data = {
    ...EMPTY,
    sprites: { cogling2: coglingSprite() },
    foes: {
      2: { name: 'Cogling', base: 'crawler', hp: 3, sprite: 'cogling2', air: false, size: 1 },
      3: {
        name: 'The Cogking', base: 'charger', hp: 20, sprite: 'cogling2', air: false, size: 1,
        boss: true, tier: 'boss',
        fight: { phases: [
          { from: 1, moves: [{ move: 'shoot', n: 3, wait: 0.6 }, { move: 'charge', wait: 0.8 }, { move: 'wait', n: 1, wait: 0.4 }] },
          { from: 0.7, moves: [{ move: 'shoot', n: 3, wait: 0.6 }, { move: 'fan', n: 3, wait: 0.6 }] },
        ] },
      },
    },
    blocks: { brick: { art: 'cogling2', base: '#' } },
    rooms: {
      [sepStart]: {
        name: 'Start', rects: [[1, 1, 1, 1]], world: W, worldName: 'Beginner Map', start: true,
        map: roomMap(CW, CH, [{ c: 3, r: 14, ch: 'P' }, { c: 12, r: 14, ch: 'r' }, { c: 20, r: 14, ch: 'S' }]),
        params: { S: ['hello'] },
      },
      [sepWide]: {
        name: 'Wide Hall', rects: [[2, 1, 4, 1]], world: W,
        map: roomMap(4 * CW, CH, [
          ...Array.from({ length: 21 }, (_, i) => ({ c: 20 + i, r: 10, ch: '=' })),
          { c: 70, r: 14, ch: '2' },
        ]),
        params: {}, foeParams: { 2: [{ hp: 9 }] },
      },
      [sepTall]: {
        name: 'Tall Tower', rects: [[2, 2, 1, 3]], world: W,
        // Platforms every 3 rows, alternating sides: climbable back to the top door
        // with jumps alone (the v2 beginner's 8-row gaps were a pocket — see the
        // way-back asserts below).
        map: roomMap(CW, 3 * CH, Array.from({ length: 15 }, (_, k) => {
          const r = 5 + 3 * k, c0 = k % 2 ? 15 : 2;
          return Array.from({ length: 13 }, (_, i) => ({ c: c0 + i, r, ch: '=' }));
        }).flat()),
        params: {},
      },
      [sepBoss]: {
        name: 'Boss Room', rects: [[0, 1, 1, 1]], world: W,
        map: roomMap(CW, CH, [
          ...gateTiles,
          { c: 15, r: 4, ch: 'K' }, { c: 10, r: 14, ch: '3' }, { c: 18, r: 14, ch: 'F' },
        ]),
        params: {}, foeParams: { 3: [{}] },
      },
      // A duplicated room waiting to be placed and connected: no doors, by design.
      [sepCopy]: {
        name: 'Wide Hall copy', rects: [[3, 2, 2, 1]], world: W,
        map: roomMap(2 * CW, CH, [{ c: 10, r: 14, ch: '2' }]),
        params: {}, foeParams: { 2: [{ hp: 9 }] },
      },
      [mainRoom]: {
        name: 'Main Annex', rects: [neighbour.rect],
        map: roomMap(CW, CH, [{ c: 10, r: 14, ch: '2' }, { c: 5, r: 14, ch: 'S' }]),
        params: { S: ['annex'] },
      },
    },
    doors: [
      [sepStart, sepWide, {}],
      [sepWide, sepTall, {}],
      [sepBoss, sepStart, { off: 11, size: 4 }],
      [mainRoom, neighbour.id, {}],
    ],
    scenery: {
      [sepWide]: {
        likeWall: 'A2',
        items: [
          { art: 'cogling2', layer: 'front', x: 100, y: 40 },
          { art: 'cogling2', layer: 'back', x: 10, y: 10, depth: 0.5 },
        ],
        tiles: { '20,10': 'brick' },
      },
    },
  };

  // The data shape itself: every field sorted, share validation clean.
  assert.deepEqual(unknownRoomFields(data), [], 'no unsorted room fields');
  const shipped = shippedIds();
  assert.deepEqual(
    validateShareData(data, { shippedRooms: shipped, knownRooms: [...shipped, ...Object.keys(data.rooms)] }),
    [], 'share validation accepts the beginner world');

  // The editor warns about an unsealed gate in plain words (checklist), and accepts a sealed one.
  const unsealed = roomMap(CW, CH, [{ c: 5, r: 14, ch: 'G' }, { c: 6, r: 4, ch: 'K' }]);
  assert.equal(bossGatesSealed(unsealed), false, 'a lone gate tile is not sealed');
  const bossStep = levelChecklist({ map: unsealed, boss: 'clerk' }).find(s => s.id === 'boss-gates');
  assert.equal(bossStep.done, false, 'the checklist does not tick an unsealed gate');
  assert.match(bossStep.hint, /does not seal yet — paint rock directly past both ends/, 'the hint says the gate does not seal yet and how to seal it');

  // The way-back warning: the tall room's steps climb back to its door; the same
  // tower with the steps removed is a pocket the checklist flags plainly.
  const game = await loadWayBackGame();
  const tall = roomWayBack(game, { map: data.rooms[sepTall].map, doorways: [{ side: 'T', wall: 0, a: 13, b: 16 }] });
  assert.ok(tall.entrances > 0, 'the tall room was really checked');
  assert.equal(tall.pockets.length, 0, 'the tall room climbs back to its top door');
  const pitMap = roomMap(CW, 3 * CH, [
    ...Array.from({ length: 6 }, (_, i) => ({ c: 1 + i, r: 5, ch: '=' })),
    { c: 0, r: 5, ch: '.' },
  ]);
  // A door opening in the left wall at the ledge, then a long fall to the floor.
  const pitRows = pitMap.map(l => l.split(''));
  for (const r of [2, 3, 4, 5]) pitRows[r][0] = '.';
  const pit = roomWayBack(game, { map: pitRows.map(l => l.join('')), doorways: [{ side: 'L', wall: 0, a: 2, b: 5 }] });
  assert.ok(pit.pockets.length > 0, 'a deep fall with no climb back is a pocket');
  const wayBack = levelChecklist({ map: pitRows.map(l => l.join('')), doors: 1, wayBack: pit }).find(s => s.id === 'way-back');
  assert.equal(wayBack.done, false, 'the checklist does not tick a pocket');
  assert.equal(wayBack.warn, true, 'a pocket is a warning, not a quiet to-do');
  assert.match(wayBack.label, /^Warning: a trap with no way back out/);
  assert.match(levelChecklist({ map: pitRows.map(l => l.join('')) }).find(s => s.id === 'door').hint, /unreachable/, 'a doorless room says plainly it is unreachable');

  const fixture = sandbox(data);
  try {
    const check = fixture.exec(['tools/works/author-works.mjs', '--check']);
    assert.ok(check.ok, `author --check accepts the beginner world:\n${check.out}`);
    const built = fixture.exec(['tools/works/author-works.mjs']);
    assert.ok(built.ok, `author builds the beginner world:\n${built.out}`);
    const { MAPS, DOOR_TABLE } = await fixture.maps();

    for (const id of Object.keys(data.rooms)) assert.ok(MAPS[id], `${id} built into the maps`);
    for (const [a, b] of data.doors) {
      assert.ok((DOOR_TABLE[a] || []).some(d => d.to === b), `${a} -> ${b} door built`);
      assert.ok((DOOR_TABLE[b] || []).some(d => d.to === a), `${b} -> ${a} door built back`);
    }
    assert.equal(DOOR_TABLE[sepCopy], undefined, 'the doorless copy has no door table entry');
    assert.equal(MAPS[sepStart].join('').split('P').length - 1, 1, 'the start room keeps its one P');
    assert.ok(MAPS[sepBoss].join('').includes('F'), 'the goal is in the boss room');
    assert.ok(MAPS[sepWide].join('').includes('2'), 'the placed Cogling is in the wide room');

    // The shipped rooms are untouched by the beginner world.
    const emptySandbox = sandbox(EMPTY);
    try {
      assert.ok(emptySandbox.exec(['tools/works/author-works.mjs']).ok);
      const shippedMaps = (await emptySandbox.maps()).MAPS;
      for (const id of Object.keys(shippedMaps)) {
        if (id === neighbour.id) continue; // the annex door carves its wall
        assert.deepEqual(MAPS[id], shippedMaps[id], `${id}: shipped room unchanged`);
      }
    } finally { emptySandbox.done(); }

    // The maps derived from this world: every shipped room is in the main map, the
    // annex is too (a sound main-map room belongs there — V4-tests-1), and the
    // beginner rooms are in their own map.
    const { WORLDS: fixtureWorlds } = await import(`${pathToFileURL(join(fixture.dir, 'js/works/rooms.js')).href}?t=${Math.random()}`);
    for (const id of shipped) assert.ok(fixtureWorlds.main.rooms.includes(id), `${id}: shipped room in the main map`);
    assert.ok(fixtureWorlds.main.rooms.includes(mainRoom), 'the main-map annex is in the main map');
    for (const id of [sepStart, sepWide, sepTall, sepBoss, sepCopy]) assert.ok(fixtureWorlds[W].rooms.includes(id), `${id}: in the beginner map`);

    // The boss gate seals under the door audit (the audit gates every map now), and
    // the checklist agrees on the generated map.
    const audit = auditRoom(sepBoss, MAPS[sepBoss], DOOR_TABLE[sepBoss] || []);
    assert.ok(audit, 'the boss room has a closable door to audit');
    assert.deepEqual(audit.issues, [], `sealed gate, no bypass: ${JSON.stringify(audit.issues)}`);
    assert.equal(bossGatesSealed(MAPS[sepBoss]), true, 'the generated gate is flush wall to wall');

    // The committed foes plan stays reproducible with the beginner rooms present, and
    // the planner still plans only the shipped rooms.
    const foesCheck = fixture.exec(['tools/works/foes-plan.mjs', '--check']);
    assert.ok(foesCheck.ok, `foes plan --check passes:\n${foesCheck.out}`);
    const planned = fixture.exec(['tools/works/foes-plan.mjs']);
    assert.ok(planned.ok, `foes-plan runs:\n${planned.out}`);
    const planText = readFileSync(join(fixture.dir, 'tools/works/foes-added.mjs'), 'utf8');
    for (const id of Object.keys(data.rooms)) {
      assert.doesNotMatch(planText, new RegExp(`^  ${id}:`, 'm'), `no planned foes stamped into ${id}`);
    }
    assert.match(planText, /A3:/, 'the shipped plan is still planned');
  } finally { fixture.done(); }
});

test('share-ready wave 3: an unsealed gate saves freely (work in progress) but sharing refuses it in plain words', () => {
  // Saving/loading is never refused for a design-quality rule: a lone G tile (the v2
  // beginner's boss-room gate) passes the author gate every editor save runs, and a
  // legacy work file containing it boots fine. Sharing is the gate: share validation
  // (browser import + the merge tool) refuses it with the fix named, and the door
  // audit in `npm run check` gates every map.
  const [roomId] = freshIds(1);
  const bad = {
    ...EMPTY,
    rooms: {
      [roomId]: {
        name: 'Gate Room', rects: [[30, 30, 1, 1]],
        map: roomMap(CW, CH, [{ c: 5, r: 14, ch: 'G' }, { c: 6, r: 4, ch: 'K' }]),
        params: {},
      },
    },
  };
  const s = sandbox(bad);
  try {
    const built = s.exec(['tools/works/author-works.mjs']);
    assert.ok(built.ok, `author builds (saves) a work-in-progress unsealed gate:\n${built.out}`);
    assert.match(built.out, /warning: .*does not seal/, 'the build warns in plain words while succeeding');
    const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
    assert.equal(strict.ok, false, 'strict mode (check/share/merge) refuses the same gate');
    assert.match(strict.out, /does not seal/, 'strict refusal names the fix');
  } finally { s.done(); }
  const errs = validateShareData(bad, { shippedRooms: shippedIds(), knownRooms: [...shippedIds(), roomId] });
  assert.ok(errs.some(e => e.includes(`Room ${roomId}: a boss gate at 5,14 does not seal`)), `share validation refuses it plainly: ${errs.join(' | ')}`);
  assert.ok(errs.some(e => /paint rock directly past both ends of the gate/.test(e)), 'the refusal says how to seal it');
  // The merge tool (the non-browser sharing path) refuses the same file, writing nothing.
  const dir = mkdtempSync(join(tmpdir(), 'jump-gate-merge-'));
  try {
    const file = join(dir, 'gate-work.json');
    writeFileSync(file, JSON.stringify(bad));
    const before = readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8');
    const r = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', file, '--dry-run'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    assert.notEqual(r.status, 0, `merge refuses an unsealed gate:\n${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /does not seal/, 'the merge refusal names the gate');
    assert.equal(readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8'), before, 'nothing was written');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// LEAD-2 legacy compatibility: a work file the game accepted before the editor's quality rules
// existed (tests/support/legacy-work.mjs, checked against origin/main's author) still loads at
// server start with every entry intact. The problems print as warnings, never "does not fit".
// The same data saves in the editors, and is refused for sharing and by the strict author.
test('share-ready LEAD-2: legacy work with every quality issue boots intact, saves with warnings, is not shared', async () => {
  const dataText = readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8');
  const base = JSON.parse(dataText.slice(dataText.indexOf('{', dataText.indexOf('export default')), dataText.lastIndexOf('}') + 1));
  const { MAPS } = await import('../../js/works/room-maps.js');
  const ids = freshIds(4), [gateId, boxId, , lowerId] = ids;
  const legacy = legacyWork(base, MAPS, ids);

  const dir = mkdtempSync(join(tmpdir(), 'jump-legacy-boot-'));
  const work = mkdtempSync(join(tmpdir(), 'jump-legacy-work-'));
  let srv = null;
  try {
    for (const d of ['js', 'editor', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    cpSync(join(ROOT, 'index.html'), join(dir, 'index.html'));
    writeFileSync(join(work, 'my-work.json'), JSON.stringify(legacy));
    const started = await startServe({ cwd: dir, env: { JUMP_WORK: work } });
    srv = started.srv;
    assert.ok(started.up, `server starts${started.log && started.log() ? `: ${started.log().slice(0, 300)}` : ''}`);
    const bootLog = started.log({ lines: 500 }) || '';
    assert.match(bootLog, /Your editor work is back in/, `legacy work loads at boot: ${bootLog}`);
    assert.doesNotMatch(bootLog, /does not fit/, 'no does-not-fit rejection for quality issues');
    for (const want of LEGACY_WARNINGS) assert.match(bootLog, want, `boot prints the warning: ${want}`);
    const served = await (await http(started.port, '/js/works/custom-data.js')).text();
    const kept = JSON.parse(served.slice(served.indexOf('{', served.indexOf('export default')), served.lastIndexOf('}') + 1));
    for (const [section, value] of Object.entries(legacy)) assert.deepEqual(kept[section], value, `${section}: nothing dropped or changed`);
    const servedMaps = await (await http(started.port, '/js/works/room-maps.js')).text();
    for (const id of ids) assert.ok(servedMaps.includes(id), `legacy room ${id} is built into the served maps`);
    for (const id of [boxId, lowerId]) assert.match(bootLog, new RegExp(`${id}: rock behind door[^\\n]*tiles thick`), `${id}: the thick wall warns`);

    // Saving it from an editor succeeds, with the warnings in the answer.
    const post = body => http(started.port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const saved = await (await post({ data: kept, check: false })).json();
    assert.equal(saved.saved, true, `the save is accepted: ${(saved.errors || []).join(' | ')}`);
    for (const want of LEGACY_WARNINGS) assert.ok(saved.warnings.some(w => want.test(w)), `the save answer carries: ${want}`);

    // Sharing it is refused in the author's words, every rule, not only gates and boxed foes.
    const fetcher = (path, init) => http(started.port, path, init);
    const problems = await shareProblems(kept, { fetcher });
    for (const want of LEGACY_WARNINGS) assert.ok(problems.some(w => want.test(w)), `sharing is refused for: ${want}`);
    assert.match(shareRefusal(problems), /^Cannot share yet: .+\. \(and \d+ more: see Checks in the Room editor\) Fix that, then share again\.$/);
  } finally {
    if (srv) srv.kill();
    rmSync(dir, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  }
  // `npm run check`'s author step and the merge tool refuse the same file.
  const s = sandbox(legacy);
  try {
    const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
    assert.equal(strict.ok, false, 'strict mode refuses it');
    for (const want of LEGACY_WARNINGS) assert.match(strict.out, want, `strict names: ${want}`);
  } finally { s.done(); }
});

// The same work arriving as a shared file: Import into your own work warns and adds it
// (V5-backdrops-4: a repeat spacing of 0.5, which origin/main's editor could write, was refused).
test('share-ready LEAD-2: legacy work, and every repeat spacing origin accepted, imports into your own work with warnings', async () => {
  const dataText = readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8');
  const base = JSON.parse(dataText.slice(dataText.indexOf('{', dataText.indexOf('export default')), dataText.lastIndexOf('}') + 1));
  const { MAPS } = await import('../../js/works/room-maps.js');
  const { parseShareFile } = await import('../../editor/shared/share.js');
  const legacy = legacyWork(base, MAPS, freshIds(4));
  const whole = parseShareFile(JSON.stringify(legacy), { importing: true });
  assert.equal(whole.ok, true, (whole.errors || []).join(' | '));
  assert.ok(whole.warnings.length, 'and says what is still to finish');

  const art = repeat => ({
    sprites: { dot: { palette: { a: '#ffffff', '.': null }, frames: [['aa', 'aa']] } },
    scenery: { A1: { items: [{ art: 'dot', layer: 'back', x: 40, y: 40, repeat }] } },
  });
  for (const repeat of [0.5, 5000, -16]) {
    const parsed = parseShareFile(JSON.stringify(art(repeat)), { importing: true });
    assert.equal(parsed.ok, true, `repeat ${repeat}: ${(parsed.errors || []).join(' | ')}`);
    assert.match(parsed.warnings.join(' '), /repeat should be 0/, `repeat ${repeat} warns`);
    assert.equal(parsed.data.scenery.A1.items[0].repeat, repeat, 'nothing is dropped or rewritten');
    assert.equal(parseShareFile(JSON.stringify(art(repeat))).ok, false, `repeat ${repeat} is still not shared`);
  }
});

test('share-ready LEAD-2: without the dev server, sharing still refuses gates and boxed foes', async () => {
  const [roomId] = freshIds(1);
  const data = { ...EMPTY, rooms: { [roomId]: { name: 'Gate Room', rects: [[30, 30, 1, 1]], map: roomMap(CW, CH, [{ c: 5, r: 14, ch: 'G' }]), params: {} } } };
  const down = async () => { throw new TypeError('fetch failed'); };
  const problems = await shareProblems(data, { fetcher: down });
  assert.equal(problems.length, 1, `one lone gate is one problem: ${problems.join(' | ')}`);
  assert.match(problems[0], /does not seal/);
  assert.deepEqual(await shareProblems(EMPTY, { fetcher: down }), [], 'nothing to refuse');
});

// A fight plan the game cannot run as written falls back to the boss's own behaviour: a warning
// in the editor, refused by the strict author.
test('share-ready LEAD-2: a broken boss fight plan warns in the editor and is refused when strict', () => {
  const s = sandbox({ ...EMPTY, sprites: { cogling2: coglingSprite() }, foes: { 3: { name: 'Bad Boss', base: 'charger', hp: 20, sprite: 'cogling2', boss: true, fight: { phases: [{ from: 0.5, moves: [{ move: 'bogus' }] }] } } } });
  try {
    const built = s.exec(['tools/works/author-works.mjs', '--check']);
    assert.ok(built.ok, built.out);
    assert.match(built.out, /warning: enemy 3: boss fight/);
    const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
    assert.equal(strict.ok, false);
    assert.match(strict.out, /enemy 3: boss fight/);
  } finally { s.done(); }
});

// The task a beginner meets: one Boss gate tile painted by itself. It saves with a warning;
// rock directly past two opposite ends (above and below, or left and right) clears it in the
// editor's checklist, the author, sharing and the door audit alike.
test('share-ready: a single boss gate tile warns until rock closes it on both ends, either way', () => {
  const [roomId] = freshIds(1);
  const at = { c: 8, r: 8 };
  const around = sides => [{ ...at, ch: 'G' }, ...sides.map(([dc, dr]) => ({ c: at.c + dc, r: at.r + dr, ch: '#' }))];
  const up = [0, -1], down = [0, 1], left = [-1, 0], right = [1, 0];
  const cases = [['open', [], false], ['rock above only', [up], false], ['rock left only', [left], false], ['above and left', [up, left], false],
    ['above and below', [up, down], true], ['left and right', [left, right], true], ['all round', [up, down, left, right], true]];
  for (const [what, sides, sealed] of cases) {
    const map = roomMap(CW, CH, around(sides));
    const data = { ...EMPTY, rooms: { [roomId]: { name: 'Gate', rects: [[30, 30, 1, 1]], map, params: {} } } };
    assert.equal(bossGatesSealed(map), sealed, `${what}: checklist`);
    assert.equal(unsealedGateErrors(data).length, sealed ? 0 : 1, `${what}: share rule`);
    const audit = auditRoom(roomId, map, []);
    assert.equal(audit.issues.length, sealed ? 0 : 1, `${what}: door audit ${JSON.stringify(audit.issues)}`);
    const s = sandbox(data);
    try {
      const built = s.exec(['tools/works/author-works.mjs', '--check']);
      assert.ok(built.ok, `${what}: saves:\n${built.out}`);
      assert.equal((built.out.match(/does not seal/g) || []).length, sealed ? 0 : 1, `${what}: author warning\n${built.out}`);
    } finally { s.done(); }
  }
});

// V6-content-2: a gate painted two or three tiles thick seals the way the game plays it: the
// thick direction's runs are the gate, and the short runs across it are not a second gate
// needing rock at their own ends. All three judges (checklist, share, door audit, and the
// author warning behind them) agree, sealed or not.
test('share-ready V6-content-2: a boss gate painted thick seals in every judge, unsealed thick gates refuse in every judge', () => {
  const [roomId] = freshIds(1);
  // A vertical gate `t` tiles thick across a side doorway (rows 13-14), rock above every
  // column; `unsealed` leaves the top of the first column open.
  const vertical = (t, unsealed = false) => {
    const tiles = [{ c: 0, r: 13, ch: '.' }, { c: 0, r: 14, ch: '.' }];
    for (let c = 3; c < 3 + t; c++) {
      tiles.push({ c, r: 13, ch: 'G' }, { c, r: 14, ch: 'G' });
      if (!(unsealed && c === 3)) for (let r = 1; r <= 12; r++) tiles.push({ c, r, ch: '#' });
    }
    return tiles;
  };
  // A horizontal gate `t` tiles thick across a floor doorway (cols 13-14), rock past both
  // ends of every row; `unsealed` leaves the left end of the first row open.
  const horizontal = (t, unsealed = false) => {
    const tiles = [{ c: 13, r: 0, ch: '.' }, { c: 14, r: 0, ch: '.' }];
    for (let r = 3; r < 3 + t; r++) {
      tiles.push({ c: 13, r, ch: 'G' }, { c: 14, r, ch: 'G' });
      if (!(unsealed && r === 3)) for (let c = 1; c <= 12; c++) tiles.push({ c, r, ch: '#' });
      for (let c = 15; c <= 28; c++) tiles.push({ c, r, ch: '#' });
    }
    return tiles;
  };
  const doorsFor = tiles => tiles.some(t => t.c === 0)
    ? [{ side: 'L', wall: 0, a: 13, b: 14, to: 'A1' }]
    : [{ side: 'T', wall: 0, a: 13, b: 14, to: 'A1' }];
  const cases = [];
  for (const t of [1, 2, 3]) {
    cases.push([`vertical thick ${t}`, vertical(t), true]);
    cases.push([`vertical thick ${t} open at the top`, vertical(t, true), false]);
    cases.push([`horizontal thick ${t}`, horizontal(t), true]);
    cases.push([`horizontal thick ${t} open at the left`, horizontal(t, true), false]);
  }
  for (const [what, tiles, sealed] of cases) {
    const map = roomMap(CW, CH, tiles);
    const data = { ...EMPTY, rooms: { [roomId]: { name: 'Gate', rects: [[30, 30, 1, 1]], map, params: {} } } };
    assert.equal(bossGatesSealed(map), sealed, `${what}: checklist`);
    assert.equal(unsealedGateErrors(data).length === 0, sealed, `${what}: share rule (${unsealedGateErrors(data).join(' | ')})`);
    const audit = auditRoom(roomId, map, doorsFor(tiles));
    const sealIssues = audit.issues.filter(i => i.what.startsWith('a closed door with air'));
    assert.equal(sealIssues.length === 0, sealed, `${what}: door audit seal (${JSON.stringify(sealIssues)})`);
    if (sealed) assert.deepEqual(audit.issues, [], `${what}: door audit has no other objection (${JSON.stringify(audit.issues)})`);
  }
  // The author gate behind saving/sharing says the same for a thick sealed gate.
  // (No doorway opening in the edge here: the author refuses an opening with no door.)
  const goodMap = roomMap(CW, CH, vertical(2).filter(t => t.c !== 0));
  const good = { ...EMPTY, rooms: { [roomId]: { name: 'Gate', rects: [[30, 30, 1, 1]], map: goodMap, params: {} } } };
  const s = sandbox(good);
  try {
    const built = s.exec(['tools/works/author-works.mjs', '--check']);
    assert.ok(built.ok, `thick sealed gate saves:\n${built.out}`);
    assert.doesNotMatch(built.out, /does not seal/, 'no author warning on a thick sealed gate');
    const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
    assert.ok(strict.ok, `thick sealed gate passes strict:\n${strict.out}`);
  } finally { s.done(); }
});

// V6-content-3 (rooms): duplicating a room twice from the original must not leave two rooms
// with the same display name by default.
test('share-ready V6-content-3: room copies get the first free copy name', async () => {
  const { duplicateRoomData, roomCopyName } = await import('../../editor/rooms/room-duplicate.js');
  const data = {
    rooms: { A9: { name: 'Hall', rects: [[0, 0, 1, 1]], map: ['....', '####'] } },
    overrides: {}, scenery: {}, doors: [], foes: {}, sprites: {}, blocks: {}, reskins: {},
  };
  // The copy ids are computed free (V7BEGIN-2): 'B9'/'B10' hard-coded here broke every
  // beginner whose first District-B rooms took those ids — the editor hands out B9 first.
  const freeB = () => {
    for (let n = 9; n <= 99; n++) {
      const id = `B${n}`;
      if (!RECTS[id] && !Object.hasOwn(data.rooms, id)) return id;
    }
    throw new Error('no free B room id');
  };
  const copy1 = freeB();
  const one = duplicateRoomData(data, 'A9', copy1, { x: 2, y: 0 });
  const copy2 = freeB();
  const two = duplicateRoomData(data, 'A9', copy2, { x: 4, y: 0 });
  assert.equal(one.ok && two.ok, true, JSON.stringify([one, two]));
  assert.equal(data.rooms[copy1].name, 'Hall copy');
  assert.equal(data.rooms[copy2].name, 'Hall copy 2', 'the second copy does not reuse the first copy\'s name');
  assert.equal(roomCopyName(data, 'Hall'), 'Hall copy 3');
  assert.equal(roomCopyName(data, ' hall '), 'Hall copy 3'.replace('Hall', 'hall'), 'names compare trimmed and case-insensitively');
});

// V5-coverage-3: what `npm run check` refuses (reach pockets / unfair arrivals),
// Share and --strict must refuse too, in plain words naming the room — judged by
// the same code (tools/works/share-rules.mjs in the author's --check/--strict
// pass, hence merge and the server's share check). A plain save still builds.
test('share-ready V5-coverage-3: a trap pit and an unfair arrival refuse under strict, merge and Share, never a plain save', async () => {
  const [startId, farId] = freshIds(2);
  const pitGrid = fill => { const rows = []; for (let r = 0; r < 17; r++) { const l = []; for (let c = 0; c < 30; c++) l.push(r === 0 || r === 16 || c === 0 || c === 29 ? '#' : '.'); rows.push(l); } fill(rows); return rows.map(r => r.join('')); };
  const pitFloor = rows => { for (let r = 8; r < 16; r++) for (let c = 1; c < 29; c++) if (c < 10 || c > 17) rows[r][c] = '#'; };
  const pitMap = stairs => pitGrid(rows => {
    pitFloor(rows);
    if (stairs) { for (const c of [16, 17, 18]) rows[12][c] = '='; for (const c of [13, 14, 15]) rows[10][c] = '='; }
  });
  const pitWith = stairs => pitGrid(rows => { pitFloor(rows); rows[7][4] = 'P'; if (stairs) { for (const c of [16, 17, 18]) rows[12][c] = '='; for (const c of [13, 14, 15]) rows[10][c] = '='; } });
  const pitData = stairs => ({
    ...EMPTY,
    rooms: {
      [startId]: { name: 'Pit start', rects: [[40, 40, 1, 1]], map: pitWith(stairs), params: { S: [] }, world: 'sharecheck', worldName: 'Share Check', start: true },
      [farId]: { name: 'Pit far', rects: [[41, 40, 1, 1]], map: pitMap(stairs), params: { S: [] }, world: 'sharecheck' },
    },
    doors: [[farId, startId, { cell: 0, off: 4, size: 4 }]],
  });
  const fairData = foeCol => {
    const rows = []; for (let r = 0; r < 17; r++) rows.push((r === 0 || r >= 16 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
    rows[15][4] = 'P'; if (foeCol) rows[15][foeCol] = 'c';
    return { ...EMPTY, rooms: { [startId]: { name: 'Fair test', rects: [[40, 40, 1, 1]], map: rows.map(r => r.join('')), params: { S: [] }, world: 'sharecheck', worldName: 'Share Check', start: true } } };
  };

  // (a) The pit: strict and merge refuse it; a plain save builds it (work in progress);
  // the --check the editors' live checks run warns in plain words naming the room.
  {
    const s = sandbox(pitData(false));
    try {
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.equal(strict.ok, false, `strict refuses the trap pit:\n${strict.out}`);
      assert.match(strict.out, new RegExp(`${startId}: a trap with no way back`), 'the refusal names the room and the trap');
      assert.match(strict.out, new RegExp(`${startId}: no way out`), 'and the start spot with no way out');
      const check = s.exec(['tools/works/author-works.mjs', '--check']);
      assert.ok(check.ok, `a plain --check still passes (warning, not error):\n${check.out}`);
      assert.match(check.out, /warning: .*a trap with no way back/, 'the live check warns while editing');
      const build = s.exec(['tools/works/author-works.mjs']);
      assert.ok(build.ok, `a plain save builds work-in-progress:\n${build.out}`);
      cpSync(join(ROOT, 'editor'), join(s.dir, 'editor'), { recursive: true }); // the merge tool reads its merge rules there
      const file = join(s.dir, 'pit.jump-map.json');
      writeFileSync(file, JSON.stringify(pitData(false)));
      const before = readFileSync(join(s.dir, 'js/works/custom-data.js'), 'utf8');
      const merge = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', file], { cwd: s.dir, encoding: 'utf8', timeout: 300000 });
      assert.notEqual(merge.status, 0, `merge refuses the trap pit:\n${merge.stdout}${merge.stderr}`);
      assert.match(`${merge.stdout}${merge.stderr}`, /trap with no way back/, 'the merge refusal names the fix');
      assert.equal(readFileSync(join(s.dir, 'js/works/custom-data.js'), 'utf8'), before, 'merge wrote nothing');
    } finally { s.done(); }
    // Control: the same pit with plank stairs in both rooms passes strict.
    const ok = sandbox(pitData(true));
    try {
      const strict = ok.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.ok(strict.ok, `stairs out of the pit passes strict:\n${strict.out}`);
    } finally { ok.done(); }
  }

  // (b) The unfair arrival: strict refuses it; the same foe far away (or none) passes.
  for (const [what, data, refused] of [['a Salvager 3 tiles from the start spot', fairData(7), true], ['the same foe far away', fairData(24), false], ['no foe at all', fairData(0), false]]) {
    const s = sandbox(data);
    try {
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.equal(strict.ok, !refused, `${what}: strict ${refused ? 'refuses' : 'passes'}:\n${strict.out}`);
      if (refused) assert.match(strict.out, new RegExp(`${startId}: unfair arrival`), 'the refusal names the room and the arrival');
    } finally { s.done(); }
  }

  // (c) Share export through the dev server (the path shareProblems takes in the
  // browser) refuses the pit world in plain words, and passes the repaired one.
  {
    const dir = mkdtempSync(join(tmpdir(), 'jump-share-pit-'));
    let srv = null;
    try {
      for (const d of ['js', 'editor', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
      cpSync(join(ROOT, 'index.html'), join(dir, 'index.html'));
      writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(pitData(false))};\n`);
      const started = await startServe({ cwd: dir, env: { JUMP_WORK: '' } });
      srv = started.srv;
      assert.ok(started.up, 'server starts');
      const viaServer = async (url, init) => fetch(`http://127.0.0.1:${started.port}${url}`, init);
      const problems = await shareProblems(pitData(false), { fetcher: viaServer });
      assert.ok(problems.some(p => p.includes(`${startId}: a trap with no way back`)), `Share refuses the pit in plain words: ${problems.join(' | ')}`);
      assert.deepEqual(await shareProblems(pitData(true), { fetcher: viaServer }), [], 'Share passes the repaired pit world');
    } finally {
      if (srv) srv.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

// V7-content-1: a flat gate across a ceiling/floor doorway is the placement the checklist
// teaches ("as wide, for a floor doorway"), and it plays fine in the real game — the hero
// falls/climbs through the OPEN gate and lands on real ground. The arrival spot must be
// that landing, never a stand on the open gate tile: reach, entry fairness, Share and the
// editor way-back all read entrySpawn, so the one rule fixes every judge. V7-content-3:
// a simulated arrival that falls back out through its door must refuse in plain words
// naming the room and door, never a synthetic judge id.
test('share-ready V7-content-1/3: a flat gate across a ceiling/floor doorway arrives on real ground', () => {
  const blank = (paint = []) => {
    const g = Array.from({ length: 17 }, (_, r) => (r === 0 || r >= 15 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
    for (const { c, r, ch } of paint) g[r][c] = ch;
    return g.map(l => l.join(''));
  };
  const infoFor = (map, door, entries) => ({ id: 'A10', def: { map, ...(entries ? { entries } : {}) }, cols: 30, rows: 17, links: { A9: door } });
  const supportOf = (map, sp) => map[sp.bottom / 16][Math.floor(sp.x / 16)];
  // Ceiling door (drop in): gate rows 2.. painted across the door span, rock at both ends.
  for (let thick = 1; thick <= 3; thick++) {
    const paint = [];
    for (let r = 2; r < 2 + thick; r++) for (let c = 13; c <= 16; c++) paint.push({ c, r, ch: 'G' });
    for (let r = 1; r < 2 + thick; r++) { paint.push({ c: 12, r, ch: '#' }, { c: 17, r, ch: '#' }); }
    const map = blank(paint);
    const door = { side: 'T', wall: 0, a: 13, b: 16, to: 'A9' };
    const sp = entrySpawn(infoFor(map, door), 'A9', door);
    assert.ok(sp, `T door, gate thick ${thick}: an arrival spot exists`);
    assert.equal(supportOf(map, sp), '#', `T door, gate thick ${thick}: arrival stands on the real floor, not the open gate`);
    assert.equal(sp.bottom, 15 * 16, `T door, gate thick ${thick}: arrival is the floor landing`);
    // A saved explicit entry standing on the open gate falls to the same landing.
    const ex = entrySpawn(infoFor(map, door, { A9: [13, 1] }), 'A9', door);
    assert.equal(ex.bottom, 15 * 16, `T door, gate thick ${thick}: an explicit entry over the gate falls through it`);
  }
  // Floor door (climb up): gate in the floor row, arrival lands on the floor beside the hole.
  for (let thick = 1; thick <= 2; thick++) {
    const paint = [];
    for (let r = 15 - thick + 1; r <= 15; r++) for (let c = 13; c <= 16; c++) paint.push({ c, r, ch: 'G' });
    for (let r = 15 - thick + 1; r <= 15; r++) { paint.push({ c: 12, r, ch: '#' }, { c: 17, r, ch: '#' }); }
    for (let c = 13; c <= 16; c++) paint.push({ c, r: 16, ch: '.' });
    const map = blank(paint);
    const door = { side: 'B', wall: 16, a: 13, b: 16, to: 'A9' };
    const sp = entrySpawn(infoFor(map, door), 'A9', door);
    assert.ok(sp, `B door, gate thick ${thick}: an arrival spot exists`);
    assert.equal(supportOf(map, sp), '#', `B door, gate thick ${thick}: arrival stands on real ground beside the hole, not the open gate`);
  }
  // Controls without a gate land exactly as before.
  {
    const door = { side: 'T', wall: 0, a: 13, b: 16, to: 'A9' };
    const sp = entrySpawn(infoFor(blank(), door), 'A9', door);
    assert.deepEqual(sp, { x: 13 * 16 + 8, bottom: 15 * 16 }, 'T door with no gate: unchanged landing');
    const side = { side: 'L', wall: 0, a: 13, b: 14, to: 'A9' };
    const sideMap = blank([{ c: 3, r: 13, ch: 'G' }, { c: 3, r: 14, ch: 'G' }, ...Array.from({ length: 12 }, (_, i) => ({ c: 3, r: 1 + i, ch: '#' }))]);
    assert.deepEqual(entrySpawn(infoFor(sideMap, side), 'A9', side), { x: 16 + 8, bottom: 15 * 16 }, 'side door with a gate inside: unchanged landing');
  }
  // Genuine refusal preserved: a gate that is the only floor, with a pit below it and rock
  // barring every other column the scan tries, has no arrival spot at all.
  {
    const paint = [];
    for (let c = 1; c <= 28; c++) if (c < 13 || c > 16) paint.push({ c, r: 1, ch: '#' });
    for (let c = 13; c <= 16; c++) { paint.push({ c, r: 2, ch: 'G' }, { c, r: 15, ch: '.' }, { c, r: 16, ch: '.' }); }
    const door = { side: 'T', wall: 0, a: 13, b: 16, to: 'A9' };
    assert.equal(entrySpawn(infoFor(blank(paint), door), 'A9', door), null, 'gate as the only floor over a pit: no arrival spot (judges refuse it plainly, not as a stand on G)');
  }
});

// V7-content-1/3 end to end through the author: the taught flat-gate placements pass
// --strict (and Share, which runs the same pass), and an arrival that falls back out
// through its door refuses naming the room and door — never a synthetic id.
test('share-ready V7-content-1/3: flat-gate worlds pass strict; a bounce-back arrival refuses in plain words', () => {
  const [startId, belowId, aboveId] = freshIds(3);
  const blank = paint => {
    const g = Array.from({ length: 17 }, (_, r) => (r === 0 || r >= 15 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
    for (const { c, r, ch } of paint) g[r][c] = ch;
    return g.map(l => l.join(''));
  };
  const platforms = [];
  for (const c of [9, 10, 11]) platforms.push({ c, r: 11, ch: '=' });
  for (const c of [12, 13, 14]) platforms.push({ c, r: 7, ch: '=' });
  for (const c of [15, 16, 17]) platforms.push({ c, r: 3, ch: '=' });
  const gateFoe = { name: 'Gate Boss', base: 'charger', hp: 20, size: 1, boss: true, tier: 'boss', air: false, fight: { phases: [{ from: 1, moves: [{ move: 'wait', n: 2, wait: 1 }, { move: 'shoot', n: 1, wait: 1 }] }] } };
  const doorSpec = { cell: 0, off: 13, size: 4 };
  const gateWorld = {
    ...EMPTY,
    rooms: {
      [startId]: { name: 'Start', rects: [[20, 20, 1, 1]], map: blank([{ c: 3, r: 14, ch: 'P' }, ...platforms]), params: { S: [] }, world: 'gatecheck', worldName: 'Gate Check', start: true },
      [belowId]: { name: 'Below Boss', rects: [[20, 21, 1, 1]], map: blank([
        { c: 24, r: 14, ch: '1' },
        // Plank stairs back up to the gate: without them the drop-in room is a real pocket.
        ...platforms,
        ...[13, 14, 15, 16].map(c => ({ c, r: 2, ch: 'G' })),
        { c: 12, r: 1, ch: '#' }, { c: 12, r: 2, ch: '#' }, { c: 17, r: 1, ch: '#' }, { c: 17, r: 2, ch: '#' },
      ]), params: { S: [] }, world: 'gatecheck' },
      [aboveId]: { name: 'Above Boss', rects: [[20, 19, 1, 1]], map: blank([
        { c: 24, r: 14, ch: '1' },
        ...[13, 14, 15, 16].map(c => ({ c, r: 15, ch: 'G' })),
        { c: 12, r: 15, ch: '#' }, { c: 17, r: 15, ch: '#' },
      ]), params: { S: [] }, world: 'gatecheck' },
    },
    doors: [[startId, belowId, doorSpec], [startId, aboveId, doorSpec]],
    foes: { '1': gateFoe },
  };
  {
    const s = sandbox(gateWorld);
    try {
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.ok(strict.ok, `flat gates across ceiling/floor doorways pass strict:\n${strict.out}`);
      assert.doesNotMatch(strict.out, /ZSR/, 'no synthetic judge id in the strict output');
    } finally { s.done(); }
  }
  // The bounce-back: the arrival ledge over a floor door is crumbling rock, so an idle
  // hero falls through the doorway again. Strict must refuse it naming room and door.
  const [cStart, cClimb] = freshIds(2);
  const crumbleWorld = {
    ...EMPTY,
    rooms: {
      [cStart]: { name: 'Start', rects: [[30, 20, 1, 1]], map: blank([{ c: 3, r: 14, ch: 'P' }, ...platforms]), params: { S: [] }, world: 'crumblecheck', worldName: 'Crumble Check', start: true },
      [cClimb]: { name: 'Climb', rects: [[30, 19, 1, 1]], map: blank([
        { c: 13, r: 14, ch: '%' },
        ...[13, 14, 15, 16].map(c => ({ c, r: 15, ch: '.' })),
      ]), params: { S: [] }, world: 'crumblecheck' },
    },
    doors: [[cStart, cClimb, doorSpec]],
    foes: {},
  };
  {
    const s = sandbox(crumbleWorld);
    try {
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.equal(strict.ok, false, `the bounce-back arrival is refused:\n${strict.out}`);
      assert.match(strict.out, new RegExp(`${cClimb}: coming in by the door from ${cStart} bounces`), 'the refusal names the room and the door');
      assert.doesNotMatch(strict.out, /ZSR/, 'no synthetic judge id leaks into the refusal');
    } finally { s.done(); }
  }
});

// V7-persistence-1: a new editor door INTO a shipped room (no repaint of the shipped
// room) is judged on the shipped side too — Share/--strict refuse exactly what the
// check suite's entry-fairness test refuses, naming the shipped room and the new door.
test('share-ready V7-persistence-1: a new door into a shipped room is judged on the shipped side', () => {
  const [annexId] = freshIds(1);
  const taken = Object.values(RECTS).flat();
  const overlaps = ([x, y, w, h]) => taken.some(([a, b, aw, bh]) => x < a + aw && a < x + w && y < b + bh && b < y + h);
  const [ax, ay] = RECTS.A2[0];
  const rect = [[ax + 2, ay, 1, 1], [ax, ay + 1, 1, 1], [ax - 1, ay, 1, 1], [ax, ay - 1, 1, 1]].find(c => !overlaps(c));
  assert.ok(rect, 'a free annex cell next to A2');
  const annexMap = Array.from({ length: 17 }, (_, r) => (r === 0 || r >= 15 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#'));
  const world = off => ({
    ...EMPTY,
    rooms: { [annexId]: { name: 'Annex', rects: [rect], map: annexMap, params: {} } },
    doors: [[annexId, 'A2', off == null ? {} : { off }]],
  });
  {
    const s = sandbox(world(null));
    try {
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.equal(strict.ok, false, `strict refuses the unfair shipped-side arrival:\n${strict.out}`);
      assert.match(strict.out, new RegExp(`A2: unfair arrival — coming in by the door from ${annexId}`), 'the refusal names the shipped room and the new door');
      assert.doesNotMatch(strict.out, /ZSR/, 'no synthetic judge id in the refusal');
      const check = s.exec(['tools/works/author-works.mjs', '--check']);
      assert.ok(check.ok, `a plain save still builds (warning, not error):\n${check.out}`);
      assert.match(check.out, new RegExp(`warning: A2: unfair arrival — coming in by the door from ${annexId}`), 'the plain-save warning names the shipped-side arrival');
    } finally { s.done(); }
  }
  // Control: the same annex door moved along the wall arrives somewhere fair and passes.
  {
    const s = sandbox(world(24));
    try {
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.ok(strict.ok, `the fair placement passes strict:\n${strict.out}`);
    } finally { s.done(); }
  }
});

// V7-rooms-4/5: the seal rule is the game's own — a touching run of closers (G boss gates
// and H shutters alike) is ONE block; sealing follows the rock caps past its ends, while
// the reported orientation mirrors the game's shape-based block direction
// (run-gates.js gateBlocks) without conflating the two. Every judge (checklist, Share,
// door audit) reads that one rule.
test('share-ready V7-rooms-4/5: mixed G/H closers seal as one block; one-way caps seal in every judge', () => {
  const blank = (paint = []) => {
    const g = Array.from({ length: 17 }, (_, r) => (r === 0 || r >= 15 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
    for (const { c, r, ch } of paint) g[r][c] = ch;
    return g.map(l => l.join(''));
  };
  const col = (c, rows, chs) => rows.map((r, i) => ({ c, r, ch: chs[i] }));
  const cases = [
    // Mixed G/H column, rock past both ends: one block, sealed.
    ['mixed G/H sealed', blank([...col(10, [6, 7, 8, 9], ['G', 'H', 'G', 'H']), { c: 10, r: 5, ch: '#' }, { c: 10, r: 10, ch: '#' }]), true],
    // The same column open at the bottom: unsealed.
    ['mixed G/H open below', blank([...col(10, [6, 7, 8, 9], ['G', 'H', 'G', 'H']), { c: 10, r: 5, ch: '#' }]), false],
    // One-way caps: a block capped only along its non-shape axis still seals by its
    // caps (the physical question), while `orientation` mirrors the game's own block
    // direction by shape — the two are kept apart on purpose (V7-rooms-5, gate-seal.js).
    ['tall gate capped only sideways', blank([...col(10, [6, 7], ['G', 'G']), ...[6, 7].flatMap(r => [{ c: 9, r, ch: '#' }, { c: 11, r, ch: '#' }])]), true],
    ['wide gate capped only top and bottom', blank([{ c: 10, r: 6, ch: 'G' }, { c: 11, r: 6, ch: 'G' }, { c: 10, r: 5, ch: '#' }, { c: 11, r: 5, ch: '#' }, { c: 10, r: 7, ch: '#' }, { c: 11, r: 7, ch: '#' }]), true],
    // Controls sealed in the game's own direction.
    ['tall gate capped top and bottom', blank([...col(10, [6, 7], ['G', 'G']), { c: 10, r: 5, ch: '#' }, { c: 10, r: 8, ch: '#' }]), true],
    ['wide gate capped left and right', blank([{ c: 10, r: 6, ch: 'G' }, { c: 11, r: 6, ch: 'G' }, { c: 9, r: 6, ch: '#' }, { c: 12, r: 6, ch: '#' }]), true],
  ];
  for (const [what, map, sealed] of cases) {
    const data = { ...EMPTY, rooms: { A9: { name: 'Gate', rects: [[30, 30, 1, 1]], map, params: {} } } };
    assert.equal(bossGatesSealed(map), sealed, `${what}: checklist`);
    assert.equal(unsealedGateErrors(data).length === 0, sealed, `${what}: share (${unsealedGateErrors(data).join(' | ')})`);
    const audit = auditRoom('A9', map, []);
    assert.equal(!audit.issues.some(i => i.what.startsWith('a closed door with air')), sealed, `${what}: door audit (${JSON.stringify(audit.issues)})`);
    for (const g of gateComponents(map, 'GH')) {
      if (g.orientation !== 'both') assert.equal(g.orientation, g.gameWay, `${what}: orientation is the game's direction`);
      assert.equal(g.sealed, sealed, `${what}: gate-seal sealed`);
    }
  }
  // The mixed column is one block to the audit, not a sealed G part and a dangling H part.
  const mixed = blank([...col(10, [6, 7, 8, 9], ['G', 'H', 'G', 'H']), { c: 10, r: 5, ch: '#' }, { c: 10, r: 10, ch: '#' }]);
  assert.equal(gateComponents(mixed, 'GH').length, 1, 'a touching G/H run is one closer block');
});

// V5-coverage-6: boxed-foe messages name the enemy (its own name, or the shipped
// foe's name), never the raw paint glyph — the position stays.
test('share-ready V5-coverage-6: a boxed foe is named, not glyph-numbered', () => {
  for (const [glyph, foe] of Object.entries(GAME_ENEMIES)) assert.equal(FOE_NAMES[glyph], foe.name, `FOE_NAMES[${glyph}] matches the editors' name for it`);
  const rows = []; for (let r = 0; r < 17; r++) rows.push((r === 0 || r >= 16 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
  rows[14][10] = '#'; rows[14][11] = '2'; rows[14][12] = '#';
  rows[14][16] = '#'; rows[14][17] = 'c'; rows[14][18] = '#';
  rows[14][22] = '#'; rows[14][23] = '3'; rows[14][24] = '#';
  const data = {
    ...EMPTY,
    rooms: { A9: { name: 'Box', rects: [[30, 30, 1, 1]], map: rows.map(r => r.join('')), params: {} } },
    foes: { '2': { name: 'Cogling', base: 'crawler', hp: 3 }, '3': { name: '', base: 'crawler', hp: 3 } },
  };
  const errs = foeSpotErrors(data);
  assert.ok(errs.some(e => e.includes('Cogling at 11,14 is boxed in')), `own foe by name: ${errs.join(' | ')}`);
  assert.ok(errs.some(e => e.includes('Salvager at 17,14 is boxed in')), `shipped foe by name: ${errs.join(' | ')}`);
  assert.ok(errs.some(e => e.includes(`'3' at 23,14 is boxed in`)), `an unnamed foe keeps its glyph: ${errs.join(' | ')}`);
  assert.ok(!errs.some(e => /enemy '[0-9c]'/.test(e)), 'no raw-glyph enemy label remains');
});

// V7-content-2: a big foe painted beside a boss gate, its body overlapping the gate tile, is
// named in the same plain words by the share gate (and a foe clear of the gate is not flagged).
test('share-ready: a foe whose body stands in a boss gate is named (V7-content-2)', () => {
  const rows = []; for (let r = 0; r < 17; r++) rows.push((r === 0 || r >= 16 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
  for (let r = 1; r <= 10; r++) rows[r][3] = '#';
  for (let r = 11; r <= 14; r++) rows[r][3] = 'G';
  rows[14][4] = '9'; // size-2 pod: its 24px body spans into the gate column
  rows[14][5] = '2'; // size-1 crawler beside the pod: its body stays in its own tile
  const data = {
    ...EMPTY,
    rooms: { A9: { name: 'Gate Pod', rects: [[30, 30, 1, 1]], map: rows.map(r => r.join('')), params: {} } },
    foes: {
      '9': { name: 'Big Pod', base: 'pod', hp: 20, size: 2, air: true },
      '2': { name: 'Small Crawler', base: 'crawler', hp: 3, size: 1 },
    },
  };
  const errs = foeSpotErrors(data);
  assert.ok(errs.some(e => e.includes('Big Pod at 4,14 is standing in a boss gate')), `the pod is named: ${errs.join(' | ')}`);
  assert.ok(!errs.some(e => e.includes('Small Crawler')), `a foe whose body clears the gate is not flagged: ${errs.join(' | ')}`);
});

// V9-coverage-2: a boss painted between the door and its gate (in the vestibule) is named by
// the share gate in the same plain words as the author warning; the same boss past the gate,
// and a plain enemy in the vestibule (which never shuts gates), are not flagged.
test('share-ready: a boss painted between the door and its gate is named (V9-coverage-2)', () => {
  const makeData = (glyph, col, foe) => {
    const rows = []; for (let r = 0; r < 17; r++) rows.push((r === 0 || r >= 16 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#').split(''));
    for (let r = 1; r <= 10; r++) rows[r][3] = '#';
    for (let r = 11; r <= 14; r++) rows[r][3] = 'G';
    rows[14][col] = glyph;
    const plain = []; for (let r = 0; r < 17; r++) plain.push((r === 0 || r >= 16 ? '#'.repeat(30) : '#' + '.'.repeat(28) + '#'));
    return {
      ...EMPTY,
      rooms: {
        A9: { name: 'Vestibule Boss Hall', rects: [[30, 30, 1, 1]], map: rows.map(r => r.join('')), params: {} },
        A10: { name: 'Entry Hall', rects: [[29, 30, 1, 1]], map: plain, params: {} },
      },
      doors: [['A10', 'A9', {}]],
      foes: { [glyph]: foe },
    };
  };
  const bossFoe = { name: 'Vestibule Boss', base: 'charger', hp: 80, size: 2, tier: 'boss', boss: true };
  const errs = foeSpotErrors(makeData('1', 1, bossFoe));
  assert.ok(errs.some(e => e.includes('Vestibule Boss at 1,14 is between the door and its boss gate')), `the vestibule boss is named: ${errs.join(' | ')}`);
  const past = foeSpotErrors(makeData('1', 20, bossFoe));
  assert.ok(!past.some(e => e.includes('between the door and its boss gate')), `the same boss past the gate is not flagged: ${past.join(' | ')}`);
  const enemy = foeSpotErrors(makeData('2', 1, { name: 'Doorstep Enemy', base: 'charger', hp: 10, size: 2 }));
  assert.ok(!enemy.some(e => e.includes('between the door and its boss gate')), `a plain enemy in the vestibule is not flagged: ${enemy.join(' | ')}`);
});

// A heart piece a person painted may lie in the open, but not sealed where nobody can ever
// pick it up, and a repainted shipped room keeps its own hidden one. Both only warn while
// editing; the strict author (npm run check, the merge tool) refuses them.
test('share-ready: a sealed heart piece, or a shipped hidden one painted away, warns and is refused when strict', () => {
  const [roomId] = freshIds(1);
  const open = [{ c: 8, r: CH - 3, ch: 'o' }, { c: 3, r: CH - 3, ch: 'P' }];
  const box = [...open, { c: 7, r: CH - 3, ch: '#' }, { c: 9, r: CH - 3, ch: '#' }, { c: 7, r: CH - 4, ch: '#' }, { c: 8, r: CH - 4, ch: '#' }, { c: 9, r: CH - 4, ch: '#' }];
  const repainted = MAPS.A8.map(row => String(row).replace(/[0-9]/g, '.').replaceAll('o', '.'));
  // A map of its own: its start room is where the player wakes.
  const own = map => ({ rooms: { [roomId]: { name: 'Hearts', rects: [[1, 1, 1, 1]], world: 'hearts', worldName: 'Hearts', start: true, map, params: {} } } });
  const cases = [
    ['a sealed heart piece', own(roomMap(CW, CH, box)), new RegExp(`${roomId}: the heart piece at 8,${CH - 3} is sealed in stone`)],
    ['an open heart piece', own(roomMap(CW, CH, open)), null],
    ['a hidden heart painted away', { overrides: { A8: { map: repainted } } }, /A8: this room's hidden heart piece is gone or uncovered/],
  ];
  for (const [what, part, warning] of cases) {
    const s = sandbox({ ...EMPTY, ...part });
    try {
      const built = s.exec(['tools/works/author-works.mjs', '--check']);
      assert.ok(built.ok, `${what}: ${built.out}`);
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      if (!warning) { assert.doesNotMatch(built.out, /heart piece/, what); assert.ok(strict.ok, `${what}: ${strict.out}`); continue; }
      assert.match(built.out, warning, what);
      assert.equal(strict.ok, false, what);
      assert.match(strict.out, warning, what);
    } finally { s.done(); }
  }
});

// A data/maps pair whose generation stamps disagree is "repaired" at every start, which
// rewrites both files: a contributor who only opened the editors then has changes to send.
test('share-ready: starting the editors on the committed data and maps changes neither file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-pair-boot-'));
  let srv = null;
  try {
    for (const d of ['js', 'editor', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    cpSync(join(ROOT, 'index.html'), join(dir, 'index.html'));
    const files = ['js/works/custom-data.js', 'js/works/room-maps.js'];
    const read = () => files.map(f => readFileSync(join(dir, f), 'utf8'));
    const before = read();
    const started = await startServe({ cwd: dir, env: { JUMP_WORK: '' } });
    srv = started.srv;
    assert.ok(started.up, 'server starts');
    assert.deepEqual(read(), before, 'the server left both files as committed');
  } finally {
    if (srv) srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

// npm run check audits every closable door, so the editors must say what that audit would:
// otherwise a gate the editor accepted is refused later, with nothing on screen to fix.
test('share-ready: what the door audit refuses in an editor room, the editor warns about first', async () => {
  const [startId, bossId] = freshIds(2);
  const wall = (c, r0, r1, ch = '#') => Array.from({ length: r1 - r0 + 1 }, (_, i) => ({ c, r: r0 + i, ch }));
  // The boss room's door is on its left wall; its floor is one step above the doorway's.
  const world = bossTiles => ({ ...EMPTY, doors: [[startId, bossId, {}]], rooms: {
    [startId]: { name: 'Start', rects: [[1, 1, 1, 1]], world: 'gates', worldName: 'Gates', start: true, map: roomMap(CW, CH, [{ c: 8, r: CH - 3, ch: 'P' }]), params: {} },
    [bossId]: { name: 'Boss', rects: [[2, 1, 1, 1]], world: 'gates', map: roomMap(CW, CH, bossTiles), params: {} },
  } });
  const fullGate = [...wall(8, 1, 11), ...wall(8, 12, 14, 'G')];
  const cases = [
    ['a full-height gate past the doorway', fullGate, null],
    ['a short gate you can walk around', [...wall(8, 12, 12), ...wall(8, 13, 14, 'G')], /does not close off the door/],
    ['rock right behind the gate', [...fullGate, ...wall(9, 1, 14)], /stays blocked even with its gate open/],
    ['a one-cell dead end behind the gate', [...fullGate, ...wall(9, 1, 11), ...wall(9, 13, 14), { c: 10, r: 12, ch: '#' }], /stays blocked even with its gate open/],
  ];
  for (const [what, tiles, warning] of cases) {
    const s = sandbox(world(tiles));
    try {
      const built = s.exec(['tools/works/author-works.mjs']);
      assert.ok(built.ok, `${what}: ${built.out}`);
      const { MAPS: maps, DOOR_TABLE } = await s.maps();
      const audit = auditRoom(bossId, maps[bossId], DOOR_TABLE[bossId]);
      const strict = s.exec(['tools/works/author-works.mjs', '--check', '--strict']);
      assert.equal(audit.issues.length === 0, !warning, `${what}: door audit ${JSON.stringify(audit.issues)}`);
      assert.equal(strict.ok, !warning, `${what}: strict author ${strict.out}`);
      if (warning) assert.match(built.out, warning, what);
    } finally { s.done(); }
  }
});
