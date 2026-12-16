// Campaign 7 editor findings E7-7..E7-12 (editor-b): preview/author gate agreement for
// scenery flags, mergeWork robustness on broken rects / room ids / top-level keys, huge
// rects in the shared-wall check, share stripping of frame/map rows, personal data in an
// imported drawing's `kind`, and the Studio finder thumbnail on a frameless drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateShareData, buildShareFile, parseShareFile, stripPersonal } from '../../editor/shared/share.js';
import { mergeWork } from '../../editor/shared/merge.js';
import * as L from '../../editor/art/art-logic.js';
import { frameCanvas } from '../../editor/shared/common.js';
import { CUSTOM } from '../../js/works/custom/custom.js';
import { checkArt } from '../../tools/works/custom-apply.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');
const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const plainMap = () => ['#'.repeat(30), ...Array.from({ length: 15 }, () => '#' + '.'.repeat(28) + '#'), '#'.repeat(30)];

// --- E7-7: hideSky/hideWall non-booleans: preview and author gates must agree --------------

test('E7-7: hideSky/hideWall/edgeShadows non-booleans are refused by both gates', () => {
  const old = CUSTOM.scenery;
  try {
    for (const flag of ['hideSky', 'hideWall', 'edgeShadows']) {
      for (const v of ['yes', 1, null]) {
        const d = { ...empty(), scenery: { A2: { [flag]: v, items: [], tiles: {} } } };
        assert.ok(validateShareData(d, { shippedRooms: ['A2'] }).length, `share gate refuses ${flag}=${JSON.stringify(v)}`);
        const errors = [];
        CUSTOM.scenery = { A2: { [flag]: v, items: [], tiles: {} } };
        checkArt({ A2: { w: 60, h: 17 } }, errors);
        assert.ok(errors.some(e => e.includes(`${flag} must be true or false`)), `author gate refuses ${flag}=${JSON.stringify(v)}: ${JSON.stringify(errors)}`);
      }
      const good = { ...empty(), scenery: { A2: { [flag]: true, items: [], tiles: {} } } };
      assert.deepEqual(validateShareData(good, { shippedRooms: ['A2'] }), [], `share gate accepts ${flag}=true`);
      const errors = [];
      CUSTOM.scenery = { A2: { [flag]: true, items: [], tiles: {} } };
      checkArt({ A2: { w: 60, h: 17 } }, errors);
      assert.deepEqual(errors, [], `author gate accepts ${flag}=true`);
    }
  } finally { CUSTOM.scenery = old; }
});

// --- E7-8: mergeWork never crashes on broken rects, drops invalid ids and extra keys -------

test('E7-8: mergeWork leaves out broken rect entries with a note instead of throwing', () => {
  const mine = { ...empty(), rooms: { A9: { name: 'Mine', rects: [[7, 10, 1, 1]], map: ['...'] } } };
  for (const rects of [[null], [[0, 0, 1, 1], null], [undefined], [[7, 10, 1, 1], null], [[null]]]) {
    const theirs = { rooms: { B9: { name: 'T', rects, map: ['...'] } } };
    let r;
    assert.doesNotThrow(() => { r = mergeWork(structuredClone(mine), structuredClone(theirs), { shipped: [] }); }, `rects=${JSON.stringify(rects)}`);
    assert.ok(!JSON.stringify(r.data).includes('null,'), 'no null rect stored');
    for (const id of Object.keys(r.data.rooms)) assert.ok(/^[ABC][0-9]{1,2}$/.test(id), `kept room id ${id} is valid`);
  }
  // All-broken rects: the room is left out with a note, and mine is untouched.
  const dropped = mergeWork(structuredClone(mine), { rooms: { B9: { name: 'T', rects: [null], map: ['...'] } } }, { shipped: [] });
  assert.equal(dropped.data.rooms.B9, undefined, 'room with no usable rects is left out');
  assert.equal(dropped.data.rooms.A9.name, 'Mine');
  assert.match(dropped.notes.join('\n'), /B9/);
  // A usable rect alongside a broken one: the room is kept with only the usable rect.
  const kept = mergeWork(structuredClone(mine), { rooms: { B9: { name: 'T', rects: [[20, 20, 1, 1], null], map: ['...'] } } }, { shipped: [] });
  assert.deepEqual(kept.data.rooms.B9.rects, [[20, 20, 1, 1]]);
  // Overlapping broken rects must not throw either (the overlap path destructured them).
  const overlap = mergeWork(structuredClone(mine), { rooms: { B9: { name: 'T', rects: [[7, 10, 1, 1], null], map: ['...'] } } }, { shipped: [] });
  assert.equal(overlap.data.rooms.A9.name, 'Mine');
});

