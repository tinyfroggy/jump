// Animation states for drawings made in the Art editor (editor/art/). A drawing may name runs of its
// frames after what its owner is doing, and give single frames their own time:
//
//   tags:      { idle: [0, 1], move: [2, 5], windup: [6, 6], attack: [7, 8], hurt: [9, 9], death: [10, 11] }
//   durations: [120, null, 300, ...]     ms per frame; null (or none) = 1000 / fps
//
// tags are inclusive frame ranges. A drawing without tags plays all its frames in a loop, and a hit
// blinks it, exactly as before tags existed. Presentation only: nothing here changes how a foe moves,
// fights or collides.
//
// The state words (ART-1/ART-4): idle / move loop; windup, attack, hurt, death, spawn and special
// play once and hold. death has no fallback run: a foe with no death frames draws nothing when dead
// (the shipped death looks, or nothing for an editor foe), never its idle loop as a corpse. spawn is
// the first moments after a foe appears (stamped spawnAt at creation/respawn in js/entities/enemy.js);
// special is a boss phase change (stamped specialAt by the fight runner, or a `transition` state).

import { wrapIndex } from '../../core/frames.js';
import { blinkOn } from '../../core/flash.js';

export const ANIM_STATES = ['idle', 'move', 'windup', 'attack', 'hurt', 'death', 'spawn', 'special'];
// Simulation timings this pure module needs, wired in by the module that owns them so there is
// one source of truth (ANIM-8): js/works/foes/roles.js sets sentryTelegraph from the sentry's own
// tuning (FOES.sentry.telegraph in js/chapter/enemies.js). The values here are only the defaults
// for the editor, which runs no simulation. spawn/special windows are how long after their stamp
// (on the foe's animT clock) the spawn/special run is the one the game asks for.
export const ANIM_TIMING = { sentryTelegraph: 0.5, crierTelegraph: 0.6, spawnWindow: 0.6, specialWindow: 0.8 };
export const ANIM_LABEL = {
  idle: 'Idle: standing still',
  move: 'Move: walking or flying',
  windup: 'Wind-up: about to attack (the warning)',
  attack: 'Attack: charging, shooting, slamming',
  hurt: 'Hurt: just hit (without it, the drawing blinks)',
  death: 'Death: played once when it dies, then it is gone',
  spawn: 'Spawn: the first moment after it appears',
  special: 'Special: a boss phase change or transition pose',
};
// Tag colours for the Art editor's frame strip and tag rows (one source; editor/art/index.html
// no longer hand-lists them, ART-13).
export const ANIM_TAG_COLORS = {
  idle: '#8a8cb8', move: '#5f8f4a', windup: '#ffca42', attack: '#ff4c26', hurt: '#ff8fb0',
  death: '#6e1417', spawn: '#3cb6c4', special: '#d99528',
};
// Played once and held on the last frame; idle and move loop.
const ONCE = new Set(['windup', 'attack', 'hurt', 'death', 'spawn', 'special']);
// What to show when a drawing has no frames for a state. death is deliberately alone: no run
// means no corpse drawing (stateFrames returns null, pickFrame hides).
const FALLBACK = {
  idle: ['idle', 'move'],
  move: ['move', 'idle'],
  windup: ['windup', 'attack', 'idle', 'move'],
  attack: ['attack', 'windup', 'move', 'idle'],
  hurt: ['hurt'],
  death: ['death'],
  spawn: ['spawn', 'idle', 'move'],
  special: ['special', 'attack', 'windup'],
};
// States that never stand in for a missing ordinary run (a death/spawn/special pose looping as
// idle would lie about what the game shows).
const NO_GENERIC = new Set(['hurt', 'death', 'spawn', 'special']);
export const MIN_MS = 20, MAX_MS = 5000;

