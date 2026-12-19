// BEG-8: the "Make a level" checklist must not silently pre-tick a brand-new room. A new room
// starts with a floor and (when placed next to a neighbour) a door, both made for the user:
// those steps are "already fine" (auto), counted as done but labelled, and the next real step
// is what the checklist points at. Pure logic in editor/rooms/level-checklist.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelChecklist, checklistProgress, buriedDoor } from '../../editor/rooms/level-checklist.js';

// A starter room exactly as createRoom draws it: rock border + two floor rows, air inside.
const starterMap = () => Array.from({ length: 17 }, (_, r) =>
  Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 15) ? '#' : '.').join(''));
const emptyMap = () => Array.from({ length: 17 }, () => '.'.repeat(30));

test('BEG-8: on a starter room the door and floor steps are marked already-fine, not pre-ticked', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 1, starter: true });
  const byId = Object.fromEntries(steps.map(s => [s.id, s]));
  assert.equal(byId.door.done, true);
  assert.equal(byId.door.auto, true, 'the placed-by-the-map door is labelled done-for-you');
  assert.match(byId.door.hint, /Already fine/);
  assert.equal(byId.floor.done, true);
  assert.equal(byId.floor.auto, true, 'the starter floor is labelled done-for-you');
  assert.match(byId.floor.hint, /Already fine/);
  // Nothing else is auto: the user still has real first steps to do.
  for (const s of steps.filter(x => !['door', 'floor'].includes(x.id))) assert.equal(s.auto, undefined, `${s.id} is never auto`);
  const p = checklistProgress(steps);
  assert.equal(p.next.id, 'enemy', 'next points at the first thing the user must actually do');
});

test('BEG-8: without the starter flag nothing is auto (existing behaviour preserved)', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 1 });
  assert.ok(steps.every(s => s.auto === undefined));
  assert.equal(steps.find(s => s.id === 'door').done, true);
});

test('BEG-8: a starter room whose floor was erased is not "already fine" anywhere', () => {
  const steps = levelChecklist({ map: emptyMap(), doors: 0, starter: true });
  assert.equal(steps.find(s => s.id === 'floor').done, false);
  assert.equal(steps.find(s => s.id === 'floor').auto, undefined);
  assert.equal(steps.find(s => s.id === 'door').auto, undefined);
  assert.equal(checklistProgress(steps).next.id, 'door');
});

// V6-beginner-4/5: "Leave a reward" counts every reward the game actually gives — a placed
// mini-boss whose heart-piece reward is set in the Bosses editor counts, and a sign counts only
// when it has words (the game leaves out a sign with none).
test('reward step counts a mini-boss heart piece and a sign with words, not an empty sign (V6-beginner-4/5)', () => {
  const place = ch => {
    const rows = starterMap().map(r => [...r]);
    rows[14][5] = ch;
    return rows.map(r => r.join(''));
  };
  // A mini-boss glyph whose reward is set (rewardFoes from foeReward) counts with no o/g/m/k/S tile.
  assert.equal(levelChecklist({ map: place('1'), doors: 1, rewardFoes: ['1'] }).find(s => s.id === 'reward').done, true);
  // The same glyph with no reward set does not count.
  assert.equal(levelChecklist({ map: place('1'), doors: 1, rewardFoes: [] }).find(s => s.id === 'reward').done, false);
  // A sign with words counts; an empty (or spaces-only) sign does not — the game leaves it out.
  assert.equal(levelChecklist({ map: place('S'), doors: 1, signTexts: ['hello'] }).find(s => s.id === 'reward').done, true);
  assert.equal(levelChecklist({ map: place('S'), doors: 1, signTexts: [''] }).find(s => s.id === 'reward').done, false);
  assert.equal(levelChecklist({ map: place('S'), doors: 1, signTexts: ['   '] }).find(s => s.id === 'reward').done, false);
  // The tiles still count as before.
  assert.equal(levelChecklist({ map: place('o'), doors: 1, signTexts: [] }).find(s => s.id === 'reward').done, true);
});

test('BEG-8: auto steps still count as done (they are fine, just labelled)', () => {
  const steps = levelChecklist({ map: starterMap(), doors: 2, starter: true, saved: true });
  const p = checklistProgress(steps);
  assert.ok(p.done >= 3, `door+floor+saved counted (${p.done} of ${p.total})`);
});

