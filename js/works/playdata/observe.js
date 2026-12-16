// The Unending Works: what the player does, for local analytics (./analytics.js). Called once a frame
// from main.js; it only reads the game (never changes it) and records:
//   session / hidden / visible   page opened (window size, from a file or the dev server), left, back
//   kill      an enemy died: room, kind, the weapon of the last hit, where (tiles)
//   ui / ui_close   map, loadout, rest, talk, scene... opened and for how long
//   pause / resume  the menu opened during a run, and for how long; menu: menu screens visited
//   setting   a setting changed (key, value)
//   device    aim moved between mouse and controller; pad: a controller was used
//   idle / active   no input for 30 s, and how long until the next
//   perf      average and worst frames a second over each minute
//   error     a script error (message only)
// plus heat (seconds per 2 x 2 tile cell of each room) and the game's own counters per room (shots
// per weapon, hits, pogos, deflects, weapon switches), added when the player leaves a room.
import { track, heatAdd, roomStatsAdd, flushAnalytics } from './analytics.js';
import { SETTINGS } from '../../core/settings.js';

const TILE = 16, IDLE_AFTER = 30;
const st = {
  started: false, room: null, statsAt: null, kills: new WeakSet(), ui: null, uiT: 0, paused: false, pauseT: 0,
  screen: null, settings: null, settingsT: 0, device: null, pad: false, lastInput: 0, idle: false,
  heatT: 0, frames: 0, worst: Infinity, secFrames: 0, secT: 0, perfT: 0, hiddenAt: 0, last: 0,
};

const now = () => performance.now() / 1000;
// Buttons held, or a stick pushed (not the triggers: some pads report them as axes resting at -1).
function padBusy(p) {
  if (!p) return false;
  if (p.buttons.length) return true;
  const l = p.layout || {}, sticks = [0, 1, l.rx ?? 2, l.ry ?? 3];
  return sticks.some(i => Math.abs(p.axes[i] || 0) > 0.3);
}
const roomOf = w => (w.works && w.works.roomId) || null;
function numbers(o) { // a plain copy of the numeric counters (nested one level: fired per weapon)
  const out = {};
  for (const [k, v] of Object.entries(o || {})) {
    if (typeof v === 'number') out[k] = v;
    else if (v && typeof v === 'object') out[k] = numbers(v);
  }
  return out;
}
function minus(a, b) { // a - b; counters that went down were reset: count a as it is
  const out = {};
  for (const [k, v] of Object.entries(a)) {
    if (typeof v === 'number') { const d = v - (typeof b[k] === 'number' ? b[k] : 0); out[k] = d < 0 ? v : d; }
    else out[k] = minus(v, b[k] && typeof b[k] === 'object' ? b[k] : {});
  }
  return out;
}
const nonzero = o => Object.values(o).some(v => (typeof v === 'number' ? v !== 0 : nonzero(v)));
function closeRoom(world) {
  if (!st.room || !st.statsAt) return;
  const cur = numbers(world.stats), d = minus(cur, st.statsAt);
  if (nonzero(d)) roomStatsAdd(st.room, d);
  st.statsAt = cur;
}

