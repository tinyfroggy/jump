// The Unending Works audio (MV-04): the engine's pure parts. Rendering is deterministic and finite
// under the ceilings, every routed event has a sound, voices stay within their limits under rapid
// fire, telegraph sounds last exactly as long as the simulation's telegraph, the music director
// keeps its transition rules, the player's levels persist under the 'jump-mv:' namespace, and an
// offline mix of a dense boss fight at full levels stays under -1 dBTP.
// (The simulation-side guarantees are in audio-sim.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Storage for the settings tests, in the game's own namespace (the Node harness uses '').
class FakeStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  key(i) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
}
globalThis.localStorage = new FakeStorage();

const { renderKey, sfxKeys, roomKeys, cueKeys, ALL_CUES, createBank } = await import('../../../js/works/audio/bank.js');
const { SFX, SFX_NAMES } = await import('../../../js/works/audio/sfx.js');
const { route } = await import('../../../js/works/audio/events.js');
const { createVoices, FAMILY_LIMIT, GLOBAL_LIMIT } = await import('../../../js/works/audio/sched.js');
const { createDirector, HYST, FALL } = await import('../../../js/works/audio/director.js');
const { compileCue, CUE_NAMES } = await import('../../../js/works/audio/score.js');
const { createOfflineSession } = await import('../../../js/works/audio/offline.js');
const { INSTRUMENTS, renderZone, ZONE } = await import('../../../js/works/audio/instruments.js');
const { makeRng } = await import('../../../js/works/audio/rng.js');
const storage = await import('../../../js/core/storage.js');
const settings = await import('../../../js/works/audio/settings.js');
const { truePeak, clicks } = await import('../../../tools/works/audio/measure.mjs');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SR = 48000;
const peakOf = chs => chs.reduce((m, c) => { for (const v of c) m = Math.max(m, Math.abs(v)); return m; }, 0);
const finite = chs => chs.every(c => c.every(Number.isFinite));
const same = (a, b) => a.ch.length === b.ch.length && a.ch.every((c, i) => c.length === b.ch[i].length && c.every((v, k) => Object.is(v, b.ch[i][k])));

test('the audio RNG is seeded and never touches Math.random', () => {
  const real = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return real(); };
  try {
    const a = makeRng(42), b = makeRng(42);
    for (let i = 0; i < 100; i++) assert.equal(a(), b());
    renderKey('sfx:pistol:0');
    renderKey('zone:bell:72');
    renderKey(roomKeys('A2')[1]);
    compileCue('intake');
    assert.equal(calls, 0, 'rendering drew from Math.random');
  } finally { Math.random = real; }
  // No code line of the engine calls Math.random (comments may name it).
  const dir = path.join(ROOT, 'js/works/audio');
  for (const f of fs.readdirSync(dir)) {
    const code = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/Math\.random/.test(code), `${f} uses Math.random`);
  }
});

test('every buffer kind renders bit-identically twice', () => {
  const keys = [sfxKeys()[0], 'sfx:machinegun:3', 'sfx:cw_tele:2', 'sfx:reg_die:0', roomKeys('B2')[0], roomKeys('C4')[2], 'zone:ferrous:57', 'zone:choirO:45', 'hall:hall', ...cueKeys('cw2').slice(0, 3)];
  for (const k of keys) assert.ok(same(renderKey(k), renderKey(k)), `${k} differs between renders`);
  // A compiled cue is plain data, identical every time.
  for (const n of CUE_NAMES) assert.deepEqual(compileCue(n).sections, compileCue(n).sections);
});