// The frame indices of a state's run (inclusive range), or null when the drawing does not name it.
export function tagFrames(sprite, state) {
  const t = sprite && sprite.tags && sprite.tags[state], n = sprite && sprite.frames ? sprite.frames.length : 0;
  if (!Array.isArray(t) || t.length !== 2) return null;
  const a = Math.max(0, Math.min(n - 1, t[0] | 0)), b = Math.max(0, Math.min(n - 1, t[1] | 0));
  if (b < a) return null;
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
}
export const hasTags = sprite => !!(sprite && sprite.tags && ANIM_STATES.some(s => tagFrames(sprite, s)));

// The frames a state plays: its own run, else a near one (FALLBACK), else all frames.
// hurt and death with no run of their own are null: the caller blinks (hurt) or draws nothing (death).
export function stateFrames(sprite, state) {
  const n = sprite && sprite.frames ? sprite.frames.length : 0;
  if (!n) return [];
  if (hasTags(sprite)) {
    for (const s of FALLBACK[state] || [state]) { const f = tagFrames(sprite, s); if (f) return f; }
    if (state === 'hurt' || state === 'death') return null;
    for (const s of ANIM_STATES) { const f = tagFrames(sprite, s); if (f && !NO_GENERIC.has(s)) return f; }
  } else if (state === 'hurt' || state === 'death') return null;
  return Array.from({ length: n }, (_, i) => i);
}

// A drawing's speed as a usable frames-per-second: a non-numeric fps in saved data (E3-12)
// must fall back to 6, never turn the frame index into NaN.
export const fpsOf = sprite => {
  const f = Number(sprite && sprite.fps);
  return Number.isFinite(f) && f > 0 ? Math.max(1, Math.min(30, f)) : 6;
};

// How long frame i shows, in seconds.
export function frameTime(sprite, i) {
  const d = sprite && Array.isArray(sprite.durations) ? sprite.durations[i] : null;
  if (Number.isFinite(d) && d > 0) return Math.max(MIN_MS, Math.min(MAX_MS, d)) / 1000;
  return 1 / fpsOf(sprite);
}

// How long a state's run plays, in seconds (0 when it has no run).
export function runDuration(sprite, state) {
  const frames = stateFrames(sprite, state);
  return frames && frames.length ? frames.reduce((a, i) => a + frameTime(sprite, i), 0) : 0;
}

// Which of the given frames shows t seconds into the run. once: hold the last frame at the end.
export function frameIn(sprite, frames, t, once = false) {
  if (!frames || !frames.length) return 0;
  if (frames.length === 1) return frames[0];
  const times = frames.map(i => frameTime(sprite, i)), total = times.reduce((a, b) => a + b, 0);
  let x = Math.max(0, t);
  if (once && x >= total) return frames[frames.length - 1];
  // Same frame as the old fixed-fps formula when every frame has the same time.
  if (!sprite.durations) return frames[wrapIndex(x * fpsOf(sprite), frames.length)];
  if (!Number.isFinite(x)) return frames[0]; // ANIM-4: an Infinity or NaN clock still gives a frame
  x %= total;
  for (let k = 0; k < frames.length; k++) { if (x < times[k]) return frames[k]; x -= times[k]; }
  return frames[frames.length - 1];
}

// The frame of a drawing for a state, t seconds after the state began.
//   { i, blink, hide }  blink: a hit with no hurt frames; the caller skips drawing on odd blinks.
//   hide: a death with no death frames: the caller draws nothing at all.
export function pickFrame(sprite, state, t) {
  const frames = stateFrames(sprite, state);
  if (frames === null) {
    if (state === 'death') return { i: 0, blink: false, hide: true };
    return { i: frameIn(sprite, stateFrames(sprite, 'move'), t), blink: true };
  }
  return { i: frameIn(sprite, frames, t, ONCE.has(state) && hasTags(sprite)), blink: false };
}

