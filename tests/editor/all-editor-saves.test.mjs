// R-ROOMDATA-3, R-ROOMDATA-4, R-ART-7: every editor save posts the sections it owns over the
// snapshot it loaded (base) through tools/serve.mjs's serialised merge, so overlapping saves from
// any two editors can never erase another editor's entry. The server test runs a throwaway copy of
// serve.mjs + save-merge.js (never the real data files) and fires overlapping saves from every
// editor pair over several interleavings; the door merge is part of the same three-way merge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeWork } from '../../editor/shared/merge.js';
import { mergeSections } from '../../editor/shared/save-merge.js';
import { MAPS } from '../../js/works/room-maps.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const HEAD = '// editor data\n';
const dataFile = d => `${HEAD}export default ${JSON.stringify(d, null, 1)};\n`;

const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const borderedMap = () => {
  const rows = Array.from({ length: 17 }, () => '.'.repeat(30).split(''));
  for (let c = 0; c < 30; c++) { rows[0][c] = '#'; rows[16][c] = '#'; }
  for (let r = 0; r < 17; r++) { rows[r][0] = '#'; rows[r][29] = '#'; }
  return rows.map(r => r.join(''));
};
const item = (x = 0, y = 0) => ({ art: 'bell_flayed', layer: 'back', x, y });

