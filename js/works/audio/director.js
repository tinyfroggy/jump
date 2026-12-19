// The Unending Works audio: the music director. A pure state machine: it reads the observer's
// snapshot of the run (./observer.js) and the score events the router raises (./events.js
// { music }), and answers with transport commands. The same director drives the Web Audio engine
// and the offline renderer, so a review capture hears exactly the decisions the game makes.
//
// Commands:
//   { type: 'cue', name, when: 'now' | 'bar' | 'phrase', fade }   start a cue (the old one fades)
//   { type: 'stop', fade }                                          fade the cue out
//   { type: 'intensity', level: 'calm' | 'alert' | 'combat' }       stem levels of the cue's mix
//   { type: 'sting', name, duck }                                   a once-cue over the ducked cue
//   { type: 'ambience', room, fade }                                crossfade the room bed (null: none)
//   { type: 'ambLevel', gain }                                      ambience trim (boss, scenes)
//   { type: 'pause', on }                                           hold / release the world
//
// Rules (reports/mv04/AUDIO.md "Transitions"):
//   danger never waits: a boss waking, a boss phase and a death switch now;
//   anything else waits HYST seconds of agreement (no flapping at a district border), then moves
//   on the next phrase of the playing cue (or the next bar when the phrase is more than 6 s away);
//   intensity rises at once and falls only after FALL seconds of calm.
import { DISTRICT_MUSIC, isMusicTrack } from '../world/room-sound.js';
const DISTRICT_CUE = DISTRICT_MUSIC;
const BOSS_CUES = {
  counterweight: ['cw1', 'cw2'], registrar: ['reg1', 'reg2', 'reg3'], clerk: ['clerk1', 'clerk2'],
  weighmaster: ['weigh1', 'weigh2'], matron: ['matron1', 'matron2'], abbess: ['abbess1', 'abbess2'],
  vesper: ['vesper1', 'vesper2', 'vesper3'], scrivener: ['scriv1', 'scriv2'],
};
export const HYST = 2.5;
export const FALL = 4;
const STING_GAP = 8;        // s between discovery stings
const AFTER_BOSS = 7;       // s of silence after a boss falls (its death is the music)
const RETURN_HOLD = 2.6;    // s after the return sting before the cue comes back

export function createDirector() {
  let cur = null, want = null, wantSince = 0, level = 'calm', lowSince = -1;
  let dead = false, resumeAt = 0, silentUntil = 0, lastSting = -99, amb = undefined, ambGain = 1, paused = false;
  let bossKey = null;

  function target(s) {
    if (!s || s.mode === 'none') return { cue: null };
    if (s.mode === 'title') return { cue: 'title' };
    if (s.mode === 'other') return { cue: 'training' };
    if (s.ending !== null && s.ending !== undefined) return { cue: `ending${s.ending}`, when: 'bar', fade: 3 };
    if (s.scene === 'registrar') return { cue: null, fade: 2.5 };
    const B = s.boss;
    if (B && B.active && !B.defeated) {
      const list = BOSS_CUES[B.name] || [];
      const cue = list[Math.min(list.length, B.phase) - 1] || list[0];
      if (cue) return { cue, danger: true, fade: 0.35 };
      // A boss without a cue of its own (an editor-made boss) keeps the room's music.
    }
    if (s.ui === 'rest') return { cue: 'rest', when: 'bar', fade: 2 };
    if (s.scene === 'awakening') return { cue: null };
    // A new room's own music (the snapshot's `music`, resolved in ./observer.js) replaces its
    // district's cue; boss, rest, ending and title still win above. It reaches the switch below
    // through the same hysteresis and phrase crossfade a district border uses.
    return { cue: isMusicTrack(s.music) ? s.music : DISTRICT_CUE[s.district] || 'intake' };
  }

  function update(s, now) {
    const out = [];
    // Pause holds the world (the engine freezes the music clock and the ambience).
    if (!!s.paused !== paused) { paused = !!s.paused; out.push({ type: 'pause', on: paused }); }
    if (paused) return out;

    // Ambience: the room's bed, trimmed under bosses, scenes and death.
    const room = s.mode === 'works' ? s.room : null;
    if (room !== amb) { amb = room; out.push({ type: 'ambience', room, fade: 2 }); }
    const g = s.mode !== 'works' ? 1 : s.fade === 'death' ? 0.35 : s.boss && s.boss.active && !s.boss.defeated ? 0.5 : s.ui === 'scene' || s.ending !== null && s.ending !== undefined ? 0.6 : s.ui === 'dialog' ? 0.8 : 1;
    if (Math.abs(g - ambGain) > 1e-3) { ambGain = g; out.push({ type: 'ambLevel', gain: g }); }

    // A boss falling: its death is the sound, the music leaves room for it.
    const bk = s.boss ? `${s.boss.name}:${s.boss.active && !s.boss.defeated ? 'on' : s.boss.defeated ? 'down' : 'idle'}` : null;
    if (bk !== bossKey) {
      if (bossKey && bossKey.endsWith(':on') && bk && bk.endsWith(':down')) { silentUntil = now + AFTER_BOSS; if (cur) { cur = null; out.push({ type: 'stop', fade: 1.2 }); } }
      bossKey = bk;
    }

    const T = target(s);
    if (dead || now < resumeAt || now < silentUntil) return out;
    if (T.cue !== want) { want = T.cue; wantSince = now; }
    if (want !== cur) {
      const fresh = !cur;
      if (T.danger) switchTo(out, want, 'now', T.fade);
      else if (!want) { if (now - wantSince >= (T.fade ? 0 : HYST)) { cur = null; out.push({ type: 'stop', fade: T.fade || 3 }); } }
      else if (fresh && now - wantSince >= 0.4) switchTo(out, want, 'now', T.fade || 2.5);
      else if (!fresh && now - wantSince >= HYST) switchTo(out, want, T.when || 'phrase', T.fade || 2.5);
    }

    // Intensity follows the threat near the player: up at once, down after FALL s of calm.
    const lv = s.mode !== 'works' || s.ui === 'rest' ? 'calm' : s.threat >= 0.7 ? 'combat' : s.threat >= 0.3 ? 'alert' : 'calm';
    const rank = { calm: 0, alert: 1, combat: 2 };
    if (rank[lv] > rank[level]) { level = lv; lowSince = -1; out.push({ type: 'intensity', level }); }
    else if (rank[lv] < rank[level]) {
      if (lowSince < 0) lowSince = now;
      else if (now - lowSince >= FALL) { level = lv; lowSince = -1; out.push({ type: 'intensity', level }); }
    } else lowSince = -1;
    return out;
  }

  function switchTo(out, name, when, fade) {
    cur = name;
    out.push({ type: 'cue', name, when, fade });
    out.push({ type: 'intensity', level });
  }

  // Score events from the router: death, return (respawn), discovery, rest.
  function music(ev, now) {
    const out = [];
    if (ev === 'death') {
      dead = true;
      if (cur) out.push({ type: 'stop', fade: 0.25 });
      cur = null; want = null;
      out.push({ type: 'sting', name: 'death', duck: 0 });
    } else if (ev === 'return') {
      dead = false;
      resumeAt = now + RETURN_HOLD;
      out.push({ type: 'sting', name: 'return', duck: 0 });
    } else if (ev === 'discovery') {
      if (dead || now - lastSting < STING_GAP || (bossKey && bossKey.endsWith(':on'))) return out;
      lastSting = now;
      out.push({ type: 'sting', name: 'discovery', duck: -9 });
    }
    return out;
  }

  return { update, music, get cue() { return cur; }, get level() { return level; } };
}
