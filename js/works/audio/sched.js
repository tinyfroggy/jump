// The Unending Works audio: the schedulers. Pure planning, no audio API: they turn events and
// director commands into timed voices, notes and gain automation. Two realisers play the plans:
// ./engine.js (Web Audio, lookahead) and ./offline.js (sample-exact mixing in Node or a page).
// Sharing the plan is what makes a review capture sound like the game.
//
// Times are seconds on the realiser's clock (AudioContext.currentTime, or the sim time offline).
// Buffers are referred to by key; `info(key)` -> { sec, loop } | null tells the planner whether a
// buffer is ready and how long it is (a sound whose buffer is not rendered yet is dropped).
import { SFX } from './sfx.js';
import { makeRng } from './rng.js';
import { compileCue, eventsBetween } from './score.js';
import { INSTRUMENTS, zoneOf, sampleKey } from './instruments.js';
import { spotSchedule, hasAmbience } from './ambience.js';
import { HALLS } from './halls.js';

export const VIEW = { w: 480, h: 270 };
export const sfxKey = (name, v) => `sfx:${name}:${v}`;
export const bedKey = room => `bed:${room}`;
export const spotKey = (room, i, v) => `spot:${room}:${i}:${v}`;
export const zoneKey = (inst, root) => `zone:${sampleKey(inst, root)}`;
export const hallKey = name => `hall:${name}`;

const db = x => Math.pow(10, x / 20);
const LATE = 0.08;  // s: transport notes older than this at advance() are skipped (stall recovery)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// --- effects: voices ------------------------------------------------------------------------------
// Families share a limit (footsteps never pile up; gunfire keeps headroom for foes and bosses).
export const FAMILY_LIMIT = { step: 3, gun: 6, boom: 4, blip: 3 };
export const GLOBAL_LIMIT = 28;
const STEAL_FADE = 0.015;
// Priority when the global limit is reached: higher survives.
const prio = (name, bus) => bus === 'ui' ? 3 : /^(cw_|reg_|clerk_|weigh_|matron_|abbess_|vesper_|scriv_|boss_|death|respawn|hurt|hazard)/.test(name) ? 3 : /_tele$/.test(name) ? 3 : /^step_|_idle$/.test(name) ? 0 : 1;

// Pan and attenuation from a world position and the camera (top-left) of a 480x270 view: inside
// the view it pans (at most 0.75), outside it fades with distance (gone by ~400 px off screen).
export function placeOf(x, y, cam) {
  if (!Number.isFinite(x) || !cam) return { pan: 0, att: 1 };
  const sx = x - cam.x, sy = (Number.isFinite(y) ? y : cam.y + VIEW.h / 2) - cam.y;
  const pan = clamp((sx - VIEW.w / 2) / (VIEW.w / 2), -1, 1) * 0.75;
  const dx = Math.max(0, -sx, sx - VIEW.w), dy = Math.max(0, -sy, sy - VIEW.h);
  const d = Math.hypot(dx, dy);
  return { pan, att: d <= 0 ? 1 : Math.exp(-d / 140) };
}

