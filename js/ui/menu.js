import { VIEW_W, VIEW_H } from '../config.js';
import { ART } from '../core/art.js';
import { play } from '../core/audio.js';
import { swapSlots, toggleSkip, isSkipped, switchMode, SWITCH_MODES } from '../weapons/arsenal.js';
import { COLORS, fontSize, setFont } from './theme.js';
import { pickText, wrapText } from './text.js';
import { frame, plate, rule, selection, chevron, glyph, glyphRow, gu, footer, hintLine, shadowText, emblem, emblemFor, UI, skin, useSkin, skinFor } from './chrome.js';
import { ink, gold, milk, fire, ice } from '../works/art/palette.js';
import { page as optionsPage } from './pages.js';
import { fmtTime } from '../chapter/render.js';
import { showMeRoster, SHOWME_PAGE } from '../works/world/showme.js';
import { showMeThumb } from '../works/world/showme-art.js';

// Weapon switching: three player choices, saved (js/weapons/arsenal.js setSwitchMode).
const SWITCH_LABELS = { manual: 'MANUAL', assisted: 'ASSISTED', sequence: 'SEQUENCE' };
const SWITCH_HELP = {
  manual: 'You choose when to switch weapons.',
  assisted: 'Switches automatically when a weapon runs empty. You can still switch at any time.',
  sequence: 'Weapons advance automatically in your loadout order (set it under Loadout). You can still pick any weapon yourself.',
};

const inTrial = world => !!world.chapter;
const notTrial = world => !world.chapter;
const inWorks = world => !!world.works;
const inSandbox = world => !world.chapter && !world.works; // tutorial and training rooms
const inTraining = world => !world.chapter && world.levelId === 'test';
const MAIN_ITEMS = [
  { label: 'Resume', action: 'resume' },
  { label: 'Back to the editor', action: 'editorBack', when: (w, a) => !!(a.playtest && a.playtest()) },
  { label: 'Map', action: 'worksMap', when: inWorks },
  { label: 'Loadout', action: 'loadout', when: world => !world.works || world.arsenal.slots.length > 1 },
  { label: 'Go to station', action: 'stations', when: (world, actions) => actions.stationList().length > 0 },
  { label: 'Weapon switching', action: 'switching', choice: world => SWITCH_LABELS[switchMode(world)], when: world => !world.works || world.arsenal.slots.length > 1 },
  { label: 'Settings', action: 'settings' },
  { label: 'Developer tools', action: 'devtools', when: inTraining },
  { label: 'Restart from checkpoint', action: 'restart', when: inSandbox },
  { label: 'Return to last rest', action: 'worksRetry', when: inWorks },
  { label: 'Restart from checkpoint', action: 'trialRetry', when: inTrial },
  { label: 'Restart chapter', action: 'trialRestart', when: inTrial, confirm: 'Restart The First Trial from the beginning? Your run (weapons, relics, time) is lost. Records are kept.' },
  { label: 'Play tutorial', action: 'tutorial', when: inSandbox },
  { label: 'Training room', action: 'test', when: world => inSandbox(world) && !inTraining(world) },
  { label: 'Toggle controls help', action: 'help', when: world => !world.works },
  { label: 'Export play data (local)', action: 'exportAnalytics', when: inTrial },
  { label: 'Return to title', action: 'title' },
];

// Title screen (startup). Continue only with a valid, unfinished save; New Run asks first when it
// would replace one (the question defaults to No). There is no Quit: a browser page cannot close
// itself (close the tab instead).
const TITLE_ITEMS = [
  { label: 'Continue', action: 'trialContinue', when: (w, a) => a.trialSaved() },
  { label: 'New Run', action: 'trialNew', when: (w, a) => !a.trialSaved() },
  { label: 'New Run', action: 'trialNew', when: (w, a) => a.trialSaved(), confirm: 'Start a new run? The saved run (weapons, relics, time) is replaced. Records are kept.' },
  { label: 'Training Room', action: 'test' },
  { label: 'Tutorial', action: 'tutorial' },
  { label: 'Settings', action: 'settings' },
  { label: 'Credits', action: 'credits' },
  { label: 'Export play data (local)', action: 'exportAnalytics', when: (w, a) => a.trialPlayed && a.trialPlayed() },
];

// The whole game's title (menu.root === 'works', set by js/main.js): The Unending Works first; the
// Tutorial, the Sandbox and The First Trial live under Training, unchanged. Without a root the menu
// is the M4 chapter title above (tests and the legacy flow rely on it).
const WORKS_TITLE_ITEMS = [
  { label: 'Continue', action: 'worksContinue', when: (w, a) => !!(a.worksSaved && a.worksSaved()) },
  { label: 'New Game', action: 'worksNew', when: (w, a) => !(a.worksSaved && a.worksSaved()) && !(a.worksUnsupported && a.worksUnsupported()) && !(a.worksCorrupt && a.worksCorrupt()) && !(a.worksUnreadable && a.worksUnreadable()) },
  { label: 'New Game', action: 'worksNew', when: (w, a) => !!(a.worksUnsupported && a.worksUnsupported()), confirm: 'Start a new game? A save from a newer version of the game is in the slot. It is kept as a backup copy, but the new game takes its place. Settings, Training and The First Trial are kept.' },
  { label: 'New Game', action: 'worksNew', when: (w, a) => !!(a.worksCorrupt && a.worksCorrupt()), confirm: 'Start a new game? The save in the slot is damaged and cannot be read. It is kept as a backup copy, but the new game takes its place. Settings, Training and The First Trial are kept.' },
  { label: 'New Game', action: 'worksNew', when: (w, a) => !!(a.worksUnreadable && a.worksUnreadable()), confirm: 'Start a new game? Your saved progress could not be read, so it cannot be checked first. It will be left untouched, and this run will not be saved while that lasts. Settings, Training and The First Trial are kept.' },
  { label: 'New Game', action: 'worksNew', when: (w, a) => !!(a.worksSaved && a.worksSaved()), confirm: 'Start a new game? The saved journey through the Works (map, tools, modules, shortcuts) is erased. Settings, Training and The First Trial are kept.' },
  { label: 'Your maps', action: 'yourMaps', when: (w, a) => !!(a.worksMaps && a.worksMaps().length) },
  { label: '1v1', action: 'showme', help: 'Pick any enemy, mini boss or boss by its picture and fight it 1v1. Every gun and the Hook, nothing saved.' },
  { label: 'Training', action: 'training' },
  { label: 'Settings', action: 'settings' },
  { label: 'Credits', action: 'credits' },
  { label: 'Editor', action: 'editor', when: (w, a) => !!(a.devServer && a.devServer()), help: 'The developer editors: build rooms, draw art, enemies and bosses (only with the dev server).' },
  { label: 'Export play data (local)', action: 'worksExport', when: (w, a) => !!(a.worksPlayed && a.worksPlayed()), help: 'Download the Works\' local play data (no personal data) as a file.' },
];
const TRAINING_ITEMS = [
  { label: 'Tutorial', action: 'tutorial', help: 'Movement, weapons and the sword, one lesson at a time.' },
  { label: 'Sandbox', action: 'test', help: 'The training room: every weapon, targets and turrets. Nothing is saved.' },
  { label: 'The First Trial · Continue', action: 'trialContinue', when: (w, a) => a.trialSaved(), help: 'Resume the saved run of the original chapter.' },
  { label: 'The First Trial', action: 'trialNew', when: (w, a) => !a.trialSaved(), help: 'The original chapter: three zones, relics, a clock.' },
  { label: 'The First Trial · New Run', action: 'trialNew', when: (w, a) => a.trialSaved(), confirm: 'Start a new run of The First Trial? Its saved run (weapons, relics, time) is replaced. Records are kept.', help: 'The original chapter from the start.' },
  { label: 'Export play data (local)', action: 'exportAnalytics', when: (w, a) => a.trialPlayed && a.trialPlayed(), help: 'Download The First Trial\'s local play data as a file.' },
];

function titleItems(world, actions, menu) {
  const list = menu && menu.root === 'works' ? WORKS_TITLE_ITEMS : TITLE_ITEMS;
  return list.filter(item => !item.when || item.when(world, actions));
}
function trainingItems(world, actions, menu) {
  if (menu && menu.sub === 'maps') return mapItems(actions);
  return TRAINING_ITEMS.filter(item => !item.when || item.when(world, actions));
}
// Your maps (the editors' separate maps): Continue when saved, New Game (asks first over a save).
function mapItems(actions) {
  const out = [];
  for (const m of (actions.worksMaps && actions.worksMaps()) || []) {
    const done = m.complete ? (m.bestTime != null ? `Finished! Best time ${worksTime(m.bestTime)}.` : 'Finished!') : null;
    if (m.saved) out.push({ label: `${m.complete ? '✓ ' : ''}${m.name} · Continue`, action: 'mapPlay', args: [m.id, 'continue'], help: done || `Continue your run of ${m.name}.` });
    const unsupported = !!(actions.worksMapUnsupported && actions.worksMapUnsupported(m.id));
    const corrupt = !!(actions.worksMapCorrupt && actions.worksMapCorrupt(m.id));
    const unreadable = !!(actions.worksMapUnreadable && actions.worksMapUnreadable(m.id));
    out.push({ label: m.saved ? `${m.name} · New Game` : m.name, action: 'mapPlay', args: [m.id, 'new'], help: m.saved ? (done ? `${done} Start this map again from its start room.` : 'Start this map again from its start room.') : 'A map made in the editors. You start in its start room with the sword.',
      ...(unsupported ? { confirm: `Start ${m.name} again? A save from a newer version of the game is in its slot. It is kept as a backup copy, but the new game takes its place.` } : corrupt ? { confirm: `Start ${m.name} again? The save in its slot is damaged and cannot be read. It is kept as a backup copy, but the new game takes its place.` } : unreadable ? { confirm: `Start ${m.name} again? Its saved progress could not be read, so it cannot be checked first. It will be left untouched, and this run will not be saved while that lasts.` } : m.saved ? { confirm: `Start ${m.name} again? Its saved run is erased. The Unending Works and your other maps are kept.` } : {}) });
  }
  return out;
}

