// The Unending Works: presentation (js/works/view/render.js, ui.js, title.js and the menu integration).
// The whole-game title (Continue / New Game with confirmation / Training / Settings / Credits), the
// Training screen, the Works pause items, the in-game UI input (dialog, scene choice, rest menu,
// map from the rest menu), the spoiler-safe map model, HUD layout helpers, and draw smoke tests on
// a fake canvas (no throw for every overlay).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { worksSim, works, col } from '../../support/works-kit.mjs';
import { resetStorage, makeSim } from '../../support/harness.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
globalThis.devicePixelRatio ??= 1;

const menuMod = await import('../../../js/ui/menu.js');
const ui = await import('../../../js/works/view/ui.js');
const render = await import('../../../js/works/view/render.js');
const { drawWorksTitle } = await import('../../../js/works/view/title.js');
const { UI_INPUT } = works;
const coreSettings = await import('../../../js/core/settings.js');
const audioSettings = await import('../../../js/works/audio/settings.js');

// A scripted menu input (same shape as tests/engine/m4.test.mjs).
const press = (names) => ({ pressed: a => names.includes(a), mouseMoved: false, mouseX: -1, mouseY: -1, justPressed: new Set() });

function titleActions(over = {}) {
  const calls = [];
  const rec = name => () => calls.push(name);
  return {
    calls,
    stationList: () => [], trialSaved: () => false, trialPlayed: () => false,
    worksSaved: () => false, worksInfo: () => null,
    worksContinue: rec('worksContinue'), worksNew: rec('worksNew'),
    trialContinue: rec('trialContinue'), trialNew: rec('trialNew'), test: rec('test'), tutorial: rec('tutorial'),
    showMe: target => calls.push(`showMe:${target.key}`),
    exportAnalytics: rec('export'), title: rec('title'), worksMap: rec('worksMap'), worksRetry: rec('worksRetry'),
    switchLabel: () => 'ASSISTED', isFullscreen: () => false,
    ...over,
  };
}
const worksTitle = () => { const m = menuMod.createMenu(); m.root = 'works'; menuMod.openTitle(m); return m; };
const labels = (menu, world, actions) => menuMod.menuLabels(menu, world, actions);
const go = (menu, world, actions, ...names) => { for (const n of names) menuMod.updateMenu(menu, press([n]), world, actions); };

// --- title, training, pause ---------------------------------------------------------------------
test('ui: the whole-game title lists New Game first without a save, Continue first with one', () => {
  const s = worksSim('ZF');
  const a = titleActions();
  const m = worksTitle();
  assert.deepEqual(labels(m, s.world, a), ['New Game', '1v1', 'Training', 'Settings', 'Credits']);
  go(m, s.world, a, 'confirm');
  assert.deepEqual(a.calls, ['worksNew'], 'no save: New Game starts at once');
  assert.equal(m.open, false);

  const b = titleActions({ worksSaved: () => true });
  const m2 = worksTitle();
  assert.deepEqual(labels(m2, s.world, b), ['Continue', 'New Game', '1v1', 'Training', 'Settings', 'Credits']);
  go(m2, s.world, b, 'confirm');
  assert.deepEqual(b.calls, ['worksContinue']);
});

test('ui: New Game over a save asks first, defaults to No, and back / menu keep the title', () => {
  const s = worksSim('ZF');
  const a = titleActions({ worksSaved: () => true });
  const m = worksTitle();
  go(m, s.world, a, 'down', 'confirm');
  assert.equal(m.screen, 'confirm');
  assert.equal(m.cursor, 1, 'the cursor starts on No');
  assert.match(m.confirm.item.confirm, /erased/);
  go(m, s.world, a, 'confirm');
  assert.equal(m.screen, 'title');
  assert.deepEqual(a.calls, []);
  go(m, s.world, a, 'confirm', 'menu');
  assert.equal(m.screen, 'confirm', 'the menu key does not cancel a question asked on the title');
  go(m, s.world, a, 'back');
  assert.equal(m.screen, 'title');
  go(m, s.world, a, 'confirm', 'up', 'confirm');
  assert.deepEqual(a.calls, ['worksNew']);
});

