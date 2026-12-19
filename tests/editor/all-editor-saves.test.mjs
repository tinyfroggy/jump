// R-ROOMDATA-3, R-ROOMDATA-4, R-ART-7, R-ROOMDATA-5, R-ROOMDATA-6: every editor save posts
// the sections it owns over the snapshot it loaded (base) through tools/serve.mjs's serialised
// merge, so overlapping saves from any two editors can never erase another editor's entry.
// The save-pair matrix drives the editors' REAL save paths (editor/shared/save-paths.js: the
// same savers, payload builders and save calls the editor pages use) against a throwaway copy
// of serve.mjs + save-merge.js (never the real data files), over all editor pairs and several
// interleavings. A wrong base in a real caller now fails this matrix (R-ROOMDATA-6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeSections } from '../../editor/shared/save-merge.js';
import { MAPS } from '../../js/works/room-maps.js';
import { ROOMS, ROOM_ORDER } from '../../js/works/rooms.js';
import { LORE, NPCS } from '../../js/works/lore.js';
import * as L from '../../editor/art/art-logic.js';
import { collectTexts } from '../../editor/texts/texts-core.js';
import { startServe } from '../support/serve-kit.mjs';
import {
  artSaver, saveArtEditor, enemiesSaver, bossesSaver, saveEnemiesEditor, saveBossesEditor,
  saveCopiedDrawing, roomSaver, saveRoomsEditor, saveCutPiece, planWorkAddition, saveWorkAddition,
  textsSaver, textsSavePlan,
} from '../../editor/shared/save-paths.js';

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
const item = (x = 0, y = 0, name = 'bell_flayed') => ({ art: name, layer: 'back', x, y });

// The shipped editor data (bell_flayed drawing + enemy) plus a few valid entries every editor
// can edit: two custom rooms for Room editor doors, two shipped rooms with signs for Texts,
// and two drawings placed in room art layers for the Art editor rename path.
function baseline() {
  const shipped = parseData(readFileSync(join(ROOT, 'js/works/custom-data.js'), 'utf8'));
  // Only the shipped drawing and enemy: a copy may already hold editor-made foes in the
  // glyph slots these fixtures use (2, 3, 4, 5, 7, 8), and the matrix must start from
  // the same free slots on every copy. The shipped pair is a fixture, not live content
  // (V9-BEG-1 sweep): a beginner may have renamed/deleted the shipped drawing or enemy in
  // their copy, so guarantee bell_flayed + foe 1 (drawing foe 1 with it) here.
  const bellFlayed = shipped.sprites?.bell_flayed ? clone(shipped.sprites.bell_flayed) : art('#110a17');
  const foe1 = shipped.foes?.['1'] ? { ...clone(shipped.foes['1']), sprite: 'bell_flayed' } : { name: 'The Bell-Flayed', base: 'bulwark', hp: 12, sprite: 'bell_flayed', air: false, size: 1 };
  const d = {
    version: 1, rooms: {}, overrides: {}, doors: [],
    foes: { 1: foe1 },
    sprites: { bell_flayed: bellFlayed },
    scenery: {}, blocks: {}, reskins: {},
  };
  d.sprites.ren_a = art('#aabbcc');
  d.sprites.ren_b = art('#ccbbaa');
  d.rooms.A9 = { name: 'Base A9', rects: [[20, 20, 1, 1]], map: borderedMap() };
  d.rooms.B9 = { name: 'Base B9', rects: [[21, 20, 1, 1]], map: borderedMap() };
  d.overrides.A1 = { map: clone(MAPS.A1), params: { S: ['base sign', 'base sign 2'] } };
  d.overrides.A5 = { map: clone(MAPS.A5), params: { S: ['base sign'] } };
  // ren_a and ren_b share A1 too, so two concurrent Art renames touch one room's art layers.
  d.scenery.A1 = { items: [item(32, 32, 'ren_a'), item(12, 12, 'ren_b')], tiles: {} };
  d.scenery.A2 = { items: [item(40, 40, 'ren_b')], tiles: {} };
  return d;
}

