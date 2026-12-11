// Cuts the M4.1 gameplay clips from the scripted-input recordings of M4 and M4.1.
// The recordings come from tools/chapter/capture-chapter.mjs: the same route bot run, replayed
// step-exactly in each build. Both recordings carry the same replay hash, so they show the same
// simulation frame for frame, and a clip at the same time shows the same moment in both builds.
//
//   node tools/m41/cut-media.mjs <m4Recording.mp4> <m41Recording.mp4> <outDir>
// (each .mp4 sits next to its .json marks file)
//
// Writes:
//   fast-gameplay.mp4  M4.1 at 3x: R05-R06 shafts, then R08-R09 halls (no secret entrance on screen)
//   boss-fight.mp4     M4.1 at 3x: the whole Crucible Heart fight, captioned by phase
//   ab-traversal.mp4   M4 | M4.1 side by side at 2x, the same R08-R09 moment
//   ab-boss.mp4        M4 | M4.1 side by side at 2x, each boss phase
// Every frame carries a SCRIPTED INPUT label: none of this is human play.
import { readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const [m4Mp4, m41Mp4, outDir] = process.argv.slice(2).map(p => resolve(p));
const OUT = outDir || resolve('reports/m4.1-artistic-excellence/media/clips');
mkdirSync(OUT, { recursive: true });
const meta = f => JSON.parse(readFileSync(f.replace(/\.mp4$/, '.json'), 'utf8'));
const A = meta(m4Mp4), B = meta(m41Mp4);
if (A.recordingHash !== B.recordingHash) throw new Error(`recordings differ: M4 ${A.recordingHash}, M4.1 ${B.recordingHash}`);
if (!A.hashMatch || !B.hashMatch) throw new Error('a browser replay did not match its recording');
const TMP = join(tmpdir(), `m41-cut-${process.pid}`); mkdirSync(TMP, { recursive: true });
let n = 0;
const tf = s => { const f = join(TMP, `t${n++}.txt`); writeFileSync(f, s); return f; };
const draw = (s, pos, size) => `drawtext=textfile='${tf(s)}':fontcolor=white@0.9:fontsize=${size}:box=1:boxcolor=black@0.6:boxborderw=8:${pos}`;
const LABEL = 'SCRIPTED INPUT (route bot) - not human play';
const ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', '30', '-an', '-movflags', '+faststart'];
// capture-chapter: 1152x648 page, the 960x540 canvas (2x the view) at (96,54).
const CROP = 'crop=960:540:96:54';
const roomT = (r, room, k = 0) => r.marks.filter(m => m.type === 'room' && m.room === room)[k].t;
const markT = (r, type, pred = () => true) => r.marks.find(m => m.type === type && pred(m)).t;
const dur = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim();
const ff = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const index = [];

function single(t0, t1, cap, out) {
  ff(['-ss', t0.toFixed(2), '-to', t1.toFixed(2), '-i', m41Mp4, '-vf', [CROP, 'scale=1440:810:flags=neighbor', cap && draw(cap, 'x=18:y=h-th-14', 24), draw(LABEL, 'x=w-tw-16:y=h-th-14', 18)].filter(Boolean).join(','), ...ENC, out]);
  return out;
}
function pair(t0, t1, cap, out) {
  const side = (i, name) => `[${i}:v]${CROP},${draw(name, 'x=(w-tw)/2:y=12', 22)}[${'lr'[i]}]`;
  ff(['-ss', t0.toFixed(2), '-to', t1.toFixed(2), '-i', m4Mp4, '-ss', t0.toFixed(2), '-to', t1.toFixed(2), '-i', m41Mp4, '-filter_complex',
    `${side(0, 'M4')};${side(1, 'M4.1')};[l][r]hstack=inputs=2,pad=iw+8:ih+44:4:0:color=black${cap ? ',' + draw(cap, 'x=18:y=h-th-12', 20) : ''},${draw(LABEL, 'x=w-tw-16:y=h-th-12', 18)}`,
    ...ENC, out]);
  return out;
}
function concat(parts, out) {
  const list = join(TMP, `l${n++}.txt`); writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
}

// Fast gameplay: the shafts and the halls. (R03, R07 and R14 are skipped: their secret entrances are visible.)
const fg = [
  single(roomT(B, 'r05'), roomT(B, 'r07'), 'R05 Chain Gallery, R06 Pressure Lift', join(TMP, 'fg1.mp4')),
  single(roomT(B, 'r08'), roomT(B, 'r10'), 'R08 Quench Pools, R09 Anvil Hall', join(TMP, 'fg2.mp4')),
];
concat(fg, join(OUT, 'fast-gameplay.mp4'));
index.push({ file: 'clips/fast-gameplay.mp4', what: 'Fast gameplay at full speed: R05-R06 (vertical shafts) then R08-R09 (forge halls). 3x the 480x270 view', seconds: dur(join(OUT, 'fast-gameplay.mp4')), input: 'scripted (route bot, assisted switching)' });

// Boss: the whole fight, phase captions from the marks.
const a0 = roomT(B, 'arena'), p2 = markT(B, 'boss_phase', m => m.phase === 2), p3 = markT(B, 'boss_phase', m => m.phase === 3);
const dead = markT(B, 'boss_defeated'), res = markT(B, 'results');
const bp = [
  single(a0, p2, 'The Crucible Heart - phase 1: dark glass, molten seam', join(TMP, 'b1.mp4')),
  single(p2, p3, 'Phase 2 - molten metal fills the lower panes', join(TMP, 'b2.mp4')),
  single(p3, dead, 'Phase 3 - every pane glows, the rim cracks open', join(TMP, 'b3.mp4')),
  single(dead, Math.min(res + 2, B.steps / 120), 'Defeated - the glass goes dead, a cool shaft from the roof', join(TMP, 'b4.mp4')),
];
concat(bp, join(OUT, 'boss-fight.mp4'));
index.push({ file: 'clips/boss-fight.mp4', what: `Boss readability: the whole Crucible Heart fight, phase by phase, with the arena's phase response (phase 2 at ${(p2 - a0).toFixed(1)} s, phase 3 at ${(p3 - a0).toFixed(1)} s, defeat at ${(dead - a0).toFixed(1)} s)`, seconds: dur(join(OUT, 'boss-fight.mp4')), input: 'scripted (route bot, assisted switching)' });

// A/B in motion: the same simulation in both builds.
pair(roomT(B, 'r08'), roomT(B, 'r10'), 'Same scripted run, same frames: only the art differs', join(OUT, 'ab-traversal.mp4'));
index.push({ file: 'clips/ab-traversal.mp4', what: 'M4 (left) and M4.1 (right), the same R08-R09 traversal frame for frame', seconds: dur(join(OUT, 'ab-traversal.mp4')), input: 'scripted (route bot, assisted switching)' });
const ab = [
  pair(p2 - 3, p2 + 5, 'Boss phase 1 -> 2', join(TMP, 'ab1.mp4')),
  pair(p3 - 3, p3 + 5, 'Boss phase 2 -> 3', join(TMP, 'ab2.mp4')),
  pair(dead - 1, dead + 4, 'Boss defeated', join(TMP, 'ab3.mp4')),
];
concat(ab, join(OUT, 'ab-boss.mp4'));
index.push({ file: 'clips/ab-boss.mp4', what: 'M4 (left) and M4.1 (right) at each boss phase change and the defeat, frame for frame', seconds: dur(join(OUT, 'ab-boss.mp4')), input: 'scripted (route bot, assisted switching)' });

writeFileSync(join(OUT, 'gameplay-index.json'), JSON.stringify({ note: 'Cut from the scripted route-bot recordings. Not human play.', recordingHash: B.recordingHash, m4BrowserHash: A.browserHash, m41BrowserHash: B.browserHash, clips: index }, null, 1) + '\n');
rmSync(TMP, { recursive: true, force: true });
console.log(index.map(c => `${c.file} ${c.seconds.toFixed(1)} s`).join('\n'));