test('ui: without a root the title is the legacy chapter title (unchanged)', () => {
  const s = worksSim('ZF');
  const m = menuMod.createMenu();
  menuMod.openTitle(m);
  assert.deepEqual(labels(m, s.world, titleActions()), ['New Run', 'Training Room', 'Tutorial', 'Settings', 'Credits']);
});

test('ui: title 1v1 lists every target as pictures, turns its page, and back returns to the title', () => {
  const s = worksSim('ZF');
  const a = titleActions();
  const m = worksTitle();
  go(m, s.world, a, 'down', 'confirm');
  assert.equal(m.screen, 'showme');
  const roster = labels(m, s.world, a);
  assert.equal(roster[0], 'The Counterweight');
  assert.ok(roster.includes('The Registrar') && roster.includes('The Weighmaster') && roster.includes('Bell Hound'), roster.join(', '));
  // A 4 x 2 grid: Down steps four tiles, and the page turns with the cursor.
  for (let i = 0; i < 9; i++) go(m, s.world, a, 'down');
  const afterDowns = (9 * 4) % roster.length;
  assert.equal(m.cursor, afterDowns);
  assert.ok(m.top > 0 || afterDowns < 8, 'the grid tracks the cursor page');
  go(m, s.world, a, 'left', 'up', 'right', 'down');
  assert.equal(m.cursor, afterDowns, 'the grid wraps by column and row');
  go(m, s.world, a, 'back');
  assert.equal(m.screen, 'title');
  assert.equal(labels(m, s.world, a)[m.cursor], '1v1');
  go(m, s.world, a, 'confirm');
  for (let i = 0; i < roster.indexOf('The Weighmaster'); i++) go(m, s.world, a, 'right');
  assert.equal(roster[m.cursor], 'The Weighmaster');
  go(m, s.world, a, 'confirm');
  assert.equal(m.open, false, 'choosing a target closes the title to start the 1v1');
  assert.deepEqual(a.calls, ['showMe:boss:weighmaster']);
});

test('ui: Training holds the original modes; back returns to the title on Training', () => {
  const s = worksSim('ZF');
  const a = titleActions();
  const m = worksTitle();
  go(m, s.world, a, 'down', 'down', 'confirm');
  assert.equal(m.screen, 'training');
  assert.deepEqual(labels(m, s.world, a), ['Tutorial', 'Sandbox', 'The First Trial']);
  const saved = titleActions({ trialSaved: () => true, trialPlayed: () => true });
  assert.deepEqual(labels(m, s.world, saved), ['Tutorial', 'Sandbox', 'The First Trial · Continue', 'The First Trial · New Run', 'Export play data (local)']);
  go(m, s.world, a, 'back');
  assert.equal(m.screen, 'title');
  assert.equal(labels(m, s.world, a)[m.cursor], 'Training');
  go(m, s.world, a, 'confirm', 'down', 'confirm');
  assert.deepEqual(a.calls, ['test'], 'Sandbox opens the training room');
  assert.equal(m.open, false);
  // The First Trial's New Run over its save asks first, under the Training screen.
  const m2 = worksTitle();
  go(m2, s.world, saved, 'down', 'down', 'confirm', 'down', 'down', 'down', 'confirm');
  assert.equal(m2.screen, 'confirm');
  assert.equal(m2.confirm.from, 'training');
});

test('ui: the Works pause menu has Map and Return to last rest, no sandbox items', () => {
  const s = worksSim('ZF');
  const a = titleActions();
  const m = menuMod.createMenu();
  menuMod.openMenu(m);
  const l = labels(m, s.world, a);
  assert.deepEqual(l.slice(0, 2), ['Resume', 'Map']);
  for (const want of ['Settings', 'Return to last rest', 'Return to title']) assert.ok(l.includes(want), want);
  for (const gone of ['Restart from checkpoint', 'Play tutorial', 'Training room', 'Toggle controls help', 'Loadout', 'Weapon switching']) assert.ok(!l.includes(gone), gone);
  // The sandbox keeps its items.
  const sb = makeSim('flat');
  const ls = labels(m, sb.world, a);
  assert.ok(!ls.includes('Map') && ls.includes('Restart from checkpoint'));
});