// Every name a section references must exist in the merged data (R-ROOMDATA-7): scenery items
// name drawings, scenery tiles name blocks, blocks name drawings, foes name drawings, reskins
// name drawings. A stale reference is exactly what makes the map author gate reject a save (422).
function referenceProblems(d) {
  const out = [], sprites = d.sprites || {}, blocks = d.blocks || {};
  for (const [id, sc] of Object.entries(d.scenery || {})) {
    if (!sc || typeof sc !== 'object') continue;
    (Array.isArray(sc.items) ? sc.items : []).forEach((it, i) => {
      if (it && it.art != null && !Object.hasOwn(sprites, it.art)) out.push(`scenery ${id} #${i + 1}: missing drawing ${it.art}`);
    });
    for (const [at, name] of Object.entries(sc.tiles || {})) if (!Object.hasOwn(blocks, name)) out.push(`scenery ${id} tile ${at}: missing block ${name}`);
  }
  for (const [name, b] of Object.entries(d.blocks || {})) if (b && b.art != null && !Object.hasOwn(sprites, b.art)) out.push(`block ${name}: missing drawing ${b.art}`);
  for (const [g, f] of Object.entries(d.foes || {})) if (f && f.sprite && !Object.hasOwn(sprites, f.sprite)) out.push(`enemy ${g}: missing drawing ${f.sprite}`);
  for (const [target, name] of Object.entries(d.reskins || {})) if (typeof name === 'string' && !Object.hasOwn(sprites, name)) out.push(`reskin ${target}: missing drawing ${name}`);
  return out;
}

const foe = (name, glyph, extra = {}) => ({ name, base: 'crawler', hp: 4, sprite: 'bell_flayed', ...extra });
const bossFoe = name => ({ name, base: 'bulwark', hp: 40, sprite: 'bell_flayed', boss: true, fight: { phases: [{ from: 1, moves: [{ move: 'hunt' }] }] } });
const shippedMeta = Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, { name: r.name, params: clone(r.params || {}) }]));
const textsEntries = data => collectTexts({ shippedMaps: MAPS, shippedMeta, lore: LORE, npcs: NPCS, data, roomOrder: ROOM_ORDER });

