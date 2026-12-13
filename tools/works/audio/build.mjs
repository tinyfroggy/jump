// The Unending Works audio: rebuild and check every buffer the game can play.
//
//   node tools/works/audio/build.mjs [--wav] [--quick] [--only sfx|bed|spot|zone|hall]
//
// The game needs no build step: js/works/audio/** renders these same buffers at load time from
// their recipes (sfx.js, ambience.js, instruments.js, halls.js, score.js), in a module Worker. This
// command runs the identical code in Node to time it, size it and check it:
//   - every key renders, deterministically (a second render is bit-identical; --quick skips this);
//   - no NaN / Inf; sample peak; DC offset; one-shot edges start and end near silence;
//   - DC: |mean| <= 0.001 for loops, <= 0.01 for one-shots.
//   - loops (beds, sustained instrument zones) wrap without a step (see measure.mjs seam), sharper than
//     the loop's own interior, and contain no interior step (clicks() at a 0.05 threshold).
// --wav also writes each buffer under dist/mv04/audio/bank/ (32-bit float WAV), the pre-render an
// ffmpeg / file pipeline would ship instead (see reports/mv04/AUDIO.md, "Load-time render").
// Summary: dist/mv04/audio/build.json.
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { renderKey, sfxKeys, roomKeys, cueKeys, ALL_ROOMS, ALL_CUES, ALL_HALLS } from '../../../js/works/audio/bank.js';
import { hallKey } from '../../../js/works/audio/sched.js';
import { SR } from '../../../js/works/audio/dsp.js';
import { writeWav, seam, clicks } from './measure.mjs';

const args = process.argv.slice(2);
const WAV = args.includes('--wav'), QUICK = args.includes('--quick');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const OUT = 'dist/mv04/audio';

const keys = [...new Set([
  ...sfxKeys(),
  ...ALL_ROOMS.flatMap(roomKeys),
  ...ALL_CUES.flatMap(cueKeys),
  ...ALL_HALLS.map(hallKey),
])].filter(k => !ONLY || k.startsWith(ONLY + ':'));

const kinds = {};
const problems = [];
const rows = [];
const t0 = performance.now();
for (const key of keys) {
  const kind = key.split(':')[0];
  const a = performance.now();
  const b = renderKey(key);
  const ms = performance.now() - a;
  if (!QUICK) {
    const b2 = renderKey(key);
    const same = b.ch.every((c, i) => c.length === b2.ch[i].length && c.every((v, j) => Object.is(v, b2.ch[i][j])));
    if (!same) problems.push(`${key}: second render differs (not deterministic)`);
  }
  let peak = 0, bad = 0, dc = 0;
  for (const c of b.ch) {
    let s = 0;
    for (let i = 0; i < c.length; i++) {
      const v = c[i];
      if (!Number.isFinite(v)) { bad++; continue; }
      const x = Math.abs(v);
      if (x > peak) peak = x;
      s += v;
    }
    dc = Math.max(dc, Math.abs(s / c.length));
  }
  const bytes = b.ch.reduce((n, c) => n + c.byteLength, 0);
  const row = { key, ms: +ms.toFixed(1), sec: +b.sec.toFixed(3), ch: b.ch.length, bytes, peak: +peak.toFixed(4), dc: +dc.toExponential(2) };
  if (bad) problems.push(`${key}: ${bad} non-finite samples`);
  if (peak > 1) problems.push(`${key}: peak ${peak.toFixed(3)} > 1`);
  if (peak === 0 && kind !== 'hall') problems.push(`${key}: silent`);
  // DC: 0.001 for loops (a sustained offset sums across every note of a chord and every bar),
  // 0.01 for one-shots (short, faded, and DC-blocked when rendered).
  if (dc > (b.loop ? 0.001 : 0.01)) problems.push(`${key}: DC offset ${dc.toFixed(4)}`);
  // Interior steps in looped buffers (beds, sustained zones), where any step is a defect: e.g. a
  // loop fold that leaves a step at loopStart on the first pass. One-shots are exempt: their
  // transients (a crackle's impulses, a strike) are the design.
  const steps = !b.loop ? [] : b.ch.flatMap(c => clicks(c, SR, { abs: 0.05, ratio: 20 }));
  if (steps.length) { row.steps = steps.slice(0, 4); problems.push(`${key}: ${steps.length} interior step(s) at ${steps.slice(0, 3).join(', ')} s`); }
  // Loops: the wrap; one-shots: the first and last samples (a hard edge is a click).
  if (b.loop) {
    const s = b.ch.map(c => seam(c, b.loopStart, b.loopEnd || c.length));
    row.seam = s.reduce((m, x) => (x.err > m.err ? x : m));
    // A wrap is a step only if it is sharper than anything the loop does by itself (a saw's reset can
    // legitimately land on the wrap).
    let inner = 0;
    for (const c of b.ch) for (let i = b.loopStart + 2; i < (b.loopEnd || c.length); i++) inner = Math.max(inner, Math.abs(c[i] - 2 * c[i - 1] + c[i - 2]));
    row.seam.innerMax = +inner.toFixed(5);
    if (row.seam.err > 0.02 && row.seam.ratio > 12 && row.seam.err > inner) problems.push(`${key}: loop seam step ${row.seam.err} (${row.seam.ratio}x the local slope)`);
  } else if (kind !== 'hall') {
    const edge = Math.max(...b.ch.map(c => Math.max(Math.abs(c[0]), Math.abs(c[c.length - 1]))));
    row.edge = +edge.toFixed(5);
    if (edge > 0.01) problems.push(`${key}: hard edge ${edge.toFixed(4)}`);
  }
  rows.push(row);
  const k = (kinds[kind] ||= { n: 0, ms: 0, bytes: 0, sec: 0, peak: 0 });
  k.n++; k.ms += ms; k.bytes += bytes; k.sec += b.sec; k.peak = Math.max(k.peak, peak);
  if (WAV) writeWav(path.join(OUT, 'bank', `${key.replace(/:/g, '_')}.wav`), b.ch, SR);
}
const total = performance.now() - t0;
const MB = n => +(n / 1048576).toFixed(1);
const summary = {
  when: new Date().toISOString(),
  node: process.version,
  keys: keys.length,
  renderMsTotal: Math.round(total),
  note: QUICK ? 'single render per key' : 'times include one render; the determinism re-render is not counted',
  kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, { n: v.n, ms: Math.round(v.ms), MB: MB(v.bytes), sec: +v.sec.toFixed(1), peak: +v.peak.toFixed(4) }])),
  totalMB: MB(rows.reduce((n, r) => n + r.bytes, 0)),
  slowest: [...rows].sort((a, b) => b.ms - a.ms).slice(0, 8).map(r => `${r.key} ${r.ms} ms`),
  problems,
  rows,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, ONLY ? `build-${ONLY}.json` : 'build.json'), JSON.stringify(summary, null, 1));
console.log(`${keys.length} buffers, ${summary.totalMB} MB as float32, rendered in ${(total / 1000).toFixed(1)} s${QUICK ? '' : ' (twice: determinism)'}`);
for (const [k, v] of Object.entries(summary.kinds)) console.log(`  ${k.padEnd(5)} ${String(v.n).padStart(4)} buffers ${String(v.MB).padStart(6)} MB ${String(v.ms).padStart(6)} ms  peak ${v.peak}`);
console.log('slowest:', summary.slowest.join(', '));
console.log(problems.length ? `PROBLEMS (${problems.length}):\n  ${problems.join('\n  ')}` : 'no problems');
process.exitCode = problems.length ? 1 : 0;
