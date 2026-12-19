// Wave 4 (V2-coverage-2/3/4/8/9/10/11): Finder Esc closes with a query, ? reaches the Studio
// from inside a frame, destructive actions use the shared custom dialog (no native
// confirm()/prompt() left in the converted surfaces), the Finder ranks the user's own work
// first, cancelled file choosers say so quietly in Home and Rooms alike, clearing an enemy
// name says it will be called Enemy, and Play-data sections head their source files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex, search } from '../../editor/studio/search.js';

const src = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('V2-coverage-2: Finder Esc closes the dialog even with a query typed', () => {
  const studio = src('editor/studio/studio.js');
  assert.match(studio, /#findInput.*Escape|Escape.*#finder.*close|e\.key === 'Escape'\) \{ e\.preventDefault\(\); \$\('#finder'\)\.close\(\)/, 'input Esc handler closes the finder');
});

test('V2-coverage-3: ? inside a frame is forwarded to the Studio keys list', () => {
  const embed = src('editor/shared/embed.js');
  assert.match(embed, /studio:keys/, 'embed posts studio:keys');
  assert.match(embed, /e\.key === '\?'[\s\S]{0,200}studio:keys/, '? forwards when not typing');
  assert.match(embed, /closest\('input, textarea, select/, 'typing in a field is not hijacked');
  assert.match(src('editor/studio/studio.js'), /studio:keys/, 'the Studio answers with the keys dialog');
});

test('V2-coverage-8: the Finder ranks your own work above a shipped room on a name match', () => {
  const data = {
    rooms: {}, // Bell Chapel is shipped (in the rooms map below), not the user's
    sprites: { bell_flayed: { palette: { '.': null, a: '#fff' }, frames: [['a']] } },
    foes: { 1: { name: 'Bell Ringer', base: 'crawler', hp: 4, sprite: 'bell_flayed' } },
  };
  const idx = buildIndex(data, { C13: 'Bell Chapel', A1: 'Wake Cradle' });
  const r = search(idx, 'bell');
  assert.ok(r.length >= 3, `bell matches room, drawing and foe (${r.map(x => x.id).join(',')})`);
  const roomAt = r.findIndex(x => x.id === 'C13');
  const ownAt = Math.min(...r.flatMap((x, i) => (x.kind === 'drawing' || x.kind === 'enemy' || x.kind === 'boss' ? [i] : [])));
  assert.ok(ownAt < roomAt, `own work (index ${ownAt}) before Bell Chapel (index ${roomAt}): ${r.map(x => `${x.kind}:${x.id}`).join(' ')}`);
  const ownRoom = buildIndex({ rooms: { A9: { name: 'Bell Room' } }, sprites: {}, foes: {} }, { C13: 'Bell Chapel' });
  assert.equal(search(ownRoom, 'bell')[0].id, 'A9', 'your own room also outranks the shipped Bell Chapel');
});

test('V2-coverage-4: no native confirm()/prompt() remains on the converted surfaces', () => {
  const converted = [
    'editor/bosses/bosses.js', 'editor/enemies/enemies.js', 'editor/home/home.js',
    'editor/rooms/copy-paste.js', 'editor/rooms/room-templates-ui.js',
  ];
  for (const p of converted) {
    const text = src(p).replace(/confirmAction/g, '').replace(/promptAction/g, '');
    assert.doesNotMatch(text, /(?<![\w.])confirm\(/, `${p} has no native confirm()`);
    assert.doesNotMatch(text, /(?<![\w.])prompt\(/, `${p} has no native prompt()`);
  }
  const rooms = src('editor/rooms/rooms.js').replace(/confirmAction/g, '').replace(/promptAction/g, '');
  // rooms.js keeps ONE bare confirm() call: its own local new-room dialog function, not the
  // native dialog (verified by the arg-less call); every destructive native call is gone.
  assert.doesNotMatch(rooms, /confirm\(`|confirm\('/, 'rooms.js destructive confirms are custom dialogs');
  assert.doesNotMatch(rooms, /(?<![\w.])prompt\(/, 'rooms.js has no native prompt()');
  const dialog = src('editor/shared/confirm-dialog.js');
  assert.match(dialog, /export function confirmAction/, 'the shared confirm exists');
  assert.match(dialog, /export function promptAction/, 'the shared prompt exists');
  assert.match(dialog, /danger/, 'danger styling for destructive actions');
});

test('V2-coverage-9: a cancelled file chooser says nothing changed, in Home and Rooms alike', () => {
  assert.match(src('editor/home/home.js'), /No file picked — nothing changed/, 'Home feedback');
  assert.match(src('editor/rooms/rooms.js'), /No file picked — nothing changed/, 'Rooms feedback uses the same words');
});

test('V2-coverage-10: clearing an enemy or boss name says plainly what it will be called', () => {
  const enemies = src('editor/enemies/enemies.js');
  assert.ok(enemies.includes('A name can’t be empty, so this enemy is called “Enemy” — type a new name.'), 'enemies wording says it plainly (blur path)');
  assert.match(enemies, /nameIn\.value = 'Enemy'/, 'and shows the name it will save');
  // Save-before-blur path too: the save itself names it, so clicking Save with an empty field
  // cannot persist the silent default with only the generic saved message (V2-COV-10 redo).
  // (The save body is saveNow since wave 11: save() is the queue wrapper around it.)
  const saveBody = /async function saveNow\(isAuto\) \{([\s\S]*?)\n  const el = / .exec(enemies)?.[1] || '';
  assert.match(saveBody, /called “Enemy”/, 'save() repeats the plain notice before sending');
  const bosses = src('editor/bosses/bosses.js');
  assert.ok(bosses.includes('A name can’t be empty, so this boss is called “Boss” — type a new name.'), 'bosses wording matches');
});

test('V2-coverage-11: Play-data sections head the files they came from', () => {
  const pd = src('editor/play-data/play-data.js');
  assert.match(pd, /From: \$\{files\.filter\(f => f\.kind === 'game'\)/, 'game section heads its source files');
  assert.match(pd, /From: \$\{ed\.map\(f => f\.name\)/, 'editor section heads its source files');
  // V2-COV-11 redo: switching to own logs drops the sample everywhere (chips = shown data).
  assert.match(pd, /files = files\.filter\(f => f\.name !== SAMPLE_NAME\)/, 'own-logs switch drops the sample first');
});
