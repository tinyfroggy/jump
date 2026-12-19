// V5-persistence-6: with JUMP_WORK, a map builder that did not finish at server start (a busy
// computer) was reported as "your work does not fit this version", and the next save replaced
// my-work.json without that work. Unfinished and refused are now different things
// (tools/works/work-keeping.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gameSandbox, startServe } from '../support/serve-kit.mjs';
import { advanceRecovered, authorUnfinished, changedEntries, entryName, setAsideClashes, unseenChanges, unseenRemedy } from '../../tools/works/work-keeping.mjs';

test('a stopped, killed or starved map builder is unfinished; a refusal of the work is not', () => {
  assert.equal(authorUnfinished(null), false);
  assert.equal(authorUnfinished({ code: 1 }, ['A9: unknown room', '1 errors']), false);
  assert.equal(authorUnfinished({ code: 1, killed: true }), true);
  assert.equal(authorUnfinished({ code: null, signal: 'SIGKILL' }), true);
  assert.equal(authorUnfinished({ code: 'ENOMEM' }), true);
  for (const line of ['Error: ENOSPC: no space left on device, write', 'FATAL ERROR: Reached heap limit - JavaScript heap out of memory'])
    assert.equal(authorUnfinished({ code: 1 }, [line]), true, line);
});

const foe = name => ({ name, base: 'crawler', hp: 5 });

test('a save may not replace or remove recovered work its editor never saw', () => {
  const recovered = changedEntries({ foes: {}, doors: [] }, { foes: { 2: foe('Mine') }, doors: [['A1', 'A9']] });
  assert.deepEqual(recovered.map(e => `${e.section} ${e.key}`), ['foes 2', 'doors A1-A9']);
  const loadedEmpty = { foes: {}, doors: [] };
  // The editor saw none of it. Adding something else, or the same thing, loses nothing.
  assert.deepEqual(unseenChanges(recovered, { foes: { 3: foe('New') }, doors: [] }, loadedEmpty), []);
  assert.deepEqual(unseenChanges(recovered, { foes: { 2: foe('Mine') } }, loadedEmpty), []);
  // Something else under the same digit would replace it.
  assert.deepEqual(unseenChanges(recovered, { foes: { 2: foe('Other') } }, loadedEmpty).map(e => e.key), ['2']);
  // A save of everything, or one without a record of what was loaded, drops what it does not carry.
  assert.equal(unseenChanges(recovered, { foes: {}, doors: [] }, null, { whole: true }).length, 2);
  assert.equal(unseenChanges(recovered, {}, null, { whole: true }).length, 2);
  // A deletion by an editor that loaded an older form does not remove it: the merge keeps it.
  assert.deepEqual(unseenChanges(recovered, { foes: {} }, { foes: { 2: foe('Older') } }), []);
  // An editor that loaded it may change or remove it.
  const loadedIt = { foes: { 2: foe('Mine') }, doors: [['A1', 'A9']] };
  assert.deepEqual(unseenChanges(recovered, { foes: {}, doors: [] }, loadedIt), []);
});

test('V6-persistence-1: advancing recovered entries to what is saved now keeps repeats saveable and unseen slots kept', () => {
  const recovered = changedEntries(
    { foes: {}, sprites: {}, doors: [] },
    { foes: { 2: foe('Mine') }, sprites: { mine_draw: { v: 1 } }, doors: [['A1', 'A9']], });
  const savedOnce = { foes: { 2: foe('EditedOnce') }, sprites: { mine_draw: { v: 1 } }, doors: [['A1', 'A9']] };
  const advanced = advanceRecovered(recovered, savedOnce);
  // The baseline follows the saved form, so a page holding exactly that may edit it again ...
  assert.deepEqual(
    unseenChanges(advanced, { foes: { 2: foe('EditedTwice') } }, savedOnce), []);
  // ... while a page that never saw any form of it may still not take the slot.
  assert.deepEqual(
    unseenChanges(advanced, { foes: { 2: foe('Sneaky') } }, { foes: {} }).map(e => e.key), ['2']);
  // Against the stale baseline the up-to-date second edit was (wrongly) unseen:
  assert.equal(unseenChanges(recovered, { foes: { 2: foe('EditedTwice') } }, savedOnce).length, 1);
  // Deleted from disk by a page that had seen it: nothing left to protect.
  assert.deepEqual(
    advanceRecovered(recovered, { foes: {}, sprites: {}, doors: [] }).map(e => e.section),
    []);
  // Untouched on disk: the baseline is unchanged.
  assert.deepEqual(advanceRecovered(recovered, {
    foes: { 2: foe('Mine') }, sprites: { mine_draw: { v: 1 } }, doors: [['A1', 'A9']],
  }), recovered);
});

