// V5-persistence-4: Import brings a file into your own work, so it refuses only what saving that
// work would refuse. The Room editor's own Export of a half-finished room (a boss gate that does
// not seal yet) used to come back as "broken shared map". The quality rules now come back as
// warnings on import; sharing and merge-editor-data.mjs stay strict (LEAD-2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { customRoomIds } from '../../js/works/custom/custom.js';
import { parseShareFile, roomReplacementErrors, validateShareData } from '../../editor/shared/share.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const taken = new Set([...Object.keys(RECTS), ...customRoomIds()]);
const ID = Array.from({ length: 91 }, (_, i) => `A${i + 9}`).find(id => !taken.has(id));
const shipped = Object.keys(RECTS).filter(id => !customRoomIds().includes(id));
const KNOWN = { shippedRooms: shipped, knownRooms: shipped };

function roomMap(tiles = []) {
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) =>
    (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')));
  for (const [c, r, ch] of tiles) g[r][c] = ch;
  return g.map(l => l.join(''));
}
const room = (tiles, more = {}) => ({ name: 'Unfinished', rects: [[30, 30, 1, 1]], map: roomMap(tiles), params: {}, ...more });
const dot = { palette: { '.': null, a: '#ffca42' }, frames: [['aa', 'aa']], fps: 6 };
const foe = more => ({ name: 'Half Done', base: 'charger', hp: 20, ...more });
const inRoom = [3, CH - 3, '3'];
const picture = more => ({ sprites: { dot }, scenery: { [ID]: { items: [{ art: 'dot', layer: 'back', x: 40, y: 40, ...more }] } } });

// Work in progress that saves with a warning. Each one must import.
const UNFINISHED = {
  'a boss gate that does not seal yet': { rooms: { [ID]: room([[5, 14, 'G']]) } },
  'a foe boxed in by rock': { rooms: { [ID]: room([[4, 14, '#'], [5, 14, 'c'], [6, 14, '#']]) } },
  'a plain enemy over 99 health': { foes: { 3: foe({ hp: 200 }) } },
  'an enemy of an unknown kind': { foes: { 3: foe({ tier: 'huge' }) } },
  'an unknown enemy reward': { foes: { 3: foe({ reward: 'gold' }) } },
  'a dormant health below 1': { foes: { 3: foe({ hpDormant: -1 }) } },
  'a borrowed wall from no room': { scenery: { [ID]: { likeWall: 'Z9' } } },
  'a borrowed wall that is no name': { scenery: { [ID]: { likeWall: 5 } } },
  'an unknown borrowed-wall fit': { scenery: { [ID]: { likeWall: 'A2', likeWallFit: 'zigzag' } } },
  'a downward spacing that is no number': picture({ repeatY: 'x' }),
  'an unknown picture fit': picture({ fit: 'zigzag' }),
  'a repeat spacing below 1': picture({ repeat: 0.5 }),
  'a fight plan with an unknown move': { foes: { 3: foe({ boss: true, fight: { phases: [{ from: 1, moves: [{ move: 'bogus' }] }] } }) } },
  'a fight plan with no phases yet': { foes: { 3: foe({ boss: true, fight: { phases: [] } }) } },
  'a tuned placement out of range': { foes: { 3: foe() }, rooms: { [ID]: room([inRoom], { foeParams: { 3: [{ hp: 5000 }] } }) } },
  'a tuning list longer than the placements': { foes: { 3: foe() }, rooms: { [ID]: room([inRoom], { foeParams: { 3: [{}, {}] } }) } },
};
const work = part => ({ ...EMPTY, ...part, rooms: { [ID]: room([]), ...part.rooms } });

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-import-saves-'));
  for (const d of ['js', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
  return {
    saves(data) {
      writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
      const r = spawnSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
      return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}` };
    },
    done: () => rmSync(dir, { recursive: true, force: true }),
  };
}

test('import accepts, with a warning, everything a save accepts with a warning', () => {
  const s = sandbox();
  try {
    for (const [what, part] of Object.entries(UNFINISHED)) {
      const data = work(part);
      const saved = s.saves(data);
      assert.ok(saved.ok, `${what}: the save accepts it:\n${saved.out}`);
      assert.match(saved.out, /^warning: /m, `${what}: the save warns`);
      const file = JSON.stringify(data, null, 1); // exactly what the Room editor's Export downloads
      const back = parseShareFile(file, { ...KNOWN, importing: true });
      assert.ok(back.ok, `${what}: your own export imports again: ${(back.errors || []).join(' | ')}`);
      assert.ok(back.warnings.length, `${what}: and the import says what is unfinished`);
      // Sharing for others and the merge tool keep refusing it.
      assert.equal(parseShareFile(file, KNOWN).ok, false, `${what}: strict reading refuses`);
      assert.ok(validateShareData(data, KNOWN).length, `${what}: share validation refuses`);
    }
  } finally { s.done(); }
});

test('import reads an empty (null) field as unset, as the save does', () => {
  const data = work({
    rooms: { [ID]: room([inRoom], { params: null, entries: null }) },
    foes: { 3: foe({ name: null, sprite: null }) },
    sprites: { dot: { ...dot, fps: null } },
    scenery: { [ID]: { sky: null, likeWall: null, likeWallFit: null, items: [{ art: 'dot', layer: 'back', x: 40, y: 40, fit: null, fps: null }] } },
  });
  const s = sandbox();
  try {
    const saved = s.saves(data);
    assert.ok(saved.ok, saved.out);
    const back = parseShareFile(JSON.stringify(data), { ...KNOWN, importing: true });
    assert.ok(back.ok, (back.errors || []).join(' | '));
  } finally { s.done(); }
});

test('import still refuses real breakage, which a save refuses too', () => {
  const broken = {
    'an unknown tile': { rooms: { [ID]: room([[5, 5, '?']]) } },
    'a door to nowhere': { doors: [[ID, 'Z9']] },
    'a plain enemy with no behaviour': { foes: { 3: { name: 'x', base: 'nope' } } },
    'a mini-boss over 999 health': { foes: { 3: foe({ tier: 'mini', hp: 5000 }) } },
    'a picture with no place': picture({ x: 'x' }),
  };
  const s = sandbox();
  try {
    for (const [what, part] of Object.entries(broken)) {
      const data = work(part);
      assert.equal(s.saves(data).ok, false, `${what}: the save refuses it`);
      assert.equal(parseShareFile(JSON.stringify(data), { ...KNOWN, importing: true }).ok, false, `${what}: and so does import`);
    }
  } finally { s.done(); }
});

test('Replace is offered for an unfinished file, and every editor import asks for import rules', () => {
  const data = work(UNFINISHED['a boss gate that does not seal yet']);
  assert.deepEqual(roomReplacementErrors(EMPTY, data, { shippedRooms: shipped }), []);
  for (const file of ['editor/rooms/rooms.js', 'editor/home/home.js', 'editor/art/art.js'])
    assert.match(readFileSync(join(ROOT, file), 'utf8'), /parseShareFile\(text, \{\s*importing: true/, file);
});
