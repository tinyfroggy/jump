// The editors reuse everything the game has: every boss and mini boss the game registers can fight in
// a room of yours, and every enemy kind the game registers has a map glyph the Room editor paints.
// Nothing here pins a count: a new boss or enemy only has to be registered (js/works/bosses/index.js,
// js/works/foes/roles.js) and given its card, and these tests name exactly what is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import '../../../js/works/run.js';
import { BOSSES } from '../../../js/works/bosses/index.js';
import { enemyKinds, enemyKindDef } from '../../../js/entities/enemy.js';
import { FOE_OF, GAME_FOE_GLYPHS, FOE_NAMES } from '../../../js/works/foes/glyphs.js';
import { GAME_BOSSES } from '../../../js/works/custom/custom.js';
import { GAME_BOSS_INFO, GAME_ENEMIES } from '../../../editor/shared/game-things.js';
import { REVENANT_GLYPH } from '../../../js/works/foes/revenant.js';
import { CRUCIBLE_GLYPH } from '../../../js/works/foes/crucible.js';
import { OCULIST_GLYPH } from '../../../js/works/foes/oculist.js';

test('every registered boss can fight in a room of yours, with its card', () => {
  const missing = Object.keys(BOSSES).filter(k => !GAME_BOSSES.includes(k));
  assert.deepEqual(missing, [], 'add these to GAME_BOSSES (js/works/custom/custom.js)');
  assert.deepEqual(GAME_BOSSES.filter(k => !BOSSES[k]), [], 'GAME_BOSSES names only registered bosses');
  const noCard = GAME_BOSSES.filter(k => !GAME_BOSS_INFO[k] || !GAME_BOSS_INFO[k].name || !GAME_BOSS_INFO[k].blurb);
  assert.deepEqual(noCard, [], 'add a card to GAME_BOSS_INFO (editor/shared/game-things.js)');
  assert.ok(GAME_BOSSES.includes('vesper'), 'the Vesper Regent too, though it has no hall of its own');
});

// Every combat enemy kind (wk_*, with health) except the editor's own copies and art-only previews.
const gameFoeKinds = () => enemyKinds().filter(k => k.startsWith('wk_') && !k.startsWith('wk_custom'))
  .filter(k => { const d = enemyKindDef(k); return d && !d.target && Number.isFinite(d.hp); });

test('every enemy kind the game registers has a map glyph and a card', () => {
  const kinds = gameFoeKinds();
  assert.ok(kinds.length >= 22, 'the game\'s enemies are registered');
  const onMap = new Set(Object.values(FOE_OF));
  assert.deepEqual(kinds.filter(k => !onMap.has(k)), [], 'give these a glyph in js/works/foes/glyphs.js FOE_OF');
  for (const ch of GAME_FOE_GLYPHS) {
    assert.ok(GAME_ENEMIES[ch], `${FOE_OF[ch]} (${ch}) has a card in GAME_ENEMIES`);
    assert.equal(GAME_ENEMIES[ch].sprite, FOE_OF[ch], `${ch}: the card names its enemy kind`);
    assert.equal(FOE_NAMES[ch], GAME_ENEMIES[ch].name, `${ch}: one name everywhere`);
  }
  assert.deepEqual(Object.keys(GAME_ENEMIES).filter(ch => !GAME_FOE_GLYPHS.includes(ch)), [], 'no card without a game enemy');
});

test('the Foe Lab enemies keep the glyphs the Lab and the Bestiary use', () => {
  assert.equal(FOE_OF[REVENANT_GLYPH], 'wk_revenant');
  assert.equal(FOE_OF[CRUCIBLE_GLYPH], 'wk_crucible');
  assert.equal(FOE_OF[OCULIST_GLYPH], 'wk_oculist');
});