test('every sound effect is finite, under full scale, free of DC, with soft edges', () => {
  let n = 0;
  for (const key of sfxKeys()) {
    const b = renderKey(key);
    assert.ok(finite(b.ch), `${key}: NaN / Inf`);
    const p = peakOf(b.ch);
    assert.ok(p > 0 && p <= 0.6, `${key}: peak ${p}`);
    for (const c of b.ch) {
      let s = 0; for (const v of c) s += v;
      assert.ok(Math.abs(s / c.length) < 0.01, `${key}: DC ${s / c.length}`);
      if (!b.loop) assert.ok(Math.abs(c[0]) < 0.01 && Math.abs(c[c.length - 1]) < 0.01, `${key}: hard edge`);
    }
    n++;
  }
  assert.ok(n >= 200, `only ${n} effect buffers`);
});

test('sustained instrument loops: zero-mean, seamless on the wrap and on the first pass through the loop start', () => {
  for (const [inst, I] of Object.entries(INSTRUMENTS)) {
    if (I.kind !== 'sus') continue;
    for (let root = 30; root <= 84; root += ZONE * 3) {
      const z = renderZone(inst, root), x = z.data, ls = Math.round(z.loopStart * SR), le = Math.round(z.loopEnd * SR);
      assert.ok(finite([x]), `${inst}:${root} non-finite`);
      // Zero-mean: a DC offset in a sustained loop sums across every note of a chord.
      let dc = 0; for (let i = ls; i < le; i++) dc += x[i];
      assert.ok(Math.abs(dc / (le - ls)) < 0.001, `${inst}:${root} DC ${dc / (le - ls)}`);
      // No interior step (the play-through, including loopStart).
      assert.deepEqual(clicks(x, SR, { abs: 0.05, ratio: 20 }), [], `${inst}:${root} has a step`);
      // The wrap is no sharper than the loop itself.
      let inner = 0;
      for (let i = ls + 2; i < le; i++) inner = Math.max(inner, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]));
      const wrap = Math.abs(x[ls] - 2 * x[le - 1] + x[le - 2]);
      assert.ok(wrap <= Math.max(inner, 1e-4), `${inst}:${root} wrap ${wrap} > ${inner}`);
    }
  }
});

test('every play() name in the game routes to sounds that exist', () => {
  const names = new Set();
  const walk = d => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.js')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/\bplay\(\s*(?:[^'"();]*\?\s*)?'(\w+)'(?:\s*:\s*'(\w+)')?/g)) { names.add(m[1]); if (m[2]) names.add(m[2]); }
    }
  };
  walk(path.join(ROOT, 'js'));
  assert.ok(names.size >= 25, `found ${names.size} names`);
  const ok = e => e.music || SFX[e.name] || (e.name === 'loop' && SFX[e.sfx]) || e.name === 'stopLoop';
  const salvager = { kind: 'wk_salvager', x: 100, y: 100, w: 16, h: 16, hp: 2 };
  const annotations = [null, { e: salvager }, { e: salvager, ev: 'death' }, { boss: 'cw' }, { boss: 'reg' }, { boss: 'cw', ev: 'phase' }, { boss: 'reg', ev: 'wake' }, { ev: 'hurt' }, { ev: 'hazard' }, { x: 10, y: 10 }];
  for (const n of names) {
    assert.ok(route(n, null).length > 0, `${n} has no Works sound`);
    for (const o of annotations) for (const e of route(n, o)) assert.ok(ok(e), `${n} ${JSON.stringify(o)} -> ${JSON.stringify(e)}: no such sound`);
  }
  // Every boss telegraph kind the simulation names has its own sound.
  for (const kind of ['sweep', 'sweepRivets', 'rivets', 'crush']) assert.ok(route('enemyCharge', { boss: 'cw', kind, dur: 1 }).some(e => e.name === 'cw_tele'), `cw ${kind}`);
  for (const kind of ['curtain', 'curtainFaces', 'scan', 'faces', 'tierCrush', 'tierSweep']) assert.ok(route('enemyCharge', { boss: 'reg', kind, dur: 1 }).some(e => e.name === 'reg_tele'), `reg ${kind}`);
});