test('E7-8: mergeWork drops invalid room ids (and their doors) with notes, keeps gate-valid A0', () => {
  for (const id of ['A100', 'D5', 'a9', 'XYZ', 'A9x']) {
    const r = mergeWork(empty(), { rooms: { [id]: { name: 'T', rects: [[1, 1, 1, 1]], map: ['...'] } }, doors: [[id, 'A1', {}]] }, { shipped: [] });
    assert.deepEqual(Object.keys(r.data.rooms), [], `${id} dropped`);
    assert.ok(!r.data.doors.some(d => d.includes(id)), `${id} door dropped`);
    assert.match(r.notes.join('\n'), new RegExp(id), `note names ${id}`);
  }
  // A0 matches the room-id pattern both gates accept (customRoomIds / share ROOM_ID_RE).
  const a0 = mergeWork(empty(), { rooms: { A0: { name: 'T', rects: [[1, 1, 1, 1]], map: ['...'] } } }, { shipped: [] });
  assert.deepEqual(Object.keys(a0.data.rooms), ['A0'], 'A0 is gate-valid and kept');
  // Invalid ids in overrides/scenery are dropped too.
  const r = mergeWork(empty(), { overrides: { XYZ: { map: ['x'] } }, scenery: { A100: { items: [] } } }, { shipped: [] });
  assert.deepEqual(r.data.overrides, {});
  assert.deepEqual(r.data.scenery, {});
});

test('E7-8: mergeWork output holds only the editor-data keys (mine extras are not carried)', () => {
  const mine = { ...empty(), junkExtra: { secret: 1 }, sprites: { tree: { palette: { '.': null, a: '#111111' }, frames: [['aa']] } } };
  const r = mergeWork(mine, { junkTheirs: 2, sprites: { rock: { palette: { '.': null, a: '#222222' }, frames: [['aa']] } } }, { shipped: [] });
  assert.deepEqual(Object.keys(r.data).sort(), ['blocks', 'doors', 'foes', 'overrides', 'reskins', 'rooms', 'scenery', 'sprites', 'version']);
  assert.ok(r.data.sprites.rock, "theirs' drawing still added");
});

// --- E7-9: enormous rects must not freeze the shared-wall check ----------------------------

