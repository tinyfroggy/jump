// DEVX-1..3: the jump-enemy-art exporter runs in Node without a browser/server, covers every
// actor module and state through the SHEETS registry, and refuses unknown actors, states, frame
// counts and malformed frames with a clear error and non-zero exit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../../tools/works/art/png.mjs';
import { loadCast, allSheets, sheetFile } from '../../tools/works/art/cast.mjs';
import { resolveActor, statePlan, USAGE } from '../../.agents/skills/jump-enemy-art/scripts/export.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, '.agents/skills/jump-enemy-art/scripts/export.mjs');
const runExport = (args, env = {}) => spawnSync(process.execPath, [CLI, ...args], {
  cwd: ROOT, encoding: 'utf8', timeout: 120000,
  env: { ...process.env, PLAYWRIGHT_CORE: '/nonexistent-export-pw', JUMP_URL: 'http://127.0.0.1:1/', ...env },
});
const tmp = () => mkdtempSync(join(tmpdir(), 'jump-export-'));
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/);

test('enemy export: runs offline, validates frames and writes JSON + PNGs (DEVX-1)', () => {
  const dir = tmp();
  try {
    const r = runExport(['hound', 'watch:2:6', 'crouch:2:12', '--out', dir]);
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /4 frames verified/);
    const files = readdirSync(dir).sort();
    assert.deepEqual(files, ['crouch0.png', 'crouch1.png', 'hound.json', 'watch0.png', 'watch1.png']);
    const json = JSON.parse(readFileSync(join(dir, 'hound.json'), 'utf8'));
    const sp = json.sprites.hound_watch;
    assert.ok(sp, 'hound_watch sprite exists');
    assert.equal(sp.frames.length, 2);
    assert.equal(sp.fps, 6);
    assert.equal(sp.kind, 'enemy');
    assert.equal(sp.palette['.'], null);
    assert.equal(sp.frames[0].length, 64);
    assert.equal(sp.frames[0][0].length, 88);
    // The PNG matches the exported frame size and is a real PNG.
    const png = decodePng(readFileSync(join(dir, 'watch0.png')));
    assert.equal(png.width, 88); assert.equal(png.height, 64);
    // No stack trace or absolute checkout path in errors/output.
    assert.doesNotMatch(r.stdout + r.stderr, new RegExp(ROOT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    noStack(r.stdout + r.stderr);
    // --help prints usage and exits 0.
    const h = runExport(['--help']);
    assert.equal(h.status, 0);
    assert.match(h.stdout, /--out DIR/);
    assert.match(USAGE, /state\[:count\[:fps\]\]/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('enemy export: old failing cases now work (carrier, crier translucent) (DEVX-1, DEVX-3)', () => {
  const dir = tmp();
  try {
    // DEVX-3: a hook-only actor (no carrierSprite export) works through its registered sheet.
    const c = runExport(['carrier', 'breathe:4:12', '--out', join(dir, 'carrier')]);
    assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
    assert.equal(JSON.parse(readFileSync(join(dir, 'carrier', 'carrier.json'), 'utf8')).sprites.carrier_breathe.frames.length, 4);
    // Claude cast with the translucent glass: alpha is kept as #rrggbbaa, not rejected.
    const cr = runExport(['crier', 'call:2:8', '--out', join(dir, 'crier')]);
    assert.equal(cr.status, 0, `${cr.stdout}${cr.stderr}`);
    const sp = JSON.parse(readFileSync(join(dir, 'crier', 'crier.json'), 'utf8')).sprites.crier_call;
    assert.ok(Object.values(sp.palette).some(v => typeof v === 'string' && /^#[0-9a-f]{6}[0-9a-f]{2}$/.test(v) && !v.endsWith('ff')),
      'translucent pixel colour kept with alpha');
    // A multi-sheet actor module exports every sheet and its states.
    const n = runExport(['npcs', '--out', join(dir, 'npcs')]);
    assert.equal(n.status, 0, `${n.stdout}${n.stderr}`);
    const npcs = JSON.parse(readFileSync(join(dir, 'npcs', 'npcs.json'), 'utf8')).sprites;
    for (const id of ['npc_keeper_idle', 'npc_keeper_near', 'npc_conduit_idle', 'npc_conduit_near']) assert.ok(npcs[id], `${id} exported`);
    assert.equal(npcs.npc_keeper_idle.frames.length, 4);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('enemy export: unknown actor/state and bad frame counts are clear named errors, no files (DEVX-2)', () => {
  const cases = [
    [['hound', 'bogus:4:12'], /export: wk_hound has no state "bogus"\. States: idle, walk, gallop, crouch, leap, recover, watch, stalk, rush/],
    [['nope', 'idle:1:6'], /export: unknown actor "nope"/],
    [['hound', 'watch:99:6'], /export: wk_hound state "watch" has 4 frame\(s\), asked for 99/],
    [['hound', 'watch:0:6'], /bad frame count "0"/],
    [['hound', 'watch:2:0'], /bad fps "0"/],
    [['hound', 'watch:2:6', 'watch:2:6'], /state "watch" given more than once/],
    [['npcs', 'idle:2:6'], /"npcs" owns 4 sheets/],
    [[], /give an actor/],
    [['hound', '--bogus'], /unknown option "--bogus"/],
  ];
  for (const [args, want] of cases) {
    const dir = tmp();
    try {
      const r = runExport([...args, '--out', dir]);
      const s = `${r.stdout}${r.stderr}`;
      assert.notEqual(r.status, 0, `${args.join(' ')} exits non-zero:\n${s}`);
      assert.match(s, want, `${args.join(' ')} error:\n${s}`);
      assert.equal(readdirSync(dir).length, 0, `${args.join(' ')} wrote nothing`);
      assert.doesNotMatch(s, new RegExp(ROOT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path');
      noStack(s);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test('enemy export: every actor module resolves and every state/frame is listed by the planner (DEVX-3)', async () => {
  const cast = await loadCast();
  const sheets = allSheets(cast);
  const files = [...new Set(Object.values(cast.SHEETS).map(sheetFile))].sort();
  assert.ok(files.length >= 28, `actor files covered: ${files.length}`);
  for (const file of files) {
    const base = file.replace(/^.*\//, '').replace(/\.js$/, '');
    const target = resolveActor(sheets, base);
    assert.ok(target.length > 0, `${file} resolves by module name "${base}"`);
  }
  // Every registered sheet's every state and full frame count is included when no spec is given.
  for (const [id, sh] of Object.entries(sheets)) {
    const short = id.startsWith('wk_') ? id.slice(3) : id;
    const targets = resolveActor(sheets, short);
    assert.ok(targets.some(t => t.id === id), `${id} resolves by its short name "${short}"`);
    const plan = statePlan(sh, [], id);
    assert.deepEqual(plan.map(p => p.state), Object.keys(sh.states));
    for (const p of plan) assert.equal(p.count, sh.states[p.state], `${id}.${p.state} full count`);
  }
  // Frame validation rejects an empty frame with a named ExportError, never a silent file.
  const { exportState, ExportError } = await import('../../.agents/skills/jump-enemy-art/scripts/export.mjs');
  assert.throws(() => exportState({ frame: () => null }, { state: 'x', count: 1 }, () => { throw new Error('not called'); }, 'probe'),
    e => e instanceof ExportError && /not a non-empty canvas/.test(e.message));
  assert.equal(USAGE.includes('--help'), true);
});
