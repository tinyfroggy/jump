import { STEP, MOVE, CAMERA, CAMERA_MODES, HUD, HUD_MODES } from './config.js';
import { bakeArt } from './core/art.js';
import { Input, rebind as rebindInput, ACTION_LABELS } from './core/input.js';
import { loadSettings, controlsChanged, SETTINGS } from './core/settings.js';
import { setMusicScene } from './core/music.js';
import { installWorksAudio } from './works/audio/index.js';
import { zoneOf } from './env/zones.js';
import { levelId } from './env/env.js';
import { fireWeapon, switchWeapon, SWITCH_MODES, setSwitchMode, switchMode } from './weapons/arsenal.js';
import { Screen } from './render/screen.js';
import { render } from './render/renderer.js';
import { createMenu, openMenu, openTitle, updateMenu, menuLabels } from './ui/menu.js';
import * as TUNING from './tuning.js';
import { startChapter, chapterRetry, hasSave, saveSummary, devEnterRoom, chapterRoomList } from './chapter/chapter.js';
import { exportJson, events } from './chapter/analytics.js';
import { exportJson as worksExportJson, events as worksEvents, flushAnalytics as worksFlush } from './works/playdata/analytics.js';
import { startObserving, observe, settleObserver, trackError } from './works/playdata/observe.js';
import { fmtTime } from './chapter/render.js';
import { startWorks, persistWorks, worksMaps, hasSave as worksHasSave, hasUnsupportedSave as worksHasUnsupportedSave, hasCorruptSave as worksHasCorruptSave, hasUnreadableSave as worksHasUnreadableSave, saveSummary as worksSaveSummary, devEnterRoom as worksEnterRoom, openUi as worksOpenUi, MODE as WORKS_MODE, WORKS_ROOMS, GUN_IDS } from './works/run.js';
import { warmHeroOnTitle, warmHeroSheetsSync } from './works/run/run-warm.js';
import './works/view/ui.js'; // The Unending Works: keyboard / mouse / controller input for its screens
import { installBestiary } from './works/world/bestiary.js';
import { installShowMeArena, showMeRoster, SHOWME_PAGE } from './works/world/showme.js';
import { installFoeLab } from './works/world/foe-lab.js';
import { setDirection, DIRECTIONS } from './env/direction.js';
import { ENV_OPTS, clearEnvCache, sceneStats } from './env/env.js';
import { clearKitCache } from './env/kit.js';
import { SCENE_OPTS } from './env/scene.js';
import { HOME_OPTS } from './ui/home-scene.js';
import { sset } from './core/storage.js';
import { LEVELS, DONE_KEY, storageGet, createWorld, loadLevel, respawn, applyAim, setCameraMode, stepGame, stations, goToStation, refillAll, resetTargets, clearTransientInput, toast, HUD_NAMES, CAMERA_NAMES, SWITCH_NAMES } from './game.js';

const MAX_FRAME = 0.1;

// Approved tuning, captured before any URL override (Developer tools > Restore tuning defaults).
const TUNING_DEFAULTS = {
  camera: CAMERA.mode, hud: HUD.mode, cooldown: TUNING.ARSENAL.cooldownMode,
  momentum: TUNING.SWORD.momentumMode, mg: TUNING.MACHINEGUN.airMode,
};

