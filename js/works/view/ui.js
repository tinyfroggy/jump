// The Unending Works: input for the in-game UI (dialog, scene, rest menu, map), for keyboard,
// mouse and controller. Installed over run.js's defaults through UI_INPUT (imported for its effect
// by js/main.js; tests import it too).
//
// One press never means two things on one screen. The default bindings share keys between gameplay
// actions and menu navigation (W / Up = jump and up, S / Down = interact and down, D-pad up = map
// and up), so each screen reads only one action per key:
//   dialog  next: interact, jump, confirm, click        close: back, menu
//           (while a line is still typing, next shows the whole line first; scenes the same)
//   scene   next: interact, jump, confirm, click        skip: back, menu
//           choice pages: up / down / left / right / hover pick, confirm / click answer
//   rest    move: up / down / hover                     choose: confirm / click   rise: back, menu
//   map     close: map, back, menu, interact, confirm, click
import { UI_INPUT, closeUi, openUi, restOptions, equipModule, unequipModule, typeDone, typeFinish } from '../run.js';
import { track } from '../playdata/analytics.js';
import { UI_HITS } from './render.js';

const MSG_TIME = 2.4;

// The hit box (from the last frame drawn) under the mouse, or null. Mouse coordinates are CSS px;
// hit boxes are canvas px.
export function hitAt(input, kind) {
  if (UI_HITS.kind !== kind || typeof input.mouseX !== 'number') return null;
  const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const x = input.mouseX * dpr, y = input.mouseY * dpr;
  return UI_HITS.list.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) || null;
}

const any = (input, ...actions) => actions.some(a => input.pressed(a));

export const WORKS_UI_INPUT = {
  dialog(world, ui, input) {
    if (any(input, 'back', 'menu')) { closeUi(world); return; }
    if (any(input, 'interact', 'jump', 'confirm', 'click')) {
      // Typewriter: the first press shows the whole line, the next one goes on.
      if (!typeDone(ui)) { typeFinish(ui); return; }
      ui.line++;
      if (ui.line >= ui.lines.length) closeUi(world);
    }
  },

  scene(world, ui, input) {
    if (any(input, 'back', 'menu')) { track('scene_skip', { id: ui.id, page: ui.page }); closeUi(world); return; }
    const page = ui.pages[ui.page];
    if (!typeDone(ui)) { if (any(input, 'interact', 'jump', 'confirm', 'click')) typeFinish(ui); return; }
    if (page && page.choice) {
      const n = page.choice.length;
      ui.choice = ui.choice || 0;
      if (any(input, 'up', 'menuLeft')) ui.choice = (ui.choice + n - 1) % n;
      if (any(input, 'down', 'menuRight')) ui.choice = (ui.choice + 1) % n;
      const hit = hitAt(input, 'scene');
      if (hit && input.mouseMoved) ui.choice = hit.index;
      const clicked = input.pressed('click') && hit;
      if (input.pressed('confirm') || clicked) {
        if (clicked) ui.choice = hit.index;
        world.works.flags.add(`ending:${ui.choice}`);
        track('ending_choice', { choice: ui.choice });
        next(world, ui);
      }
      return;
    }
    if (any(input, 'interact', 'jump', 'confirm', 'click')) next(world, ui);
  },

  rest(world, ui, input) {
    const opts = restOptions(world), n = opts.length;
    ui.sel = Math.min(ui.sel || 0, n - 1);
    if (any(input, 'back', 'menu')) { closeUi(world); return; }
    if (input.pressed('up')) ui.sel = (ui.sel + n - 1) % n;
    if (input.pressed('down')) ui.sel = (ui.sel + 1) % n;
    const hit = hitAt(input, 'rest');
    if (hit && input.mouseMoved) ui.sel = hit.index;
    const clicked = input.pressed('click') && hit;
    if (!input.pressed('confirm') && !clicked) return;
    if (clicked) ui.sel = hit.index;
    chooseRest(world, ui, opts[ui.sel]);
  },

  map(world, ui, input) {
    if (any(input, 'map', 'back', 'menu', 'interact', 'confirm', 'click')) closeUi(world);
  },

  finished(world, ui, input) {
    if (any(input, 'confirm', 'interact', 'jump', 'click')) { world.works.toTitle = true; closeUi(world); }
  },

  showmeResult(world, ui, input) {
    ui.sel = ui.sel === 1 ? 1 : 0;
    if (any(input, 'back', 'menu')) { world.works.showMeAction = 'menu'; closeUi(world); return; }
    if (any(input, 'up', 'down', 'menuLeft', 'menuRight')) ui.sel = ui.sel === 0 ? 1 : 0;
    const hit = hitAt(input, 'showmeResult');
    if (hit && input.mouseMoved) ui.sel = hit.index;
    const clicked = input.pressed('click') && hit;
    if (input.pressed('confirm') || clicked) {
      if (clicked) ui.sel = hit.index;
      world.works.showMeAction = ui.sel === 0 ? 'again' : 'menu';
      closeUi(world);
    }
  },
};

function next(world, ui) {
  ui.page++;
  ui.choice = 0;
  if (ui.page >= ui.pages.length) closeUi(world);
}

// Act on one rest-menu row: fit / remove a module (with the reason when it does not fit), open the
// map (it returns to the rest menu), or rise.
export function chooseRest(world, ui, o) {
  if (!o) return;
  if (o.kind === 'leave') closeUi(world);
  else if (o.kind === 'map') openUi(world, { kind: 'map', back: { ...ui, msg: '', msgT: 0 } });
  else if (o.kind === 'module') {
    const r = world.works.equipped.includes(o.id) ? unequipModule(world, o.id) : equipModule(world, o.id);
    ui.msg = r.ok ? '' : r.reason;
    ui.msgT = r.ok ? 0 : MSG_TIME;
  }
}

export function installWorksUi() { Object.assign(UI_INPUT, WORKS_UI_INPUT); }
installWorksUi();
