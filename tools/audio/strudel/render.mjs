// Render every Strudel source of the game's audio to game-ready files, and write the game's
// manifest:
//
//   node tools/audio/strudel/render.mjs [--only <regex>] [--jobs 4] [--no-encode] [--list] [--audit]
//
// --audit renders and masters the selected sources and prints their measured levels, writing
// preview WAVs to $STRUDEL_HOME/preview/ only: the game's files and manifest are left alone (safe to
// run while other sources are being written).
//
// Sources: audio/strudel/<kind>/*.mjs (kind: sfx, spot, ambience, music) plus the shared prelude
// audio/strudel/prelude.strudel.js, which is prepended to every program so all of them share one
// instrument palette. Each source module exports a list of assets (see audio/strudel/README.md).
//
// Output (committed): audio/game/<kind>/*.ogg (Opus), js/works/audio/pack.js (what the engine
// loads), audio/game/catalog.json (names, descriptions, where each sound is used, its code and its
// measured levels: the review dashboard and the tests read it).
// Raw renders are cached by content hash in $STRUDEL_HOME/cache, so a run re-renders only the
// programs that changed. Needs PLAYWRIGHT_CORE, the Strudel bundle (./setup.mjs) and ffmpeg.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join, dirname, relative, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { openRenderer, parseWav, writeWav, STRUDEL_HOME, BUNDLE } from './browser.mjs';
import * as P from './post.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SRC = join(ROOT, 'audio', 'strudel');
const OUT = join(ROOT, 'audio', 'game');
const CACHE = join(STRUDEL_HOME, 'cache');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const ONLY = opt('--only') ? new RegExp(opt('--only')) : null;
const JOBS = Number(opt('--jobs', 4));
const KINDS = { sfx: 'sfx', spot: 'spot', ambience: 'bed', music: 'music' };
export const BITRATE = { sfx: '48k', spot: '40k', bed: '48k', music: '48k' };
export const MUSIC_RMS_DB = -17;    // a cue's full (combat) mix, RMS
export const MUSIC_PEAK_DB = -1.5;  // ... and its sample-peak ceiling
export const ONESHOT_PEAK_DB = -1;  // one-shots are stored at this peak; the manifest carries the play gain

// --- sources -------------------------------------------------------------------------------------
export async function loadSources() {
  const prelude = readFileSync(join(SRC, 'prelude.strudel.js'), 'utf8');
  const assets = [];
  for (const dir of Object.keys(KINDS)) {
    const d = join(SRC, dir);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d).filter(n => n.endsWith('.mjs')).sort()) {
      let mod;
      try { mod = await import(pathToFileURL(join(d, f)).href + `?t=${statSync(join(d, f)).mtimeMs}`); } catch (e) {
        // While sources are being written, an audit of other sources goes on without this file.
        if (args.includes('--audit') || args.includes('--lenient')) { console.warn(`strudel: skipped ${dir}/${f}: ${String(e.message).split('\n')[0]}`); continue; }
        throw e;
      }
      if (!Array.isArray(mod.default)) { if (args.includes('--audit') || args.includes('--lenient')) continue; throw new Error(`${dir}/${f}: no default array`); }
      for (const a of mod.default) assets.push({ ...a, kind: KINDS[dir], src: relative(ROOT, join(d, f)).replaceAll('\\', '/') });
    }
  }
  const seen = new Set();
  for (const a of assets) {
    const k = `${a.kind}:${a.id}`;
    if (seen.has(k)) { if (args.includes('--audit')) { console.warn(`strudel: two sources define ${k}`); continue; } throw new Error(`two sources define ${k}`); }
    seen.add(k);
  }
  return { prelude, assets };
}