test('V7-persistence-3: the remedy told after a refused unseen save is true for its save shape', () => {
  // With a base (every editor Save): reloading works — the reloaded page has seen the work.
  assert.equal(unseenRemedy(true, true), 'Reload the editor, then make your change again.');
  // Without a base the reload advice can NEVER help: that protocol sends no starting copy,
  // so the same refusal would repeat forever. The true remedies are saving through a freshly
  // loaded editor (which sends its base) or restarting the dev server.
  for (const mergedReq of [true, false]) {
    const remedy = unseenRemedy(mergedReq, false);
    assert.doesNotMatch(remedy, /Reload the editor/, 'no-base saves must not be told to reload');
    assert.match(remedy, /restart the dev server/, 'the server-restart remedy is named');
    assert.match(remedy, /editor/, 'the editor-save remedy is named');
  }
});

test('set-aside work goes back in only when nothing made since would be replaced', () => {
  const shipped = { foes: { 1: foe('Shipped') } };
  const aside = { version: 1, foes: { 2: foe('Mine') }, removed: { foes: ['1'] } };
  assert.deepEqual(setAsideClashes(shipped, aside, shipped), []);
  assert.deepEqual(setAsideClashes({ foes: { 1: foe('Shipped'), 2: foe('Mine') } }, aside, shipped), []);
  const since = { foes: { 1: foe('Changed'), 2: foe('Other') } };
  assert.deepEqual(setAsideClashes(since, aside, shipped).map(entryName), ['enemy "Mine"', 'enemy "Changed"']);
});

const HTTP_TIMEOUT_MS = 180000; // finite and load-tolerant (R-ART-10): a save validates in a sandbox copy
const http = (url, body) => new Promise((res, rej) => {
  const q = request(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' } } : {}, r => {
    let t = ''; r.setEncoding('utf8'); r.on('data', d => { t += d; }); r.on('end', () => res(t));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${url}`)));
  q.on('error', rej);
  q.end(body && JSON.stringify(body));
});

// A game copy whose map builder dies while the flag file exists, as a time-out kills it.
function busyGame(mine) {
  const dir = gameSandbox('jump-work-keeping-');
  const work = mkdtempSync(join(tmpdir(), 'jump-work-keeping-outside-'));
  const flag = join(work, 'busy');
  const author = join(dir, 'tools/works/author-works.mjs');
  writeFileSync(author, `import { existsSync as busy } from 'node:fs';\nif (busy(${JSON.stringify(flag)})) process.kill(process.pid, 'SIGKILL');\n${readFileSync(author, 'utf8')}`);
  const file = join(work, 'my-work.json');
  if (mine) writeFileSync(file, JSON.stringify(mine));
  let srv = null, url = null;
  const kill = async () => { if (srv) { const gone = new Promise(r => srv.once('close', r)); srv.kill(); await gone; srv = null; } };
  return {
    work, file,
    text: () => readFileSync(file, 'utf8'),
    names: () => Object.values(JSON.parse(readFileSync(file, 'utf8')).foes || {}).map(f => f.name).sort(),
    busy: on => (on ? writeFileSync(flag, '') : rmSync(flag, { force: true })),
    async start() {
      await kill();
      const s = await startServe({ cwd: dir, env: { JUMP_WORK: work } });
      srv = s.srv;
      assert.ok(s.up, s.log());
      url = `http://127.0.0.1:${s.port}`;
      return s.log;
    },
    ping: async () => JSON.parse(await http(`${url}/__dev/ping`)),
    async data() {
      const t = await http(`${url}/js/works/custom-data.js`);
      return JSON.parse(t.slice(t.indexOf('{', t.indexOf('export default')), t.lastIndexOf('}') + 1));
    },
    // What an editor that has just opened sends: its section, and what it loaded.
    async saveFoe(glyph, name, loaded) {
      const body = { sections: { foes: { ...loaded.foes, [glyph]: foe(name) } }, base: { foes: loaded.foes }, check: false };
      return JSON.parse(await http(`${url}/__dev/custom`, body));
    },
    // The drawing generations an editor opening now would send with its save.
    gens: async () => JSON.parse(await http(`${url}/__dev/names`)).gens,
    post: async body => JSON.parse(await http(`${url}/__dev/custom`, body)),
    async done() { await kill(); for (const d of [dir, work]) rmSync(d, { recursive: true, force: true }); },
  };
}
const MINE = { version: 1, foes: { 2: foe('Mine') } };
const served = data => Object.values(data.foes).map(f => f.name);