bakeArt();
loadSettings(); // M4 player settings (presentation, audio, controls); invalid values -> defaults
const screen = new Screen(document.getElementById('screen'));
const input = new Input(screen.canvas);
const menu = createMenu();
menu.root = 'works'; // the whole game's title: The Unending Works (js/ui/menu.js WORKS_TITLE_ITEMS)
const world = createWorld();
// MV-04: The Unending Works (and its title) play through their own audio engine; read-only.
const worksAudio = installWorksAudio({ world, menu });
const params = new URLSearchParams(location.search);
// Fullscreen. Browsers allow it only right after a click or a key press (not a controller button,
// not Escape), so when it is refused the next click or key enters it. In fullscreen, Escape is kept
// for the game (Chrome / Edge keyboard lock: hold Escape to leave fullscreen), so closing the menu
// with Escape no longer drops out of fullscreen. Firefox always leaves fullscreen on Escape.
let fsArmed = false;
function lockEscape() {
  try { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {}); } catch { /* not supported */ }
}
function armFullscreen() {
  if (fsArmed) return;
  fsArmed = true;
  const enter = e => {
    if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'F11')) return;
    removeEventListener('keydown', enter, true);
    removeEventListener('pointerdown', enter, true);
    fsArmed = false;
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().then(lockEscape, () => {});
  };
  addEventListener('keydown', enter, true);
  addEventListener('pointerdown', enter, true);
}
function goFullscreen() {
  const el = document.documentElement;
  if (!el.requestFullscreen) { toast(world, 'Fullscreen is not available here'); return; }
  if (document.fullscreenElement) return;
  el.requestFullscreen().then(lockEscape, () => {
    armFullscreen();
    toast(world, 'Press any key or click to go fullscreen');
  });
}
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) lockEscape(); });
// Start in fullscreen (Video setting, on by default): the first click or key press enters it, once
// per page load. Not in the editors' play-test tab or under automation.
if (SETTINGS.autoFullscreen && !params.has('playtest') && !navigator.webdriver && document.documentElement.requestFullscreen) armFullscreen();
let autoFsWas = SETTINGS.autoFullscreen;
if (params.has('debug')) world.debug.on = true;
// Developer comparison overrides (same as the debug-overlay keys). They apply to this page load
// only and never change saved settings; without them the approved defaults (config DEFAULTS)
// and the player's saved settings apply.
if (TUNING.MG_AIR_MODES.includes(params.get('mg'))) TUNING.MACHINEGUN.airMode = params.get('mg');
if (CAMERA_MODES.includes(params.get('cam'))) setCameraMode(world, params.get('cam'));
if (HUD_MODES.includes(params.get('hud'))) HUD.mode = params.get('hud');
if (['release', 'empty'].includes(params.get('mgseq'))) TUNING.ARSENAL.sequenceMg = params.get('mgseq');
// ?artdir=A|B|C: M4 art-direction comparison (presentation only, never saved).
if (Object.hasOwn(DIRECTIONS, params.get('artdir'))) setDirection(params.get('artdir'));
// ?scene=<variant>: M4.1 scene-treatment comparison (presentation only, never saved).
if (/^[a-z0-9_-]{1,24}$/.test(params.get('scene') || '')) SCENE_OPTS.variant = params.get('scene');
// ?home=<variant>: M4.1 title hero-scene comparison (presentation only, never saved).
if (/^[a-z0-9_-]{1,24}$/.test(params.get('home') || '')) HOME_OPTS.variant = params.get('home');

function startingLevel() {
  const asked = params.get('level');
  if (Object.hasOwn(LEVELS, asked)) return asked;
  return storageGet(DONE_KEY) ? 'test' : 'tutorial';
}

// Local-only analytics export: a JSON file the player saves. Nothing is sent anywhere.
function exportAnalytics(json = exportJson(), name = 'first-trial-analytics.json') {
  try {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(world, `Play data saved as ${name}`);
  } catch {
    toast(world, 'Export failed in this browser');
  }
}

