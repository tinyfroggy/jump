// The Room editor's Sound section (editor/rooms/ › Room panel): pick a new room's music and
// room sound, and hear each choice for a few seconds before keeping it. The choices and the
// rules for what the game then plays are js/works/world/room-sound.js; the previews are played with
// the game's own audio code — the score scheduler (js/works/audio/sched.js), the sample bank
// (./bank.js) and the room-sound renderer (./ambience.js) — on a small player owned by this
// file, so ▶ and ■ here never touch the game in the other tab. One preview plays at a time; it
// stops after 6 seconds, on ■, on a room change, and when the page is left.
import { h, toast } from '../shared/common.js';
import { MUSIC_TRACKS, AMBIENCE_BEDS, resolveMusic, resolveAmbience, districtMusic, musicName, ambienceName, isMusicTrack, isAmbienceBed } from '../../js/works/world/room-sound.js';
import { createTransport, bedKey, spotKey, hallKey } from '../../js/works/audio/sched.js';
import { renderKey, SR } from '../../js/works/audio/bank.js';
import { spotSchedule } from '../../js/works/audio/ambience.js';
import { MIX, STEM_PAN, NOTE_ATTACK, Curve } from '../../js/works/audio/mix.js';

export const PREVIEW_SEC = 6;

let ac = null;
const buffers = new Map();   // bank key -> { buf, loop, loopStart, loopEnd } (loop points in samples)
let current = null;          // the playing preview { kind, id, roomId, out, lim, sources, nodes, timer }
let gen = 0;                 // bumped by every stop, so a slow loading preview never starts after ■
let ambVisit = 0;            // spot sounds are scheduled per visit, like in the game

// Tooling (like window.JUMP.audio in the game): the preview state, for browser checks.
export function soundPreviewState() {
  return { playing: !!current, kind: current ? current.kind : null, id: current ? current.id : null, roomId: current ? current.roomId : null, context: ac ? ac.state : null };
}
if (typeof window !== 'undefined') window.JUMP_SOUND_PREVIEW = soundPreviewState;

function ensureCtx() {
  if (!ac) ac = new AudioContext();
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
const panNode = pan => {
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; return p; }
  return ac.createGain();
};
// The bank's rendered samples as an AudioBuffer, cached (a bed is a few MB; zones are small).
function bufferFor(key) {
  const hit = buffers.get(key);
  if (hit) { buffers.delete(key); buffers.set(key, hit); return hit; }
  const b = renderKey(key);
  const buf = ac.createBuffer(b.ch.length, b.ch[0].length, SR);
  b.ch.forEach((c, i) => buf.copyToChannel(c, i));
  const e = { buf, loop: b.loop, loopStart: b.loopStart || 0, loopEnd: b.loopEnd || b.ch[0].length };
  buffers.set(key, e);
  while (buffers.size > 60) buffers.delete(buffers.keys().next().value);
  return e;
}
// Gain automation with the engine's semantics (js/works/audio/engine.js automate).
function automate(param, curve, t, g, ramp) {
  t = Math.max(t, ac.currentTime);
  const v0 = curve.set(t, g, ramp);
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t); else param.cancelScheduledValues(t);
  param.setValueAtTime(v0, t);
  if (ramp > 0) param.linearRampToValueAtTime(g, t + ramp); else param.setValueAtTime(g, t);
}
// One preview's output: its own gain into a limiter into the speakers (the game's bus levels).
function previewOut(level) {
  const out = ac.createGain();
  out.gain.value = MIX.master * level;
  const lim = ac.createDynamicsCompressor();
  lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
  out.connect(lim).connect(ac.destination);
  return { out, lim };
}

function refreshRows() {
  if (typeof document === 'undefined') return;
  for (const el of document.querySelectorAll('.sound-row')) {
    const play = el.querySelector('.sound-play'), stop = el.querySelector('.sound-stop');
    const mine = !!current && current.kind === el.dataset.kind && current.roomId === el.dataset.room;
    const loading = el.dataset.loading === '1';
    if (play) {
      play.classList.toggle('playing', mine);
      play.disabled = loading;
    }
    if (stop) stop.disabled = !(mine || loading);
  }
}

export function stopSoundPreview(fade = 0.15) {
  gen++;
  if (!current) { refreshRows(); return; }
  const cur = current;
  current = null;
  clearTimeout(cur.timer);
  const t = ac.currentTime, f = Math.max(0.03, fade);
  try {
    cur.out.gain.cancelScheduledValues(t);
    cur.out.gain.setValueAtTime(cur.out.gain.value, t);
    cur.out.gain.linearRampToValueAtTime(0, t + f);
  } catch { /* already gone */ }
  for (const s of cur.sources) { try { s.stop(t + f + 0.05); } catch { /* already stopped */ } }
  setTimeout(() => {
    for (const n of cur.nodes) { try { n.disconnect(); } catch { /* gone */ } }
    try { cur.out.disconnect(); cur.lim.disconnect(); } catch { /* gone */ }
  }, (f + 0.2) * 1000);
  refreshRows();
}

