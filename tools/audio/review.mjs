// The audio review dashboard: one offline page for listening to every sound in the game, old
// against new, and writing down a verdict for each.
//
//   node tools/audio/review.mjs [--fresh-old]
//
// Writes audio-review/ (gitignored, regenerate any time):
//   index.html              the dashboard, one self-contained file: it carries every sound inside
//                           (base64, decoded only when played), so it opens from disk (file://)
//                           in any browser, even copied on its own. No server, no network.
//                           Each asset: the new files (audio/game/) and the same sound as the game
//                           made it before (the procedural bank in js/works/audio/, rendered here
//                           with js/works/audio/offline.js)
//   old/<asset>.ogg         the old renders, cached between runs (--fresh-old renders them again)
//
// The page reads the catalog the Strudel render wrote (audio/game/catalog.json: names, where each
// sound is used, the Strudel code, measured levels) and the music plan (js/works/audio/pack.js).
// Verdicts stay in the browser (localStorage) and are exported as JSON.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PACK } from '../../js/works/audio/pack.js';
import { SFX } from '../../js/works/audio/sfx.js';
import { ROOMS } from '../../js/works/audio/ambience.js';
import { CUES, compileCue } from '../../js/works/audio/score.js';
import { renderKey } from '../../js/works/audio/bank.js';
import { createOfflineSession } from '../../js/works/audio/offline.js';
import { SR } from '../../js/works/audio/dsp.js';
import { MIX, BUS_OF } from '../../js/works/audio/mix.js';
import { inventory, groupOf } from './strudel/inventory.mjs';
import { writeWav } from '../works/audio/measure.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'audio-review');
const GAME = path.join(ROOT, 'audio/game');
const FRESH = process.argv.includes('--fresh-old');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jump-review-'));

const catalog = JSON.parse(fs.readFileSync(path.join(GAME, 'catalog.json'), 'utf8'));
const inv = inventory();
const invOf = Object.fromEntries(['sfx', 'spot', 'bed', 'music'].flatMap(k => inv[k].map(x => [`${k}:${x.id}`, x])));
const slug = a => `${a.kind}-${a.id}`.replace(/[^\w.-]/g, '_');

// --- the old sounds ---------------------------------------------------------------------------------
function encodeOgg(chs, file) {
  const wav = path.join(TMP, 'x.wav');
  writeWav(wav, chs, SR);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-c:a', 'libopus', '-b:a', '64k', file]);
}
function oldCue(name) {
  const c = compileCue(name), spu = c.secPerUnit, len = c.length * spu;
  const sec = c.once ? len + 3 : Math.min(45, len + 2);
  const s = createOfflineSession();
  const tiers = ['calm', 'alert', 'combat'].filter(l => c.cue.mix && c.cue.mix[l]);
  s.command([{ type: 'cue', name, when: 'now', fade: 0 }, { type: 'intensity', level: tiers[0] || 'calm' }], 0);
  const changes = tiers.slice(1).map((lv, i) => ({ t: sec * (i + 1) / tiers.length, lv }));
  for (let t = 0.05; t < sec; t += 0.05) {
    while (changes.length && changes[0].t <= t) s.command([{ type: 'intensity', level: changes.shift().lv }], t);
    s.tick(t);
  }
  const out = s.render(sec);
  return { chs: [out.buses.music.L, out.buses.music.R], note: c.once ? 'the whole sting' : `${Math.round(sec)} s, ${tiers.join(' → ') || 'calm'}` };
}
function oldOf(a) {
  const peakTo = (chs, db) => { let p = 0; for (const c of chs) for (const x of c) p = Math.max(p, Math.abs(x)); const g = p > 0 ? Math.pow(10, db / 20) / p : 1; return chs.map(c => c.map(x => x * g)); };
  if (a.kind === 'sfx') {
    const s = SFX[a.id], from = s.from || a.id;
    const r = renderKey(`sfx:${from}:0`);
    return { chs: [Float32Array.from(r.ch[0])], note: s.from ? `before: this event played \`${from}\`` : 'the procedural sound' };
  }
  if (a.kind === 'bed') {
    const r = renderKey(`bed:${a.id}`);
    return { chs: r.ch, note: `the procedural bed (${r.sec.toFixed(1)} s loop)` };
  }
  if (a.kind === 'spot') {
    for (const [room, def] of Object.entries(ROOMS)) {
      const i = def.spots.findIndex(sp => sp[0] === a.id);
      if (i >= 0) return { chs: peakTo(renderKey(`spot:${room}:${i}:0`).ch, -6), note: `the procedural spot, as in ${room} (raised to −6 dB to hear it)` };
    }
    return null;
  }
  if (a.kind === 'music') {
    const from = CUES[a.id] && CUES[a.id].from;
    const r = oldCue(a.id);
    return { chs: r.chs, note: (from ? `before: this played \`${from}\`; ` : '') + r.note };
  }
  return null;
}

