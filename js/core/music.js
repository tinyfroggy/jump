// Generated music and ambience (M4). Everything is synthesised at run time with Web Audio
// oscillators and noise; there are no recordings and nothing is copied from any existing piece.
// Never calls Math.random (gameplay draws from it): noise and variation use a private generator.
//
//   title    slow minor-key organ figure over a low drone (music bus)
//   zone     per-zone ambience bed (ambient bus) + a sparse motif every few bars (music bus)
//   silent   everything fades out (pause menu keeps the bed but drops the motif)
import { ZONES } from '../env/zones.js';
import { onAudio, audioBus } from './audio.js';

let ac = null, scene = null, timer = null, nextBar = 0, bar = 0, bed = null;
let seed = 0x2f6e2b1;
const rnd = () => {
  seed = (seed + 0x6D2B79F5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

// Per zone: root note, scale, bed character, motif voice.
const ZONE_SOUND = {
  gate: { root: 45, scale: [0, 2, 3, 5, 7, 8, 10], drone: 'triangle', noise: 500, noiseVol: 0.05, wave: 'triangle', clank: 0 },
  bellows: { root: 43, scale: [0, 2, 3, 5, 7, 9, 10], drone: 'sawtooth', noise: 300, noiseVol: 0.09, wave: 'square', clank: 0.4, breath: true },
  forge: { root: 40, scale: [0, 1, 3, 5, 7, 8, 10], drone: 'sawtooth', noise: 900, noiseVol: 0.08, wave: 'square', clank: 0.6 },
  slag: { root: 38, scale: [0, 1, 3, 5, 6, 8, 10], drone: 'sawtooth', noise: 220, noiseVol: 0.1, wave: 'triangle', clank: 0.2 },
  spire: { root: 47, scale: [0, 2, 3, 5, 7, 8, 11], drone: 'sine', noise: 1600, noiseVol: 0.03, wave: 'sine', clank: 0, bells: true },
  heart: { root: 36, scale: [0, 1, 3, 5, 6, 8, 9], drone: 'sawtooth', noise: 400, noiseVol: 0.07, wave: 'sawtooth', clank: 0.3 },
};
const TITLE = { root: 45, chords: [[0, 3, 7], [-4, 0, 3], [-9, -5, 0], [-2, 2, 5]] }; // i - VI - iv(ish) - VII

function noiseBuffer(sec) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * sec), ac.sampleRate), d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < d.length; i++) { b = b * 0.97 + (rnd() * 2 - 1) * 0.03; d[i] = b * 6; } // brown-ish
  return buf;
}