const PLAYTEST = params.has('playtest') ? params.get('playtest') : null;
let devServerUp = false;
if (/^https?:$/.test(location.protocol) && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname)) {
  fetch('/__dev/ping', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    devServerUp = !!(j && j.ok);
    if (devServerUp) { sendPlayData(); setInterval(sendPlayData, 60000); }
  }).catch(() => {});
}
// Play data (js/works/playdata/analytics.js, js/works/playdata/observe.js) stays in this browser. With the dev server
// (START-EDITOR.bat) it is also copied every minute and on leaving the page into the work folder
// (JUMP_WORK/play-data/game.json), so a tester can send the whole folder at once.
function sendPlayData() {
  if (!devServerUp) return;
  try {
    settleObserver(world);
    worksFlush();
    const body = JSON.stringify({ kind: 'game', data: JSON.parse(worksExportJson()) });
    // keepalive (survives closing the tab) only takes small bodies; the minute copy covers the rest.
    fetch('/__dev/analytics', { method: 'POST', keepalive: body.length < 60000, headers: { 'content-type': 'application/json' }, body }).catch(() => {});
  } catch { /* nothing to send */ }
}
// Hiding or closing the tab must not lose Works progress that only lives in memory between
// saves (hits, elapsed time, a just-made ending choice): persist the run on hide/pagehide.
// pagehide is delivered to the window (a document listener never fires, B7-2), while
// visibilitychange belongs on the document. A dev (play-test) run persists nothing.
document.addEventListener('visibilitychange', () => { if (document.hidden) { persistWorks(world); sendPlayData(); } });
window.addEventListener('pagehide', () => { persistWorks(world); });
function backToEditor() {
  const to = `editor/#rooms/room=${encodeURIComponent(PLAYTEST || 'A1')}`; // the Studio, on that room
  if (window.opener && !window.opener.closed) { try { window.opener.focus(); } catch { /* other origin */ } window.close(); }
  setTimeout(() => { location.href = to; }, 150); // when the tab cannot close itself
}
const EMBED = params.get('embed') === '1'; // editor/rooms/play-inside.js: the play-test runs in a panel inside the Room editor
if (PLAYTEST !== null) {
  // Play-test: a visible way out (the pause menu has it too).
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:8px;right:8px;z-index:10;display:flex;gap:8px;align-items:center;font:12px ui-monospace,monospace;color:#ddd5c4;opacity:.85';
  const tip = document.createElement('span');
  tip.textContent = EMBED ? 'PLAY-TEST · Esc Esc: back to editing' : 'PLAY-TEST · Esc / Start: menu';
  tip.style.cssText = 'background:#000a;padding:4px 8px;border-radius:4px';
  const btn = document.createElement('button');
  btn.textContent = '✕ Back to the editor';
  btn.style.cssText = 'font:inherit;cursor:pointer;color:#f2c46d;background:#16131ee6;border:1px solid #7a5e28;border-radius:4px;padding:4px 10px';
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.addEventListener('click', e => {
    e.stopPropagation();
    // Embedded in the editor panel: ask the editor to close the panel (navigating this frame
    // to the editor page would nest the whole editor inside itself).
    if (EMBED && window.parent !== window) window.parent.postMessage({ jump: 'back-to-editing' }, location.origin);
    else backToEditor();
  });
  bar.append(tip, btn);
  document.body.append(bar);
}

// Behind the opaque title screen a level must exist; the sandbox room is used (never the chapter).
// The title also warms the hero sheets in small timer slices (R-ANIM-10) so New Game/Continue
// starts with run/jump/slash ready; the action handlers below finish any remaining bake before
// play if the player enters immediately.
function openWorksTitle() {
  openTitle(menu);
  warmHeroOnTitle();
}
function toTitle() {
  if (world.chapter || world.works || !world.level) loadLevel(world, 'test');
  openWorksTitle();
}

