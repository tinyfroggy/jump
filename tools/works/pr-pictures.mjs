#!/usr/bin/env node
// One command for PR pictures (DEVX-16 / IMP-4): renders BEFORE (a clean worktree of --ref, default
// origin/main) and AFTER (the current tree) for a room, actor or projectile kind, optionally a GIF
// clip, and writes before.png / after.png / move.gif into the pr-pictures branch (or --out DIR),
// then prints the raw.githubusercontent URLs for the PR description.
//
//   node tools/works/pr-pictures.mjs <room|actor|kind> [options]
//
//   --out DIR       write the pictures locally instead of committing to pr-pictures
//   --topic NAME    folder under pr-pictures (default: the current git branch name)
//   --ref REF       before ref/worktree (default origin/main)
//   --clip NAME     also record this clip (tools/works/record.mjs --gif) into move.gif
//   --port N        base port for the before server (after uses N+1; default two free ports)
//   --no-push       commit in the pr-pictures worktree but do not push it
//   --dry-run       validate and print the plan, render nothing
//   --help          show this text
// Rooms need PLAYWRIGHT_CORE/Chromium and the dev server (this tool starts and stops its own on
// free ports). Actors/kinds bake in Node with tools/works/art/sprite-sheet.mjs, no browser needed.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOM_ORDER } from '../../js/works/rooms.js';
import { loadCast, allSheets, resolveSheet } from './art/cast.mjs';
import { CLIPS } from './clip-scripts.mjs';

export const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const USAGE = `Usage: node tools/works/pr-pictures.mjs <room|actor|kind> [options]
  <room>        a room id from the game (A1, B6, ...)
  <actor|kind>  a cast sheet id or short name (hound, wk_hound, carrier, wk_spindle_needle)
Options:
  --out DIR     write before.png/after.png/move.gif locally (default: commit to pr-pictures)
  --topic NAME  folder under pr-pictures (default: current branch name)
  --ref REF     before worktree ref (default origin/main)
  --clip NAME   also record this clip (tools/works/record.mjs --gif) into move.gif
  --port N      base port for the before server (after uses N+1; default: free ports)
  --no-push     commit in the pr-pictures worktree but do not push
  --dry-run     print the plan without rendering or writing
  --help        show this text
Exit codes: 0 ok, 1 render/commit error, 2 bad arguments.`;

const VALUED = new Set(['out', 'topic', 'ref', 'clip', 'port']);

export function parseArgs(argv) {
  const o = { target: null, out: null, topic: null, ref: 'origin/main', clip: null, port: null, noPush: false, dryRun: false, help: false };
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { o.help = true; continue; }
    if (a === '--no-push') { o.noPush = true; continue; }
    if (a === '--dry-run') { o.dryRun = true; continue; }
    if (a.startsWith('-')) {
      const eq = a.indexOf('='), key = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (!VALUED.has(key)) throw new Error(`unknown option "${a}"`);
      if (seen.has(key)) throw new Error(`--${key} given more than once`);
      seen.add(key);
      const val = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (val === undefined || val === '' || val.startsWith('-')) throw new Error(`--${key} needs a value`);
      if (key === 'port') {
        if (!/^\d+$/.test(val) || +val < 1 || +val > 65534) throw new Error(`--port must be a whole number 1 to 65534 (got "${val}")`);
        o.port = +val;
      } else if (key === 'clip') {
        if (!CLIPS[val]) throw new Error(`unknown clip "${val}" (clips: ${Object.keys(CLIPS).join(', ')})`);
        o.clip = val;
      } else if (key === 'out') o.out = val;
      else if (key === 'topic') { if (val.includes('..') || val.startsWith('/')) throw new Error(`bad --topic "${val}"`); o.topic = val; }
      else if (key === 'ref') o.ref = val;
      continue;
    }
    if (o.target) throw new Error(`unexpected argument "${a}"`);
    o.target = a;
  }
  if (!o.help && !o.target) throw new Error('give a room id, actor or kind');
  return o;
}

