// The Unending Works audio: the Web Audio engine. It realises the plans of ./sched.js on an
// AudioContext: voices (AudioBufferSource -> Gain -> StereoPanner -> bus), score notes (looped
// sampler zones under per-segment / per-stem gains, sent to a ConvolverNode per hall), the room
// bed and its spot sounds. Buffers come from the Strudel-rendered files (./pack.js, audio/game/),
// fetched and decoded at load time; a key with no file falls back to the bank's procedural render
// in a module Worker (main-thread idle chunks without one). Kept in an LRU within a memory budget.
//
// Never touches the simulation: it receives Works events (./events.js, ./observer.js) and the
// observer's snapshot, and owns nothing but audio nodes. No Math.random anywhere.
import { SR } from './dsp.js';
import { renderKey, roomKeys, cueKeys, sfxKeys } from './bank.js';
import { busOf, SFX } from './sfx.js';
import { PACK } from './pack.js';
import { ROOMS } from './ambience.js';
import { compileCue, CUES } from './score.js';
import { compileClip, clipKeys, hasClipCue } from './clips.js';
import { createDirector } from './director.js';
import { createVoices, createTransport, createAmbience, hallKey } from './sched.js';
import { MIX, BUS_OF, BUSES, CEILING_DB, LOOKAHEAD, PAUSE, STEM_PAN, NOTE_ATTACK, Curve } from './mix.js';
import { onWorksAudio } from './settings.js';
import { DOORS } from '../room-maps.js';
import { isMusicTrack } from '../world/room-sound.js';
import { workerAllowed, workerOptions } from '../../core/inline-worker.js';

const MUSIC_RATE = 32000;            // Hz: decoded music (see the loader)
const BUDGET = 112 * 1024 * 1024;    // bytes of bed / spot / zone / music buffers kept (SFX and halls stay)
const MAX_NOTES = 72;                 // score notes sounding at once
const CUE_WAIT = 5;                   // s a cue may wait for its samples before starting anyway
const STING_WAIT = 1.2;
const STINGS = ['death', 'return', 'discovery', 'rest'];
const BOSS_FIRST = { counterweight: 'cw1', registrar: 'reg1', clerk: 'clerk1', weighmaster: 'weigh1', matron: 'matron1', abbess: 'abbess1', vesper: 'vesper1', scrivener: 'scriv1' };
// Safety (MV-04 play-test): every frame keeps the output open for WATCH_HOLD s. If the page stops
// calling frame() (a crash, a hang, a long stall), everything fades to silence over WATCH_FADE s
// instead of a loop (the wall slide, a bed, a held note) sounding on forever.
const WATCH_HOLD = 0.5, WATCH_FADE = 0.3, WATCH_BACK = 0.08;
const LATE_NOTE = 0.08;               // s: a score note this late (after a stall) is skipped, not crammed in
const LATE_SPOT = 0.25;
// --- the files ----------------------------------------------------------------------------------
// Where a bank key's sound lives: { file, gain, loop, lp } or null (no file: the procedural render).
const db = x => Math.pow(10, x / 20);
const bedOf = room => PACK.bed[room] || (ROOMS[room] && PACK.bed[Object.keys(PACK.bed).find(k => ROOMS[k] === ROOMS[room] || (ROOMS[k] && ROOMS[k].note === ROOMS[room].note))]) || null;
export function fileOf(key) {
  const [kind, a, b, c] = key.split(':');
  if (kind === 'sfx') { const v = PACK.sfx[a] && PACK.sfx[a][Number(b)]; return v ? { file: v[0], gain: v[2], loop: !!(SFX[a] && SFX[a].loop) } : null; }
  if (kind === 'bed') { const v = bedOf(a); return v ? { file: v[0], gain: 1, loop: true } : null; }
  if (kind === 'spot') {
    // A room's spot is its kind's file, at the room's level, softened by its distance.
    const def = ROOMS[a], sp = def && def.spots[Number(b)];
    const v = sp && PACK.spot[sp[0]] && PACK.spot[sp[0]][Number(c) % PACK.spot[sp[0]].length];
    return v ? { file: v[0], gain: v[2] * db(sp[2] + 3), loop: false, lp: 4300 - sp[3] * 2900 } : null;
  }
  if (kind === 'clip') return { file: key.slice(5), gain: 1, loop: false };
  return null;
}
// The URL of a file (beside the page's audio/game/), or the one-file build's inline copy.
const AUDIO_BASE = (() => { try { return new URL('../../../audio/game/', import.meta.url); } catch { return null; } })();
async function fetchFile(file) {
  const inline = globalThis.JUMP_AUDIO_INLINE && globalThis.JUMP_AUDIO_INLINE[file];
  if (inline) {
    const bin = atob(inline), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  const r = await fetch(new URL(file, AUDIO_BASE));
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r.arrayBuffer();
}
// One-pole low-pass in place (a spot's distance), the same on every browser.
function lowpassIn(x, fc, sr) {
  const k = 1 - Math.exp(-2 * Math.PI * fc / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); x[i] = y; }
}
// The number of variants a sound has: its files, else the recipe's.
export const variantsOf = name => (PACK.sfx[name] ? PACK.sfx[name].length : (SFX[name] && SFX[name].n) || 1);
export const sfxKeysOf = () => Object.keys(SFX).flatMap(n => Array.from({ length: variantsOf(n) }, (_, v) => `sfx:${n}:${v}`));
export const cueKeysOf = name => (hasClipCue(name) ? clipKeys(name) : cueKeys(name));
export const compileAny = name => (hasClipCue(name) ? compileClip(name) : compileCue(name));
// Files need a decoder and fetch (every browser); without them (Node, an old browser) the engine
// plays the procedural bank exactly as before.
// Files need a decoder, fetch (or the inline copy), and Opus in Ogg (older Safari has none): otherwise the whole game
// uses the procedural bank, music included (a music file that fails is not re-rendered).
const opusOk = () => {
  const A = globalThis.Audio;
  if (typeof A !== 'function') return true; // no media element to ask (a worker): let decoding decide
  try { return new A().canPlayType('audio/ogg; codecs=opus') !== ''; } catch { return true; }
};
// A page opened from file:// cannot fetch: there only the one-file build's inline copy works.
const reachable = () => !!globalThis.JUMP_AUDIO_INLINE || !(globalThis.location && globalThis.location.protocol === 'file:');
export const canPlayFiles = () => !!(globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext) && typeof fetch === 'function' && opusOk() && reachable();
const FILE_WAYS = { variants: variantsOf, sfxKeys: sfxKeysOf, cueKeys: cueKeysOf, compile: compileAny, hasCue: hasClipCue };
const BANK_WAYS = { variants: n => (SFX[n] && SFX[n].n) || 1, sfxKeys, cueKeys, compile: compileCue, hasCue: n => !!CUES[n] };

