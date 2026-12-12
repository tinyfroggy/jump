// The Unending Works audio: the sound of a replay, rendered offline and laid onto its video.
//
//   node tools/works/audio/render-clip.mjs <clip> [<clip>...]   a clip of dist/works/clips (MV-04
//                                                              baseline: dist/mv04/baseline-src/...)
//   node tools/works/audio/render-clip.mjs --all                 every clip in the clip index
//   node tools/works/audio/render-clip.mjs --route C-first [--no-boss]
//                                                              a long traversal: a whole route of
//                                                              tools/works/routes.mjs (+ the boss)
//   options: --levels master=8,music=7,...  the player's levels (0..10, default the game defaults)
//            --src <dir>                    where the clips are (default the MV-04 baseline copy)
//
// How: the clip's input script (tools/works/clip-scripts.mjs) is played again in the headless
// simulation exactly as the recorder did (tools/works/replay.mjs recordWorks: same seed, same
// start); the recording hash must equal the clip's, so the sound follows the very run on the
// video. Every play(name, opts) call is routed (js/works/audio/events.js) at its simulation time
// (step / 120 s; video frame f shows the state after step 4f), the observer (observer.js) watches
// each step, and its snapshot drives the director every 4 steps (one video frame). The offline
// session (offline.js) mixes it all; ffmpeg muxes the WAV onto the clip's mp4 (video copied).
//
// Out: dist/mv04/audio/clips/<clip>.mp4 (+ .flac, .png spectrogram, .json: measurements and the
// event log with times). Route: dist/mv04/audio/route-<name>.flac / .png / .json (no video).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createCapture, STEP_HZ } from './capture.mjs';
import { LEVEL_DEF } from '../../../js/works/audio/settings.js';
import { SR } from '../../../js/works/audio/dsp.js';
import { writeWav, measure, spectrogram } from './measure.mjs';

const OUT = 'dist/mv04/audio';
const args = process.argv.slice(2);
const val = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };
const SRC = val('--src', 'dist/mv04/baseline-src/dist/works/clips');

function levelsFrom(spec) {
  const lv = { ...LEVEL_DEF };
  if (spec) for (const kv of spec.split(',')) { const [k, v] = kv.split('='); if (k in lv) lv[k] = Math.max(0, Math.min(10, Number(v))); }
  const g = {};
  for (const [k, v] of Object.entries(lv)) g[k] = (v / 10) ** 2; // js/works/audio/settings.js busGains()
  return g;
}