export function createVoices({ info, seed = 0xa11ce, globalLimit = GLOBAL_LIMIT, variants = null } = {}) {
  const rng = makeRng(seed);
  let active = [];            // { id, name, fam, bus, end, prio, loop }
  const last = new Map();     // name -> last trigger time
  const rr = new Map();       // name -> last variant
  const loops = new Map();    // key -> voice id
  let nextId = 1;
  const stats = { started: 0, dropped: 0, stolen: 0, gap: 0, peak: 0 };

  // ev: a Works event (./events.js). Returns { start: [voice], stop: [{ id, t, fade }] }.
  function plan(ev, now, cam) {
    const out = { start: [], stop: [] };
    const t = now + (ev.delay || 0);
    active = active.filter(v => v.loop || v.end > now);
    if (ev.name === 'stopLoop') {
      const id = loops.get(ev.key);
      if (id) { loops.delete(ev.key); out.stop.push({ id, t, fade: 0.06 }); active = active.filter(v => v.id !== id); }
      return out;
    }
    const name = ev.name === 'loop' ? ev.sfx : ev.name;
    const spec = SFX[name];
    if (!spec) return out;
    if (ev.name === 'loop' && loops.has(ev.key)) return out;
    // Rate limit (per name).
    const gap = spec.gap || 0;
    if (gap && last.has(name) && t - last.get(name) < gap) { stats.gap++; return out; }
    const n = (variants && variants(name)) || spec.n || 1;
    let v = Number.isInteger(ev.variant) ? ev.variant % n : 0;
    if (!Number.isInteger(ev.variant) && n > 1) {
      // Round robin without an immediate repeat.
      const prev = rr.has(name) ? rr.get(name) : -1;
      v = rng.int(n - 1);
      if (v >= prev && prev >= 0) v++;
    }
    const key = sfxKey(name, v), inf = info(key);
    if (!inf) { stats.dropped++; return out; }
    const bus = ev.bus || spec.bus || 'fx';
    const fam = spec.fam || (name === 'blip' ? 'blip' : null);
    const pitch = spec.pitch || 0;
    const rate = (ev.rate || 1) * Math.pow(2, (pitch ? rng.range(-pitch, pitch) : 0) / 12);
    const where = spec.pos === false || bus === 'ui' ? { pan: 0, att: 1 } : placeOf(ev.x, ev.y, cam);
    const gain = (ev.gain === undefined ? 1 : ev.gain) * where.att;
    if (gain < 0.004) { stats.dropped++; return out; }
    const loop = !!spec.loop && ev.name === 'loop';
    let end = loop ? Infinity : t + inf.sec / rate, env = null;
    if (spec.shaped && ev.dur > 0) {
      // A telegraph lasts exactly as long as the simulation's: it swells from a whisper to full
      // over `dur` and is gone 25 ms after (the attack itself is the simulation's own event).
      const d = ev.dur;
      env = [[0, 0], [0.01, 0.28], [d * 0.55, 0.55], [Math.max(0.02, d - 0.012), 1], [d + 0.025, 0]];
      end = t + d + 0.03;
    }
    const p = prio(name, bus);
    // Name limit: steal the oldest of the same name.
    const same = active.filter(a => a.name === name);
    if (spec.lim && same.length >= spec.lim) steal(same[0], t, out);
    if (fam && FAMILY_LIMIT[fam]) {
      const fs = active.filter(a => a.fam === fam);
      if (fs.length >= FAMILY_LIMIT[fam]) steal(fs[0], t, out);
    }
    if (active.length >= globalLimit) {
      // Oldest voice of the lowest priority below ours; if none, the new sound is the one dropped.
      let victim = null;
      for (const a of active) if (a.prio <= p && (!victim || a.prio < victim.prio)) victim = a;
      if (!victim) { stats.dropped++; return out; }
      steal(victim, t, out);
    }
    const id = nextId++;
    const voice = { id, key, name, bus, t, rate, gain, pan: where.pan, loop, env, end, sec: inf.sec };
    active.push({ id, name, fam, bus, end, prio: p, loop });
    stats.peak = Math.max(stats.peak, active.length);
    last.set(name, t);
    rr.set(name, v);
    if (loop) loops.set(ev.key, id);
    stats.started++;
    out.start.push(voice);
    return out;
  }
  function steal(a, t, out) {
    active = active.filter(x => x !== a);
    for (const [k, id] of loops) if (id === a.id) loops.delete(k);
    out.stop.push({ id: a.id, t, fade: STEAL_FADE });
    stats.stolen++;
  }
  // Stop everything (pause / leaving the Works).
  function stopAll(t, fade = 0.08) {
    const out = { start: [], stop: active.map(a => ({ id: a.id, t, fade })) };
    active = [];
    loops.clear();
    return out;
  }
  return { plan, stopAll, stats, count: now => active.filter(v => v.loop || v.end > now).length };
}