test('foe material follows the attacker and the Crier warns once per volley', async () => {
  const { createObserver } = await import('../../../js/works/audio/observer.js');
  for (const foe of ['carrier', 'hanged', 'flayer', 'crier']) {
    const e = { kind: 'wk_' + foe, hp: 2, x: 24, y: 32 };
    for (const ev of ['hit', 'death']) {
      const [sound] = route('hurt', { e, ev });
      assert.equal(sound.name, foe + (ev === 'hit' ? '_hurt' : '_death'));
      assert.ok(SFX[sound.name]);
    }
    if (foe === 'hanged' || foe === 'flayer') assert.equal(route('enemyCharge', { e })[0].name, foe + '_tele');
  }
  const source = { kind: 'wk_crier', x: 24, y: 32, fireT: 0.65 };
  const world = { works: { roomId: 'C2' }, player: { x: 0, y: 0 }, enemies: [source] };
  const observer = createObserver(), events = [];
  for (const t of [0.65, 0.61, 0.59, 0.49]) {
    source.fireT = t;
    observer.step(world, {}, e => events.push(e.name));
  }
  assert.deepEqual(events, ['crier_tele']);
  const voices = createVoices({ info });
  const [fire] = route('turretFire', { source, x: 24, y: 32 });
  assert.equal(fire.name, 'crier_fire');
  const shots = [0, 1, 2].flatMap(() => voices.plan(fire, 1, { x: 0, y: 0 }).start);
  assert.equal(shots.length, 1);
});

const info = key => ({ sec: 0.6 });
const familyOf = fam => SFX_NAMES.filter(n => SFX[n].fam === fam);

test('voice limits hold under rapid fire (family, per name, global) and danger keeps priority', () => {
  const V = createVoices({ info });
  const active = new Map();
  const apply = (p, now) => { for (const s of p.stop) active.delete(s.id); for (const v of p.start) active.set(v.id, v); for (const [id, v] of active) if (!v.loop && v.t + v.sec / v.rate <= now) active.delete(id); };
  const guns = ['pistol', 'machinegun', 'sniper', 'rpg_fire', 'blast'];
  assert.ok(familyOf('gun').length >= 1, 'gun family');
  // 2 s of every gun fired every 5 ms, plus footsteps and blips: never more than the limits.
  for (let k = 0; k < 400; k++) {
    const t = k * 0.005;
    for (const g of guns) apply(V.plan({ name: g, x: 240, y: 135 }, t, { x: 0, y: 0 }), t);
    for (const fam of Object.keys(FAMILY_LIMIT)) {
      const c = [...active.values()].filter(v => SFX[v.name].fam === fam).length;
      assert.ok(c <= FAMILY_LIMIT[fam], `${fam} voices ${c} at ${t}`);
    }
    for (const n of guns) { const c = [...active.values()].filter(v => v.name === n).length; if (SFX[n].lim) assert.ok(c <= SFX[n].lim, `${n}: ${c} voices`); }
    assert.ok(active.size <= GLOBAL_LIMIT);
  }
  assert.ok(V.stats.stolen > 0 && V.stats.gap > 0, 'stealing and rate limiting both happened');

  // A flood of every effect: the global limit holds, and a boss telegraph still gets a voice.
  const W = createVoices({ info: () => ({ sec: 5 }) });
  const live = new Map();
  for (let k = 0; k < 200; k++) {
    const t = k * 0.01;
    const p = W.plan({ name: SFX_NAMES[k % SFX_NAMES.length], x: 240, y: 135, dur: 1 }, t, { x: 0, y: 0 });
    for (const s of p.stop) live.delete(s.id);
    for (const v of p.start) live.set(v.id, v);
    assert.ok(W.count(t) <= GLOBAL_LIMIT, `global ${W.count(t)}`);
  }
  const tele = W.plan({ name: 'cw_tele', dur: 0.8, variant: 0 }, 2.5, { x: 0, y: 0 });
  assert.equal(tele.start.length, 1, 'the telegraph was dropped under load');
});