// --- in-game UI input (ui.js handlers through run.js) ------------------------------------------
test('ui: ui.js replaces run.js defaults', () => {
  for (const k of ['dialog', 'scene', 'rest', 'map']) assert.equal(UI_INPUT[k], ui.WORKS_UI_INPUT[k], k);
});

test('ui: dialog advances on interact / jump / confirm and closes on back', () => {
  const s = worksSim('ZF');
  works.openUi(s.world, { kind: 'dialog', name: 'X', lines: ['one', 'two', 'three'], line: 0 });
  s.step(20);
  assert.deepEqual(render.dialogPage(s.run.ui), { text: 'one', index: 0, count: 3, last: false });
  // (each short line has finished typing within the 20 steps between presses)
  s.input.tap('interact'); s.step(20);
  s.input.tap('confirm'); s.step(20);
  assert.equal(render.dialogPage(s.run.ui).last, true);
  s.input.tap('jump'); s.step(1);
  assert.equal(s.run.ui, null);
  works.openUi(s.world, { kind: 'dialog', name: 'X', lines: ['one', 'two'], line: 0 });
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui.line, 0, 'the press that opened it never advances it');
  s.step(20);
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui, null);
});

test('ui: typewriter: a line appears letter by letter; the first press shows it all, the next goes on', () => {
  const s = worksSim('ZF');
  const long = 'The lift east of here wants a key from the top of the Works. It always has.';
  works.openUi(s.world, { kind: 'dialog', name: 'X', lines: [long, 'two'], line: 0 });
  s.step(20);
  const part = works.typeShown(s.run.ui);
  assert.ok(part > 0 && part < long.length, `typing (${part} of ${long.length})`);
  assert.equal(works.typeDone(s.run.ui), false);
  const cut = render.typed(['The lift east of here', 'wants a key'], 24);
  assert.deepEqual(cut, ['The lift east of here', 'wa'], 'a wrapped line break costs one letter');
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui.line, 0, 'the first press does not skip the line');
  assert.equal(works.typeDone(s.run.ui), true, 'it shows the whole line');
  s.input.tap('jump'); s.step(1);
  assert.equal(s.run.ui.line, 1, 'the next press goes on');
  assert.equal(works.typeDone(s.run.ui), false, 'the new line types from its start');
  assert.ok(works.typeShown(s.run.ui) <= 1);
  // Left alone, a line finishes by itself (about 42 letters a second, short pauses at stops).
  works.openUi(s.world, { kind: 'dialog', name: 'X', lines: [long], line: 0 });
  s.step(Math.ceil(120 * (long.length / works.TYPE_CPS + 1)));
  assert.equal(works.typeDone(s.run.ui), true);
  // Back closes at once, even mid-line.
  works.openUi(s.world, { kind: 'dialog', name: 'X', lines: [long], line: 0 });
  s.step(20);
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui, null);
});

test('ui: typewriter: a scene page types too, and its choices wait for the whole text', () => {
  const s = worksSim('ZF');
  const pages = [{ text: 'A long first page of the scene, still being written out.' }, { text: 'Which body do you want back?', choice: ['Stay', 'Go'] }];
  works.openUi(s.world, { kind: 'scene', id: 'zt2', page: 0, pages });
  s.step(20);
  assert.equal(works.typeDone(s.run.ui), false);
  s.input.tap('confirm'); s.step(1);
  assert.equal(s.run.ui.page, 0);
  assert.equal(works.typeDone(s.run.ui), true);
  s.input.tap('confirm'); s.step(1);
  assert.equal(s.run.ui.page, 1);
  s.input.tap('down'); s.input.tap('confirm'); s.step(1);
  assert.equal(s.run.ui.page, 1, 'no answer before the page has been shown');
  assert.equal(s.run.ui.choice || 0, 0, 'no choice move either');
  s.step(120);
  s.input.tap('down'); s.step(1);
  s.input.tap('confirm'); s.step(1);
  assert.ok(s.run.flags.has('ending:1'));
});