const menuActions = {
  restart: () => respawn(world),
  tutorial: () => { leaveTraining(); loadLevel(world, 'tutorial'); },
  test: () => loadLevel(world, 'test'),
  // Show me: a 1v1 test arena for any foe, mini boss or boss (js/works/world/showme.js). A dev run:
  // every gun and the Hook, never saved, and the arena room exists only for this session.
  showMe: target => {
    leaveTraining();
    const room = installShowMeArena(target);
    warmHeroSheetsSync();
    startWorks(world, 'new', { skipScene: true, dev: true });
    world.works.showMe = target;
    worksEnterRoom(world, room, null, { guns: [...GUN_IDS], hook: true });
  },
  trialNew: () => { leaveTraining(); startChapter(world, 'new'); },
  trialContinue: () => { leaveTraining(); startChapter(world, 'continue'); },
  trialRetry: () => chapterRetry(world),
  trialRestart: () => startChapter(world, 'new'),
  trialSaved: () => hasSave(),
  trialPlayed: () => events().length > 0,
  trialSummary: () => {
    const s = saveSummary();
    if (!s || s.complete) return s && s.complete ? 'Trial passed. Begin again any time.' : null;
    return `Saved: ${s.room} · ${fmtTime(s.time)} · ${s.owned} weapons · ${s.relics} relics`;
  },
  exportAnalytics: () => exportAnalytics(),
  worksPlayed: () => worksEvents().length > 0,
  // The developer editors (editor/): on the title only when the dev server answers; a play-test
  // started from the Room editor can go back to it (closing its tab when the editor opened it).
  devServer: () => devServerUp,
  editor: () => { location.href = 'editor/'; },
  playtest: () => PLAYTEST !== null,
  editorBack: () => backToEditor(),
  worksExport: () => { settleObserver(world); worksFlush(); exportAnalytics(worksExportJson(), 'unending-works-analytics.json'); },
  // The Unending Works (js/works/run.js). New Game asks first when a save exists (js/ui/menu.js).
  worksSaved: () => worksHasSave(),
  worksUnsupported: () => worksHasUnsupportedSave(),
  worksCorrupt: () => worksHasCorruptSave(),
  worksUnreadable: () => worksHasUnreadableSave(),
  worksMapUnsupported: id => worksHasUnsupportedSave(id),
  worksMapCorrupt: id => worksHasCorruptSave(id),
  worksMapUnreadable: id => worksHasUnreadableSave(id),
  worksInfo: () => worksSaveSummary(),
  worksContinue: () => { leaveTraining(); warmHeroSheetsSync(); startWorks(world, 'continue'); },
  worksNew: () => { leaveTraining(); warmHeroSheetsSync(); startWorks(world, 'new'); },
  // Your maps: the editors' separate maps, each with its own save (js/works/run.js).
  worksMaps: () => worksMaps(),
  mapPlay: (map, mode = 'continue') => { leaveTraining(); warmHeroSheetsSync(); startWorks(world, mode, { map }); },
  worksMap: () => { if (world.works && !world.works.ui) worksOpenUi(world, { kind: 'map' }); },
  worksRetry: () => { if (world.works && !world.works.fade) WORKS_MODE.retry(world); },
  // Return to title: the Works and the chapter save and leave; the sandbox stands behind the title.
  title: () => { if (world.chapter || world.works) loadLevel(world, 'test'); },
  help: () => { world.showHelp = !world.showHelp; },
  // Player setting (menu): saved.
  setSwitchMode: m => setSwitchMode(world, m),
  stationList: () => stations(world),
  goToStation: i => goToStation(world, i),
  // M4: title save preview, settings and the Training Room's developer tools.
  trialInfo: () => saveSummary(),
  switchLabel: () => SWITCH_NAMES[switchMode(world)],
  resetGameplay: () => setSwitchMode(world, 'assisted'),
  isFullscreen: () => !!document.fullscreenElement,
  fullscreen: () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else goFullscreen();
    } catch { toast(world, 'Fullscreen is not available here'); }
  },
  rebind: (action, device, slot, code) => {
    const res = rebindInput(action, device, slot, code);
    if (res.ok) res.saved = controlsChanged(); // B5-2 sibling: the menu must not claim "Saved" when the write was refused
    if (res.swappedWith) res.swappedWithLabel = ACTION_LABELS[res.swappedWith];
    return res;
  },
  deadzone: () => input.stick.cfg.deadzone,
  setDeadzone: dir => {
    const c = input.stick.cfg;
    input.setStickCfg({ ...c, deadzone: Math.max(0.05, Math.min(0.6, +(c.deadzone + dir * 0.01).toFixed(2))) });
  },
  resetStick: () => input.resetStickCfg(),
  // Developer tools: Training Room only (the pause menu shows them there). Session-only: nothing
  // here is saved, and none of it can reach a chapter run (no checkpoint, ownership or analytics).
  dev: {
    refill: () => { refillAll(world); toast(world, 'Ammo, dash and cooldowns refilled'); },
    resetTargets: () => { resetTargets(world); toast(world, 'Targets and hit counters reset'); },
    turrets: () => { world.turretsOn = !world.turretsOn; if (!world.turretsOn) world.hostiles = []; },
    hitboxes: () => {
      if (world.debug.on && world.debug.hitboxes) world.debug.hitboxes = false;
      else { world.debug.on = true; world.debug.hitboxes = true; }
    },
    page: pg => {
      if (world.debug.on && world.debug.page === pg) world.debug.on = false;
      else { world.debug.on = true; world.debug.page = pg; }
    },
    cameraLabel: () => `${CAMERA.mode}: ${CAMERA_NAMES[CAMERA.mode]}`,
    camera: dir => setCameraMode(world, CAMERA_MODES[(CAMERA_MODES.indexOf(CAMERA.mode) + dir + CAMERA_MODES.length) % CAMERA_MODES.length]),
    hudLabel: () => `${HUD.mode}: ${HUD_NAMES[HUD.mode]}`,
    hud: dir => { HUD.mode = HUD_MODES[(HUD_MODES.indexOf(HUD.mode) + dir + HUD_MODES.length) % HUD_MODES.length]; },
    cooldownLabel: () => TUNING.ARSENAL.cooldownMode.toUpperCase(),
    cooldown: () => { TUNING.ARSENAL.cooldownMode = TUNING.ARSENAL.cooldownMode === 'shared' ? 'independent' : 'shared'; refillAll(world); },
    momentumLabel: () => TUNING.SWORD.momentumMode.toUpperCase(),
    momentum: () => { TUNING.SWORD.momentumMode = TUNING.SWORD.momentumMode === 'aware' ? 'fixed' : 'aware'; },
    mgLabel: () => TUNING.MACHINEGUN.airMode.toUpperCase(),
    mg: () => {
      const m = TUNING.MG_AIR_MODES, i = m.indexOf(TUNING.MACHINEGUN.airMode);
      TUNING.MACHINEGUN.airMode = m[(i + 1) % m.length];
    },
    resetTuning: () => {
      restoreTuning();
      toast(world, 'Approved tuning restored');
    },
  },
};
// Developer tools change tuning for this Training Room session only: leaving it for the chapter
// or the tutorial puts the approved tuning back (nothing is ever saved).
let devTouched = false;
function restoreTuning() {
  devTouched = false;
  setCameraMode(world, TUNING_DEFAULTS.camera);
  HUD.mode = TUNING_DEFAULTS.hud;
  TUNING.ARSENAL.cooldownMode = TUNING_DEFAULTS.cooldown;
  TUNING.SWORD.momentumMode = TUNING_DEFAULTS.momentum;
  TUNING.MACHINEGUN.airMode = TUNING_DEFAULTS.mg;
}
function leaveTraining() {
  if (devTouched) restoreTuning();
}
for (const k of ['camera', 'hud', 'cooldown', 'momentum', 'mg']) {
  const fn = menuActions.dev[k];
  menuActions.dev[k] = (...a) => { devTouched = true; return fn(...a); };
}
menu.actions = menuActions;

