// The Unending Works audio: the player's levels and mutes (Works only; the original modes keep
// their own Settings -> Audio). One validated record, 'works.audio.v1', written through
// js/core/storage.js, so in the game it lives under the 'jump-mv:' namespace and never touches an
// earlier build's keys. The menu page is described here as data (rows()), so a later restyle of the
// menu cannot break the logic: js/ui/pages.js only lists these rows.
import { sgetJson, ssetJson, storageToken } from '../../core/storage.js';

export const AUDIO_KEY = 'works.audio.v1';
export const AUDIO_BUSES = ['master', 'music', 'ambience', 'effects', 'ui'];
export const LEVEL_DEF = { master: 10, music: 8, ambience: 9, effects: 10, ui: 8 };
const LABEL = { master: 'Master volume', music: 'Music', ambience: 'Ambience', effects: 'Effects', ui: 'Interface' };
const HELP = {
  master: 'Everything in The Unending Works.',
  music: 'The score: districts, bosses, rests, stings and the endings.',
  ambience: 'Each room\'s air, machinery and distant events.',
  effects: 'The body, weapons, the hook, foes, bosses and the world\'s machinery.',
  ui: 'Menus, dialogue voices, the map, plates and banners.',
};

export const AUDIO = { levels: { ...LEVEL_DEF }, mutes: Object.fromEntries(AUDIO_BUSES.map(b => [b, false])) };
const listeners = [];
let loaded = false, owner = false;
let loadedToken = undefined; // main-slot token at load (stale-tab guard, S2-2 sibling)

const validLevel = v => Number.isInteger(v) && v >= 0 && v <= 10;

// A record-shaped value (written as { v, levels, mutes }): anything else in the main
// slot falls back to the staged copy, like the settings record (S2-8).
const isAudioRecord = v => !!v && typeof v === 'object' && !Array.isArray(v) && ('v' in v || 'levels' in v || 'mutes' in v);

export function loadWorksAudio() {
  const rec = sgetJson(AUDIO_KEY, isAudioRecord);
  loadedToken = storageToken(AUDIO_KEY);
  for (const b of AUDIO_BUSES) {
    AUDIO.levels[b] = rec && rec.levels && validLevel(rec.levels[b]) ? rec.levels[b] : LEVEL_DEF[b];
    AUDIO.mutes[b] = !!(rec && rec.mutes && rec.mutes[b] === true);
  }
  loaded = true;
  changed(false);
  return AUDIO;
}
const ensure = () => { if (!loaded) loadWorksAudio(); };
function changed(save = true) {
  if (save) {
    const ok = ssetJson(AUDIO_KEY, { v: 1, levels: { ...AUDIO.levels }, mutes: { ...AUDIO.mutes } }, loadedToken);
    if (ok) loadedToken = storageToken(AUDIO_KEY);
  }
  for (const fn of listeners) fn(busGains());
}

export function onWorksAudio(fn) { listeners.push(fn); ensure(); fn(busGains()); }

export function setLevel(bus, v) {
  ensure();
  if (!AUDIO_BUSES.includes(bus) || !validLevel(v)) return false;
  AUDIO.levels[bus] = v;
  changed();
  return true;
}
// Left / right: clamp. Confirm / click (wrap): past 10 comes back to 0, so a mouse reaches any level.
export function stepLevel(bus, dir, wrap = false) {
  ensure();
  const v = AUDIO.levels[bus] + dir;
  return setLevel(bus, wrap ? (v > 10 ? 0 : v < 0 ? 10 : v) : Math.max(0, Math.min(10, v)));
}
export function toggleMute(bus) {
  ensure();
  if (!AUDIO_BUSES.includes(bus)) return false;
  AUDIO.mutes[bus] = !AUDIO.mutes[bus];
  changed();
  return true;
}
export function resetWorksAudio() {
  for (const b of AUDIO_BUSES) { AUDIO.levels[b] = LEVEL_DEF[b]; AUDIO.mutes[b] = false; }
  loaded = true;
  changed();
}

// Linear gains per bus (0..1): a level is (v/10)^2 (about -12 dB at 5), a mute is 0.
export function busGains() {
  ensure();
  const g = {};
  for (const b of AUDIO_BUSES) g[b] = AUDIO.mutes[b] ? 0 : Math.pow(AUDIO.levels[b] / 10, 2);
  return g;
}

// Whether the Works audio engine owns the speakers right now (a Works run or the Works title):
// the Settings menu then opens the Works audio page.
export function setAudioOwner(v) { owner = !!v; }
export function worksOwnsAudio() { return owner; }

// The menu page (js/ui/pages.js row format). Levels: left / right change (hold repeats), click or
// drag the bar to set directly, confirm steps up and wraps. Mutes: confirm / click / left / right toggle.
const bar = v => `${'■'.repeat(v)}${'□'.repeat(10 - v)} ${String(v * 10).padStart(3)}%`;
export function worksAudioRows() {
  ensure();
  const rows = [];
  for (const b of AUDIO_BUSES) {
    rows.push({ label: LABEL[b], value: AUDIO.mutes[b] ? `MUTED ${String(AUDIO.levels[b] * 10).padStart(3)}%` : bar(AUDIO.levels[b]), adjust: dir => stepLevel(b, dir), set: v => AUDIO.levels[b] !== v && setLevel(b, v), run: () => stepLevel(b, 1, true), help: `${HELP[b]} Left / right (hold to repeat), or click and drag the bar.` });
  }
  for (const b of AUDIO_BUSES) {
    rows.push({ label: `Mute ${b === 'master' ? 'all' : LABEL[b].toLowerCase()}`, value: AUDIO.mutes[b] ? 'ON' : 'OFF', adjust: () => toggleMute(b), run: () => toggleMute(b), help: b === 'master' ? 'Silences The Unending Works without changing the levels.' : `Silences ${LABEL[b].toLowerCase()} without changing its level.` });
  }
  rows.push({ label: 'Restore audio defaults', confirm: 'Restore audio defaults? This cannot be undone.', run: () => resetWorksAudio(), help: 'Puts every level and mute on this page back to its default.' });
  return rows;
}