// V6-rooms-3: only a Boss shuts Boss gates (js/works/run/run-gates.js, or the room's game boss).
// A Mini-boss has no fight, so the step must not promise that its gates close.
test('V6-rooms-3: the gates step says they close only when a Boss fights in the room', () => {
  // A gate with rock past both ends (sealed), and your own enemy '1' in the room.
  const map = starterMap().map((row, r) => r === 11 ? row.slice(0, 5) + '#' + row.slice(6)
    : r === 12 || r === 13 ? row.slice(0, 5) + 'G' + row.slice(6)
      : r === 14 ? row.slice(0, 5) + 'G' + row.slice(6, 20) + '1' + row.slice(21) : row);
  const gates = extra => levelChecklist({ map, doors: 1, foeGlyphs: ['1'], ...extra }).find(s => s.id === 'boss-gates');

  const mini = gates({ bossGlyphs: [] }); // '1' is a Mini-boss: a foe, but not a boss
  assert.equal(mini.done, true, 'the gate itself is built well');
  assert.doesNotMatch(mini.hint, /close while the fight runs/);
  assert.match(mini.hint, /stay open/);
  assert.match(mini.hint, /Mini-boss does not count/);

  assert.match(gates({ bossGlyphs: ['1'] }).hint, /close while the fight runs/, 'your own Boss');
  assert.match(gates({ boss: 'clerk' }).hint, /close while the fight runs/, 'a game boss');
  assert.match(gates({ bossGlyphs: ['2'] }).hint, /stay open/, 'a Boss of yours that is not in this room');
});

test('V6-rooms-3: the Room editor tells the checklist which of your enemies are a Boss', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  assert.match(src, /bossGlyphs: Object\.keys\(data\.foes\)\.filter\(g => foeTier\(data\.foes\[g\]\) === 'boss'\)/);
});

// V7-rooms-3: a door whose whole opening the build keeps as floor (the painted floor rises
// to the door's top row) is buried — the hero lands inside the rock and cannot walk back,
// and the game's strict checks refuse the room (share-rules finds no arrival spot). The
// checklist must not tick it; it warns once, naming the spot and the cause.
test('V7-rooms-3: a door buried under a raised floor is not ticked, and the warning names the spot and the cause', () => {
  const blank = floorTop => Array.from({ length: 17 }, (_, r) =>
    Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= floorTop ? '#' : '.')).join(''));
  const door = { side: 'L', wall: 0, a: 11, b: 14, deep: true, to: 'A9' };
  const stepOf = (map, doorways = [door]) => levelChecklist({ map, doors: doorways.length, doorways, room: 'A10' }).find(s => s.id === 'door');

  for (const floorTop of [11, 10]) { // at the door's top row, and above the whole door
    const map = blank(floorTop);
    assert.equal(buriedDoor(map, door), true, `floor from row ${floorTop} buries the door`);
    const s = stepOf(map);
    assert.equal(s.done, false, 'a buried door is not linked');
    assert.equal(s.warn, true, 'shown as a warning, once');
    assert.match(s.hint, /the floor covers this door/);
    assert.match(s.hint, /the left edge of A10, rows 11–14 \(door to A9\)/, 'names the room, the edge, the rows and the neighbour');
    assert.match(s.hint, /clear the tiles in front of it or move the door/);
  }
  // The normal raised-floor door (floor surface one row below the door's top row, wave 6)
  // and the tunnelled rock stripe still link the room and walk both ways in the game.
  assert.equal(buriedDoor(blank(12), door), false, 'floor below the door top row is a floor the door stands on');
  assert.equal(stepOf(blank(12)).done, true);
  const stripe = blank(15).map((row, r) => r >= 1 ? row.slice(0, 1) + '###' + row.slice(4) : row);
  assert.equal(buriedDoor(stripe, door), false, 'a stripe just inside the wall is tunnelled, not kept');
  assert.equal(stepOf(stripe).done, true);
  // Only a deep side door can be buried this way: a shipped (non-deep) door is carved open
  // and a top/bottom doorway is never a floor band.
  assert.equal(buriedDoor(blank(11), { ...door, deep: false }), false);
  assert.equal(buriedDoor(blank(11), { side: 'T', wall: 0, a: 11, b: 14, deep: true }), false);
  // Old callers (doors counted, no doorways listed) keep the old tick.
  assert.equal(levelChecklist({ map: blank(11), doors: 1 }).find(s => s.id === 'door').done, true);
});

