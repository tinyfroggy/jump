// Player settings (M4): one validated, versioned record in localStorage ('jump.settings.v1').
// Older settings stay where they were and keep working: the weapon-switching mode
// ('jump.switchMode'), the loadout order ('jump.loadout') and the stick tuning ('jump.stick') are
// still owned by their modules; this record holds everything new. A missing, corrupt or partly
// invalid record falls back to defaults field by field, never failing startup.
import { sget, sgetJson, sgetJsonState, sset, ssetJson, storageToken } from './storage.js';
import { FX } from './fx.js';
import { setVolumes } from './audio.js';
import { ENV_OPTS } from '../env/env.js';
import { applyBindings, exportBindings, resetBindings } from './input.js';

export const SETTINGS_KEY = 'jump.settings.v1';

// type: 'choice' (values) | 'level' (0..10) | 'bool'
export const SCHEMA = {
  // Video
  parallax: { type: 'choice', values: ['full', 'reduced', 'off'], def: 'full' },
  detail: { type: 'choice', values: ['high', 'low'], def: 'high' },
  vignette: { type: 'bool', def: true },
  fpsCounter: { type: 'bool', def: false },
  // fill: the picture fills the window (sharp scaling); pixel: whole-pixel scaling only (may leave borders).
  scaling: { type: 'choice', values: ['fill', 'pixel'], def: 'fill' },
  // Enter browser fullscreen on the first click or key press (browsers need a gesture; a controller
  // button does not count).
  autoFullscreen: { type: 'bool', def: true },
  // Audio
  master: { type: 'level', def: 8 },
  music: { type: 'level', def: 6 },
  sfx: { type: 'level', def: 10 },
  ambient: { type: 'level', def: 7 },
  mute: { type: 'bool', def: false },
  // Accessibility
  reduceMotion: { type: 'bool', def: false },
  reduceFlashes: { type: 'bool', def: false },
  shake: { type: 'level', def: 10 },
  particles: { type: 'choice', values: ['full', 'reduced', 'off'], def: 'full' },
  highContrast: { type: 'bool', def: false },
  largeText: { type: 'bool', def: false },
};

export const SETTINGS = Object.fromEntries(Object.entries(SCHEMA).map(([k, d]) => [k, d.def]));
let controls = {}; // saved key / button remaps (js/core/input.js exportBindings form)

function valid(key, v) {
  // Own-property only (S5-6): '__proto__'/'constructor'/'toString' name inherited values.
  const d = Object.hasOwn(SCHEMA, key) ? SCHEMA[key] : null;
  if (!d) return false;
  if (d.type === 'bool') return typeof v === 'boolean';
  if (d.type === 'level') return Number.isInteger(v) && v >= 0 && v <= 10;
  return d.values.includes(v);
}

// A record-shaped value (older builds wrote the same { v, values, controls } shape, staged
// or not): anything else in the main slot falls back to the staged copy.
const isSettingsRecord = v => !!v && typeof v === 'object' && !Array.isArray(v) && ('v' in v || 'values' in v || 'controls' in v);

let loadedToken = undefined; // main-slot token at load (stale-tab guard, S2-2 sibling)
// The captured token, or undefined when storage could not be read at capture time (S5-4):
// an 'unavailable:' token never matches the recovered slot, which would lock settings
// saves out for the whole session after a transient read failure. Undefined disarms the
// guard for the first save, which re-arms it on success below.
const liveToken = () => { const t = storageToken(SETTINGS_KEY); return t.startsWith('unavailable:') ? undefined : t; };
let unsupportedRaw = null; // raw text of a newer-version record this session loaded, if any
let loaded = false; // has loadSettings() run in this session? (S4-5: saves before it must load first)
let loadBlind = false; // the load could not read storage at all (S6-4): the first save re-scans
// and refuses to overwrite any record this session never saw (above all a newer version's,
// whose backup guarantee the blind load could not honour). With genuinely nothing there the
// re-scan clears the flag and the first save proceeds, re-arming the token (S5-4).

// Copies an unsupported-version record to '<key>~backup-v<n>' (the Works save's rule, S3-3):
// the backup slot is re-read first, so a lost backup is rewritten rather than remembered.
// backupAttempt reports whether the copy actually landed this time (S4-1): a failed backup
// must not be treated as done.
function backupAttempt(key, rec) {
  if (!rec || typeof rec !== 'object' || !('v' in rec) || rec.v === 1) return null;
  let raw;
  try { raw = JSON.stringify(rec); } catch { return null; }
  const v = String(rec.v).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 32) || 'unknown';
  const bk = `${key}~backup-v${v}`;
  if (sget(bk) !== raw) sset(bk, raw);
  return { raw, ok: sget(bk) === raw };
}
function backupUnsupported(key, rec) {
  const a = backupAttempt(key, rec);
  return a ? a.raw : null;
}
// A newer-version record sitting only in the stage slot beside a usable main record: its
// backup (attempted at load) must land before any save may overwrite that slot (S4-1).
// Re-scanned at save time, so a failed backup blocks saves until a retry lands it.
function stageIsBacked(key) {
  const a = backupAttempt(key, sgetJson(`${key}~stage`, isSettingsRecord));
  return !a || a.ok;
}
const ensureLoaded = () => { if (!loaded) loadSettings(); };

