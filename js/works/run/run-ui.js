// Works UI states (dialog, scenes, rest, typewriter, talk), pickups and the map-finish screen.
import { play } from '../../core/audio.js';
import { refillAirCharges } from '../../entities/player.js';
import { WEAPONS, giveWeapon, resetArsenal } from '../../weapons/arsenal.js';
import { resetHook } from '../abilities/hook.js';
import { MODULES } from '../abilities/modules.js';
import { NPCS, SCENES } from '../lore.js';
import { WORLDS, worldIdOf } from '../rooms.js';
import { track } from '../playdata/analytics.js';
import { PIECES_PER_HEART } from './run-pieces.js';
import { banner } from './run-banner.js';
import { persist } from './run-persist.js';
import { nextBanner } from './run-objectives.js';

const BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

// --- UI states (dialogue, rest, map, scene) ----------------------------------------------
export function openUi(world, ui) { world.works.ui = { t: 0, ...ui }; world.latched.clear(); }

// Typewriter (MV-04 play-test): a dialog line or a scene page appears letter by letter, with a soft
// tick. The first next-press shows the whole text at once; the press after that goes on.
export const TYPE_CPS = 42;                                 // letters per second
const TYPE_PAUSE = { '.': 0.2, '!': 0.2, '?': 0.2, ',': 0.07, ';': 0.1, ':': 0.1, '—': 0.1 };
export function typeText(ui) {
  if (!ui) return null;
  if (ui.kind === 'dialog') return String(ui.lines[Math.min(ui.line, ui.lines.length - 1)] || '');
  if (ui.kind === 'scene') { const p = ui.pages[Math.min(ui.page, ui.pages.length - 1)]; return String((p && p.text) || ''); }
  return null;
}
const typeKey = ui => (ui.kind === 'dialog' ? ui.line : ui.page);
// Letters of typeText(ui) on screen now (Infinity: everything, e.g. a UI state built without steps).
export function typeShown(ui) {
  const text = typeText(ui);
  if (text === null || ui.shown === undefined) return Infinity;
  return ui.typeAt === typeKey(ui) ? ui.shown : 0;
}
export function typeDone(ui) { const text = typeText(ui); return text === null || typeShown(ui) >= text.length; }
export function typeFinish(ui) { const text = typeText(ui); if (text === null) return; ui.typeAt = typeKey(ui); ui.shown = text.length; ui.typeWait = 0; }
export function typeStep(ui, dt) {
  const text = typeText(ui);
  if (text === null) return;
  if (ui.typeAt !== typeKey(ui) || ui.shown === undefined) { ui.typeAt = typeKey(ui); ui.shown = 0; ui.typeWait = 0; }
  let ticked = false;
  ui.typeWait -= dt;
  while (ui.typeWait <= 0 && ui.shown < text.length) {
    const ch = text[ui.shown++], nx = text[ui.shown];
    ui.typeWait += 1 / TYPE_CPS + (nx === undefined || nx === ' ' ? TYPE_PAUSE[ch] || 0 : 0);
    if (ch !== ' ' && !ticked && ui.shown % 3 === 1) { ticked = true; play('type'); }
  }
}
export function closeUi(world) {
  const run = world.works;
  const ui = run.ui;
  run.ui = null;
  // The press that closed the UI may still be held (a Mouse0 click-close is also held fire):
  // auto weapons must not fire on the next gameplay tick. needRepress holds them until the
  // trigger is released or freshly pressed (js/weapons/arsenal.js updateArsenal).
  if (world.arsenal) world.arsenal.needRepress = true;
  if (ui && ui.kind === 'rest') nextBanner(run, 0.3);
  if (ui && ui.kind === 'scene') { run.flags.add(`scene:${ui.id}`); if (ui.onDone) ui.onDone(); persist(run); }
}
export function openScene(world, id) { openUi(world, { kind: 'scene', id, page: 0, pages: SCENES[id] }); }

export function talk(world, npc) {
  const run = world.works, def = NPCS[npc.npc];
  if (!def) return;
  let lines = null;
  for (const r of def.react || []) {
    const key = `react:${npc.npc}:${r.flag}`;
    if (run.flags.has(r.flag) && !run.flags.has(key)) { run.flags.add(key); lines = r.lines; track('npc_react', { npc: npc.npc, flag: r.flag }); break; }
  }
  if (!lines) {
    const k = `met:${npc.npc}`, n = run.metCount || (run.metCount = {});
    const i = run.flags.has(k) ? 1 + ((n[npc.npc] = (n[npc.npc] || 0) + 1) - 1) % Math.max(1, def.talk.length - 1) : 0;
    run.flags.add(k);
    lines = def.talk[Math.min(i, def.talk.length - 1)];
  }
  play('swap', { ev: 'talk', npc: npc.npc });
  openUi(world, { kind: 'dialog', npc: npc.npc, name: def.name, lines, line: 0 });
  persist(run);
}

