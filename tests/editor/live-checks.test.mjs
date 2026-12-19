// Live checks in the room editor (editor/rooms/live-checks-core.js): the build's error
// lines become problems with a room and tile, in plain English for the chip,
// the canvas marks and the world map. The drawing helpers in live-checks.js are
// checked against a fake canvas context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProblem, parseProblems, friendlyMessage, tileMarks, countByRoom, bannerProblems, problemsForRoom, problemSummary, isServerProblem, fingerprint } from '../../editor/rooms/live-checks-core.js';
import { drawTileMarks, drawMapProblemBadge } from '../../editor/rooms/live-checks.js';

test('an opening in the wall is a problem at its tile, in plain words', () => {
  const p = parseProblem('A9: opening at 29,5 is not a door');
  assert.equal(p.room, 'A9');
  assert.equal(p.col, 29);
  assert.equal(p.row, 5);
  assert.equal(p.kind, 'opening-not-door');
  assert.equal(p.raw, 'A9: opening at 29,5 is not a door');
  const text = friendlyMessage(p);
  assert.match(text, /not a door/);
  assert.match(text, /Fill it with rock/);
  assert.notEqual(text, p.raw);
});

test('rock behind a door keeps the tile inside the door', () => {
  const p = parseProblem('A9: rock behind door R->A1 at 3,4');
  assert.equal(p.room, 'A9');
  assert.deepEqual([p.col, p.row], [3, 4]);
  assert.equal(p.kind, 'rock-behind-door');
  assert.match(friendlyMessage(p), /behind a door/);
});

// V7-rooms-3: reach and entry fairness report the same buried door in near-identical words.
// The Checks panel shows ONE plain warning naming the door and the cause (the floor covers it).
test('a buried door is one warning in plain words, not two near-identical ones', () => {
  const reach = 'A10: no spot to arrive on from the door from A9 — clear the doorway so the hero lands inside the room';
  const fairness = 'A10: no arrival spot from the door from A9 — clear the doorway so the hero lands inside the room';
  const problems = parseProblems([reach, fairness]);
  assert.equal(problems.length, 1, 'the two reports of one buried door dedupe to one problem');
  assert.equal(problems[0].kind, 'door-buried');
  assert.equal(problems[0].room, 'A10');
  const text = friendlyMessage(problems[0]);
  assert.match(text, /The floor covers the door from A9/);
  assert.match(text, /inside A10/);
  assert.match(text, /Clear the tiles in front of the door, or move the door/);
  // Two different buried doors (different neighbours) stay two warnings.
  const two = parseProblems([reach, 'A10: no arrival spot from the door from A1 — clear the doorway so the hero lands inside the room']);
  assert.equal(two.length, 2);
  // Rooms are counted once each for the chip.
  assert.deepEqual(countByRoom(problems), { A10: 1 });
});

// V8-RM-3: the author's buried-door line (the door-landing judge), the reach line and the
// fairness line are one fault. The Checks panel shows it once, in the floor remedy's words.
test('a buried door is one Checks warning with the floor remedy (V8-RM-3)', () => {
  const author = 'A10: the door to A9 (L) is covered by the floor — clear the tiles in front of it or move the door';
  const reach = 'A10: no spot to arrive on from the door from A9 — clear the doorway so the hero lands inside the room';
  const fairness = 'A10: no arrival spot from the door from A9 — clear the doorway so the hero lands inside the room';
  const problems = parseProblems([author, reach, fairness]);
  assert.equal(problems.length, 1, 'the three reports of one buried door dedupe to one problem');
  const text = friendlyMessage(problems[0]);
  assert.match(text, /floor covers this door/i);
  assert.match(text, /clear the tiles in front of it/i);
  assert.doesNotMatch(text, /ledge/i, 'a buried door never gets the add-a-ledge remedy');
  assert.doesNotMatch(problems[0].raw, /opens over a drop/);
});

// V7BEGIN-1: a side door with no landing just inside (the author warns "opens over a
// drop") reads in plain words, naming the ledge fix — never the build's shorthand.
test('a door over a drop is one plain warning naming the ledge', () => {
  const p = parseProblem('B9: the door to A10 (R) opens over a drop — add a ledge under this door (paint rock or a plank at 28,16), or move the door down');
  assert.equal(p.room, 'B9');
  assert.equal(p.kind, 'door-drop');
  const text = friendlyMessage(p);
  assert.match(text, /opens over a drop/);
  assert.match(text, /Add a ledge under the door/);
  assert.match(text, /or move the door down/);
  // The ledge tile the author names (28,16) is where the mark lands.
  assert.deepEqual(tileMarks([p], 'B9').map(m => [m.col, m.row]), [[28, 16]]);
});