export function startObserving({ playtest = null, devServer = false } = {}) {
  if (st.started) return;
  st.started = true;
  st.lastInput = st.last = now();
  track('session', { w: innerWidth, h: innerHeight, file: location.protocol === 'file:', playtest, dev: devServer });
  addEventListener('error', e => track('error', { msg: String(e.message || e.error || 'error').slice(0, 200) }));
  addEventListener('unhandledrejection', e => track('error', { msg: String((e.reason && e.reason.message) || e.reason).slice(0, 200), promise: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { st.hiddenAt = now(); track('hidden', { room: st.room }); flushAnalytics(); }
    else if (st.hiddenAt) { track('visible', { away: Math.round(now() - st.hiddenAt) }); st.hiddenAt = 0; }
  });
  addEventListener('gamepadconnected', () => { if (!st.pad) { st.pad = true; track('pad', { connected: true }); } });
}
export function trackError(msg, room) { track('error', { msg: String(msg).slice(0, 200), room }); }

export function observe(world, input, menu) {
  if (!st.started) return;
  const t = now(), dt = Math.min(0.25, t - st.last);
  st.last = t;
  // frames a second
  st.frames++; st.secFrames++; st.secT += dt; st.perfT += dt;
  if (st.secT >= 1) { st.worst = Math.min(st.worst, st.secFrames / st.secT); st.secFrames = 0; st.secT = 0; }
  if (st.perfT >= 60) { track('perf', { fps: Math.round(st.frames / st.perfT), worst: Math.round(st.worst), room: st.room }); st.frames = 0; st.perfT = 0; st.worst = Infinity; }
  // input: idle, device
  const moved = input.mouseX !== st.mx || input.mouseY !== st.my;
  st.mx = input.mouseX; st.my = input.mouseY;
  if (input.down.size || moved || padBusy(input.pad)) {
    if (st.idle) track('active', { idle: Math.round(t - st.lastInput), room: st.room });
    st.idle = false; st.lastInput = t;
  } else if (!st.idle && t - st.lastInput > IDLE_AFTER && !document.hidden) { st.idle = true; track('idle', { room: st.room, menu: !!menu.open }); }
  if (input.aimDevice !== st.device) { if (st.device) track('device', { to: input.aimDevice, room: st.room }); st.device = input.aimDevice; }
  // settings
  if ((st.settingsT -= dt) <= 0) {
    st.settingsT = 1;
    if (st.settings) for (const [k, v] of Object.entries(SETTINGS)) if (st.settings[k] !== v) track('setting', { key: k, value: v });
    st.settings = { ...SETTINGS };
  }
  // menu: pause during a run, screens visited
  const run = world.works, inRun = !!(run && run.roomId) && !menu.home;
  if (menu.open && inRun && !st.paused) { st.paused = true; st.pauseT = t; track('pause', { room: st.room }); }
  else if ((!menu.open || !inRun) && st.paused) { st.paused = false; track('resume', { dur: +(t - st.pauseT).toFixed(1), room: st.room }); }
  const screen = menu.open ? menu.screen : null;
  if (screen !== st.screen) { if (screen) track('menu', { screen, home: !!menu.home }); st.screen = screen; }
  if (!run) { if (st.room) { closeRoom(world); st.room = null; } return; }
  // room changes: the game's counters for the room just left
  const room = roomOf(world);
  if (room !== st.room) { closeRoom(world); st.room = room; st.statsAt = numbers(world.stats); st.heatT = 0; }
  // windows inside the run (map, loadout, rest, talk, scene)
  const kind = run.ui ? run.ui.kind : null;
  if (kind !== st.ui) {
    if (st.ui) track('ui_close', { kind: st.ui, dur: +(t - st.uiT).toFixed(1), room });
    if (kind) track('ui', { kind, id: run.ui.id || run.ui.npc || undefined, room });
    st.ui = kind; st.uiT = t;
  }
  if (!room || menu.open || run.ui || run.fade) return;
  // kills
  for (const e of world.enemies || []) {
    // A foe seen alive again (a respawned carrier is the same object) re-arms its kill
    // count, so every death transition is recorded once, not every object once.
    if (!e.dead) { st.kills.delete(e); continue; }
    if (st.kills.has(e)) continue;
    st.kills.add(e);
    track('kill', { room, kind: e.kind, by: e.lastHitBy || null, x: Math.round((e.x + e.w / 2) / TILE), y: Math.round((e.y + e.h) / TILE), boss: !!(run.boss && run.boss.st && run.boss.st.active) });
  }
  // heat: where the player is, once a second of play
  if ((st.heatT += dt) >= 1 && world.player) {
    const p = world.player;
    heatAdd(room, `${Math.floor((p.x + p.w / 2) / (TILE * 2))},${Math.floor((p.y + p.h / 2) / (TILE * 2))}`, +st.heatT.toFixed(2));
    st.heatT = 0;
  }
}
// On leaving the page or exporting: the open room's counters so far.
export function settleObserver(world) { if (st.room) closeRoom(world); }