// V7BEGIN-1: a tall room's top side door (rows 12-15) with its first plank at row 19 has
// no landing inside: doors.test.mjs places the hero just inside at the opening's bottom
// row and holds toward the door, and with nothing at that row the hero falls past the
// opening and never crosses — while the way-back check (which may jump from the lower
// plank) ticked fine. The checklist must warn once, naming the door and the ledge to add.
test('V7BEGIN-1: a side door opening over a drop warns once, naming the door and the ledge to add', () => {
  const shaft = plankRow => {
    const g = Array.from({ length: 68 }, (_, r) =>
      Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 66 ? '#' : '.')));
    if (plankRow != null) for (let c = 1; c <= 3; c++) g[plankRow][c] = '=';
    return g.map(r => r.join(''));
  };
  const door = { side: 'L', wall: 0, a: 12, b: 15, deep: true, to: 'A10' };
  const stepOf = map => levelChecklist({ map, doors: 1, doorways: [door], room: 'B9' }).find(s => s.id === 'door');

  const drop = stepOf(shaft(19)); // the beginner's shaft: first plank well below the door
  assert.equal(drop.done, false, 'a door over a drop does not link the room');
  assert.equal(drop.warn, true, 'shown as a warning, once');
  assert.match(drop.hint, /opens over a drop/);
  assert.match(drop.hint, /the left edge of B9, rows 12–15 \(door to A10\)/, 'names the room, the edge, the rows and the neighbour');
  assert.match(drop.hint, /Add a ledge under this door/);
  assert.match(drop.hint, /at row 16/, 'names the tile row the ledge belongs on (the hero’s feet row)');
  assert.match(drop.hint, /or move the door down/);

  assert.equal(stepOf(shaft(16)).done, true, 'a plank at the feet row is the landing');
  assert.equal(stepOf(shaft(17)).done, false, 'one row too low and the hero falls past');
  const bare = shaft(16); // plank from the second tile in: the inside tile itself is bare
  const bareMap = bare.map((row, r) => r === 16 ? row.replace('=', '.') : row);
  assert.equal(stepOf(bareMap).done, false, 'a ledge that misses the inside tile does not count');
  // A new tall room (starter floor at the shaft bottom, door made for you) warns at once
  // instead of showing the door already fine.
  const starter = levelChecklist({ map: shaft(null), doors: 1, doorways: [door], room: 'B9', starter: true }).find(s => s.id === 'door');
  assert.equal(starter.done, false);
  assert.equal(starter.auto, undefined, 'a drop door is never "already fine"');
  assert.match(starter.hint, /opens over a drop/);
  // Buried still wins over the drop warning when both fit (one warning per room).
  const buriedShaft = Array.from({ length: 68 }, (_, r) =>
    Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 11 ? '#' : '.')).join(''));
  const both = stepOf(buriedShaft);
  assert.match(both.hint, /the floor covers this door/, 'the buried-door warning takes precedence');
  assert.doesNotMatch(both.hint, /opens over a drop/);
});

// V9-PER-1: slag painted as the floor row just inside a side door. The hero is returned
// to his foothold every time he steps in, so the door is not linked — but there is no
// drop, and the ledge remedy ("paint rock at row 16") points at border rock that is
// already there. The checklist must name the slag and its tile instead.
test('V9-PER-1: a door landing on slag warns about the slag, not a drop', () => {
  const slagMap = () => {
    const g = Array.from({ length: 17 }, (_, r) =>
      Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 15) ? '#' : '.'));
    for (let c = 26; c <= 28; c++) g[15][c] = '~';
    return g.map(r => r.join(''));
  };
  const door = { side: 'R', wall: 29, a: 12, b: 15, deep: true, to: 'A91' };
  const stepOf = map => levelChecklist({ map, doors: 1, doorways: [door], room: 'A90' }).find(s => s.id === 'door');
  const s = stepOf(slagMap());
  assert.equal(s.done, false, 'a slag landing does not link the room');
  assert.equal(s.warn, true, 'shown as a warning, once');
  assert.match(s.hint, /lands on slag/);
  assert.match(s.hint, /28,15/);
  assert.match(s.hint, /Paint rock or air over the slag/);
  assert.doesNotMatch(s.hint, /opens over a drop/);
  assert.doesNotMatch(s.hint, /Add a ledge/);
  // The same room with plain rock where the slag is links fine.
  assert.equal(stepOf(slagMap().map(r => r.replaceAll('~', '#'))).done, true);
});