// A music preview: the first PREVIEW_SEC seconds of the cue, played by the game's transport
// (js/works/audio/sched.js) from the game's sample bank, stems and hall included.
function startMusic(cue, t0) {
  const { out, lim } = previewOut(MIX.music);
  const nodes = [out, lim], sources = new Set(), segs = new Map();
  const tr = createTransport();
  tr.cmd({ type: 'cue', name: cue, when: 'now', fade: 0.45 }, t0);
  const plan = tr.advance(t0, t0 + PREVIEW_SEC);
  for (const op of plan.ops) {
    if (op.op !== 'seg') continue;
    const gain = ac.createGain();
    gain.connect(out);
    const send = ac.createGain();
    send.gain.value = op.wet;
    gain.connect(send);
    const hall = ac.createConvolver();
    hall.normalize = false;
    hall.buffer = bufferFor(hallKey(op.hall)).buf;
    send.connect(hall).connect(out);
    nodes.push(gain, send, hall);
    const stems = {}, curves = { gain: new Curve(1) };
    for (const st of op.stems) {
      const sg = ac.createGain(), pn = panNode(STEM_PAN[st] || 0);
      sg.connect(pn).connect(gain);
      stems[st] = sg;
      curves[st] = new Curve(1);
      nodes.push(sg, pn);
    }
    segs.set(op.seg, { gain, stems, curves });
  }
  for (const a of plan.autos) {
    const s = segs.get(a.seg);
    if (!s) continue;
    if (a.stem) { if (s.stems[a.stem]) automate(s.stems[a.stem].gain, s.curves[a.stem], a.t, a.g, a.ramp); }
    else automate(s.gain.gain, s.curves.gain, a.t, a.g, a.ramp);
  }
  for (const n of plan.notes) {
    const s = segs.get(n.seg);
    if (!s) continue;
    const e = bufferFor(n.key);
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = e.buf;
    src.playbackRate.value = n.rate;
    if (e.loop) { src.loop = true; src.loopStart = e.loopStart / SR; src.loopEnd = e.loopEnd / SR; }
    const t = Math.max(n.t, t0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(n.vel, t + NOTE_ATTACK);
    if (!n.one) {
      const off = Math.max(t + NOTE_ATTACK, n.t + n.dur);
      g.gain.setValueAtTime(n.vel, off);
      g.gain.linearRampToValueAtTime(0, off + n.rel);
      try { src.stop(off + n.rel + 0.02); } catch { /* gone */ }
    }
    src.connect(g).connect(s.stems[n.stem] || s.gain);
    sources.add(src);
    nodes.push(g);
    src.onended = () => { sources.delete(src); try { g.disconnect(); } catch { /* gone */ } };
    src.start(t);
  }
  return { out, lim, sources, nodes };
}

// A room-sound preview: the bed of the chosen room (plus its spot sounds in the first
// PREVIEW_SEC seconds), rendered exactly as the game renders it (./ambience.js via the bank).
function startAmbience(room, t0) {
  const { out, lim } = previewOut(MIX.ambience);
  const nodes = [out, lim], sources = new Set();
  const src = ac.createBufferSource();
  src.buffer = bufferFor(bedKey(room)).buf;
  src.loop = true;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(1, t0 + 0.8);
  src.connect(g).connect(out);
  sources.add(src);
  nodes.push(g);
  src.start(t0);
  for (const s of spotSchedule(room, ambVisit, PREVIEW_SEC)) {
    const sp = ac.createBufferSource();
    sp.buffer = bufferFor(spotKey(room, s.index, s.variant)).buf;
    const sg = ac.createGain(), pn = panNode(s.pan);
    sp.connect(sg).connect(pn).connect(out);
    sources.add(sp);
    nodes.push(sg, pn);
    sp.onended = () => { sources.delete(sp); try { sg.disconnect(); } catch { /* gone */ } };
    sp.start(t0 + s.t);
  }
  ambVisit++;
  return { out, lim, sources, nodes };
}

async function playPreview(rowEl, playBtn, kind, id, roomId) {
  if (rowEl.dataset.loading === '1') return;
  stopSoundPreview(0.12);
  const myGen = gen;
  rowEl.dataset.loading = '1';
  playBtn.textContent = '…';
  refreshRows();
  // Let the "loading" mark paint before the first render (a new bed or track takes a moment).
  await new Promise(r => setTimeout(r, 40));
  try {
    if (myGen !== gen) return;
    ensureCtx();
    if (ac.state === 'suspended') await ac.resume().catch(() => {});
    if (myGen !== gen) return;
    const t0 = ac.currentTime + 0.12;
    const started = kind === 'music' ? startMusic(id, t0) : startAmbience(id, t0);
    current = { kind, id, roomId, ...started };
    // Fade the last seconds out, then stop everything (only one preview plays at a time).
    const out = current.out;
    out.gain.setValueAtTime(out.gain.value, t0 + PREVIEW_SEC - 0.7);
    out.gain.linearRampToValueAtTime(0, t0 + PREVIEW_SEC);
    current.timer = setTimeout(() => stopSoundPreview(0.12), PREVIEW_SEC * 1000 + 400);
  } catch (e) {
    if (myGen === gen) toast(`Could not play that sound: ${e.message || e}`, 4000);
  } finally {
    rowEl.dataset.loading = '';
    playBtn.textContent = '▶ Play';
    refreshRows();
  }
}

// One picker row: the label and its ▶ Play / ■ Stop buttons on one line, the choice list full
// width under them (the panel is narrow, so a choice list beside the buttons would cut the
// names off), and — while "Same as the district" is picked — a line naming that district sound.
function soundRow({ kind, label, roomId, def, fallbackId, fallbackLabel, options, onChange, onBeforeChange }) {
  const play = h('button', { class: 'sound-play', title: `Hear the first ${PREVIEW_SEC} seconds`, 'aria-label': `Play ${label}` }, '▶ Play');
  const stop = h('button', { class: 'sound-stop', title: 'Stop', 'aria-label': `Stop ${label}`, disabled: true, onclick: () => stopSoundPreview() }, '■ Stop');
  const now = h('div', { class: 'hint sound-now' }, fallbackLabel);
  const sel = h('select', { class: 'sound-select', title: label, 'aria-label': label, onchange: e => {
    if (onBeforeChange) onBeforeChange(); // the Room editor begins its undo step before the change
    if (kind === 'music') def.music = e.target.value || undefined;
    else def.ambience = e.target.value || undefined;
    now.hidden = !!e.target.value;
    stopSoundPreview();
    onChange();
  } }, ...options.map(o => h('option', { value: o.id, selected: o.id === (kind === 'music' ? (isMusicTrack(def.music) ? def.music : '') : (isAmbienceBed(def.ambience) ? def.ambience : '')) }, o.label)));
  now.hidden = !!sel.value;
  const rowEl = h('div', { class: 'sound-row', 'data-kind': kind, 'data-room': roomId },
    h('div', { class: 'row sound-head' }, h('label', {}, label), h('span', { class: 'grow' }, ''), play, stop),
    sel, now);
  play.onclick = () => playPreview(rowEl, play, kind, sel.value || fallbackId, roomId);
  return rowEl;
}

// The Sound section for the Room panel. `def` is a new room's editor data (null for a shipped
// room, which only reads its current sounds out loud); `onChange` marks the editor dirty.
export function buildSoundSection({ roomId, def, onChange, onBeforeChange = null }) {
  if (current && current.roomId !== roomId) stopSoundPreview(0.08);
  const root = h('div', { class: 'sound-sec' }, h('div', { class: 'sound-title' }, 'Sound'));
  if (!def) {
    const music = resolveMusic(roomId, null);
    root.append(
      h('div', { class: 'hint sound-readonly' }, `Music: ${musicName(music)} (from the game)`),
      h('div', { class: 'hint sound-readonly' }, `Ambience: ${roomId} · ${ambienceName(roomId)} (from the game)`));
    return root;
  }
  const bedFallback = resolveAmbience(roomId, {}, def.like);
  root.append(
    soundRow({
      kind: 'music', label: 'Music', roomId, def, fallbackId: districtMusic(roomId), onChange, onBeforeChange,
      fallbackLabel: `Same as the district — ${musicName(districtMusic(roomId))}`,
      options: [
        { id: '', label: 'Same as the district' },
        ...MUSIC_TRACKS.map(t => ({ id: t.id, label: t.name })),
      ],
    }),
    soundRow({
      kind: 'ambience', label: 'Ambience', roomId, def, fallbackId: bedFallback, onChange, onBeforeChange,
      fallbackLabel: `Same as the district — ${bedFallback} · ${ambienceName(bedFallback)}`,
      options: [
        { id: '', label: 'Same as the district' },
        ...AMBIENCE_BEDS.map(b => ({ id: b.id, label: `${b.id} · ${b.name}` })),
      ],
    }),
    h('div', { class: 'hint sound-note' }, def.like
      ? 'Press ▶ to hear a sound for 6 seconds. Ambience on “Same as the district” follows the Sounds choice above.'
      : 'Press ▶ to hear a sound for 6 seconds. A choice here replaces the district sound in this room only.'));
  return root;
}

if (typeof addEventListener === 'function') addEventListener('pagehide', () => stopSoundPreview(0.05));