test('an unfinished check at start leaves the work file alone and saves wait for it', async () => {
  const game = busyGame(MINE);
  try {
    const before = game.text();
    game.busy(true);
    const log = await game.start();
    assert.doesNotMatch(log(), /does not fit/, 'not reported as a version problem');
    assert.match(log(), /could not be loaded this time/);
    assert.match((await game.ping()).notice, /not been loaded/, 'the editors can say so');
    const loaded = await game.data();
    const refused = await game.saveFoe(3, 'New', loaded);
    assert.equal(refused.saved, false, 'still busy: nothing is saved');
    assert.match(refused.errors[0], /Nothing was saved/);
    assert.equal(game.text(), before, 'the work file is untouched');
    // No longer busy: the next save loads the work first, then adds to it.
    game.busy(false);
    const saved = await game.saveFoe(3, 'New', loaded);
    assert.equal(saved.saved, true, (saved.errors || []).join(' | '));
    assert.match(saved.warnings.join(' '), /Reload the editor/);
    assert.deepEqual(game.names(), ['Mine', 'New']);
    await game.start();
    for (const name of ['Mine', 'New']) assert.ok(served(await game.data()).includes(name), `${name} after a restart`);
  } finally { await game.done(); }
});

test('the save that loads held work may not overwrite it unseen', async () => {
  const game = busyGame(MINE);
  try {
    game.busy(true);
    await game.start();
    const loaded = await game.data();
    game.busy(false);
    const refused = await game.saveFoe(2, 'Other', loaded);
    assert.equal(refused.saved, false);
    assert.match(refused.errors[0], /Nothing was saved\. Reload the editor/);
    assert.deepEqual(game.names(), ['Mine']);
    // After a reload the editor has seen it, so the same change is the person's own choice.
    const again = await game.saveFoe(2, 'Other', await game.data());
    assert.equal(again.saved, true, (again.errors || []).join(' | '));
    assert.deepEqual(game.names(), ['Other']);
  } finally { await game.done(); }
});

test('V6-persistence-1: recovered work can be edited again and again from an up-to-date page', async () => {
  const game = busyGame(MINE);
  try {
    game.busy(true);
    await game.start();
    const loadedEmpty = await game.data();
    game.busy(false);
    // The save that loads it, from a page that never saw it, may add beside it but not replace it.
    const first = await game.saveFoe(3, 'New', loadedEmpty);
    assert.equal(first.saved, true, (first.errors || []).join(' | '));
    assert.deepEqual(game.names(), ['Mine', 'New']);
    // A page that never saw it still may not put its own enemy in the recovered slot.
    const sneaky = await game.saveFoe(2, 'Sneaky', loadedEmpty);
    assert.equal(sneaky.saved, false, 'an unseen page still cannot replace the recovered enemy');
    assert.deepEqual(game.names(), ['Mine', 'New']);
    // But a reloaded page that has it may edit it — more than once (the second edit was refused
    // for the whole session before, and reloading did not help).
    const once = await game.saveFoe(2, 'EditedOnce', await game.data());
    assert.equal(once.saved, true, (once.errors || []).join(' | '));
    const twice = await game.saveFoe(2, 'EditedTwice', await game.data());
    assert.equal(twice.saved, true, `second edit of recovered work must save: ${(twice.errors || []).join(' | ')}`);
    assert.deepEqual(game.names(), ['EditedTwice', 'New']);
    // And one that never saw any version of it still cannot take the slot afterwards.
    const late = await game.saveFoe(2, 'Late', loadedEmpty);
    assert.equal(late.saved, false);
    assert.deepEqual(game.names(), ['EditedTwice', 'New']);
  } finally { await game.done(); }
});

