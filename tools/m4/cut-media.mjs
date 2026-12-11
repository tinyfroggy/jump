// Cuts the M4 review media out of the scripted-input recordings (capture-chapter.mjs for gameplay,
// capture-ui.mjs for menus), using the step-exact marks of the gameplay recording.
// Every clip carries a burned-in "SCRIPTED INPUT" label: none of this is human play.
//
//   node tools/m4/cut-media.mjs [mediaDir]      (default reports/m4-visual-identity/media)
// Expects <mediaDir>/gameplay/gameplay-100pct-assisted.{mp4,json} and <mediaDir>/menus/*.mp4.
// Writes environments/, boss/, overview/ and media-index.json.
import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const MEDIA = resolve(process.argv[2] || 'reports/m4-visual-identity/media');
const G = join(MEDIA, 'gameplay'), M = join(MEDIA, 'menus');
const SRC = 'gameplay-100pct-assisted';
const run = JSON.parse(readFileSync(join(G, `${SRC}.json`), 'utf8'));
const SRC_MP4 = join(G, `${SRC}.mp4`);
const DUR = run.steps / 120;
const TMP = join(tmpdir(), `m4-cut-${process.pid}`);
mkdirSync(TMP, { recursive: true });
const LABEL = 'SCRIPTED INPUT (route bot) - not human play';
const index = [];

// capture-chapter renders a 1152x648 page with the 960x540 canvas (2x the 480x270 view) at (96,54).
// Nearest-neighbour 1.5x of that crop is an exact 3x of the view: 1440x810, same as the menu clips.
const GAME_VF = 'crop=960:540:96:54,scale=1440:810:flags=neighbor';
const roomT = (room, n = 0) => run.marks.filter(m => m.type === 'room' && m.room === room)[n].t;
const markT = (type, pred = () => true) => { const m = run.marks.find(m => m.type === type && pred(m)); if (!m) throw new Error(`no ${type} mark`); return m.t; };

let textN = 0;
function textFile(s) { const f = join(TMP, `t${textN++}.txt`); writeFileSync(f, s); return f; }
// drawtext with a text file (no escaping of colons or quotes).
const draw = (s, pos, size) => `drawtext=textfile='${textFile(s)}':fontcolor=white@0.9:fontsize=${size}:box=1:boxcolor=black@0.6:boxborderw=8:${pos}`;
const labelVf = draw(LABEL, 'x=w-tw-18:y=h-th-18', 20);
const captionVf = (title, sub) => [draw(title, 'x=28:y=h-th-64', 30), draw(sub, 'x=28:y=h-th-26', 20)].join(',');
const ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-r', '30', '-an'];

function encode(input, t0, t1, vf, out) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', t0.toFixed(2), '-to', t1.toFixed(2), '-i', input, '-vf', vf, ...ENC, '-movflags', '+faststart', out]);
}
function clip(t0, t1, dir, file, what) {
  t0 = Math.max(0, t0); t1 = Math.min(DUR, t1);
  mkdirSync(join(MEDIA, dir), { recursive: true });
  encode(SRC_MP4, t0, t1, `${GAME_VF},${labelVf}`, join(MEDIA, dir, file));
  index.push({ file: `${dir}/${file}`, what, source: `gameplay/${SRC}.mp4`, from: +t0.toFixed(2), to: +t1.toFixed(2), input: 'scripted (route bot, assisted switching)' });
  console.log(`${dir}/${file}  ${t0.toFixed(1)}-${t1.toFixed(1)} s`);
}

// environments/: one clip per zone (the Crucible Heart is the boss arena, see boss/).
const ZONE_CLIPS = [
  ['zone-1-gatehouse.mp4', 'The Gatehouse (R01-R03): grey stone, banners, torchlight', roomT('r01'), roomT('s1')],
  ['zone-2-bellows.mp4', 'The Bellows Shafts (R05-R06): pipes, vents, cold steel', roomT('r05'), roomT('r07')],
  ['zone-3-forge.mp4', 'The Forge Halls (R07, Secret 2): furnaces, molten channels', roomT('r07'), roomT('r07', 1)],
  ['zone-4-slag.mp4', 'The Slag Works (R10-R12): warm basalt, slag channels', roomT('r10'), roomT('r13')],
  ['zone-5-spire.mp4', 'The Crucible Spire (R13-R15, Secret 3): stained glass, violet stone', roomT('r13'), roomT('arena')],
];
for (const [f, what, a, b] of ZONE_CLIPS) clip(a, b, 'environments', f, what);
clip(roomT('r08'), roomT('r10'), 'environments', 'forge-r08-r09-traversal.mp4', 'High-speed traversal through R08-R09 (forge halls, parallax and lava light)');