export async function resolveTarget(target) {
  if (/^[ABC][0-9]{1,2}$/.test(target)) {
    if (!ROOM_ORDER.includes(target)) throw new Error(`unknown room "${target}"`);
    return { type: 'room', id: target };
  }
  const cast = await loadCast();
  const sheets = allSheets(cast);
  const id = resolveSheet(sheets, target);
  if (id) return { type: 'actor', id, target };
  throw new Error(`unknown room, actor or kind "${target}" (rooms: ${ROOM_ORDER.join(', ')}; actor: hound, carrier, wk_spindle_needle, ...)`);
}

const freePort = () => new Promise((res, rej) => {
  const s = net.createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});

function runCmd(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 300000, ...opts });
  if (r.error) throw new Error(`${cmd} failed to start: ${r.error.message}`);
  if (r.status !== 0) {
    const lines = `${r.stdout || ''}${r.stderr || ''}`.split('\n').map(s => s.trim()).filter(Boolean);
    throw new Error(`${path.basename(cmd)} ${args.slice(0, 3).join(' ')} failed: ${lines[0] || `exit ${r.status}`}`);
  }
  return r;
}

function startServer(cwd, port) {
  const env = { ...process.env, PORT: String(port) };
  const proc = spawn(process.execPath, ['tools/serve.mjs'], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const logs = [];
  proc.stdout.on('data', d => logs.push(String(d)));
  proc.stderr.on('data', d => logs.push(String(d)));
  const stop = () => { try { proc.kill('SIGTERM'); } catch { /* gone */ } };
  return { proc, logs, stop, port };
}
async function waitServer(srv, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (srv.proc.exitCode !== null) throw new Error(`dev server on port ${srv.port} exited early: ${srv.logs.join('').split('\n')[0]}`);
    try {
      const r = await fetch(`http://127.0.0.1:${srv.port}/__dev/ping`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 80));
  }
  throw new Error(`dev server on port ${srv.port} did not start within ${timeout}ms`);
}
const stopServer = srv => {
  if (!srv) return;
  try { srv.proc.kill('SIGTERM'); } catch { /* gone */ }
  // Give it a moment to release the port; escalate only if it lingers.
  try { srv.proc.unref(); } catch { /* fine */ }
};

function addWorktree(ref) {
  const base = fs.mkdtempSync(path.join(ROOT, '..', '.jump-pr-before-'));
  const dir = path.join(base, 'wt');
  try {
    runCmd('git', ['worktree', 'add', '-q', '--detach', dir, ref], { cwd: ROOT });
  } catch (e) {
    fs.rmSync(base, { recursive: true, force: true });
    throw e;
  }
  return { base, dir };
}
function removeWorktree(wt) {
  if (!wt) return;
  try { runCmd('git', ['worktree', 'remove', wt.dir], { cwd: ROOT, timeout: 30000 }); } catch { /* keep it and say nothing here */ }
  try { fs.rmSync(wt.base, { recursive: true, force: true }); } catch { /* fine */ }
}

function copyPicture(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  return to;
}

async function renderRoom(target, ref, work, opts) {
  const beforeWt = addWorktree(ref);
  const servers = [];
  try {
    let beforePort = opts.port, afterPort = opts.port ? opts.port + 1 : null;
    if (!beforePort) {
      beforePort = await freePort();
      do { afterPort = await freePort(); } while (afterPort === beforePort);
    }
    const beforeSrv = startServer(beforeWt.dir, beforePort); servers.push(beforeSrv);
    const afterSrv = startServer(ROOT, afterPort); servers.push(afterSrv);
    await waitServer(beforeSrv);
    await waitServer(afterSrv);
    const shots = (cwd, url, out) => {
      runCmd(process.execPath, ['tools/works/art/shots.mjs', target.id, '--whole-only', '--out', out], {
        cwd, env: { ...process.env, JUMP_URL: url + '/' },
      });
    };
    const beforeOut = path.join(work.dir, 'shots-before'), afterOut = path.join(work.dir, 'shots-after');
    shots(beforeWt.dir, `http://127.0.0.1:${beforePort}`, beforeOut);
    shots(ROOT, `http://127.0.0.1:${afterPort}`, afterOut);
    const pick = out => {
      const a = path.join(out, target.id, 'whole-hero.png'), b = path.join(out, target.id, 'whole.png');
      if (fs.existsSync(a)) return a;
      if (fs.existsSync(b)) return b;
      throw new Error(`shots.mjs wrote no whole-room image for ${target.id}`);
    };
    work.before = pick(beforeOut);
    work.after = pick(afterOut);
    if (opts.clip) {
      const clipOut = path.join(work.dir, 'clip');
      runCmd(process.execPath, ['tools/works/record.mjs', opts.clip, '--gif', '--out', clipOut], {
        cwd: ROOT, env: { ...process.env, JUMP_URL: `http://127.0.0.1:${afterPort}/` },
      });
      const gif = path.join(clipOut, `${opts.clip}.gif`);
      if (!fs.existsSync(gif)) throw new Error(`record.mjs wrote no ${opts.clip}.gif`);
      work.move = gif;
    }
  } finally {
    for (const s of servers) stopServer(s);
    removeWorktree(beforeWt);
  }
}