// The editor preview's frame answer (ART-2): exactly pickFrame's hold semantics, with the hurt
// blink phased on t itself as the game phases it on hurtT. The preview loops nothing the game
// holds; watching a one-shot run again is the editor's Replay button restarting its clock.
// state 'all' plays every frame in a loop, as the Art editor's All frames preview always has.
export function previewFrame(sprite, state, t) {
  const n = sprite && sprite.frames ? sprite.frames.length : 0;
  if (!n) return { i: 0, hide: false };
  if (state === 'all') return { i: frameIn(sprite, Array.from({ length: n }, (_, i) => i), t), hide: false };
  const r = pickFrame(sprite, state, t);
  if (r.hide) return { i: r.i, hide: true };
  return { i: r.i, hide: !!r.blink && !blinkOn(t || 0, 30) };
}

// The frame a picker/thumbnail should show (ART-14): the idle run's first frame when the drawing
// names one, else the first frame with anything drawn, else frame 0. A blank frame 1 must never
// make a drawing look empty in a list.
export function thumbFrameIndex(sprite) {
  const frames = sprite && Array.isArray(sprite.frames) ? sprite.frames : [];
  if (!frames.length) return 0;
  const idle = tagFrames(sprite, 'idle');
  if (idle && idle.length) return idle[0];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (Array.isArray(f) && f.some(row => String(row).split('').some(c => c !== '.'))) return i;
  }
  return 0;
}

// --- what each foe is doing ----------------------------------------------------------------------
// The Works kinds and the chapter bases each is built on (js/works/foes/roles.js BASE), plus the
// Crier (its own tuning in js/chapter/extra-tuning.js). Editor-made kinds carry their base on the
// foe (`e.base`, stamped by customFoeDef at spawn), so a sentry-made enemy telegraphs like wk_eye.
const BASE_BY_KIND = {
  wk_salvager: 'crawler', wk_eye: 'sentry', wk_carrier: 'pod', wk_piston: 'charger', wk_tracker: 'drifter',
  wk_choir: 'bulwark', wk_crier: 'crier',
  crawler: 'crawler', sentry: 'sentry', pod: 'pod', charger: 'charger', drifter: 'drifter', bulwark: 'bulwark',
};
// Behaviour state names that mean the warning before an attack (each foe module's own vocabulary:
// js/works/foes/*.js look() pickers and their *_to state machines). A name ending in Wind
// (cleaveWind, volleyWind, slashWind, ...) or Tele is a wind-up whatever its prefix.
const WINDUP_STATES = new Set([
  'windup', 'chant', 'stare', 'shiver', 'poise', 'aim', 'aiming', 'seal', 'stoker', 'toll', 'crouch',
  'mark', 'rattle', 'warn', 'spit', 'yank', 'telegraph', 'tele',
]);
// Behaviour state names that mean the attack itself is happening.
const ATTACK_STATES = new Set([
  'attack', 'charge', 'swing', 'release', 'dive', 'rush', 'lunge', 'cleave', 'erupt', 'burst',
  'volley', 'flare', 'dash', 'beam', 'pulse', 'slam', 'upper', 'leap', 'plunge', 'crown', 'slash',
  'strike', 'fall',
]);
// Behaviour state names that mean travelling (shown as move even in a still frame of the motion).
const MOVE_STATES = new Set([
  'patrol', 'chase', 'stalk', 'drift', 'flutter', 'weave', 'scuttle', 'walk', 'hover', 'hunt', 'track',
]);
const HURT_STATES = new Set(['stunned', 'stun']);
// The words each kind/base uses for its warning and its attack, for the editor's "watch it fight"
// caption (ART-6): the same names foeAnimState maps above, per kind so a beginner sees their foe's own.
const KIND_ANIM_WORDS = {
  wk_cantor: ['chant', 'release'], wk_censer: ['windup', 'swing'], wk_flayer: ['stare', 'lunge'],
  wk_hanged: ['shiver, spit, yank', 'fall'], wk_hound: ['crouch', 'rush'], wk_mimic: ['rattle', 'burst'],
  wk_moth: ['seal', 'burst'], wk_reaver: ['poise', 'cleave'], wk_spindle: ['aim', 'volley'],
  wk_kiln: ['stoker', 'erupt'], wk_lantern: ['toll', 'flare'], wk_veil: ['mark', 'dive'],
  wk_piston: ['windup', 'charge'], wk_crier: ['telegraph (fireT)', 'the shout'], wk_eye: ['telegraph (fireT)', 'the shot'],
};
const BASE_ANIM_WORDS = {
  charger: ['windup', 'charge'], sentry: ['telegraph (fireT)', 'the shot'],
  // Words the mapping above really honours (wave 3): a crawler's smart windup/charge, and no
  // wind-up/attack words for behaviours that only ever map to idle/move (bulwark guard, drifter
  // hunt, pod sway) -- the caption must not promise an attack run the game never picks.
  crawler: ['windup', 'charge'], bulwark: ['—', '—'], drifter: ['—', '—'], pod: ['—', '—'],
};
export function foeAnimWords(kind, base) {
  const t = KIND_ANIM_WORDS[kind] || BASE_ANIM_WORDS[base || BASE_BY_KIND[kind]];
  return t ? `${t[0]} → wind-up · ${t[1]} → attack` : '';
}