test('E7-9: validateShareData refuses enormous rects quickly (no materialised wall range)', () => {
  const H = 100000000;
  const data = { version: 1, rooms: { A9: { name: 'A', rects: [[60, 0, 1, H]], map: [] }, B9: { name: 'B', rects: [[61, 0, 1, H]], map: [] } }, overrides: {}, doors: [['A9', 'B9', {}]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  const t0 = Date.now();
  const errors = validateShareData(data, {});
  const elapsed = Date.now() - t0;
  assert.ok(errors.length, 'enormous rooms are refused (wrong map size)');
  assert.ok(elapsed < 2000, `validation took ${elapsed}ms (a materialised wall cells array took ~6s)`);
  // parseShareFile (the browser import path) must also refuse quickly, not hang.
  const t1 = Date.now();
  const parsed = parseShareFile(JSON.stringify(data));
  assert.equal(parsed.ok, false);
  assert.ok(Date.now() - t1 < 2000, 'parseShareFile is quick too');
});

test('E7-9: ordinary shared-wall door checks still work after the arithmetic change', () => {
  const d = {
    ...empty(),
    rooms: {
      A9: { name: 'A', rects: [[60, 60, 1, 1]], map: plainMap() },
      B9: { name: 'B', rects: [[61, 60, 1, 1]], map: plainMap() },
    },
    doors: [['A9', 'B9', {}]],
  };
  assert.deepEqual(validateShareData(structuredClone(d), {}), [], 'a proper door on a one-cell wall passes');
  const bad = structuredClone(d); bad.doors = [['A9', 'B9', { cell: 9 }]];
  assert.match(validateShareData(bad, {}).join('\n'), /cell 9 is not a screen/);
});

// --- E7-10: share stripping must not corrupt frame rows / map rows -------------------------

test('E7-10: buildShareFile keeps a path-looking frame row intact and the file reopens', () => {
  const data = { ...empty(), sprites: {
    weird: { palette: { '.': null, '/': '#ff0000', h: '#00ff00', o: '#0000ff', m: '#111111', e: '#222222', a: '#333333', b: '#444444', c: '#555555' }, frames: [['/home/abbb', 'aaaaaaaaaa']], fps: 6 },
  } };
  const built = buildShareFile(data, { name: 'x' });
  assert.deepEqual(built.data.sprites.weird.frames, [['/home/abbb', 'aaaaaaaaaa']], 'frame row passes through exactly');
  const parsed = parseShareFile(JSON.stringify(built));
  assert.equal(parsed.ok, true, `reparse succeeds: ${JSON.stringify(parsed.errors)}`);
  assert.deepEqual(parsed.data.sprites.weird.frames, [['/home/abbb', 'aaaaaaaaaa']]);
});

test('E7-10: stripPersonal leaves map rows alone but still strips names', () => {
  assert.deepEqual(stripPersonal({ A9: { map: ['/home/abbb', '..........'] } }), { A9: { map: ['/home/abbb', '..........'] } });
  assert.equal(stripPersonal('by bob@example.com'), 'by', 'ordinary text is still stripped');
  assert.deepEqual(stripPersonal({ name: 'bob@example.com' }), { name: '' });
});

// --- E7-11: a single drawing's kind must not carry personal data into saved work -----------

test("E7-11: importArtSections does not carry a personal-data kind into the saved drawing", () => {
  const drawing = { palette: { '.': null, a: '#111111' }, frames: [['aa', 'aa']], kind: 'bob@example.com /home/bob/secret' };
  const r = L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, drawing);
  assert.equal(r.imported, 1, 'the drawing itself imports');
  const kind = r.sprites.imported.kind || '';
  assert.ok(!kind.includes('@') && !kind.includes('/home'), `kind cleaned: ${JSON.stringify(kind)}`);
  // A plain kind survives untouched.
  const plain = L.importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { ...drawing, kind: 'enemy' });
  assert.equal(plain.sprites.imported.kind, 'enemy');
  // The Art editor's single-drawing fallback (the only path that skipped stripping) cleans too.
  assert.match(srcOf('editor/art/art.js'), /stripPersonal\(raw\)/, 'art.js fallback strips personal data before import');
});

// --- E7-12: frameCanvas tolerates a drawing with no frames ---------------------------------

test('E7-12: frameCanvas returns a blank canvas for a frameless/broken drawing instead of throwing', () => {
  const prev = globalThis.document;
  globalThis.document = {
    createElement(name) {
      assert.equal(name, 'canvas');
      return {
        width: 0, height: 0,
        getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }),
      };
    },
  };
  try {
    for (const sprite of [{ kind: 'enemy' }, { frames: null }, { frames: 'nope' }, { frames: [] }, null, undefined]) {
      const c = frameCanvas(sprite, 0);
      assert.ok(c && c.width >= 1 && c.height >= 1, `blank canvas for ${JSON.stringify(sprite)}`);
    }
    const good = frameCanvas({ palette: { '.': null, a: '#111111' }, frames: [['aa', 'aa']] }, 0);
    assert.equal(good.width, 2);
    assert.equal(good.height, 2);
  } finally {
    if (prev === undefined) delete globalThis.document; else globalThis.document = prev;
  }
});
