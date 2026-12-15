#!/usr/bin/env node
// The Unending Works audio: measure rendered audio against the mix targets (MV-04 §10).
//
//   node tools/works/audio/analyze.mjs [files or directories...] [--png] [--json out.json]
//                                      [--loop <startSec>] [--target -20] [--tolerance 2]
//
// With no paths, it analyses everything this pipeline renders under dist/mv04/audio/ (cues, rooms,
// clips; *.flac / *.wav / *.opus / *.mp4). Any format ffmpeg reads is decoded to 48 kHz float32 first;
// WAV files are read directly.
//
// Per file: sample peak, 4x-oversampled true peak (dBTP), BS.1770-4 integrated loudness (LUFS, gated)
// with momentary / short-term maxima, DC per channel, click count and times, NaN / Inf count; with
// --loop, the seam where the file would wrap from its end back to <startSec>. Verdicts:
//   TP   true peak above the -1 dBTP ceiling
//   NaN  non-finite samples
//   DC   |DC| > 0.001
//   CLK  clicks (measure.mjs clicks(): a step > 0.25 standing 20x above its local roughness)
//   SEAM the loop wrap is a step (only with --loop)
//   LOUD integrated loudness outside target +- tolerance (only with --target; off by default because
//        stingers, rooms and quiet cues are meant to sit away from the gameplay target)
// --png writes a log-frequency spectrogram next to each file (<name>.spec.png) via ImageMagick.
// Exit code 1 if any file fails a verdict.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readWav, measure, seam, spectrogram } from './measure.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DEFAULT_DIRS = ['cues', 'rooms', 'clips'].map(d => path.join(ROOT, 'dist/mv04/audio', d));
const EXT = /\.(wav|flac|opus|ogg|mp3|m4a|aac|mp4)$/i;
const CEILING_DBTP = -1;

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const PNG = args.includes('--png');
const JSON_OUT = opt('--json', null);
const LOOP = opt('--loop', null);
const TARGET = opt('--target', null);
const TOL = +opt('--tolerance', 2);
const valued = new Set(['--json', '--loop', '--target', '--tolerance']);
const paths = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));

function collect(p, out) {
  if (!fs.existsSync(p)) return out;
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const f of fs.readdirSync(p).sort()) collect(path.join(p, f), out);
  else if (EXT.test(p) && !/\.spec\./.test(p)) out.push(p);
  return out;
}

// Decode anything but a WAV through ffmpeg to a temporary float32 WAV at 48 kHz.
function load(file) {
  if (/\.wav$/i.test(file)) return readWav(file);
  const tmp = path.join(os.tmpdir(), `works-analyze-${process.pid}.wav`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vn', '-ar', '48000', '-c:a', 'pcm_f32le', tmp]);
  try { return readWav(tmp); } finally { fs.rmSync(tmp, { force: true }); }
}

export function analyzeFile(file, { loop = null, target = null, tolerance = 2, png = false } = {}) {
  const { chs, sr } = load(file);
  const m = measure(chs, sr);
  const verdicts = [];
  if (m.truePeakDbtp > CEILING_DBTP) verdicts.push('TP');
  if (m.nonFinite) verdicts.push('NaN');
  if (m.dcMax > 0.001) verdicts.push('DC');
  if (m.clicks) verdicts.push('CLK');
  if (loop !== null) {
    const ls = Math.round(+loop * sr);
    m.seam = chs.map(c => seam(c, ls, c.length)).reduce((a, b) => (b.err > a.err ? b : a));
    if (m.seam.err > 0.02 && m.seam.ratio > 12) verdicts.push('SEAM');
  }
  if (target !== null && m.lufs !== null && Math.abs(m.lufs - +target) > tolerance) verdicts.push('LOUD');
  if (png) spectrogram(chs, sr, file.replace(EXT, '.spec.png'), { label: path.basename(file) });
  return { file: path.relative(ROOT, file), sr, ...m, verdicts };
}

// Real paths on both sides: a symlink must still run (path.resolve does not follow it) (D3-1).
const isMain = (() => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  const files = (paths.length ? paths : DEFAULT_DIRS).flatMap(p => collect(path.resolve(p), []));
  if (!files.length) { console.error('analyze: no audio files found (render with reels.mjs / render-clip.mjs first)'); process.exit(2); }
  const rows = [];
  const w = Math.min(48, Math.max(...files.map(f => path.relative(ROOT, f).length)));
  console.log(`${'file'.padEnd(w)}  ${'sec'.padStart(7)}  ${'LUFS'.padStart(7)}  ${'S-max'.padStart(7)}  ${'peak'.padStart(7)}  ${'dBTP'.padStart(7)}  ${'DC'.padStart(8)}  clk  bad  verdict`);
  for (const f of files) {
    const r = analyzeFile(f, { loop: LOOP, target: TARGET, tolerance: TOL, png: PNG });
    rows.push(r);
    const n = v => (v === null || v === -Infinity ? '-inf' : v.toFixed(2)).padStart(7);
    console.log(`${r.file.slice(-w).padEnd(w)}  ${r.sec.toFixed(1).padStart(7)}  ${n(r.lufs)}  ${n(r.shortTermMax)}  ${n(r.samplePeakDb)}  ${n(r.truePeakDbtp)}  ${r.dcMax.toExponential(1).padStart(8)}  ${String(r.clicks).padStart(3)}  ${String(r.nonFinite).padStart(3)}  ${r.verdicts.join(',') || 'ok'}`);
  }
  const fails = rows.filter(r => r.verdicts.length);
  const tp = Math.max(...rows.map(r => r.truePeakDbtp));
  console.log(`\n${rows.length} files, ${fails.length} with verdicts; highest true peak ${tp.toFixed(2)} dBTP (ceiling ${CEILING_DBTP})`);
  if (JSON_OUT) { fs.mkdirSync(path.dirname(path.resolve(JSON_OUT)), { recursive: true }); fs.writeFileSync(JSON_OUT, JSON.stringify(rows, null, 1)); }
  process.exit(fails.length ? 1 : 0);
}