test('ui: a scene choice moves with up / down and records the answer', () => {
  const s = worksSim('ZF');
  const pages = [{ text: 'a' }, { text: 'b', choice: ['Stay', 'Go', 'Burn'] }, { text: 'c' }];
  works.openUi(s.world, { kind: 'scene', id: 'zt', page: 0, pages });
  s.step(20);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui.page, 1);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui.page, 1, 'interact does not answer a choice');
  s.input.tap('down'); s.step(1);
  s.input.tap('down'); s.step(1);
  s.input.tap('up'); s.step(1);
  assert.equal(s.run.ui.choice, 1);
  s.input.tap('confirm'); s.step(1);
  assert.ok(s.run.flags.has('ending:1'));
  assert.equal(s.run.ui.page, 2);
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui, null, 'back skips');
  assert.ok(s.run.flags.has('scene:zt'));
});

function restSim() {
  const s = worksSim('ZF');
  for (const m of ['ring', 'sense', 'gunjam', 'plate']) s.run.modules.add(m);
  s.at(6); s.step(5);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  s.step(20);
  return s;
}
const pick = (s, kind, id) => {
  const want = works.restOptions(s.world).findIndex(o => o.kind === kind && (!id || o.id === id));
  while (s.run.ui.sel !== want) { s.input.tap('down'); s.step(1); }
  s.input.tap('confirm'); s.step(1);
};

test('ui: the rest menu fits and removes modules and shows the reason when one does not fit', () => {
  const s = restSim();
  pick(s, 'module', 'plate');
  assert.deepEqual(s.run.equipped, ['plate']);
  pick(s, 'module', 'ring');
  assert.deepEqual(s.run.equipped, ['plate']);
  assert.equal(s.run.ui.msg, 'Needs 1 capacity, 0 free');
  assert.ok(s.run.ui.msgT > 0);
  const rows = render.restRows(s.world);
  assert.equal(rows.find(r => r.id === 'ring').fits, false);
  assert.equal(rows.find(r => r.id === 'plate').fitted, true);
  pick(s, 'module', 'plate');
  assert.deepEqual(s.run.equipped, []);
  assert.equal(s.run.ui.msg, '');
  // W / Up (jump + up) only moves the cursor in the rest menu, never chooses.
  const sel = s.run.ui.sel;
  s.input.tap('jump'); s.step(1);
  assert.deepEqual(s.run.equipped, []);
  assert.equal(s.run.ui.sel, sel);
  pick(s, 'leave');
  assert.equal(s.run.ui, null);
});

test('ui: the map opened from the rest menu returns to it', () => {
  const s = restSim();
  pick(s, 'map');
  assert.equal(s.run.ui.kind, 'map');
  s.step(20);
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  s.step(20);
  s.input.tap('menu'); s.step(1);
  assert.equal(s.run.ui, null);
  // The map key opens and closes it in play.
  s.step(5);
  s.input.tap('map'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'map');
  s.step(20);
  s.input.tap('map'); s.step(1);
  assert.equal(s.run.ui, null);
});

test('ui: mouse hits map to the last frame drawn (canvas px)', () => {
  render.UI_HITS.kind = 'rest';
  render.UI_HITS.list = [{ index: 0, x: 0, y: 0, w: 10, h: 10 }, { index: 1, x: 0, y: 12, w: 10, h: 10 }];
  assert.equal(ui.hitAt({ mouseX: 5, mouseY: 15 }, 'rest').index, 1);
  assert.equal(ui.hitAt({ mouseX: 5, mouseY: 15 }, 'scene'), null, 'another screen');
  assert.equal(ui.hitAt({ mouseX: 50, mouseY: 50 }, 'rest'), null);
  assert.equal(ui.hitAt({}, 'rest'), null, 'no mouse');
  render.UI_HITS.kind = null;
  render.UI_HITS.list = [];
});