function note(bus, freq, t, dur, { type = 'triangle', vol = 0.05, attack = 0.02, release = 0.3, detune = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.setValueAtTime(detune, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function startBed(kind, zone) {
  stopBed();
  const bus = audioBus(kind === 'title' ? 'music' : 'ambient');
  if (!bus) return;
  const Z = kind === 'title' ? { root: TITLE.root - 12, drone: 'triangle', noise: 400, noiseVol: 0.025 } : ZONE_SOUND[zone] || ZONE_SOUND.gate;
  const out = ac.createGain(), t = ac.currentTime;
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(1, t + 1.5);
  out.connect(bus);
  const nodes = [];
  // Drone: two detuned oscillators through a low-pass, slowly breathing.
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 280;
  lp.connect(out);
  for (const d of [-7, 6]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = Z.drone;
    o.frequency.value = midi(Z.root - 12);
    o.detune.value = d;
    g.gain.value = 0.035;
    o.connect(g).connect(lp);
    o.start();
    nodes.push(o);
  }
  const lfo = ac.createOscillator(), lfoG = ac.createGain();
  lfo.frequency.value = Z.breath ? 0.22 : 0.07;
  lfoG.gain.value = Z.breath ? 160 : 60;
  lfo.connect(lfoG).connect(lp.frequency);
  lfo.start();
  nodes.push(lfo);
  // Air / machinery noise bed.
  const src = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  nf.type = 'bandpass';
  nf.frequency.value = Z.noise;
  nf.Q.value = 0.7;
  ng.gain.value = Z.noiseVol;
  src.connect(nf).connect(ng).connect(out);
  src.start();
  nodes.push(src);
  bed = { out, nodes };
}

function stopBed() {
  if (!bed) return;
  const { out, nodes } = bed, t = ac.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
  for (const n of nodes) { try { n.stop(t + 0.9); } catch { /* already stopped */ } }
  bed = null;
}

// One bar of music, scheduled ahead on the audio clock.
function scheduleBar(t) {
  const music = audioBus('music'), amb = audioBus('ambient');
  if (!music || !scene) return;
  if (scene.kind === 'title') {
    const ch = TITLE.chords[bar % TITLE.chords.length], beat = 0.62;
    for (let i = 0; i < 8; i++) {
      const n = TITLE.root + ch[i % 3] + (i >= 4 ? 12 : 0);
      note(music, midi(n), t + i * beat * 0.5, beat * 1.4, { type: 'triangle', vol: 0.03 + (i === 0 ? 0.015 : 0), release: 0.5 });
    }
    note(music, midi(TITLE.root - 12 + ch[0]), t, beat * 4, { type: 'sine', vol: 0.05, attack: 0.2, release: 1 });
    if (bar % 4 === 3) note(music, midi(TITLE.root + 24 + ch[2]), t + beat * 2, beat * 2.5, { type: 'sine', vol: 0.018, attack: 0.3, release: 1 });
    return beat * 4;
  }
  const Z = ZONE_SOUND[scene.zone] || ZONE_SOUND.gate, len = 4.8;
  // Machinery: distant clanks on the ambient bus.
  if (Z.clank && amb && rnd() < Z.clank) {
    const at = t + rnd() * len;
    note(amb, 90 + rnd() * 60, at, 0.18, { type: 'square', vol: 0.025, attack: 0.002, release: 0.15 });
    note(amb, 640 + rnd() * 300, at, 0.08, { type: 'triangle', vol: 0.012, attack: 0.002, release: 0.07 });
  }
  if (Z.bells && amb && rnd() < 0.35) note(amb, midi(Z.root + 24 + Z.scale[Math.floor(rnd() * 7)]), t + rnd() * len, 2.4, { type: 'sine', vol: 0.02, attack: 0.005, release: 2.2 });
  // Sparse motif: every other bar, three to five notes from the zone's scale.
  if (!scene.paused && bar % 2 === 0) {
    const n = 3 + Math.floor(rnd() * 3);
    let deg = Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      deg = Math.max(0, Math.min(6, deg + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 2))));
      note(music, midi(Z.root + 12 + Z.scale[deg]), t + 0.4 + i * 0.6, 0.9, { type: Z.wave, vol: Z.wave === 'square' || Z.wave === 'sawtooth' ? 0.012 : 0.025, release: 0.6 });
    }
  }
  return len;
}

function tick() {
  if (!ac || !scene) return;
  while (nextBar < ac.currentTime + 1.2) {
    const len = scheduleBar(Math.max(nextBar, ac.currentTime + 0.05));
    nextBar = Math.max(nextBar, ac.currentTime + 0.05) + (len || 4);
    bar++;
  }
}

// kind: 'title' | 'zone' | 'silent'. Cheap to call every frame (only acts on changes).
export function setMusicScene(kind, zone = null, paused = false) {
  zone = ZONES[zone]?.sound || zone;
  const id = `${kind}|${zone}`;
  if (scene && scene.id === id) { scene.paused = paused; return; }
  scene = kind === 'silent' ? null : { id, kind, zone, paused };
  if (!ac) return;
  if (!scene) { stopBed(); return; }
  startBed(kind, zone);
  bar = 0;
  nextBar = ac.currentTime + 0.3;
}

onAudio(ctx => {
  ac = ctx;
  if (scene) { const s = scene; scene = null; setMusicScene(s.kind, s.zone, s.paused); }
  if (!timer && typeof setInterval === 'function') timer = setInterval(tick, 200);
});