// One aim source per sample: the stick's last direction while the pad owns aim (kept at
// neutral), otherwise the mouse. Sword, weapons and the reticle all read player.aim.
function updateAim() {
  // Resolved through the simulation camera of this step (as in M1), so aim never depends on when
  // the last frame was drawn: identical trajectories at every frame rate. The drawn view is this
  // camera rounded to whole pixels, so the reticle sits within half a pixel of the aim point.
  applyAim(world, input, (x, y) => screen.toWorld(x, y, world.cam));
}

// Controller diagnostics page keys (debug overlay open, pad page shown).
function padPageKeys() {
  if (!world.debug.on) return;
  if (input.pressed('devPadPage')) world.debug.page = world.debug.page === 'pad' ? 'main' : 'pad';
  if (world.debug.page !== 'pad') return;
  const c = input.stick.cfg;
  const set = (patch, msg) => { input.setStickCfg({ ...c, ...patch }); toast(world, msg); };
  if (input.pressed('devPadDeadDown')) set({ deadzone: Math.max(0.02, +(c.deadzone - 0.01).toFixed(2)) }, 'Stick deadzone -');
  if (input.pressed('devPadDeadUp')) set({ deadzone: Math.min(0.6, +(c.deadzone + 0.01).toFixed(2)) }, 'Stick deadzone +');
  if (input.pressed('devPadHyst')) set({ hysteresis: c.hysteresis ? 0 : 0.03 }, `Hysteresis ${c.hysteresis ? 'OFF' : 'ON'}`);
  if (input.pressed('devPadLayout')) input.layoutOverride = (input.layoutOverride + 1) % 4;
  if (input.pressed('devPadLegacy')) input.toggleLegacy();
  if (input.pressed('devPadReset')) { input.resetStickCfg(); toast(world, 'Stick settings reset to defaults'); }
}