// The shipped editor data (bell_flayed drawing + enemy) plus a few valid entries every editor
// can edit: two custom rooms for Room editor doors, and two shipped rooms with signs for Texts.
function baseline() {
  const shipped = parseData(readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8'));
  const d = {
    version: 1, rooms: {}, overrides: {}, doors: [], foes: clone(shipped.foes || {}),
    sprites: clone(shipped.sprites || {}), scenery: {}, blocks: {}, reskins: {},
  };
  d.rooms.A9 = { name: 'Base A9', rects: [[20, 20, 1, 1]], map: borderedMap() };
  d.rooms.B9 = { name: 'Base B9', rects: [[21, 20, 1, 1]], map: borderedMap() };
  d.overrides.A1 = { map: clone(MAPS.A1), params: { S: ['base sign', 'base sign 2'] } };
  d.overrides.A5 = { map: clone(MAPS.A5), params: { S: ['base sign'] } };
  return d;
}

const foe = (name, glyph, extra = {}) => ({ name, base: 'crawler', hp: 4, sprite: 'bell_flayed', ...extra });
const bossFoe = name => ({ name, base: 'bulwark', hp: 40, sprite: 'bell_flayed', boss: true, fight: { phases: [{ from: 1, moves: [{ move: 'hunt' }] }] } });

// Every editor's real save request: sections over a base snapshot loaded before the save. Two
// sides of the same editor pair change different entries, so after overlapping saves both must
// still be on disk. build(base) returns { sections, base, verify(disk) -> missing[] }.
const ACTIONS = {
  art: (side) => {
    const name = `art_s${side}`, colour = side ? '#778899' : '#445566';
    return {
      build: base => {
        const sections = clone({ sprites: base.sprites, foes: base.foes, blocks: base.blocks, reskins: base.reskins });
        sections.sprites[name] = art(colour);
        return { sections, base: clone({ sprites: base.sprites, foes: base.foes, blocks: base.blocks, reskins: base.reskins }), verify: d => d.sprites?.[name]?.palette?.a === colour ? [] : [`art drawing ${name}`] };
      },
    };
  },
  cut: (side) => {
    const name = `cut_piece_${side}`, colour = side ? '#334455' : '#112233';
    return {
      build: base => {
        const sections = { sprites: { ...clone(base.sprites), [name]: art(colour) } };
        return { sections, base: { sprites: clone(base.sprites) }, verify: d => d.sprites?.[name]?.palette?.a === colour ? [] : [`cut drawing ${name}`] };
      },
    };
  },
  enemies: (side) => {
    const glyph = side ? '3' : '2';
    return {
      build: base => {
        const sections = { foes: { ...clone(base.foes), [glyph]: foe(`Enemy ${side}`, glyph) } };
        return { sections, base: { foes: clone(base.foes) }, verify: d => d.foes?.[glyph]?.name === `Enemy ${side}` ? [] : [`enemy ${glyph}`] };
      },
    };
  },
  bosses: (side) => {
    const glyph = side ? '5' : '4';
    return {
      build: base => {
        const sections = { foes: { ...clone(base.foes), [glyph]: bossFoe(`Boss ${side}`) } };
        return { sections, base: { foes: clone(base.foes) }, verify: d => d.foes?.[glyph]?.boss === true && d.foes?.[glyph]?.name === `Boss ${side}` ? [] : [`boss ${glyph}`] };
      },
    };
  },
  room: (side) => {
    const roomId = side ? 'A11' : 'A10', at = side ? [23, 20] : [22, 20];
    const sceneryId = side ? 'A4' : 'A3';
    const door = side ? ['A9', 'B9', { cell: 0, off: 3, size: 4 }] : ['A9', 'B9', { cell: 0, off: 12, size: 4 }];
    return {
      build: base => {
        const sections = clone({ rooms: base.rooms, overrides: base.overrides, doors: base.doors, scenery: base.scenery });
        sections.rooms[roomId] = { name: `Room ${side}`, rects: [at.concat(1, 1)], map: borderedMap() };
        sections.doors.push(door);
        sections.scenery[sceneryId] = { items: [item(side ? 4 : 3, 2)], tiles: {} };
        return {
          sections, base: clone({ rooms: base.rooms, overrides: base.overrides, doors: base.doors, scenery: base.scenery }),
          verify: d => {
            const out = [];
            if (d.rooms?.[roomId]?.name !== `Room ${side}`) out.push(`room ${roomId}`);
            if (!d.scenery?.[sceneryId]?.items?.some(it => it.art === 'bell_flayed' && it.x === (side ? 4 : 3))) out.push(`scenery ${sceneryId}`);
            if (!(d.doors || []).some(x => JSON.stringify(x) === JSON.stringify(door))) out.push(`door ${door[2].off}`);
            return out;
          },
        };
      },
    };
  },
  texts: (side) => {
    const roomId = side ? 'A5' : 'A1', text = `texts ${side}`;
    return {
      build: base => {
        const rooms = clone(base.rooms), overrides = clone(base.overrides);
        overrides[roomId].params.S[0] = text;
        return {
          sections: { rooms, overrides }, base: { rooms: clone(base.rooms), overrides: clone(base.overrides) },
          verify: d => d.overrides?.[roomId]?.params?.S?.[0] === text ? [] : [`text override ${roomId}`],
        };
      },
    };
  },
  home: (side) => {
    const glyph = side ? '8' : '7';
    const drawing = `home_art_${side}`, block = `home_blk_${side}`;
    return {
      build: base => {
        const shared = {
          version: 1, rooms: {}, overrides: {}, doors: [], foes: { [glyph]: foe(`Home Foe ${side}`, glyph, { sprite: drawing }) },
          sprites: { [drawing]: art(side ? '#aa2222' : '#aa0000') }, scenery: {}, blocks: { [block]: { art: drawing, base: '#' } }, reskins: {},
        };
        const merged = mergeWork(clone(base), shared, { shipped: Object.keys(base.rooms || {}) });
        return {
          sections: merged.data, base: clone(base),
          verify: d => {
            const out = [];
            if (!d.sprites?.[drawing]) out.push(`home drawing ${drawing}`);
            if (d.foes?.[glyph]?.sprite !== drawing) out.push(`home foe ${glyph}`);
            if (d.blocks?.[block]?.art !== drawing) out.push(`home block ${block}`);
            return out;
          },
        };
      },
    };
  },
  artrename: (side) => {
    const sceneryId = side ? 'A7' : 'A6', x = side ? 7 : 6;
    return {
      build: base => {
        const scenery = clone(base.scenery);
        scenery[sceneryId] = { items: [item(x, 1)], tiles: {} };
        return {
          sections: { sprites: clone(base.sprites), foes: clone(base.foes), blocks: clone(base.blocks), reskins: clone(base.reskins), scenery },
          base: { sprites: clone(base.sprites), foes: clone(base.foes), blocks: clone(base.blocks), reskins: clone(base.reskins), scenery: clone(base.scenery) },
          verify: d => d.scenery?.[sceneryId]?.items?.some(it => it.x === x) ? [] : [`renamed scenery ${sceneryId}`],
        };
      },
    };
  },
};

const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
// R-ART-10: tests spawn tools/serve.mjs alongside the whole suite and other jobs; a starved
// child can take well over 8 s to answer its first ping. Keep finite but load-tolerant limits:
// 400 readiness polls (40 s+) and a 30 s per-request timeout.
const HTTP_TIMEOUT_MS = 30000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});