// Every render job one asset needs: { key, file, code, cps, cycles, keep, ... }.
export function jobsOf(a) {
  const J = [];
  if (a.kind === 'sfx' || a.kind === 'spot') {
    const len = a.len || 1, tail = a.tail ?? 1;
    for (let v = 0; v < (a.variants || 1); v++) J.push({ part: v, code: a.code(v), cps: 1 / len, cycles: (len + tail) / len, keep: 1, ...(a.loop ? { loopN: Math.round(len * P.SR) } : {}), file: `${a.kind}/${a.id}-${v}.ogg` });
  } else if (a.kind === 'bed') {
    const cps = a.cps || 0.25, cycles = a.cycles || 4, tail = a.tail ?? 5;
    J.push({ part: 'loop', code: a.code, cps, cycles: cycles + Math.ceil(tail * cps), keep: cycles, loopN: Math.round(cycles / cps * P.SR), file: `bed/${a.id}.ogg` });
  } else if (a.kind === 'music') {
    const cps = a.bpm / 60 / (a.beats || 4), tail = a.tail ?? 5;
    for (const sec of sectionsOf(a)) for (const [stem, code] of Object.entries(sec.stems)) {
      J.push({ part: `${sec.id}:${stem}`, section: sec.id, stem, code, cps, cycles: sec.bars + Math.ceil(tail * cps), keep: sec.bars, loopN: sec.loop ? Math.round(sec.bars / cps * P.SR) : null, file: `music/${a.id}-${sec.id}-${stem}.ogg` });
    }
  }
  return J;
}
// The intensity levels a cue's music is mixed to (one file each): those its mix names, in order.
export const levelsOf = a => { const l = ['calm', 'alert', 'combat'].filter(k => a.mix && a.mix[k]); return l.length ? l : ['calm']; };
export function sectionsOf(a) {
  const out = [];
  if (a.intro) out.push({ id: 'intro', bars: a.intro.bars, stems: a.intro.stems, loop: false });
  out.push({ id: a.once ? 'once' : 'loop', bars: a.bars, stems: a.stems, loop: !a.once });
  return out;
}
const hashOf = (prelude, j) => createHash('sha256').update(JSON.stringify([prelude, j.code, j.cps, j.cycles, j.keep, statSync(BUNDLE).size])).digest('hex').slice(0, 24);

