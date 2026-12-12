let ac = null;
// M4 mixer: every sound goes through a bus (sfx / music / ambient) into the master gain.
// Levels 0..1 come from the player's settings (js/core/settings.js).
export const VOLUME = { master: 0.8, sfx: 1, music: 0.55, ambient: 0.7, mute: false };
const buses = {};
const listeners = [];
// The Unending Works routes its own sounds (js/works/audio/index.js): a router returning true has
// taken the call; otherwise the legacy sounds below play exactly as before.
let router = null;
export function setPlayRouter(fn) { router = fn; }

export function unlockAudio() {
  // A context made before any gesture (a controller press) starts suspended: the next key or click
  // wakes it.
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  try { ac = new AudioContext(); } catch (e) { ac = null; }
  if (!ac) return;
  buses.master = ac.createGain();
  buses.master.connect(ac.destination);
  for (const b of ['sfx', 'music', 'ambient']) {
    buses[b] = ac.createGain();
    buses[b].connect(buses.master);
  }
  applyVolumes();
  for (const fn of listeners) fn(ac);
}

// Called with the AudioContext once audio is unlocked (music / ambience start then).
export function onAudio(fn) {
  listeners.push(fn);
  if (ac) fn(ac);
}

export function audioBus(name) {
  return buses[name] || null;
}

export function setVolumes(v) {
  Object.assign(VOLUME, v);
  applyVolumes();
}

function applyVolumes() {
  if (!ac || !buses.master) return;
  const t = ac.currentTime;
  buses.master.gain.setTargetAtTime(VOLUME.mute ? 0 : VOLUME.master, t, 0.02);
  for (const b of ['sfx', 'music', 'ambient']) buses[b].gain.setTargetAtTime(VOLUME[b], t, 0.02);
}

function tone(freq, dur, type = 'square', vol = 0.08, slide = 0) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(buses.sfx || ac.destination);
  o.start(t);
  o.stop(t + dur);
}

// Noise from a private generator: sound never draws from Math.random (the simulation's stream).
let nseed = 0x6a09e667;
function nrand() {
  nseed = (nseed + 0x6D2B79F5) >>> 0;
  let t = nseed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function noise(dur, vol = 0.2, lowpass = 1200) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (nrand() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf;
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(buses.sfx || ac.destination);
  s.start();
}

const SOUNDS = {
  jump: () => tone(380, 0.08, 'square', 0.05, 250),
  airJump: () => tone(480, 0.1, 'square', 0.05, 400),
  wallJump: () => tone(520, 0.08, 'square', 0.05, 300),
  swap: () => tone(900, 0.04, 'square', 0.03),
  hurt: () => tone(180, 0.08, 'square', 0.06, -100),
  strawHit: () => { noise(0.07, 0.12, 900); tone(140, 0.07, 'triangle', 0.07, -60); },
  rocketFire: () => noise(0.15, 0.12, 2500),
  explosion: () => { noise(0.5, 0.35, 700); tone(90, 0.35, 'sine', 0.2, -50); },
  hookFire: () => tone(300, 0.1, 'sawtooth', 0.05, 400),
  hookLatch: () => tone(160, 0.08, 'square', 0.08),
  hookArrive: () => tone(200, 0.06, 'triangle', 0.08),
  hookGrab: () => tone(220, 0.1, 'square', 0.08, -80),
  pistol: () => tone(1400, 0.07, 'square', 0.05, -900),
  machinegun: () => { noise(0.05, 0.08, 2600); tone(260, 0.04, 'square', 0.03, -120); },
  slash: () => { noise(0.12, 0.1, 4000); tone(700, 0.08, 'triangle', 0.04, -400); },
  swordHit: () => { noise(0.06, 0.14, 1800); tone(240, 0.06, 'square', 0.06, -120); },
  pogo: () => { tone(520, 0.07, 'square', 0.05, 500); tone(1040, 0.09, 'triangle', 0.04, 300); },
  deflect: () => { tone(2400, 0.12, 'triangle', 0.07, -600); tone(3600, 0.08, 'square', 0.03, -1200); noise(0.05, 0.08, 9000); },
  sniper: () => { noise(0.18, 0.18, 5000); tone(1800, 0.12, 'sawtooth', 0.05, -1500); tone(110, 0.16, 'sine', 0.12, -40); },
  dry: () => tone(1800, 0.02, 'square', 0.02),
  turretFire: () => tone(340, 0.09, 'sine', 0.04, -160),
  playerHit: () => { tone(160, 0.14, 'sawtooth', 0.07, -90); noise(0.08, 0.08, 1500); },
  pickup: () => { tone(660, 0.08, 'square', 0.05); tone(990, 0.16, 'square', 0.04, 300); },
  checkpoint: () => tone(520, 0.18, 'triangle', 0.07, 260),
  portal: () => { tone(330, 0.4, 'sine', 0.08, 600); noise(0.3, 0.05, 3000); },
  // The First Trial (chapter enemies and boss)
  enemyCharge: () => tone(240, 0.22, 'sawtooth', 0.04, 420),
  enemyShot: () => tone(300, 0.1, 'sine', 0.05, -180),
  menuMove: () => tone(700, 0.03, 'square', 0.025),
  menuSelect: () => tone(880, 0.06, 'square', 0.04, 200),
};

// opts: annotations from the call site ({ e, ev, boss, kind, dur, x, y, ... }); only the Works
// router reads them.
export function play(name, opts) {
  if (router && router(name, opts)) return;
  if (ac && SOUNDS[name]) SOUNDS[name]();
}
