// Wave 3 art-anim verifier regressions (V1-ARTANIM-1..6) + deferred ART-9/ART-11 completions:
// boss preview clock, hero timing honesty, interior mixed times, no native prompt/confirm in Art,
// reskin Preview-as uses, visible colour names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../editor/art/art-logic.js';
import { BASE_OF } from '../../js/works/foes/roles.js';

const artJs = readFileSync(new URL('../../editor/art/art.js', import.meta.url), 'utf8');
const indexHtml = readFileSync(new URL('../../editor/art/index.html', import.meta.url), 'utf8');
const enemiesJs = readFileSync(new URL('../../editor/enemies/enemies.js', import.meta.url), 'utf8');

test('V1-ARTANIM-1: the Enemies boss preview advances animT with the fight (no frozen spawn run)', () => {
  const loop = enemiesJs.slice(enemiesJs.indexOf('function previewLoop'), enemiesJs.indexOf('// --- save'));
  assert.match(loop, /animT \+= STEP/, 'boss branch advances the animation clock like updateEnemy/bosses.js');
});

test('V1-ARTANIM-2: a copied game sprite keeps no invented fps; explicit timing is detectable', () => {
  const src = { palette: { '.': null, a: '#111111' }, frames: [['aa'], ['ab']] };
  const { sprite } = L.copyForEditing(src);
  assert.equal(sprite.fps, undefined, 'no fps stamped onto a game sprite that names none');
  assert.deepEqual(L.ownTiming(sprite), { fps: null, durations: false });
  assert.deepEqual(L.ownTiming({ fps: 12 }), { fps: 12, durations: false });
  assert.deepEqual(L.ownTiming({ durations: [100, null] }), { fps: null, durations: true });
  assert.deepEqual(L.ownTiming({ fps: 6, durations: [100] }), { fps: 6, durations: true });
  assert.match(artJs, /timingNote/, 'the editor says which timing applies');
  assert.doesNotMatch(artJs, /fps: 6, \.\.\.picked/, 'drawPose no longer stamps fps 6 over the game sprite');
});

test('V1-ARTANIM-4 / ART-9: mixed frame times are collected over the whole picked run', () => {
  const spr = { durations: [100, 200, 100, null] };
  assert.deepEqual(L.runDurationValues(spr, 0, 2), [100, 200], 'interior frame included');
  assert.equal(L.isMixedRun(spr, 0, 2), true);
  assert.equal(L.isMixedRun(spr, 0, 0), false);
  assert.equal(L.isMixedRun({ durations: [100, 100] }, 0, 1), false);
  assert.equal(L.isMixedRun({}, 0, 3), false);
  assert.match(artJs, /runDurationValues|isMixedRun/, 'renderAnim uses the whole-run check');
});

test('ART-11: the Art editor has no native prompt() or confirm() left', () => {
  assert.doesNotMatch(artJs, /(?<![\w.])prompt\(/, 'no prompt() calls');
  assert.doesNotMatch(artJs, /(?<![\w.])confirm\(/, 'no confirm() calls');
  assert.match(artJs, /confirmDialog/, 'confirms are dialogs');
  assert.match(artJs, /askNameDialog|askTextDialog/, 'name asks are dialogs');
});

test('ART-6 complete: Preview-as covers reskin foe kinds as well as editor foes', () => {
  const data = {
    sprites: {}, foes: { '2': { sprite: 'mine', base: 'sentry', name: 'Mine', size: 2 } },
    reskins: { wk_eye: 'mine', wk_cantor: 'mine', player_idle: 'mine' },
  };
  const uses = L.drawingFoeUses(data, 'mine');
  assert.deepEqual(uses.map(u => u.key), ['foe:2', 'reskin:wk_eye', 'reskin:wk_cantor']);
  const eye = uses.find(u => u.key === 'reskin:wk_eye');
  assert.equal(eye.base, 'sentry');
  assert.equal(eye.air, true);
  assert.equal(eye.size, 1);
  const cantor = uses.find(u => u.key === 'reskin:wk_cantor');
  assert.equal(cantor.air, false, 'grounded extra kind');
  assert.match(artJs, /drawingFoeUses/, 'the preview selector is built from it');
  // The reskin table cannot drift from the game's own kind→base map for the shipped six.
  for (const [kind, base] of Object.entries(BASE_OF)) assert.equal(L.RESKIN_FOE_INFO[kind].base, base, kind);
});

test('V1-ARTANIM-6: the selected colour is named in words beside the colour box', () => {
  assert.match(indexHtml, /id="colourNameSel"/, 'a visible selected-colour name element');
  assert.match(artJs, /colourNameSel/, 'renderPalette fills it in words');
});

test('V1-ARTANIM-2 support: fpsFromInput clamps a fractional previous value to a whole kept fps', () => {
  assert.deepEqual(L.fpsFromInput('', 6.7), { fps: 6, note: 'kept' });
  assert.deepEqual(L.fpsFromInput('x', 99), { fps: 30, note: 'kept' });
});