// --- rendering -----------------------------------------------------------------------------------
async function renderAll(prelude, assets) {
  mkdirSync(CACHE, { recursive: true });
  const todo = [];
  for (const a of assets) for (const j of jobsOf(a)) {
    j.asset = a;
    j.hash = hashOf(prelude, j);
    j.cache = join(CACHE, `${j.hash}.wav`);
    if (!existsSync(j.cache)) todo.push(j);
  }
  console.log(`strudel: ${todo.length} program(s) to render (${assets.reduce((n, a) => n + jobsOf(a).length, 0) - todo.length} cached)`);
  if (!todo.length) return [];
  const failures = [];
  const workers = await Promise.all(Array.from({ length: Math.min(JOBS, todo.length) }, () => openRenderer()));
  let next = 0, done = 0;
  await Promise.all(workers.map(async r => {
    while (next < todo.length) {
      const j = todo[next++];
      try {
        const seed = parseInt(j.hash.slice(0, 8), 16);
        const out = await r.render({ code: `${prelude}\n${j.code}`, cps: j.cps, cycles: j.cycles, keep: j.keep, seed });
        writeFileSync(j.cache, writeWavFloat(out.ch, out.sr));
      } catch (e) {
        failures.push(`${j.asset.kind}:${j.asset.id} ${j.part}: ${String(e.message || e).split('\n')[0]}`);
      }
      if (++done % 20 === 0) console.log(`strudel: rendered ${done}/${todo.length}`);
    }
  }));
  for (const r of workers) {
    for (const e of r.errors) if (!/Deprecation|onended/.test(e)) failures.push(`console: ${e.split('\n')[0]}`);
    await r.close();
  }
  return failures;
}
// The cache keeps the render as float WAV (no rounding before post-processing).
function writeWavFloat(ch, sr) {
  const n = ch[0].length, c = ch.length, buf = Buffer.alloc(44 + n * c * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * c * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(c, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * c * 4, 28); buf.writeUInt16LE(c * 4, 32); buf.writeUInt16LE(32, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * c * 4, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) buf.writeFloatLE(ch[k][i], 44 + (i * c + k) * 4);
  return buf;
}
const readCache = j => {
  const w = parseWav(readFileSync(j.cache));
  if (w.sr !== P.SR) throw new Error(`${j.cache}: sample rate ${w.sr}`);
  return w.ch.map(c => P.dcblock(c));
};

// --- mastering -------------------------------------------------------------------------------------
async function oldReferences() {
  // The previous procedural engine's levels, so the new sounds take the same place in the mix.
  const { SFX } = await import(pathToFileURL(join(ROOT, 'js/works/audio/sfx.js')).href);
  const amb = await import(pathToFileURL(join(ROOT, 'js/works/audio/ambience.js')).href);
  const bedRms = {};
  for (const room of Object.keys(amb.ROOMS)) {
    try { const b = amb.renderBed(room); bedRms[room] = P.rmsOf([b.L, b.R]); } catch { /* a custom room */ }
  }
  return { SFX, bedRms, ROOMS: amb.ROOMS };
}

function master(a, jobs, ref) {
  const files = [];
  if (a.kind === 'sfx' || a.kind === 'spot') {
    const target = a.kind === 'sfx' ? (a.g ?? (ref.SFX[a.id] && ref.SFX[a.id].g) ?? -14) : 0;
    for (const j of jobs) {
      let x = P.mono(readCache(j));
      x = a.loop ? P.wrapLoop(x, j.loopN) : P.trimOneShot(x);
      const p = P.peakOf(x);
      if (!(p > 0)) throw new Error(`${a.kind}:${a.id} variant ${j.part} is silent`);
      x = P.gain(x, P.db(ONESHOT_PEAK_DB) / p);
      files.push({ j, x, play: P.db(target) / P.db(ONESHOT_PEAK_DB) });
    }
  } else if (a.kind === 'bed') {
    const j = jobs[0];
    let x = P.wrapLoop(readCache(j), j.loopN);
    const want = a.rms !== undefined ? P.db(a.rms) : ref.bedRms[a.id] || P.db(-30);
    let g = want / (P.rmsOf(x) || 1);
    g = Math.min(g, P.db(-3) / (P.peakOf(x) || 1));
    files.push({ j, x: P.gain(x, g), play: 1 });
  } else if (a.kind === 'music') {
    const ren = jobs.map(j => {
      const x = readCache(j);
      return { j, x: j.loopN ? P.wrapLoop(x, j.loopN) : P.trimOneShot(x, { floorDb: -65, fadeIn: 0, lead: 0, tailSec: 0.05, fadeOut: 0.3 }) };
    });
    // The stems are mixed down to one file per intensity (calm / alert / combat, the levels the
    // cue's mix names): the game crossfades these files with the same linear ramps it gave the
    // stems, which is the same sound with fewer, smaller buffers. One gain for the whole cue: the
    // loudest level's mix at the music loudness, and no level over the music peak.
    const lvls = levelsOf(a), full = a.mix ? (a.mix.combat || a.mix.alert || a.mix.calm) : {};
    const mixOf = (sec, lv) => P.sum(ren.filter(r => r.j.section === sec.id).map(r => P.gain(r.x, ((a.mix && a.mix[lv]) || full)[r.j.stem] ?? 1)));
    let g = Infinity;
    const secs = sectionsOf(a);
    const mixes = secs.map(sec => Object.fromEntries(lvls.map(lv => [lv, mixOf(sec, lv)])));
    secs.forEach((sec, i) => {
      const loud = P.sum(ren.filter(r => r.j.section === sec.id).map(r => P.gain(r.x, full[r.j.stem] ?? 1)));
      g = Math.min(g, P.db(a.level ?? MUSIC_RMS_DB) / (P.rmsOf(loud) || 1));
      for (const lv of lvls) g = Math.min(g, P.db(MUSIC_PEAK_DB) / (P.peakOf(mixes[i][lv]) || 1));
    });
    secs.forEach((sec, i) => {
      const loopN = (ren.find(r => r.j.section === sec.id) || {}).j?.loopN ?? null;
      for (const lv of lvls) files.push({ j: { file: `music/${a.id}-${sec.id}-${lv}.ogg`, part: `${sec.id}:${lv}`, section: sec.id, stem: lv, loopN }, x: P.gain(mixes[i][lv], g), play: 1 });
    });
  }
  return files;
}

function encode(x, file, kind) {
  const tmp = join(tmpdir(), `jump-strudel-${process.pid}-${basename(file)}.wav`);
  writeFileSync(tmp, writeWav(x, P.SR));
  const out = join(OUT, file);
  mkdirSync(dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-c:a', 'libopus', '-b:a', BITRATE[kind], '-vbr', 'on', '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', out]);
  rmSync(tmp);
  return statSync(out).size;
}

const r3 = v => Math.round(v * 1000) / 1000;
const r1 = v => Math.round(v * 10) / 10;
function metrics(x, loop) {
  return {
    sec: r3(x[0].length / P.SR), ch: x.length, peakDb: r1(P.todb(P.peakOf(x))), rmsDb: r1(P.todb(P.rmsOf(x))),
    silent: r3(P.silentShare(x)), dc: Number(P.dcOf(x).toExponential(2)), ...(loop ? { seam: r1(P.seamRatio(x)) } : {}),
  };
}

let prelude0 = '';
// --- main ----------------------------------------------------------------------------------------
export async function main() {
  const { prelude, assets: all } = await loadSources();
  prelude0 = prelude;
  if (args.includes('--list')) { for (const a of all) console.log(`${a.kind}:${a.id}  ${a.name || ''}`); return; }
  const assets = ONLY ? all.filter(a => ONLY.test(`${a.kind}:${a.id}`)) : all;
  const failures = await renderAll(prelude, assets);
  if (failures.length) { console.error(`strudel: ${failures.length} render failure(s):\n  ${failures.join('\n  ')}`); process.exitCode = 1; }
  if (args.includes('--no-encode')) return;
  if (args.includes('--audit')) return audit(assets, failures);
  // The manifest always covers every source (rendered now or cached earlier).
  const ref = await oldReferences();
  const catalogPath = join(OUT, 'catalog.json');
  const prev = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, 'utf8')) : { assets: [] };
  const prevBy = new Map(prev.assets.map(e => [`${e.kind}:${e.id}`, e]));
  const catalog = [], pack = { sfx: {}, spot: {}, bed: {}, cues: {} };
  let bytes = 0;
  for (const a of all) {
    const jobs = jobsOf(a);
    for (const j of jobs) { j.hash = hashOf(prelude, j); j.cache = join(CACHE, `${j.hash}.wav`); }
    const old = prevBy.get(`${a.kind}:${a.id}`);
    const fresh = !ONLY || ONLY.test(`${a.kind}:${a.id}`);
    if (jobs.some(j => !existsSync(j.cache))) {
      if (old) { catalog.push(old); addPack(pack, a, old.files); continue; }
      throw new Error(`${a.kind}:${a.id}: not rendered yet (run without --only)`);
    }
    if (!fresh && old && old.hashes && jobs.every((j, i) => old.hashes[i] === j.hash) && old.files.every(f => existsSync(join(OUT, f.f)))) { catalog.push(old); addPack(pack, a, old.files); bytes += old.files.reduce((n, f) => n + f.bytes, 0); continue; }
    const files = master(a, jobs, ref).map(({ j, x, play }) => {
      const size = encode(x, j.file, a.kind);
      bytes += size;
      return { f: j.file, part: j.part, ...(j.stem ? { stem: j.stem, section: j.section } : {}), play: r3(play), bytes: size, ...metrics(x, !!j.loopN) };
    });
    const entry = {
      kind: a.kind, id: a.id, name: a.name || a.id, desc: a.desc || '', used: a.used || '', src: a.src,
      hashes: jobs.map(j => j.hash), code: jobs.map(j => ({ part: j.part, code: j.code })),
      ...(a.kind === 'music' ? { bpm: a.bpm, beats: a.beats || 4, bars: a.bars, phrase: a.phrase || 4, once: !!a.once, mix: a.mix || null, intro: a.intro ? a.intro.bars : 0 } : {}),
      ...(a.kind === 'bed' ? { loopSec: r3(jobs[0].loopN / P.SR) } : {}),
      files,
    };
    catalog.push(entry);
    addPack(pack, a, files);
  }
  writeFileSync(catalogPath, JSON.stringify({ about: 'Generated by tools/audio/strudel/render.mjs from audio/strudel/. Do not edit.', strudel: '1.4.0', assets: catalog }, null, 1) + '\n');
  writePack(pack);
  // Files no source makes any more.
  const keep = new Set(catalog.flatMap(e => e.files.map(f => f.f)));
  for (const k of ['sfx', 'spot', 'bed', 'music']) {
    const d = join(OUT, k);
    if (existsSync(d)) for (const n of readdirSync(d)) if (!keep.has(`${k}/${n}`)) rmSync(join(d, n));
  }
  console.log(`strudel: ${catalog.length} assets, ${keep.size} files, ${(bytes / 1048576).toFixed(1)} MB written or kept`);
}