test('a telegraph sound lasts exactly the simulation telegraph', () => {
  for (const dur of [0.35, 0.6, 1.25]) {
    const [ev] = route('enemyCharge', { boss: 'cw', kind: 'crush', dur });
    assert.equal(ev.dur, dur);
    const V = createVoices({ info });
    const { start: [v] } = V.plan(ev, 10, { x: 0, y: 0 });
    // Full level just before the attack, silent 25 ms after it.
    const end = v.env[v.env.length - 1], top = v.env[v.env.length - 2];
    assert.equal(top[1], 1);
    assert.ok(Math.abs(top[0] - (dur - 0.012)) < 1e-9, `peak at ${top[0]}`);
    assert.ok(Math.abs(end[0] - (dur + 0.025)) < 1e-9 && end[1] === 0, `ends at ${end[0]}`);
    for (let i = 1; i < v.env.length; i++) assert.ok(v.env[i][0] >= v.env[i - 1][0], 'envelope times rise');
  }
});

// A snapshot as the observer makes it (./observer.js snapshot()).
const snap = (o = {}) => ({ mode: 'works', room: 'A2', district: 'A', boss: null, ui: null, scene: null, fade: null, ending: null, threat: 0, paused: false, ...o });
const cmds = (D, s, t) => D.update(s, t);

test('music director: danger never waits, borders wait for agreement, calm comes back slowly', () => {
  const D = createDirector();
  let t = 0;
  // A run starts: the district cue after a short settle.
  for (; t < 1; t += 0.1) cmds(D, snap(), t);
  assert.equal(D.cue, 'intake');
  // A district border crossed and crossed back inside HYST: no switch.
  cmds(D, snap({ district: 'B', room: 'B1' }), t);
  cmds(D, snap({ district: 'B', room: 'B1' }), t + HYST * 0.5);
  cmds(D, snap(), t + HYST * 0.6);
  assert.equal(D.cue, 'intake');
  // Staying: the switch is asked for on a phrase.
  t += 1;
  let got = [];
  for (let u = 0; u <= HYST + 0.2; u += 0.1) got.push(...cmds(D, snap({ district: 'B', room: 'B1' }), t + u));
  const cue = got.find(c => c.type === 'cue');
  assert.ok(cue && cue.name === 'vertebrae' && cue.when === 'phrase', JSON.stringify(cue));
  t += HYST + 1;
  // A boss wakes: the cue changes in the same update, now, with a short fade.
  const boss = { name: 'counterweight', active: true, defeated: false, phase: 1 };
  got = cmds(D, snap({ district: 'B', room: 'B6', boss }), t);
  assert.deepEqual(got.filter(c => c.type === 'cue').map(c => [c.name, c.when]), [['cw1', 'now']]);
  got = cmds(D, snap({ district: 'B', room: 'B6', boss: { ...boss, phase: 2 } }), t + 0.01);
  assert.deepEqual(got.filter(c => c.type === 'cue').map(c => [c.name, c.when]), [['cw2', 'now']]);
  // Every shipped boss has a theme of its own (the Strudel overhaul): waking it switches now to its
  // first cue, and every cue it names exists (never an undefined cue).
  for (const [name, first] of [['weighmaster', 'weigh1'], ['matron', 'matron1'], ['abbess', 'abbess1'], ['scrivener', 'scriv1'], ['clerk', 'clerk1'], ['vesper', 'vesper1']]) {
    const Dm = createDirector();
    for (let u = 0; u < 1; u += 0.1) Dm.update(snap(), u);
    const gotBoss = Dm.update(snap({ boss: { name, active: true, defeated: false, phase: 1 } }), 2);
    assert.deepEqual(gotBoss.filter(c => c.type === 'cue').map(c => [c.name, c.when]), [[first, 'now']], name);
    for (let ph = 1; ph <= 3; ph++) {
      const D2 = createDirector();
      const c = D2.update(snap({ boss: { name, active: true, defeated: false, phase: ph } }), 0).find(x => x.type === 'cue');
      assert.ok(c && CUE_NAMES.includes(c.name), `${name} phase ${ph}: a real cue`);
    }
  }
  // A boss without a cue (an editor-made boss) never asks for an undefined cue: the room's music
  // keeps playing.
  {
    const Dm = createDirector();
    for (let u = 0; u < 1; u += 0.1) Dm.update(snap(), u);
    const before = Dm.cue;
    const gotMini = Dm.update(snap({ boss: { name: 'my_boss', active: true, defeated: false, phase: 1 } }), 2);
    assert.ok(!gotMini.some(c => c.type === 'cue'), 'editor boss: no cue change');
    assert.equal(Dm.cue, before, 'editor boss: keeps the room cue');
  }
  // Threat: up at once, down only after FALL s of calm.
  got = cmds(D, snap({ threat: 0.9, district: 'B', room: 'B6', boss: { ...boss, phase: 2 } }), t + 0.02);
  assert.equal(D.level, 'combat');
  cmds(D, snap({ threat: 0, district: 'B', room: 'B6', boss: { ...boss, phase: 2 } }), t + 0.1);
  cmds(D, snap({ threat: 0, district: 'B', room: 'B6', boss: { ...boss, phase: 2 } }), t + 0.1 + FALL - 0.2);
  assert.equal(D.level, 'combat');
  cmds(D, snap({ threat: 0, district: 'B', room: 'B6', boss: { ...boss, phase: 2 } }), t + 0.1 + FALL + 0.01);
  assert.equal(D.level, 'calm');
  // Death: the cue stops at once and the death sting plays.
  got = D.music('death', t + 6);
  assert.ok(got.some(c => c.type === 'stop') && got.some(c => c.type === 'sting' && c.name === 'death'));
  assert.equal(D.cue, null);
  // Pause holds the world and resumes it.
  assert.deepEqual(cmds(D, snap({ paused: true }), t + 7), [{ type: 'pause', on: true }]);
  assert.ok(cmds(D, snap(), t + 7.5).some(c => c.type === 'pause' && c.on === false));
});

