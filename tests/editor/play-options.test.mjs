// BEG-16: one Play concept. Every Play surface shares the same words — Where (beside the
// editors / a new tab), Which room, Start with (Everything / Sword only) — from
// editor/studio/play-options.js, and the Studio Play button opens the popover that asks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAY_CHOICES, PLAY_WHERE, playChoiceLabel, playGrant, playTabUrl } from '../../editor/studio/play-options.js';

const src = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('BEG-16: one gear vocabulary — Everything and Sword only, everywhere', () => {
  assert.deepEqual(PLAY_CHOICES.map(c => c.label), ['Everything', 'Sword only']);
  assert.equal(playChoiceLabel('everything'), 'Everything');
  assert.equal(playChoiceLabel('sword'), 'Sword only');
  assert.equal(playChoiceLabel('anything else'), 'Everything', 'unknown falls back to everything');
  assert.deepEqual(PLAY_WHERE.map(w => w.label), ['Beside the editors', 'In a new tab']);
});

test('BEG-16: the tab URL carries the same grant the dock and the Room panel use', () => {
  assert.equal(playGrant('sword'), 'none');
  assert.equal(playGrant('everything'), null);
  assert.equal(playTabUrl('A4', 'sword'), '../?playtest=A4&grant=none');
  assert.equal(playTabUrl('A4', 'everything'), '../?playtest=A4');
  assert.equal(playTabUrl(null, 'everything'), '../?playtest=A1');
});

test('BEG-16: no surface still says the old third wording', () => {
  const dock = src('editor/studio/play-dock.js');
  const studio = src('editor/studio/studio.js');
  const inside = src('editor/rooms/play-inside.js');
  for (const [name, text] of [['play-dock', dock], ['studio', studio], ['play-inside', inside]])
    assert.doesNotMatch(text, /all gear/, `${name} uses the shared labels`);
  assert.match(dock, /playChoiceLabel\('everything'\)/, 'the dock labels come from play-options');
  assert.match(inside, /'Everything'/, 'the in-editor panel uses the shared labels');
  assert.match(inside, /'Sword only'/);
});

test('BEG-16: the Studio Play button opens the where/room/start-with popover', () => {
  const html = src('editor/index.html');
  for (const id of ['playDlg', 'playWhere', 'playRoom', 'playChoice', 'playGo'])
    assert.match(html, new RegExp(`id="${id}"`), `the popover has #${id}`);
  const studio = src('editor/studio/studio.js');
  assert.match(studio, /playFromDialog/, 'choosing Play acts on the popover');
  assert.match(studio, /playTabUrl/, 'a new tab uses the shared URL words');
  assert.match(html, /Beside the editors reloads on every save/, 'the popover explains the beside choice and the P key');
});
