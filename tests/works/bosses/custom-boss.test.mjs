// The game's bosses in rooms made in the Room editor (rooms[id].boss in js/works/custom-data.js):
// the fight runs as in its own room, its win is kept per room, and only the Registrar in its own
// hall ends the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetStorage } from '../../support/harness.mjs';
import { ROOMS, bossFlag } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { GAME_BOSSES } from '../../../js/works/custom/custom.js';
import { works, worksSim } from '../../support/works-kit.mjs';

// Two flat arenas like the kit's ZB, marked as editor rooms with a game boss each.
function arena() {
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push(r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`);
  const g = rows.map(l => l.split(''));
  g[15][4] = 'P';
  for (let r = 1; r <= 15; r++) g[r][8] = 'G';
  g[8][40] = 'K';
  return g.map(r => r.join(''));
}
let cell = 80;
for (const [id, boss] of [['ZW', 'counterweight'], ['ZR', 'registrar'], ['ZM', 'weighmaster'], ['ZS', 'scrivener'], ['ZV', 'vesper']]) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', custom: true, boss, map: arena() };
  RECTS[id] = [[cell, 40, 2, 1]];
  cell += 3;
}

test('custom boss: the flag of a new room is its own, a shipped room keeps the old one', () => {
  // The story bosses and the optional mini bosses (vessel fights), each reusable in a room of your
  // own; tests/works/bosses/registry-cards.test.mjs checks the list against the boss registry.
  for (const k of ['counterweight', 'registrar', 'clerk', 'weighmaster', 'matron', 'abbess', 'scrivener', 'vesper']) assert.ok(GAME_BOSSES.includes(k), k);
  assert.equal(bossFlag('B6', ROOMS.B6), 'boss:counterweight');
  assert.equal(bossFlag('C8', ROOMS.C8), 'boss:registrar');
  assert.equal(bossFlag('ZW', ROOMS.ZW), 'boss:counterweight@ZW');
  assert.equal(bossFlag('A1', ROOMS.A1), null);
});

test('custom boss: the boss is there in a new room, even after the original was beaten', () => {
  resetStorage();
  const s = worksSim(null);
  s.world.works.flags.add('boss:counterweight');   // B6 already won
  works.devEnterRoom(s.world, 'ZW');
  const B = s.world.works.boss;
  assert.ok(B, 'a boss in the room');
  assert.equal(B.name, 'counterweight');
  assert.equal(B.flag, 'boss:counterweight@ZW');
  assert.equal(B.custom, true);
});

test('custom boss: once beaten in that room it stays beaten there', () => {
  resetStorage();
  const s = worksSim(null);
  s.world.works.flags.add('boss:counterweight@ZW');
  works.devEnterRoom(s.world, 'ZW');
  assert.equal(s.world.works.boss, null);
});

test('custom boss: the mini bosses are there in a new room too, with their own win flag', () => {
  resetStorage();
  const s = worksSim(null);
  for (const [id, boss] of [['ZM', 'weighmaster'], ['ZS', 'scrivener']]) {
    works.devEnterRoom(s.world, id);
    const B = s.world.works.boss;
    assert.ok(B, `${boss} is in ${id}`);
    assert.equal(B.name, boss);
    assert.equal(B.flag, `boss:${boss}@${id}`);
    assert.equal(B.custom, true);
  }
});

test('custom boss: a Registrar in a new room is a fight, not the ending', () => {
  resetStorage();
  const s = worksSim(null);
  works.devEnterRoom(s.world, 'ZR');
  const run = s.world.works, B = run.boss;
  assert.ok(B && B.name === 'registrar');
  B.impl = { ...B.impl, defeated: () => true };     // skip the fight itself (tests/works/bosses/bosses.test.mjs plays it)
  s.step(2);
  assert.ok(run.flags.has('boss:registrar@ZR'), 'its own win is kept');
  assert.ok(!run.flags.has('boss:registrar'), 'the real Registrar is not counted as beaten');
  assert.ok(!run.complete, 'the game does not end');
});

// The Vesper Regent has no hall in the game: a room of yours is its arena, like any other boss's.
test('custom boss: the Vesper Regent fights in a room of yours', () => {
  resetStorage();
  const s = worksSim(null);
  works.devEnterRoom(s.world, 'ZV');
  const B = s.world.works.boss;
  assert.ok(B, 'the Regent is in ZV');
  assert.equal(B.name, 'vesper');
  assert.equal(B.flag, 'boss:vesper@ZV');
  s.step(1);
  assert.ok(s.world.works.boss, 'and its fight runs');
});