// What a foe is doing, from the state the game already keeps (js/chapter/enemies.js,
// js/works/foes/*.js, js/works/bosses/fight.js). Read only, and total: any foe-shaped object,
// however malformed, gets a state (ART-8).
export function foeAnimState(e) {
  if (!e) return 'idle';
  if (e.dead) return 'death';
  if (e.hurtT > 0 || HURT_STATES.has(e.state)) return 'hurt';
  const st = e.fightSt;
  if (e.state === 'transition' || e.state === 'phase' || (st && st.sub === 'phase')) return 'special';
  const now = Number.isFinite(e.animT) ? e.animT : null;
  if (now !== null && Number.isFinite(e.specialAt) && now - e.specialAt >= 0 && now - e.specialAt < ANIM_TIMING.specialWindow) return 'special';
  if (now !== null && Number.isFinite(e.spawnAt) && now - e.spawnAt >= 0 && now - e.spawnAt < ANIM_TIMING.spawnWindow) return 'spawn';
  if (st && st.mode === 'move') {
    if (st.sub === 'tele' || st.sub === 'windup') return 'windup';
    if (st.sub === 'go') {
      const phases = e.fightPhases && Array.isArray(e.fightPhases.phases) ? e.fightPhases.phases : [];
      const ph = phases[st.phase];
      const moves = ph && Array.isArray(ph.moves) ? ph.moves : [];
      const mv = moves.length ? moves[st.move % moves.length] : null;
      const kind = mv && mv.move;
      if (kind === 'hunt') return 'move';
      if (mv && kind !== 'wait') return 'attack';
    }
  }
  const state = typeof e.state === 'string' ? e.state : '';
  if (/(Wind|Tele)$/.test(state) || state.endsWith('_tele')) return 'windup';
  if (WINDUP_STATES.has(state)) return 'windup';
  if (ATTACK_STATES.has(state)) return 'attack';
  // Sentry-family telegraphs (ART-1): keyed by kind/base, each with its own timing, so the Works
  // Eye, the Crier and an editor-made sentry all warn before they fire.
  const base = e.base || BASE_BY_KIND[e.kind];
  const tele = e.kind === 'wk_crier' || base === 'crier' ? ANIM_TIMING.crierTelegraph
    : base === 'sentry' ? ANIM_TIMING.sentryTelegraph : null;
  if (tele !== null && Number.isFinite(e.fireT) && e.fireT < tele && !(e.stunT > 0)) return 'windup';
  if (MOVE_STATES.has(state)) return 'move';
  if (Math.abs(e.vx || 0) > 1 || Math.abs(e.vy || 0) > 1) return 'move';
  return 'idle';
}