const LOADOUT_HINT = {
  keys: 'Click a gun, then click a switch below (or press W / S). A / D: choose gun · Space: move gun · Esc: back',
  pad: 'D-pad: move · A: pick up or put down · B: back',
};

const SLOT = 28, SLOT_GAP = 8, LIFT = 5;

function mainItems(world, actions) {
  return MAIN_ITEMS.filter(item => !item.when || item.when(world, actions));
}

export function createMenu() {
  return { open: false, screen: 'main', cursor: 0, slot: 0, holding: false, hits: [], home: false, stack: [] };
}

export function openMenu(menu) {
  Object.assign(menu, { open: true, screen: 'main', cursor: 0, holding: false, hits: [], confirm: null, home: false, stack: [], note: null });
  play('menuSelect', { ev: 'pause' });
}

// The title screen is a menu screen that cannot be closed with back / menu.
export function openTitle(menu) {
  Object.assign(menu, { open: true, screen: 'title', cursor: 0, holding: false, hits: [], confirm: null, home: true, stack: [], note: null });
}

function closeMenu(menu) {
  menu.open = false;
  menu.holding = false;
}

function hitAt(menu, input) {
  const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const x = input.mouseX * dpr, y = input.mouseY * dpr;
  return menu.hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
}

// Where "back" from a sub-screen lands: the title or the pause menu, cursor on the item used.
function toRoot(menu, world, actions, action) {
  if (menu.home) Object.assign(menu, { screen: 'title', cursor: Math.max(0, titleItems(world, actions, menu).findIndex(i => i.action === action)), hits: [], stack: [] });
  else Object.assign(menu, { screen: 'main', cursor: Math.max(0, mainItems(world, actions).findIndex(i => i.action === action)), hits: [], stack: [] });
}

function openPage(menu, name) {
  if (menu.screen === 'opts') menu.stack.push({ page: menu.page, cursor: menu.cursor });
  else menu.stack = [];
  Object.assign(menu, { screen: 'opts', page: name, cursor: 0, hits: [], note: null });
}

// A settings change that could not be saved (a stale tab's record moved, a newer
// version's record is in the slot, storage refused the write) lives only for this
// session (B5-2): the row handlers return false for it, and the player must be told
// instead of watching the change silently revert on reload. Shown like the rebind
// notes, in place of the row's help text.
const NOT_SAVED_NOTE = 'Not saved — this change lasts only for this session';
const noteSave = (menu, ok) => { if (ok === false) menu.note = NOT_SAVED_NOTE; };

function activate(menu, world, actions, item) {
  play('menuSelect');
  if (item.confirm && !menu.confirm) {
    Object.assign(menu, { confirm: { item, from: menu.screen, cursor: menu.cursor }, screen: 'confirm', cursor: 1, hits: [] });
    return;
  }
  menu.confirm = null;
  if (item.run) { // options rows
    noteSave(menu, item.run());
    return;
  }
  if (item.page) {
    openPage(menu, item.page);
    return;
  }
  if (item.action === 'title') {
    actions.title();
    openTitle(menu);
    return;
  }
  if (item.action === 'settings' || item.action === 'credits' || item.action === 'devtools') {
    menu.rootAction = item.action;
    openPage(menu, item.action);
    return;
  }
  if (item.action === 'exportAnalytics' && (menu.screen === 'title' || menu.screen === 'training')) { // a download; the title stays open
    actions.exportAnalytics();
    return;
  }
  if (item.action === 'worksExport') { actions.worksExport(); return; }
  if (item.action === 'editor' || item.action === 'editorBack') { actions[item.action](); return; }
  if (item.action === 'training' || item.action === 'yourMaps') {
    Object.assign(menu, { screen: 'training', sub: item.action === 'yourMaps' ? 'maps' : null, cursor: 0, hits: [] });
    return;
  }
  if (item.action === 'showme') {
    Object.assign(menu, { screen: 'showme', cursor: 0, top: 0, hits: [] });
    return;
  }
  if (item.action === 'loadout') {
    Object.assign(menu, { loadoutBack: menu.screen === 'opts' ? { page: menu.page, cursor: menu.cursor } : null, screen: 'loadout', slot: world.arsenal.index, holding: false, hits: [] });
    return;
  }
  if (item.action === 'switching') {
    Object.assign(menu, { back: menu.screen === 'opts' ? { page: menu.page, cursor: menu.cursor } : menu.screen, screen: 'switching', cursor: SWITCH_MODES.indexOf(switchMode(world)), hits: [] });
    return;
  }
  if (menu.screen === 'title' || menu.screen === 'training') {
    closeMenu(menu);
    menu.home = false;
    actions[item.action](...(item.args || []));
    return;
  }
  if (item.action === 'stations') {
    const list = actions.stationList(), at = list.findIndex(s => s.id === world.station);
    Object.assign(menu, { stationsBack: menu.screen === 'opts' ? { page: menu.page, cursor: menu.cursor } : null, screen: 'stations', cursor: Math.max(0, at), hits: [] });
    return;
  }
  if (item.value || item.choice) {
    actions[item.action]();
    return;
  }
  closeMenu(menu);
  if (item.action !== 'resume') actions[item.action]();
}

function navList(menu, input, n) {
  const hit = hitAt(menu, input);
  menu.cursor = Math.min(menu.cursor, n - 1);
  if (input.mouseMoved && hit) menu.cursor = hit.index;
  if (input.pressed('up')) { menu.cursor = (menu.cursor + n - 1) % n; play('menuMove'); }
  if (input.pressed('down')) { menu.cursor = (menu.cursor + 1) % n; play('menuMove'); }
  return hit;
}

function updateMain(menu, input, world, actions) {
  const items = mainItems(world, actions), hit = navList(menu, input, items.length);
  if (input.pressed('click') && hit) activate(menu, world, actions, items[hit.index]);
  else if (input.pressed('confirm')) activate(menu, world, actions, items[menu.cursor]);
  else if (input.pressed('back') || input.pressed('menu')) closeMenu(menu);
}

function backTo(menu, saved) {
  Object.assign(menu, { screen: 'opts', page: saved.page, cursor: saved.cursor, hits: [] });
}

function updateStations(menu, input, world, actions) {
  const list = actions.stationList(), hit = navList(menu, input, list.length);
  const pick = input.pressed('click') && hit ? hit.index : input.pressed('confirm') ? menu.cursor : -1;
  if (pick >= 0) {
    play('menuSelect');
    closeMenu(menu);
    actions.goToStation(pick);
  } else if (input.pressed('back') || input.pressed('menu')) {
    if (menu.stationsBack) backTo(menu, menu.stationsBack);
    else Object.assign(menu, { screen: 'main', cursor: mainItems(world, actions).findIndex(item => item.action === 'stations'), hits: [] });
  }
}

// Weapon switching selector: up/down (keys, D-pad, stick) or the mouse to highlight, confirm /
// click to choose (saved immediately), back to return. Choosing returns to where it was opened.
function updateSwitching(menu, input, world, actions) {
  const hit = navList(menu, input, SWITCH_MODES.length);
  const pick = input.pressed('click') && hit ? hit.index : input.pressed('confirm') ? menu.cursor : -1;
  const toMain = () => {
    if (menu.back && typeof menu.back === 'object') backTo(menu, menu.back);
    else if (menu.back === 'title') Object.assign(menu, { screen: 'title', cursor: Math.max(0, titleItems(world, actions, menu).findIndex(item => item.action === 'switching')), hits: [] });
    else Object.assign(menu, { screen: 'main', cursor: mainItems(world, actions).findIndex(item => item.action === 'switching'), hits: [] });
  };
  if (pick >= 0) {
    play('menuSelect');
    actions.setSwitchMode(SWITCH_MODES[pick]);
    toMain();
  } else if (input.pressed('back') || input.pressed('menu')) toMain();
}

