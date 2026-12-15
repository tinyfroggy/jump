// MV-04 play-test crash (Zen / Firefox): "AudioParam.setValueCurveAtTime: Can't add events during a
// curve" in the ambience bed fade, when a door was crossed and crossed back while the new room's
// bed was still fading in. Firefox refuses any automation event inside a running value curve;
// Chromium is more lenient, so the browser smoke never saw it. This fake context enforces the strict
// rule and drives the real engine through fast door crossings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../../../js/works/audio/engine.js';

function strictAudio() {
  const errors = [];
  let now = 0;
  const param = (v = 1) => {
    let ev = []; // { t, end } (end > t for a curve)
    const inCurve = t => ev.some(e => e.end > e.t && t >= e.t && t < e.end);
    const add = (t, end = t) => {
      if (inCurve(t) || (end > t && ev.some(e => e.t > t && e.t < end))) {
        const err = new Error("AudioParam.setValueCurveAtTime: Can't add events during a curve");
        errors.push(err);
        throw err;
      }
      ev.push({ t, end });
    };
    return {
      value: v, defaultValue: v,
      setValueAtTime(x, t) { add(t); return this; },
      linearRampToValueAtTime(x, t) { add(t); return this; },
      exponentialRampToValueAtTime(x, t) { add(t); return this; },
      setTargetAtTime(x, t) { add(t); return this; },
      setValueCurveAtTime(c, t, d) { add(t, t + d); return this; },
      cancelScheduledValues(t) { ev = ev.filter(e => e.t < t); return this; },
      // (no cancelAndHoldAtTime: Firefox has none)
    };
  };
  const node = extra => ({ connect: d => d, disconnect() {}, ...extra });
  class Ctx {
    constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = node(); }
    get currentTime() { return now; }
    createGain() { return node({ gain: param(1) }); }
    createDynamicsCompressor() { return node({ threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) }); }
    createStereoPanner() { return node({ pan: param(0) }); }
    createConvolver() { return node({ normalize: true, buffer: null }); }
    createBuffer(ch, len) { return { numberOfChannels: ch, length: len, duration: len / 48000, copyToChannel() {} }; }
    createBufferSource() { return node({ buffer: null, loop: false, playbackRate: param(1), start() {}, stop() {}, onended: null }); }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  return { Ctx, errors, advance: dt => { now += dt; } };
}

test('audio strict (Firefox rule): crossing doors back and forth during bed fades never throws', async () => {
  const A = strictAudio();
  const engine = createEngine();
  engine.attach(new A.Ctx());
  engine.want(['bed:A4', 'bed:A5'], 0);
  const until = Date.now() + 60000;
  while (engine.stats().buffers < 2 && Date.now() < until) await new Promise(r => setTimeout(r, 20));
  assert.ok(engine.stats().buffers >= 2, 'beds rendered');
  const snap = (room, t) => ({ mode: 'works', t, paused: false, room, district: 'A', ui: null, scene: null, fade: null, hp: 3, threat: 0, boss: null, ending: null, bossesDown: 0 });
  // Back and forth at several speeds: mid-fade-in, mid-fade-out, and settled.
  let t = 0;
  for (const hold of [3, 0.2, 0.5, 0.05, 1, 0.3, 2.5, 0.1, 0.1, 0.7]) {
    for (const room of ['A5', 'A4']) {
      for (let k = 0; k < Math.max(1, Math.round(hold * 60)); k++) {
        engine.frame(snap(room, t));
        A.advance(1 / 60); t += 1 / 60;
      }
    }
  }
  assert.deepEqual(A.errors.map(e => e.message), []);
});