// --- A4 input bleed: presses that open / close a UI must not also act as gameplay --------------
// Stand at a real A4 prop and use it through the real prompt and the shipped UI handlers (ui.js,
// installed at the top of this file), as a player would.
function a4At(s, ent) {
  s.place(ent.x, ent.bottom);
  s.p.grounded = false;
  s.step(10); // land, so interactable() can offer the prompt
  assert.ok(s.p.grounded, 'player grounded at the interactable');
  assert.ok(s.run.prompt, 'prompt offered');
}
const keeperOf = s => s.run.props.npcs.find(n => n.npc === 'keeper');
const openKeeper = s => {
  a4At(s, keeperOf(s));
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.npc, 'keeper', 'Keeper dialogue opened');
  s.step(20); // past the press-that-opened-it guard in uiInput
};
const mgShots = s => s.world.stats.fired?.machinegun || 0;
// Mouse0 is both 'click' and 'fire' (js/core/input.js): a real held left button holds both down.
const holdMouse0 = s => { s.input.hold('fire'); s.input.hold('click'); };
const releaseMouse0 = s => { s.input.release('fire'); s.input.release('click'); };
// A fresh fire press (after a release) must fire the machine gun again.
function freshFireFires(s) {
  releaseMouse0(s); s.step(2); // the held press clears needRepress here
  const before = mgShots(s);
  s.input.hold('fire'); s.step(10);
  assert.ok(mgShots(s) > before, `fresh fire press fires (was ${before}, now ${mgShots(s)})`);
  s.input.release('fire'); s.step(2);
}

test('ui: A4 simultaneous interact+jump opens Keeper dialogue without launching the player', () => {
  const s = worksSim('A4', { grant: { guns: ['machinegun'] } });
  a4At(s, keeperOf(s));
  const y = s.p.y;
  assert.equal(s.p.vy, 0, 'settled on the ground before the presses');
  s.input.tap('interact'); s.input.tap('jump');
  s.step(1);
  assert.equal(s.run.ui && s.run.ui.npc, 'keeper', 'Keeper dialogue opened on that frame');
  assert.equal(s.p.y, y, 'the jump press did not move the player on the opening frame');
  assert.equal(s.p.vy, 0, 'the jump press did not launch the player on the opening frame');
  assert.ok(s.p.grounded, 'still grounded behind the dialogue');
  // A fresh jump after the dialogue closes still jumps.
  s.step(20); // past the press-that-opened-it guard
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui, null, 'dialogue closed');
  s.input.tap('jump'); s.step(3);
  assert.ok(s.p.y < y || s.p.vy < 0, 'a fresh jump press after closing jumps');
});

test('ui: A4 closing Keeper dialogue with Mouse0 held does not fire the machine gun next tick', () => {
  const s = worksSim('A4', { grant: { guns: ['machinegun'] } });
  s.select('machinegun');
  openKeeper(s);
  assert.equal(mgShots(s), 0, 'no shots yet');
  // Advance two lines with ordinary clicks (shipped dialog handler: click finishes, then goes on).
  s.input.tap('click'); s.step(1);
  s.input.tap('click'); s.step(1);
  assert.equal(s.run.ui.line, 1, 'on the last line');
  s.input.tap('click'); s.step(1);
  assert.ok(works.typeDone(s.run.ui), 'last line shown in full');
  // The closing click is a real held Mouse0: fire+click go down together and stay down.
  holdMouse0(s); s.step(1);
  assert.equal(s.run.ui, null, 'the held click closed the dialogue');
  s.step(30);
  assert.equal(mgShots(s), 0, 'the still-held Mouse0 did not fire the machine gun after close');
  freshFireFires(s);
});