function moveSlot(menu, world, step) {
  const n = world.arsenal.slots.length, next = Math.max(0, Math.min(n - 1, menu.slot + step));
  if (next === menu.slot) return;
  if (menu.holding) swapSlots(world, menu.slot, next);
  menu.slot = next;
  play(menu.holding ? 'swap' : 'menuMove');
}

function updateLoadout(menu, input, world) {
  const hit = hitAt(menu, input);
  if (input.pressed('back') || input.pressed('menu')) {
    if (menu.holding) menu.holding = false;
    else if (menu.loadoutBack) backTo(menu, menu.loadoutBack);
    else Object.assign(menu, { screen: 'main', cursor: MAIN_ITEMS.findIndex(item => item.action === 'loadout'), hits: [] });
    return;
  }
  if (world.arsenal.slots.length === 0) return;
  if (input.mouseMoved && hit && !menu.holding) menu.slot = hit.index;
  const cur = world.arsenal.slots[menu.slot];
  if (input.pressed('click') && cur && !menu.holding) {
    const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, mx = input.mouseX * dpr, my = input.mouseY * dpr;
    const t = (menu.toggles || []).find(h => mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h);
    if (t) { toggleSkip(world, cur, t.kind); play('menuSelect'); return; }
  }
  if (cur && !menu.holding) {
    if (input.pressed('up')) { toggleSkip(world, cur, 'cycle'); play('menuSelect'); }
    if (input.pressed('down')) { toggleSkip(world, cur, 'sequence'); play('menuSelect'); }
  }
  if (input.pressed('menuLeft')) moveSlot(menu, world, -1);
  if (input.pressed('menuRight')) moveSlot(menu, world, 1);
  if (input.pressed('click') && hit) {
    if (menu.holding) swapSlots(world, menu.slot, hit.index);
    menu.slot = hit.index;
    menu.holding = !menu.holding;
    play('menuSelect');
  } else if (input.pressed('confirm')) {
    menu.holding = !menu.holding;
    play('menuSelect');
  }
}

// 1v1: the roster of every foe, mini boss and boss as a grid of pictures (4 x 2 a page).
// Arrows / D-pad move through the tiles, the wheel turns the page, confirm / click starts the 1v1,
// back returns to the title on 1v1.
const SHOWME_COLS = 4;

function updateShowMe(menu, input, world, actions) {
  const roster = showMeRoster(), n = roster.length;
  if (!n) { Object.assign(menu, { screen: 'title', hits: [] }); return; }
  menu.cursor = Math.max(0, Math.min(n - 1, menu.cursor));
  const wheel = input.takeWheel ? input.takeWheel() : 0;
  if (wheel) {
    menu.cursor = (menu.cursor + Math.sign(wheel) * SHOWME_PAGE + n) % n;
    play('menuMove');
  }
  if (input.pressed('right')) { menu.cursor = (menu.cursor + 1) % n; play('menuMove'); }
  if (input.pressed('left')) { menu.cursor = (menu.cursor + n - 1) % n; play('menuMove'); }
  if (input.pressed('down')) { menu.cursor = (menu.cursor + SHOWME_COLS) % n; play('menuMove'); }
  if (input.pressed('up')) { menu.cursor = (menu.cursor - SHOWME_COLS + n * 2) % n; play('menuMove'); }
  const hit = hitAt(menu, input);
  if (input.mouseMoved && hit && hit.index >= 0 && hit.index < n) menu.cursor = hit.index;
  menu.top = Math.floor(menu.cursor / SHOWME_PAGE) * SHOWME_PAGE;
  const pick = input.pressed('click') && hit ? hit.index : input.pressed('confirm') ? menu.cursor : -1;
  if (pick >= 0 && pick < n) {
    play('menuSelect');
    const target = roster[pick];
    closeMenu(menu);
    menu.home = false;
    actions.showMe(target);
  } else if (input.pressed('back') || input.pressed('menu')) {
    play('menuMove');
    Object.assign(menu, { screen: 'title', cursor: Math.max(0, titleItems(world, actions, menu).findIndex(i => i.action === 'showme')), hits: [], top: 0 });
  }
}

function updateTitle(menu, input, world, actions) {
  const items = titleItems(world, actions, menu), hit = navList(menu, input, items.length);
  if (input.pressed('click') && hit) activate(menu, world, actions, items[hit.index]);
  else if (input.pressed('confirm')) activate(menu, world, actions, items[menu.cursor]);
}

// Training (from the Works title): the original modes. Back returns to the title on 'Training'.
function updateTraining(menu, input, world, actions) {
  const items = trainingItems(world, actions, menu), hit = navList(menu, input, items.length);
  if (input.pressed('click') && hit) activate(menu, world, actions, items[hit.index]);
  else if (input.pressed('confirm')) activate(menu, world, actions, items[menu.cursor]);
  else if (input.pressed('back') || input.pressed('menu')) {
    play('menuMove');
    toRoot(menu, world, actions, menu.sub === 'maps' ? 'yourMaps' : 'training');
  }
}

// Options pages (settings, credits, developer tools): up/down choose a row, left/right change its
// value, confirm activates (or steps a value forward), back returns one page.
// Rows with nothing to do (headers, credits lines) are skipped by the cursor.
const inert = r => !(r.page || r.run || r.action || r.confirm || r.adjust);

function updateOptions(menu, input, world, actions) {
  const pg = optionsPage(menu.page, { world, actions, menu }), rows = pg.rows;
  const hit = navList(menu, input, rows.length);
  if (rows.some(r => !inert(r))) {
    const dir = input.pressed('up') ? -1 : 1;
    while (inert(rows[menu.cursor])) menu.cursor = (menu.cursor + dir + rows.length) % rows.length;
  }
  const row = rows[menu.cursor];
  const goBack = () => {
    play('menuMove');
    menu.note = null;
    menu.backRequested = false;
    if (menu.stack.length) { const s = menu.stack.pop(); Object.assign(menu, { page: s.page, cursor: s.cursor, hits: [] }); }
    else toRoot(menu, world, actions, menu.rootAction);
  };
  if (input.pressed('back') || input.pressed('menu')) { goBack(); return; }
  if (!row) return;
  // Left / right: one step on the press, then repeats while held (speeding up after a second), so a
  // fine value such as the stick deadzone (steps of 0.01) never needs a click per step.
  const isHeld = a => (input.held ? input.held(a) : input.pressed(a));
  const dirHeld = isHeld('menuLeft') ? -1 : isHeld('menuRight') ? 1 : 0;
  // A tap shorter than one step lands in justPressed but is no longer held at the step:
  // like menu navigation (press edges), it must still step the value once.
  const dirPressed = input.pressed('menuLeft') ? -1 : input.pressed('menuRight') ? 1 : 0;
  const dir = dirHeld || dirPressed;
  if (!dir || input.pressed('menuLeft') || input.pressed('menuRight')) menu.repeat = dir ? { dir, t: 0 } : null;
  else if (menu.repeat) menu.repeat.t++;
  if (row.adjust && menu.repeat && dir) {
    const t = menu.repeat.t;
    if (t === 0 || (t >= 22 && (t - 22) % 3 === 0)) {
      noteSave(menu, row.adjust(dir, t >= 70 ? 5 : 1));
      play('menuMove');
    }
    if (t === 0) return;
  }
  // Mouse: press on a level meter and drag; the level follows the pointer (no click per step).
  if (menu.drag != null && !(input.down && input.down.has('Mouse0'))) menu.drag = null;
  if (input.pressed('click') && hit && hit.meter && (rows[hit.index].set || rows[hit.index].setFrac)) { menu.cursor = hit.index; menu.drag = hit.index; }
  if (menu.drag != null) {
    const h = menu.hits[menu.drag], r = rows[menu.drag];
    if (h && h.meter && r && (r.set || r.setFrac)) {
      const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
      const f = Math.max(0, Math.min(1, (input.mouseX * dpr - h.meter.x) / h.meter.w));
      if (r.setFrac) { if (r.setFrac(f)) play('menuMove'); }
      else { const res = r.set(Math.round(f * 10)); if (res === true) play('menuMove'); noteSave(menu, res); }
    }
    return;
  }
  const clicked = input.pressed('click') && hit;
  if (clicked || input.pressed('confirm')) {
    if (clicked) menu.cursor = hit.index;
    const r = rows[menu.cursor];
    if (r.page || r.run || r.action || r.confirm) activate(menu, world, actions, r);
    else if (r.adjust) { noteSave(menu, r.adjust(1)); play('menuSelect'); }
    if (menu.backRequested) goBack();
  }
}

// Waiting for the key / button to bind (Settings > Controls). Escape / Start cancels.
function updateRebind(menu, input, world, actions) {
  const rb = menu.rebind, codes = input.justPressed ? [...input.justPressed] : [];
  rb.t = (rb.t || 0) + 1;
  if (codes.includes('Escape') || codes.includes('PadStart')) {
    menu.note = 'Cancelled';
    Object.assign(menu, { screen: 'opts', rebind: null });
    play('menuMove');
    return;
  }
  if (rb.t < 2) return; // ignore the press that opened this prompt
  const code = codes.find(c => !c.startsWith('Mouse') && !c.startsWith('PadStick'));
  if (!code) return;
  const res = actions.rebind(rb.action, code.startsWith('Pad') ? 'pad' : 'keys', 0, code);
  menu.note = !res.ok ? 'That key is reserved for menus' : res.saved === false ? NOT_SAVED_NOTE : (res.swappedWith ? `Swapped with ${res.swappedWithLabel}` : 'Saved');
  play(res.ok ? 'menuSelect' : 'dry');
  Object.assign(menu, { screen: 'opts', rebind: null });
}