async function audit(assets, failures) {
  const ref = await oldReferences();
  const dir = join(STRUDEL_HOME, 'preview');
  mkdirSync(dir, { recursive: true });
  let bad = failures.length;
  for (const a of assets) {
    const jobs = jobsOf(a);
    for (const j of jobs) { j.hash = hashOf(prelude0, j); j.cache = join(CACHE, `${j.hash}.wav`); }
    if (jobs.some(j => !existsSync(j.cache))) { console.log(`FAIL ${a.kind}:${a.id} not rendered`); bad++; continue; }
    let files;
    try { files = master(a, jobs, ref); } catch (e) { console.log(`FAIL ${e.message}`); bad++; continue; }
    for (const { j, x } of files) {
      const m = metrics(x, !!j.loopN);
      const warn = [];
      if (m.peakDb > -0.5) warn.push('near clipping');
      if (m.silent > 0.5 && m.sec > 0.3 && a.kind !== 'spot') warn.push('mostly silent');
      if (a.kind === 'sfx' && m.sec > 6) warn.push('long');
      if (m.seam !== undefined && m.seam > 6) warn.push('loop seam jump');
      if (warn.length) bad++;
      const out = join(dir, j.file.replace(/\//g, '_').replace(/\.ogg$/, '.wav'));
      writeFileSync(out, writeWav(x, P.SR));
      console.log(`${warn.length ? 'WARN' : 'ok  '} ${j.file.padEnd(40)} ${String(m.sec).padStart(7)}s peak ${m.peakDb} dB rms ${m.rmsDb} dB silent ${m.silent}${m.seam !== undefined ? ` seam ${m.seam}` : ''}${warn.length ? '  <- ' + warn.join(', ') : ''}`);
    }
  }
  console.log(`strudel audit: ${assets.length} asset(s), ${bad} problem(s); previews in ${dir}`);
  if (bad) process.exitCode = 1;
}

function addPack(pack, a, files) {
  if (a.kind === 'sfx' || a.kind === 'spot') pack[a.kind][a.id] = files.map(f => [f.f, f.sec, f.play]);
  else if (a.kind === 'bed') pack.bed[a.id] = [files[0].f, files[0].sec];
  else if (a.kind === 'music') {
    const secs = sectionsOf(a).map(s => ({ id: s.id, bars: s.bars, loop: s.loop, stems: Object.fromEntries(files.filter(f => f.section === s.id).map(f => [f.stem, [f.f, f.sec]])) }));
    // Each level plays its own file alone: the mix of a level is that file at full.
    const lv = levelsOf(a), mix = Object.fromEntries(lv.map(l => [l, Object.fromEntries(lv.map(m => [m, m === l ? 1 : 0]))]));
    pack.cues[a.id] = { bpm: a.bpm, beats: a.beats || 4, phrase: a.phrase || 4, once: !!a.once, mix, sections: secs };
  }
}
// One line per sound, bed and cue (a readable diff, and a file of a few hundred lines).
export function packText(pack) {
  const group = o => '{\n' + Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n }';
  return '{\n' + Object.entries(pack).map(([k, v]) => ` ${JSON.stringify(k)}: ${group(v)}`).join(',\n') + '\n}';
}
function writePack(pack) {
  const lines = [
    '// GENERATED by tools/audio/strudel/render.mjs from the Strudel sources in audio/strudel/. Do not edit.',
    '// The game\'s audio files (audio/game/, Opus in Ogg) and how the engine plays them:',
    '//   sfx / spot  name -> variants [file, seconds, play gain]',
    '//   bed         room -> [file, loop seconds]',
    '//   cues        music cue -> { bpm, beats, phrase, once, mix (which file each intensity plays), sections }',
    '//               a section is one file per intensity (the stems mixed down); loop sections loop',
    '//               seamlessly at exactly `bars` bars. The game crossfades the levels like stems.',
    `export const PACK = ${packText(pack)};`,
    '',
  ];
  writeFileSync(join(ROOT, 'js/works/audio/pack.js'), lines.join('\n'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(e => { console.error(`strudel: ${e.message}`); process.exit(1); });
}
