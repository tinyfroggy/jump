// The Strudel audio pack (audio/strudel/ -> tools/audio/strudel/render.mjs -> audio/game/ and
// js/works/audio/pack.js): every sound the game can ask for has a file, every file is there and is
// Ogg Opus, the measured levels have headroom with no silent or clicking file, and music made of
// files keeps time through phrase changes, pauses and stalls. Rendering needs a browser and is
// never run here; these checks read what the render wrote.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACK } from '../../../js/works/audio/pack.js';
import { SFX } from '../../../js/works/audio/sfx.js';
import { CUES, CUE_NAMES } from '../../../js/works/audio/score.js';
import { compileClip, clipKeys, hasClipCue } from '../../../js/works/audio/clips.js';
import { createTransport } from '../../../js/works/audio/sched.js';
import { canPlayFiles } from '../../../js/works/audio/engine.js';
import { fileOf, variantsOf, cueKeysOf } from '../../../js/works/audio/engine.js';
import { inventory } from '../../../tools/audio/strudel/inventory.mjs';
import { badAddedFile } from '../../../tools/works/personal.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const GAME = join(ROOT, 'audio/game');
const catalog = JSON.parse(fs.readFileSync(join(GAME, 'catalog.json'), 'utf8'));
const packFiles = () => [
  ...Object.values(PACK.sfx).flat().map(v => v[0]),
  ...Object.values(PACK.spot).flat().map(v => v[0]),
  ...Object.values(PACK.bed).map(v => v[0]),
  ...Object.values(PACK.cues).flatMap(c => c.sections.flatMap(s => Object.values(s.stems).map(v => v[0]))),
];

test('strudel pack: every effect, spot kind, room bed and music cue in the inventory has its files', () => {
  const inv = inventory();
  const missing = [
    ...inv.sfx.filter(s => !(PACK.sfx[s.id] && PACK.sfx[s.id].length)).map(s => `sfx:${s.id}`),
    ...inv.spot.filter(s => !(PACK.spot[s.id] && PACK.spot[s.id].length)).map(s => `spot:${s.id}`),
    ...inv.bed.filter(s => !PACK.bed[s.id]).map(s => `bed:${s.id}`),
    ...inv.music.filter(s => !PACK.cues[s.id]).map(s => `music:${s.id}`),
  ];
  assert.deepEqual(missing, [], `sounds with no file: ${missing.join(', ')}`);
  // The inventory is the game's own lists, so a new effect, room or cue joins it by itself.
  assert.deepEqual(inv.sfx.map(s => s.id).sort(), Object.keys(SFX).sort());
  assert.deepEqual(inv.music.map(s => s.id).sort(), Object.keys(CUES).sort());
  for (const n of CUE_NAMES) assert.ok(hasClipCue(n), `cue ${n} is made of files`);
});

test('strudel pack: every file exists, is Ogg Opus, and nothing in audio/game is left over', () => {
  const want = new Set(packFiles());
  for (const f of want) {
    assert.ok(badAddedFile(`audio/game/${f}`) === false, `${f} is a path the repo check allows`);
    const b = fs.readFileSync(join(GAME, f));
    assert.equal(b.subarray(0, 4).toString('latin1'), 'OggS', `${f} is an Ogg file`);
    assert.ok(b.subarray(0, 200).includes(Buffer.from('OpusHead')), `${f} holds Opus`);
  }
  const onDisk = fs.readdirSync(GAME, { withFileTypes: true }).filter(d => d.isDirectory())
    .flatMap(d => fs.readdirSync(join(GAME, d.name)).map(n => `${d.name}/${n}`));
  const orphans = onDisk.filter(f => !want.has(f));
  assert.deepEqual(orphans, [], `files no sound uses: ${orphans.join(', ')}`);
  // The catalog (the review dashboard's source) lists exactly the same files.
  assert.deepEqual(new Set(catalog.assets.flatMap(a => a.files.map(x => x.f))), want);
});

