// The Foe Lab's enemies (the Revenant Engine, the Crucible Knight, the Astrolabe Oculist) are room
// pieces like every other enemy: painted on a map, the game spawns them, and the map gate allows them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetStorage } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { works, worksSim } from '../../support/works-kit.mjs';
import { allowedGlyphs, AIR_BODIES, GROUND_BODIES } from '../../../tools/works/custom-apply.mjs';
import { REVENANT_GLYPH } from '../../../js/works/foes/revenant.js';
import { CRUCIBLE_GLYPH } from '../../../js/works/foes/crucible.js';
import { OCULIST_GLYPH } from '../../../js/works/foes/oculist.js';

const LAB = { [REVENANT_GLYPH]: 'wk_revenant', [CRUCIBLE_GLYPH]: 'wk_crucible', [OCULIST_GLYPH]: 'wk_oculist' };

function room() {
  const g = [];
  for (let r = 0; r < 17; r++) g.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  g[15][4] = 'P';
  g[15][30] = REVENANT_GLYPH;
  g[15][44] = CRUCIBLE_GLYPH;
  g[8][52] = OCULIST_GLYPH;
  return g.map(r => r.join(''));
}
ROOMS.ZL = { name: 'Test ZL', district: 'A', zone: 'Test', zoneId: 'wk_intake', custom: true, map: room() };
RECTS.ZL = [[120, 40, 2, 1]];

test('lab foes: painted in a room of yours, the game spawns all three', () => {
  resetStorage();
  const s = worksSim(null);
  works.devEnterRoom(s.world, 'ZL');
  const kinds = s.world.enemies.map(e => e.kind);
  for (const kind of Object.values(LAB)) assert.ok(kinds.includes(kind), `${kind} is in the room`);
  s.step(1);
  assert.ok(s.world.enemies.every(e => Number.isFinite(e.x) && Number.isFinite(e.y)), 'they run');
});

test('lab foes: the map gate allows them and knows their bodies', () => {
  const ok = allowedGlyphs();
  for (const ch of Object.keys(LAB)) assert.ok(ok.has(ch), `${LAB[ch]} may be on a map`);
  assert.ok(GROUND_BODIES[REVENANT_GLYPH] && GROUND_BODIES[CRUCIBLE_GLYPH], 'the two walkers need room to stand');
  assert.ok(AIR_BODIES[OCULIST_GLYPH], 'the Oculist needs room to fly');
});
