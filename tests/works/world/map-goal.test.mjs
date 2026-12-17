// A separate map's Goal tile (F): refused in The Unending Works, and finishing a separate map
// marks that map's own save complete with its best time kept (the main save untouched, a dev
// play-test saving nothing). Tried in a throwaway copy like tests/works/world/maps.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSave } from '../../../js/works/save.js';
import { MAPS } from '../../../js/works/room-maps.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const CW = 30, CH = 17;

function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-map-goal-'));
  for (const d of ['js', 'tools', 'tests']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const node = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout}${e.stderr}` }; }
  };
  return { dir, author: (...a) => node('tools/works/author-works.mjs', ...a), script: (name, body) => { writeFileSync(join(dir, name), body); return node(name); }, done: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}
function oneCell(extra = []) {
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) => (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')));
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
}
const P = { c: 3, r: CH - 3, ch: 'P' };
const GOAL = { c: 12, r: CH - 3, ch: 'F' };
// "My Map" with its Goal flag in the start room.
const GOAL_MAP = () => ({
  ...EMPTY,
  rooms: {
    A9: { name: 'Home', rects: [[1, 10, 1, 1]], map: oneCell([P, GOAL]), params: {}, world: 'my-map', start: true, worldName: 'My Map' },
    A10: { name: 'Next Door', rects: [[2, 10, 1, 1]], map: oneCell(), params: {}, world: 'my-map' },
  },
  doors: [['A9', 'A10', {}]],
});

test('goal: a save keeps a valid best time and drops a bad one', () => {
  const ids = { rooms: new Set(['A1']), weapons: new Set(), modules: new Set() };
  assert.equal(validateSave({ v: 1, complete: true, bestTime: 12.5 }, ids).bestTime, 12.5, 'bestTime is minted together with complete (S2-10)');
  assert.equal(validateSave({ v: 1, bestTime: -3 }, ids).bestTime, null);
  assert.equal(validateSave({ v: 1, bestTime: 'fast' }, ids).bestTime, null);
  assert.equal(validateSave({ v: 1 }, ids).bestTime, null, 'an old save without the field still loads');
});

test('goal: the Goal tile is refused in The Unending Works', () => {
  const mainRoom = { ...EMPTY, rooms: { A9: { name: 'Annex', rects: [[1, 11, 1, 1]], map: oneCell([GOAL]), params: {} } } };
  // A Goal painted into a shipped room (an override of A1).
  const a1 = MAPS.A1.map(l => [...l]);
  outer: for (let r = 0; r < a1.length; r++) for (let c = 0; c < a1[r].length; c++) if (a1[r][c] === '.') { a1[r][c] = 'F'; break outer; }
  const override = { ...EMPTY, overrides: { A1: { map: a1.map(l => l.join('')) } } };
  for (const [what, data] of [['a new room of the Works', mainRoom], ['a repainted shipped room', override]]) {
    const s = sandbox(data);
    try {
      const r = s.author('--check');
      assert.ok(!r.ok, `${what}: refused`);
      assert.match(r.out, /Goal tile F can only go in a room of your own map, not in The Unending Works/, what);
    } finally { s.done(); }
  }
});

test('goal: reaching it finishes the map in its own save; a slower repeat keeps the best time; a dev run saves nothing', () => {
  const s = sandbox(GOAL_MAP());
  try {
    assert.ok(s.author().ok);
    const r = s.script('goal-run.mjs', `
      import { makeSim } from './tests/support/harness.mjs';
      import './js/works/view/ui.js';
      const works = await import('./js/works/run.js');
      const { saveKey } = await import('./js/works/save.js');
      const menuMod = await import('./js/ui/menu.js');
      const walkToGoal = sim => { sim.input.hold('right'); const n = sim.until(() => !!(sim.world.works && sim.world.works.ui && sim.world.works.ui.kind === 'finished'), 2400); sim.input.release('right'); return n; };
      const out = {};
      const sim = makeSim('flat');
      const run = works.startWorks(sim.world, 'new', { skipScene: true, map: 'my-map' });
      out.steps = walkToGoal(sim);
      out.ui = run.ui; out.complete = run.complete;
      out.summary = works.saveSummary('my-map');
      out.maps = works.worksMaps();
      out.mainSaved = localStorage.getItem(saveKey('main'));
      out.raw = JSON.parse(localStorage.getItem(saveKey('my-map')));
      const menu = menuMod.createMenu(); menu.root = 'works'; menu.screen = 'training'; menu.sub = 'maps';
      out.mapLabels = menuMod.menuLabels(menu, sim.world, { worksMaps: works.worksMaps, stationList: () => [] });
      sim.step(30);
      sim.input.hold('confirm'); sim.step(2); sim.input.release('confirm');
      out.afterEnter = { toTitle: !!run.toTitle, ui: run.ui };
      const sim2 = makeSim('flat');
      const run2 = works.startWorks(sim2.world, 'continue', { skipScene: true, map: 'my-map' });
      run2.time = (out.ui.time || 0) + 30;
      walkToGoal(sim2);
      out.second = { ui: run2.ui, bestTime: run2.bestTime };
      out.summary2 = works.saveSummary('my-map');
      const rawBeforeDev = localStorage.getItem(saveKey('my-map'));
      const sim3 = makeSim('flat');
      const run3 = works.startWorks(sim3.world, 'new', { skipScene: true, dev: true, map: 'my-map' });
      walkToGoal(sim3);
      out.dev = { ui: run3.ui, bestTime: run3.bestTime, rawUnchanged: localStorage.getItem(saveKey('my-map')) === rawBeforeDev, mainSaved: localStorage.getItem(saveKey('main')) };
      console.log(JSON.stringify(out));
    `);
    assert.ok(r.ok, r.out);
    const out = JSON.parse(r.out.trim().split('\n').pop());
    assert.ok(out.steps >= 0, 'walking right reaches the Goal');
    assert.equal(out.ui.kind, 'finished');
    assert.equal(out.ui.name, 'My Map');
    assert.equal(out.ui.rooms, 1);
    assert.equal(out.ui.total, 2);
    assert.equal(out.ui.deaths, 0);
    assert.ok(out.ui.time > 0, 'the finish time is recorded');
    assert.equal(out.complete, true);
    assert.equal(out.summary.complete, true);
    assert.equal(out.summary.bestTime, out.ui.time, 'the saved best time is the finish time');
    assert.equal(out.raw.complete, true, "the map's own save is marked complete");
    assert.equal(out.raw.bestTime, out.ui.time);
    assert.equal(out.mainSaved, null, 'the main game save is untouched');
    assert.deepEqual(out.maps, [{ id: 'my-map', name: 'My Map', saved: true, complete: true, bestTime: out.ui.time }]);
    assert.ok(out.mapLabels.includes('✓ My Map · Continue'), `the title shows the finished map (got ${out.mapLabels})`);
    assert.equal(out.afterEnter.toTitle, true, 'Enter on the results screen goes back to the title');
    assert.ok(out.second.ui.time > out.ui.time, 'the repeat run finished slower');
    assert.equal(out.second.bestTime, out.ui.time, 'the best time is kept');
    assert.equal(out.summary2.bestTime, out.ui.time);
    assert.equal(out.dev.ui.kind, 'finished', 'a play-test shows the same results screen');
    assert.equal(out.dev.bestTime, null, 'a play-test records no best time');
    assert.equal(out.dev.rawUnchanged, true, 'a play-test saves nothing');
    assert.equal(out.dev.mainSaved, null);
  } finally { s.done(); }
});