// Yes / No for destructive choices (new run, restart chapter, restore defaults). Defaults to No.
function updateConfirm(menu, input, world, actions) {
  const hit = hitAt(menu, input), c = menu.confirm;
  if (input.mouseMoved && hit) menu.cursor = hit.index;
  if (input.pressed('up') || input.pressed('down') || input.pressed('menuLeft') || input.pressed('menuRight')) { menu.cursor = 1 - menu.cursor; play('menuMove'); }
  const pick = input.pressed('click') && hit ? hit.index : input.pressed('confirm') ? menu.cursor : -1;
  const back = () => Object.assign(menu, { screen: c.from, cursor: c.cursor, confirm: null, hits: [] });
  if (pick === 0) {
    menu.screen = c.from;
    menu.cursor = c.cursor;
    activate(menu, world, actions, c.item);
  } else if (pick === 1 || input.pressed('back') || (input.pressed('menu') && c.from !== 'title' && c.from !== 'training')) {
    play('menuMove');
    back();
  }
}

export function updateMenu(menu, input, world, actions) {
  menu.actions = menu.actions || actions;
  if (menu.screen === 'title') updateTitle(menu, input, world, actions);
  else if (menu.screen === 'showme') updateShowMe(menu, input, world, actions);
  else if (menu.screen === 'training') updateTraining(menu, input, world, actions);
  else if (menu.screen === 'confirm') updateConfirm(menu, input, world, actions);
  else if (menu.screen === 'loadout') updateLoadout(menu, input, world);
  else if (menu.screen === 'stations') updateStations(menu, input, world, actions);
  else if (menu.screen === 'switching') updateSwitching(menu, input, world, actions);
  else if (menu.screen === 'opts') updateOptions(menu, input, world, actions);
  else if (menu.screen === 'rebind') updateRebind(menu, input, world, actions);
  else updateMain(menu, input, world, actions);
}

// Labels of the rows on the current screen (tests and capture tooling navigate by label).
export function menuLabels(menu, world, actions = menu.actions) {
  if (menu.screen === 'title') return titleItems(world, actions, menu).map(i => i.label);
  if (menu.screen === 'showme') return showMeRoster().map(i => i.label);
  if (menu.screen === 'training') return trainingItems(world, actions, menu).map(i => i.label);
  if (menu.screen === 'main') return mainItems(world, actions).map(i => i.label);
  if (menu.screen === 'opts' || menu.screen === 'rebind') return optionsPage(menu.page, { world, actions, menu }).rows.map(r => r.label);
  if (menu.screen === 'switching') return SWITCH_MODES.map(m => SWITCH_LABELS[m]);
  if (menu.screen === 'stations') return actions.stationList().map(s => s.name);
  if (menu.screen === 'confirm') return ['Yes', 'No'];
  return [];
}

// --- drawing ------------------------------------------------------------------------------------
// Every menu is a Works plate (js/ui/chrome.js) in the colours of the district the player stands in.
// Rows: the chosen row is washed gold with a gold bar, a chevron and a gold end tick, so it reads
// without colour. Values are drawn as what they are: levels as a ten-cell meter with the number,
// switches as a lamp with ON / OFF, bindings as key caps and controller buttons. Nothing moves.
// At small window sizes (one canvas pixel per view pixel) long pages tighten their rows, rise over
// the logo, and finally move their help and hints into a column beside the list, so every row,
// the help and the hints stay on screen and readable.

const MARGIN = 6; // view px kept clear at the screen edges

function panelAt(screen, width, height, shift = 0) {
  const S = screen.scale;
  return { x: Math.round(screen.offX + (VIEW_W * S - width) / 2), y: Math.round(screen.offY + (VIEW_H * S - height) / 2 + shift * S) };
}

function panel(ctx, screen, width, height, shift = 0) {
  const at = panelAt(screen, width, height, shift);
  frame(ctx, screen.scale, at.x, at.y, width, height);
  return at;
}

// The title band of a plate: the title in gold caps on darker metal, ruled in the district colour.
function titleBand(ctx, S, x, y, width, title, size) {
  const h = size + 7*S;
  ctx.fillStyle = '#e8cd9b';
  ctx.fillRect(x+5*S,y+4*S,width-10*S,h);
  ctx.fillStyle = '#181523';
  ctx.fillText(title,x+12*S,y+8*S);
  // The notches are registration holes in the loose end of a timecard.
  const space = width - 24*S - ctx.measureText(title).width;
  for (let i = 0; i < Math.min(9, Math.floor(space/(4*S))); i++) {
    const n = [3,1,4,2,1,3,2,4,1][i];
    ctx.fillRect(x+width-(10+i*4)*S,y+4*S,2*S,n*S);
    ctx.fillRect(x+width-(10+i*4)*S,y+h,2*S,2*S);
  }
}
const headH = (S, size) => size + 15 * S; // plate top to the first row

// Values -----------------------------------------------------------------------------------------
const SPLIT = '   |   ';
const METER = /^([■□]+)\s+(\d+%)$/, MUTED = /^MUTED\s+(\d+%)$/;

// A ten-cell level meter in a recessed slot. Returns its width.
function meter(ctx, S, x, y, h, filled, cells, { draw = true, selected = false, muted = false } = {}) {
  const u = S, cw = 3 * u, w = cells * (cw + u) + u;
  if (!draw) return w;
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
  const k = skin();
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i < filled ? (muted ? UI.dim : selected ? UI.gold : UI.ink) : k.metal[0];
    const rise = Math.round((h - 3*u) * (1 - i / (cells - 1)) * 0.7);
    ctx.fillRect(x + u + i * (cw + u), y + u + rise, cw, h - 2*u-rise);
  }
  if (muted) { ctx.fillStyle = fire; ctx.fillRect(x - u, y + Math.floor(h / 2 / u) * u, w + 2 * u, u); }
  return w;
}

// A lamp: lit (filled gold, a milk glint) for ON, an empty ring for OFF.
function lamp(ctx, S, x, y, s, on) {
  const u = S;
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, s, s);
  ctx.fillStyle = on ? gold : skin().metal[1];
  ctx.fillRect(x + u, y + u, s - 2 * u, s - 2 * u);
  if (on) { ctx.fillStyle = milk; ctx.fillRect(x + u, y + u, u, u); }
  else { ctx.fillStyle = ink; ctx.fillRect(x + 2 * u, y + 2 * u, s - 4 * u, s - 4 * u); }
}

// Draws (or measures) a row's value right-aligned at `right`. Returns the width.
function drawValue(ctx, S, v, right, top, lh, size, { selected = false, draw = true } = {}) {
  const u = S, ty = top + Math.round((lh - size) / 2), col = selected ? UI.gold : UI.ink;
  let m = METER.exec(v), mu = MUTED.exec(v);
  if (m || mu) {
    const cells = m ? m[1].length : 10, filled = m ? m[1].split('').filter(c => c === '■').length : 0;
    const num = m ? m[2] : 'MUTED', nw = ctx.measureText('MUTED').width, mh = Math.max(5 * u, Math.round(size * 0.62 / u) * u);
    const mw = meter(ctx, S, 0, 0, mh, filled, cells, { draw: false }), w = mw + 5 * u + nw;
    if (!draw) return w;
    // Muted keeps its level visible (the meter is grey and struck through in fire) and says MUTED.
    const level = mu ? Math.round(parseInt(mu[1], 10) / 10) : filled;
    meter(ctx, S, right - w, top + Math.round((lh - mh) / 2), mh, level, cells, { selected, muted: !!mu });
    const tw = ctx.measureText(num).width;
    ctx.fillStyle = mu ? fire : col;
    ctx.fillText(num, right - tw, ty);
    return w;
  }
  if (v === 'ON' || v === 'OFF') {
    const s = Math.max(5 * u, Math.round(size * 0.62 / u) * u), tw = ctx.measureText('OFF').width, w = s + 4 * u + tw;
    if (!draw) return w;
    lamp(ctx, S, right - w, top + Math.round((lh - s) / 2), s, v === 'ON');
    ctx.fillStyle = v === 'ON' ? col : UI.dim;
    ctx.fillText(v, right - ctx.measureText(v).width, ty);
    return w;
  }
  if (v === '›') {
    if (draw) chevron(ctx, S, right - 4 * u, top + Math.round(lh / 2) - 3 * u - Math.round(u / 2), selected ? gold : UI.dim);
    return 4 * u;
  }
  const w = ctx.measureText(v).width;
  if (draw) { ctx.fillStyle = selected ? UI.gold : UI.dim; ctx.fillText(v, right - w, ty); }
  return w;
}