function stepMenu() {
  const wasOpen = menu.open;
  if (menu.open) updateMenu(menu, input, world, menuActions);
  else openMenu(menu);
  // Presses made while paused must not leak into the game (buffered sword / jump, latched presses).
  if (wasOpen !== menu.open || !menu.open) clearTransientInput(world);
  input.takeWheel();
}

function step(dt) {
  screen.sync(); // B6-1: a DPR change with no resize event must be picked up before aim/menu steps use the layout
  input.poll();
  // Dev/capture hook: lets an external driver (tools/capture) script input step by step.
  if (window.JUMP && window.JUMP.onStep) window.JUMP.onStep(world, input);
  const run = world.chapter;
  // 1v1 result screen actions: Play again (instant rematch) or back to the 1v1 picture grid.
  if (world.works && world.works.showMeAction && !menu.open) {
    const act = world.works.showMeAction, target = world.works.showMe;
    world.works.showMeAction = null;
    if (act === 'again' && target) {
      menuActions.showMe(target);
    } else {
      loadLevel(world, 'test');
      openWorksTitle();
      menu.screen = 'showme';
      if (target) {
        const idx = showMeRoster().findIndex(r => r.key === target.key);
        if (idx >= 0) {
          menu.cursor = idx;
          menu.top = Math.floor(idx / SHOWME_PAGE) * SHOWME_PAGE;
        }
      }
    }
    clearTransientInput(world);
  } else
  // A separate map's results screen (its Goal tile): Enter returns to the title.
  if (world.works && world.works.toTitle && !menu.open) {
    loadLevel(world, 'test');
    openWorksTitle();
    clearTransientInput(world);
  } else
  // Results screen: confirm returns to the title (the run is saved as complete).
  if (run && run.finished && !menu.open) {
    if (run.finished.t > 1.2 && (input.pressed('confirm') || input.pressed('click'))) {
      loadLevel(world, 'test');
      openWorksTitle();
      clearTransientInput(world);
    } else stepGame(world, input, dt);
  } else if (menu.open || (input.pressed('menu') && !(world.works && world.works.ui))) stepMenu(); // an open Works screen takes Esc / Start itself (close)
  else {
    padPageKeys();
    updateAim();
    stepGame(world, input, dt);
  }
  worksAudio.step(); // audio observes the finished step (never writes the world)
  input.endStep();
}