const NEIGHBOURS = {};
for (const [a, b] of DOORS) { (NEIGHBOURS[a] ||= []).push(b); (NEIGHBOURS[b] ||= []).push(a); }

// The bank on the page: raw renders arrive (worker or idle), become AudioBuffers once a context
// exists. Priorities: lower first.
function createLoader({ workerUrl, onReady, files }) {
  const raw = new Map(), queue = new Map(), inflight = new Set(), failed = new Set();
  // A key's file, unless files are off or this one failed (then the bank renders it, if it can).
  const fileFor = k => (files && !failed.has(k) ? fileOf(k) : null);
  let workers = [], seq = 0, idleBusy = false;
  const stats = { rendered: 0, renderMs: 0, firstAt: 0, worker: false, errors: 0, files: 0, fileErrors: 0 };
  try {
    if (workerUrl && workerAllowed(workerUrl)) {
      const n = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1));
      for (let i = 0; i < n; i++) {
        const w = new Worker(workerUrl, workerOptions(workerUrl));
        w.busy = false;
        w.onmessage = e => { w.busy = false; got(e.data); pump(); };
        w.onerror = () => { w.busy = false; stats.errors++; workers = workers.filter(x => x !== w); pump(); };
        workers.push(w);
      }
      stats.worker = workers.length > 0;
    }
  } catch { workers = []; }

  // Files: fetched and decoded (an OfflineAudioContext decodes before the page has sound).
  // Music decodes at 32 kHz (a decoded stereo minute is 15 MB instead of 23; the Opus files carry
  // little above 16 kHz at their bitrate), everything else at 48 kHz.
  const decoders = {};
  let filesBusy = 0;
  const FILES_AT_ONCE = 6;
  const decodeCtx = rate => {
    if (!(rate in decoders)) { const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; decoders[rate] = O ? new O(1, 1, rate) : null; }
    return decoders[rate];
  };
  function loadFile(key, f) {
    filesBusy++;
    inflight.add(key);
    const t = performance.now();
    fetchFile(f.file)
      .then(data => new Promise((res, rej) => { const d = decodeCtx(key.startsWith('clip:') ? MUSIC_RATE : 48000); if (!d) throw new Error('no decoder'); const p = d.decodeAudioData(data, res, rej); if (p && p.catch) p.catch(rej); }))
      .then(buf => {
        for (let c = 0; c < buf.numberOfChannels; c++) {
          const x = buf.getChannelData(c);
          if (f.lp) lowpassIn(x, f.lp, buf.sampleRate);
          if (f.gain !== 1) for (let i = 0; i < x.length; i++) x[i] *= f.gain;
        }
        stats.files++;
        stats.renderMs += performance.now() - t;
        if (!stats.firstAt) stats.firstAt = performance.now();
        inflight.delete(key);
        raw.set(key, { buf, loop: f.loop });
        onReady(key);
      })
      .catch(() => { inflight.delete(key); stats.errors++; stats.fileErrors++; failed.add(key); if (!key.startsWith('clip:')) queue.set(key, 0); })
      .finally(() => { filesBusy--; pump(); });
  }

  function got(m) {
    inflight.delete(m.key);
    if (m.error) { stats.errors++; return; }
    stats.rendered++;
    stats.renderMs += m.ms || 0;
    if (!stats.firstAt) stats.firstAt = performance.now();
    raw.set(m.key, { ch: m.ch, loop: m.loop, loopStart: m.loopStart, loopEnd: m.loopEnd });
    onReady(m.key);
  }
  function next() {
    let best = null, bp = Infinity;
    for (const [k, p] of queue) if (p < bp && !fileFor(k)) { bp = p; best = k; }
    if (best !== null) queue.delete(best);
    return best;
  }
  function pump() {
    // Keys with a file go to the decoder (a few at a time), the rest to the renderers.
    while (filesBusy < FILES_AT_ONCE) {
      let best = null, bp = Infinity;
      for (const [k, p] of queue) if (p < bp && fileFor(k)) { bp = p; best = k; }
      if (best === null) break;
      queue.delete(best);
      loadFile(best, fileFor(best));
    }
    for (const w of workers) {
      if (w.busy) continue;
      const key = next();
      if (key === null) return;
      w.busy = true;
      inflight.add(key);
      w.postMessage({ id: ++seq, key });
    }
    if (!workers.length && !idleBusy && queue.size) {
      // No worker: one key per idle slice (a bed is ~0.1-0.4 s of work, so the next waits a frame).
      idleBusy = true;
      const run = () => {
        idleBusy = false;
        const key = next();
        if (key === null) return;
        const t = performance.now();
        try { const b = renderKey(key); stats.renderMs += performance.now() - t; got({ key, ch: b.ch, loop: b.loop, loopStart: b.loopStart, loopEnd: b.loopEnd }); } catch { stats.errors++; }
        pump();
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 120 }); else setTimeout(run, 16);
    }
  }
  return {
    want(keys, p, has) {
      for (const k of keys) {
        if (has(k) || inflight.has(k)) continue;
        if (!queue.has(k) || queue.get(k) > p) queue.set(k, p);
      }
      pump();
    },
    take(key) { const r = raw.get(key); raw.delete(key); return r; },
    pending: () => queue.size + inflight.size,
    stats,
  };
}