// Controls rows ("keys | buttons") as two columns of glyphs.
const splitOf = v => (typeof v === 'string' && v.includes(SPLIT) ? v.split(SPLIT).map(s => s.trim()) : null);
const names = s => (s === '—' || !s ? ['—'] : s.split(' / '));
function splitWidths(ctx, S, rows, size, gh) {
  let kw = 0, pw = 0;
  for (const r of rows) {
    const sp = splitOf(r.value);
    if (!sp) continue;
    if (r.header) { kw = Math.max(kw, ctx.measureText(sp[0]).width); pw = Math.max(pw, ctx.measureText(sp[1]).width); continue; }
    kw = Math.max(kw, glyphRow(ctx, S, names(sp[0]), 0, 0, size, { draw: false, h: gh }));
    pw = Math.max(pw, glyphRow(ctx, S, names(sp[1]), 0, 0, size, { draw: false, pad: true, h: gh }));
  }
  return kw ? { kw, pw } : null;
}

// Layout -----------------------------------------------------------------------------------------
const FIT = { lh: 1.9, tight: 1.55 };

// A framed list. rows: [{ text, value?, dim?, header?, inert? }]; the cursor row is highlighted.
// opts.fit: { top, bottom } canvas px the plate must stay within (it tightens its rows to fit).
function drawRows(ctx, screen, menu, title, rows, size, { wide = 200, at = null, shift = 0, selectable = () => true, lh: lhIn = null } = {}) {
  const S = screen.scale, u = S, padX = 12*S, lh = lhIn || Math.round(size*FIT.lh), gh = Math.min(lh, size + 4*gu(size));
  const width = rowsWidth(ctx, S, rows, size, wide, lh), height = headH(S, size) + lh * rows.length + 7 * S;
  const p = at || panelAt(screen, width, height, shift), x = p.x, y = p.y;
  frame(ctx, S, x, y, width, height);
  titleBand(ctx, S, x, y, width, title, size);
  const split = splitWidths(ctx, S, rows, size, gh), right = x + width - padX;
  const padL = split && right - split.pw, keysR = split && padL - 14 * u;
  const top0 = y + headH(S, size);
  menu.hits = rows.map((row, i) => {
    const top = top0 + lh * i, ty = top + Math.round((lh - size) / 2), selected = i === menu.cursor && selectable(row);
    const hit = { index: i, x: x + 5 * S, y: top, w: width - 10 * S, h: lh };
    if (selected) {
      selection(ctx, S, hit.x, hit.y, hit.w, hit.h);
      chevron(ctx, S, x + 8 * u, top + Math.round(lh / 2) - 3 * u - Math.round(u / 2));
    }
    ctx.fillStyle = row.header ? UI.ember : row.dim ? UI.dim : selected ? UI.gold : UI.ink;
    ctx.fillText(row.text, x + padX + 4 * S, ty);
    const sp = split && splitOf(row.value);
    if (sp) {
      ctx.fillStyle = UI.dim;
      ctx.fillRect(padL - 7 * u, top + 2 * u, u, lh - 4 * u);
      if (row.header) {
        ctx.fillStyle = UI.ember;
        ctx.fillText(sp[0], keysR - ctx.measureText(sp[0]).width, ty);
        ctx.fillText(sp[1], padL, ty);
      } else {
        const gy = top + Math.round((lh - gh) / 2), kn = names(sp[0]);
        const kw = glyphRow(ctx, S, kn, 0, 0, size, { draw: false, h: gh });
        glyphRow(ctx, S, kn, keysR - kw, gy, size, { h: gh, lit: false });
        glyphRow(ctx, S, names(sp[1]), padL, gy, size, { pad: true, h: gh });
      }
    } else if (row.value !== undefined && row.value !== null) {
      const vs = String(row.value), w = drawValue(ctx, S, vs, right, top, lh, size, { selected });
      // A level meter is also a slider: remember where its cells are so the mouse can set it directly.
      if ((METER.test(vs) || MUTED.test(vs)) && w) hit.meter = { x: right - w, w: w - 5 * u - ctx.measureText('MUTED').width };
    }
    return hit;
  });
  return { x, y, width, height };
}

// The width a list needs: its labels and values side by side, never less than `wide`, never more
// than the view.
function rowsWidth(ctx, S, rows, size, wide, lh) {
  const gh = Math.min(lh, size + 4 * gu(size)), split = splitWidths(ctx, S, rows, size, gh);
  let need = 0;
  for (const r of rows) {
    const lw = ctx.measureText(r.text).width;
    const vw = split && splitOf(r.value) ? split.kw + split.pw + 14 * S : r.value === undefined || r.value === null ? 0 : drawValue(ctx, S, String(r.value), 0, 0, lh, size, { draw: false });
    need = Math.max(need, lw + (vw ? vw + 14 * S : 0));
  }
  return Math.round(Math.min(VIEW_W * S - 2 * MARGIN * S, Math.max(wide * S, need + 28 * S)));
}

// Help / description box joined under a list (or beside it, in a column).
function helpBox(ctx, screen, x, y, width, text, size) {
  const S = screen.scale, lh = Math.round(size * 1.35);
  const lines = wrapText(ctx, text, width - 24 * S);
  const height = lines.length * lh + 14 * S;
  plate(ctx, S, x, y, width, height, { lip: false });
  ctx.fillStyle = UI.ink;
  lines.forEach((line, i) => ctx.fillText(line, x + 12 * S, y + 7 * S + i * lh));
  return height;
}
const helpH = (ctx, S, text, width, size) => wrapText(ctx, text, width - 24 * S).length * Math.round(size * 1.35) + 14 * S;

// Fits a list plate (and its help box) into the view. Returns { lh, at, side } where side, if set,
// is the column beside the list for the help box and the footer hints.
function fitList(ctx, screen, rows, size, { wide, at, shift = 0, help = null, home = false }) {
  const S = screen.scale, H = VIEW_H * S, bottom = H - (size + 16 * S) - MARGIN * S, oy = screen.offY;
  const hh = help === false ? 0 : Math.round(size * 1.35) * 2 + 14 * S; // two lines kept for help
  const list = lh => headH(S, size) + lh * rows.length + 7 * S;
  const placed = (lh, top) => (at ? { x: at.x, y: Math.round(oy + top) } : { x: panelAt(screen, rowsWidth(ctx, S, rows, size, wide, lh), list(lh), shift).x, y: Math.round(oy + top) });
  const natural = at ? at.y - oy : (H - list(Math.round(size * FIT.lh))) / 2 + shift * S;
  for (const k of [FIT.lh, 1.75, FIT.tight]) {
    const lh = Math.round(size * k), need = list(lh) + hh;
    if (natural + need <= bottom) return { lh, at: placed(lh, natural) };
    const floor = home ? 54 * S : MARGIN * S; // the home column stays under the logo while it can
    if (need <= bottom - floor) return { lh, at: placed(lh, Math.max(floor, bottom - need)) };
  }
  // Rise over the logo.
  for (const k of [1.75, FIT.tight]) {
    const lh = Math.round(size * k);
    if (list(lh) + hh <= bottom - MARGIN * S) return { lh, at: placed(lh, bottom - list(lh) - hh) };
  }
  // Side column: the list on the left at full height, help and hints beside it.
  const lh = Math.max(size + 4 * S, Math.min(Math.round(size * FIT.tight), Math.floor((H - 2 * MARGIN * S - headH(S, size) - 7 * S) / rows.length)));
  const x = Math.round(screen.offX + MARGIN * S), w = rowsWidth(ctx, S, rows, size, Math.min(wide, 300), lh);
  const sx = x + w + 4 * S, sw = Math.round(screen.offX + VIEW_W * S - MARGIN * S) - sx;
  return { lh, wide: Math.min(wide, 300), at: { x, y: Math.round(oy + MARGIN * S) }, side: { x: sx, y: Math.round(oy + MARGIN * S), w: sw, bottom: Math.round(oy + H - MARGIN * S) } };
}

let footerCol = null; // the side column of the page being drawn, if any (for the footer hints)

function list(ctx, screen, menu, title, rows, size, opts) {
  const fit = fitList(ctx, screen, rows, size, opts);
  const box = drawRows(ctx, screen, menu, title, rows, size, { ...opts, at: fit.at, lh: fit.lh, wide: fit.wide || opts.wide });
  if (fit.side && fit.side.w > 90 * screen.scale) footerCol = fit.side;
  return { ...box, side: footerCol && fit.side };
}

function underOrBeside(ctx, screen, box, text, size) {
  if (!text) return;
  const S = screen.scale;
  if (box.side) { helpBox(ctx, screen, box.side.x, box.side.y, box.side.w, text, size); return; }
  helpBox(ctx, screen, box.x, box.y + box.height - 2 * S, box.width, text, size);
}

function drawMain(ctx, screen, menu, world, size, actions) {
  const items = mainItems(world, actions);
  list(ctx, screen, menu, 'PAUSED', items.map(item => ({
    text: item.label,
    value: item.value ? (item.value(world) ? 'ON' : 'OFF') : item.choice ? item.choice(world) : null,
  })), size, { wide: 210, help: false });
}

