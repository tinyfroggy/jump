// The Unending Works: reachability by inventory (tools/works/reach.mjs) on the designers' rooms.
//
// The analyzer sweeps movement captured from the real physics (jumps, double jumps, wall jumps,
// sword dashes, gun recoil, Hook pulls) through every room. Asserted here:
//   (b) from EVERY door entrance (and the lift / hatch arrivals, and the A1 start), with the sword
//       only and with each other gear set, in both tiers: the player can leave the room again, and
//       no place reachable from that entrance is a pocket with no way out;
//   (c) the two required routes reach C8 with only their pickup (C-first: sword + Hook; B-first:
//       sword + pistol), rooms restricted to the route, and the game can be completed while skipping
//       an optional gun.
// A failure names the room, the entrance, the gear, the tier and the cells (col,row) involved.
// A self-check on two synthetic rooms proves the analyzer finds a real pocket and does not report
// one when the way out exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ROOMS, DOOR_TABLE, WORLDS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

// Synthetic rooms (ids 'Z…', never in ROOM_ORDER): a ledge by a door, then a 20-wide pit 16 rows
// deep (ZR: no way back up for a normal player) or the same pit with a plank staircase (ZS).
function pitRoom(stairs) {
  const W = 40, H = 34, g = [];
  for (let r = 0; r < H; r++) g.push(Array(W).fill('.'));
  for (let c = 0; c < W; c++) { g[0][c] = '#'; g[H - 1][c] = '#'; }
  for (let r = 0; r < H; r++) { g[r][W - 1] = '#'; g[r][30] = '#'; if (r < 12 || r > 15) g[r][0] = '#'; }
  for (let c = 0; c <= 9; c++) for (let r = 16; r < H; r++) g[r][c] = '#';
  for (let c = 31; c < W; c++) for (let r = 1; r < H; r++) g[r][c] = '#';
  if (stairs) for (let k = 0; k < 8; k++) { const r = 31 - 2 * k, c0 = k % 2 ? 10 : 14; for (let c = c0; c < c0 + 3; c++) g[r][c] = '='; }
  return g.map(r => r.join(''));
}
let cell = 60;
for (const [id, stairs] of [['ZR', false], ['ZS', true]]) {
  ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: pitRoom(stairs) };
  DOOR_TABLE[id] = [{ to: 'ZQ', side: 'L', wall: 0, a: 12, b: 15 }];
  RECTS[id] = [[cell, 60, 2, 2]];
  cell += 3;
}

const reach = await import('../../../tools/works/reach.mjs');
reach.init();

test('reach self-check: a pit with no way back is a pocket; a plank staircase removes it', () => {
  const r = reach.leaveCheck('ZR', 'ZQ', [], false);
  assert.ok(r.ok, 'ZR: the door is reachable from its own entrance');
  assert.ok(r.pockets.length > 0, 'ZR: the pit floor must be reported as a pocket');
  assert.ok(r.pockets.some(([c, row]) => c >= 10 && c <= 29 && row === 32), `ZR: pocket cells on the pit floor (row 32), got ${JSON.stringify(r.pockets.slice(0, 6))}`);
  const s = reach.leaveCheck('ZS', 'ZQ', [], false);
  assert.ok(s.ok, 'ZS: leaves');
  assert.deepEqual(s.pockets, [], 'ZS: the staircase leads back out (no pocket)');
});

