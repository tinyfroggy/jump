// The Unending Works audio (MV-04): the simulation never hears the audio. The same scripted clips
// (tools/works/clip-scripts.mjs, the recorder's seed) replayed with audio off, routed to the Works
// engine (a review capture), routed with every bus muted, and with the legacy Web Audio path
// unlocked on a fake AudioContext give the identical world, step for step. And the original
// modes' sounds are the MV-04 baseline's, call for call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { CLIPS } = await import('../../../tools/works/clip-scripts.mjs');
const { recordWorks, SEED } = await import('../../../tools/works/replay.mjs');
const { createCapture } = await import('../../../tools/works/audio/capture.mjs');
const legacy = await import('../../../js/core/audio.js');
const { SFX } = await import('../../../js/works/audio/sfx.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BASELINE = '048c2ca'; // MV-04 baseline commit (before any audio work)

// --- a fake AudioContext that records every call and assignment -----------------------------------
// Each node is a proxy: reading an unknown property gives a recording "param" (callable, with its own
// properties); calls and assignments are logged with their arguments (numbers rounded).
function fakeAudio() {
  const log = [];
  const fmt = v => (typeof v === 'number' ? +v.toFixed(6) : v && v.__id ? `#${v.__id}` : Array.isArray(v) ? `[${v.length}]` : typeof v === 'object' && v ? (v.length !== undefined ? `<${v.length}>` : '{}') : String(v));
  let ids = 0;
  const node = (kind) => {
    const id = `${kind}${++ids}`;
    const target = function () {};
    const own = new Map([['__id', id]]);
    return new Proxy(target, {
      get(_, p) {
        if (own.has(p)) return own.get(p);
        if (p === 'then' || typeof p === 'symbol') return undefined;
        if (p === 'getChannelData') return (c) => { const k = `data${c}`; if (!own.has(k)) own.set(k, new Float32Array(own.get('len') || 0)); return own.get(k); };
        const sub = param(`${id}.${String(p)}`);
        own.set(p, sub);
        return sub;
      },
      set(_, p, v) { log.push(`${id}.${String(p)}=${fmt(v)}`); own.set(p, v); return true; },
      apply(_, __, args) { log.push(`${id}(${args.map(fmt).join(',')})`); return undefined; },
    });
  };
  const param = (name) => {
    const own = new Map();
    return new Proxy(function () {}, {
      get(_, p) {
        if (own.has(p)) return own.get(p);
        if (p === 'then' || typeof p === 'symbol') return undefined;
        const f = (...args) => { log.push(`${name}.${String(p)}(${args.map(fmt).join(',')})`); return f; };
        own.set(p, f);
        return f;
      },
      set(_, p, v) { log.push(`${name}.${String(p)}=${fmt(v)}`); own.set(p, v); return true; },
      // node.connect(dest) returns dest (so connect chains), like Web Audio.
      apply(_, __, args) { log.push(`${name}(${args.map(fmt).join(',')})`); return args[0] && args[0].__id ? args[0] : undefined; },
    });
  };
  class FakeAudioContext {
    constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.destination = node('dest'); }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    createGain() { return node('gain'); }
    createOscillator() { return node('osc'); }
    createBiquadFilter() { return node('filter'); }
    createBufferSource() { return node('src'); }
    createDynamicsCompressor() { return node('comp'); }
    createStereoPanner() { return node('pan'); }
    createBuffer(ch, len, sr) { const b = node('buf'); log.push(`createBuffer(${ch},${len},${sr})`); return b; }
  }
  return { log, FakeAudioContext, reset() { log.length = 0; ids = 0; } };
}