function drawStations(ctx, screen, menu, world, size, actions) {
  list(ctx, screen, menu, 'GO TO STATION', actions.stationList().map(s => ({ text: `${s.id}. ${s.name}`, value: s.id === world.station ? 'here' : null })), size, { wide: 230, help: false });
}

function drawSwitching(ctx, screen, menu, world, size) {
  const current = switchMode(world);
  const box = list(ctx, screen, menu, 'WEAPON SWITCHING', SWITCH_MODES.map(m => ({ text: SWITCH_LABELS[m], value: m === current ? 'current' : null })), size, { wide: 220, shift: -14 });
  underOrBeside(ctx, screen, box, SWITCH_HELP[SWITCH_MODES[menu.cursor]], size);
}

function drawLoadout(ctx, screen, menu, world, size, padActive) {
  const S = screen.scale, u = S, slots = world.arsenal.slots, lh = Math.round(size * 1.35);
  const rowWidth = Math.max(1, slots.length) * (SLOT + SLOT_GAP) * S - SLOT_GAP * S;
  const width = Math.max(rowWidth + 44 * S, 276 * S);
  const cardH = Math.max(18 * S, Math.round(size * 2.0));
  const cardGap = 6 * S;
  const bodyH = slots.length > 0 ? 18 * S + cardH * 2 + cardGap + 24 * S : 26 * S;
  const height = 30 * S + (SLOT + LIFT + 10) * S + bodyH;
  const { x, y } = panel(ctx, screen, width, height);
  titleBand(ctx, S, x, y, width, 'LOADOUT · slot number = weapon key', size);
  const top = y + 30 * S + LIFT * S, left = x + Math.round((width - rowWidth) / 2);
  if (slots.length === 0) {
    ctx.fillStyle = UI.ink;
    ctx.fillText('No weapons yet. Find them in the tutorial!', x + 14 * S, top);
  }
  menu.hits = slots.map((w, i) => {
    const selected = i === menu.slot, held = selected && menu.holding;
    const bx = left + i * (SLOT + SLOT_GAP) * S, by = top - (held ? LIFT * S : 0);
    // Each slot a small plate; the chosen one has a gold lip, the held one is lifted and fully gold-rimmed.
    plate(ctx, S, bx, by, SLOT * S, SLOT * S, { lip: selected });
    if (held) {
      ctx.fillStyle = gold;
      ctx.fillRect(bx, by, SLOT * S, u); ctx.fillRect(bx, by + SLOT * S - u, SLOT * S, u);
      ctx.fillRect(bx, by, u, SLOT * S); ctx.fillRect(bx + SLOT * S - u, by, u, SLOT * S);
    }
    ctx.drawImage(ART[w.icon][0], bx + 4 * S, by + 4 * S, 20 * S, 20 * S);
    ctx.fillStyle = selected ? UI.gold : UI.dim;
    ctx.fillText(String(i + 1), bx + 3 * S, by + 3 * S);
    if (isSkipped(world, w, 'cycle')) { ctx.fillStyle = '#ff6b57'; ctx.fillText('x', bx + 20 * S, by + 2 * S); }
    if (isSkipped(world, w, 'sequence')) { ctx.fillStyle = '#d49a52'; ctx.fillText('-', bx + 20 * S, by + 18 * S); }
    if (selected) chevron(ctx, S, bx + (SLOT * S) / 2 - 2 * u, by + SLOT * S + 3 * u);
    return { index: i, x: bx, y: top - LIFT * S, w: SLOT * S, h: (SLOT + LIFT) * S };
  });

  const current = slots[menu.slot];
  const divY = top + (SLOT + 9) * S;
  rule(ctx, S, x + 12 * S, divY, width - 24 * S);
  const nameY = divY + 7 * S;
  menu.toggles = [];
  if (current) {
    setFont(ctx, Math.round(size * 1.05));
    shadowText(ctx, S, current.name.toUpperCase(), x + 14 * S, nameY, UI.gold);
    setFont(ctx, Math.max(6 * S, Math.round(size * 0.85)), 'normal');
    const stateLabel = menu.holding ? 'MOVING · pick destination slot' : `Slot ${menu.slot + 1} of ${slots.length}`;
    const stateW = ctx.measureText(stateLabel).width;
    ctx.fillStyle = menu.holding ? ice : UI.dim;
    ctx.fillText(stateLabel, x + width - 14 * S - stateW, nameY + S);
    setFont(ctx, size);

    if (!menu.holding) {
      const cardsY = nameY + Math.round(size * 1.55);
      const cardX = x + 12 * S, cardW = width - 24 * S;
      const rows = [
        ['cycle', 'Q / E / wheel switching', padActive ? 'Y' : 'W'],
        ['sequence', 'Sequence mode', padActive ? 'X' : 'S'],
      ];
      rows.forEach(([kind, label, key], r) => {
        const on = !isSkipped(world, current, kind);
        const cy = cardsY + r * (cardH + cardGap);
        // Sleek B3 dark card with crisp border and left accent bar
        ctx.fillStyle = on ? '#151b2e' : '#111322';
        ctx.fillRect(cardX, cy, cardW, cardH);
        ctx.fillStyle = on ? 'rgba(136,255,250,0.45)' : '#2b3048';
        ctx.fillRect(cardX, cy, cardW, u);
        ctx.fillRect(cardX, cy + cardH - u, cardW, u);
        ctx.fillRect(cardX, cy, u, cardH);
        ctx.fillRect(cardX + cardW - u, cy, u, cardH);
        ctx.fillStyle = on ? ice : '#3b415e';
        ctx.fillRect(cardX, cy, 2 * u, cardH);

        // Keycap badge + label
        const textY = cy + Math.round((cardH - size) / 2);
        const keyW = 14 * S, keyH = Math.round(size * 1.25);
        const keyY = cy + Math.round((cardH - keyH) / 2);
        ctx.fillStyle = '#1e243a';
        ctx.fillRect(cardX + 7 * S, keyY, keyW, keyH);
        ctx.fillStyle = UI.gold;
        ctx.fillRect(cardX + 7 * S, keyY + keyH - u, keyW, u);
        const kw = ctx.measureText(key).width;
        ctx.fillStyle = UI.ink;
        ctx.fillText(key, cardX + 7 * S + Math.round((keyW - kw) / 2), textY);

        ctx.fillStyle = on ? UI.ink : UI.dim;
        ctx.fillText(label, cardX + 27 * S, textY);

        // Crisp B3 pill toggle switch on the right
        const pw = 34 * S, ph = 11 * S;
        const px = cardX + cardW - pw - 8 * S;
        const py = cy + Math.round((cardH - ph) / 2);
        ctx.fillStyle = on ? '#1d4d57' : '#202438';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = on ? ice : '#464d6b';
        ctx.fillRect(px, py, pw, u);
        ctx.fillRect(px, py + ph - u, pw, u);
        ctx.fillRect(px, py, u, ph);
        ctx.fillRect(px + pw - u, py, u, ph);
        // Sliding thumb
        const tw = 9 * S, tx = on ? px + pw - tw - 2 * u : px + 2 * u;
        ctx.fillStyle = on ? '#fffbd5' : '#6c7494';
        ctx.fillRect(tx, py + 2 * u, tw, ph - 4 * u);
        // Compact ON / OFF label inside track
        setFont(ctx, Math.max(6 * S, Math.round(size * 0.78)));
        ctx.fillStyle = on ? ice : UI.dim;
        const tag = on ? 'ON' : 'OFF';
        const tagX = on ? px + 4 * S : px + tw + 5 * S;
        ctx.fillText(tag, tagX, py + Math.round((ph - Math.max(6 * S, Math.round(size * 0.78))) / 2));
        setFont(ctx, size);

        menu.toggles.push({ kind, x: cardX, y: cy, w: cardW, h: cardH });
      });
    }
  }

  // Clean, compact footer bar
  const footY = y + height - 15 * S;
  setFont(ctx, Math.max(6 * S, Math.round(size * 0.82)), 'normal');
  const foot = padActive
    ? 'D-pad: choose  ·  A: move  ·  Y/X: toggle  ·  B: back'
    : 'A/D: choose  ·  Space: move  ·  W/S or Click: toggle  ·  Esc: back';
  const fw = ctx.measureText(foot).width;
  ctx.fillStyle = UI.dim;
  ctx.fillText(foot, x + Math.round((width - fw) / 2), footY);
  setFont(ctx, size);
}

// Title: the home scene is already in the view (js/ui/home.js); the menu sits left, under the logo;
// a save preview card appears on the right while Continue is highlighted.
function drawTitle(ctx, screen, menu, world, size, actions) {
  if (menu.root === 'works') { drawWorksTitleMenu(ctx, screen, menu, world, size, actions); return; }
  const S = screen.scale, items = titleItems(world, actions, menu);
  const at = { x: Math.round(screen.offX + 18*S), y: Math.round(screen.offY + 69*S) };
  const box = list(ctx, screen, menu, 'CHAPTER 1 · THE FIRST TRIAL', items.map(i => ({ text: i.label })), size, { wide: 187, at, help: false, home: true });
  const sel = items[menu.cursor];
  const info = actions.trialInfo && actions.trialInfo();
  if (sel && sel.action === 'trialContinue' && info && !info.complete) drawSavePreview(ctx, screen, info, size);
  else if (info && info.complete && menu.screen === 'title') shadowText(ctx, S, 'Trial passed. Begin again any time.', box.x + 12 * S, box.y + box.height + 6 * S, UI.dim);
}