// --- music: the transport ---------------------------------------------------------------------------
// A segment is one playing cue: { id, name, c (compiled), start (time of unit 0), sched (next unit
// to schedule), noteUntil (no onsets after), endAt (removed after), main, sting }.
// Output of advance(): notes { t, dur, rel, midi, vel, inst, key, rate, seg, stem } and gain
// automation { seg, stem?, t, g, ramp } (linear ramp to g ending at t + ramp), and seg lifecycle
// { op: 'seg', seg, hall, stems } / { op: 'end', seg }.
const MAX_WAIT = 6;
const PAUSE_FADE = 0.12;

export function createTransport({ compile = compileCue } = {}) {
  const cache = new Map();
  const C = name => { if (!cache.has(name)) cache.set(name, compile(name)); return cache.get(name); };
  let segs = [], nextSeg = 1, level = 'calm', pausedAt = -1;
  let pending = { autos: [], ops: [] }, resumed = [];
  const clipNote = (s, e, t, offset) => ({ t, dur: e.dur * s.c.secPerUnit, rel: 0, midi: 0, vel: 1, inst: 'clip', key: e.key, rate: 1, seg: s.id, stem: e.stem, one: true, clip: true, offset });

  const mixOf = (c, lv) => c.cue.mix[lv] || c.cue.mix.combat || c.cue.mix.alert || c.cue.mix.calm || {};
  const main = () => segs.filter(s => s.main && s.endAt === Infinity).pop() || null;

  function newSeg(name, start, { main: isMain = true, sting = false } = {}) {
    const c = C(name);
    const s = { id: nextSeg++, name, c, start, sched: 0, noteUntil: Infinity, endAt: c.once ? start + c.length * c.secPerUnit + 6 : Infinity, main: isMain, sting };
    segs.push(s);
    pending.ops.push({ op: 'seg', seg: s.id, hall: c.cue.hall, wet: c.clip ? 0 : (HALLS[c.cue.hall] || HALLS.hall).wet, stems: c.stems, name, t: start });
    const m = mixOf(c, sting ? 'calm' : level);
    for (const st of c.stems) pending.autos.push({ seg: s.id, stem: st, t: start, g: m[st] === undefined ? 1 : m[st], ramp: 0 });
    return s;
  }
  function fadeOut(s, t, fade) {
    pending.autos.push({ seg: s.id, t, g: 0, ramp: Math.max(0.02, fade), from: true });
    s.noteUntil = Math.min(s.noteUntil, t);
    s.endAt = t + Math.max(0.02, fade) + 0.05;
  }
  // The next boundary of a segment at or after `now`: 'bar' or 'phrase' (in units).
  function boundary(s, now, kind) {
    const spu = s.c.secPerUnit, bar = s.c.unitsPerBar, ph = bar * (s.c.cue.phrase || 4);
    const u = Math.max(0, (now - s.start) / spu) + 0.25;
    const at = k => s.start + Math.ceil(u / k) * k * spu;
    if (kind === 'phrase') { const t = at(ph); if (t - now <= MAX_WAIT) return t; kind = 'bar'; }
    if (kind === 'bar') { const t = at(bar); if (t - now <= MAX_WAIT) return t; }
    return now;
  }

  function cmd(c, now) {
    if (c.type === 'pause') return pause(c.on, now);
    if (c.type === 'cue') {
      const m = main();
      const t0 = now + 0.04;
      if (m && m.name === c.name) return;
      const at = m ? boundary(m, t0, c.when) : t0;
      const fade = c.fade || 0;
      if (m) fadeOut(m, at, c.when === 'now' ? Math.max(0.05, fade) : fade);
      for (const s of segs) if (s !== m && s.main && s.endAt === Infinity) fadeOut(s, at, 0.2);
      const s = newSeg(c.name, at);
      // Fade in: danger cuts in (a few ms), the rest swell.
      const fin = c.when === 'now' ? Math.min(fade, 0.35) : Math.min(fade * 0.6, 1.5);
      if (fin > 0.02) {
        pending.autos.push({ seg: s.id, t: at, g: 0, ramp: 0 });
        pending.autos.push({ seg: s.id, t: at, g: 1, ramp: fin });
      } else pending.autos.push({ seg: s.id, t: at, g: 1, ramp: 0 });
    } else if (c.type === 'stop') {
      for (const s of segs) if (s.main && s.endAt === Infinity) fadeOut(s, now + 0.02, c.fade || 1);
    } else if (c.type === 'intensity') {
      level = c.level;
      const m = main();
      if (m) {
        const mix = mixOf(m.c, level);
        for (const st of m.c.stems) pending.autos.push({ seg: m.id, stem: st, t: Math.max(now, m.start), g: mix[st] === undefined ? 1 : mix[st], ramp: 1.5 });
      }
    } else if (c.type === 'sting') {
      const s = newSeg(c.name, now + 0.04, { main: false, sting: true });
      pending.autos.push({ seg: s.id, t: s.start, g: 1, ramp: 0 });
      const len = s.c.length * s.c.secPerUnit;
      if (c.duck) for (const m of segs) if (m.main && m.endAt === Infinity) {
        pending.autos.push({ seg: m.id, t: now, g: db(c.duck), ramp: 0.3 });
        pending.autos.push({ seg: m.id, t: now + Math.max(0.5, len - 1.5), g: db(c.duck), ramp: 0 });
        pending.autos.push({ seg: m.id, t: now + Math.max(0.5, len - 1.5), g: 1, ramp: 2 });
      }
    }
  }

  // Pause: the realiser fades the world buses (music, ambience, effects) out and back in; here every
  // segment's clock stops, and on resume moves on by the paused time: the notes not yet heard when
  // the fade closed are scheduled again.
  function pause(on, now) {
    if (on && pausedAt < 0) {
      pausedAt = now;
      for (const s of segs) {
        const u = (now + PAUSE_FADE - s.start) / s.c.secPerUnit;
        if (s.sched > u) s.sched = Math.max(0, Math.ceil(u));
        s.pauseU = (now - s.start) / s.c.secPerUnit;
      }
    } else if (!on && pausedAt >= 0) {
      const d = now - pausedAt;
      pausedAt = -1;
      for (const s of segs) {
        s.start += d;
        if (s.noteUntil !== Infinity) s.noteUntil += d;
        if (s.endAt !== Infinity) s.endAt += d;
        // A clip (a file-based cue, ./clips.js) is one long source: the realiser stops it at the
        // pause, so here every clip that was sounding (or already scheduled) comes back from where
        // it was, and the cue goes on exactly in time.
        if (s.c.clip && s.pauseU !== undefined) {
          const spu = s.c.secPerUnit, longest = Math.max(...Object.values(s.c.sections).flatMap(x => x.events.map(e => e.lenU)));
          for (const e of eventsBetween(s.c, Math.max(0, s.pauseU - longest), s.sched)) {
            if (!e.clip || e.u + e.lenU <= s.pauseU) continue;
            const at = s.start + Math.max(e.u, s.pauseU) * spu;
            if (at >= s.noteUntil || at >= s.endAt) continue;
            resumed.push(clipNote(s, e, at, Math.max(0, (s.pauseU - e.u) * spu)));
          }
        }
        s.pauseU = undefined;
      }
    }
  }

  // Schedule note onsets in [.., until). Returns { notes, autos, ops }.
  function advance(now, until) {
    const notes = [];
    if (pausedAt < 0 && resumed.length) { notes.push(...resumed); resumed = []; }
    if (pausedAt < 0) {
      for (const s of segs) {
        const spu = s.c.secPerUnit;
        const stopT = Math.min(until, s.noteUntil, s.endAt);
        const u1 = (stopT - s.start) / spu;
        if (u1 <= s.sched) continue;
        for (const e of eventsBetween(s.c, s.sched, u1)) {
          if (e.clip) {
            // A late clip (a stall, or a cue that waited for its files) joins in time, mid-file.
            const t = s.start + e.u * spu, late = Math.max(0, now - t);
            if (late < e.lenU * spu) notes.push(clipNote(s, e, t + late, late));
            continue;
          }
          // After a stall (the page froze, then caught up): the missed notes are dropped, not
          // played all at once.
          if (s.start + e.u * spu < now - LATE) continue;
          const z = zoneOf(e.inst, e.midi);
          const I = INSTRUMENTS[e.inst];
          notes.push({ t: s.start + e.u * spu, dur: e.dur * spu, rel: e.rel === undefined ? I.rel : e.rel, midi: e.midi, vel: e.vel, inst: e.inst, key: zoneKey(e.inst, z.root), rate: z.rate, seg: s.id, stem: e.stem, one: I.kind === 'one' });
        }
        s.sched = u1;
      }
    }
    const ops = pending.ops, autos = pending.autos;
    for (const s of segs) if (s.endAt + 8 < now) ops.push({ op: 'end', seg: s.id });
    segs = segs.filter(s => !(s.endAt + 8 < now));
    pending = { autos: [], ops: [] };
    notes.sort((a, b) => a.t - b.t);
    return { notes, autos, ops };
  }

  return { cmd, advance, get segs() { return segs; }, get paused() { return pausedAt >= 0; }, zonesFor: name => { const c = C(name); const m = new Map(); for (const sec of Object.values(c.sections)) for (const e of sec.events) { if (e.clip) continue; const z = zoneOf(e.inst, e.midi); m.set(zoneKey(e.inst, z.root), [e.inst, z.root]); } return m; } };
}

