// The Unending Works audio: review renders of the score and the ambience, with measurements.
//
//   node tools/works/audio/reels.mjs [--cues] [--rooms] [--only <name>]   (default: both)
//
// Cues   dist/mv04/audio/cues/<cue>.flac          the full mix (the intro, one whole loop and the
//                                                  first seconds of the next pass: the seam is heard
//                                                  and measured). District and boss cues climb
//                                                  calm -> alert -> combat by thirds.
//        dist/mv04/audio/cues/<cue>.<stem>.opus   each stem alone at combat level
//        dist/mv04/audio/cues/<cue>.png           spectrogram
// Rooms  dist/mv04/audio/rooms/<room>.flac         30 s of the room's bed and spots
//        dist/mv04/audio/rooms/<room>.png
//        dist/mv04/audio/rooms/reel.opus           every room in route order, 12 s each, through the
//                                                  game's own 2 s crossfades
// Measurements (float mix, before encoding): dist/mv04/audio/cues.json, rooms.json.
// The renders use the same director-free path as the game's offline renderer (js/works/audio/
// offline.js): the transport and ambience schedulers, the bank, the mix and the limiter.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createOfflineSession } from '../../../js/works/audio/offline.js';
import { createBank } from '../../../js/works/audio/bank.js';
import { compileCue, CUE_NAMES } from '../../../js/works/audio/score.js';
import { ROOM_IDS } from '../../../js/works/audio/ambience.js';
import { SR } from '../../../js/works/audio/dsp.js';
import { writeWav, measure, spectrogram } from './measure.mjs';

const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const doCues = args.includes('--cues') || !args.includes('--rooms');
const doRooms = args.includes('--rooms') || !args.includes('--cues');
const OUT = 'dist/mv04/audio';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'works-audio-'));
const bank = createBank();

function encode(chs, file, codec) {
  const wav = path.join(TMP, 'x.wav');
  writeWav(wav, chs, SR);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const c = codec === 'flac' ? ['-c:a', 'flac', '-sample_fmt', 's32', '-compression_level', '8'] : ['-c:a', 'libopus', '-b:a', '160k'];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, ...c, file]);
}
const round = (m) => ({ ...m, clickAt: m.clickAt });

// --- cues --------------------------------------------------------------------------------------------
function renderCue(name, { solo = null } = {}) {
  const c = compileCue(name), spu = c.secPerUnit;
  const len = c.length * spu, loop = (c.length - c.loopStart) * spu;
  const sec = c.once ? len + 5 : Math.min(150, len + Math.min(12, loop) + 2);
  const s = createOfflineSession({ bank });
  const tiers = ['calm', 'alert', 'combat'].filter(l => c.cue.mix && c.cue.mix[l]);
  s.command([{ type: 'cue', name, when: 'now', fade: 0 }, { type: 'intensity', level: solo ? 'combat' : (tiers[0] || 'calm') }], 0);
  const changes = solo || tiers.length < 2 ? [] : tiers.slice(1).map((lv, i) => ({ t: sec * (i + 1) / tiers.length, lv }));
  for (let t = 0.05; t < sec; t += 0.05) {
    while (changes.length && changes[0].t <= t) s.command([{ type: 'intensity', level: changes.shift().lv }], t);
    s.tick(t);
  }
  const out = s.render(sec, { solo });
  return { out, sec, len, loopAt: c.once ? null : len, stems: c.stems, tiers, bpm: c.cue.bpm };
}