// The whole game's title: the menu under the logo, a save card on the right while Continue is lit.
function drawWorksTitleMenu(ctx, screen, menu, world, size, actions) {
  const S = screen.scale, items = titleItems(world, actions, menu);
  const at = { x: Math.round(screen.offX + 18*S), y: Math.round(screen.offY + 69*S) };
  const box = list(ctx, screen, menu, 'THE UNENDING WORKS', items.map(i => ({ text: i.label })), size, { wide: 187, at, help: false, home: true });
  const sel = items[menu.cursor], info = actions.worksInfo && actions.worksInfo();
  if (sel && sel.action === 'worksContinue' && info) drawWorksPreview(ctx, screen, info, size);
  else if (info && info.complete && menu.screen === 'title') shadowText(ctx, S, 'The Registrar is unwritten. The Works stay open.', box.x + 12 * S, box.y + box.height + 6 * S, UI.dim);
}

function drawTraining(ctx, screen, menu, world, size, actions) {
  const items = trainingItems(world, actions, menu);
  const rows = items.map(i => ({ text: i.label }));
  const box = list(ctx, screen, menu, menu.sub === 'maps' ? 'YOUR MAPS' : 'TRAINING', rows, size, { wide: 200, at: homeColumn(screen, rows.length, size), home: true });
  const sel = items[menu.cursor];
  const info = actions.trialInfo && actions.trialInfo();
  if (sel && sel.action === 'trialContinue' && info && !info.complete) drawSavePreview(ctx, screen, info, size);
  if (sel && sel.help && menu.screen === 'training') underOrBeside(ctx, screen, box, sel.help, size);
}

function drawShowMe(ctx, screen, menu, world, size, actions) {
  const roster = showMeRoster(), n = roster.length;
  if (!n) return;
  const S = screen.scale, cur = Math.max(0, Math.min(n - 1, menu.cursor));
  const top = Math.floor(cur / SHOWME_PAGE) * SHOWME_PAGE;
  const cols = SHOWME_COLS, rows = SHOWME_PAGE / cols;
  const width = Math.round(Math.min(360, VIEW_W - 2 * MARGIN) * S), pad = 6 * S, gap = 3 * S;
  const head = headH(S, size), tileW = Math.floor((width - pad * 2 - gap * (cols - 1)) / cols), tileH = Math.round(78 * S);
  const height = head + pad + rows * (tileH + gap) - gap + pad;
  const x = Math.round(screen.offX + (VIEW_W * S - width) / 2);
  const y = Math.round(screen.offY + (VIEW_H * S - height) / 2 - 5 * S);
  frame(ctx, S, x, y, width, height);
  titleBand(ctx, S, x, y, width, `1V1 · ${cur + 1}/${n}`, size);
  menu.hits = [];
  const items = roster.slice(top, top + SHOWME_PAGE);
  items.forEach((item, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const tx = x + pad + c * (tileW + gap), ty = y + head + pad + r * (tileH + gap);
    const selected = cur === top + i;
    plate(ctx, S, tx, ty, tileW, tileH, { lip: selected });
    if (selected) selection(ctx, S, tx + 3 * S, ty + 3 * S, tileW - 6 * S, tileH - 6 * S);
    const img = showMeThumb(item), ip = 5 * S;
    if (img) {
      const k = Math.min((tileW - ip * 2) / img.width, (tileH - ip * 2) / img.height);
      const dw = Math.max(1, Math.round(img.width * k)), dh = Math.max(1, Math.round(img.height * k));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, Math.round(tx + (tileW - dw) / 2), Math.round(ty + (tileH - dh) / 2), dw, dh);
    }
    menu.hits.push({ index: top + i, x: tx, y: ty, w: tileW, h: tileH });
  });
  const help = 'Pick a picture to fight it 1v1. Every gun and the Hook are yours; nothing is saved.';
  const lines = wrapText(ctx, help, width - 24 * S), lh = Math.round(size * 1.35), bh = lines.length * lh + 12 * S;
  const hy = y + height - 2 * S;
  plate(ctx, S, x, hy, width, bh, { lip: false });
  ctx.fillStyle = UI.ink;
  lines.forEach((line, i) => ctx.fillText(line, x + 12 * S, hy + 6 * S + i * lh));
}

// A save card: a plate with the place (emblem, name, district) over a ruled list of facts.
function saveCard(ctx, screen, width, nRows, size) {
  const S = screen.scale, lh = Math.round(size * 1.6), ry = Math.max(26 * S, 8 * S + Math.round(size * 2.3)), height = ry + 12 * S + lh * nRows;
  const x = Math.round(screen.offX + VIEW_W * S - width - 22 * S), y = Math.round(screen.offY + 66 * S);
  frame(ctx, S, x, y, width, height);
  rule(ctx, S, x + 6 * S, y + ry, width - 12 * S);
  return { x, y, lh, S, ly: y + ry + 6 * S };
}