export function rest(world, r) {
  const run = world.works, p = world.player;
  const fresh = !run.rests.has(r.id);
  run.rests.add(r.id);
  run.rest = { room: run.roomId, x: r.x, bottom: r.bottom, id: r.id };
  run.hp = run.maxHp;
  run.shieldUsed = false;
  resetHook(world, run.hook);
  run.hook.spent = 0;
  refillAirCharges(p);
  resetArsenal(world);
  play('checkpoint');
  track('rest', { room: run.roomId, fresh });
  persist(run);
  openUi(world, { kind: 'rest', room: run.roomId, fresh, sel: 0 });
}

export function collect(world, pk) {
  const run = world.works;
  pk.taken = true;
  run.taken.add(pk.id);
  play('pickup', { gun: pk.gun, module: pk.module, item: pk.item });
  world.effects.addShake(2);
  if (pk.gun) {
    if (!run.guns.has(pk.gun)) {
      run.guns.add(pk.gun);
      giveWeapon(world, pk.gun);
      run.flags.add(`gun:${pk.gun}`);
      banner(run, `${BY_ID[pk.gun].name.toUpperCase()} FOUND`, GUN_TEXT[pk.gun], 5);
    }
  } else if (pk.module) {
    run.modules.add(pk.module);
    run.flags.add(`module:${pk.module}`);
    const m = MODULES[pk.module];
    banner(run, `MODULE: ${m.name.toUpperCase()}`, `Cost ${m.cost}. Fit it at a rest. ${m.text}`, 5);
  } else if (pk.item === 'vessel') {
    // A heart piece: three of them make one new heart.
    run.pieces += 1;
    const have = run.pieces % PIECES_PER_HEART || PIECES_PER_HEART, whole = have === PIECES_PER_HEART;
    if (whole) {
      run.maxHp += 1;
      run.hp = run.maxHp;
      banner(run, 'A NEW HEART', `Three pieces join. The frame holds one more blow. Health ${run.maxHp}`, 4.5);
    } else {
      run.hp = Math.min(run.maxHp, run.hp + 1);
      const left = PIECES_PER_HEART - have;
      banner(run, 'HEART PIECE', `${have} of ${PIECES_PER_HEART}. ${left === 1 ? 'One more piece makes' : `${left} more pieces make`} a new heart.`, 4);
    }
    run.banner.pieces = have;
    run.pieceFx = { t: 0, have, whole };
  } else if (pk.item === 'hook') {
    run.hook.owned = true;
    run.hook.spent = 0;
    run.flags.add('hook');
    banner(run, 'THE HOOK', 'Right click / B: latch to stone and be pulled. One latch per jump; land to recover', 6);
    nextBanner(run, 0.5);
  }
  track('pickup', { room: run.roomId, item: pk.item, t: +run.time.toFixed(1) });
  if (pk.module) track('module', { id: pk.module });
  persist(run);
}

// Touching a Goal (F) ends a separate-map run: the map is marked complete in its own save (its
// best time kept), and the results screen opens. A play-test (run.dev) shows the same screen
// but saves nothing (persist already refuses dev runs).
export function finishGoal(world) {
  const run = world.works;
  if (!run || run.ui || run.toTitle) return; // once: not again while the results close
  const w = WORLDS[worldIdOf(run.world)];
  if (w.id === 'main') return;
  const rooms = w.rooms.filter(id => run.visited.has(id)).length;
  run.complete = true;
  if (!run.dev) run.bestTime = run.bestTime == null || run.time < run.bestTime ? run.time : run.bestTime;
  track('map_finish', { map: w.id, time: +run.time.toFixed(2), deaths: run.deaths, rooms, total: w.rooms.length, dev: run.dev });
  play('checkpoint');
  persist(run);
  openUi(world, { kind: 'finished', map: w.id, name: w.name, time: run.time, deaths: run.deaths, rooms, total: w.rooms.length, bestTime: run.bestTime });
}

const GUN_TEXT = {
  pistol: 'Kicks you away from your aim. Shoot the floor mid-jump to climb',
  machinegun: 'Hold to fire. The stream holds you up and pushes you along',
  rpg: 'A blast below you throws you high. Heavy, slow to ready',
  sniper: 'One shot, a long hard shove the other way',
};