async function renderActor(target, ref, work, opts) {
  const beforeWt = addWorktree(ref);
  const servers = [];
  try {
    const beforeTool = path.join(beforeWt.dir, 'tools/works/art/sprite-sheet.mjs');
    if (!fs.existsSync(beforeTool))
      throw new Error(`${ref} has no tools/works/art/sprite-sheet.mjs yet (merge the art tool first, or pass --ref HEAD)`);
    const beforeOut = path.join(work.dir, 'actor-before'), afterOut = path.join(work.dir, 'actor-after');
    const args = (out) => ['tools/works/art/sprite-sheet.mjs', target.id, '--out', out, '--scale', '2', '--facing', 'both'];
    runCmd(process.execPath, args(beforeOut), { cwd: beforeWt.dir });
    runCmd(process.execPath, args(afterOut), { cwd: ROOT });
    const pickSheet = out => {
      const scaleTag = '@' + '2x.png';
      const a = path.join(out, `${target.id}-sheet${scaleTag}`), b = path.join(out, `${target.id}-sheet.png`);
      if (fs.existsSync(a)) return a;
      if (fs.existsSync(b)) return b;
      throw new Error(`sprite-sheet.mjs wrote no sheet image for ${target.id}`);
    };
    work.before = pickSheet(beforeOut);
    work.after = pickSheet(afterOut);
    if (opts.clip) {
      const port = opts.port || await freePort();
      const srv = startServer(ROOT, port); servers.push(srv);
      await waitServer(srv);
      const clipOut = path.join(work.dir, 'clip');
      runCmd(process.execPath, ['tools/works/record.mjs', opts.clip, '--gif', '--out', clipOut], {
        cwd: ROOT, env: { ...process.env, JUMP_URL: `http://127.0.0.1:${port}/` },
      });
      const gif = path.join(clipOut, `${opts.clip}.gif`);
      if (!fs.existsSync(gif)) throw new Error(`record.mjs wrote no ${opts.clip}.gif`);
      work.move = gif;
    }
  } finally {
    for (const s of servers) stopServer(s);
    removeWorktree(beforeWt);
  }
}
function currentBranch() {
  try {
    return spawnSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  } catch { return ''; }
}

function publishLocal(work, outDir, topic) {
  fs.mkdirSync(outDir, { recursive: true });
  copyPicture(work.before, path.join(outDir, 'before.png'));
  copyPicture(work.after, path.join(outDir, 'after.png'));
  if (work.move) copyPicture(work.move, path.join(outDir, 'move.gif'));
  return {
    dir: outDir,
    urls: { before: path.join(outDir, 'before.png'), after: path.join(outDir, 'after.png'), ...(work.move ? { move: path.join(outDir, 'move.gif') } : {}) },
  };
}