// Every editor action drives the real save path the editor page calls, with the editor's own
// in-memory data loaded from `base` (baseline) and its saver created the same way boot does.
//   prepare(base) -> editor state
//   save(ed, readDisk) -> the save result, reading the newest disk where the editor calls loadData
//   verify(disk) -> what is missing on disk after the save
const ACTIONS = {
  art: (side) => {
    const name = `art_s${side}`, colour = side ? '#778899' : '#445566';
    return {
      prepare: base => {
        const data = clone(base), saver = artSaver(() => data);
        data.sprites[name] = art(colour);
        return { data, saver };
      },
      save: async (ed, readDisk) => (await saveArtEditor(ed.saver, readDisk(), {}, {})).r,
      verify: d => d.sprites?.[name]?.palette?.a === colour ? [] : [`art drawing ${name}`],
    };
  },
  artrename: (side) => {
    const old = side ? 'ren_b' : 'ren_a', next = `${old}2`, sceneryId = side ? 'A2' : 'A1';
    return {
      prepare: base => {
        const data = clone(base), saver = artSaver(() => data), renamed = {}, renamedBlocks = {};
        L.renameEditorDrawing(data, old, next, renamed, renamedBlocks, new Set());
        return { data, saver, renamed, renamedBlocks };
      },
      save: async (ed, readDisk) => (await saveArtEditor(ed.saver, readDisk(), ed.renamed, ed.renamedBlocks)).r,
      verify: d => {
        const out = [];
        if (!d.sprites?.[next] || d.sprites?.[old]) out.push(`renamed drawing ${next}`);
        if (d.scenery?.[sceneryId]?.items?.[0]?.art !== next) out.push(`scenery ${sceneryId} follows rename to ${next}`);
        return out;
      },
    };
  },
  copy: (side) => {
    const name = `copy_art_${side}`, colour = side ? '#334455' : '#112233';
    return {
      prepare: base => ({ data: clone(base) }),
      save: async (ed, readDisk) => saveCopiedDrawing(readDisk(), name, art(colour)),
      verify: d => d.sprites?.[name]?.palette?.a === colour ? [] : [`copied drawing ${name}`],
    };
  },
  enemies: (side) => {
    const glyph = side ? '3' : '2';
    return {
      prepare: base => {
        const data = clone(base), saver = enemiesSaver(() => data);
        data.foes[glyph] = foe(`Enemy ${side}`, glyph);
        return { data, saver };
      },
      save: async ed => saveEnemiesEditor(ed.saver),
      verify: d => d.foes?.[glyph]?.name === `Enemy ${side}` ? [] : [`enemy ${glyph}`],
    };
  },
  bosses: (side) => {
    const glyph = side ? '5' : '4';
    return {
      prepare: base => {
        const data = clone(base), saver = bossesSaver(() => data);
        data.foes[glyph] = bossFoe(`Boss ${side}`);
        return { data, saver };
      },
      save: async ed => saveBossesEditor(ed.saver),
      verify: d => d.foes?.[glyph]?.boss === true && d.foes?.[glyph]?.name === `Boss ${side}` ? [] : [`boss ${glyph}`],
    };
  },
  room: (side) => {
    const roomId = side ? 'A11' : 'A10', at = side ? [23, 20] : [22, 20];
    const sceneryId = side ? 'A4' : 'A3';
    const door = side ? ['A9', 'B9', { cell: 0, off: 3, size: 4 }] : ['A9', 'B9', { cell: 0, off: 12, size: 4 }];
    return {
      prepare: base => {
        const data = clone(base), saver = roomSaver(() => data);
        data.rooms[roomId] = { name: `Room ${side}`, rects: [at.concat(1, 1)], map: borderedMap() };
        data.doors.push(door);
        data.scenery[sceneryId] = { items: [item(side ? 4 : 3, 2)], tiles: {} };
        return { data, saver };
      },
      save: async ed => saveRoomsEditor(ed.saver),
      verify: d => {
        const out = [];
        if (d.rooms?.[roomId]?.name !== `Room ${side}`) out.push(`room ${roomId}`);
        if (!d.scenery?.[sceneryId]?.items?.some(it => it.art === 'bell_flayed' && it.x === (side ? 4 : 3))) out.push(`scenery ${sceneryId}`);
        if (!(d.doors || []).some(x => JSON.stringify(x) === JSON.stringify(door))) out.push(`door ${door[2].off}`);
        return out;
      },
    };
  },
  cut: (side) => {
    const name = `cut_piece_${side}`, colour = side ? '#334455' : '#112233';
    return {
      prepare: base => ({ data: clone(base) }),
      save: async (ed, readDisk) => (await saveCutPiece(readDisk(), name, art(colour))).r,
      verify: d => d.sprites?.[name]?.palette?.a === colour ? [] : [`cut drawing ${name}`],
    };
  },
  roomadd: (side) => {
    const roomId = side ? 'A15' : 'A14', at = side ? [25, 20] : [24, 20];
    return {
      prepare: base => ({ data: clone(base) }),
      save: async (ed, readDisk) => {
        const mine = readDisk();
        const theirs = { rooms: { [roomId]: { name: `Added ${roomId}`, rects: [at.concat(1, 1)], map: borderedMap() } } };
        return saveWorkAddition(planWorkAddition(mine, theirs, { shipped: Object.keys(mine.rooms || {}) }));
      },
      verify: d => d.rooms?.[roomId]?.name === `Added ${roomId}` ? [] : [`added room ${roomId}`],
    };
  },
  home: (side) => {
    const glyph = side ? '8' : '7', drawing = `home_art_${side}`, block = `home_blk_${side}`;
    const colour = side ? '#aa2222' : '#aa0000';
    return {
      prepare: base => ({ data: clone(base) }),
      save: async (ed, readDisk) => {
        const mine = readDisk();
        const shared = {
          version: 1, rooms: {}, overrides: {}, doors: [], foes: { [glyph]: foe(`Home Foe ${side}`, glyph, { sprite: drawing }) },
          sprites: { [drawing]: art(colour) }, scenery: {}, blocks: { [block]: { art: drawing, base: '#' } }, reskins: {},
        };
        return saveWorkAddition(planWorkAddition(mine, shared, { shipped: Object.keys(mine.rooms || {}) }));
      },
      verify: d => {
        const out = [];
        if (d.sprites?.[drawing]?.palette?.a !== colour) out.push(`home drawing ${drawing}`);
        if (d.foes?.[glyph]?.sprite !== drawing) out.push(`home foe ${glyph}`);
        if (d.blocks?.[block]?.art !== drawing) out.push(`home block ${block}`);
        return out;
      },
    };
  },
  texts: (side) => {
    const roomId = side ? 'A5' : 'A1', text = `texts ${side}`;
    return {
      prepare: base => {
        const state = { data: clone(base) }, saver = textsSaver(() => state.data);
        const entries = textsEntries(state.data);
        const entry = entries.find(e => e.room === roomId && e.kind === 'sign' && e.index === 0);
        assert.ok(entry, `texts fixture has sign 1 in ${roomId}`);
        const edits = new Map([[entry.key, { text }]]);
        return { state, saver, entries, edits };
      },
      save: async ed => {
        const plan = textsSavePlan(ed.state.data, ed.entries, ed.edits, { shippedMeta, lore: LORE });
        assert.ok(Object.keys(plan.sections).length > 0, 'texts change has a section to save');
        ed.state.data = plan.data;
        return ed.saver.save();
      },
      verify: d => d.overrides?.[roomId]?.params?.S?.[0] === text ? [] : [`text override ${roomId}`],
    };
  },
  // R-ROOMDATA-7: a Room save that adds a new scenery room AND edits the same room's art layer,
  // both naming a drawing the Art editor renames concurrently (ren_a for side 0, ren_b for side 1).
  roomscenery: (side) => {
    const roomId = side ? 'A17' : 'A16', sceneryId = side ? 'A6' : 'A5';
    const editRoom = side ? 'A2' : 'A1', drawing = side ? 'ren_b' : 'ren_a';
    const at = side ? [27, 20] : [26, 20], itemX = side ? 7 : 6, editX = side ? 4 : 3;
    return {
      prepare: base => {
        const data = clone(base), saver = roomSaver(() => data);
        data.rooms[roomId] = { name: `Scenery Room ${side}`, rects: [at.concat(1, 1)], map: borderedMap() };
        data.scenery[sceneryId] = { items: [item(itemX, 3, drawing)], tiles: {} };
        data.scenery[editRoom].items.push(item(editX, 9, drawing));
        return { data, saver };
      },
      save: async ed => saveRoomsEditor(ed.saver),
      verify: d => {
        const out = [];
        if (d.rooms?.[roomId]?.name !== `Scenery Room ${side}`) out.push(`scenery room ${roomId}`);
        if (!d.scenery?.[sceneryId]?.items?.some(it => it.x === itemX)) out.push(`new room scenery ${sceneryId}`);
        if (!d.scenery?.[editRoom]?.items?.some(it => it.x === editX)) out.push(`same-room art layer edit ${editRoom}`);
        return out;
      },
    };
  },
};