export function createEngine({ workerUrl = null, files = canPlayFiles() } = {}) {
  const W = files ? FILE_WAYS : BANK_WAYS;
  let ac = null, nodes = null;
  const buffers = new Map();          // key -> { buf, loop, loopStart, loopEnd, sec, bytes, used, raw? }
  const director = createDirector();
  const voices = createVoices({ info: k => (buffers.has(k) ? buffers.get(k) : null), variants: W.variants });
  const transport = createTransport({ compile: W.compile });
  const clips = new Set();            // sounding music clips { src } (stopped at a pause)
  const ambience = createAmbience({ info: k => buffers.has(k) });
  const live = new Map();             // voice id -> { src, gain, curve, end }
  const segs = new Map();             // seg id -> { gain, send, stems, curves }
  const halls = new Map();            // hall -> ConvolverNode
  const holds = new Set();            // reasons the context is suspended
  let bed = null, wantBed = null, deferred = [], notes = 0, lastRoom = null;
  // Never evicted: the playing cue, the stings (death must not wait), the room's bed and spots.
  const protect = { cue: new Set(), sting: new Set(), room: new Set() };
  const isProtected = k => protect.cue.has(k) || protect.sting.has(k) || protect.room.has(k);
  const evictable = k => k.startsWith('bed:') || k.startsWith('zone:') || k.startsWith('spot:') || k.startsWith('clip:');
  const busCurve = {}, levels = { master: 1, music: 1, ambience: 1, effects: 1, ui: 1 };
  const ambCurve = new Curve(1);
  const stats = { notesDropped: 0, notesLate: 0, spotsLate: 0, voicesMissing: 0, lateMs: 0, watchTrips: 0 };
  let lastFrame = -1;

  const loader = createLoader({ workerUrl, files, onReady: key => adopt(key) });
  const has = k => buffers.has(k);

  // A render arrives: keep it raw until there is a context, then make the AudioBuffer.
  function adopt(key) {
    const r = loader.take(key);
    if (!r) return;
    const bytes = r.buf ? r.buf.length * r.buf.numberOfChannels * 4 : r.ch.reduce((n, c) => n + c.byteLength, 0);
    const e = r.buf
      ? { loop: r.loop, loopStart: 0, loopEnd: r.buf.duration * SR, sec: r.buf.duration, bytes, used: now(), raw: null, buf: r.buf, file: true }
      : { loop: r.loop, loopStart: r.loopStart, loopEnd: r.loopEnd, sec: r.ch[0].length / SR, bytes, used: now(), raw: r.ch, buf: null };
    buffers.set(key, e);
    if (ac) realise(e);
    evict();
    if (wantBed && wantBed.key === key) startBed(now(), 1.5);
  }
  function realise(e) {
    if (e.buf || !e.raw) return;
    const buf = ac.createBuffer(e.raw.length, e.raw[0].length, SR);
    e.raw.forEach((c, i) => buf.copyToChannel(c, i));
    e.buf = buf;
    e.raw = null;
  }
  function evict() {
    let total = 0;
    for (const [k, e] of buffers) if (evictable(k)) total += e.bytes;
    if (total <= BUDGET) return;
    const list = [...buffers].filter(([k]) => evictable(k) && !isProtected(k)).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of list) { if (total <= BUDGET) break; buffers.delete(k); total -= e.bytes; }
  }
  const now = () => (ac ? ac.currentTime : 0);
  // The watchdog (see WATCH_HOLD): open now, still open WATCH_HOLD s from now, then fade shut.
  function keepAlive(t) {
    const g = nodes.watch.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
    g.linearRampToValueAtTime(1, t + WATCH_BACK);
    g.setValueAtTime(1, t + WATCH_HOLD);
    g.linearRampToValueAtTime(0, t + WATCH_HOLD + WATCH_FADE);
  }

  // --- graph -------------------------------------------------------------------------------------
  function attach(ctx) {
    if (ac) return;
    ac = ctx;
    const master = ac.createGain();
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = CEILING_DB - 1.8; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    const watch = ac.createGain();
    master.connect(lim).connect(watch).connect(ac.destination);
    const bus = {}, hold = {};
    for (const b of BUSES) {
      bus[b] = ac.createGain();
      hold[b] = ac.createGain();
      bus[b].connect(hold[b]).connect(master);
      busCurve[b] = new Curve(1);
    }
    const ambLevel = ac.createGain();
    ambLevel.connect(bus.ambience);
    nodes = { master, lim, watch, bus, hold, ambLevel };
    keepAlive(ac.currentTime);
    for (const e of buffers.values()) realise(e);
    onWorksAudio(g => { Object.assign(levels, g); applyLevels(); });
    applyLevels();
  }
  function applyLevels() {
    if (!nodes) return;
    const t = ac.currentTime;
    nodes.master.gain.setTargetAtTime(MIX.master * levels.master, t, 0.03);
    for (const b of BUSES) nodes.bus[b].gain.setTargetAtTime(MIX[b] * levels[b], t, 0.03);
  }
  // Automation with the offline semantics (mix.js Curve): hold the value at t, ramp to g.
  function automate(param, curve, t, g, ramp) {
    t = Math.max(t, ac.currentTime);
    const v0 = curve.set(t, g, ramp);
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t); else param.cancelScheduledValues(t);
    param.setValueAtTime(v0, t);
    if (ramp > 0) param.linearRampToValueAtTime(g, t + ramp); else param.setValueAtTime(g, t);
  }
  const panner = pan => {
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; return p; }
    return ac.createGain();
  };

  // --- effects -----------------------------------------------------------------------------------
  function startVoice(v) {
    const e = buffers.get(v.key);
    if (!e || !e.buf) { stats.voicesMissing++; return; }
    e.used = now();
    const t = Math.max(v.t, ac.currentTime);
    const src = ac.createBufferSource(), g = ac.createGain(), p = panner(v.pan);
    src.buffer = e.buf;
    src.playbackRate.value = v.rate;
    if (v.loop) src.loop = true;
    const curve = new Curve(v.gain);
    if (v.env) {
      curve.p = [[-Infinity, v.env[0][1] * v.gain], ...v.env.map(([dt, k]) => [t + dt, k * v.gain])];
      g.gain.setValueAtTime(v.env[0][1] * v.gain, t);
      for (const [dt, k] of v.env.slice(1)) g.gain.linearRampToValueAtTime(k * v.gain, t + dt);
    } else g.gain.value = v.gain;
    src.connect(g).connect(p).connect(nodes.bus[BUS_OF[v.bus] || 'effects']);
    src.start(t);
    if (v.env) src.stop(t + v.env[v.env.length - 1][0] + 0.01);
    const rec = { src, g, curve };
    live.set(v.id, rec);
    src.onended = () => { live.delete(v.id); try { p.disconnect(); } catch { /* gone */ } };
  }
  function stopVoice(s) {
    const l = live.get(s.id);
    if (!l) return;
    const t = Math.max(s.t, ac.currentTime);
    automate(l.g.gain, l.curve, t, 0, s.fade);
    try { l.src.stop(t + s.fade + 0.01); } catch { /* already stopped */ }
  }

  // --- music -------------------------------------------------------------------------------------
  function hallNode(name) {
    if (halls.has(name)) return halls.get(name);
    const e = buffers.get(hallKey(name));
    if (!e || !e.buf) { loader.want([hallKey(name)], 0, has); return null; }
    const c = ac.createConvolver();
    c.normalize = false;
    c.buffer = e.buf;
    c.connect(nodes.bus.music);
    halls.set(name, c);
    return c;
  }
  function segOp(op) {
    if (op.op === 'seg') {
      const gain = ac.createGain(), send = ac.createGain();
      gain.connect(nodes.bus.music);
      send.gain.value = op.wet;
      gain.connect(send);
      const h = op.hall ? hallNode(op.hall) : null;
      if (h) send.connect(h);
      const stems = {}, curves = { gain: new Curve(1) };
      for (const st of op.stems) {
        const sg = ac.createGain(), pn = panner(STEM_PAN[st] || 0);
        sg.connect(pn).connect(gain);
        stems[st] = sg;
        curves[st] = new Curve(1);
      }
      segs.set(op.seg, { gain, send, stems, curves, hall: op.hall, h });
    } else if (op.op === 'end') {
      const s = segs.get(op.seg);
      if (s) { segs.delete(op.seg); setTimeout(() => { try { s.gain.disconnect(); s.send.disconnect(); } catch { /* gone */ } }, 200); }
    }
  }
  function segAuto(a) {
    const s = segs.get(a.seg);
    if (!s) return;
    if (a.stem) { if (s.stems[a.stem]) automate(s.stems[a.stem].gain, s.curves[a.stem], a.t, a.g, a.ramp); }
    else automate(s.gain.gain, s.curves.gain, a.t, a.g, a.ramp);
  }
  function startNote(n) {
    const s = segs.get(n.seg);
    if (!s) return;
    const e = buffers.get(n.key);
    if (!e || !e.buf) { stats.notesDropped++; loader.want([n.key], 1, has); return; }
    if (n.clip) return startClip(n, s, e);
    if (notes >= MAX_NOTES) { stats.notesDropped++; return; }
    if (n.t < ac.currentTime - LATE_NOTE) { stats.notesLate++; return; }
    if (!s.h && s.hall) { const h = hallNode(s.hall); if (h) { s.send.connect(h); s.h = h; } }
    e.used = now();
    const t = Math.max(n.t, ac.currentTime);
    if (n.t < ac.currentTime) stats.lateMs = Math.max(stats.lateMs, (ac.currentTime - n.t) * 1000);
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = e.buf;
    src.playbackRate.value = n.rate;
    if (e.loop) { src.loop = true; src.loopStart = e.loopStart / SR; src.loopEnd = e.loopEnd / SR; }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(n.vel, t + NOTE_ATTACK);
    src.connect(g).connect(s.stems[n.stem] || s.gain);
    src.start(t);
    if (!n.one) {
      const off = Math.max(t + NOTE_ATTACK, n.t + n.dur);
      g.gain.setValueAtTime(n.vel, off);
      g.gain.linearRampToValueAtTime(0, off + n.rel);
      src.stop(off + n.rel + 0.02);
    }
    notes++;
    src.onended = () => { notes--; try { g.disconnect(); } catch { /* gone */ } };
  }

  // A music clip: a whole section of one stem, sample-aligned with the others. No attack ramp (the
  // files loop seamlessly into each other); a late one starts mid-file, in time.
  function startClip(n, s, e) {
    e.used = now();
    const late = Math.max(0, ac.currentTime - n.t), off = n.offset + late;
    if (off >= e.buf.duration) return;
    const src = ac.createBufferSource();
    src.buffer = e.buf;
    src.connect(s.stems[n.stem] || s.gain);
    src.start(n.t + late, off);
    const rec = { src };
    clips.add(rec);
    src.onended = () => { clips.delete(rec); try { src.disconnect(); } catch { /* gone */ } };
  }

  // --- ambience ------------------------------------------------------------------------------------
  const COS = Float32Array.from({ length: 64 }, (_, i) => Math.cos(i / 63 * Math.PI / 2));
  const SIN = Float32Array.from({ length: 64 }, (_, i) => Math.sin(i / 63 * Math.PI / 2));
  function bedOp(op, t) {
    if (bed) {
      const b = bed;
      bed = null;
      const tt = Math.max(t, ac.currentTime);
      // The fade-out runs on its own gain node (b.out, never automated before), so it can start
      // while the fade-in curve on b.g is still running. Firefox throws "Can't add events during
      // a curve" if both are on one param (MV-04 play-test crash: crossing a door and back fast).
      b.out.gain.setValueCurveAtTime(COS, tt, Math.max(0.05, op.fade));
      try { b.src.stop(tt + op.fade + 0.05); } catch { /* gone */ }
    }
    wantBed = op.key ? { key: op.key, fade: op.fade } : null;
    if (op.key) startBed(t, op.fade);
  }
  function startBed(t, fade) {
    const e = wantBed && buffers.get(wantBed.key);
    if (!e || !e.buf || bed) return;
    e.used = now();
    const src = ac.createBufferSource(), g = ac.createGain(), out = ac.createGain();
    src.buffer = e.buf;
    src.loop = true;
    const tt = Math.max(t, ac.currentTime);
    g.gain.value = 0;
    g.gain.setValueCurveAtTime(SIN, tt, Math.max(0.05, fade));
    src.connect(g).connect(out).connect(nodes.ambLevel);
    src.start(tt);
    src.onended = () => { try { out.disconnect(); } catch { /* gone */ } };
    bed = { src, g, out, key: wantBed.key };
  }
  function startSpot(s) {
    const e = buffers.get(s.key);
    if (!e || !e.buf) return;
    if (s.t < ac.currentTime - LATE_SPOT) { stats.spotsLate++; return; }
    const src = ac.createBufferSource(), p = panner(s.pan), g = ac.createGain();
    src.buffer = e.buf;
    g.gain.value = s.gain;
    src.connect(g).connect(p).connect(nodes.ambLevel);
    src.start(Math.max(s.t, ac.currentTime));
    src.onended = () => { try { p.disconnect(); } catch { /* gone */ } };
  }

  // --- control -----------------------------------------------------------------------------------
  function apply(cmds, t) {
    for (const c of cmds) {
      if (c.type === 'cue' || c.type === 'sting') {
        const keys = W.cueKeys(c.name);
        loader.want(keys, c.type === 'sting' ? 0 : 1, has);
        if (c.type === 'cue') protect.cue = new Set(keys);
        if (!keys.every(has)) { deferred.push({ c, t, until: t + (c.type === 'sting' ? STING_WAIT : CUE_WAIT), keys }); continue; }
      }
      if (c.type === 'ambience' && c.room) {
        const keys = roomKeys(c.room);
        loader.want(keys, 0, has);
        protect.room = new Set(keys);
        // Neighbours: only their bed ahead of time (a spot that is late is simply skipped).
        for (const nb of NEIGHBOURS[c.room] || []) loader.want(roomKeys(nb).slice(0, 1), 4, has);
      }
      transport.cmd(c, t);
      ambience.cmd(c, t);
      if (c.type === 'pause') {
        for (const b of ['music', 'ambience', 'effects']) automate(nodes.hold[b].gain, busCurve[b], t, c.on ? 0 : 1, c.on ? PAUSE.out : PAUSE.in);
        if (c.on) for (const s of voices.stopAll(t + PAUSE.out, 0.02).stop) stopVoice(s);
        if (c.on) for (const k of clips) { try { k.src.stop(t + PAUSE.out + 0.01); } catch { /* gone */ } }
      }
    }
  }
  function pump(t) {
    if (deferred.length) {
      const keep = [];
      for (const d of deferred) {
        if (d.keys.every(has)) apply([d.c], t);
        else if (t >= d.until) { if (d.c.type === 'cue') apply([d.c], t); }
        else keep.push(d);
      }
      deferred = keep;
    }
    const m = transport.advance(t, t + LOOKAHEAD);
    for (const op of m.ops) segOp(op);
    for (const a of m.autos) segAuto(a);
    for (const n of m.notes) startNote(n);
    const a = ambience.advance(t, t + LOOKAHEAD);
    for (const op of a.ops) {
      if (op.op === 'bed') bedOp(op, op.t);
      else if (op.op === 'level') automate(nodes.ambLevel.gain, ambCurve, op.t, op.g, op.ramp);
    }
    for (const s of a.spots) startSpot(s);
  }

  return {
    attach,
    get context() { return ac; },
    // Start rendering before there is any sound: the title cue first, then the effects.
    preload(first = 'title') {
      // Interface sounds first (the title answers its very first key press), then the cue.
      loader.want(W.sfxKeys().filter(k => busOf(k.split(':')[1]) === 'ui'), 0, has);
      loader.want(W.cueKeys(first), 1, has);
      loader.want(W.sfxKeys(), 2, has);
      for (const s of STINGS) { const keys = W.cueKeys(s); loader.want(keys, 3, has); for (const k of keys) protect.sting.add(k); }
    },
    want(keys, p = 5) { loader.want(keys, p, has); },
    event(ev, cam) {
      if (!ac || ac.state === 'closed') return;
      const t = ac.currentTime;
      if (ev.music) { apply(director.music(ev.music, t), t); return; }
      const p = voices.plan(ev, t, cam);
      for (const s of p.stop) stopVoice(s);
      for (const v of p.start) startVoice(v);
    },
    frame(snap) {
      if (!ac || !nodes) return;
      const t = ac.currentTime;
      if (lastFrame >= 0 && t - lastFrame > WATCH_HOLD) stats.watchTrips++;
      lastFrame = t;
      keepAlive(t);
      if (snap.room && snap.room !== lastRoom) { lastRoom = snap.room; if (snap.boss || snap.room === 'B6' || snap.room === 'C8' || snap.room === 'C9') { const first = (snap.boss && BOSS_FIRST[snap.boss.name]) || (snap.room === 'B6' ? 'cw1' : 'reg1'); loader.want(W.cueKeys(first), 2, has); for (const n of [2, 3]) { const c = first.replace(/1$/, n); if (W.hasCue(c)) loader.want(W.cueKeys(c), 3, has); } } if (isMusicTrack(snap.music)) loader.want(W.cueKeys(snap.music), 2, has); }
      apply(director.update(snap, t), t);
      pump(t);
    },
    // Tab hidden / window blurred: the whole context sleeps (the clock stops with it).
    hold(reason, on) {
      if (!ac) return;
      if (on) holds.add(reason); else holds.delete(reason);
      if (holds.size && ac.state === 'running') ac.suspend().catch(() => {});
      else if (!holds.size && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    // Leaving The Unending Works: everything fades, the transport stops.
    silence() {
      if (!ac) return;
      const t = ac.currentTime;
      for (const s of voices.stopAll(t, 0.1).stop) stopVoice(s);
    },
    // Tooling: the watchdog's current level (1 open, 0 shut).
    watchLevel: () => (nodes ? nodes.watch.gain.value : null),
    stats() {
      let bytes = 0;
      for (const e of buffers.values()) bytes += e.bytes;
      return { ...stats, buffers: buffers.size, bytes, pending: loader.pending(), loader: loader.stats, voices: live.size, notes, cue: director.cue, level: director.level, voiceStats: voices.stats };
    },
  };
}