export function loadSettings() {
  const st = sgetJsonState(SETTINGS_KEY, isSettingsRecord);
  const saved = st.value;
  loadBlind = st.status === 'unavailable';
  loadedToken = liveToken();
  // A newer build's record (main or the staged copy this load fell back to) is backed up
  // and then never overwritten by this build's saves (S3-3); an unsupported record sitting
  // only in the stage slot beside a usable main record is backed up but does not block saves.
  const mainAttempt = backupAttempt(SETTINGS_KEY, saved);
  unsupportedRaw = mainAttempt ? mainAttempt.raw : null;
  if (unsupportedRaw === null) backupUnsupported(SETTINGS_KEY, sgetJson(`${SETTINGS_KEY}~stage`, isSettingsRecord));
  loaded = true;
  for (const k of Object.keys(SCHEMA)) SETTINGS[k] = saved && saved.values && valid(k, saved.values[k]) ? saved.values[k] : SCHEMA[k].def;
  controls = saved && saved.controls && typeof saved.controls === 'object' ? saved.controls : {};
  applyBindings(controls);
  controls = exportBindings(); // whatever survived validation
  applySettings();
  return SETTINGS;
}

export function saveSettings() {
  ensureLoaded(); // a save before the initial load loads first (S4-5): the token and newer-version guards are armed only by a load
  // Staged, like the Works save; not persisted if blocked — including when another tab
  // rewrote the record since this tab loaded it (loadedToken no longer matches), when the
  // loaded record is a newer version's (S3-3), when a newer stage copy is still unbacked
  // (S4-1), or when storage refused the write (S3-5).
  // The caller is told: false means the change lives only for this session.
  if (loadBlind) {
    const st = sgetJsonState(SETTINGS_KEY, isSettingsRecord);
    if (st.status === 'unavailable') return false; // still cannot see: refuse this save
    if (st.status === 'ok' && st.value) {
      // A record exists that this session's load never saw: back a newer one up, then
      // refuse — overwriting it with blind defaults would destroy it unseen (S6-4).
      const a = backupAttempt(SETTINGS_KEY, st.value);
      if (a) unsupportedRaw = a.raw;
      return false;
    }
    loadBlind = false; // genuinely nothing there: proceed and re-arm below
    loadedToken = liveToken();
  }
  if (unsupportedRaw !== null) {
    backupUnsupported(SETTINGS_KEY, JSON.parse(unsupportedRaw));
    return false;
  }
  if (!stageIsBacked(SETTINGS_KEY)) return false;
  const ok = ssetJson(SETTINGS_KEY, { v: 1, values: SETTINGS, controls }, loadedToken);
  if (ok) loadedToken = liveToken();
  return ok;
}

export function setSetting(key, value) {
  ensureLoaded();
  if (!valid(key, value)) return false;
  SETTINGS[key] = value;
  applySettings();
  return saveSettings();
}

// Cycles a choice / bool, or steps a level by dir (+1 / -1).
export function stepSetting(key, dir = 1) {
  ensureLoaded();
  if (!Object.hasOwn(SCHEMA, key)) return false; // inherited names are not settings (S5-6)
  const d = SCHEMA[key], v = SETTINGS[key];
  if (d.type === 'bool') return setSetting(key, !v);
  if (d.type === 'level') return setSetting(key, Math.max(0, Math.min(10, v + dir)));
  const i = d.values.indexOf(v), n = d.values.length;
  return setSetting(key, d.values[(i + dir + n) % n]);
}

export function controlsChanged() {
  ensureLoaded();
  controls = exportBindings();
  return saveSettings();
}

export function resetControls() {
  ensureLoaded();
  resetBindings();
  controls = {};
  return saveSettings();
}

// Restores one group (or everything) to defaults.
export function resetSettings(keys = Object.keys(SCHEMA)) {
  ensureLoaded();
  for (const k of keys) if (Object.hasOwn(SCHEMA, k)) SETTINGS[k] = SCHEMA[k].def;
  applySettings();
  return saveSettings();
}

// Pushes the values into the systems that use them (presentation and audio only).
export function applySettings() {
  const s = SETTINGS;
  ENV_OPTS.parallax = s.reduceMotion && s.parallax === 'full' ? 'reduced' : s.parallax;
  ENV_OPTS.detail = s.detail;
  ENV_OPTS.vignette = s.vignette;
  ENV_OPTS.particles = s.particles;
  ENV_OPTS.reduceMotion = s.reduceMotion;
  ENV_OPTS.reduceFlashes = s.reduceFlashes;
  ENV_OPTS.highContrast = s.highContrast;
  FX.shake = s.shake / 10;
  FX.particles = s.particles === 'full' ? 1 : s.particles === 'reduced' ? 0.4 : 0;
  FX.flashes = s.reduceFlashes ? 0.35 : 1;
  FX.textScale = s.largeText ? 1.25 : 1;
  FX.contrast = s.highContrast;
  FX.fps = s.fpsCounter;
  setVolumes({ master: s.master / 10, music: s.music / 10, sfx: s.sfx / 10, ambient: s.ambient / 10, mute: s.mute });
}