// Startup: the title screen (The First Trial / Tutorial / Sandbox), unless a URL asks for a
// level (?level=tutorial|test, developer and capture tooling) or the chapter
// (?trial=new|continue, optional &room=<id> developer room select, flagged 'dev' in analytics).
if (params.has('level') && Object.hasOwn(LEVELS, params.get('level'))) loadLevel(world, startingLevel());
else if (['new', 'continue'].includes(params.get('trial'))) {
  loadLevel(world, 'test');
  startChapter(world, params.get('trial'));
  const room = params.get('room');
  if (room && chapterRoomList().some(r => r.id === room)) devEnterRoom(world, room);
} else if (['new', 'continue'].includes(params.get('works'))) {
  // Developer / capture: straight into The Unending Works (&room=<id> enters a room as a dev run,
  // which never touches the player's save).
  loadLevel(world, 'test');
  startWorks(world, params.get('works'), { skipScene: params.has('noscene'), dev: params.has('room'), map: params.get('map') || undefined });
  warmHeroSheetsSync(); // R-ANIM-10: hero run/jump/slash ready before the first live input
  const room = params.get('room');
  if (room && Object.hasOwn(WORKS_ROOMS, room)) worksEnterRoom(world, room);
} else if (params.has('bestiary')) {
  // The Bestiary (js/works/world/bestiary.js): every foe in a pen of its own, to test them. A dev run:
  // never saved, every gun and the Hook.
  const room = installBestiary();
  loadLevel(world, 'test');
  startWorks(world, 'new', { skipScene: true, dev: true });
  warmHeroSheetsSync();
  worksEnterRoom(world, room, null, { guns: [...GUN_IDS], hook: true });
} else if (params.has('foelab')) {
  // The Foe Lab (js/works/world/foe-lab.js): the smarter Salvager, Tracker and Hanged. A dev run:
  // never saved, every gun and the Hook.
  const room = installFoeLab();
  loadLevel(world, 'test');
  startWorks(world, 'new', { skipScene: true, dev: true });
  warmHeroSheetsSync();
  worksEnterRoom(world, room, null, { guns: [...GUN_IDS], hook: true });
} else if (params.has('playtest')) {
  // The editors' play-test (editor/): ?playtest=<room>[&from=<neighbour>][&grant=none]. A dev run:
  // never saved, and it never clears the player's save. By default every gun and the Hook.
  loadLevel(world, 'test');
  startWorks(world, 'new', { skipScene: true, dev: true });
  warmHeroSheetsSync();
  const room = params.get('playtest'), from = params.get('from');
  const grant = params.get('grant') === 'none' ? null : { guns: [...GUN_IDS], hook: true };
  worksEnterRoom(world, Object.hasOwn(WORKS_ROOMS, room) ? room : 'A1', Object.hasOwn(WORKS_ROOMS, from) ? from : null, grant);
} else toTitle();
// ?switch=manual|assisted|sequence: session override, the saved preference is untouched.
if (SWITCH_MODES.includes(params.get('switch'))) setSwitchMode(world, params.get('switch'), { save: false });

let last = performance.now(), acc = 0, frameErrors = 0;
// MV-04 safety: the next frame is asked for first, and an error in one frame is logged (console and
// localStorage 'jump-mv:lastError') instead of stopping the loop for good. The Works audio fades to
// silence by itself when its frame() is not reached (engine.js watchdog).
let playingPosted = false;
function frame(now) {
  requestAnimationFrame(frame);
  try {
    frameBody(now);
    // V2-beginner-1/9: tell the editor the game really rendered its first frame. Until now
    // the in-editor play-test hid its loading text on frame load and showed a black canvas
    // while a wide room was still booting, and the checklist ticked "Play it" for a game
    // that had shown nothing. Posted to the embedding parent, or to the opener for a tab.
    if (!playingPosted && PLAYTEST !== null) {
      playingPosted = true;
      try {
        if (EMBED && window.parent !== window) window.parent.postMessage({ jump: 'playing', room: PLAYTEST }, location.origin);
        else if (window.opener && !window.opener.closed) window.opener.postMessage({ jump: 'playing', room: PLAYTEST }, location.origin);
      } catch { /* no editor listening: harmless */ }
    }
  } catch (err) {
    frameErrors++;
    acc = 0; // no catch-up burst after a failing frame
    if (frameErrors > 3 && frameErrors % 600) return;
    console.error('frame error', frameErrors, err);
    try { trackError(err && err.message, world.works && world.works.roomId); } catch { /* storage off */ }
    try {
      const at = world.works && world.works.roomId;
      sset('lastError', JSON.stringify({ at, n: frameErrors, when: new Date().toISOString(), msg: String(err && err.message), stack: String(err && err.stack).slice(0, 2000) }));
    } catch { /* storage off */ }
  }
}
function frameBody(now) {
  acc += Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  // Manual mode (capture tooling): the driver advances the simulation itself via JUMP.advance.
  if (window.JUMP && window.JUMP.manual) acc = 0;
  let steps = 0;
  while (acc >= STEP) {
    step(STEP);
    acc -= STEP;
    steps++;
  }
  // Above 120 Hz some frames run no simulation step. Still sample the pad and refresh the
  // aim so the reticle and held weapon show the newest stick direction every frame.
  if (!steps && !menu.open && !(window.JUMP && window.JUMP.manual) && !input.stick.cfg.legacy) {
    input.poll();
    updateAim();
  }
  // Turning on "Start in fullscreen" in the menu also enters fullscreen now.
  if (SETTINGS.autoFullscreen !== autoFsWas) { autoFsWas = SETTINGS.autoFullscreen; if (autoFsWas && !navigator.webdriver) goFullscreen(); }
  screen.canvas.style.cursor = menu.open || (world.works && world.works.ui) ? 'default' : 'none';
  // Music follows what is on screen (presentation only).
  if (worksAudio.frame()) setMusicScene('silent'); // the Works engine owns music here
  else if (menu.open && menu.home) setMusicScene('title');
  else setMusicScene('zone', zoneOf(levelId(world.level)), menu.open);
  observe(world, input, menu);
  render(screen, world, input, menu);
}
startObserving({ playtest: PLAYTEST, devServer: /^https?:$/.test(location.protocol) });
requestAnimationFrame(frame);

