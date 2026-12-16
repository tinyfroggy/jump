// The Unending Works audio: the player's levels and mutes (Works only; the original modes keep
// their own Settings -> Audio). One validated record, 'works.audio.v1', written through
// js/core/storage.js, so in the game it lives under the 'jump-mv:' namespace and never touches an
// earlier build's keys. The menu page is described here as data (rows()), so a later restyle of the
// menu cannot break the logic: js/ui/pages.js only lists these rows.
import { sget, sgetJson, sgetJsonState, sset, ssetJson, storageToken } from '../../core/storage.js';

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
// Undefined when storage could not be read at capture time (S5-4, the core-settings
// sibling): an 'unavailable:' token never matches the recovered slot and would lock
// saves out for the session. The first successful save re-arms the guard.
const liveToken = () => { const t = storageToken(AUDIO_KEY); return t.startsWith('unavailable:') ? undefined : t; };

const validLevel = v => Number.isInteger(v) && v >= 0 && v <= 10;

// A record-shaped value (written as { v, levels, mutes }): anything else in the main
// slot falls back to the staged copy, like the settings record (S2-8).
const isAudioRecord = v => !!v && typeof v === 'object' && !Array.isArray(v) && ('v' in v || 'levels' in v || 'mutes' in v);

let unsupportedRaw = null; // raw text of a newer-version record this session loaded, if any
let loadBlind = false; // the load could not read storage at all (S6-4): the first save re-scans
// and refuses to overwrite any record this session never saw; with genuinely nothing there
// the re-scan clears the flag and the first save proceeds (S5-4, the core-settings sibling).

// Copies an unsupported-version record to '<key>~backup-v<n>' (the Works save's rule, S3-3),
// re-reading the backup slot first so a lost backup is rewritten rather than remembered.
// backupAttempt reports whether the copy actually landed this time (S4-1).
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
// A newer-version record sitting only in the stage slot beside a usable main record must be
// backed up before any save overwrites that slot (S4-1); re-scanned at save time, so a
// failed backup blocks saves until a retry lands it.
function stageIsBacked(key) {
  const a = backupAttempt(key, sgetJson(`${key}~stage`, isAudioRecord));
  return !a || a.ok;
}

export function loadWorksAudio() {
  const st = sgetJsonState(AUDIO_KEY, isAudioRecord);
  const rec = st.value;
  loadBlind = st.status === 'unavailable';
  loadedToken = liveToken();
  // A newer build's record is backed up and then never overwritten by this build (S3-3);
  // an unsupported record only in the stage slot beside a usable main record is backed
  // up but does not block saves.
  const mainAttempt = backupAttempt(AUDIO_KEY, rec);
  unsupportedRaw = mainAttempt ? mainAttempt.raw : null;
  if (unsupportedRaw === null) backupUnsupported(AUDIO_KEY, sgetJson(`${AUDIO_KEY}~stage`, isAudioRecord));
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
  let ok = true;
  if (save) {
    if (loadBlind) {
      const st = sgetJsonState(AUDIO_KEY, isAudioRecord);
      if (st.status === 'unavailable') ok = false; // still cannot see: refuse this save
      else if (st.status === 'ok' && st.value) {
        // A record this session's load never saw: back a newer one up, then refuse (S6-4).
        const a = backupAttempt(AUDIO_KEY, st.value);
        if (a) unsupportedRaw = a.raw;
        ok = false;
      } else { loadBlind = false; loadedToken = liveToken(); } // nothing there: proceed
    }
    if (!ok) {
      // refused above (unseen record, S6-4): the change lives only for this session
    } else if (unsupportedRaw !== null) {
      backupUnsupported(AUDIO_KEY, JSON.parse(unsupportedRaw));
      ok = false; // a newer version's record is never overwritten by this build (S3-3)
    } else if (!stageIsBacked(AUDIO_KEY)) {
      ok = false; // a newer stage copy is still unbacked: never overwrite the only copy (S4-1)
    } else {
      ok = ssetJson(AUDIO_KEY, { v: 1, levels: { ...AUDIO.levels }, mutes: { ...AUDIO.mutes } }, loadedToken);
      if (ok) loadedToken = liveToken();
    }
  }
  for (const fn of listeners) fn(busGains());
  return ok; // false: the change lives only for this session (S3-5)
}

export function onWorksAudio(fn) { listeners.push(fn); ensure(); fn(busGains()); }

export function setLevel(bus, v) {
  ensure();
  if (!AUDIO_BUSES.includes(bus) || !validLevel(v)) return false;
  AUDIO.levels[bus] = v;
  return changed();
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
  return changed();
}
export function resetWorksAudio() {
  ensure(); // like every sibling entry point (S4-5): load first, so the newer-version and stale-tab guards are armed before anything is written
  for (const b of AUDIO_BUSES) { AUDIO.levels[b] = LEVEL_DEF[b]; AUDIO.mutes[b] = false; }
  return changed();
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
    // set: null when nothing changed (no save attempted), else setLevel's saved/not-saved (B5-2).
    rows.push({ label: LABEL[b], value: AUDIO.mutes[b] ? `MUTED ${String(AUDIO.levels[b] * 10).padStart(3)}%` : bar(AUDIO.levels[b]), adjust: dir => stepLevel(b, dir), set: v => AUDIO.levels[b] !== v ? setLevel(b, v) : null, run: () => stepLevel(b, 1, true), help: `${HELP[b]} Left / right (hold to repeat), or click and drag the bar.` });
  }
  for (const b of AUDIO_BUSES) {
    rows.push({ label: `Mute ${b === 'master' ? 'all' : LABEL[b].toLowerCase()}`, value: AUDIO.mutes[b] ? 'ON' : 'OFF', adjust: () => toggleMute(b), run: () => toggleMute(b), help: b === 'master' ? 'Silences The Unending Works without changing the levels.' : `Silences ${LABEL[b].toLowerCase()} without changing its level.` });
  }
  rows.push({ label: 'Restore audio defaults', confirm: 'Restore audio defaults? This cannot be undone.', run: () => resetWorksAudio(), help: 'Puts every level and mute on this page back to its default.' });
  return rows;
}
