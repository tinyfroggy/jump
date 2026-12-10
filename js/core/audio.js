let ac = null;

export function unlockAudio() {
  if (ac) return;
  try { ac = new AudioContext(); } catch (e) { ac = null; }
}

function tone(freq, dur, type = 'square', vol = 0.08, slide = 0) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur);
}

function noise(dur, vol = 0.2, lowpass = 1200) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf;
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ac.destination);
  s.start();
}

const SOUNDS = {
  jump: () => tone(380, 0.08, 'square', 0.05, 250),
  airJump: () => tone(480, 0.1, 'square', 0.05, 400),
  wallJump: () => tone(520, 0.08, 'square', 0.05, 300),
  swap: () => tone(900, 0.04, 'square', 0.03),
  hurt: () => tone(180, 0.08, 'square', 0.06, -100),
  rocketFire: () => noise(0.15, 0.12, 2500),
  explosion: () => { noise(0.5, 0.35, 700); tone(90, 0.35, 'sine', 0.2, -50); },
  hookFire: () => tone(300, 0.1, 'sawtooth', 0.05, 400),
  hookLatch: () => tone(160, 0.08, 'square', 0.08),
  hookArrive: () => tone(200, 0.06, 'triangle', 0.08),
  hookGrab: () => tone(220, 0.1, 'square', 0.08, -80),
  pistol: () => tone(1400, 0.07, 'square', 0.05, -900),
  machinegun: () => { noise(0.05, 0.08, 2600); tone(260, 0.04, 'square', 0.03, -120); },
  slash: () => { noise(0.12, 0.1, 4000); tone(700, 0.08, 'triangle', 0.04, -400); },
  pickup: () => { tone(660, 0.08, 'square', 0.05); tone(990, 0.16, 'square', 0.04, 300); },
  checkpoint: () => tone(520, 0.18, 'triangle', 0.07, 260),
  portal: () => { tone(330, 0.4, 'sine', 0.08, 600); noise(0.3, 0.05, 3000); },
  menuMove: () => tone(700, 0.03, 'square', 0.025),
  menuSelect: () => tone(880, 0.06, 'square', 0.04, 200),
};

export function play(name) {
  if (ac) SOUNDS[name]();
}
