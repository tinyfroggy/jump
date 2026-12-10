// Cuts the review media of The First Trial out of the scripted-input gameplay recordings made by
// capture-chapter.mjs, using their step-exact marks (room entries, pickups, relics, boss phases).
// Every clip keeps the burned-in "SCRIPTED INPUT" label of its source.
//
//   node tools/chapter/cut-media.mjs [mediaDir]      (default reports/m3-first-trial/media)
// Expects in <mediaDir>/gameplay: gameplay-100pct-assisted, gameplay-shortcut-manual,
// gameplay-main-sequence, death-retry-demo (.mp4 + .json + -rooms/).
import { readFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const MEDIA = resolve(process.argv[2] || 'reports/m3-first-trial/media');
const G = join(MEDIA, 'gameplay');
const load = name => ({ name, mp4: join(G, `${name}.mp4`), rooms: join(G, `${name}-rooms`), ...JSON.parse(readFileSync(join(G, `${name}.json`), 'utf8')) });
const A = load('gameplay-100pct-assisted'), B = load('gameplay-shortcut-manual'), C = load('gameplay-main-sequence'), D = load('death-retry-demo');
const index = [];

const dur = v => +(v.steps / 120).toFixed(2);
const at = (v, type, pred = () => true) => { const m = v.marks.find(m => m.type === type && pred(m)); if (!m) throw new Error(`${v.name}: no ${type} mark`); return m.t; };
const roomT = (v, room, n = 0) => v.marks.filter(m => m.type === 'room' && m.room === room)[n].t;
const nextRoomT = (v, t) => { const m = v.marks.find(m => m.type === 'room' && m.t > t + 0.01); return m ? m.t : dur(v); };

function clip(v, t0, t1, dir, file, what) {
  const out = join(MEDIA, dir, file);
  mkdirSync(join(MEDIA, dir), { recursive: true });
  t0 = Math.max(0, t0); t1 = Math.min(dur(v), t1);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', t0.toFixed(2), '-to', t1.toFixed(2), '-i', v.mp4,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out]);
  index.push({ file: `${dir}/${file}`, what, source: `gameplay/${v.name}.mp4`, from: +t0.toFixed(2), to: +t1.toFixed(2), mode: v.mode });
  console.log(`${dir}/${file}  ${t0.toFixed(1)}-${t1.toFixed(1)} s of ${v.name}`);
}
function still(v, t, dir, file, what) {
  const out = join(MEDIA, dir, file);
  mkdirSync(join(MEDIA, dir), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', Math.min(t, dur(v) - 0.05).toFixed(2), '-i', v.mp4, '-frames:v', '1', out]);
  index.push({ file: `${dir}/${file}`, what, source: `gameplay/${v.name}.mp4`, at: +t.toFixed(2), mode: v.mode });
}
const segment = (v, room, n = 0) => { const t = roomT(v, room, n); return [t, nextRoomT(v, t)]; };

// gameplay/: representative clips (the full recordings stay alongside).
clip(A, 0, roomT(A, 's1') + 1, 'gameplay', 'clip-01-early-gameplay.mp4', 'Rooms 1-3: first steps, sword pogo, the pistol, the rampart pillars');
clip(C, ...segment(C, 'r04'), 'gameplay', 'clip-02-bellows-shaft-climb.mp4', 'Room 4: a 35-tile climb chaining sword, crumble hop, pistol and a bellows pod');
clip(C, ...segment(C, 'r14'), 'gameplay', 'clip-03-gauntlet.mp4', 'Room 14: the Gauntlet, every tool in turn');
clip(A, ...segment(A, 'r11'), 'gameplay', 'clip-04-kiln-chimney-rockets.mp4', 'Room 11: rocket climb through reinforced floors');
clip(D, 0, dur(D), 'gameplay', 'clip-05-death-and-retry.mp4', 'Failure loop: spikes (one heart, back to safe ground), two crawler hits with i-frames, death, respawn at the room entry with full hearts');

// weapons/: each pickup on the main path (sequence recording), banner included.
for (const m of C.marks.filter(m => m.type === 'pickup')) {
  const k = C.marks.filter(x => x.type === 'pickup').indexOf(m) + 1;
  clip(C, m.t - 3, m.t + 5, 'weapons', `${k}-${m.weapon}-${m.room}.mp4`, `${m.weapon} acquired in ${m.room}, and its first use`);
  still(C, m.t + 0.4, 'weapons', `${k}-${m.weapon}-${m.room}.png`, `${m.weapon} pickup banner`);
}
const rpgS2 = A.marks.find(m => m.type === 'pickup' && m.room === 's2');
if (rpgS2) clip(A, rpgS2.t - 2, rpgS2.t + 6, 'weapons', '6-rpg-early-secret-s2.mp4', 'the rocket launcher found early in the Forgotten Mortar secret, rocket-jumped at once');

// enemies/: rooms where each archetype is the point.
const cap = ([a, b], n = 24) => [a, Math.min(b, a + n)];
clip(C, ...cap(segment(C, 'r01')), 'enemies', 'crawler-pogo-r01.mp4', 'crawler: pogo off it to refresh air moves');
clip(C, ...cap(segment(C, 'r03')), 'enemies', 'drifter-chain-sentry-r03.mp4', 'drifters as a pogo chain over spikes; sentry orbs deflected');
clip(C, ...cap(segment(C, 'r04')), 'enemies', 'bellows-pod-r04.mp4', 'bellows pod: harmless, popping it throws you to the exit ledge');
clip(A, ...cap(segment(A, 'r06')), 'enemies', 'pods-sentries-r06.mp4', 'pods and sentries on a vertical hook climb');
clip(A, ...cap(segment(A, 'r09'), 30), 'enemies', 'bulwarks-anvil-hall-r09.mp4', 'bulwarks (front shield) and a crawler: the gate opens when the hall is clear');
clip(A, ...cap(segment(A, 'r12')), 'enemies', 'charger-wall-r12.mp4', 'charger: dodge the charge so it smashes the cracked wall for you');

// secrets/
clip(A, roomT(A, 'r03') + 4, roomT(A, 'r06'), 'secrets', 's1-undercroft.mp4', 'S1 The Undercroft: break the pillar cap, relic shelf, out into the Chain Gallery (skips the Bellows Shaft)');
clip(A, roomT(A, 'r07'), roomT(A, 'r08'), 'secrets', 's2-forgotten-mortar.mp4', 'S2 The Forgotten Mortar: high shelf, hook, cracked wall, the early rocket launcher and a relic');
clip(A, roomT(A, 'r14'), roomT(A, 'r15') + 2, 'secrets', 's3-examiners-notes.mp4', "S3 The Examiner's Notes: strike the cracked floor and fall through");

// shortcuts/
clip(B, roomT(B, 'r09'), roomT(B, 'r13'), 'shortcuts', 'k1-anvil-hall-rocket-shortcut.mp4', 'Anvil Hall shortcut: rocket onto the high ledge, rocket the reinforced wall, drop into the Slag Sluice (skips two rooms; needs the early rocket)');

// boss/
const bs = at(A, 'boss_start'), p2 = at(A, 'boss_phase', m => m.phase === 2), p3 = at(A, 'boss_phase', m => m.phase === 3), dead = at(A, 'boss_defeated');
clip(A, roomT(A, 'arena') - 0.5, p2 + 1, 'boss', 'phase-1-understanding.mp4', 'Phase 1: hand slams with floor runes and waves; pogo the stuck hand, strike the open core');
clip(A, p2 - 0.5, p3 + 1, 'boss', 'phase-2-adaptation.mp4', 'Phase 2: slag floods the floor; skim it, dodge the sweeping hand, light three runes');
clip(A, p3 - 0.5, dead + 1, 'boss', 'phase-3-mastery.mp4', 'Phase 3: the core breaks free, orb rings and dives');
clip(A, dead - 3, dur(A), 'boss', 'defeat-and-results.mp4', 'The last hit, the Examiner falls, chapter results');
still(A, roomT(A, 'arena') + 1.0, 'boss', 'arena.png', 'the Crucible Heart before the fight');
still(A, bs + 3.5, 'boss', 'phase-1.png', 'phase 1');
still(A, p2 + 6, 'boss', 'phase-2.png', 'phase 2');
still(A, p3 + 4, 'boss', 'phase-3.png', 'phase 3');
still(A, dead + 0.6, 'boss', 'defeat.png', 'defeat');
still(A, dur(A) - 0.2, 'overview', 'chapter-complete-results.png', 'chapter results screen');

// rooms/screens: one still per room (main rooms from the main-path run, secrets from the 100% run).
const scr = join(MEDIA, 'rooms', 'screens');
mkdirSync(scr, { recursive: true });
for (const [v, ids] of [[C, null], [A, ['s1', 's2', 's3']]]) {
  for (const f of readdirSync(v.rooms)) {
    const id = f.replace('.png', '');
    if (ids && !ids.includes(id)) continue;
    copyFileSync(join(v.rooms, f), join(scr, f));
  }
}
const order = ['r01', 'r02', 'r03', 'r04', 'r05', 'r06', 'r07', 'r08', 'r09', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'arena', 's1', 's2', 's3'];
const missing = order.filter(id => !existsSync(join(scr, `${id}.png`)));
if (missing.length) throw new Error(`missing room stills: ${missing}`);

// overview/: contact sheet of every room (labelled), 4 columns.
mkdirSync(join(MEDIA, 'overview'), { recursive: true });
const font = '/usr/share/fonts/noto/NotoSansMono-Regular.ttf';
const fontArg = existsSync(font) ? `fontfile=${font}:` : '';
const inputs = order.flatMap(id => ['-i', join(scr, `${id}.png`)]);
const lab = order.map((id, k) => `[${k}:v]crop=960:540:96:54,scale=480:270,drawtext=${fontArg}text='${id}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4[v${k}]`).join(';');
const pad = '[v19]'; // filler for the 20th cell
const layout = Array.from({ length: 20 }, (_, k) => `${(k % 4) * 480}_${Math.floor(k / 4) * 270}`).join('|');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-f', 'lavfi', '-i', 'color=c=0x15121a:s=480x270:d=1',
  '-filter_complex', `${lab};[19:v]null[v19];${order.map((_, k) => `[v${k}]`).join('')}${pad}xstack=inputs=20:layout=${layout}[out]`,
  '-map', '[out]', '-frames:v', '1', join(MEDIA, 'overview', 'all-rooms-contact-sheet.png')]);
index.push({ file: 'overview/all-rooms-contact-sheet.png', what: 'every room, one still each (r01-r15, arena, s1-s3)' });

writeFileSync(join(MEDIA, 'clips-index.json'), JSON.stringify(index, null, 1));
console.log(`${index.length} media items; index written to ${join(MEDIA, 'clips-index.json')}`);
