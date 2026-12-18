// "Play here" in the Room editor (editor/rooms/play-inside.js): the pure decisions behind the panel.
// The game URL must carry the room (and the arrival door), map sword-only to the game's
// grant=none and everything to no grant at all, and mark embedded runs so the game's own back
// button closes the panel. Two quick Esc presses close the panel; a hot reload never fires
// while typing or with a dialog open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayUrl, grantParam, GRANT_CHOICES, isDoubleEsc, shouldHotReload, ESC_WINDOW_MS, isPlayingSignal, PLAYING_WAIT_MS } from '../../editor/rooms/play-inside.js';

const paramsOf = url => new URL(url, 'http://127.0.0.1:8080/editor/rooms/').searchParams;

test('play-inside: the URL opens the given room, with the arrival door only when chosen', () => {
  let p = paramsOf(buildPlayUrl('A2'));
  assert.equal(p.get('playtest'), 'A2');
  assert.equal(p.get('from'), null);
  p = paramsOf(buildPlayUrl('A2', { from: 'A1' }));
  assert.equal(p.get('from'), 'A1');
  assert.equal(paramsOf(buildPlayUrl('B10', { from: '' })).get('from'), null);
});

test('play-inside: sword only is the game\'s grant=none, everything omits the grant', () => {
  assert.deepEqual(GRANT_CHOICES, ['sword', 'everything']);
  assert.equal(grantParam('sword'), 'none'); // js/main.js: grant=none -> sword only, no guns or Hook
  assert.equal(grantParam('everything'), null);
  assert.equal(grantParam('anything else'), null, 'unknown choices fall back to everything');
  assert.equal(paramsOf(buildPlayUrl('A2', { grant: grantParam('sword') })).get('grant'), 'none');
  assert.equal(paramsOf(buildPlayUrl('A2', { grant: grantParam('everything') })).get('grant'), null);
});

test('play-inside: panel runs are marked embedded, new-tab runs are not', () => {
  assert.equal(paramsOf(buildPlayUrl('A2')).get('embed'), '1', 'embedded by default');
  assert.equal(paramsOf(buildPlayUrl('A2', { embed: false })).get('embed'), null);
});

test('play-inside: a cache-buster is added only when asked, and the path is the game\'s', () => {
  assert.equal(paramsOf(buildPlayUrl('A2')).get('v'), null);
  assert.equal(paramsOf(buildPlayUrl('A2', { v: 12345 })).get('v'), '12345');
  assert.ok(buildPlayUrl('A2').startsWith('../../?playtest=A2'), 'relative to editor/rooms/');
});

test('play-inside: two quick Esc presses close the panel, one Esc (or a slow second) does not', () => {
  assert.ok(ESC_WINDOW_MS >= 500 && ESC_WINDOW_MS <= 3000);
  assert.equal(isDoubleEsc(0, 1000), false, 'the first Esc');
  assert.equal(isDoubleEsc(1000, 1000 + ESC_WINDOW_MS - 1), true, 'a quick second Esc');
  assert.equal(isDoubleEsc(1000, 1000 + ESC_WINDOW_MS), true, 'still inside the window');
  assert.equal(isDoubleEsc(1000, 1000 + ESC_WINDOW_MS + 1), false, 'too slow: just pausing again');
  assert.equal(isDoubleEsc(5000, 1000), false, 'clock went backwards');
});

test('V2-beginner-1/9: only the game first-frame signal counts as played', () => {
  assert.equal(isPlayingSignal({ jump: 'playing', room: 'A9' }), true);
  assert.equal(isPlayingSignal({ jump: 'back-to-editing' }), false);
  assert.equal(isPlayingSignal(null), false);
  assert.equal(isPlayingSignal('playing'), false);
  assert.ok(PLAYING_WAIT_MS >= 10000, 'slow boots get an honest wait before the took-too-long text');
});

test('play-inside: a hot reload fires only while open, not typing, and no dialog is open', () => {
  assert.equal(shouldHotReload({ open: true }), true);
  assert.equal(shouldHotReload({ open: true, typing: false, dialogOpen: false }), true);
  assert.equal(shouldHotReload({ open: false }), false, 'panel closed');
  assert.equal(shouldHotReload({ open: true, typing: true }), false, 'never reload during typing');
  assert.equal(shouldHotReload({ open: true, dialogOpen: true }), false, 'a dialog is in the way');
});
