// What the Room editor takes for the game's own, when room-maps.js is built from saved work:
// repainted shipped rooms and editor doors must not pass for shipped tiles or shipped doors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { shippedRoomMaps, builtInDoors } from '../../editor/rooms/built-work.js';
import { setOverrideMap } from '../../editor/rooms/room-edits.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };

// The author tool run on `data` in a throwaway copy of js/ and tools/.
async function build(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-shipped-'));
  try {
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
    execFileSync(process.execPath, ['tools/works/author-works.mjs'], { cwd: dir, stdio: 'pipe' });
    const file = join(dir, 'js/works/room-maps.js');
    return { ...(await import(`${pathToFileURL(file).href}?t=${Math.random()}`)), text: readFileSync(file, 'utf8') };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// A one-screen room of your own west of A1, with a door into it.
const map = Array.from({ length: 17 }, (_, r) => (r === 0 || r >= 15) ? '#'.repeat(30) : `#${'.'.repeat(28)}#`);
const annex = { rooms: { A9: { name: 'Annex', rects: [[0, 10, 1, 1]], map, params: {} } }, doors: [['A1', 'A9', {}]] };
let plain = null;
const untouched = async () => (plain ||= await build(EMPTY));

test('shipped maps: with nothing made here the built module has no extra table', async () => {
  const built = await untouched();
  assert.doesNotMatch(built.text, /SHIPPED_MAPS/);
  assert.deepEqual(shippedRoomMaps(built), built.MAPS);
});

test('shipped maps: a removed editor door leaves no hole and no locked door behind (V5-beginner-2)', async () => {
  const before = await untouched();
  const built = await build({ ...EMPTY, ...annex });
  assert.notDeepEqual(built.MAPS.A1, before.MAPS.A1, 'the game carves the door');
  const view = shippedRoomMaps(built);
  for (const id of Object.keys(before.MAPS)) assert.deepEqual(view[id], before.MAPS[id], `${id}: the editor paints on the untouched room`);
  assert.deepEqual(builtInDoors(built.DOOR_TABLE, 'A1'), before.DOOR_TABLE.A1, 'only the doors of the game are "shipped"');
  assert.deepEqual(builtInDoors(built.DOOR_TABLE, 'A9'), [], 'a room of your own has no shipped door');
});

test('shipped maps: undoing a paint in a repainted room keeps the repaint', async () => {
  const before = await untouched();
  const ledge = before.MAPS.A1.slice();
  ledge[5] = `${ledge[5].slice(0, 9)}#####${ledge[5].slice(14)}`;
  assert.notDeepEqual(ledge, before.MAPS.A1);
  for (const extra of [{}, annex]) {
    const built = await build({ ...EMPTY, ...extra, overrides: { A1: { map: ledge } } });
    const view = shippedRoomMaps(built);
    assert.deepEqual(view.A1, before.MAPS.A1, 'the shipped A1, not the repaint');
    // Undo puts the saved repaint back into the grid: it is still a change worth keeping.
    const overrides = { A1: { map: ledge.slice() } };
    setOverrideMap(overrides, 'A1', ledge, view.A1);
    assert.deepEqual(overrides.A1 && overrides.A1.map, ledge);
  }
});