function finish(cap, base, { sec, video = null, title = '' }) {
  const t0 = Date.now();
  const out = cap.session.render(sec);
  const renderMs = Date.now() - t0;
  const m = measure([out.L, out.R], SR);
  const buses = {};
  for (const [b, s] of Object.entries(out.buses)) { let p = 0; for (let i = 0; i < s.L.length; i++) p = Math.max(p, Math.abs(s.L[i]), Math.abs(s.R[i])); buses[b] = +p.toFixed(4); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'works-clip-'));
  const wav = path.join(tmp, 'a.wav');
  writeWav(wav, [out.L, out.R], SR);
  fs.mkdirSync(path.dirname(base), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-c:a', 'flac', '-sample_fmt', 's32', base + '.flac']);
  if (video) {
    // Video copied untouched; AAC at 256 kb/s, cut to the video's length.
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', base + '.mp4']);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  spectrogram([out.L, out.R], SR, base + '.png', { width: Math.min(2400, Math.max(800, Math.round(sec * 20))), label: `${title} (${sec.toFixed(1)} s)` });
  const counts = {};
  for (const e of cap.log) { const k = e.name || `music:${e.music}`; counts[k] = (counts[k] || 0) + 1; }
  const director = cap.session.record.log.map(c => ({ t: +c.t.toFixed(3), ...c }));
  const report = { title, sec: +sec.toFixed(3), steps: cap.steps, renderMs, mix: m, busPeaksRaw: buses, stats: out.stats, voiceStats: cap.session.voices.stats, counts, director, events: cap.log };
  fs.writeFileSync(base + '.json', JSON.stringify(report, null, 1));
  return report;
}

async function renderClip(name, levels) {
  const meta = JSON.parse(fs.readFileSync(path.join(SRC, `${name}.json`), 'utf8'));
  const { CLIPS } = await import('../clip-scripts.mjs');
  const { recordWorks } = await import('../replay.mjs');
  const spec = CLIPS[name];
  if (!spec) throw new Error(`no clip script for ${name}`);
  const cap = createCapture({ levels });
  let R;
  try {
    R = recordWorks({ name, start: spec.start, seed: meta.seed, script: spec.script, tail: spec.tail ?? 60, probe: w => cap.step(w) });
  } finally { cap.close(); }
  const match = R.hash === meta.recordingHash && R.steps === meta.steps;
  if (!match) throw new Error(`${name}: replay differs from the clip (hash ${R.hash} vs ${meta.recordingHash}, steps ${R.steps} vs ${meta.steps}); the sound would not follow the video`);
  const video = path.join(SRC, meta.mp4 || `${name}.mp4`);
  const sec = R.steps / STEP_HZ;
  const rep = finish(cap, path.join(OUT, 'clips', name), { sec, video: fs.existsSync(video) ? video : null, title: meta.title });
  rep.hashMatch = match;
  fs.writeFileSync(path.join(OUT, 'clips', `${name}.json`), JSON.stringify(rep, null, 1));
  console.log(`${name.padEnd(18)} ${sec.toFixed(1).padStart(6)} s  hash ${R.hash} ok  ${rep.mix.lufs} LUFS  TP ${rep.mix.truePeakDbtp} dBTP  peak ${rep.mix.samplePeakDb} dBFS  clicks ${rep.mix.clicks}  bad ${rep.mix.nonFinite}  events ${cap.log.length}  render ${rep.renderMs} ms`);
  return rep;
}

// A route: tools/works/routes.mjs runRoute() with a frame clock of exactly one step per frame (its
// 'step' decision mode: identical input to the plain 120 Hz run), so the capture sees every step.
// The world is picked up when startWorks assigns world.works (a one-shot accessor that turns
// itself back into a plain property). Math.random is seeded for the run, as the recorder does;
// the same route without audio must end in the same place (checked).
async function renderRoute(name, { boss = true, levels }) {
  const { runRoute } = await import('../routes.mjs');
  const { makeRandom, SEED } = await import('../replay.mjs');
  const run = async (cap) => {
    let world = null;
    Object.defineProperty(Object.prototype, 'works', {
      configurable: true,
      set(v) { Object.defineProperty(this, 'works', { value: v, writable: true, enumerable: true, configurable: true }); if (!world && this.player && this.cam) world = this; },
      get() { return undefined; },
    });
    const real = Math.random;
    Math.random = makeRandom(SEED);
    let fightBoss = null;
    if (boss) {
      const bots = await import('../boss-bots.mjs');
      fightBoss = async (sim) => {
        if (cap) { const s1 = sim.step.bind(sim); sim.step = (n = 1, each) => { for (let i = 0; i < n; i++) { s1(1, each); cap.step(sim.world); } return sim; }; }
        const r = bots.playToWin(sim, 'registrar', bots.registrarBot(sim), 400);
        return { won: r.won, fightSec: r.fight === null ? null : +(r.fight / 120).toFixed(1), deaths: r.deaths, hits: r.hits };
      };
    }
    try {
      let first = true;
      const res = await runRoute(name, {
        fightBoss,
        frame: () => {
          if (world && cap) { if (first) { first = false; } else cap.step(world); }
          return 1 / STEP_HZ;
        },
      });
      return res;
    } finally {
      delete Object.prototype.works;
      Math.random = real;
    }
  };
  const plain = await run(null);
  const cap = createCapture({ levels });
  let res;
  try { res = await run(cap); } finally { cap.close(); }
  const a = plain.trace.final, b = res.trace.final;
  const same = a.steps === b.steps && a.time === b.time && a.room === b.room && a.hp === b.hp && plain.sim.world.player.x === res.sim.world.player.x && plain.sim.world.player.y === res.sim.world.player.y;
  if (!same) throw new Error(`route ${name}: the run with audio differs from the run without (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
  const sec = cap.steps / STEP_HZ;
  const rep = finish(cap, path.join(OUT, `route-${name}`), { sec, title: `route ${name}${boss ? ' + Registrar' : ''}: ${res.trace.rooms.join(' ')}` });
  rep.route = { result: res.trace.result, rooms: res.trace.rooms, boss: res.trace.boss, final: b, sameWithoutAudio: same };
  fs.writeFileSync(path.join(OUT, `route-${name}.json`), JSON.stringify(rep, null, 1));
  console.log(`route ${name}: ${sec.toFixed(1)} s, ${res.trace.rooms.length} rooms, boss ${JSON.stringify(res.trace.boss)}; ${rep.mix.lufs} LUFS  TP ${rep.mix.truePeakDbtp} dBTP  clicks ${rep.mix.clicks}  bad ${rep.mix.nonFinite}  events ${cap.log.length}  render ${rep.renderMs} ms`);
  return rep;
}

const levels = levelsFrom(val('--levels', null));
if (args.includes('--route')) {
  await renderRoute(val('--route'), { boss: !args.includes('--no-boss'), levels });
} else {
  let names = args.filter((a, i) => !a.startsWith('--') && !['--levels', '--src'].includes(args[i - 1]));
  if (args.includes('--all')) names = JSON.parse(fs.readFileSync(path.join(SRC, 'index.json'), 'utf8')).clips.map(c => c.clip);
  if (!names.length) { console.log('usage: render-clip.mjs <clip>... | --all | --route <name> [--no-boss]'); process.exit(2); }
  const summary = {};
  for (const n of names) { const r = await renderClip(n, levels); summary[n] = { sec: r.sec, mix: { lufs: r.mix.lufs, truePeakDbtp: r.mix.truePeakDbtp, samplePeakDb: r.mix.samplePeakDb, clicks: r.mix.clicks, nonFinite: r.mix.nonFinite }, events: r.events.length }; }
  if (args.includes('--all')) fs.writeFileSync(path.join(OUT, 'clips', 'summary.json'), JSON.stringify(summary, null, 1));
}