if (doCues) {
  const report = {};
  for (const name of CUE_NAMES.filter(n => !ONLY || n === ONLY)) {
    const t0 = Date.now();
    const r = renderCue(name);
    const m = measure([r.out.L, r.out.R], SR);
    const music = measure([r.out.buses.music.L, r.out.buses.music.R], SR);
    encode([r.out.L, r.out.R], path.join(OUT, 'cues', `${name}.flac`), 'flac');
    spectrogram([r.out.L, r.out.R], SR, path.join(OUT, 'cues', `${name}.png`), { label: `${name}  ${r.sec.toFixed(1)} s  ${r.tiers.join(' > ') || 'calm'}${r.loopAt ? `  loop at ${r.loopAt.toFixed(1)} s` : ''}` });
    const stems = {};
    for (const st of r.stems) {
      const sr = renderCue(name, { solo: st });
      const sm = measure([sr.out.L, sr.out.R], SR);
      encode([sr.out.L, sr.out.R], path.join(OUT, 'cues', `${name}.${st}.opus`), 'opus');
      stems[st] = { samplePeakDb: sm.samplePeakDb, truePeakDbtp: sm.truePeakDbtp, lufs: sm.lufs, clicks: sm.clicks, nonFinite: sm.nonFinite };
    }
    report[name] = { sec: +r.sec.toFixed(2), bpm: r.bpm, cueSec: +r.len.toFixed(2), loopAt: r.loopAt && +r.loopAt.toFixed(2), tiers: r.tiers, mix: round(m), musicBusRaw: { samplePeak: music.samplePeak, truePeak: music.truePeak }, limiter: r.out.stats.limiter || null, notes: r.out.stats.notes, stems, renderMs: Date.now() - t0 };
    console.log(`${name.padEnd(10)} ${r.sec.toFixed(1).padStart(6)} s  ${String(m.lufs).padStart(7)} LUFS  TP ${String(m.truePeakDbtp).padStart(6)} dBTP  clicks ${m.clicks}  bad ${m.nonFinite}  stems ${r.stems.join('/')}  ${Date.now() - t0} ms`);
  }
  fs.writeFileSync(path.join(OUT, ONLY ? `cues-${ONLY}.json` : 'cues.json'), JSON.stringify(report, null, 1));
}

// --- rooms -------------------------------------------------------------------------------------------
function renderRooms(rooms, each, fade) {
  const s = createOfflineSession({ bank });
  const sec = rooms.length * each + 1;
  rooms.forEach((room, i) => s.command([{ type: 'ambience', room, fade: i ? fade : 0 }], i * each));
  for (let t = 0.05; t < sec; t += 0.05) s.tick(t);
  return s.render(sec);
}
if (doRooms) {
  const report = {};
  for (const room of ROOM_IDS.filter(r => !ONLY || r === ONLY)) {
    const t0 = Date.now();
    const out = renderRooms([room], 30, 0);
    const m = measure([out.L, out.R], SR);
    encode([out.L, out.R], path.join(OUT, 'rooms', `${room}.flac`), 'flac');
    spectrogram([out.L, out.R], SR, path.join(OUT, 'rooms', `${room}.png`), { label: `${room} ambience, 30 s` });
    report[room] = { mix: round(m), spots: out.stats.spots, renderMs: Date.now() - t0 };
    console.log(`${room}  ${String(m.lufs).padStart(7)} LUFS  TP ${String(m.truePeakDbtp).padStart(6)} dBTP  clicks ${m.clicks}  bad ${m.nonFinite}  spots ${out.stats.spots}`);
  }
  if (!ONLY) {
    const out = renderRooms(ROOM_IDS, 12, 2);
    const m = measure([out.L, out.R], SR);
    encode([out.L, out.R], path.join(OUT, 'rooms', 'reel.opus'), 'opus');
    spectrogram([out.L, out.R], SR, path.join(OUT, 'rooms', 'reel.png'), { width: 2400, label: `ambience reel: ${ROOM_IDS.join(' ')} (12 s each, 2 s crossfades)` });
    report.reel = { order: ROOM_IDS, each: 12, fade: 2, mix: round(m) };
    console.log(`reel     ${m.lufs} LUFS  TP ${m.truePeakDbtp} dBTP  clicks ${m.clicks}`);
  }
  fs.writeFileSync(path.join(OUT, ONLY ? `rooms-${ONLY}.json` : 'rooms.json'), JSON.stringify(report, null, 1));
}
fs.rmSync(TMP, { recursive: true, force: true });