// boss/: the full fight and one clip per phase.
const bossStart = markT('boss_start'), p2 = markT('boss_phase', m => m.phase === 2), p3 = markT('boss_phase', m => m.phase === 3);
const defeated = markT('boss_defeated'), results = markT('results');
// One clip, not one per phase (no redundant recordings): the phase times are in the index.
const a0 = roomT('arena'), rel = t => +(t - a0).toFixed(1);
clip(a0, Math.min(DUR, results + 2), 'boss', 'boss-full-fight.mp4',
  `Crucible Heart: arena entry, three phases, defeat and results (clip time: phase 1 at ${rel(bossStart)} s, phase 2 at ${rel(p2)} s, phase 3 at ${rel(p3)} s, defeat at ${rel(defeated)} s)`);

// overview/: a short cinematic cut from the real captures, captioned, 1440x810.
const parts = [];
function part(input, t0, t1, baseVf, title, sub) {
  const out = join(TMP, `p${parts.length}.mp4`);
  encode(input, t0, t1, [baseVf, captionVf(title, sub), labelVf].filter(Boolean).join(','), out);
  parts.push(out);
}
const menuMp4 = join(M, 'menu-atmosphere.mp4');
if (existsSync(menuMp4)) part(menuMp4, 0, 5, 'scale=1440:810:flags=neighbor', 'JUMP - Chapter 1: The First Trial', 'M4 visual identity - title screen');
const OV = [
  [roomT('r02') + 0.5, roomT('r02') + 6.5, 'The Gatehouse', 'Where the candidates are counted'],
  [roomT('r05') + 0.5, roomT('r05') + 6.5, 'The Bellows Shafts', 'Pipes, vents and cold steel'],
  [roomT('r07') + 0.3, roomT('r07') + 6.3, 'The Forge Halls', 'Furnaces and molten channels'],
  [roomT('r10') + 0.5, roomT('r10') + 6.5, 'The Slag Works', 'Warm basalt and cooling slag'],
  [roomT('r13') + 0.5, roomT('r13') + 6.5, 'The Crucible Spire', 'Stained glass above the furnace'],
  [p2 - 1, p2 + 6, 'The Crucible Heart', 'Boss - phase 2'],
  [p3 + 2, p3 + 8, 'The Crucible Heart', 'Boss - phase 3'],
  [defeated - 1, Math.min(DUR, results + 2), 'Trial complete', 'Results screen'],
];
for (const [a, b, t, s] of OV) part(SRC_MP4, a, b, GAME_VF, t, s);
mkdirSync(join(MEDIA, 'overview'), { recursive: true });
const list = join(TMP, 'list.txt');
writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'));
const ovOut = join(MEDIA, 'overview', 'm4-overview.mp4');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', ovOut]);
const ovDur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', ovOut]).toString().trim();
index.push({ file: 'overview/m4-overview.mp4', what: 'Cinematic overview: title, five zones, boss phases, results (captioned)', duration: +ovDur.toFixed(1), input: 'scripted (route bot) and scripted menu input' });
console.log(`overview/m4-overview.mp4  ${ovDur.toFixed(1)} s from ${parts.length} parts`);

// The source recording and the menu clips (tools/m4/capture-ui.mjs) complete the index.
index.unshift({ file: `gameplay/${SRC}.mp4`, what: 'The whole chapter at 100 % (all rooms, secrets, relics, weapons, boss), uncut', duration: +DUR.toFixed(1), resolution: '1152x648 (game letterboxed)', input: `scripted (route bot, ${run.mode} switching, order ${run.order}); replay ${run.recordingHash}, browser ${run.browserHash}` });
const MENU_WHAT = {
  'menu-atmosphere.mp4': 'Title screen atmosphere, fresh profile (no save)',
  'menu-settings.mp4': 'Every settings page, a few changes (restored), credits',
  'menu-continue-newrun.mp4': 'New Run, Continue with the save preview, New Run confirmation',
  'training-devtools.mp4': 'Training Room, then Developer tools from the pause menu',
  'tutorial.mp4': 'Tutorial entry from the title',
  'pause-menu.mp4': 'Pause menu during the chapter',
};
const menuIdx = join(MEDIA, 'menus', 'index.json');
if (existsSync(menuIdx)) for (const c of JSON.parse(readFileSync(menuIdx, 'utf8')).clips) {
  index.push({ file: `menus/${c.file}`, what: MENU_WHAT[c.file] || c.file, duration: c.seconds, resolution: c.resolution, input: c.input });
}
writeFileSync(join(MEDIA, 'media-index.json'), JSON.stringify({ note: 'All media are scripted-input captures of the real game (route bot or scripted menu input). None is human play.', recordingHash: run.recordingHash, browserHash: run.browserHash, clips: index }, null, 1) + '\n');
rmSync(TMP, { recursive: true, force: true });