// --- writing ----------------------------------------------------------------------------------------
fs.mkdirSync(path.join(OUT, 'old'), { recursive: true });
fs.rmSync(path.join(OUT, 'data'), { recursive: true, force: true }); // the older, multi-file layout
// Each asset's sound goes into the page as an inert JSON block, parsed only when it is played.
const blocks = [];
const chunk = (dir, name, files) => {
  blocks.push(`<script type="application/json" id="audio:${dir}/${name}">${JSON.stringify(files)}</script>`);
};

const assets = [];
let n = 0;
const t0 = Date.now();
for (const a of catalog.assets) {
  const id = `${a.kind}:${a.id}`, s = slug(a), I = invOf[id] || {};
  chunk('new', s, Object.fromEntries(a.files.map(x => [`new/${x.f}`, fs.readFileSync(path.join(GAME, x.f)).toString('base64')])));
  const oldFile = path.join(OUT, 'old', `${s}.ogg`), oldNote = path.join(OUT, 'old', `${s}.txt`);
  let old = null;
  if (!FRESH && fs.existsSync(oldFile) && fs.existsSync(oldNote)) old = { note: fs.readFileSync(oldNote, 'utf8') };
  else {
    const r = oldOf(a);
    if (r) { encodeOgg(r.chs, oldFile); fs.writeFileSync(oldNote, r.note); old = { note: r.note }; }
  }
  if (old) chunk('old', s, { [`old/${s}`]: fs.readFileSync(oldFile).toString('base64') });
  const cue = a.kind === 'music' ? PACK.cues[a.id] : null;
  assets.push({
    key: id, kind: a.kind, id: a.id, slug: s, name: a.name, desc: a.desc || '', used: a.used || I.used || '',
    group: a.kind === 'sfx' ? groupOf(a.id) : a.kind === 'music' ? (/^(cw|reg|clerk|weigh|matron|abbess|vesper|scriv)\d$/.test(a.id) ? 'boss themes' : /^(death|return|discovery)$/.test(a.id) ? 'stings' : 'areas') : a.kind === 'bed' ? (I.district ? `district ${I.district}` : 'beds') : 'spots',
    bus: a.kind === 'sfx' ? BUS_OF[SFX[a.id].bus || 'fx'] || 'effects' : a.kind === 'music' ? 'music' : 'ambience',
    loop: a.kind === 'bed' || (a.kind === 'sfx' && !!SFX[a.id].loop) || (a.kind === 'music' && !(cue && cue.once)),
    from: (a.kind === 'sfx' && SFX[a.id].from) || (a.kind === 'music' && CUES[a.id] && CUES[a.id].from) || null,
    src: a.src, code: a.code || [],
    files: a.files.map(x => ({ f: x.f, sec: x.sec, play: x.play, peakDb: x.peakDb, rmsDb: x.rmsDb, stem: x.stem, section: x.section, seam: x.seam })),
    cue: cue && { bpm: cue.bpm, beats: cue.beats || 4, once: !!cue.once, mix: cue.mix, sections: cue.sections.map(x => ({ id: x.id, bars: x.bars, loop: !!x.loop, stems: Object.fromEntries(Object.entries(x.stems).map(([k, v]) => [k, `new/${v[0]}`])) })) },
    old: old && { file: `old/${s}`, note: old.note },
  });
  if (++n % 40 === 0) console.log(`  ${n}/${catalog.assets.length} assets (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
// Chunks of assets that no longer exist go.

// --- scenarios --------------------------------------------------------------------------------------
// Timelines of game moments: { t, sfx } effects (variant v, gain g), { t, cue, level } music (switches
// on the next bar), { t, level } intensity, { t, sting }, { t, bed }, { t, stop: 'music' | 'all' }.
const has = k => assets.some(a => a.key === k);
const steps = (id, from, n, every) => Array.from({ length: n }, (_, i) => ({ t: +(from + i * every).toFixed(3), sfx: id, v: i }));
const BOSSES = [['counterweight', 'cw', 2], ['registrar', 'reg', 3], ['clerk', 'clerk', 2], ['weighmaster', 'weigh', 2], ['matron', 'matron', 2], ['abbess', 'abbess', 2], ['vesper', 'vesper', 3], ['scrivener', 'scriv', 2]];
const BOSS_BED = { cw: 'B6', reg: 'C8', clerk: 'C9', weigh: 'A13', matron: 'B13', abbess: 'C13', vesper: 'C13', scriv: 'B15' };
const bossScenario = ([name, pre, phases]) => {
  const tl = [{ t: 0, bed: BOSS_BED[pre] },
    { t: 0.2, sfx: 'gate_close' }, { t: 0.6, sfx: `${pre}_wake` }, { t: 1, cue: `${pre}1`, level: 'combat', now: true }];
  let t = 2;
  for (let p = 1; p <= phases; p++) {
    tl.push({ t: t + 2, sfx: `${pre}_tele` }, { t: t + 4.2, sfx: 'sword_swing' }, { t: t + 4.35, sfx: `${pre}_hurt` }, { t: t + 6, sfx: 'sword_swing', v: 1 }, { t: t + 6.15, sfx: `${pre}_clang` },
      { t: t + 8, sfx: 'hurt' }, { t: t + 10, sfx: 'sword_swing', v: 2 }, { t: t + 10.15, sfx: `${pre}_hurt`, v: 1 });
    t += 14;
    if (p < phases) { tl.push({ t, sfx: `${pre}_phase` }, { t: t + 0.05, cue: `${pre}${p + 1}`, level: 'combat', now: true }); t += 2; }
  }
  tl.push({ t, sfx: `${pre}_die` }, { t: t + 0.1, stop: 'music', fade: 2.5 }, { t: t + 3, sfx: 'gate_open' }, { t: t + 3.6, sting: 'discovery' });
  return { id: `boss-${pre}`, group: 'Boss phase transitions', name: `${name[0].toUpperCase()}${name.slice(1)}: wake → ${Array.from({ length: phases }, (_, i) => `phase ${i + 1}`).join(' → ')} → defeat`, tl: tl.filter(e => !e.sfx || has(`sfx:${e.sfx}`)) };
};
const SCENARIOS = [
  { id: 'explore-intake', group: 'Exploration', name: 'Intake (District A): walking, a jump, a pickup', tl: [
    { t: 0, bed: 'A1' }, { t: 0, cue: 'intake', level: 'calm', now: true }, ...steps('step_sheet', 1, 8, 0.32), { t: 3.7, sfx: 'jump' }, { t: 4.4, sfx: 'airjump' }, { t: 5.2, sfx: 'land_hard' },
    ...steps('step_sheet', 5.6, 6, 0.32), { t: 7.8, sfx: 'pickup' }, { t: 8, sting: 'discovery' }, ...steps('step_grate', 12, 6, 0.32), { t: 14.5, sfx: 'door' }, { t: 15, bed: 'A2' }, ...steps('step_sheet', 16, 8, 0.32), { t: 22, stop: 'all', fade: 2 }] },
  { id: 'explore-vertebrae', group: 'Exploration', name: 'Vertebrae (District B): iron floors, a lever, a lift', tl: [
    { t: 0, bed: 'B1' }, { t: 0, cue: 'vertebrae', level: 'calm', now: true }, ...steps('step_iron', 1, 10, 0.34), { t: 4.6, sfx: 'lever' }, { t: 5.2, sfx: 'shutter' }, { t: 7, sfx: 'lift' },
    ...steps('step_iron', 10, 6, 0.34), { t: 12.5, sfx: 'walljump' }, { t: 13.2, sfx: 'slide', g: 0.8 }, { t: 15, sfx: 'land_soft' }, { t: 20, stop: 'all', fade: 2 }] },
  { id: 'explore-registry', group: 'Exploration', name: 'Registry (District C): folio stone, a lore page, a secret wall', tl: [
    { t: 0, bed: 'C1' }, { t: 0, cue: 'registry', level: 'calm', now: true }, ...steps('step_folio', 1, 10, 0.33), { t: 4.6, sfx: 'lore' }, ...steps('type', 5, 12, 0.06),
    { t: 9, sfx: 'sword_swing' }, { t: 9.15, sfx: 'wall_break' }, { t: 9.6, sfx: 'secret' }, { t: 9.7, sting: 'discovery' }, { t: 14, sfx: 'rest' }, { t: 14.1, cue: 'rest', level: 'calm' }, { t: 24, stop: 'all', fade: 2 }] },
  { id: 'combat-arena', group: 'Combat', name: 'Arena fight: gates close, music climbs, foes fall, gates open', tl: [
    { t: 0, bed: 'B3' }, { t: 0, cue: 'vertebrae', level: 'calm', now: true }, { t: 2, sfx: 'gate_close' }, { t: 2.05, level: 'combat' }, { t: 3, sfx: 'salvager_idle' }, { t: 3.6, sfx: 'flayer_tele' },
    { t: 4.2, sfx: 'sword_swing' }, { t: 4.32, sfx: 'sword_hit' }, { t: 4.34, sfx: 'flayer_hurt' }, { t: 4.6, sfx: 'sword_swing', v: 1 }, { t: 4.72, sfx: 'sword_hit', v: 1 }, { t: 4.74, sfx: 'flayer_death' },
    { t: 6, sfx: 'eye_tele' }, { t: 7, sfx: 'eye_fire' }, { t: 7.3, sfx: 'hurt' }, { t: 8, sfx: 'pistol' }, { t: 8.25, sfx: 'pistol', v: 1 }, { t: 8.3, sfx: 'eye_hurt' }, { t: 8.5, sfx: 'pistol', v: 2 }, { t: 8.55, sfx: 'eye_death' },
    { t: 10, sfx: 'piston_tele' }, { t: 11, sfx: 'piston_charge' }, { t: 11.6, sfx: 'deflect' }, { t: 11.8, sfx: 'piston_stun' }, { t: 12.2, sfx: 'pogo' }, { t: 12.3, sfx: 'piston_hurt' }, { t: 12.9, sfx: 'pogo', v: 1 }, { t: 13, sfx: 'piston_death' },
    { t: 14.5, sfx: 'gate_open' }, { t: 14.6, level: 'calm' }, { t: 22, stop: 'all', fade: 2 }] },
  { id: 'combat-new-foes', group: 'Combat', name: 'The newer foes: hound, crucible, oculist, revenant, mimic', tl: [
    { t: 0, bed: 'C5' }, { t: 0, cue: 'registry', level: 'combat', now: true }, { t: 1, sfx: 'hound_tele' }, { t: 1.8, sfx: 'hound_fire' }, { t: 2.3, sfx: 'sword_swing' }, { t: 2.4, sfx: 'hound_death' },
    { t: 4, sfx: 'crucible_tele' }, { t: 5, sfx: 'crucible_fire' }, { t: 5.6, sfx: 'crucible_slash' }, { t: 6, sfx: 'sword_swing' }, { t: 6.1, sfx: 'crucible_guard' }, { t: 6.6, sfx: 'sword_swing', v: 1 }, { t: 6.7, sfx: 'crucible_death' },
    { t: 8.5, sfx: 'oculist_tele' }, { t: 9.5, sfx: 'oculist_fire' }, { t: 10, sfx: 'sniper' }, { t: 10.1, sfx: 'oculist_death' }, { t: 12, sfx: 'revenant_tele' }, { t: 12.8, sfx: 'revenant_slash' }, { t: 13, sfx: 'hurt' },
    { t: 13.6, sfx: 'rpg_fire' }, { t: 14.1, sfx: 'blast' }, { t: 14.2, sfx: 'revenant_death' }, { t: 16, sfx: 'mimic_tele' }, { t: 16.8, sfx: 'mimic_guard' }, { t: 17.4, sfx: 'mimic_death' }, { t: 22, stop: 'all', fade: 2 }] },
  { id: 'weapons-combo', group: 'Weapon combos', name: 'Sword combo, pogo, pistol, machine gun burst, rocket, sniper', tl: [
    ...steps('sword_swing', 0.3, 3, 0.24), { t: 0.42, sfx: 'sword_hit' }, { t: 0.66, sfx: 'sword_hit', v: 1 }, { t: 0.9, sfx: 'sword_hit', v: 2 }, { t: 1.8, sfx: 'pogo' }, { t: 2.4, sfx: 'pogo', v: 1 },
    { t: 3.4, sfx: 'swap' }, ...steps('pistol', 3.8, 4, 0.22), { t: 5.2, sfx: 'swap' }, ...steps('machinegun', 5.6, 14, 0.075), { t: 7, sfx: 'dry' }, { t: 7.6, sfx: 'swap' },
    { t: 8, sfx: 'rpg_fire' }, { t: 8.6, sfx: 'blast' }, { t: 9.6, sfx: 'swap' }, { t: 10, sfx: 'sniper' }, { t: 11.4, sfx: 'sniper', v: 1 }] },
  { id: 'weapons-hook', group: 'Weapon combos', name: 'Grappling hook: fire, latch, arrive, grab, spent', tl: [
    { t: 0.3, sfx: 'hook_fire' }, { t: 0.55, sfx: 'hook_latch' }, { t: 1.1, sfx: 'hook_arrive' }, { t: 1.6, sfx: 'jump' }, { t: 2, sfx: 'hook_fire', v: 1 }, { t: 2.25, sfx: 'hook_grab' }, { t: 3, sfx: 'hook_spent' }, { t: 3.8, sfx: 'land_soft' }] },
  ...BOSSES.map(bossScenario),
  { id: 'death-return', group: 'Death and victory', name: 'Hit, death, return to the last rest', tl: [
    { t: 0, bed: 'B5' }, { t: 0, cue: 'vertebrae', level: 'combat', now: true }, { t: 1, sfx: 'hurt' }, { t: 2, sfx: 'hazard' }, { t: 2.6, sfx: 'death' }, { t: 2.62, stop: 'music', fade: 0.4 }, { t: 2.7, sting: 'death' },
    { t: 8, sfx: 'respawn' }, { t: 8.1, sting: 'return' }, { t: 8.2, bed: 'B4' }, { t: 12, cue: 'vertebrae', level: 'calm' }, { t: 20, stop: 'all', fade: 2 }] },
  { id: 'endings', group: 'Death and victory', name: 'The two endings', tl: [{ t: 0, cue: 'ending0', level: 'calm', now: true }, { t: 30, stop: 'music', fade: 2 }, { t: 33, cue: 'ending1', level: 'calm', now: true }, { t: 63, stop: 'all', fade: 3 }] },
  { id: 'menus', group: 'Menus and interface', name: 'Title, menu moves, pause, map, save', tl: [
    { t: 0, cue: 'title', level: 'calm', now: true }, ...steps('menu_move', 2, 4, 0.35), { t: 3.8, sfx: 'menu_select' }, { t: 4.6, sfx: 'menu_back' }, { t: 5.4, sfx: 'menu_select' }, { t: 6.5, stop: 'music', fade: 1 },
    { t: 7.5, bed: 'A1' }, { t: 7.5, cue: 'intake', level: 'calm', now: true }, { t: 10, sfx: 'pause' }, { t: 11, sfx: 'menu_move' }, { t: 12, sfx: 'unpause' }, { t: 13, sfx: 'map_open' }, { t: 14.4, sfx: 'map_close' },
    { t: 15.2, sfx: 'banner' }, { t: 16.4, sfx: 'save' }, { t: 17, sfx: 'heal' }, ...steps('blip', 18, 8, 0.09), { t: 22, stop: 'all', fade: 2 }] },
];
const bad = [];
for (const s of SCENARIOS) for (const e of s.tl) {
  if (e.sfx && !has(`sfx:${e.sfx}`)) bad.push(`${s.id}: sfx ${e.sfx}`);
  if (e.cue && !has(`music:${e.cue}`)) bad.push(`${s.id}: cue ${e.cue}`);
  if (e.sting && !has(`music:${e.sting}`)) bad.push(`${s.id}: sting ${e.sting}`);
  if (e.bed && !has(`bed:${e.bed}`)) bad.push(`${s.id}: bed ${e.bed}`);
}
if (bad.length) console.warn(`scenario sounds not in the catalog (left out of the page):\n  ${bad.join('\n  ')}`);
for (const s of SCENARIOS) s.tl = s.tl.filter(e => (!e.sfx || has(`sfx:${e.sfx}`)) && (!e.cue || has(`music:${e.cue}`)) && (!e.sting || has(`music:${e.sting}`)) && (!e.bed || has(`bed:${e.bed}`))).sort((a, b) => a.t - b.t);

let commit = '';
try { commit = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD']).toString().trim(); } catch { /* not a checkout */ }
const DATA = { mix: MIX, made: new Date().toISOString().slice(0, 10), commit, strudel: catalog.strudel, assets, scenarios: SCENARIOS };
const page = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'review.html'), 'utf8')
  .replace('/*DATA*/null', () => JSON.stringify(DATA).replace(/<\/script/gi, '<\\/script'))
  .replace('</body>', () => `${blocks.join('\n')}\n</body>`);
fs.writeFileSync(path.join(OUT, 'index.html'), page);
fs.rmSync(TMP, { recursive: true, force: true });
const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((s, f) => s + (f.isDirectory() ? size(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size), 0);
console.log(`audio-review/index.html: ${assets.length} assets (${assets.filter(a => a.old).length} with the old sound), ${SCENARIOS.length} scenarios, ${(size(OUT) / 1e6).toFixed(1)} MB in audio-review/`);