// V9-PER-1: slag (or spikes) as the floor just inside a door is a hazard landing, not a
// drop: the Checks panel names the hazard and its tile, never the add-a-ledge remedy
// (whose tile is already border rock when the slag replaces the floor row).
test('a door landing on slag is one plain warning naming the slag tile (V9-PER-1)', () => {
  const p = parseProblem('A90: the door to A91 (R) lands on slag at 28,15 — paint rock or air over the slag just inside the door, or move the door');
  assert.equal(p.room, 'A90');
  assert.equal(p.kind, 'door-hazard');
  const text = friendlyMessage(p);
  assert.match(text, /lands on slag/);
  assert.match(text, /28,15/);
  assert.match(text, /Paint rock or air over the slag/);
  assert.doesNotMatch(text, /ledge|opens over a drop/);
  assert.deepEqual(tileMarks([p], 'A90').map(m => [m.col, m.row]), [[28, 15]]);
});

// V9-RM-2: dedup is per fault (door + kind), not per room pair. Two different door faults
// to the same neighbour both show, in either order; the three reporters of ONE fault
// (author + reach + fairness) still collapse to one.
test('two different door faults to the same neighbour both show in Checks (V9-RM-2)', () => {
  const buried = 'A9: the door to A1 (L) is covered by the floor — clear the tiles in front of it or move the door';
  const drop = 'A9: the door to A1 (R) opens over a drop — add a ledge under this door (paint rock or a plank at 28,16), or move the door down';
  for (const lines of [[buried, drop], [drop, buried]]) {
    const problems = parseProblems(lines);
    assert.equal(problems.length, 2, `both faults show (order: ${lines[0] === buried ? 'buried first' : 'drop first'})`);
    assert.deepEqual(problems.map(p => p.kind).sort(), ['door-drop', 'door-floor']);
  }
  // Two buried doors, L and R, to the same neighbour: two faults.
  const buriedR = 'A9: the door to A1 (R) is covered by the floor — clear the tiles in front of it or move the door';
  assert.equal(parseProblems([buried, buriedR]).length, 2);
  // Two drop doors on the same side to the same neighbour, different ledge tiles: two faults.
  const dropLow = 'A9: the door to A1 (R) opens over a drop — add a ledge under this door (paint rock or a plank at 28,5), or move the door down';
  assert.equal(parseProblems([drop, dropLow]).length, 2);
  // The identical line twice is still one fault.
  assert.equal(parseProblems([drop, drop]).length, 1);
  // Buried L + drop R + the reach/fairness pair for the buried door = two faults, not three
  // and not one swallowed: the generic reporters dedupe against the buried door they name.
  const reach = 'A9: no spot to arrive on from the door from A1 — clear the doorway so the hero lands inside the room';
  const fairness = 'A9: no arrival spot from the door from A1 — clear the doorway so the hero lands inside the room';
  const three = parseProblems([buried, drop, reach, fairness]);
  assert.equal(three.length, 2, 'author pair plus generic pair reports two faults');
  assert.deepEqual(three.map(p => p.kind).sort(), ['door-drop', 'door-floor']);
});

test('a problem with no tile has no coordinates and goes to the banner', () => {
  const p = parseProblem('A9: the map must be 60 x 34 tiles (2 x 2 cells)');
  assert.equal(p.room, 'A9');
  assert.equal(p.col, null);
  assert.equal(p.row, null);
  assert.match(friendlyMessage(p), /wrong size/);
  assert.match(friendlyMessage(p), /60 x 34/);
  assert.deepEqual(bannerProblems([p], 'A9'), [p]);
  assert.deepEqual(bannerProblems([p], 'A1'), []); // another room's banner stays clean
  assert.deepEqual(tileMarks([p], 'A9'), []);
});

test('scenery and door lines still give their room', () => {
  const art = parseProblem("scenery A9 #2: no drawing called 'tree'");
  assert.equal(art.room, 'A9');
  assert.equal(art.col, null);
  assert.match(friendlyMessage(art), /'tree' is missing/);

  const block = parseProblem("scenery A9: block 'rock' outside the room at 40,2");
  assert.equal(block.room, 'A9');
  assert.deepEqual([block.col, block.row], [40, 2]);
  assert.match(friendlyMessage(block), /outside the room/);

  const door = parseProblem('door A9-A1: unknown room');
  assert.equal(door.room, 'A9');
  assert.match(friendlyMessage(door), /does not exist/);
});