// The frame to draw for a foe now. The time a state began is kept per foe (by object, so it goes
// when the foe goes), counted on the foe's own animT clock. It is stamped by trackFoe after every
// simulation step (ANIM-3: js/works/foes/roles.js), so the moment a state began never depends on
// when, or how often, the foe happened to be drawn. foeFrame stamps too, for the editor's previews,
// which run no simulation; after a step that has already stamped, that is a no-op.
const since = new WeakMap();
export function trackFoe(e) {
  const t = e.animT || 0, state = foeAnimState(e);
  let s = since.get(e);
  if (!s || s.state !== state || t < s.t) { s = { state, t }; since.set(e, s); }
  return s;
}
export function foeFrame(sprite, e) {
  const t = e.animT || 0;
  if (!hasTags(sprite)) return { i: frameIn(sprite, stateFrames(sprite, 'move'), t), blink: e.hurtT > 0 };
  const s = trackFoe(e);
  const r = pickFrame(sprite, s.state, t - s.t);
  return { i: r.i, blink: r.blink && e.hurtT > 0 };
}

// A dead foe's drawing (ART-4): its death run, played once from the step it died (trackFoe's
// stamp), then nothing. No death run: hide, so the caller falls back to the shipped death look
// or draws nothing, as before death runs existed.
export function foeDeathFrame(sprite, e) {
  if (!e || !tagFrames(sprite, 'death')) return { i: 0, hide: true };
  const s = trackFoe(e), t = e.animT || 0, elapsed = Math.max(0, t - s.t);
  const dur = runDuration(sprite, 'death');
  if (dur > 0 && elapsed >= dur) return { i: tagFrames(sprite, 'death').at(-1), hide: true };
  const r = pickFrame(sprite, 'death', elapsed);
  return { i: r.i, hide: !!r.hide };
}

// The one answer to "which frame does the game draw for this foe now, and is it hidden by the
// hurt blink?" The game (js/works/foes/roles.js) and every editor preview (Art, Enemies, Bosses)
// ask it, so a preview plays exactly what the game plays (ART-7).
//   { i, hide }  hide: an odd blink of a hit with no hurt frames (the foe is not drawn), or a
//   death state with no death frames (a corpse is never drawn through the alive path anyway).
export function foeDrawFrame(sprite, e) {
  const n = sprite && Array.isArray(sprite.frames) ? sprite.frames.length : 0;
  if (!n || !e) return { i: 0, hide: false };
  // Death delegates to foeDeathFrame (V1-ARTANIM-5): a finished death run hides here too, so the
  // alive-path answer and the dead-path answer can never disagree (the custom-hitbox hide
  // callback reads this same answer).
  if (foeAnimState(e) === 'death') {
    const d = foeDeathFrame(sprite, e);
    return { i: Math.max(0, Math.min(n - 1, d.i | 0)), hide: d.hide };
  }
  const fr = foeFrame(sprite, e), i = Math.max(0, Math.min(n - 1, fr.i | 0));
  return { i, hide: !!fr.blink && !blinkOn(e.hurtT || 0, 30) }; // none when flashes are reduced (ANIM-5)
}

// Problems with a drawing's tags and durations, in plain words (tools/works/custom-apply.mjs).
export function animErrors(name, s) {
  const out = [], n = s && Array.isArray(s.frames) ? s.frames.length : 0;
  if (s && s.tags != null) {
    if (typeof s.tags !== 'object' || Array.isArray(s.tags)) out.push(`drawing ${name}: tags must be an object`);
    else for (const [k, v] of Object.entries(s.tags)) {
      if (!ANIM_STATES.includes(k)) out.push(`drawing ${name}: unknown animation '${k}'`);
      else if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger) || v[0] < 0 || v[1] < v[0] || v[1] >= n) out.push(`drawing ${name}: animation '${k}' must be two frame numbers from 0 to ${n - 1}, first not after last`);
    }
  }
  if (s && s.durations != null) {
    if (!Array.isArray(s.durations) || s.durations.length > n) out.push(`drawing ${name}: durations must be a list, at most one per frame`);
    else s.durations.forEach((d, i) => { if (d != null && !(Number.isInteger(d) && d >= MIN_MS && d <= MAX_MS)) out.push(`drawing ${name}: frame ${i + 1} time must be ${MIN_MS} to ${MAX_MS} ms`); });
  }
  return out;
}