test('ui: A4 Rise from the bench with fire held does not fire the machine gun next tick', () => {
  const s = worksSim('A4', { grant: { guns: ['machinegun'] } });
  s.select('machinegun');
  const bench = s.run.props.rests[0];
  assert.ok(bench, 'A4 has a rest bench');
  a4At(s, bench);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest', 'rest menu opened');
  s.step(20);
  // Default selection is Map; move down to Rise (no modules owned, so Rise is second).
  s.input.tap('down'); s.step(1);
  assert.equal(works.restOptions(s.world)[s.run.ui.sel].kind, 'leave', 'Rise is selected');
  // Hold fire for real, let its press be spent behind the menu, then Rise with confirm.
  s.input.hold('fire'); s.step(2);
  s.input.tap('confirm'); s.step(1);
  assert.equal(s.run.ui, null, 'Rise closed the rest menu');
  s.step(30);
  assert.equal(mgShots(s), 0, 'the still-held fire did not fire the machine gun after Rise');
  freshFireFires(s);
});

// --- map model and layout helpers --------------------------------------------------------------
test('ui: the map shows only visited rooms; unexplored exits pulse only with the Survey Lens', () => {
  const s = worksSim('A1');
  const run = s.run;
  run.visited = new Set(['A1']);
  run.seenExits = new Set();
  let m = render.mapModel(run);
  assert.deepEqual(m.rooms.map(r => r.id), ['A1']);
  assert.equal(m.rooms[0].current, true);
  assert.deepEqual(m.districts, ['A']);
  const exits = Object.keys(works.parseRoom('A1').links);
  assert.ok(exits.length, 'A1 has exits');
  run.seenExits = new Set(exits.map(to => `A1>${to}`));
  m = render.mapModel(run);
  for (const e of m.exits) {
    assert.ok(!run.visited.has(e.to) || e.locked, 'only unexplored or locked exits are marked');
    assert.equal(e.sensed, false);
  }
  assert.ok(m.exits.some(e => e.unexplored));
  run.equipped = ['sense'];
  m = render.mapModel(run);
  assert.equal(m.sense, true);
  assert.ok(m.exits.filter(e => e.unexplored).every(e => e.sensed));
  // Nothing about unvisited rooms leaks: no rests, NPCs, bosses or shortcuts outside A1.
  for (const k of ['rests', 'npcs', 'bosses', 'shortcuts']) for (const x of m[k]) assert.equal(x.room, 'A1', k);
});

test('ui: HUD layout, fades and the completion time format', () => {
  const s = worksSim('ZF');
  const run = s.run;
  run.maxHp = 5; run.hook.owned = false;
  let L = render.hudLayout(run, 0);
  assert.equal(L.guns, null, 'no gun boxes before the first gun');
  assert.equal(L.hook, null);
  assert.equal(L.sword.x, 6);
  run.hook.owned = true;
  L = render.hudLayout(run, 3);
  assert.deepEqual(L.guns, { x: 6, y: 18, n: 3 });
  assert.ok(L.hook.x > L.sword.x && L.sword.x > L.guns.x);
  assert.ok(L.mods.x > L.hearts.x + 5 * 9, 'module pips sit right of the hearts');
  // Heart pieces: the half-made heart sits after the hearts while it holds 1 or 2 pieces.
  run.pieces = 0;
  assert.equal(render.hudLayout(run, 0).piece, null, 'no pieces: no half-made heart');
  const mods0 = render.hudLayout(run, 0).mods.x;
  run.pieces = 4;
  L = render.hudLayout(run, 0);
  assert.deepEqual(L.piece, { x: 6 + 5 * 11, y: 6, have: 1 }, 'one piece toward the next heart, right after the hearts');
  assert.ok(L.mods.x >= L.piece.x + 9, 'module pips move right of the piece heart');
  assert.equal(L.mods.x, mods0 + 11);
  run.pieces = 6;
  assert.equal(render.hudLayout(run, 0).piece, null, 'a whole number of hearts: nothing half-made');
  const f = { t: 0, mid: 0.4, end: 1 };
  assert.equal(render.fadeAlpha(null), 0);
  assert.equal(render.fadeAlpha(f), 0);
  assert.equal(render.fadeAlpha({ ...f, t: 0.4 }), 1);
  assert.ok(Math.abs(render.fadeAlpha({ ...f, t: 0.7 }) - 0.5) < 1e-9);
  assert.equal(render.fadeAlpha({ ...f, t: 2 }), 0);
  assert.deepEqual([0, 65, 3725.5].map(render.fmtWorksTime), ['0:00', '1:05', '1:02:05']);
});