// Separate maps wake the hero at their start room's P, so that spot is an entrance too (V5-tests-2).
test('reach: every separate map\'s start spot is judged: sealed in rock it has no way out', () => {
  const world = (id, roomIds, tiles, doors) => {
    const g = Array.from({ length: 17 }, (_, r) => Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 16 ? '#' : '.')));
    for (const d of doors) for (let r = d.a; r <= d.b; r++) g[r][d.wall] = '.';
    for (const [c, r, ch] of tiles) g[r][c] = ch;
    const [start] = roomIds;
    ROOMS[start] = { name: start, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(l => l.join('')) };
    DOOR_TABLE[start] = doors;
    RECTS[start] = [[cell, 60, 1, 1]];
    cell += 2;
    WORLDS[id] = { id, name: id, start, rooms: roomIds };
    return reach.tableB([start]).filter(x => x.from === 'P');
  };
  const door = [{ to: 'ZQ', side: 'L', wall: 0, a: 12, b: 15 }];
  // A rock box around columns 9-13, rows 11-15.
  const box = [...[9, 10, 11, 12, 13].map(c => [c, 11, '#']), ...[12, 13, 14, 15].flatMap(r => [[9, r, '#'], [13, r, '#']])];
  const stuck = rows => rows.filter(x => !x.ok || x.pockets.length).length;
  const rowsPerStart = 6 * 2; // gear sets x tiers
  const cases = [
    ['sealed in rock, with another room to get to', ['ZT', 'ZQ'], [...box, [11, 15, 'P']], door, rowsPerStart],
    ['beside its door', ['ZU', 'ZQ'], [[5, 15, 'P']], door, 0],
    ['painted above the floor', ['ZV', 'ZQ'], [[5, 9, 'P']], door, 0],
    ['a one-room level with its Goal in reach', ['ZW'], [[5, 15, 'P'], [20, 15, 'F']], [], 0],
    ['a one-room level with its Goal up in the air', ['ZX'], [[5, 15, 'P'], [20, 13, 'F']], [], 0],
    ['a one-room level walled off from its Goal', ['ZY'], [...box, [11, 15, 'P'], [20, 15, 'F']], [], rowsPerStart],
  ];
  for (const [what, ids, tiles, doors, bad] of cases) {
    const rows = world(`map-${ids[0].toLowerCase()}`, ids, tiles, doors);
    assert.equal(rows.length, rowsPerStart, `${what}: P is judged for every gear set and tier`);
    assert.equal(stuck(rows), bad, `${what}: ${JSON.stringify(rows.find(x => !x.ok || x.pockets.length) || rows[0])}`);
  }
  assert.deepEqual(world('map-zz', ['ZZ'], [[5, 15, 'P']], []), [], 'one room, no door, no Goal: nowhere to get to');
});

test('reach: C6 exits depend on the entrance (sword: back out only; hook: all)', () => {
  // The physics facts behind progress.js's per-entrance C6 model (comfortable tier):
  // whichever door you entered C6 by, that door is sword-easy back out, crossing to a
  // different exit needs the hook.
  for (const from of ['C5', 'C7', 'C9']) {
    const sword = reach.leaveCheck('C6', from, [], false);
    assert.deepEqual([...sword.outs].sort(), [from], `C6 from ${from} with the sword leaves only back to ${from} (got ${sword.outs})`);
    const hooked = reach.leaveCheck('C6', from, ['hook'], false);
    assert.deepEqual([...hooked.outs].sort(), ['C5', 'C7', 'C9'], `C6 from ${from} with the hook leaves everywhere (got ${hooked.outs})`);
  }
});

test('(b) every entrance x gear x tier: the player can leave, and nothing reachable is a dead end', { timeout: 240000 }, () => {
  // Every entrance of every room — shipped, main-map editor rooms and separate-map
  // rooms alike, each judged from its own entrances (tableB enumerates them): a pocket
  // with no way back out is a softlock wherever the room lives, so it cannot reach
  // `npm run check` green (DEC-1 reversed in wave 2). The editor flags the same trap
  // before sharing (the room checklist's way-back step).
  const rows = reach.tableB();
  const fails = [];
  for (const x of rows) {
    const where = `${x.room} entered from ${x.from} (entry cell ${x.entry}), gear ${x.gear}, ${x.tier}`;
    if (!x.ok) fails.push(`NO WAY OUT: ${where}${x.why ? ' - ' + x.why : ''}`);
    else if (x.pockets.length) fails.push(`POCKET: ${where}: stuck cells (col,row) ${x.pockets.slice(0, 10).map(c => c.join(',')).join(' ')}${x.pockets.length > 10 ? ` (+${x.pockets.length - 10})` : ''}`);
  }
  assert.ok(rows.length >= 25 * 2 * 12, `checked ${rows.length} entrance/gear/tier cases`);
  assert.deepEqual(fails, [], `softlock report:\n${fails.join('\n')}`);
});

test('(c) required routes reach C8 without the MG, RPG or sniper; completion while skipping a gun', { timeout: 240000 }, () => {
  const c = reach.tableC();
  for (const tier of ['comfortable', 'advanced']) {
    for (const route of ['C-first', 'B-first']) {
      const r = c[`${route}|${tier}`];
      assert.ok(r.reachesC8, `${route} (${tier}) must reach C8; unreached route rooms: ${r.missing.join(' ') || '-'}`);
      assert.ok(!r.gear.some(g => ['machinegun', 'rpg', 'sniper'].includes(g)), `${route} used ${r.gear}`);
    }
  }
  assert.deepEqual(c['C-first|comfortable'].gear, ['hook']);
  assert.deepEqual(c['B-first|comfortable'].gear, ['pistol']);
  const skips = ['pistol', 'machinegun', 'rpg', 'sniper'].filter(g => c[`complete without ${g}|comfortable`].reachesC8);
  assert.ok(skips.length >= 1, 'the game can be completed while skipping at least one optional gun');
});
