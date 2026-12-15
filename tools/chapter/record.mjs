// Records a legitimate scripted-input run of The First Trial in the Node simulation, per fixed
// step: held actions, pressed actions and the aim vector. The browser tools replay it through the
// real page (tools/chapter/framerate-chapter.mjs, tools/chapter/capture-chapter.mjs).
// Also returns step-indexed marks (room entries, pickups, relics, boss phases, results) and an
// FNV checksum over the player's position and velocity after every step.
import { makeSim, resetStorage, arsenal } from '../../tests/support/harness.mjs';
import { createBot, seedRandom } from './bot.mjs';
import { ROUTES, SECRET_ROUTES, SHORTCUT_ROUTES, DEMO_ROUTES, FULL_ORDER, FULL_ORDER_100, FULL_ORDER_SHORTCUT } from './routes.mjs';
// Media only: the 100% route played for show (tools/m41/style-routes.mjs), order 'style'.
import { STYLE_ROUTES, STYLE_ORDER } from '../m41/style-routes.mjs';

const ch = await import('../../js/chapter/chapter.js');
export const SEED = 7;
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'sword', 'fire', 'next', 'prev', 'release', 'reset', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'];

export function fnv(hash, p) {
  for (const v of [p.x, p.y, p.vx, p.vy]) hash = Math.imul(hash ^ Math.round(v * 1000), 16777619) >>> 0;
  return hash;
}

export function recordRun({ mode = 'assisted', order = 'full', tail = 30 } = {}) {
  const demo = order === 'deathdemo';
  const ORDER = demo ? ['d1'] : order === 'style' ? STYLE_ORDER : order === 'full100' ? FULL_ORDER_100 : order === 'shortcut' ? FULL_ORDER_SHORTCUT : FULL_ORDER;
  resetStorage();
  const sim = makeSim('flat');
  arsenal.setSwitchMode(sim.world, mode, { save: false });
  seedRandom(SEED);
  ch.startChapter(sim.world, 'new');
  const input = sim.input, world = sim.world, rec = [], rooms = [], marks = [], samples = [];
  const unknown = new Set();
  let hash = 0, lastRoom = world.chapter.roomId, owned = 0, relics = 0, phase = 0, bossOn = false, hits = 0, deaths = 0;
  marks.push({ step: 0, type: 'room', room: lastRoom });
  rooms.push(lastRoom);
  const step1 = sim.step.bind(sim);
  sim.step = (n = 1, each) => {
    for (let i = 0; i < n; i++) {
      let h = 0, pr = 0;
      for (const a of input.down) { const k = ACTIONS.indexOf(a); if (k < 0) unknown.add(a); else h |= 1 << k; }
      for (const a of input.justPressed) { const k = ACTIONS.indexOf(a); if (k < 0) unknown.add(a); else pr |= 1 << k; }
      const a = world.player.aim;
      rec.push([h, pr, a.x, a.y]);
      step1(1, each);
      hash = fnv(hash, world.player);
      if (rec.length % 100 === 0) samples.push([rec.length, +world.player.x.toFixed(3), +world.player.y.toFixed(3)]);
      const run = world.chapter, s = rec.length;
      if (run.roomId !== lastRoom) { lastRoom = run.roomId; rooms.push(lastRoom); marks.push({ step: s, type: 'room', room: lastRoom }); }
      if (run.owned.size !== owned) { const w = [...run.owned][run.owned.size - 1]; owned = run.owned.size; marks.push({ step: s, type: 'pickup', weapon: w, room: lastRoom }); }
      if (run.hits !== hits) { hits = run.hits; marks.push({ step: s, type: 'hit', room: lastRoom, hp: run.hp }); }
      if (run.deaths !== deaths) { deaths = run.deaths; marks.push({ step: s, type: 'death', room: lastRoom }); }
      if (run.relics.size !== relics) { relics = run.relics.size; marks.push({ step: s, type: 'relic', room: lastRoom }); }
      const B = run.boss;
      if (B && B.active && !bossOn) { bossOn = true; marks.push({ step: s, type: 'boss_start' }); }
      if (B && B.phase !== phase && bossOn) { phase = B.phase; marks.push({ step: s, type: 'boss_phase', phase }); }
      if (B && B.defeated && !marks.some(m => m.type === 'boss_defeated')) marks.push({ step: s, type: 'boss_defeated' });
    }
    return sim;
  };
  const bot = createBot(sim, demo ? { strict: false, allowDeath: true } : { strict: true });
  bot.wait(30);
  for (const id of ORDER) {
    const r = ROUTES[id] || SECRET_ROUTES[id] || SHORTCUT_ROUTES[id] || DEMO_ROUTES[id] || STYLE_ROUTES[id];
    bot.expectRoom(r.from || id, 900);
    r.run(bot);
  }
  if (demo) bot.expectRoom('r02', 600);
  else {
    bot.until(() => world.chapter.finished, 600, 'results screen');
    marks.push({ step: rec.length, type: 'results' });
  }
  bot.wait(tail);
  if (unknown.size) throw new Error(`unrecorded actions: ${[...unknown]}`);
  const f = world.chapter.finished || { time: world.chapter.time, deaths: world.chapter.deaths, hits: world.chapter.hits, relics: world.chapter.relics.size };
  return {
    mode, order, rec, rooms, marks, samples, hash: hash.toString(16), steps: rec.length,
    finished: { time: +f.time.toFixed(4), deaths: f.deaths, hits: f.hits, relics: f.relics },
  };
}

