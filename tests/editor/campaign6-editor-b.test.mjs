// Campaign 6 editor findings E6-7..E6-12: the preview gate (editor/shared/share.js), the
// author/save gate (tools/works/custom-apply.mjs via tools/works/author-works.mjs in a
// throwaway copy), the Art editor import (editor/art/art-logic.js), the Text editor logic
// (editor/texts/texts-core.js) and the Enemies editor (editor/enemies/enemies.js) must agree
// and must not silently lose or rewrite valid data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateShareData, stripPersonal } from '../../editor/shared/share.js';
import { importArtSections } from '../../editor/art/art-logic.js';
import { collectTexts } from '../../editor/texts/texts-core.js';
import { normalizeFoe, foeToSave } from '../../editor/enemies/enemies.js';
import { mergeWork } from '../../editor/shared/merge.js';
import { RECTS } from '../../js/works/world/layout.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const SHIPPED = Object.keys(RECTS);
const OPTS = { shippedRooms: SHIPPED, knownRooms: SHIPPED, knownSprites: [], knownBlocks: [], knownFoes: [], knownWorldStarts: [] };
const ART = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });

// The author tool in a throwaway copy of js/ + tools/ (the custom.test.mjs pattern).
function authorCheck(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-c6b-'));
  try {
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
    try {
      const out = execFileSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
      return { ok: true, out };
    } catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
}

test('E6-7: non-array scenery items are refused by the author gate, not silently dropped (and mergeWork names them)', () => {
  const data = { ...structuredClone(EMPTY), scenery: { A2: { items: 'oops', tiles: 5 } } };
  // The preview gate already refuses this shape.
  assert.ok(validateShareData(data, OPTS).length > 0, 'preview gate refuses non-array scenery items');
  const r = authorCheck(data);
  assert.equal(r.ok, false, `author gate refuses: ${r.out}`);
  assert.match(r.out, /scenery A2.*items must be a list/);
  assert.match(r.out, /scenery A2.*tiles must be a list of named blocks/);
  // Merging the same shape in names what was left out instead of silently emptying it.
  const m = mergeWork(structuredClone(EMPTY), structuredClone(data));
  assert.deepEqual(m.data.scenery.A2.items, []);
  assert.ok(m.notes.some(n => /A2/.test(n) && /picture|items/i.test(n)), `merge notes name the dropped pictures: ${JSON.stringify(m.notes)}`);
});

test('E6-8: drawings over 512x512 are refused by the preview gate, the author gate and the Art import', () => {
  const wide = { palette: { '.': null, a: '#111111' }, frames: [Array(513).fill('a'.repeat(513))], fps: 6 };
  const tall = { palette: { '.': null, a: '#111111' }, frames: [Array.from({ length: 513 }, () => 'aa')], fps: 6 };
  for (const [label, spr] of [['wide', wide], ['tall', tall]]) {
    const data = { ...structuredClone(EMPTY), sprites: { huge: spr } };
    assert.ok(validateShareData(data, OPTS).some(e => /huge/.test(e) && /512/.test(e)), `preview refuses ${label} drawing`);
    const imp = importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} }, { sprites: { huge: structuredClone(spr) } });
    assert.equal(Object.hasOwn(imp.sprites, 'huge'), false, `Art import leaves out ${label} drawing`);
    assert.ok(imp.notes.some(n => /huge/.test(n)), `Art import names the ${label} drawing`);
  }
  const r = authorCheck({ ...structuredClone(EMPTY), sprites: { huge: wide } });
  assert.equal(r.ok, false, `author gate refuses 513-wide drawing: ${r.out}`);
  assert.match(r.out, /drawing huge.*512/);
  // Exactly 512 is the documented limit and still passes the preview gate.
  const max = { palette: { '.': null, a: '#111111' }, frames: [['a'.repeat(512)]], fps: 6 };
  assert.deepEqual(validateShareData({ ...structuredClone(EMPTY), sprites: { max } }, OPTS), []);
});

test('E6-9: uppercase reskin targets are refused by every gate (the game only looks up lower-case)', () => {
  const data = { ...structuredClone(EMPTY), sprites: { myeye: ART('#123456') }, reskins: { WK_EYE: 'myeye' } };
  assert.ok(validateShareData(data, OPTS).some(e => /WK_EYE/.test(e)), 'preview gate refuses WK_EYE');
  const r = authorCheck(data);
  assert.equal(r.ok, false, `author gate refuses WK_EYE: ${r.out}`);
  assert.match(r.out, /reskin WK_EYE/);
  const imp = importArtSections({ sprites: {}, foes: {}, blocks: {}, reskins: {} },
    { sprites: { myeye: ART('#123456') }, reskins: { WK_EYE: 'myeye', wk_eye: 'myeye' } });
  assert.deepEqual(imp.reskins, { wk_eye: 'myeye' }, 'Art import keeps the lower-case target and leaves out the upper-case one');
  const m = mergeWork(structuredClone(EMPTY), structuredClone(data));
  assert.equal(Object.hasOwn(m.data.reskins, 'WK_EYE'), false, 'merge leaves out an upper-case reskin target');
  assert.ok(m.notes.some(n => /WK_EYE/.test(n)), `merge notes name the dropped reskin: ${JSON.stringify(m.notes)}`);
  // Control: the lower-case target the game actually looks up still passes.
  assert.deepEqual(validateShareData({ ...structuredClone(EMPTY), sprites: { myeye: ART('#123456') }, reskins: { wk_eye: 'myeye' } }, OPTS), []);
});