// --- ambience ----------------------------------------------------------------------------------------
// The room bed loops; spot sounds come from the room's deterministic schedule for this visit.
// Output of advance(): ops { op: 'bed', room, key, t, fade } and { op: 'level', t, g, ramp }, and
// spots { key, t, pan, gain }.
const SPOT_CHUNK = 60;

export function createAmbience({ info } = {}) {
  let room = null, entered = 0, chunk = 0, queue = [], pausedAt = -1;
  const visits = new Map();
  let pending = [];

  function fill() {
    const v = visits.get(room) || 0;
    for (const s of spotSchedule(room, v * 64 + chunk, SPOT_CHUNK)) queue.push({ ...s, t: entered + chunk * SPOT_CHUNK + s.t });
    chunk++;
  }
  function cmd(c, now) {
    if (c.type === 'ambience') {
      // A room with no ambience entry plays silence (bed key null), never a throw (W6-4).
      const next = c.room && hasAmbience(c.room) ? c.room : null;
      if (next === room) return;
      room = next;
      queue = [];
      if (room) { visits.set(room, (visits.get(room) || 0) + 1); entered = now; chunk = 0; fill(); }
      pending.push({ op: 'bed', room, key: room ? bedKey(room) : null, t: now, fade: c.fade || 2 });
    } else if (c.type === 'ambLevel') pending.push({ op: 'level', t: now, g: c.gain, ramp: 1.2 });
    else if (c.type === 'pause') {
      if (c.on && pausedAt < 0) pausedAt = now;
      else if (!c.on && pausedAt >= 0) {
        const d = now - pausedAt;
        pausedAt = -1;
        entered += d;
        for (const q of queue) q.t += d;
      }
    }
  }
  function advance(now, until) {
    const spots = [];
    if (room && pausedAt < 0) {
      while (entered + chunk * SPOT_CHUNK < until + SPOT_CHUNK) fill();
      while (queue.length && queue[0].t < until) {
        const s = queue.shift();
        if (s.t < now - 0.25) continue; // missed (a stall): skip rather than pile up
        const key = spotKey(room, s.index, s.variant);
        if (info && !info(key)) continue;
        spots.push({ key, t: Math.max(now, s.t), pan: s.pan, gain: 1 });
      }
    }
    const ops = pending;
    pending = [];
    return { ops, spots };
  }
  return { cmd, advance, get room() { return room; } };
}