// A tiny sandbox for the overlap matrix: the real tools/serve.mjs save queue, mergeSaved and
// editor/shared/save-merge.js. Only the author-tool child process is skipped in this copy (the
// real map author gate is exercised by the fixture test below and by
// tests/editor/concurrent-save.test.mjs), so hundreds of overlapping saves stay quick.
function fastSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-all-editor-'));
  mkdirSync(join(dir, 'js/works'), { recursive: true });
  mkdirSync(join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'editor/shared'), { recursive: true });
  const needle = 'async function authorInCopy(text, check) {';
  let serve = readFileSync(join(ROOT, 'tools/serve.mjs'), 'utf8');
  assert.ok(serve.includes(needle), 'serve.mjs still has authorInCopy');
  serve = serve.replace(needle, `${needle} return { ok: true, out: '', errors: [], maps: check ? null : 'export const MAPS = {};\\nexport const DOOR_TABLE = {};\\n' };`);
  writeFileSync(join(dir, 'tools/serve.mjs'), serve);
  cpSync(join(ROOT, 'editor/shared/save-merge.js'), join(dir, 'editor/shared/save-merge.js'));
  writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(baseline()));
  writeFileSync(join(dir, 'js/works/room-maps.js'), 'export const MAPS = {};\nexport const DOOR_TABLE = {};\n');
  return dir;
}

const DATA_HEAD = '// The developer editors\' data (editor/). Written by the dev server (tools/serve.mjs, POST /__dev/custom)\n' +
  '// as plain JSON after `export default`; edit with the editors, not by hand. Empty = the shipped game.\n';

function resetSandbox(dir, data) {
  writeFileSync(join(dir, 'js/works/custom-data.js'), `${DATA_HEAD}export default ${JSON.stringify(data, null, 1)};\n`);
  writeFileSync(join(dir, 'js/works/room-maps.js'), 'export const MAPS = {};\nexport const DOOR_TABLE = {};\n');
}

