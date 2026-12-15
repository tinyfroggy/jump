// The Hanged (wk_hanged): "stand under it and it shivers, then drops" (extra.js header).
// QA W5-1: in tall shafts the floor beneath is farther than the old fixed 150 px trigger
// band, so a player standing under the foe on that floor never triggered it. The trigger
// must reach the floor the foe hangs over (its chain still caps the drop itself).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, REAL_ROOMS } from '../../support/works-kit.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

// A tall test shaft: B1/C4-style. The Hanged glyph at row 1 under the row-0 ceiling, the
// floor 14 tiles below it (centre to standing centre > 150 px, farther than the old band).
{
  const g = [];
  for (let r = 0; r < 17; r++) g.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  g[15][4] = 'P';
  g[1][20] = 'h';
  ROOMS.ZHANG = { name: 'Tall shaft', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS.ZHANG = [[1300, 40, 2, 1]];
}

const SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H', '=']);
// Pin the player standing under the foe on its nearest standable cell (in its own or a
// neighbouring column, so the player centre is within the trigger band sideways) for 2 s
// and report the states the foe passed through.
function standsUnder(s, e) {
  const map = ROOMS[s.run.roomId].map;
  const gc = Math.floor((e.spawnX + e.w / 2) / 16), cy = e.spawnY + e.h / 2;
  let best = null;
  for (let r = Math.floor(cy / 16); r < map.length - 1; r++) for (let cc = gc - 1; cc <= gc + 1; cc++) {
    if (cc < 0 || cc >= map[0].length) continue;
    if (!SOLID.has(map[r + 1][cc]) || SOLID.has(map[r][cc]) || '^v<>~'.includes(map[r][cc])) continue;
    const pcy = (r + 1) * 16 - s.p.h / 2;
    if (pcy <= cy) continue;
    if (!best || pcy - cy < best.dy) best = { cc, r, dy: pcy - cy };
  }
  assert.ok(best, `${s.run.roomId} hanged at col ${gc} has a standable cell under it`);
  const p = s.p, seen = new Set();
  for (let i = 0; i < 240; i++) {
    if (i % 30 === 0) { p.x = best.cc * 16 + 8 - p.w / 2; p.y = (best.r + 1) * 16 - p.h; p.vx = 0; p.vy = 0; }
    s.step(1);
    seen.add(e.state);
  }
  return seen;
}

test('hanged: triggers when the player stands under it on the floor far below (W5-1)', () => {
  const s = worksSim('ZHANG'); s.idle();
  const e = s.world.enemies.find(x => x.kind === 'wk_hanged');
  assert.ok(e, 'the tall-shaft hanged spawned');
  // Fixture sanity: standing on the floor is more than the old 150 px band below its centre.
  const dy = (16 * 16 - 13) - (e.spawnY + e.h / 2);
  assert.ok(dy > 150, `fixture floor is ${Math.round(dy)} px below the foe centre (beyond the old band)`);
  const seen = standsUnder(s, e);
  assert.ok(seen.has('shiver'), 'standing under it on the floor below makes it shiver (W5-1)');
  assert.ok(seen.has('fall') || seen.has('low'), 'and it drops on its chain');
});

test('hanged: every shipped hanged triggers from its nearest standable cell under it (W5-1)', () => {
  let checked = 0;
  for (const id of REAL_ROOMS) {
    // A fresh sim per foe: the drop lands on the pinned player in near placements, and a
    // death/respawn rebuild would orphan the foe under test.
    const cols = worksSim(id).world.enemies
      .filter(x => x.kind === 'wk_hanged').map(x => Math.floor((x.spawnX + x.w / 2) / 16));
    for (const gc of cols) {
      const s = worksSim(id); s.idle();
      const e = s.world.enemies.find(x => x.kind === 'wk_hanged' && Math.floor((x.spawnX + x.w / 2) / 16) === gc);
      assert.ok(e, `${id} wk_hanged at col ${gc} spawned`);
      const seen = standsUnder(s, e);
      checked++;
      assert.ok(seen.has('shiver') || seen.has('fall') || seen.has('low'),
        `${id} wk_hanged at col ${gc} triggered by standing under it on its nearest standable cell`);
    }
  }
  assert.ok(checked > 0, 'the shipped game has hanged foes to check');
});