// R-ART-10: tests spawn tools/serve.mjs alongside the whole suite and other jobs; a starved
// child can take well over 8 s to answer its first ping. Keep finite but load-tolerant limits:
// 3000 readiness polls (5 min+) and a 180 s per-request timeout.
const HTTP_TIMEOUT_MS = 180000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});
const quietHistoryWarn = () => {
  const warn = console.warn;
  console.warn = (...a) => { if (/history snapshot failed/.test(String(a[0]))) return; warn(...a); };
  return () => { console.warn = warn; };
};
const routeFetch = port => {
  const native = globalThis.fetch;
  globalThis.fetch = (url, init) => native(new URL(String(url), `http://127.0.0.1:${port}`), init);
  return () => { globalThis.fetch = native; };
};
async function startSandbox(dir) {
  const { srv, port, up, log } = await startServe({ cwd: dir });
  assert.ok(up, `sandbox server starts${log() ? `: ${log().slice(0, 300)}` : ''}`);
  return { srv, port };
}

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
  mkdirSync(join(dir, 'tools/works'), { recursive: true });
  cpSync(join(ROOT, 'tools/works/rename-log.mjs'), join(dir, 'tools/works/rename-log.mjs'));
  cpSync(join(ROOT, 'tools/works/name-gens.mjs'), join(dir, 'tools/works/name-gens.mjs'));
  cpSync(join(ROOT, 'tools/works/work-keeping.mjs'), join(dir, 'tools/works/work-keeping.mjs'));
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

