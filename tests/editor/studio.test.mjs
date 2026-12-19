// JUMP Studio (editor/index.html): the workspaces and views of the rail (editor/studio/workspaces.js)
// and Find anything, Ctrl+K (editor/studio/search.js). Both are pure, so the Studio's address and
// search can be checked without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { WORKSPACES, VIEWS, PAGES, viewById, workspaceOf, viewForPage, studioHash, parseStudioHash, pageUrl, pageOfUrl, isDirtyState } from '../../editor/studio/workspaces.js';
import { buildIndex, search, score, ACTIONS } from '../../editor/studio/search.js';

const editor = p => new URL(`../../editor/${p}`, import.meta.url);

test('every view opens a page that exists, and every page loads the Studio bridge first', () => {
  for (const page of PAGES) {
    assert.ok(existsSync(editor(`${page}/index.html`)), `editor/${page}/index.html`);
    const html = readFileSync(editor(`${page}/index.html`), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    assert.match(head, /<script type="module" src="\.\.\/shared\/embed\.js"><\/script>/, `${page} has embed.js in its head`);
  }
});

test('view ids are unique, and every workspace has at least one view', () => {
  const ids = VIEWS.map(v => v.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const w of WORKSPACES) assert.ok(w.views.length, w.id);
  assert.equal(WORKSPACES.length, 7, 'Alt+1 … Alt+7 reach every workspace');
});

test('one page is never loaded twice: the Hero view is a place inside the Art editor', () => {
  assert.equal(viewById('hero').page, 'art');
  assert.equal(viewById('hero').hash, 'herokit');
  assert.equal(viewForPage('art').id, 'art', 'the plain Art view is the page\'s own');
  assert.equal(workspaceOf('hero').id, 'cast');
  assert.equal(workspaceOf('enemies').id, 'cast');
});

test('the Studio address goes both ways', () => {
  assert.equal(studioHash('rooms', 'room=A4&mode=art'), '#rooms/room=A4&mode=art');
  assert.equal(studioHash('home'), '#home');
  assert.deepEqual(parseStudioHash('#rooms/room=A4&mode=art'), { view: 'rooms', inner: 'room=A4&mode=art' });
  assert.deepEqual(parseStudioHash('#art/sprite=hero_run'), { view: 'art', inner: 'sprite=hero_run' });
  assert.deepEqual(parseStudioHash('#hero'), { view: 'hero', inner: 'herokit' });
  for (const id of VIEWS.map(v => v.id)) assert.equal(parseStudioHash(studioHash(id, 'x=1')).view, id);
});

test('unknown, empty and old addresses land somewhere sensible', () => {
  assert.deepEqual(parseStudioHash(''), { view: 'home', inner: '' });
  assert.deepEqual(parseStudioHash('#nonsense/what'), { view: 'home', inner: '' });
  assert.equal(parseStudioHash('#sprites/sprite=x').view, 'art');
  assert.equal(parseStudioHash('#analytics').view, 'play-data');
  assert.equal(parseStudioHash('#ROOMS').view, 'rooms');
  assert.equal(parseStudioHash('#cast').view, 'enemies');   // a workspace opens its first view
  assert.equal(parseStudioHash('#insights').view, 'play-data');
});

test('page URLs, new and old', () => {
  assert.equal(pageUrl('rooms', 'room=A4'), 'rooms/#room=A4');
  assert.equal(pageUrl('texts'), 'texts/');
  assert.deepEqual(pageOfUrl('/editor/art/#sprite=x'), { page: 'art', inner: 'sprite=x' });
  assert.deepEqual(pageOfUrl('../rooms/'), { page: 'rooms', inner: '' });
  assert.deepEqual(pageOfUrl('/editor/sprites.html#sprite=x'), { page: 'art', inner: 'sprite=x' });
  assert.deepEqual(pageOfUrl('/editor/analytics.html'), { page: 'play-data', inner: '' });
  assert.equal(pageOfUrl('/editor/nothing/'), null);
  assert.equal(pageOfUrl('/'), null);
});

test('the save light reads every editor\'s footer the same way', () => {
  assert.equal(isDirtyState('● unsaved changes'), true);
  assert.equal(isDirtyState('● not saved: see Checks'), true);
  assert.equal(isDirtyState('saved'), false);
  assert.equal(isDirtyState('no changes'), false);
  assert.equal(isDirtyState(''), false);
});

const DATA = {
  rooms: { C12: { name: 'Flooded gallery' } },
  sprites: { hero_run: { palette: { '.': null, a: '#fff' }, frames: [['a.'], ['.a']], kind: 'hero' }, rust_crab: { palette: { '.': null }, frames: [['..']] } },
  foes: { 3: { name: 'Rust crab', base: 'crawler', hp: 4, sprite: 'rust_crab' }, 7: { name: 'The Clerk', base: 'bulwark', hp: 90, sprite: 'rust_crab', boss: true } },
};
const ROOMS = { A1: 'Intake', A4: 'Boiler stair', C4: 'Archive' };

test('Find anything knows every room, drawing, enemy, boss, view and action', () => {
  const idx = buildIndex(DATA, ROOMS);
  const kinds = k => idx.filter(e => e.kind === k).map(e => e.id);
  assert.deepEqual(kinds('room'), ['A1', 'A4', 'C4', 'C12']);
  assert.deepEqual(kinds('drawing'), ['hero_run', 'rust_crab']);
  assert.deepEqual(kinds('enemy'), ['3']);
  assert.deepEqual(kinds('boss'), ['7']);
  assert.equal(kinds('action').length, ACTIONS.length);
  assert.equal(kinds('view').length, VIEWS.length);
  for (const e of idx) if (e.view) assert.ok(viewById(e.view), `${e.kind} ${e.id} opens a real view`);
  const boss = idx.find(e => e.kind === 'boss');
  assert.equal(boss.view, 'bosses'); assert.equal(boss.inner, 'boss=7');
  assert.equal(idx.find(e => e.id === 'C12').sub, 'Your room');
});

test('every action that presses a button names a button that page has', () => {
  for (const a of ACTIONS.filter(x => x.click)) {
    const page = viewById(a.view).page, html = readFileSync(editor(`${page}/index.html`), 'utf8');
    const id = a.click.replace(/^#/, '');
    assert.match(html, new RegExp(`id="${id}"`), `${a.id}: ${page} has #${id}`);
  }
});

test('search: ids, names, plain words and typos', () => {
  const idx = buildIndex(DATA, ROOMS);
  assert.equal(search(idx, 'a4')[0].id, 'A4');
  assert.equal(search(idx, 'boiler')[0].id, 'A4');
  assert.equal(search(idx, 'rust crab')[0].kind === 'enemy' || search(idx, 'rust crab')[0].kind === 'drawing', true);
  assert.equal(search(idx, 'new enemy')[0].id, 'new-enemy');
  assert.equal(search(idx, 'clerk')[0].id, '7');
  assert.equal(search(idx, 'player')[0].id, 'hero', 'other words people use find the action');
  assert.equal(search(idx, 'flded')[0].id, 'C12', 'letters in order find it');
  assert.deepEqual(search(idx, 'zzzz'), []);
});

test('the deck rows are explicitly placed, so a hidden first-visit bar cannot collapse the frames (BEG-15)', () => {
  const css = readFileSync(editor('studio/studio.css'), 'utf8');
  assert.match(css, /\.deck > \.frames \{ grid-row: 3; \}/, 'frames always take the 1fr row');
  assert.match(css, /\.deck > \.firstvisit \{ grid-row: 2; \}/, 'the bar has its own row when shown');
  assert.match(css, /\.firstvisit\[hidden\] \{ display: none; \}/, 'hidden bar leaves layout to the explicit rows');
  const html = readFileSync(editor('index.html'), 'utf8');
  assert.match(html, /id="firstVisit"/, 'the bar exists in the shell');
});

test('with nothing typed, the list is what you can do and where you can go', () => {
  const idx = buildIndex(DATA, ROOMS), r = search(idx, '', 100);
  assert.ok(r.length > 0);
  assert.ok(r.every(e => e.kind === 'action' || e.kind === 'view'));
  assert.equal(r[0].kind, 'action');
  assert.equal(score({ kind: 'room', id: 'A1', label: 'A1' }, ''), 0);
});