test('E6-10: collectTexts never throws on malformed maps or null data and lists what it can', () => {
  const meta = { shippedMaps: { A1: ['S'] }, shippedMeta: {}, lore: {}, npcs: {} };
  // null top-level data (the Writing page boot path).
  assert.doesNotThrow(() => collectTexts({ ...meta, data: null }));
  assert.doesNotThrow(() => collectTexts({ ...meta, data: undefined }));
  // Non-string map rows are skipped; the string row still yields its signs.
  const es = collectTexts({ ...meta, data: { rooms: { A9: { name: 5, map: [123, null, 'S.S', 42], params: { S: 'bare string' } } } } });
  const a9 = es.filter(e => e.room === 'A9');
  assert.equal(a9.length, 2, 'both signs on the one good row are listed');
  assert.equal(a9[0].text, 'bare string');
  assert.equal(typeof a9[0].roomName, 'string', 'a numeric room name falls back to the room id');
  assert.equal(a9[0].roomName, 'A9');
  // A map that is not a list of rows at all yields no entries for that room, not a crash.
  assert.doesNotThrow(() => collectTexts({ ...meta, data: { rooms: { A9: { map: 'SSS', params: null } } } }));
  assert.doesNotThrow(() => collectTexts({ ...meta, data: { rooms: { A9: null } } }));
  assert.doesNotThrow(() => collectTexts({ shippedMaps: null, shippedMeta: null, lore: null, npcs: null, data: null }));
});

test('E6-11/ENT-1: editing one foe field keeps its speed; health follows the tier cap editors, gate and game share', () => {
  // E6-11 kept a plain enemy's hp 500 because the gate allowed 1-999 — but the game silently
  // played 99 (roles.js capped non-bosses), so the editor was preserving a number the game
  // never used. ENT-1 makes one cap rule everywhere: enemy 99, mini/boss 999.
  const old = { name: 'Tank', base: 'bulwark', hp: 500, sprite: 'x', size: 2, speed: 1.25, damage: 2 };
  const afterNameEdit = foeToSave(old, { ...normalizeFoe(old), name: 'Tank II' });
  assert.equal(afterNameEdit.name, 'Tank II');
  assert.equal(afterNameEdit.hp, 99, 'a plain enemy is capped at 99 everywhere (make it mini/boss for 999)');
  assert.equal(afterNameEdit.speed, 1.25, 'a name-only edit keeps speed 1.25 (no rounding to the slider step)');
  assert.equal(normalizeFoe(old).hp, 99);
  assert.equal(normalizeFoe(old).speed, 1.25);
  const bossFoe = { ...old, boss: true };
  assert.equal(foeToSave(bossFoe, { ...normalizeFoe(bossFoe), name: 'Tank II' }).hp, 500, 'as a boss, 500 is within the cap and a name edit keeps it');
  assert.equal(normalizeFoe({ ...old, tier: 'mini' }).hp, 500, 'as a mini-boss too');
  assert.equal(foeToSave(bossFoe, { ...normalizeFoe(bossFoe), boss: false }).hp, 99, 'dropping to plain enemy applies the enemy cap');
  // Values outside the author gate are still brought inside it (by tier cap).
  assert.equal(normalizeFoe({ hp: 5000, speed: 3 }).hp, 99, 'plain enemy cap');
  assert.equal(normalizeFoe({ hp: 5000, speed: 3, boss: true }).hp, 999, 'boss cap');
  assert.equal(normalizeFoe({ hp: 5000, speed: 3 }).speed, 2);
  assert.equal(normalizeFoe({ hp: 0, speed: 0.1 }).hp, 1);
  assert.equal(normalizeFoe({ hp: 0, speed: 0.1 }).speed, 0.5);
  assert.equal(normalizeFoe({}).hp, 3, 'missing health keeps its plain default');
  assert.equal(normalizeFoe({}).speed, 1, 'missing speed keeps its plain default');
});

test('E6-12: stripPersonal removes UNC and Documents-style Windows paths but keeps ordinary text', () => {
  assert.equal(stripPersonal('\\\\server\\share\\bob\\file'), '');
  assert.equal(stripPersonal('Documents\\JUMP-work\\my-work.json'), '');
  assert.equal(stripPersonal('keep Documents\\JUMP-work\\my-work.json please'), 'keep please');
  assert.equal(stripPersonal('see \\\\server\\share\\bob\\file end'), 'see end');
  assert.deepEqual(stripPersonal({ p: 'Documents\\JUMP-work\\my-work.json', keep: 'home movie' }), { p: '', keep: 'home movie' });
  // Ordinary strings with no path in them pass through exactly.
  for (const s of ['home movie', 'aa/bb', '#fffbd5', 'room at 3,4', '####....']) assert.equal(stripPersonal(s), s, `kept: ${s}`);
  // The common forms stay stripped.
  assert.equal(stripPersonal('C:\\Users\\bob\\secret\\file.json'), '');
  assert.equal(stripPersonal('by bob@example.com'), 'by');
});
