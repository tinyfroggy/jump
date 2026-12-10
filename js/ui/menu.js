import { VIEW_W, VIEW_H } from '../config.js';
import { ART } from '../core/art.js';
import { play } from '../core/audio.js';
import { swapSlots, switchMode } from '../weapons/arsenal.js';

// Manual / Assisted are the existing auto-swap OFF / ON preference. Sequence is the M2
// experiment (session only, never saved).
const SWITCH_LABELS = { manual: 'MANUAL', assisted: 'ASSISTED (auto-swap)', sequence: 'SEQUENCE (experiment)' };
import { COLORS, fontSize, setFont } from './theme.js';
import { pickText, wrapText } from './text.js';

const MAIN_ITEMS = [
  { label: 'Resume', action: 'resume' },
  { label: 'Loadout', action: 'loadout' },
  { label: 'Go to station', action: 'stations', when: (world, actions) => actions.stationList().length > 0 },
  { label: 'Weapon switching', action: 'switchMode', choice: world => SWITCH_LABELS[switchMode(world)] },
  { label: 'Restart from checkpoint', action: 'restart' },
  { label: 'Play tutorial', action: 'tutorial' },
  { label: 'Test room', action: 'test' },
  { label: 'Toggle controls help', action: 'help' },
];

const LOADOUT_HINT = {
  keys: 'A/D or ←/→ move · SPACE pick up / put down · ESC back · or click two slots to swap them',
  pad: 'D-pad move · A pick up / put down · B back',
};

const SLOT = 28, SLOT_GAP = 8, LIFT = 5;

function mainItems(world, actions) {
  return MAIN_ITEMS.filter(item => !item.when || item.when(world, actions));
}

export function createMenu() {
  return { open: false, screen: 'main', cursor: 0, slot: 0, holding: false, hits: [] };
}

export function openMenu(menu) {
  Object.assign(menu, { open: true, screen: 'main', cursor: 0, holding: false, hits: [] });
  play('menuSelect');
}

function closeMenu(menu) {
  menu.open = false;
  menu.holding = false;
}

function hitAt(menu, input) {
  const x = input.mouseX * devicePixelRatio, y = input.mouseY * devicePixelRatio;
  return menu.hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
}

function activate(menu, world, actions, item) {
  play('menuSelect');
  if (item.action === 'loadout') {
    Object.assign(menu, { screen: 'loadout', slot: world.arsenal.index, holding: false, hits: [] });
    return;
  }
  if (item.action === 'stations') {
    const list = actions.stationList(), at = list.findIndex(s => s.id === world.station);
    Object.assign(menu, { screen: 'stations', cursor: Math.max(0, at), hits: [] });
    return;
  }
  if (item.value || item.choice) {
    actions[item.action]();
    return;
  }
  closeMenu(menu);
  if (item.action !== 'resume') actions[item.action]();
}

function updateMain(menu, input, world, actions) {
  const items = mainItems(world, actions), n = items.length, hit = hitAt(menu, input);
  menu.cursor = Math.min(menu.cursor, n - 1);
  if (input.mouseMoved && hit) menu.cursor = hit.index;
  if (input.pressed('up')) { menu.cursor = (menu.cursor + n - 1) % n; play('menuMove'); }
  if (input.pressed('down')) { menu.cursor = (menu.cursor + 1) % n; play('menuMove'); }
  if (input.pressed('click') && hit) activate(menu, world, actions, items[hit.index]);
  else if (input.pressed('confirm')) activate(menu, world, actions, items[menu.cursor]);
  else if (input.pressed('back') || input.pressed('menu')) closeMenu(menu);
}