test('cues: seamless loops and phrase-aligned forms', () => {
  for (const n of CUE_NAMES) {
    const c = compileCue(n);
    assert.ok(c.length > 0 && c.secPerUnit > 0, n);
    if (!c.once) assert.ok(c.loopStart >= 0 && c.loopStart < c.length, `${n}: loop start`);
    const bar = c.unitsPerBar, phrase = (c.cue.phrase || 4) * bar;
    for (const s of c.cue.form) assert.equal(c.sections[s].units % bar, 0, `${n}/${s}: whole bars`);
    if (!c.once) assert.equal((c.length - c.loopStart) % phrase, 0, `${n}: the loop is whole phrases`);
  }
  assert.ok(ALL_CUES.includes('title') && ALL_CUES.includes('ending0') && ALL_CUES.includes('ending1'));
});

test("the player's levels persist under the jump-mv: namespace and nowhere else", () => {
  storage.setStorageNs('jump-mv:');
  localStorage.clear();
  localStorage.setItem('works.audio.v1', JSON.stringify({ v: 1, levels: { master: 3 } })); // legacy-looking key: read-only seed
  settings.loadWorksAudio();
  assert.equal(settings.AUDIO.levels.master, 3, 'seeded from an unprefixed record (read-only)');
  settings.resetWorksAudio();
  assert.ok(settings.setLevel('music', 4));
  assert.ok(settings.toggleMute('effects'));
  settings.stepLevel('ui', 1, true);
  const rec = JSON.parse(localStorage.getItem('jump-mv:works.audio.v1'));
  assert.equal(rec.levels.music, 4);
  assert.equal(rec.mutes.effects, true);
  assert.equal(rec.levels.ui, settings.LEVEL_DEF.ui + 1);
  // The unprefixed key is never written; nothing else is written outside the namespace.
  assert.deepEqual(JSON.parse(localStorage.getItem('works.audio.v1')), { v: 1, levels: { master: 3 } });
  for (const k of localStorage.m.keys()) assert.ok(k === 'works.audio.v1' || k.startsWith('jump-mv:'), `wrote ${k}`);
  // A reload reads it back; bad values fall back to the defaults.
  settings.AUDIO.levels.music = 10;
  settings.loadWorksAudio();
  assert.equal(settings.AUDIO.levels.music, 4);
  assert.equal(settings.AUDIO.mutes.effects, true);
  assert.equal(settings.busGains().effects, 0);
  assert.ok(Math.abs(settings.busGains().music - 0.16) < 1e-12);
  localStorage.setItem('jump-mv:works.audio.v1', JSON.stringify({ v: 1, levels: { music: 99, master: -1, ui: 2.5 }, mutes: { music: 'yes' } }));
  settings.loadWorksAudio();
  assert.equal(settings.AUDIO.levels.music, settings.LEVEL_DEF.music);
  assert.equal(settings.AUDIO.levels.master, settings.LEVEL_DEF.master);
  assert.equal(settings.AUDIO.levels.ui, settings.LEVEL_DEF.ui);
  assert.equal(settings.AUDIO.mutes.music, false);
  // The menu rows: 5 levels, 5 mutes, restore; clamped by left / right, wrapped by confirm.
  const rows = settings.worksAudioRows();
  assert.equal(rows.length, 11);
  settings.setLevel('master', 10);
  rows[0].adjust(1);
  assert.equal(settings.AUDIO.levels.master, 10);
  rows[0].run();
  assert.equal(settings.AUDIO.levels.master, 0);
  // A bar can be set directly (mouse click / drag), no stepping through every level.
  assert.equal(rows[1].set(3), true);
  assert.equal(settings.AUDIO.levels.music, 3);
  // B5-2: unchanged is null (no save attempted), so the menu can tell a no-op drag
  // from a refused save (false); an invalid level is still refused with false.
  assert.equal(rows[1].set(3), null);
  assert.equal(rows[1].set(11), false);
  assert.equal(settings.AUDIO.levels.music, 3);
  rows[5].run();
  assert.equal(settings.AUDIO.mutes.master, true);
  assert.equal(settings.busGains().master, 0);
  rows[10].run();
  assert.deepEqual(settings.AUDIO.levels, settings.LEVEL_DEF);
  storage.setStorageNs(null);
});