// The Works save card (js/works/run.js saveSummary): room and district, time, rooms, deaths, tools.
const worksTime = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`; };
function drawWorksPreview(ctx, screen, info, size) {
  const S = screen.scale, width = (size>12*S ? 215 : 251)*S, lh = Math.max(12*S,Math.round(size*1.15));
  const x = screen.offX+471*S-width, y = screen.offY+(size>12*S ? 156 : 169)*S;
  frame(ctx,S,x,y,width,16*S+lh*4);
  emblem(ctx,S,emblemFor(info.zone),x+8*S,y+7*S);
  ctx.fillStyle=UI.gold;
  ctx.fillText(info.room || '',x+29*S,y+6*S,width-109*S);
  ctx.fillStyle = UI.dim;
  ctx.fillText(info.complete ? `${info.zone} · complete` : info.zone || '',x+29*S,y+6*S+lh,width-109*S);
  const ly = y+10*S+2*lh;
  rule(ctx,S,x+7*S,ly-2*S,width-14*S);
  const row = (label,value,col,i) => {
    const left = x+col*S, top = ly+lh*i;
    ctx.fillStyle=UI.dim;
    ctx.fillText(label,left,top);
    ctx.fillStyle=UI.ink;
    const start = label==='Time' ? Math.round(3.1*size) : Math.round(5*size);
    ctx.fillText(value,left+start,top,col===10 ? width-115*S-start : 27*S);
  };
  row('Time',worksTime(info.time),10,0);
  row('Deaths',String(info.deaths || 0),10,1);
  row('Rooms',String(info.visited || 0),width/S-100,0);
  row('Modules',String(info.modules || 0),width/S-100,1);
  ctx.fillStyle = UI.dim;
  const toolsY = y+6*S;
  ctx.fillText('Tools',x+width-51*S,toolsY);
  let ix = x+width-78*S;
  for (const g of info.guns || []) {
    const icon = ART[`icon_${g}`];
    if (icon) { ctx.drawImage(icon[0], ix, toolsY + lh, 13 * S, 13 * S); ix += 15 * S; }
  }
  const hook = ART.wk_icon_hook;
  if (info.hook && hook) ctx.drawImage(hook[0], ix, toolsY + lh, 10 * S, 10 * S);
  if (!(info.guns || []).length && !info.hook) { ctx.fillStyle = UI.ink; ctx.fillText('None yet', ix, toolsY + lh); }
}

// Title-context pages (settings, credits) sit in the title menu's column, under the logo, so the
// menu does not jump around as you move between pages. Tall pages rise just enough to fit.
function homeColumn(screen, nRows, size) {
  const S = screen.scale, lh = Math.round(size * 1.9), height = headH(S, size) + lh * nRows + 7 * S, help = Math.round(size * 1.35) * 2 + 14 * S;
  const top = Math.min(66 * S, VIEW_H * S - height - help - 18 * S);
  return { x: Math.round(screen.offX + 22 * S), y: Math.round(screen.offY + Math.max(54 * S, top)) };
}

// Footer: how to choose and how to go back, on every menu screen.
const FOOTER = {
  root: { keys: 'Enter: choose', pad: 'A: choose' },
  showme: { keys: 'Enter: 1v1 · Arrows: choose · Esc: back', pad: 'A: 1v1 · D-pad: choose · B: back' },
  pause: { keys: 'Enter: choose · Esc: resume', pad: 'A: choose · B / Start: resume' },
  page: { keys: 'Enter: choose · Left / Right: change · Esc: back', pad: 'A: choose · Left / Right: change · B: back' },
  list: { keys: 'Enter: choose · Esc: back', pad: 'A: choose · B: back' },
};
function drawFooter(ctx, screen, menu, size, padActive, world, actions) {
  if (menu.screen === 'loadout' || menu.screen === 'rebind') return; // these carry their own hint
  // 'Left / Right: change' only where a row on the page can actually be changed.
  const adjustable = menu.screen === 'opts' && optionsPage(menu.page, { world, actions, menu }).rows.some(r => r.adjust);
  const kind = menu.screen === 'title' ? 'root' : menu.screen === 'showme' ? 'showme' : menu.screen === 'main' ? 'pause' : adjustable ? 'page' : 'list';
  const text = pickText(FOOTER[kind],padActive);
  const S = screen.scale;
  if (menu.screen === 'opts' && menu.page === 'controls' && size > 12*S) {
    const w = hintLine(ctx,S,text,0,0,size,{pad:padActive,draw:false});
    const left = Math.round(screen.offX+VIEW_W*S-12*S-w);
    ctx.fillStyle = '#11111f';
    ctx.fillRect(left-3*S,screen.offY+6*S,w+5*S,size+7*S);
    hintLine(ctx,S,text,left,screen.offY+7*S,size,{pad:padActive});
    return;
  }
  footer(ctx,screen,text,size,padActive,VIEW_W,VIEW_H,footerCol);
}

function drawSavePreview(ctx, screen, info, size) {
  const width = 150 * screen.scale, { x, y, lh, S, ly: ly0 } = saveCard(ctx, screen, width, 4, size);
  emblem(ctx, S, emblemFor(info.zone), x + 8 * S, y + 6 * S);
  shadowText(ctx, S, info.room, x + 30 * S, y + 6 * S, UI.gold);
  ctx.fillStyle = UI.dim;
  ctx.fillText(info.zone === 'Secret' ? 'A secret place' : info.zone, x + 30 * S, y + 6 * S + Math.round(size * 1.2));
  let ly = ly0;
  const row = (k, v) => { ctx.fillStyle = UI.dim; ctx.fillText(k, x + 10 * S, ly); ctx.fillStyle = UI.ink; ctx.fillText(v, x + 62 * S, ly); ly += lh; };
  row('Time', fmtTime(info.time));
  row('Deaths', String(info.deaths));
  row('Relics', `${info.relics} of 3`);
  // Owned weapons as icons.
  ctx.fillStyle = UI.dim;
  ctx.fillText('Weapons', x + 10 * S, ly);
  (info.weapons || []).forEach((w, i) => {
    const icon = ART[`icon_${w}`];
    if (icon) ctx.drawImage(icon[0], x + 62 * S + i * 15 * S, ly - 2 * S, 13 * S, 13 * S);
  });
}

function drawOptions(ctx, screen, menu, world, size, actions) {
  const pg = optionsPage(menu.page, { world, actions, menu });
  const rows = pg.rows.map(r => ({ text: r.label, value: r.value === undefined ? (r.page ? '›' : null) : r.value, dim: r.dim, header: r.header, inert: inert(r) }));
  // At native resolution with large type, a second column cannot fit
  // beside the controller bindings. Give the table the whole width and
  // reserve two lines for the active binding's description.
  if (menu.page === 'controls' && size > 12*screen.scale) {
    const S = screen.scale, x = screen.offX+5*S, y = screen.offY+2*S;
    const box = drawRows(ctx,screen,menu,pg.title,rows,size,{
      wide:468, at:{x,y}, lh:size, selectable:r=>!r.inert,
    });
    const help = menu.note || pg.rows[menu.cursor]?.help;
    if (help) {
      ctx.fillStyle = '#090d18';
      ctx.fillRect(x,y+box.height,box.width,2*size);
      ctx.fillStyle = UI.ink;
      wrapText(ctx,help,box.width-10*S).forEach((line,i) => ctx.fillText(line,x+5*S,y+box.height+i*size));
    }
    return;
  }
  const box = list(ctx, screen, menu, pg.title, rows, size, {
    wide: pg.wide || 250, shift: pg.help === false ? 0 : -12, selectable: r => !r.inert,
    at: menu.home ? homeColumn(screen, rows.length, size) : null, home: !!menu.home, help: pg.help === false ? false : null,
  });
  const row = pg.rows[menu.cursor];
  underOrBeside(ctx, screen, box, menu.note ? menu.note : row && row.help, size);
}

function drawRebind(ctx, screen, menu, world, size, actions) {
  drawOptions(ctx, screen, menu, world, size, actions);
  const S = screen.scale, a = `Press a key or button for: ${menu.rebind.label}`;
  const width = Math.max(220 * S, Math.round(ctx.measureText(a).width + 24 * S)), height = 30 * S + Math.round(size * 2.6);
  ctx.fillStyle = COLORS.shade;
  ctx.fillRect(0, 0, screen.canvas.width, screen.canvas.height);
  const { x, y } = panel(ctx, screen, width, height);
  shadowText(ctx, S, a, x + 12 * S, y + 10 * S, UI.gold);
  // A waiting cap: an empty key next to an empty button, to show that either is accepted.
  const gy = y + 10 * S + Math.round(size * 1.5), h = size + 4 * S;
  let gx = x + 12 * S;
  gx += glyph(ctx, S, '?', gx, gy, size, { h }) + 3 * S;
  gx += glyph(ctx, S, '?', gx, gy, size, { pad: true, h }) + 8 * S;
  const cancel = menu.rebind && 'Esc / Menu button cancels';
  ctx.fillStyle = UI.dim;
  ctx.fillText(cancel, gx, gy + Math.round((h - size) / 2));
}

function drawConfirm(ctx, screen, menu, world, size) {
  const S = screen.scale, width = 236 * S, c = menu.confirm;
  const lines = wrapText(ctx, c.item.confirm, width - 24 * S);
  const lh = Math.round(size * 1.35), optH = Math.round(size * 1.9);
  const height = lines.length * lh + optH * 2 + 30 * S;
  const { x, y } = panel(ctx, screen, width, height);
  // A fire rule down the left edge: this choice cannot be undone.
  ctx.fillStyle = fire;
  ctx.fillRect(x + 4 * S, y + 4 * S, S, height - 8 * S);
  ctx.fillStyle = UI.ink;
  lines.forEach((l, i) => ctx.fillText(l, x + 12 * S, y + 10 * S + i * lh));
  const oy = y + 18 * S + lines.length * lh;
  menu.hits = ['Yes', 'No'].map((label, i) => {
    const iy = oy + i * optH, selected = i === menu.cursor, top = iy - Math.round(size * 0.4);
    if (selected) {
      selection(ctx, S, x + 5 * S, top, width - 10 * S, optH, i === 0 ? fire : gold);
      chevron(ctx, S, x + 8 * S, top + Math.round(optH / 2) - 3 * S - Math.round(S / 2), i === 0 ? fire : gold);
    }
    ctx.fillStyle = selected ? (i === 0 ? UI.danger : UI.gold) : UI.ink;
    ctx.fillText(label, x + 16 * S, top + Math.round((optH - size) / 2));
    return { index: i, x: x + 5 * S, y: top, w: width - 10 * S, h: optH };
  });
}

export function drawMenu(screen, menu, world, padActive) {
  if (!menu.open) return;
  const actions = menu.actions || { stationList: () => [] };
  const ctx = screen.ctx, size = fontSize(screen);
  ctx.imageSmoothingEnabled = false;
  useSkin(skinFor(world));
  footerCol = null;
  // Over gameplay, shade the frozen world; over the home scene, keep it bright.
  if (!menu.home || (menu.screen !== 'title' && menu.screen !== 'training')) {
    ctx.fillStyle = COLORS.shade;
    ctx.fillRect(0, 0, screen.canvas.width, screen.canvas.height);
  }
  setFont(ctx, size);
  const under = menu.screen === 'confirm' ? menu.confirm.from : null;
  if (menu.screen === 'title' || under === 'title') drawTitle(ctx, screen, menu, world, size, actions);
  if (menu.screen === 'training' || under === 'training') drawTraining(ctx, screen, menu, world, size, actions);
  if (menu.screen === 'confirm') {
    if (under === 'opts') drawOptions(ctx, screen, menu, world, size, actions);
    if (under === 'opts' || under === 'title' || under === 'main' || under === 'training') {
      ctx.fillStyle = COLORS.shade;
      ctx.fillRect(0, 0, screen.canvas.width, screen.canvas.height);
    }
    drawConfirm(ctx, screen, menu, world, size);
  } else if (menu.screen === 'loadout') drawLoadout(ctx, screen, menu, world, size, padActive);
  else if (menu.screen === 'stations') drawStations(ctx, screen, menu, world, size, actions);
  else if (menu.screen === 'switching') drawSwitching(ctx, screen, menu, world, size);
  else if (menu.screen === 'showme') drawShowMe(ctx, screen, menu, world, size, actions);
  else if (menu.screen === 'opts') drawOptions(ctx, screen, menu, world, size, actions);
  else if (menu.screen === 'rebind') drawRebind(ctx, screen, menu, world, size, actions);
  else if (menu.screen !== 'title' && menu.screen !== 'training') drawMain(ctx, screen, menu, world, size, actions);
  drawFooter(ctx, screen, menu, size, padActive, world, actions);
}