function updateStations(menu, input, world, actions) {
  const list = actions.stationList(), n = list.length, hit = hitAt(menu, input);
  if (input.mouseMoved && hit) menu.cursor = hit.index;
  if (input.pressed('up')) { menu.cursor = (menu.cursor + n - 1) % n; play('menuMove'); }
  if (input.pressed('down')) { menu.cursor = (menu.cursor + 1) % n; play('menuMove'); }
  const pick = input.pressed('click') && hit ? hit.index : input.pressed('confirm') ? menu.cursor : -1;
  if (pick >= 0) {
    play('menuSelect');
    closeMenu(menu);
    actions.goToStation(pick);
  } else if (input.pressed('back') || input.pressed('menu')) {
    Object.assign(menu, { screen: 'main', cursor: mainItems(world, actions).findIndex(item => item.action === 'stations'), hits: [] });
  }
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

export function updateMenu(menu, input, world, actions) {
  if (menu.screen === 'loadout') updateLoadout(menu, input, world);
  else if (menu.screen === 'stations') updateStations(menu, input, world, actions);
  else updateMain(menu, input, world, actions);
}

function panel(ctx, screen, width, height) {
  const S = screen.scale;
  const x = Math.round(screen.offX + (VIEW_W * S - width) / 2), y = Math.round(screen.offY + (VIEW_H * S - height) / 2);
  ctx.fillStyle = COLORS.panelSolid;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = Math.max(1, S / 2);
  ctx.strokeRect(x, y, width, height);
  return { x, y };
}

function drawList(ctx, screen, menu, title, items, size, label) {
  const S = screen.scale, lh = Math.round(size * 1.9);
  const width = 190 * S, height = lh * (items.length + 1) + 12 * S;
  const { x, y } = panel(ctx, screen, width, height);
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(title, x + 8 * S, y + 6 * S);
  menu.hits = items.map((item, i) => {
    const iy = y + 6 * S + lh * (i + 1), selected = i === menu.cursor;
    if (selected) {
      ctx.fillStyle = COLORS.active;
      ctx.fillRect(x + 4 * S, iy - Math.round(size * 0.4), width - 8 * S, lh);
    }
    ctx.fillStyle = selected ? COLORS.accent : COLORS.text;
    ctx.fillText(`${selected ? '›' : ' '} ${label(item)}`, x + 8 * S, iy);
    return { index: i, x: x + 4 * S, y: iy - Math.round(size * 0.4), w: width - 8 * S, h: lh };
  });
}

function drawMain(ctx, screen, menu, world, size, actions) {
  drawList(ctx, screen, menu, 'PAUSED', mainItems(world, actions), size,
    item => item.label + (item.value ? (item.value(world) ? ': ON' : ': OFF') : item.choice ? `: ${item.choice(world)}` : ''));
}

function drawStations(ctx, screen, menu, world, size, actions) {
  drawList(ctx, screen, menu, 'GO TO STATION · ESC back', actions.stationList(), size,
    s => `${s.id}. ${s.name}${s.id === world.station ? '  (here)' : ''}`);
}

function drawLoadout(ctx, screen, menu, world, size, padActive) {
  const S = screen.scale, slots = world.arsenal.slots, lh = Math.round(size * 1.35);
  const rowWidth = Math.max(1, slots.length) * (SLOT + SLOT_GAP) * S - SLOT_GAP * S;
  const width = Math.max(rowWidth + 24 * S, 220 * S);
  const hint = wrapText(ctx, pickText(LOADOUT_HINT, padActive), width - 16 * S);
  const height = 26 * S + (SLOT + LIFT + 6) * S + lh * 2 + hint.length * lh + 6 * S;
  const { x, y } = panel(ctx, screen, width, height);
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('LOADOUT · slot number = weapon key', x + 8 * S, y + 6 * S);
  const top = y + 20 * S + LIFT * S, left = x + Math.round((width - rowWidth) / 2);
  if (slots.length === 0) {
    ctx.fillStyle = COLORS.text;
    ctx.fillText('No weapons yet. Find them in the tutorial!', x + 8 * S, top);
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
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(status, x + 8 * S, top + (SLOT + 4) * S);
  ctx.fillStyle = COLORS.text;
  hint.forEach((line, i) => ctx.fillText(line, x + 8 * S, top + (SLOT + 4) * S + lh * (i + 1.5)));
}

export function drawMenu(screen, menu, world, padActive) {
  if (!menu.open) return;
  const actions = menu.actions || { stationList: () => [] };
  const ctx = screen.ctx, size = fontSize(screen);
  ctx.fillStyle = COLORS.shade;
  ctx.fillRect(0, 0, screen.canvas.width, screen.canvas.height);
  setFont(ctx, size);
  if (menu.screen === 'loadout') drawLoadout(ctx, screen, menu, world, size, padActive);
  else if (menu.screen === 'stations') drawStations(ctx, screen, menu, world, size, actions);
  else drawMain(ctx, screen, menu, world, size, actions);
}