test('strudel pack: measured levels have headroom, no file is silent, loops close without a jump', () => {
  const bad = [];
  for (const a of catalog.assets) {
    for (const x of a.files) {
      if (!(x.peakDb <= -0.5)) bad.push(`${x.f}: peak ${x.peakDb} dB`);
      if (!(x.peakDb > -70)) bad.push(`${x.f}: silent (peak ${x.peakDb} dB)`);
      if (Math.abs(x.dc) > 0.01) bad.push(`${x.f}: DC offset ${x.dc}`);
      if (x.seam !== undefined && x.seam > 6) bad.push(`${x.f}: loop seam ${x.seam}`);
      // A one-shot is mostly sound; a music stem or a sparse spot may rest, but not for ever.
      if (a.kind === 'sfx' && x.sec > 0.3 && x.silent > 0.5) bad.push(`${x.f}: ${Math.round(x.silent * 100)}% silent`);
      // (A click of a few ms reads as silence by share; its peak above says it sounds.)
      if (x.sec > 0.3 && x.silent > 0.97) bad.push(`${x.f}: ${Math.round(x.silent * 100)}% silent`);
    }
    if (a.kind === 'sfx') for (const x of a.files) if (!SFX[a.id].loop && x.sec > 6) bad.push(`${x.f}: a ${x.sec} s effect`);
  }
  assert.deepEqual(bad, []);
});

test('strudel pack: loop sections last exactly their bars (a sting may ring shorter or past them)', () => {
  for (const [name, P] of Object.entries(PACK.cues)) {
    assert.ok(P.bpm > 20 && P.bpm < 240, `${name} tempo`);
    assert.ok(P.sections.length > 0, `${name} has sections`);
    assert.ok(P.once || P.sections.some(s => s.loop), `${name}: a cue that does not end loops a section`);
    for (const s of P.sections) {
      const want = s.bars * (P.beats || 4) * 60 / P.bpm;
      for (const [stem, [f, sec]] of Object.entries(s.stems))
        assert.ok(P.once ? sec > 0.3 && sec <= want + 12 : Math.abs(sec - want) < 0.002, `${name}/${s.id}/${stem} (${f}): ${sec} s, the bars are ${want.toFixed(3)} s`);
    }
    for (const lv of Object.keys(P.mix || {})) for (const st of Object.keys(P.mix[lv])) assert.ok(P.sections.some(s => s.stems[st]), `${name}: the ${lv} mix names a stem it has (${st})`);
  }
});

test('strudel pack: the engine maps every bank key to its file, gain and loop', () => {
  for (const name of Object.keys(SFX)) {
    assert.equal(variantsOf(name), PACK.sfx[name].length, `${name}: the voices play each file variant`);
    const f = fileOf(`sfx:${name}:0`);
    assert.ok(f && f.file === PACK.sfx[name][0][0] && f.gain > 0, `sfx ${name} has a file`);
    assert.equal(f.loop, !!SFX[name].loop);
  }
  for (const room of Object.keys(PACK.bed)) assert.equal(fileOf(`bed:${room}`).loop, true);
  for (const name of CUE_NAMES) assert.deepEqual(cueKeysOf(name), clipKeys(name));
  assert.equal(fileOf('zone:reed:60'), null, 'score zones (the procedural fallback) have no file');
});

// A small file cue: an intro bar, then a looping 2-bar section with two stems.
const TOY = { bpm: 120, beats: 4, phrase: 1, sections: [
  { id: 'intro', bars: 1, loop: false, stems: { pad: ['music/toy-intro-pad.ogg', 2] } },
  { id: 'loop', bars: 2, loop: true, stems: { pad: ['music/toy-loop-pad.ogg', 4], perc: ['music/toy-loop-perc.ogg', 4] } },
], mix: { calm: { pad: 1, perc: 0 }, combat: { pad: 1, perc: 1 } } };
const run = (tr, from, to, out = []) => { for (let t = from; t < to - 1e-9; t += 1 / 60) out.push(...tr.advance(t, t + 0.3).notes); return out; };