// Browser side (serialized into the page with page.evaluate): installs the replay. Returns a
// controller; each JUMP.step consumes the next recorded step. `onStep(i, world)` is called
// before step i's input is applied (i = 0 restarts the chapter from a fresh save).
export function installReplay({ rec, actions, mode, seed }) {
  const J = window.JUMP, input = J.input;
  let i = -1, cur = null;
  const makeRandom = s => {
    let a = s >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  // Gameplay (machine-gun spread, enemy phases, effects) draws from Math.random, and so does the
  // renderer, a display-rate-dependent number of times between steps. The simulation gets the
  // seeded stream the Node recording used, restored at the start of every step; between steps
  // (rendering) Math.random is a separate generator, so drawing frames never shifts gameplay.
  let simRandom = null;
  const drawRandom = makeRandom(12345);
  const endStep = input.endStep.bind(input);
  input.endStep = () => { endStep(); if (simRandom) Math.random = drawRandom; };
  const has = (mask, a) => { const k = actions.indexOf(a); return k >= 0 && (mask & (1 << k)) !== 0; };
  input.held = a => !!cur && has(cur[0], a);
  input.pressed = a => !!cur && has(cur[1], a);
  // padActive / padAim are prototype accessors (the stick); shadow them with the recorded aim so
  // applyAim copies the exact vector. Writes from the device code are ignored during the replay.
  let aim = { x: 1, y: 0 };
  Object.defineProperty(input, 'padActive', { configurable: true, get: () => true, set: () => {} });
  Object.defineProperty(input, 'padAim', { configurable: true, get: () => aim, set: () => {} });
  const ctl = { hash: 0, rooms: [], lastRoom: null, done: false, i: () => i };
  J.onStep = world => {
    i++;
    if (i === 0) {
      localStorage.removeItem('jump.trial.v1');
      J.setSwitchMode(mode, { save: false });
      Math.random = simRandom = makeRandom(seed);
      J.startChapter('new');
      ctl.lastRoom = world.chapter.roomId;
      ctl.rooms.push(ctl.lastRoom);
    } else {
      Math.random = simRandom;
      const p = world.player;
      for (const v of [p.x, p.y, p.vx, p.vy]) ctl.hash = Math.imul(ctl.hash ^ Math.round(v * 1000), 16777619) >>> 0;
      const r = world.chapter && world.chapter.roomId;
      if (r !== ctl.lastRoom) { ctl.rooms.push(r); ctl.lastRoom = r; }
    }
    if (i === rec.length) ctl.finalHash = ctl.hash.toString(16);
    if (i >= rec.length) { cur = null; ctl.done = true; return; }
    cur = rec[i];
    aim = { x: cur[2], y: cur[3] };
  };
  window.__replay = ctl;
  return true;
}
