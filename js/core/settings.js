// Player settings (M4): one validated, versioned record in localStorage ('jump.settings.v1').
// Older settings stay where they were and keep working: the weapon-switching mode
// ('jump.switchMode'), the loadout order ('jump.loadout') and the stick tuning ('jump.stick') are
// still owned by their modules; this record holds everything new. A missing, corrupt or partly
// invalid record falls back to defaults field by field, never failing startup.
import { sgetJson, ssetJson, storageToken } from './storage.js';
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
  const d = SCHEMA[key];
  if (!d) return false;
  if (d.type === 'bool') return typeof v === 'boolean';
  if (d.type === 'level') return Number.isInteger(v) && v >= 0 && v <= 10;
  return d.values.includes(v);
}

// A record-shaped value (older builds wrote the same { v, values, controls } shape, staged
// or not): anything else in the main slot falls back to the staged copy.
const isSettingsRecord = v => !!v && typeof v === 'object' && !Array.isArray(v) && ('v' in v || 'values' in v || 'controls' in v);

let loadedToken = undefined; // main-slot token at load (stale-tab guard, S2-2 sibling)

export function loadSettings() {
  const saved = sgetJson(SETTINGS_KEY, isSettingsRecord);
  loadedToken = storageToken(SETTINGS_KEY);
  for (const k of Object.keys(SCHEMA)) SETTINGS[k] = saved && saved.values && valid(k, saved.values[k]) ? saved.values[k] : SCHEMA[k].def;
  controls = saved && saved.controls && typeof saved.controls === 'object' ? saved.controls : {};
  applyBindings(controls);
  controls = exportBindings(); // whatever survived validation
  applySettings();
  return SETTINGS;
}

export function saveSettings() {
  // Staged, like the Works save; not persisted if blocked — including when another tab
  // rewrote the record since this tab loaded it (loadedToken no longer matches).
  const ok = ssetJson(SETTINGS_KEY, { v: 1, values: SETTINGS, controls }, loadedToken);
  if (ok) loadedToken = storageToken(SETTINGS_KEY);
}

export function setSetting(key, value) {
  if (!valid(key, value)) return false;
  SETTINGS[key] = value;
  applySettings();
  saveSettings();
  return true;
}

// Cycles a choice / bool, or steps a level by dir (+1 / -1).
export function stepSetting(key, dir = 1) {
  const d = SCHEMA[key], v = SETTINGS[key];
  if (d.type === 'bool') return setSetting(key, !v);
  if (d.type === 'level') return setSetting(key, Math.max(0, Math.min(10, v + dir)));
  const i = d.values.indexOf(v), n = d.values.length;
  return setSetting(key, d.values[(i + dir + n) % n]);
}

export function controlsChanged() {
  controls = exportBindings();
  saveSettings();
}

export function resetControls() {
  resetBindings();
  controls = {};
  saveSettings();
}

// Restores one group (or everything) to defaults.
export function resetSettings(keys = Object.keys(SCHEMA)) {
  for (const k of keys) SETTINGS[k] = SCHEMA[k].def;
  applySettings();
  saveSettings();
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