test('V6-persistence-2: the save that loads held work is not refused as replaced by another editor when no rename history exists', async () => {
  const game = busyGame(MINE);
  try {
    game.busy(true);
    const log = await game.start();
    assert.match(log(), /could not be loaded this time/, 'the start is held');
    const loaded = await game.data();
    const gens = await game.gens(); // what an already-open editor sends
    game.busy(false);
    const r = await game.post({
      sections: { foes: { ...loaded.foes, 1: { ...loaded.foes[1], name: 'Renamed' } }, sprites: loaded.sprites },
      base: { foes: loaded.foes, sprites: loaded.sprites }, gens, check: false,
    });
    assert.equal(r.saved, true, `no other editor did anything: ${(r.errors || []).join(' | ')}`);
    assert.doesNotMatch((r.errors || []).join(' '), /replaced by another one in another editor/);
  } finally { await game.done(); }
});

test('work that does not fit is kept in a file of its own that later saves never write', async () => {
  const game = busyGame({ ...MINE, doors: [['A1', 'Z9']] });
  try {
    const log = await game.start();
    assert.match(log(), /does not fit/);
    const aside = join(game.work, 'my-work-set-aside.json');
    const kept = readFileSync(aside, 'utf8');
    assert.match(kept, /"Mine"/);
    assert.match((await game.ping()).notice, /my-work-set-aside\.json/);
    const saved = await game.saveFoe(3, 'New', await game.data());
    assert.equal(saved.saved, true, (saved.errors || []).join(' | '));
    assert.equal(readFileSync(aside, 'utf8'), kept, 'the save left the set-aside work alone');
    const after = await game.start();
    assert.match(after(), /Earlier work is still set aside/);
    assert.equal(readFileSync(aside, 'utf8'), kept, 'and so did the next start');
  } finally { await game.done(); }
});

test('set-aside work that fits again comes back, and moves to backups', async () => {
  const game = busyGame({ version: 1 });
  try {
    writeFileSync(join(game.work, 'my-work-set-aside.json'), JSON.stringify(MINE));
    const log = await game.start();
    assert.match(log(), /Earlier work that did not fit before is back in/);
    assert.ok(served(await game.data()).includes('Mine'));
    assert.deepEqual(game.names(), ['Mine']);
    assert.ok(!readdirSync(game.work).includes('my-work-set-aside.json'));
    assert.ok(readdirSync(join(game.work, 'backups')).some(n => n.includes('-brought-back-')));
  } finally { await game.done(); }
});

test('V7-persistence-3: a whole-data save is refused with a remedy that works (restart), never reload advice', async () => {
  const game = busyGame(MINE);
  try {
    game.busy(true);
    await game.start();
    const loaded = await game.data(); // a page that never saw the recovered foe
    game.busy(false);
    const first = await game.saveFoe(3, 'New', loaded); // loads the held work (and recovers foe 2)
    assert.equal(first.saved, true, (first.errors || []).join(' | '));
    // A whole-data save (no base, ever) editing the recovered foe: refused — correctly,
    // because the server cannot tell a seen edit from a blind overwrite in this shape.
    const whole = await game.data();
    whole.foes[2] = foe('WholeEdit');
    const refused = await game.post({ data: whole, check: false });
    assert.equal(refused.saved, false);
    assert.match(refused.errors[0], /Nothing was saved\./);
    assert.doesNotMatch(refused.errors[0], /Reload the editor/, 'reloading cannot help a protocol that never sends a base');
    assert.match(refused.errors[0], /restart the dev server/, 'the true remedy is named');
    assert.deepEqual(game.names(), ['Mine', 'New'], 'the recovered foe is untouched');
    // And the remedy is true: after a restart the work loads cleanly at start (nothing is
    // recovered then), so the very same whole-data save is accepted.
    await game.start();
    const accepted = await game.post({ data: whole, check: false });
    assert.equal(accepted.saved, true, (accepted.errors || []).join(' | '));
    assert.deepEqual(game.names(), ['New', 'WholeEdit']);
  } finally { await game.done(); }
});