test('V7BEGIN-1: every shipped side door has a landing (the rule never warns on the game’s own doors)', async () => {
  const { MAPS, DOOR_TABLE } = await import('../../js/works/room-maps.js');
  const { carvedLines, doorLanding } = await import('../../js/works/world/door-carve.js');
  let sideDoors = 0;
  for (const [room, doors] of Object.entries(DOOR_TABLE)) {
    for (const d of doors) {
      if (d.side !== 'L' && d.side !== 'R') continue;
      sideDoors++;
      const carved = carvedLines(MAPS[room], [d]);
      assert.equal(doorLanding(carved, d), true, `${room} -> ${d.to} (${d.side} rows ${d.a}-${d.b}) has a landing`);
    }
  }
  assert.ok(sideDoors > 20, `the guard covers the shipped side doors (${sideDoors})`);
});

// V7-BEG-1b: the thin-slab residual of V7BEGIN-1. A rock slab 1-3 tiles wide standing at
// the opening's bottom rows embeds the hero placed just inside (feet row 16): the physics
// push-out throws him sideways off the slab and he falls past the opening, so doors.test
// refuses the crossing — the one-tile feet-row rule called these landings. doorLanding now
// models the hero's real 8x14 box, the push-out and the held walk, so editor and check agree.
test('V7-BEG-1b: thin rock slabs at the opening warn like the crossing check refuses them', () => {
  const door = { side: 'L', wall: 0, a: 12, b: 15, deep: true, to: 'A10' };
  const shaftWith = paint => {
    const g = Array.from({ length: 68 }, (_, r) =>
      Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 66 ? '#' : '.')));
    paint(g);
    return g.map(r => r.join(''));
  };
  const slab = (cols, top) => shaftWith(g => { for (let r = top; r < 66; r++) for (const c of cols) g[r][c] = '#'; });
  const stepOf = map => levelChecklist({ map, doors: 1, doorways: [door], room: 'B9' }).find(s => s.id === 'door');
  // Slabs the real crossing refuses (hero thrown sideways off the ledge): all warn.
  for (const [name, map] of [
    ['one-wide slab from row 15', slab([1], 15)],
    ['one-wide slab from row 14', slab([1], 14)],
    ['two-wide slab from row 14', slab([1, 2], 14)],
    ['three-wide slab from row 13', slab([1, 2, 3], 13)],
  ]) {
    const s = stepOf(map);
    assert.equal(s.done, false, `${name}: not linked`);
    assert.equal(s.warn, true, `${name}: warns`);
    assert.match(s.hint, /opens over a drop/, `${name}: names the drop`);
  }
  // The neighbouring shapes the crossing allows still tick.
  assert.equal(stepOf(slab([1, 2], 15)).done, true, 'two-wide slab from row 15: pushed into the doorway, crosses');
  assert.equal(stepOf(slab([1, 2, 3], 15)).done, true, 'three-wide slab from row 15 crosses');
  const fullFloor = shaftWith(g => { for (let r = 13; r < 66; r++) for (let c = 1; c < 29; c++) g[r][c] = '#'; });
  assert.equal(stepOf(fullFloor).done, true, 'a full floor raised to row 13 crosses (pushed up out of it)');
  // One rock tile at the feet-up row with the floor starting a tile in: thrown right, falls.
  const sideFloor = shaftWith(g => { g[15][1] = '#'; for (let c = 2; c < 29; c++) g[16][c] = '#'; });
  const sf = stepOf(sideFloor);
  assert.equal(sf.done, false, 'single tile with floor starting one tile in: thrown right and falls');
  assert.match(sf.hint, /opens over a drop/);
});

test('V7-rooms-3: the Room editor passes each doorway’s neighbour and its own id to the checklist', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  assert.match(src, /shutter: !!d\.shutter, to: d\.to \}/);
  assert.match(src, /starter: isStarterMap\(\), room: cur\.id \}/);
});