// --- draw smoke tests -------------------------------------------------------------------------
const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
for (const f of ['env-terrain', 'env-layers', 'env-arch', 'env-story', 'ui']) {
  try { runInNewContext(readFileSync(`${ROOT}js/sprites/${f}.js`, 'utf8'), { window: globalThis }); } catch { /* optional sheet */ }
}

test('ui: every Works overlay, the world layer and the title draw on a fake canvas', () => {
  const realCreate = globalThis.document.createElement;
  globalThis.document.createElement = () => ({ width: 0, height: 0, getContext: () => deep() });
  try {
    const s = worksSim('ZP', { grant: { guns: ['pistol', 'sniper'], hook: true } });
    s.run.modules.add('sense'); s.run.modules.add('plate');
    s.run.equipped = ['sense'];
    const screen = { ctx: deep(), canvas: { width: 1440, height: 810 }, scale: 3, offX: 0, offY: 0 };
    const cam = s.world.cam;
    const g = deep();
    const draw = label => {
      assert.doesNotThrow(() => { render.drawWorksWorld(g, s.world); render.drawWorksFront(g, s.world); render.drawWorksHud(screen, s.world, cam, false); render.drawWorksHud(screen, s.world, cam, true); }, label);
    };
    draw('play');
    s.run.banner = { title: 'THE INTAKE', sub: 'x', t: 2, max: 3 }; draw('banner');
    s.run.banner = null;
    for (const kind of ['hazard', 'death', 'travel', 'retry']) { s.run.fade = { kind, t: 0.2, mid: 0.35, end: 0.7, act() {} }; draw(`fade ${kind}`); }
    s.run.fade = null;
    works.openUi(s.world, { kind: 'dialog', name: 'Keeper', npc: 'keeper', lines: ['A long line of words to wrap across the box. '.repeat(4), 'two'], line: 0 });
    draw('dialog');
    works.openUi(s.world, { kind: 'scene', id: 'zt', page: 0, pages: [{ text: 'x', mark: true }, { text: 'y', choice: ['A', 'B'] }] });
    draw('scene');
    s.run.ui.page = 1; draw('scene choice');
    works.openUi(s.world, { kind: 'rest', room: s.run.roomId, sel: 0, msg: 'Needs 3 capacity, 2 free', msgT: 1 });
    draw('rest');
    works.openUi(s.world, { kind: 'map' });
    draw('map');
    s.run.ui = null;
    s.run.complete = { t: 12 };
    draw('complete');
    for (const t of [0, 1.5, 40]) assert.doesNotThrow(() => drawWorksTitle(deep(), t), `title ${t}`);
    const m = worksTitle();
    assert.doesNotThrow(() => menuMod.drawMenu(screen, m, s.world, false));
    go(m, s.world, titleActions(), 'down', 'down', 'confirm');
    assert.doesNotThrow(() => menuMod.drawMenu(screen, m, s.world, false));
    const ms = worksTitle();
    go(ms, s.world, titleActions(), 'down', 'confirm');
    assert.equal(ms.screen, 'showme');
    assert.doesNotThrow(() => menuMod.drawMenu(screen, ms, s.world, false), '1v1 picture grid draws');
  } finally {
    globalThis.document.createElement = realCreate;
    resetStorage();
  }
});

