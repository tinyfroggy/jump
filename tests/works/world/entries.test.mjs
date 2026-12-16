// Entry spots (js/works/run.js entrySpawn + devEnterRoom): an idle player at a door's entry
// spot must not be hit in the first second (the walk.mjs criterion), and ceiling-hanged foes
// must spawn flush under their ceiling, clear of solid rock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { TILE } from '../../support/harness.mjs';

test('entries: B8 from B7 idle at the entry plank loses no HP in 120 steps', () => {
  const s = worksSim('B8');
  works.devEnterRoom(s.world, 'B8', 'B7');
  s.run.dev = false;
  const hp0 = s.run.hp;
  s.step(120);
  assert.equal(s.run.roomId, 'B8', 'still in B8');
  assert.equal(s.run.hp, hp0, 'standing still at the entry does not hurt (walk.mjs criterion)');
  assert.ok(s.p.grounded, 'still grounded on the entry plank');
});

test('entries: every wk_hanged spawns clear of solid rock', () => {
  const rooms = [...new Set(REAL_ROOMS.flatMap(id =>
    works.parseRoom(id).ents.filter(e => e.type === 'enemy' && e.spawn.kind === 'wk_hanged').map(() => id)))];
  assert.ok(rooms.length > 0, 'the shipped game has hanged foes');
  let seen = 0;
  for (const id of rooms) {
    const s = worksSim(id);
    for (const e of s.world.enemies.filter(x => x.kind === 'wk_hanged')) {
      seen++;
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false,
        `${id} wk_hanged at ${Math.floor(e.x / TILE)},${Math.floor(e.y / TILE)} spawns inside rock`);
    }
  }
  assert.ok(seen > 0, 'at least one hanged foe was checked');
});

test('entries: the perf-suspected rooms stay put at the default dev entry for 330 steps', () => {
  // W6 investigation: tools/works/perf.mjs measures at the default dev entry for
  // 60 + 30 + 240 = 330 steps. In A7/B7 a patrolling foe reaches the idle hero only
  // after that window (first hit at step 474 / 389 in the Node sim, then knockback
  // through the entry door) — normal patrol behaviour past the 1 s walk window, not
  // a spawn bug. C2/C3 never cross idle (C3 has no foes at all). Pin the window here
  // so a future entry-spawn change that breaks it is caught.
  for (const id of ['C2', 'C3', 'A7', 'B7']) {
    const s = worksSim(id);
    works.devEnterRoom(s.world, id);
    const hp0 = s.run.hp;
    s.step(330);
    assert.equal(s.run.roomId, id, `${id}: idle hero stays in the room for the perf window`);
    assert.equal(s.run.hp, hp0, `${id}: idle hero is unhurt for the perf window`);
  }
});

test('entries: B2 (104,5) hanged hangs on a long chain from the row-0 ceiling', () => {
  // Justified exception to "glyph directly under its ceiling": at row 5 the body is within
  // the trigger band (below: 150 px) of a player on the seating step below (row 13), and its
  // 112 px drop reaches that step; at row 1 neither would hold. Its chain must still reach
  // a real ceiling (the art probes up to solid rock, js/works/art/actors/claude/hanged.js).
  const s = worksSim('B2');
  const e = s.world.enemies.find(x => x.kind === 'wk_hanged' && Math.floor((x.spawnX + x.w / 2) / TILE) === 104);
  assert.ok(e, 'B2 has a hanged foe at col 104');
  assert.equal(Math.floor((e.spawnY + e.h / 2) / TILE), 5, 'its glyph row stays 5 (long chain by design)');
  const cx = e.spawnX + e.w / 2;
  let y = e.spawnY, found = false;
  for (let n = 0; n < 240 && y > 0; n++, y--) if (s.world.level.isSolidAt(cx, y - 1)) { found = true; break; }
  assert.ok(found, 'a ceiling is within chain reach above the B2 hanged foe');
});