test('a dense boss fight mixed at full levels stays under -1 dBTP with no NaN or clicks', () => {
  const bank = createBank();
  const full = { master: 1, music: 1, ambience: 1, effects: 1, ui: 1 };
  const s = createOfflineSession({ bank, levels: full });
  const cam = { x: 0, y: 0 };
  const boss = { name: 'registrar', active: true, defeated: false, phase: 3 };
  const sec = 8;
  for (let k = 0; k * 0.05 < sec; k++) {
    const t = k * 0.05;
    s.update({ mode: 'works', room: 'C8', district: 'C', boss, ui: null, scene: null, fade: null, ending: null, threat: 1, paused: false }, t);
    // Every gun, explosions, hits, the boss's telegraphs and blows, all at once.
    for (const n of ['pistol', 'machinegun', 'sniper', 'rpg_fire', 'blast', 'sword_hit', 'reg_clang', 'reg_hurt', 'boss_burst', 'hurt']) if (k % 2 === 0) s.event({ name: n, x: 240 + (k % 7) * 20, y: 135 }, t, cam);
    if (k % 20 === 0) s.event({ name: 'reg_tele', dur: 0.8, variant: 3 }, t, cam);
  }
  const out = s.render(sec + 1);
  assert.ok(finite([out.L, out.R]), 'NaN / Inf in the mix');
  const tp = Math.max(truePeak(out.L), truePeak(out.R));
  assert.ok(20 * Math.log10(tp) <= -1, `true peak ${(20 * Math.log10(tp)).toFixed(2)} dBTP`);
  assert.ok(out.stats.voices > 50, `${out.stats.voices} voices`);
});