test('the spawn rule is a whole-game problem', () => {
  const p = parseProblem('spawn P must be only in A1 (found in A1,B9)');
  assert.equal(p.room, null);
  assert.equal(p.kind, 'spawn');
  assert.match(friendlyMessage(p), /start marker \(P\)/);
  assert.deepEqual(bannerProblems([p], 'C3'), [p]); // shown in every room's banner
});

test('unknown tiles name the tile; unknown lines keep their words', () => {
  const p = parseProblem("B7: unknown tile 'Z' at 2,3");
  assert.match(friendlyMessage(p), /Tile 'Z'/);
  assert.deepEqual([p.col, p.row], [2, 3]);

  const other = parseProblem('C2: something odd happened here');
  assert.equal(other.kind, 'other');
  assert.equal(other.room, 'C2');
  assert.equal(friendlyMessage(other), 'Something odd happened here.');
  assert.equal(friendlyMessage('C2: something odd happened here'), 'Something odd happened here.');
});

test('problems group by room, and tiles collect every problem on them', () => {
  const problems = parseProblems([
    'A9: opening at 5,0 is not a door',
    'A9: opening at 5,0 is not a door',
    'A9: rock behind door L->A1 at 5,0',
    'A9: the wake spawn P belongs to A1 only',
    'B2: unknown tile \'Z\' at 1,1',
    'spawn P must be only in A1 (found in none)',
    '',
    null,
  ]);
  assert.equal(problems.length, 6);
  assert.deepEqual(countByRoom(problems), { A9: 4, B2: 1 });
  assert.equal(problemsForRoom(problems, 'A9').length, 4);
  const marks = tileMarks(problems, 'A9');
  assert.equal(marks.length, 1);
  assert.deepEqual([marks[0].col, marks[0].row], [5, 0]);
  assert.equal(marks[0].problems.length, 3);
  assert.equal(problemSummary(0), '✓ No problems');
  assert.equal(problemSummary(1), '⚠ 1 problem');
  assert.equal(problemSummary(3), '⚠ 3 problems');
});

test('a dead server is not a room problem', () => {
  assert.equal(isServerProblem(['The dev server is not running: start it with npm start, or PORT=8080 node tools/serve.mjs (or use Export JSON).']), true);
  assert.equal(isServerProblem(['save failed: fetch failed']), true);
  assert.equal(isServerProblem(['A9: opening at 29,5 is not a door']), false);
  assert.equal(isServerProblem([]), false);
});

test('the fingerprint ignores key order but sees every tile change', () => {
  const a = { rooms: { A9: { map: ['#.#'] } }, doors: [] };
  const b = { doors: [], rooms: { A9: { map: ['#.#'] } } };
  const c = { rooms: { A9: { map: ['###'] } }, doors: [] };
  assert.equal(fingerprint(a), fingerprint(b));
  assert.notEqual(fingerprint(a), fingerprint(c));
  assert.notEqual(fingerprint(a), fingerprint({ rooms: a.rooms, doors: [['A9', 'A1', {}]] }));
});

test('canvas marks outline each bad tile once, with its label', () => {
  const calls = [];
  const ctx = {
    save() { calls.push('save'); }, restore() { calls.push('restore'); },
    strokeRect(x, y, w, h) { calls.push(['rect', x, y, w, h]); },
    fillRect(x, y, w, h) { calls.push(['fill', x, y, w, h]); },
    fillText(t, x, y) { calls.push(['text', t, x, y]); },
    measureText(t) { return { width: t.length * 6 }; },
  };
  drawTileMarks(ctx, [{ col: 3, row: 4, problems: [] }], 32);
  const rects = calls.filter(c => Array.isArray(c) && c[0] === 'rect');
  assert.equal(rects.length, 1);
  assert.deepEqual(rects[0].slice(1, 3), [3 * 32 + 1.44, 4 * 32 + 1.44]);
  assert.ok(calls.some(c => Array.isArray(c) && c[0] === 'text' && c[1] === '3,4'));
  drawTileMarks(ctx, [], 32);
  assert.equal(calls.filter(c => Array.isArray(c) && c[0] === 'rect').length, 1); // nothing more drawn
});

test('the world-map badge is a red dot carrying the count', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
    arc(x, y, r) { calls.push(['arc', x, y, r]); },
    fillText(t, x, y) { calls.push(['text', t, x, y]); },
  };
  drawMapProblemBadge(ctx, [2, 10, 1, 1], 18, 3);
  assert.deepEqual(calls[0], ['arc', 54, 180, 10]);
  assert.deepEqual(calls[1], ['text', '3', 54, 180.5]);
  drawMapProblemBadge(ctx, [2, 10, 1, 1], 18, 0);
  assert.equal(calls.length, 2); // no badge without problems
});
