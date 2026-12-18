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
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { customRoomIds } from '../../js/works/custom/custom.js';
import { validateShareData } from '../../editor/shared/share.js';
import { unknownRoomFields } from '../../editor/shared/room-refs.js';
import { bossGatesSealed, levelChecklist, hasPocket } from '../../editor/rooms/level-checklist.js';
import { auditRoom } from '../../tools/works/door-audit.mjs';
import { startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const REAL_ID = /^[ABC][0-9]{1,2}$/;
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
  assert.equal(hasPocket(data.rooms[sepTall].map, [[13, 0], [14, 0], [15, 0], [16, 0]]), false, 'the tall room climbs back to its top door');
  const pitMap = roomMap(CW, 3 * CH, [
    ...Array.from({ length: 6 }, (_, i) => ({ c: 1 + i, r: 5, ch: '=' })),
    { c: 0, r: 5, ch: '.' },
  ]);
  // A door opening in the left wall at the ledge, then a long fall to the floor.
  const pitRows = pitMap.map(l => l.split(''));
  for (const r of [2, 3, 4, 5]) pitRows[r][0] = '.';
  assert.equal(hasPocket(pitRows.map(l => l.join(''))), true, 'a deep fall with no climb back is a pocket');
  const wayBack = levelChecklist({ map: pitRows.map(l => l.join('')), doors: 1 }).find(s => s.id === 'way-back');
  assert.equal(wayBack.done, false, 'the checklist does not tick a pocket');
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

// LEAD-2 legacy compatibility: a work file that loaded at origin/main (8011e21) —
// before the campaign added its quality rules — still loads at server start with
// every entry intact; the quality problems print as warnings, never "does not fit".
test('share-ready LEAD-2: legacy work with every quality issue boots intact with warnings', async () => {
  const dataText = readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8');
  const legacy = JSON.parse(dataText.slice(dataText.indexOf('{', dataText.indexOf('export default')), dataText.lastIndexOf('}') + 1));
  // Two adjacent free cells for the legacy rooms (never shipped, never held).
  const cells = Object.values(RECTS).flat();
  const overlaps = ([x, y, w, h]) => cells.some(([a, b, aw, bh]) => x < a + aw && a < x + w && y < b + bh && b < y + h);
  let pair = null;
  for (let y = 30; y < 60 && !pair; y++) for (let x = 30; x < 70; x++) {
    if (!overlaps([x, y, 1, 1]) && !overlaps([x + 1, y, 1, 1])) { pair = [[x, y], [x + 1, y]]; break; }
  }
  assert.ok(pair, 'two adjacent free cells for the legacy rooms');
  const [gateId, boxId] = freshIds(2);
  const rockFill = [];
  for (let r = 12; r <= 13; r++) for (let c = 1; c <= 9; c++) rockFill.push({ c, r, ch: '#' });
  legacy.rooms = {
    [gateId]: {
      name: 'Gate Room', rects: [pair[0].concat(1, 1)],
      map: roomMap(CW, CH, [{ c: 5, r: 14, ch: 'G' }]), params: {},
    },
    [boxId]: {
      name: 'Box Room', rects: [pair[1].concat(1, 1)],
      // The boxed foe sits clear of the door tunnel (which carves the floor row's
      // first tiles inward from the wall).
      map: roomMap(CW, CH, [{ c: 15, r: 15, ch: '2' }, ...rockFill]),
      params: {}, foeParams: { 2: [{ hp: 9 }, { hp: 9 }] },
    },
  };
  legacy.doors = [[boxId, gateId, {}]];
  legacy.foes = {
    ...(legacy.foes || {}),
    2: { name: 'Big', base: 'crawler', hp: 500, sprite: 'bell_flayed' },
    3: {
      name: 'Bad Boss', base: 'charger', hp: 20, sprite: 'bell_flayed', boss: true,
      fight: { phases: [{ from: 0.5, moves: [{ move: 'bogus' }] }] },
    },
  };
  legacy.scenery = {
    [boxId]: {
      likeWall: 'Z9',
      items: [
        { art: 'bell_flayed', layer: 'back', x: 10, y: 10, fit: 'wallpaper', repeat: 0.5 },
        { art: 'bell_flayed', layer: 'back', x: 99999, y: 10 },
      ],
      tiles: {},
    },
  };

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
    assert.match(bootLog, /Your editor work is back in/, 'legacy work loads at boot');
    assert.doesNotMatch(bootLog, /does not fit/, 'no does-not-fit rejection for quality issues');
    for (const want of [/does not seal/, /boxed in by solid rock/, /health must be 1 to 99/, /tiles thick/, /likeWall 'Z9'/, /fit must be/, /outside the room/, /boss fight/, /foeParams/]) {
      assert.match(bootLog, want, `boot prints the warning: ${want}`);
    }
    const servedData = await (await fetch(`http://127.0.0.1:${started.port}/js/works/custom-data.js`)).text();
    assert.ok(servedData.includes('Gate Room') && servedData.includes('Box Room'), 'both legacy rooms survive boot');
    assert.ok(/"hp":\s*500/.test(servedData), 'the over-cap enemy is kept as authored');
    assert.ok(servedData.includes('Z9'), 'the unknown borrowed wall is kept as authored');
    const servedMaps = await (await fetch(`http://127.0.0.1:${started.port}/js/works/room-maps.js`)).text();
    assert.ok(servedMaps.includes(gateId) && servedMaps.includes(boxId), 'both legacy rooms are built into the served maps');
  } finally {
    if (srv) srv.kill();
    rmSync(dir, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  }
});