test('R-ROOMDATA-3/-4, R-ART-7: overlapping saves from every editor pair over many interleavings keep every entry', async () => {
  const dir = fastSandbox(), port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  const post = body => httpReq(port, '/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const disk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  try {
    let up = false;
    for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'sandbox server starts');

    const kinds = Object.keys(ACTIONS);
    let rounds = 0, saves = 0;
    for (let i = 0; i < kinds.length; i++) {
      for (let j = i; j < kinds.length; j++) {
        const ta = kinds[i], tb = kinds[j];
        const a = ACTIONS[ta](0).build(baseline());
        const b = ACTIONS[tb](j === i ? 1 : 0).build(baseline());
        const interleavings = [
          ['both at once', async () => {
            const [ra, rb] = await Promise.all([post({ sections: a.sections, base: a.base, check: false }), post({ sections: b.sections, base: b.base, check: false })]);
            return [ra, rb];
          }],
          [`${ta} then ${tb}`, async () => [await post({ sections: a.sections, base: a.base, check: false }), await post({ sections: b.sections, base: b.base, check: false })]],
          [`${tb} then ${ta}`, async () => {
            const rb = await post({ sections: b.sections, base: b.base, check: false });
            const ra = await post({ sections: a.sections, base: a.base, check: false });
            return [ra, rb];
          }],
          ['staggered', async () => {
            const first = j % 2 ? [post({ sections: a.sections, base: a.base, check: false }), post({ sections: b.sections, base: b.base, check: false })]
              : [post({ sections: b.sections, base: b.base, check: false }), post({ sections: a.sections, base: a.base, check: false })];
            await new Promise(r => setTimeout(r, (i + j) % 3));
            const out = await Promise.all(first);
            return j % 2 ? out : [out[1], out[0]];
          }],
        ];
        for (const [label, run] of interleavings) {
          resetSandbox(dir, baseline());
          const [ra, rb] = await run();
          for (const [name, r] of [[ta, ra], [tb, rb]]) {
            const body = JSON.parse(r.body);
            assert.equal(r.status, 200, `${ta}/${tb} ${label}: ${name} save succeeds (${r.body.slice(0, 300)})`);
            assert.equal(body.ok && body.saved, true, `${ta}/${tb} ${label}: ${name} saved`);
            assert.deepEqual(body.conflicts, [], `${ta}/${tb} ${label}: different entries do not conflict for ${name}`);
            saves++;
          }
          const d = disk();
          const missing = [...a.verify(d), ...b.verify(d)];
          assert.deepEqual(missing, [], `${ta}/${tb} ${label}: every editor's entries survive`);
          assert.ok(d.sprites.bell_flayed && d.foes['1'], `${ta}/${tb} ${label}: baseline entries kept`);
          assert.ok(d.rooms.A9 && d.rooms.B9 && d.overrides.A1 && d.overrides.A5, `${ta}/${tb} ${label}: baseline rooms/overrides kept`);
          rounds++;
        }
      }
    }
    assert.ok(rounds >= 100, `many pair/interleaving rounds ran (${rounds})`);
    assert.ok(saves >= 200, `many overlapping saves ran (${saves})`);
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('R-ROOMDATA-4: doors merge entry by entry against the base like the object sections', () => {
  const d1 = ['A9', 'B9', { cell: 0, off: 12, size: 4 }], d2 = ['A9', 'B9', { cell: 0, off: 3, size: 4 }], d3 = ['A9', 'A1', {}];
  const latest = { doors: [d2, d3] };
  const ours = { doors: [d1] };
  const base = { doors: [d3] };
  const r = mergeSections(latest, ours, base);
  assert.deepEqual(r.sections.doors, [d1, d2], 'door added here and door added there both stay; door removed there stays removed');
  const onlyHere = mergeSections({ doors: [d3] }, { doors: [d3, d1] }, { doors: [d3] });
  assert.deepEqual(onlyHere.sections.doors, [d3, d1], 'a door added here is kept');
  const onlyThere = mergeSections({ doors: [d3, d2] }, { doors: [d3] }, { doors: [d3] });
  assert.deepEqual(onlyThere.sections.doors, [d3, d2], 'a door added there is kept');
  const deleted = mergeSections({ doors: [d3] }, { doors: [] }, { doors: [d3] });
  assert.deepEqual(deleted.sections.doors, [], 'a door deleted here stays deleted');
  const reordered = mergeSections({ doors: [d2, d1] }, { doors: [d1, d2] }, { doors: [d1, d2] });
  assert.deepEqual(reordered.sections.doors, [d1, d2], 'same doors in another order are not duplicated or lost');
});

test('R-ROOMDATA-3/-4, R-ART-7: every editor save sends its base through the merged save path', () => {
  const common = srcOf('editor/shared/common.js');
  assert.match(common, /export function sectionSaver\(names, get\)/, 'the shared section saver exists');
  const rooms = srcOf('editor/rooms/rooms.js');
  assert.match(rooms, /sectionSaver\(\['rooms', 'overrides', 'doors', 'scenery'\], \(\) => data\)/, 'Room editor saves rooms/overrides/doors/scenery through the merged saver');
  assert.match(rooms, /saver\.save\([^)]*\)|await saver\.save\(/, 'Room editor save goes through the saver');
  const cut = rooms.slice(rooms.indexOf('async function cutPiece'), rooms.indexOf('let libraryTab'));
  assert.match(cut, /saveSections\(\{ sprites \}, \{ base: \{ sprites: fresh\.sprites \} \}\)/, 'cutPiece sends the sprites snapshot it loaded as base');
  assert.match(cut, /data\.sprites = \(r\.sections && r\.sections\.sprites\) \|\| sprites/, 'cutPiece adopts the server merged sprites');
  const addWork = rooms.slice(rooms.indexOf('async function addWork'), rooms.indexOf('function replaceWork'));
  assert.match(addWork, /base:\s*mine/, 'Room addWork sends its loaded snapshot as base');
  const texts = srcOf('editor/texts/texts.js');
  assert.match(texts, /sectionSaver\(\['rooms', 'overrides'\], \(\) => data\)/, 'Texts editor saves through the merged saver');
  const home = srcOf('editor/home/home.js');
  assert.match(home, /saveSections\(merged\.data, \{ base: mine \}\)/, 'Home add work sends its loaded snapshot as base');
  const art = srcOf('editor/art/art.js');
  assert.match(art, /sectionSaver\(\['sprites', 'foes', 'blocks', 'reskins'\], \(\) => data\)/, 'Art editor saves through the merged saver');
  assert.match(art, /extraBase:\s*\{ scenery: latest\.scenery \}/, 'Art editor rename scenery save sends the latest scenery as base');
  const history = srcOf('editor/shared/history.js');
  assert.match(history, /saveSections\(target, \{ editor \}\)/, 'History restore stays a deliberate whole-section replacement');
});

test('all editor test fixtures pass the real map author gate once combined', () => {
  const combined = baseline();
  for (const [type, mk] of Object.entries(ACTIONS)) {
    for (const side of [0, 1]) {
      const { sections } = mk(side).build(combined);
      for (const k of ['rooms', 'overrides', 'scenery', 'foes', 'sprites', 'blocks', 'reskins']) if (sections[k]) combined[k] = clone(sections[k]);
      if (sections.doors) combined.doors = clone(sections.doors);
    }
  }
  const dir = mkdtempSync(join(tmpdir(), 'jump-fixture-author-'));
  try {
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
    writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(combined));
    const r = spawnSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 0, `combined fixture passes author-works: ${r.stderr || r.stdout}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(existsSync(join(ROOT, 'js/works/room-maps.js')));
});