test('R-ROOMDATA-3/-4/-5/-6, R-ART-7: overlapping saves from every editor pair over many interleavings keep every entry', async () => {
  const dir = fastSandbox();
  const { srv, port } = await startSandbox(dir);
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  try {
    const kinds = Object.keys(ACTIONS);
    const interleavings = [
      ['both at once', (sa, sb) => Promise.all([sa(), sb()])],
      ['first then second', async (sa, sb) => [await sa(), await sb()]],
      ['second then first', async (sa, sb) => { const rb = await sb(); return [await sa(), rb]; }],
      ['staggered', async (sa, sb) => { const pa = sa(); await new Promise(r => setTimeout(r, 1)); return Promise.all([pa, sb()]); }],
    ];
    let rounds = 0, saves = 0;
    for (let i = 0; i < kinds.length; i++) {
      for (let j = i; j < kinds.length; j++) {
        const ta = kinds[i], tb = kinds[j];
        for (const [label, run] of interleavings) {
          resetSandbox(dir, baseline());
          const specA = ACTIONS[ta](0), specB = ACTIONS[tb](j === i ? 1 : 0);
          const ea = specA.prepare(baseline()), eb = specB.prepare(baseline());
          const [ra, rb] = await run(() => specA.save(ea, readDisk), () => specB.save(eb, readDisk));
          for (const [name, r] of [[ta, ra], [tb, rb]]) {
            const why = (r.errors || []).join('; ');
            assert.equal(r.ok, true, `${ta}/${tb} ${label}: ${name} save succeeds (${why})`);
            assert.equal(r.saved, true, `${ta}/${tb} ${label}: ${name} saved`);
            assert.deepEqual(r.conflicts, [], `${ta}/${tb} ${label}: different entries do not conflict for ${name}`);
            saves++;
          }
          const d = readDisk();
          const missing = [...specA.verify(d), ...specB.verify(d)];
          assert.deepEqual(missing, [], `${ta}/${tb} ${label}: every editor's entries survive`);
          assert.deepEqual(referenceProblems(d), [], `${ta}/${tb} ${label}: merged data keeps referential integrity`);
          assert.ok(d.sprites.bell_flayed && d.foes['1'], `${ta}/${tb} ${label}: baseline entries kept`);
          assert.ok(d.rooms.A9 && d.rooms.B9 && d.overrides.A1 && d.overrides.A5, `${ta}/${tb} ${label}: baseline rooms/overrides kept`);
          assert.ok(d.scenery.A1 && d.scenery.A2, `${ta}/${tb} ${label}: baseline art layers kept`);
          rounds++;
        }
      }
    }
    const expected = (kinds.length * (kinds.length + 1) / 2) * interleavings.length;
    assert.equal(rounds, expected, `every pair and interleaving ran (${rounds})`);
    assert.equal(saves, rounds * 2, `both saves of every round ran (${saves})`);
  } finally {
    restoreFetch();
    restoreWarn();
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

test('R-ROOMDATA-3/-4/-5/-6, R-ART-7: every editor save uses its shared real save path and base', () => {
  const common = srcOf('editor/shared/common.js');
  assert.match(common, /export function sectionSaver\(names, get\)/, 'the shared section saver exists');
  const paths = srcOf('editor/shared/save-paths.js');
  assert.match(paths, /sectionSaver\(\['rooms', 'overrides', 'doors', 'scenery'\], getData\)/, 'Room saver owns rooms/overrides/doors/scenery');
  assert.match(paths, /sectionSaver\(\['sprites', 'foes', 'blocks', 'reskins'\], getData\)/, 'Art saver owns drawings/foes/blocks/reskins');
  assert.match(paths, /sectionSaver\(\['rooms', 'overrides'\], getData\)/, 'Texts saver owns rooms/overrides');
  assert.match(paths, /sectionSaver\(\['foes'\], getData\)/, 'Enemies/Bosses saver owns foes');
  assert.match(paths, /renameSceneryForSave\(latest && latest\.scenery, renamed, renamedBlocks\)/, 'Art rename follow uses the rename scenery helper');
  assert.match(paths, /extraBase: \{ scenery: sc\.base \}/, 'Art rename sends the pre-rename scenery copy as its base');
  assert.match(paths, /saveSections\(\{ sprites \}, \{ base: \{ sprites: fresh\.sprites \}, deferWarnings: true \}\)/, 'cutPiece sends the sprites snapshot it loaded as base and defers warnings to its ready toast (V8-persistence-1)');
  assert.match(paths, /saveSections\(\{ sprites: \{ \.\.\.latest\.sprites, \[name\]: sprite \} \}, \{ base: \{ sprites: latest\.sprites \} \}\)/, 'copied drawing saves over the newest sprites base');
  assert.match(paths, /saveSections\(plan\.sections, plan\.opts\)/, 'merged work saves over the snapshot it was merged from');
  assert.match(paths, /opts: \{ base: mine \}/, 'merged work base is the loaded snapshot');
  const rooms = srcOf('editor/rooms/rooms.js');
  assert.match(rooms, /roomSaver\(\(\) => data\)/, 'Room editor saves through the shared Room saver');
  assert.match(rooms, /saveRoomsEditor\(saver\)/, 'Room editor save goes through its real save path');
  assert.match(rooms, /saveCutPiece\(fresh, nm, sprite\)/, 'cutPiece uses the real cut save path');
  assert.match(rooms, /data\.sprites = \(r\.sections && r\.sections\.sprites\) \|\| sprites/, 'cutPiece adopts the server merged sprites');
  assert.match(rooms, /saveWorkAddition\(plan\)/, 'Room addWork saves through the shared merged-work path');
  const texts = srcOf('editor/texts/texts.js');
  assert.match(texts, /textsSaver\(\(\) => data\)/, 'Texts editor saves through the shared Texts saver');
  assert.match(texts, /textsSavePlan\(data, entries, edits, \{ shippedMeta, lore: LORE \}\)/, 'Texts editor builds its save through the shared plan');
  const home = srcOf('editor/home/home.js');
  assert.match(home, /planWorkAddition\(mine, parsed\.data, \{ shipped \}\)/, 'Home add work merges through the shared plan');
  assert.match(home, /saveWorkAddition\(plan\)/, 'Home add work saves through the shared merged-work path');
  const artSrc = srcOf('editor/art/art.js');
  assert.match(artSrc, /artSaver\(\(\) => data\)/, 'Art editor saves through the shared Art saver');
  assert.match(artSrc, /saveArtEditor\(saver, latest, renamed, renamedBlocks, recreated\)/, 'Art editor saves through the shared real save path, naming drawings drawn again (R-ROOMDATA-14)');
  assert.match(artSrc, /renameEditorDrawing\(data, name, n, renamed, renamedBlocks, gone\)/, 'Art editor rename uses the shared rename action');
  assert.match(artSrc, /renameNeedsSaveFirst\(renamed, name, n\)[^\n]*\n[\s\S]{0,400}?await save\(\)/, 'Art editor saves between the steps of a swap (R-ART-23 r8)');
  const enemies = srcOf('editor/enemies/enemies.js');
  assert.match(enemies, /enemiesSaver\(\(\) => data\)/, 'Enemies editor merges foes');
  assert.match(enemies, /saveEnemiesEditor\(saver\)/, 'Enemies editor saves through its real save path');
  assert.match(enemies, /saveCopiedFoeAndDrawing\(saver, latest && latest\.sprites, data\.sprites\)/, 'Enemies editor copied foe+ drawing save together (ENT-16)');
  const bosses = srcOf('editor/bosses/bosses.js');
  assert.match(bosses, /bossesSaver\(\(\) => data\)/, 'Boss editor merges foes');
  assert.match(bosses, /saveBossesEditor\(saver\)/, 'Boss editor saves through its real save path');
  const history = srcOf('editor/shared/history.js');
  // PER-5: restore is a deliberate replacement of what the copy held, but through the merged
  // path (sections over the newest saved data as base) so work saved meanwhile is merged or
  // conflicted inside the server queue, never wiped by a baseless whole-data save.
  assert.match(history, /restoreSave\(target, newest\)/, 'History restore plans its merged save from the newest read');
  assert.match(history, /saveSections\(plan\.sections, \{ editor, base: plan\.base \}\)/, 'History restore sends sections with base (merged), not a whole-data replace');
});

test('all editor test fixtures drive the real save paths and pass the real map author gate once combined', async () => {
  const dir = fastSandbox();
  const { srv, port } = await startSandbox(dir);
  const restoreWarn = quietHistoryWarn(), restoreFetch = routeFetch(port);
  const readDisk = () => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
  let combined;
  try {
    resetSandbox(dir, baseline());
    for (const [type, mk] of Object.entries(ACTIONS)) {
      for (const side of [0, 1]) {
        const spec = mk(side), ed = spec.prepare(baseline());
        const r = await spec.save(ed, readDisk);
        assert.equal(r.ok, true, `${type}/${side} saves: ${(r.errors || []).join('; ')}`);
      }
    }
    combined = readDisk();
    assert.deepEqual(referenceProblems(combined), [], 'combined fixture keeps referential integrity');
  } finally {
    restoreFetch();
    restoreWarn();
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
  const checkDir = mkdtempSync(join(tmpdir(), 'jump-fixture-author-'));
  try {
    cpSync(join(ROOT, 'js'), join(checkDir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(checkDir, 'tools'), { recursive: true });
    writeFileSync(join(checkDir, 'js/works/custom-data.js'), dataFile(combined));
    const r = spawnSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: checkDir, encoding: 'utf8', timeout: 240000 });
    assert.equal(r.status, 0, `combined fixture passes author-works: ${r.stderr || r.stdout}`);
  } finally {
    rmSync(checkDir, { recursive: true, force: true });
  }
  assert.ok(existsSync(join(ROOT, 'js/works/room-maps.js')));
});