function publishPictures(work, topic, { noPush }) {
  // Add-only pictures branch, from the shared AGENTS.md recipe.
  runCmd('git', ['fetch', '-q', 'origin', 'pr-pictures'], { cwd: ROOT });
  const base = fs.mkdtempSync(path.join(ROOT, '..', '.jump-pr-pictures-'));
  const dir = path.join(base, 'wt');
  try {
    runCmd('git', ['worktree', 'add', '-q', '--detach', dir, 'origin/pr-pictures'], { cwd: ROOT });
  } catch (e) {
    fs.rmSync(base, { recursive: true, force: true });
    throw e;
  }
  try {
    const dest = path.join(dir, ...topic.split('/'));
    copyPicture(work.before, path.join(dest, 'before.png'));
    copyPicture(work.after, path.join(dest, 'after.png'));
    if (work.move) copyPicture(work.move, path.join(dest, 'move.gif'));
    const files = ['before.png', 'after.png', ...(work.move ? ['move.gif'] : [])].map(f => path.posix.join(topic, f));
    runCmd('git', ['add', ...files], { cwd: dir });
    runCmd('git', ['commit', '-q', '-m', `Pictures: ${topic}`], { cwd: dir });
    if (!noPush) {
      try {
        runCmd('git', ['push', 'origin', 'HEAD:pr-pictures'], { cwd: dir });
      } catch {
        // Fast-forward only: fetch the latest pictures tip, replay our new files on it, push again.
        runCmd('git', ['fetch', '-q', 'origin', 'pr-pictures'], { cwd: dir });
        runCmd('git', ['rebase', '-q', 'origin/pr-pictures'], { cwd: dir });
        runCmd('git', ['push', 'origin', 'HEAD:pr-pictures'], { cwd: dir });
      }
    }
    if (!noPush) {
      try { runCmd('git', ['worktree', 'remove', dir], { cwd: ROOT, timeout: 30000 }); fs.rmSync(base, { recursive: true, force: true }); } catch { /* keep if busy */ }
    }
    const raw = `https://raw.githubusercontent.com/tinyfroggy/jump/pr-pictures/${topic}`;
    return {
      dir: noPush ? dir : null,
      urls: { before: `${raw}/before.png`, after: `${raw}/after.png`, ...(work.move ? { move: `${raw}/move.gif` } : {}) },
    };
  } catch (e) {
    // Leave the worktree in place so any commit/edits are not lost; tell the caller where it is.
    e.message += ` (pr-pictures worktree left at ${dir})`;
    throw e;
  }
}

export async function run(argv) {
  let o;
  try { o = parseArgs(argv); }
  catch (e) { return { code: 2, error: e.message }; }
  if (o.help) return { code: 0, help: true };
  let target;
  try { target = await resolveTarget(o.target); }
  catch (e) { return { code: 2, error: e.message }; }
  const branch = currentBranch();
  const topic = o.topic || branch || (target.type === 'room' ? `room-${target.id}` : `actor-${target.id}`);
  const outLocal = o.out ? path.resolve(o.out) : null;
  if (o.dryRun) {
    return { code: 0, plan: { target, ref: o.ref, topic, out: outLocal, clip: o.clip, files: ['before.png', 'after.png', ...(o.clip ? ['move.gif'] : [])] } };
  }
  const workDir = fs.mkdtempSync(path.join(ROOT, '..', '.jump-pr-work-'));
  const work = { dir: workDir };
  try {
    if (target.type === 'room') await renderRoom(target, o.ref, work, o);
    else await renderActor(target, o.ref, work, o);
    const published = outLocal ? { local: true, ...publishLocal(work, outLocal, topic) } : { local: false, ...publishPictures(work, topic, { noPush: o.noPush }) };
    return { code: 0, target, topic, ...published };
  } catch (e) {
    return { code: 1, error: e.message };
  } finally {
    try { fs.rmSync(work.dir, { recursive: true, force: true }); } catch { /* fine */ }
  }
}

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  const r = await run(process.argv.slice(2));
  if (r.code !== 0) { console.error(`pr-pictures: ${r.error}`); process.exitCode = r.code; }
  else if (r.help) { console.log(USAGE); process.exitCode = 0; }
  else if (r.plan) {
    console.log(`pr-pictures: would render ${r.plan.target.type} ${r.plan.target.id} (before ${r.plan.ref} -> after current tree), topic ${r.plan.topic}`);
    console.log(`  files: ${r.plan.files.join(', ')}${r.plan.out ? ` -> ${r.plan.out}` : ' -> pr-pictures'}`);
    if (r.plan.clip) console.log(`  clip: ${r.plan.clip} (move.gif)`);
    process.exitCode = 0;
  } else {
    console.log(`pr-pictures: ${r.target.type} ${r.target.id} -> ${r.local ? r.dir : 'pr-pictures'} (${r.topic})`);
    for (const [k, v] of Object.entries(r.urls)) console.log(`${k}: ${v}`);
  }
}
