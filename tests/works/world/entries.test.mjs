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
  // after that window (normal patrol behaviour past the 1 s walk window, not a spawn bug),
  // and a late hit now leaves the hero at the doorway instead of knocking them through it.
  // C2/C3 never cross idle (C3 has no foes at all). Pin the window here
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

test('entries: a hit on an idle hero in A2 does not knock them back through the A1 door', () => {
  // The idle arrival at A2's west floor (from A1) is hit by the Salvager's first slag glob
  // around 3.9 s and knocked left. Before the doorway held hurt knockback, the hero crossed
  // the opening back to A1 at 4.08 s (step 490). This is the Node reproduction of the packed
  // JUMP.html browser boot test that saw roomId A1 800 ms after entering A2 under load.
  const s = worksSim('A2');
  works.devEnterRoom(s.world, 'A2', 'A1');
  s.run.dev = false;
  const hp0 = s.run.hp;
  let hitAt = -1;
  for (let i = 0; i < 540; i++) {
    s.step(1);
    if (hitAt < 0 && s.run.hp < hp0) hitAt = i + 1;
    assert.equal(s.run.roomId, 'A2', `still in A2 at step ${i + 1} (hit at ${hitAt}, x ${s.p.x.toFixed(1)})`);
  }
  assert.ok(hitAt > 0, 'the Salvager hit the idle hero inside 4.5 s');
  assert.equal(s.run.hp, hp0 - 1, 'the hit still costs its heart');
});

test('entries: steering into a door while hurt still crosses it', () => {
  // Only knockback is held at the doorway; a player pressing toward the opening passes through.
  const s = worksSim('A2');
  works.devEnterRoom(s.world, 'A2', 'A1');
  s.run.dev = false;
  s.p.hurtT = 0.8;
  s.input.hold('left');
  const n = s.until(x => x.run.roomId !== 'A2', 90);
  s.input.release('left');
  assert.ok(n >= 0, 'the hurt hero crossed the A1 door while holding left');
  assert.equal(s.run.roomId, 'A1');
});

test('entries: a hurt hero still falls through a floor opening (only side doors hold knockback)', () => {
  // A2's floor opening to A6 spans tile columns 24-27 at wall row 16. A hero hit while falling
  // through a shaft must keep falling, not hang at the threshold until the hurt flash ends.
  const s = worksSim('A2');
  s.run.dev = false;
  s.p.x = 26 * TILE - s.p.w / 2;
  s.p.y = 14 * TILE;
  s.p.vx = 0;
  s.p.vy = 0;
  s.p.hurtT = 0.8;
  const n = s.until(x => x.run.roomId !== 'A2', 60);
  assert.ok(n >= 0, 'the hurt hero fell through the A6 opening within 0.5 s');
  assert.equal(s.run.roomId, 'A6');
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