// --- the world, step by step -------------------------------------------------------------------------
const fnv = (h, v) => { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
function worldHash(h, w) {
  const p = w.player, r = w.works;
  h = fnv(h, `${p.x},${p.y},${p.vx},${p.vy},${p.grounded}`);
  for (const e of w.enemies || []) h = fnv(h, `${e.kind}:${e.x},${e.y},${e.hp},${!!e.dead}`);
  for (const b of w.bullets || []) h = fnv(h, `${b.x},${b.y}`);
  if (r) {
    h = fnv(h, `${r.roomId}|${r.hp}|${r.hits}|${r.deaths}|${r.fade && r.fade.kind}|${r.ui && r.ui.kind}`);
    if (r.boss) h = fnv(h, `${r.boss.st.state}|${r.boss.st.phase}|${r.boss.st.hp}`);
  }
  return h;
}
function replay(name, { capture = null, before = null } = {}) {
  const spec = CLIPS[name];
  let h = 2166136261;
  const trace = [];
  before && before();
  const R = recordWorks({
    name, start: spec.start, seed: SEED, script: spec.script, tail: spec.tail ?? 60,
    probe: (w, s) => { if (capture) capture.step(w); h = worldHash(h, w); if (s % 120 === 0) trace.push(h); },
  });
  return { hash: R.hash, steps: R.steps, world: h, trace, final: R.final, marks: R.marks.map(m => `${m.step}:${m.type}`) };
}

// js/core/audio.js makes its AudioContext once per process: one fake serves this file's first two tests.
const FAKE = fakeAudio();
const CLIPS_UNDER_TEST = ['a5-pistol', 'a4-death-rest', 'c3-hook', 'b6-counterweight', 'c8-registrar'];

test('the simulation is identical with audio off, on, muted and with the legacy path unlocked', () => {
  const fake = FAKE;
  for (const name of CLIPS_UNDER_TEST) {
    assert.ok(CLIPS[name], `clip ${name}`);
    // Off: no router, no AudioContext (Node).
    legacy.setPlayRouter(null);
    const off = replay(name);
    // On: every play() routed to the Works engine, the observer on every step, the director every frame.
    const on = createCapture();
    let A;
    try { A = replay(name, { capture: on }); } finally { on.close(); }
    // Muted: the same with every bus at 0.
    const mute = createCapture({ levels: { master: 0, music: 0, ambience: 0, effects: 0, ui: 0 } });
    let M;
    try { M = replay(name, { capture: mute }); } finally { mute.close(); }
    for (const [label, r] of [['on', A], ['muted', M]]) {
      assert.equal(r.hash, off.hash, `${name} ${label}: recording hash`);
      assert.equal(r.steps, off.steps, `${name} ${label}: steps`);
      assert.deepEqual(r.trace, off.trace, `${name} ${label}: world trace`);
      assert.equal(r.world, off.world, `${name} ${label}: world hash`);
      assert.deepEqual(r.final, off.final, `${name} ${label}: final state`);
      assert.deepEqual(r.marks, off.marks, `${name} ${label}: marks`);
    }
    // The capture heard the run (and only sounds that exist).
    assert.ok(on.log.length > 10, `${name}: ${on.log.length} events`);
    for (const e of on.log) if (!e.music) assert.ok(SFX[e.name] || e.name === 'loop' || e.name === 'stopLoop', `${name}: ${e.name}`);
    assert.deepEqual(mute.log, on.log, `${name}: muting changes no decision`);
    // Muted renders silence.
    if (name === 'a5-pistol') {
      const out = mute.session.render(4);
      assert.ok(out.L.every(v => v === 0) && out.R.every(v => v === 0), 'muted mix is silent');
    }
  }
  // Legacy: a (fake) AudioContext unlocked, no router: every legacy sound actually builds its graph,
  // and the world is still the same (the legacy noise has its own seeded stream).
  globalThis.AudioContext = fake.FakeAudioContext;
  legacy.unlockAudio();
  for (const name of CLIPS_UNDER_TEST.slice(0, 3)) {
    legacy.setPlayRouter(null);
    const off = replay(name);
    fake.reset();
    const L = replay(name);
    assert.ok(fake.log.length > 0, `${name}: legacy sounds played`);
    assert.equal(L.hash, off.hash, `${name} legacy: recording hash`);
    assert.equal(L.world, off.world, `${name} legacy: world hash`);
  }
  legacy.setPlayRouter(null);
});

test('the router decides: a router that takes a call silences the legacy sound, one that declines does not', () => {
  const fake = FAKE;
  globalThis.AudioContext = fake.FakeAudioContext;
  legacy.unlockAudio();
  const seen = [];
  legacy.setPlayRouter((name, opts) => { seen.push([name, opts]); return true; });
  fake.reset();
  legacy.play('jump', { ev: 'x' });
  assert.deepEqual(seen, [['jump', { ev: 'x' }]]);
  assert.equal(fake.log.length, 0, 'taken by the router: no legacy graph');
  legacy.setPlayRouter(() => false);
  legacy.play('jump');
  assert.ok(fake.log.length > 0, 'declined: the legacy sound plays');
  legacy.setPlayRouter(null);
});

test('the original modes sound exactly as in the MV-04 baseline (every legacy sound, call for call)', (t) => {
  let src;
  try { src = execFileSync('git', ['show', `${BASELINE}:js/core/audio.js`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { t.skip(`git or the baseline commit ${BASELINE} is not available`); return; }
  // The baseline module, loaded from a private copy (it has no imports).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jump-audio-baseline-'));
  const file = path.join(dir, 'audio-baseline.mjs');
  fs.writeFileSync(file, src);
  return import(pathToFileURL(file).href).then(async (base) => {
    const cur = await import(`../../../js/core/audio.js?fresh=${Date.now()}`);
    const names = [...src.matchAll(/^\s{2}(\w+): \(\) =>/gm)].map(m => m[1]);
    assert.ok(names.length >= 20, `${names.length} legacy sounds`);
    const run = (mod) => {
      const fake = fakeAudio();
      globalThis.AudioContext = fake.FakeAudioContext;
      mod.unlockAudio();
      const per = {};
      for (const n of names) { fake.reset(); mod.play(n); per[n] = fake.log.slice(); }
      // Levels: the same graph changes.
      fake.reset(); mod.setVolumes({ master: 0.5, sfx: 0.7, music: 0.2, ambient: 0.4, mute: false }); per.__volumes = fake.log.slice();
      fake.reset(); mod.setVolumes({ mute: true }); per.__mute = fake.log.slice();
      return per;
    };
    const a = run(base), b = run(cur);
    for (const n of names) {
      assert.ok(a[n].length >= 4, `legacy sound ${n} built no graph (${a[n].length} calls)`);
      assert.deepEqual(b[n], a[n], `legacy sound ${n} changed`);
    }
    assert.deepEqual(b.__volumes, a.__volumes, 'legacy volumes');
    assert.deepEqual(b.__mute, a.__mute, 'legacy mute');
    // music.js (the legacy score) is untouched.
    const music = execFileSync('git', ['show', `${BASELINE}:js/core/music.js`], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(fs.readFileSync(path.join(ROOT, 'js/core/music.js'), 'utf8'), music, 'js/core/music.js differs from the baseline');
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  });
});