test('strudel pack: a file cue plays its intro once, then loops its sections back to back', () => {
  const tr = createTransport({ compile: () => compileClip('toy', TOY) });
  tr.cmd({ type: 'cue', name: 'toy', when: 'now', fade: 0 }, 0);
  const notes = run(tr, 0, 14.5);
  const at = k => notes.filter(n => n.key === `clip:${k}`).map(n => +n.t.toFixed(3));
  const t0 = at('music/toy-intro-pad.ogg')[0];
  assert.equal(at('music/toy-intro-pad.ogg').length, 1, 'the intro plays once');
  assert.deepEqual(at('music/toy-loop-pad.ogg'), [2, 6, 10, 14].map(x => +(x + t0).toFixed(3)), 'the loop starts right after the intro and repeats every 4 s');
  assert.deepEqual(at('music/toy-loop-perc.ogg'), at('music/toy-loop-pad.ogg'), 'stems start together');
  assert.ok(notes.every(n => n.clip && n.offset === 0), 'in time, every clip starts at its beginning');
});

test('strudel pack: after a pause a file cue resumes mid-file, exactly where it stopped', () => {
  const tr = createTransport({ compile: () => compileClip('toy', TOY) });
  tr.cmd({ type: 'cue', name: 'toy', when: 'now', fade: 0 }, 0);
  const before = run(tr, 0, 3);
  const t0 = before[0].t;
  tr.cmd({ type: 'pause', on: true }, 3);
  assert.deepEqual(run(tr, 3, 8), [], 'nothing is scheduled while paused');
  tr.cmd({ type: 'pause', on: false }, 8);
  const after = run(tr, 8, 9);
  const pad = after.find(n => n.key === 'clip:music/toy-loop-pad.ogg');
  assert.ok(pad, 'the sounding loop comes back');
  assert.ok(Math.abs(pad.t - 8) < 1e-6, 'at once');
  assert.ok(Math.abs(pad.offset - (3 - (t0 + 2))) < 1e-6, `from where it was (${pad.offset} s in)`);
  assert.ok(after.some(n => n.key === 'clip:music/toy-loop-perc.ogg' && Math.abs(n.offset - pad.offset) < 1e-6), 'every stem resumes together');
  const next = run(tr, 9, 12).filter(n => n.key === 'clip:music/toy-loop-pad.ogg');
  assert.ok(next.length === 1 && Math.abs(next[0].t - (t0 + 6 + 5)) < 1e-6 && next[0].offset === 0, 'the next loop is on time, shifted by the pause');
});

test('strudel pack: after a stall a file cue joins mid-file in time instead of skipping', () => {
  const tr = createTransport({ compile: () => compileClip('toy', TOY) });
  tr.cmd({ type: 'cue', name: 'toy', when: 'now', fade: 0 }, 0);
  run(tr, 0, 1);
  const late = tr.advance(3.5, 3.8).notes.filter(n => n.key === 'clip:music/toy-loop-pad.ogg');
  assert.equal(late.length, 1, 'the loop that started during the stall is heard');
  assert.ok(late[0].t >= 3.5 - 1e-6 && late[0].offset > 1, `joining ${late[0].offset.toFixed(2)} s in`);
});

test('the game plays the files only where the browser can decode Opus in Ogg (else the procedural bank, music too)', () => {
  const keep = { O: globalThis.OfflineAudioContext, A: globalThis.Audio };
  assert.equal(globalThis.location, undefined, 'Node has no page location');
  try {
    globalThis.OfflineAudioContext = function () {};
    let answer = 'probably';
    globalThis.Audio = function () { return { canPlayType: () => answer }; };
    assert.equal(canPlayFiles(), true, 'Opus supported: files');
    answer = '';
    assert.equal(canPlayFiles(), false, 'no Opus (older Safari): the bank, so music never goes silent');
    answer = 'maybe';
    globalThis.location = { protocol: 'file:' };
    assert.equal(canPlayFiles(), false, 'a page from file:// cannot fetch: the bank');
    globalThis.JUMP_AUDIO_INLINE = {};
    assert.equal(canPlayFiles(), true, 'the one-file build carries the files inline');
    delete globalThis.JUMP_AUDIO_INLINE; delete globalThis.location;
    delete globalThis.Audio;
    assert.equal(canPlayFiles(), true, 'no media element to ask: decoding decides');
    delete globalThis.OfflineAudioContext;
    assert.equal(canPlayFiles(), false, 'no decoder (Node): the bank');
  } finally {
    if (keep.O) globalThis.OfflineAudioContext = keep.O; else delete globalThis.OfflineAudioContext;
    if (keep.A) globalThis.Audio = keep.A; else delete globalThis.Audio;
  }
});
