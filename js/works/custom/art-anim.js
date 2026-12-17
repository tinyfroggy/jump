// Animation states for drawings made in the Art editor (editor/art/). A drawing may name runs of its
// frames after what its owner is doing, and give single frames their own time:
//
//   tags:      { idle: [0, 1], move: [2, 5], windup: [6, 6], attack: [7, 8], hurt: [9, 9] }
//   durations: [120, null, 300, ...]     ms per frame; null (or none) = 1000 / fps
//
// tags are inclusive frame ranges. A drawing without tags plays all its frames in a loop, and a hit
// blinks it, exactly as before tags existed. Presentation only: nothing here changes how a foe moves,
// fights or collides.

import { wrapIndex } from '../../core/frames.js';
import { blinkOn } from '../../core/flash.js';

export const ANIM_STATES = ['idle', 'move', 'windup', 'attack', 'hurt'];
// Simulation timings this pure module needs, wired in by the module that owns them so there is
// one source of truth (ANIM-8): js/works/foes/roles.js sets sentryTelegraph from the sentry's own
// tuning (FOES.sentry.telegraph in js/chapter/enemies.js). The value here is only the default
// for the editor, which runs no simulation.
export const ANIM_TIMING = { sentryTelegraph: 0.5 };
export const ANIM_LABEL = {
  idle: 'Idle: standing still',
  move: 'Move: walking or flying',
  windup: 'Wind-up: about to attack (the warning)',
  attack: 'Attack: charging, shooting, slamming',
  hurt: 'Hurt: just hit (without it, the drawing blinks)',
};
// Played once and held on the last frame; idle and move loop.
const ONCE = new Set(['windup', 'attack', 'hurt']);
// What to show when a drawing has no frames for a state.
const FALLBACK = {
  idle: ['idle', 'move'],
  move: ['move', 'idle'],
  windup: ['windup', 'attack', 'idle', 'move'],
  attack: ['attack', 'windup', 'move', 'idle'],
  hurt: ['hurt'],
};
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
// hurt with no run of its own is null: the caller blinks the drawing instead.
export function stateFrames(sprite, state) {
  const n = sprite && sprite.frames ? sprite.frames.length : 0;
  if (!n) return [];
  if (hasTags(sprite)) {
    for (const s of FALLBACK[state] || [state]) { const f = tagFrames(sprite, s); if (f) return f; }
    if (state === 'hurt') return null;
    for (const s of ANIM_STATES) { const f = tagFrames(sprite, s); if (f && s !== 'hurt') return f; }
  } else if (state === 'hurt') return null;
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
//   { i, blink }  blink: a hit with no hurt frames; the caller skips drawing on odd blinks.
export function pickFrame(sprite, state, t) {
  const frames = stateFrames(sprite, state);
  if (frames === null) return { i: frameIn(sprite, stateFrames(sprite, 'move'), t), blink: true };
  return { i: frameIn(sprite, frames, t, ONCE.has(state) && hasTags(sprite)), blink: false };
}

// What a foe is doing, from the state the game already keeps (js/chapter/enemies.js,
// js/works/bosses/fight.js). Read only.
export function foeAnimState(e) {
  if (!e) return 'idle';
  if (e.hurtT > 0 || e.state === 'stunned') return 'hurt';
  if (e.state === 'windup') return 'windup';
  if (e.state === 'charge') return 'attack';
  const st = e.fightSt;
  if (st && st.mode === 'move') {
    if (st.sub === 'tele' || st.sub === 'windup') return 'windup';
    if (st.sub === 'go') {
      const ph = e.fightPhases && e.fightPhases.phases[st.phase], mv = ph && ph.moves[st.move % ph.moves.length];
      const kind = mv && mv.move;
      if (kind !== 'hunt' && kind !== 'wait') return 'attack';
    }
  }
  if (e.kind === 'sentry' && Number.isFinite(e.fireT) && e.fireT < ANIM_TIMING.sentryTelegraph && !(e.stunT > 0)) return 'windup';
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

// The one answer to "which frame does the game draw for this foe now, and is it hidden by the
// hurt blink?" The game (js/works/foes/roles.js) and every editor preview (Art, Enemies, Bosses)
// ask it, so a preview plays exactly what the game plays (ART-7).
//   { i, hide }  hide: an odd blink of a hit with no hurt frames (the foe is not drawn).
export function foeDrawFrame(sprite, e) {
  const n = sprite && Array.isArray(sprite.frames) ? sprite.frames.length : 0;
  if (!n || !e) return { i: 0, hide: false };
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