window.JUMP = {
  world,
  input,
  menu,
  audio: worksAudio, // MV-04 Works audio (tooling: engine stats, loaded buffers)
  step,
  loadLevel: id => loadLevel(world, id),
  startChapter: mode => startChapter(world, mode),
  // The Unending Works tooling: start (mode 'new' | 'continue', opts { dev, skipScene }), enter a
  // room as a dev run (key: the neighbour to arrive from; grant: { guns, hook, flags }).
  works: {
    start: (mode = 'new', opts = {}) => { menu.open = false; menu.home = false; warmHeroSheetsSync(); return startWorks(world, mode, opts); },
    enter: (id, key = null, grant = null) => worksEnterRoom(world, id, key, grant),
    openUi: ui => worksOpenUi(world, ui),
    run: () => world.works,
  },
  enterRoom: id => devEnterRoom(world, id),
  respawn: () => respawn(world),
  MOVE,
  tuning: TUNING,
  stations: () => stations(world),
  goToStation: i => goToStation(world, i),
  setCameraMode: m => setCameraMode(world, m),
  setSwitchMode: (m, opts) => setSwitchMode(world, m, opts),
  hud: HUD,
  refill: () => refillAll(world),
  fire: () => fireWeapon(world, { held: false }),
  switchWeapon: i => switchWeapon(world, i),
  screen,
  // M4 presentation tooling: art direction and environment options (presentation only).
  env: {
    opts: ENV_OPTS,
    sceneStats, // M4.1 scene prefetch counters (worker hits vs synchronous bakes)
    setDirection(id) {
      setDirection(id);
      clearKitCache();
      clearEnvCache();
      if (world.level) world.level.bake();
    },
    setScene(v) {
      SCENE_OPTS.variant = v || null;
      clearEnvCache();
      if (world.level) world.level.bake();
    },
    refresh() {
      clearKitCache();
      clearEnvCache();
      if (world.level) world.level.bake();
    },
  },
  menuLabels: () => menuLabels(menu, world),
  // Evidence tooling: open an M4 menu screen directly (title context, nothing else changes).
  m4: {
    scenes: () => ['settings', 'video', 'audio', 'gameplay', 'controls', 'access', 'credits'],
    scene(id) {
      openWorksTitle();
      Object.assign(menu, { screen: 'opts', page: id, cursor: 0, stack: id === 'settings' ? [] : [{ page: 'settings', cursor: 0 }], rootAction: id === 'credits' ? 'credits' : 'settings', hits: [] });
    },
  },
  // Redraw the current state without stepping the simulation.
  renderView() { render(screen, world, input, menu); },
  // Capture tooling: run n fixed steps and redraw, independent of the display's frame rate.
  advance(n = 1) {
    for (let i = 0; i < n; i++) step(STEP);
    render(screen, world, input, menu);
  },
};
