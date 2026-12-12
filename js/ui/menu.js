import { VIEW_W, VIEW_H } from '../config.js';
import { ART } from '../core/art.js';
import { play } from '../core/audio.js';
import { swapSlots, switchMode, SWITCH_MODES } from '../weapons/arsenal.js';
import { COLORS, fontSize, setFont } from './theme.js';
import { pickText, wrapText } from './text.js';
import { frame, cursor, divider, emblem, emblemFor, UI } from './chrome.js';
import { page as optionsPage } from './pages.js';
import { fmtTime } from '../chapter/render.js';

// Weapon switching: three player choices, saved (js/weapons/arsenal.js setSwitchMode).
const SWITCH_LABELS = { manual: 'MANUAL', assisted: 'ASSISTED', sequence: 'SEQUENCE' };
const SWITCH_HELP = {
  manual: 'You choose when to switch weapons.',
  assisted: 'Switches automatically when a weapon runs empty. You can still switch at any time.',
  sequence: 'Weapons advance automatically in your loadout order. Set the order under Loadout.',
};

const inTrial = world => !!world.chapter;
const notTrial = world => !world.chapter;
const inWorks = world => !!world.works;
const inSandbox = world => !world.chapter && !world.works; // tutorial and training rooms
const inTraining = world => !world.chapter && world.levelId === 'test';
const MAIN_ITEMS = [
  { label: 'Resume', action: 'resume' },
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
  { label: 'New Game', action: 'worksNew', when: (w, a) => !(a.worksSaved && a.worksSaved()) },
  { label: 'New Game', action: 'worksNew', when: (w, a) => !!(a.worksSaved && a.worksSaved()), confirm: 'Start a new game? The saved journey through the Works (map, tools, modules, shortcuts) is erased. Settings, Training and The First Trial are kept.' },
  { label: 'Training', action: 'training' },
  { label: 'Settings', action: 'settings' },
  { label: 'Credits', action: 'credits' },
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
function trainingItems(world, actions) {
  return TRAINING_ITEMS.filter(item => !item.when || item.when(world, actions));
}

const LOADOUT_HINT = {
  keys: 'A / D or Left / Right: move · Space: pick up or put down · Esc: back · or click two slots to swap them',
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

function activate(menu, world, actions, item) {
  play('menuSelect');
  if (item.confirm && !menu.confirm) {
    Object.assign(menu, { confirm: { item, from: menu.screen, cursor: menu.cursor }, screen: 'confirm', cursor: 1, hits: [] });
    return;
  }
  menu.confirm = null;
  if (item.run) { // options rows
    item.run();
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
  if (item.action === 'training') {
    Object.assign(menu, { screen: 'training', cursor: 0, hits: [] });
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
    actions[item.action]();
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

function updateTitle(menu, input, world, actions) {
  const items = titleItems(world, actions, menu), hit = navList(menu, input, items.length);
  if (input.pressed('click') && hit) activate(menu, world, actions, items[hit.index]);
  else if (input.pressed('confirm')) activate(menu, world, actions, items[menu.cursor]);
}

// Training (from the Works title): the original modes. Back returns to the title on 'Training'.
function updateTraining(menu, input, world, actions) {
  const items = trainingItems(world, actions), hit = navList(menu, input, items.length);
  if (input.pressed('click') && hit) activate(menu, world, actions, items[hit.index]);
  else if (input.pressed('confirm')) activate(menu, world, actions, items[menu.cursor]);
  else if (input.pressed('back') || input.pressed('menu')) {
    play('menuMove');
    toRoot(menu, world, actions, 'training');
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
  if (row.adjust && (input.pressed('menuLeft') || input.pressed('menuRight'))) {
    row.adjust(input.pressed('menuLeft') ? -1 : 1);
    play('menuMove');
    return;
  }
  const clicked = input.pressed('click') && hit;
  if (clicked || input.pressed('confirm')) {
    if (clicked) menu.cursor = hit.index;
    const r = rows[menu.cursor];
    if (r.page || r.run || r.action || r.confirm) activate(menu, world, actions, r);
    else if (r.adjust) { r.adjust(1); play('menuSelect'); }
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
  menu.note = res.ok ? (res.swappedWith ? `Swapped with ${res.swappedWithLabel}` : 'Saved') : 'That key is reserved for menus';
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
  if (menu.screen === 'training') return trainingItems(world, actions).map(i => i.label);
  if (menu.screen === 'main') return mainItems(world, actions).map(i => i.label);
  if (menu.screen === 'opts' || menu.screen === 'rebind') return optionsPage(menu.page, { world, actions, menu }).rows.map(r => r.label);
  if (menu.screen === 'switching') return SWITCH_MODES.map(m => SWITCH_LABELS[m]);
  if (menu.screen === 'stations') return actions.stationList().map(s => s.name);
  if (menu.screen === 'confirm') return ['Yes', 'No'];
  return [];
}

// --- drawing ------------------------------------------------------------------------------------
const now = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);

function panelAt(screen, width, height, shift = 0) {
  const S = screen.scale;
  return { x: Math.round(screen.offX + (VIEW_W * S - width) / 2), y: Math.round(screen.offY + (VIEW_H * S - height) / 2 + shift * S) };
}

function panel(ctx, screen, width, height, shift = 0) {
  const at = panelAt(screen, width, height, shift);
  frame(ctx, screen.scale, at.x, at.y, width, height);
  return at;
}

// A framed list. rows: [{ text, value?, dim?, header? }]; the cursor row is highlighted.
function drawRows(ctx, screen, menu, title, rows, size, { wide = 200, at = null, shift = 0, selectable = () => true } = {}) {
  const S = screen.scale, lh = Math.round(size * 1.9), padX = 12 * S;
  const width = wide * S, height = lh * (rows.length + 1) + 22 * S;
  const p = at || panelAt(screen, width, height, shift), x = p.x, y = p.y;
  frame(ctx, S, x, y, width, height);
  ctx.fillStyle = UI.gold;
  ctx.fillText(title, x + padX, y + 9 * S);
  divider(ctx, S, x + width / 2, y + 9 * S + Math.round(size * 1.25));
  const t = now();
  menu.hits = rows.map((row, i) => {
    const iy = y + 9 * S + lh * (i + 1) + 6 * S, selected = i === menu.cursor && selectable(row);
    if (selected) {
      ctx.fillStyle = UI.sel;
      ctx.fillRect(x + 5 * S, iy - Math.round(size * 0.4), width - 10 * S, lh);
      cursor(ctx, S, x + 6 * S, iy + Math.round(size * 0.5) - 3.5 * S, t);
    }
    ctx.fillStyle = row.header ? UI.ember : row.dim ? UI.dim : selected ? UI.gold : UI.ink;
    ctx.fillText(row.text, x + padX + 4 * S, iy);
    if (row.value !== undefined && row.value !== null) {
      const v = String(row.value), vw = ctx.measureText(v).width;
      ctx.fillStyle = selected ? UI.gold : UI.dim;
      ctx.fillText(v, x + width - padX - vw, iy);
    }
    return { index: i, x: x + 5 * S, y: iy - Math.round(size * 0.4), w: width - 10 * S, h: lh };
  });
  return { x, y, width, height };
}

// Help / description box joined under a panel.
function helpBox(ctx, screen, x, y, width, text, size) {
  const S = screen.scale, lh = Math.round(size * 1.35);
  const lines = wrapText(ctx, text, width - 24 * S);
  const height = lines.length * lh + 14 * S;
  frame(ctx, S, x, y, width, height);
  ctx.fillStyle = UI.ink;
  lines.forEach((line, i) => ctx.fillText(line, x + 12 * S, y + 7 * S + i * lh));
  return height;
}

function drawMain(ctx, screen, menu, world, size, actions) {
  const items = mainItems(world, actions);
  drawRows(ctx, screen, menu, 'PAUSED', items.map(item => ({
    text: item.label,
    value: item.value ? (item.value(world) ? 'ON' : 'OFF') : item.choice ? item.choice(world) : null,
  })), size, { wide: 210 });
}

function drawStations(ctx, screen, menu, world, size, actions) {
  drawRows(ctx, screen, menu, 'GO TO STATION', actions.stationList().map(s => ({ text: `${s.id}. ${s.name}`, value: s.id === world.station ? 'here' : null })), size, { wide: 230 });
}

function drawSwitching(ctx, screen, menu, world, size) {
  const S = screen.scale, current = switchMode(world);
  const box = drawRows(ctx, screen, menu, 'WEAPON SWITCHING', SWITCH_MODES.map(m => ({ text: SWITCH_LABELS[m], value: m === current ? 'current' : null })), size, { wide: 220, shift: -14 });
  helpBox(ctx, screen, box.x, box.y + box.height - 2 * S, box.width, SWITCH_HELP[SWITCH_MODES[menu.cursor]], size);
}

function drawLoadout(ctx, screen, menu, world, size, padActive) {
  const S = screen.scale, slots = world.arsenal.slots, lh = Math.round(size * 1.35);
  const rowWidth = Math.max(1, slots.length) * (SLOT + SLOT_GAP) * S - SLOT_GAP * S;
  const width = Math.max(rowWidth + 24 * S, 230 * S);
  const hint = wrapText(ctx, pickText(LOADOUT_HINT, padActive), width - 24 * S);
  const height = 34 * S + (SLOT + LIFT + 6) * S + lh * 2 + hint.length * lh + 10 * S;
  const { x, y } = panel(ctx, screen, width, height);
  ctx.fillStyle = UI.gold;
  ctx.fillText('LOADOUT · slot number = weapon key', x + 12 * S, y + 9 * S);
  divider(ctx, S, x + width / 2, y + 9 * S + Math.round(size * 1.25));
  const top = y + 28 * S + LIFT * S, left = x + Math.round((width - rowWidth) / 2);
  if (slots.length === 0) {
    ctx.fillStyle = UI.ink;
    ctx.fillText('No weapons yet. Find them in the tutorial!', x + 12 * S, top);
  }
  menu.hits = slots.map((w, i) => {
    const selected = i === menu.slot, held = selected && menu.holding;
    const bx = left + i * (SLOT + SLOT_GAP) * S, by = top - (held ? LIFT * S : 0);
    ctx.fillStyle = selected ? COLORS.active : COLORS.panel;
    ctx.fillRect(bx, by, SLOT * S, SLOT * S);
    ctx.strokeStyle = held ? COLORS.accent : selected ? COLORS.text : COLORS.border;
    ctx.lineWidth = Math.max(1, held ? S : S / 2);
    ctx.strokeRect(bx, by, SLOT * S, SLOT * S);
    ctx.drawImage(ART[w.icon][0], bx + 4 * S, by + 4 * S, 20 * S, 20 * S);
    ctx.fillStyle = selected ? COLORS.accent : COLORS.dim;
    ctx.fillText(String(i + 1), bx + S, by + S * 0.5);
    return { index: i, x: bx, y: top - LIFT * S, w: SLOT * S, h: (SLOT + LIFT) * S };
  });
  const current = slots[menu.slot];
  const status = !current ? '' : menu.holding ? `Moving ${current.name}…` : current.name;
  ctx.fillStyle = UI.gold;
  ctx.fillText(status, x + 12 * S, top + (SLOT + 4) * S);
  ctx.fillStyle = UI.ink;
  hint.forEach((line, i) => ctx.fillText(line, x + 12 * S, top + (SLOT + 4) * S + lh * (i + 1.5)));
}

// Title: the home scene is already in the view (js/ui/home.js); the menu sits left, under the logo;
// a save preview card appears on the right while Continue is highlighted.
function drawTitle(ctx, screen, menu, world, size, actions) {
  if (menu.root === 'works') { drawWorksTitleMenu(ctx, screen, menu, world, size, actions); return; }
  const S = screen.scale, items = titleItems(world, actions, menu);
  const at = { x: Math.round(screen.offX + 22 * S), y: Math.round(screen.offY + 66 * S) };
  const box = drawRows(ctx, screen, menu, 'CHAPTER 1 · THE FIRST TRIAL', items.map(i => ({ text: i.label })), size, { wide: 168, at });
  const sel = items[menu.cursor];
  const info = actions.trialInfo && actions.trialInfo();
  if (sel && sel.action === 'trialContinue' && info && !info.complete) drawSavePreview(ctx, screen, info, size);
  else if (info && info.complete && menu.screen === 'title') {
    ctx.fillStyle = UI.dim;
    ctx.fillText('Trial passed. Begin again any time.', box.x + 12 * S, box.y + box.height + 6 * S);
  }
}

// The whole game's title: the menu under the logo, a save card on the right while Continue is lit.
function drawWorksTitleMenu(ctx, screen, menu, world, size, actions) {
  const S = screen.scale, items = titleItems(world, actions, menu);
  const at = { x: Math.round(screen.offX + 22 * S), y: Math.round(screen.offY + 66 * S) };
  const box = drawRows(ctx, screen, menu, 'THE UNENDING WORKS', items.map(i => ({ text: i.label })), size, { wide: 168, at });
  const sel = items[menu.cursor], info = actions.worksInfo && actions.worksInfo();
  if (sel && sel.action === 'worksContinue' && info) drawWorksPreview(ctx, screen, info, size);
  else if (info && info.complete && menu.screen === 'title') {
    ctx.fillStyle = UI.dim;
    ctx.fillText('The Registrar is unwritten. The Works stay open.', box.x + 12 * S, box.y + box.height + 6 * S);
  }
}

function drawTraining(ctx, screen, menu, world, size, actions) {
  const S = screen.scale, items = trainingItems(world, actions);
  const at = homeColumn(screen, items.length, size);
  const box = drawRows(ctx, screen, menu, 'TRAINING', items.map(i => ({ text: i.label })), size, { wide: 200, at });
  const sel = items[menu.cursor];
  const info = actions.trialInfo && actions.trialInfo();
  if (sel && sel.action === 'trialContinue' && info && !info.complete) drawSavePreview(ctx, screen, info, size);
  if (sel && sel.help && menu.screen === 'training') helpBox(ctx, screen, box.x, box.y + box.height - 2 * S, box.width, sel.help, size);
}

// The Works save card (js/works/run.js saveSummary): room and district, time, rooms, deaths, tools.
const worksTime = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`; };
function drawWorksPreview(ctx, screen, info, size) {
  const S = screen.scale, lh = Math.round(size * 1.6), width = 164 * S, height = 44 * S + lh * 5;
  const x = Math.round(screen.offX + VIEW_W * S - width - 22 * S), y = Math.round(screen.offY + 66 * S);
  frame(ctx, S, x, y, width, height);
  emblem(ctx, S, emblemFor(info.zone), x + 10 * S, y + 9 * S);
  ctx.fillStyle = UI.gold;
  const name = wrapText(ctx, info.room || '', width - 42 * S)[0] || '';
  ctx.fillText(name, x + 32 * S, y + 9 * S);
  ctx.fillStyle = UI.dim;
  ctx.fillText(info.complete ? `${info.zone} · complete` : info.zone || '', x + 32 * S, y + 9 * S + Math.round(size * 1.2));
  let ly = y + 30 * S;
  const row = (k, v) => { ctx.fillStyle = UI.dim; ctx.fillText(k, x + 10 * S, ly); ctx.fillStyle = UI.ink; ctx.fillText(v, x + 70 * S, ly); ly += lh; };
  row('Time', worksTime(info.time));
  row('Rooms', String(info.visited || 0));
  row('Deaths', String(info.deaths || 0));
  row('Modules', String(info.modules || 0));
  ctx.fillStyle = UI.dim;
  ctx.fillText('Tools', x + 10 * S, ly);
  let ix = x + 70 * S;
  for (const g of info.guns || []) {
    const icon = ART[`icon_${g}`];
    if (icon) { ctx.drawImage(icon[0], ix, ly - 2 * S, 13 * S, 13 * S); ix += 15 * S; }
  }
  const hook = ART.wk_icon_hook;
  if (info.hook && hook) ctx.drawImage(hook[0], ix, ly - S, 10 * S, 10 * S);
  if (!(info.guns || []).length && !info.hook) { ctx.fillStyle = UI.ink; ctx.fillText('None yet', x + 70 * S, ly); }
}

// Title-context pages (settings, credits) sit in the title menu's column, under the logo, so the
// menu does not jump around as you move between pages. Tall pages rise just enough to fit.
function homeColumn(screen, nRows, size) {
  const S = screen.scale, lh = Math.round(size * 1.9), height = lh * (nRows + 1) + 22 * S, help = Math.round(size * 1.35) * 2 + 14 * S;
  const top = Math.min(66 * S, VIEW_H * S - height - help - 18 * S);
  return { x: Math.round(screen.offX + 22 * S), y: Math.round(screen.offY + Math.max(54 * S, top)) };
}

// Footer: how to choose and how to go back, on every menu screen.
const FOOTER = {
  root: { keys: 'Enter: choose', pad: 'A: choose' },
  pause: { keys: 'Enter: choose · Esc: resume', pad: 'A: choose · B / Start: resume' },
  page: { keys: 'Enter: choose · Left / Right: change · Esc: back', pad: 'A: choose · Left / Right: change · B: back' },
  list: { keys: 'Enter: choose · Esc: back', pad: 'A: choose · B: back' },
};
function drawFooter(ctx, screen, menu, size, padActive, world, actions) {
  if (menu.screen === 'loadout' || menu.screen === 'rebind') return; // these carry their own hint
  // 'Left / Right: change' only where a row on the page can actually be changed.
  const adjustable = menu.screen === 'opts' && optionsPage(menu.page, { world, actions, menu }).rows.some(r => r.adjust);
  const kind = menu.screen === 'title' ? 'root' : menu.screen === 'main' ? 'pause' : adjustable ? 'page' : 'list';
  const text = pickText(FOOTER[kind], padActive), S = screen.scale;
  const w = ctx.measureText(text).width, x = Math.round(screen.offX + VIEW_W * S - w - 12 * S), y = Math.round(screen.offY + VIEW_H * S - size * 1.9);
  ctx.fillStyle = 'rgba(8,6,10,0.72)';
  ctx.fillRect(x - 5 * S, y - Math.round(size * 0.35), w + 10 * S, Math.round(size * 1.5));
  ctx.fillStyle = UI.ink;
  ctx.fillText(text, x, y);
}

function drawSavePreview(ctx, screen, info, size) {
  const S = screen.scale, lh = Math.round(size * 1.6), width = 150 * S, height = 44 * S + lh * 4;
  const x = Math.round(screen.offX + VIEW_W * S - width - 22 * S), y = Math.round(screen.offY + 66 * S);
  frame(ctx, S, x, y, width, height);
  emblem(ctx, S, emblemFor(info.zone), x + 10 * S, y + 9 * S);
  ctx.fillStyle = UI.gold;
  ctx.fillText(info.room, x + 32 * S, y + 9 * S);
  ctx.fillStyle = UI.dim;
  ctx.fillText(info.zone === 'Secret' ? 'A secret place' : info.zone, x + 32 * S, y + 9 * S + Math.round(size * 1.2));
  let ly = y + 30 * S;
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
  const S = screen.scale;
  const rows = pg.rows.map(r => ({ text: r.label, value: r.value === undefined ? (r.page ? '›' : null) : r.value, dim: r.dim, header: r.header, inert: inert(r) }));
  const box = drawRows(ctx, screen, menu, pg.title, rows, size, { wide: pg.wide || 250, shift: pg.help === false ? 0 : -12, selectable: r => !r.inert, at: menu.home ? homeColumn(screen, rows.length, size) : null });
  const row = pg.rows[menu.cursor];
  const text = menu.note ? menu.note : row && row.help;
  if (text) helpBox(ctx, screen, box.x, box.y + box.height - 2 * S, box.width, text, size);
}

function drawRebind(ctx, screen, menu, world, size, actions) {
  drawOptions(ctx, screen, menu, world, size, actions);
  const S = screen.scale, width = 220 * S, height = 44 * S;
  const { x, y } = panel(ctx, screen, width, height);
  ctx.fillStyle = UI.gold;
  const a = `Press a key or button for: ${menu.rebind.label}`;
  ctx.fillText(a, x + 12 * S, y + 10 * S);
  ctx.fillStyle = UI.dim;
  ctx.fillText('Esc / Menu button cancels', x + 12 * S, y + 10 * S + Math.round(size * 1.6));
}

function drawConfirm(ctx, screen, menu, world, size) {
  const S = screen.scale, width = 236 * S, c = menu.confirm;
  const lines = wrapText(ctx, c.item.confirm, width - 24 * S);
  const lh = Math.round(size * 1.35), optH = Math.round(size * 1.9);
  const height = lines.length * lh + optH * 2 + 30 * S;
  const { x, y } = panel(ctx, screen, width, height);
  ctx.fillStyle = UI.ink;
  lines.forEach((l, i) => ctx.fillText(l, x + 12 * S, y + 10 * S + i * lh));
  const oy = y + 18 * S + lines.length * lh, t = now();
  menu.hits = ['Yes', 'No'].map((label, i) => {
    const iy = oy + i * optH, selected = i === menu.cursor;
    if (selected) {
      ctx.fillStyle = i === 0 ? 'rgba(224,70,60,0.2)' : UI.sel;
      ctx.fillRect(x + 5 * S, iy - Math.round(size * 0.4), width - 10 * S, optH);
      cursor(ctx, S, x + 6 * S, iy + Math.round(size * 0.5) - 3.5 * S, t);
    }
    ctx.fillStyle = selected ? (i === 0 ? UI.danger : UI.gold) : UI.ink;
    ctx.fillText(label, x + 16 * S, iy);
    return { index: i, x: x + 5 * S, y: iy - Math.round(size * 0.4), w: width - 10 * S, h: optH };
  });
}

export function drawMenu(screen, menu, world, padActive) {
  if (!menu.open) return;
  const actions = menu.actions || { stationList: () => [] };
  const ctx = screen.ctx, size = fontSize(screen);
  ctx.imageSmoothingEnabled = false;
  // Over gameplay, shade the frozen world; over the home scene, keep it bright.
  if (!menu.home) {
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
      ctx.fillStyle = 'rgba(5,3,8,0.55)';
      ctx.fillRect(0, 0, screen.canvas.width, screen.canvas.height);
    }
    drawConfirm(ctx, screen, menu, world, size);
  } else if (menu.screen === 'loadout') drawLoadout(ctx, screen, menu, world, size, padActive);
  else if (menu.screen === 'stations') drawStations(ctx, screen, menu, world, size, actions);
  else if (menu.screen === 'switching') drawSwitching(ctx, screen, menu, world, size);
  else if (menu.screen === 'opts') drawOptions(ctx, screen, menu, world, size, actions);
  else if (menu.screen === 'rebind') drawRebind(ctx, screen, menu, world, size, actions);
  else if (menu.screen !== 'title' && menu.screen !== 'training') drawMain(ctx, screen, menu, world, size, actions);
  drawFooter(ctx, screen, menu, size, padActive, world, actions);
}