test('S5-2 ui: New Game over a newer-version save asks first instead of starting at once', () => {
  const s = worksSim('ZF');
  const a = titleActions({ worksUnsupported: () => true });
  const m = worksTitle();
  assert.deepEqual(labels(m, s.world, a), ['New Game', '1v1', 'Training', 'Settings', 'Credits'], 'no Continue for a save this build cannot load');
  go(m, s.world, a, 'confirm');
  assert.equal(m.screen, 'confirm', 'one click does not silently replace the newer save');
  assert.match(m.confirm.item.confirm, /newer version/i);
  go(m, s.world, a, 'confirm'); // No (the default)
  assert.deepEqual(a.calls, []);
  go(m, s.world, a, 'confirm', 'up', 'confirm'); // Yes
  assert.deepEqual(a.calls, ['worksNew']);
  // Sibling: a separate map whose slot holds a newer-version save asks the same way.
  const b = titleActions({ worksMaps: () => [{ id: 'm1', name: 'My Map', saved: false, complete: false, bestTime: null }], worksMapUnsupported: () => true });
  const m2 = worksTitle();
  go(m2, s.world, b, 'down', 'confirm'); // Your maps (a title item before Show me and Training)
  assert.deepEqual(labels(m2, s.world, b), ['My Map']);
  go(m2, s.world, b, 'confirm');
  assert.equal(m2.screen, 'confirm', 'starting the map over its newer save asks first');
  assert.match(m2.confirm.item.confirm, /newer version/i);
});

test('B5-2 ui: a settings change a stale tab cannot save is told to the player', () => {
  const s = worksSim('ZF');
  const LS = globalThis.localStorage;
  try {
    // Works audio page: this tab loads master=10, another tab then stores master=2.
    LS.clear();
    audioSettings.setAudioOwner(true);
    audioSettings.loadWorksAudio();
    LS.setItem(audioSettings.AUDIO_KEY, JSON.stringify({ v: 1, levels: { master: 2 }, mutes: {} }));
    const m = menuMod.createMenu();
    Object.assign(m, { open: true, screen: 'opts', page: 'audio', cursor: 0, hits: [], note: null, stack: [] });
    go(m, s.world, titleActions(), 'menuLeft');
    assert.equal(audioSettings.AUDIO.levels.master, 9, 'the change applies for this session');
    assert.equal(JSON.parse(LS.getItem(audioSettings.AUDIO_KEY)).levels.master, 2, 'but the newer stored record is not overwritten');
    assert.match(m.note || '', /Not saved/, 'the menu says the change will not persist');
    // Core settings page (the original-modes audio page): same stale-token guard, same note.
    audioSettings.setAudioOwner(false);
    LS.clear();
    coreSettings.loadSettings();
    LS.setItem(coreSettings.SETTINGS_KEY, JSON.stringify({ v: 1, values: { master: 3 }, controls: {} }));
    const m2 = menuMod.createMenu();
    Object.assign(m2, { open: true, screen: 'opts', page: 'audio', cursor: 0, hits: [], note: null, stack: [] });
    go(m2, s.world, titleActions(), 'menuLeft');
    assert.equal(JSON.parse(LS.getItem(coreSettings.SETTINGS_KEY)).values.master, 3, 'core settings: stored record untouched');
    assert.match(m2.note || '', /Not saved/, 'core settings: the menu says the change will not persist');
  } finally {
    audioSettings.setAudioOwner(false);
    LS.clear();
    coreSettings.loadSettings();
    audioSettings.loadWorksAudio();
  }
});

test('ui: the HUD draws with a held Hook and a boss-free room in any state', () => {
  const s = worksSim('ZF');
  const screen = { ctx: deep(), scale: 2, offX: 7, offY: 3 };
  s.at(10);
  s.p.x = col(10);
  assert.doesNotThrow(() => render.drawWorksHud(screen, s.world, s.world.cam, false, { menuOpen: true }));
  assert.doesNotThrow(() => render.drawWorksHud(screen, s.world, s.world.cam, false, { noHud: true }));
});
