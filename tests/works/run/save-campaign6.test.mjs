// The Unending Works: saves QA campaign 6 regression tests (S6-1 .. S6-8, B6-3).
// Each test names the finding it pins. Plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { works, saveMod } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { setStorageNs, ssetJson, sgetJsonState, storageToken } from '../../../js/core/storage.js';
import { SETTINGS_KEY, loadSettings, setSetting } from '../../../js/core/settings.js';
import { AUDIO_KEY, loadWorksAudio, setLevel as setAudioLevel } from '../../../js/works/audio/settings.js';

const KEY = saveMod.SAVE_KEY, LS = globalThis.localStorage;
const base = { rest: null, guns: ['pistol'], hook: false, modules: [], equipped: [], taken: ['gun:pistol'], flags: [], visited: ['A1'], rests: [], seenExits: [], time: 12, deaths: 7, hits: 3, shieldUsed: false, complete: false, bestTime: null };
const reset = () => { setStorageNs(''); LS.clear(); saveMod.clearSave(); LS.clear(); };
const rawMain = () => LS.map.get(KEY) ?? null;

// Run fn with getItem throwing (and therefore unreadable) for every key; restores after.
function withReadsBlocked(fn) {
  const orig = LS.getItem.bind(LS);
  LS.getItem = () => { throw new Error('getItem unavailable'); };
  try { return fn(); } finally { LS.getItem = orig; }
}

test('S6-1/B6-3: New Game while the save record is unreadable is a no-save run and leaves the record intact', () => {
  reset();
  saveMod.writeSave(base); // deaths 7, pistol
  const before = rawMain();
  const s = makeSim('flat');
  const run = withReadsBlocked(() => works.startWorks(s.world, 'new', { skipScene: true }));
  assert.equal(run.dev, true, 'an unreadable record means a no-save (dev) run');
  assert.equal(run.saveReadFailed, true);
  assert.equal(run.banner && run.banner.title, 'SAVE UNAVAILABLE');
  assert.equal(rawMain(), before, 'the unreadable record was not cleared or overwritten');
  works.leaveWorks(s.world);
  // Even a newer-version record must not be wiped while unreadable (preserve refuses, not "nothing there").
  reset();
  LS.map.set(KEY, JSON.stringify({ v: 2, guns: ['rpg'], deaths: 42 }));
  assert.equal(withReadsBlocked(() => saveMod.preserveUnsupportedSave('main')), false, 'unreadable scan is a refusal, not null');
  const s2 = makeSim('flat');
  const run2 = withReadsBlocked(() => works.startWorks(s2.world, 'new', { skipScene: true }));
  assert.equal(run2.dev, true);
  assert.ok(rawMain().includes('"deaths":42'), 'the v2 record survives');
  works.leaveWorks(s2.world);
  reset();
});

test('S6-2: a transient read failure at savedToken capture does not lock saving out for the session', () => {
  reset();
  saveMod.writeSave({ ...base, deaths: 3 });
  const origGet = LS.getItem.bind(LS);
  let gets = 0;
  LS.getItem = k => {
    if (k === KEY) { gets++; if (gets === 3) throw new Error('transient getItem failure'); }
    return origGet(k);
  };
  const s = makeSim('flat');
  let run;
  try { run = works.startWorks(s.world, 'continue', { skipScene: true }); }
  finally { LS.getItem = origGet; }
  assert.notEqual(String(run.savedToken).slice(0, 12), 'unavailable:', 'the captured token is disarmed, not the unavailable sentinel');
  run.deaths = 99;
  works.persistWorks(s.world);
  assert.equal(JSON.parse(rawMain()).deaths, 99, 'the first persist after recovery lands');
  run.deaths = 100;
  works.persistWorks(s.world);
  assert.equal(JSON.parse(rawMain()).deaths, 100, 'later persists keep working');
  works.leaveWorks(s.world);
  reset();
});

test('S6-3: a torn main write on the token-guarded path recovers the complete new record from stage', () => {
  reset();
  LS.clear();
  const origSet = LS.setItem.bind(LS);
  let torn = false;
  LS.setItem = (k, v) => {
    if (torn && k === 'c6k') { LS.map.set(k, String(v).slice(0, 12)); throw new Error('crash mid-write'); }
    origSet(k, v);
  };
  try {
    assert.equal(ssetJson('c6k', { v: 1, deaths: 1 }), true);
    const tok = storageToken('c6k');
    torn = true;
    const ok = ssetJson('c6k', { v: 1, deaths: 2 }, tok);
    torn = false;
    assert.equal(ok, false, 'the torn write itself reports failure');
    const st = sgetJsonState('c6k');
    assert.equal(st.status, 'ok', 'the reader recovers instead of reporting invalid');
    assert.equal(st.value.deaths, 2, 'the complete new record survives in the stage copy');
    // A reload re-captures the token from the (torn) main slot and can save again.
    assert.equal(ssetJson('c6k', { v: 1, deaths: 3 }, storageToken('c6k')), true, 'writes work again with the re-captured token');
    assert.equal(sgetJsonState('c6k').value.deaths, 3);
  } finally { LS.setItem = origSet; torn = false; reset(); }
});

test('S6-4: settings loaded while unreadable never overwrite the record they never saw', () => {
  reset();
  ssetJson(SETTINGS_KEY, { v: 2, values: { master: 1, music: 2 }, controls: {} });
  withReadsBlocked(() => loadSettings());
  assert.equal(setSetting('master', 9), false, 'the first save after a blind load refuses');
  const stored = JSON.parse(LS.getItem(SETTINGS_KEY));
  assert.equal(stored.v, 2, 'the newer-version record is intact');
  assert.equal(stored.values.master, 1);
  assert.ok(LS.getItem(`${SETTINGS_KEY}~backup-v2`), 'and it was backed up once readable');
  // Works-audio sibling.
  reset();
  ssetJson(AUDIO_KEY, { v: 2, levels: { master: 1, music: 2 }, mutes: {} });
  withReadsBlocked(() => loadWorksAudio());
  assert.equal(setAudioLevel('music', 5), false, 'audio: a blind load refuses the first save too');
  assert.equal(JSON.parse(LS.getItem(AUDIO_KEY)).v, 2);
  // Control: a blind load over genuinely empty storage still saves after recovery (S5-4).
  reset();
  withReadsBlocked(() => loadSettings());
  assert.equal(setSetting('master', 4), true);
  reset();
});

test('S6-5: flags this world never mints are dropped; mintable ones are kept (hand-edits of valid flags are by design)', () => {
  reset();
  const seed = (obj = {}) => { LS.clear(); saveMod.writeSave({ ...base, guns: [], taken: [], ...obj }); };
  const continueFlags = flags => {
    seed({ flags });
    const s = makeSim('flat');
    const run = works.startWorks(s.world, 'continue', { skipScene: true });
    const out = [...run.flags];
    works.leaveWorks(s.world);
    return out;
  };
  // Never minted anywhere: A1 has no trial and no shutter, B1 has no ladder lever, that wall
  // coordinate is no cracked tile, that kill coordinate is no foe spawn.
  const forged = continueFlags(['trial:A1', 'shutter:A1', 'ladder:B1', 'wall:B1:999,999', 'kill:A1:1,2']);
  for (const f of ['trial:A1', 'shutter:A1', 'ladder:B1', 'wall:B1:999,999', 'kill:A1:1,2']) {
    assert.ok(!forged.includes(f), `${f} is dropped`);
  }
  // Mintable flags (a player hand-editing these in is the client-side save contract, by design).
  const realWall = works.parseRoom('A1').def.map.flatMap((row, r) => [...row].map((ch, c) => (ch === 'X' || ch === 'Y') ? `wall:A1:${c},${r}` : null)).find(Boolean);
  const realKill = works.parseRoom('A2').ents.filter(e => e.type === 'enemy').map(e => works.killKey('A2', e.spawn)).find(Boolean);
  const legit = continueFlags(['trial:A8', 'shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7', realWall, realKill]);
  for (const f of ['trial:A8', 'shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7', realWall, realKill]) {
    assert.ok(legit.includes(f), `${f} survives`);
  }
  // bestTime is minted only by a separate map's Goal, never on the main world.
  seed({ complete: true, flags: ['boss:registrar'], bestTime: 0.001 });
  const s = makeSim('flat');
  const run = works.startWorks(s.world, 'continue', { skipScene: true });
  assert.equal(run.complete, true);
  assert.equal(run.bestTime, null, 'a main-world bestTime is dropped');
  works.leaveWorks(s.world);
  reset();
});

test('S6-6: Continue at a rest recharges the Ledger Plate', () => {
  reset();
  let restRoom = null, restEnt = null;
  for (const id of Object.keys(works.WORKS_ROOMS).filter(r => works.WORKS_ROOMS[r].world === 'main')) {
    const e = works.parseRoom(id).ents.find(x => x.type === 'rest');
    if (e) { restRoom = id; restEnt = e; break; }
  }
  assert.ok(restEnt, 'a shipped rest exists');
  saveMod.writeSave({
    ...base, rest: { room: restRoom, x: restEnt.x, bottom: restEnt.bottom, id: restEnt.id },
    modules: ['plate'], equipped: ['plate'], taken: ['module:plate'], shieldUsed: true,
  });
  const s = makeSim('flat');
  const run = works.startWorks(s.world, 'continue', { skipScene: true });
  assert.equal(run.shieldUsed, false, 'spawning at the rest recharges the plate');
  const hp = run.hp;
  s.world.damagePlayer(1, s.p.x - 20, s.p.y + 4, 'campaign6');
  assert.equal(run.hp, hp, 'the recharged plate absorbs the first hit');
  works.leaveWorks(s.world);
  reset();
});

test('S6-7: a tombstone that failed under quota does not let the legacy save resurface after a reload (same tab)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-s67-'));
  try {
    const lsFile = join(dir, 'ls.json'), ssFile = join(dir, 'ss.json');
    writeFileSync(lsFile, JSON.stringify({ 'jump.works.v1': JSON.stringify({ ...base, deaths: 9 }) }));
    writeFileSync(ssFile, '{}');
    const storageUrl = new URL('../../../js/core/storage.js', import.meta.url).href;
    const script = `
      import { writeFileSync, readFileSync } from 'node:fs';
      const load = f => new Map(Object.entries(JSON.parse(readFileSync(f, 'utf8'))));
      const save = (f, m) => writeFileSync(f, JSON.stringify(Object.fromEntries(m)));
      const mk = f => { const m = load(f); return {
        getItem: k => m.has(k) ? m.get(k) : null,
        setItem: (k, v) => { if (process.env.BLOCK_TOMB === '1' && String(v).includes('\\u0000removed')) throw new Error('quota');
          m.set(k, String(v)); save(f, m); },
        removeItem: k => { m.delete(k); save(f, m); }, clear: () => { m.clear(); save(f, m); } }; };
      globalThis.localStorage = mk(process.env.LS_FILE);
      globalThis.sessionStorage = mk(process.env.SS_FILE);
      globalThis.JUMP_STORAGE_NS = 'jump-mv:';
      const st = await import(${JSON.stringify(storageUrl)});
      if (process.env.PHASE === 'clear') { console.log('sremove=' + st.sremove('jump.works.v1')); }
      else { const r = st.sgetJsonState('jump.works.v1'); console.log('status=' + r.status); }
    `;
    const run = (phase, block) => execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8', env: { ...process.env, LS_FILE: lsFile, SS_FILE: ssFile, PHASE: phase, BLOCK_TOMB: block },
    }).trim();
    assert.equal(run('clear', '1'), 'sremove=false', 'the tombstone is refused under quota (in-session the run already goes no-save)');
    assert.equal(run('reload', '0'), 'status=absent', 'after a same-tab reload the legacy seed does not resurface as a save');
    assert.ok(JSON.parse(readFileSync(lsFile, 'utf8'))['jump.works.v1'].includes('"deaths":9'), 'the legacy slot itself is untouched');
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

test('S6-8: a corrupt record is backed up before it is replaced, and the player is told', () => {
  reset();
  LS.map.set(KEY, '{"v":1,"deaths":');
  const s = makeSim('flat');
  const run = works.startWorks(s.world, 'continue', { skipScene: true });
  assert.equal(LS.getItem(`${KEY}~backup-invalid`), '{"v":1,"deaths":', 'the corrupt bytes are preserved');
  assert.equal(run.banner && run.banner.title, 'SAVE COULD NOT BE READ');
  assert.equal(JSON.parse(rawMain()).v, 1, 'a fresh record takes the slot after the backup');
  works.leaveWorks(s.world);
  // A versionless record shape is corruption-shaped too: same preservation.
  reset();
  LS.map.set(KEY, JSON.stringify({ deaths: 9, guns: ['pistol'] }));
  const s2 = makeSim('flat');
  const run2 = works.startWorks(s2.world, 'continue', { skipScene: true });
  assert.ok(LS.getItem(`${KEY}~backup-invalid`).includes('"deaths":9'));
  assert.equal(run2.banner && run2.banner.title, 'SAVE COULD NOT BE READ');
  works.leaveWorks(s2.world);
  // If the backup cannot land, the run goes no-save and the bytes stay put.
  reset();
  LS.map.set(KEY, '{"v":1,"deaths":');
  const origSet = LS.setItem.bind(LS);
  LS.setItem = () => { throw new Error('quota'); };
  const s3 = makeSim('flat');
  let run3;
  try { run3 = works.startWorks(s3.world, 'continue', { skipScene: true }); }
  finally { LS.setItem = origSet; }
  assert.equal(run3.dev, true, 'an unbacked corrupt record is never overwritten');
  assert.equal(rawMain(), '{"v":1,"deaths":');
  assert.equal(run3.banner && run3.banner.title, 'SAVE COULD NOT BE READ');
  works.leaveWorks(s3.world);
  reset();
});

test('S6-1/S6-8: the title asks before New Game over an unreadable or damaged save', async () => {
  const menuMod = await import('../../../js/ui/menu.js');
  const acts = (over = {}) => ({
    stationList: () => [], trialSaved: () => false,
    worksSaved: () => false, worksUnsupported: () => false, worksInfo: () => null,
    worksMaps: () => [], devServer: () => false, worksPlayed: () => false,
    worksContinue: () => {}, worksNew: () => {}, trialContinue: () => {}, trialNew: () => {},
    test: () => {}, tutorial: () => {}, exportAnalytics: () => {}, title: () => {}, worksMap: () => {}, worksRetry: () => {},
    ...over,
  });
  const press = names => ({ pressed: a => names.includes(a), mouseMoved: false, mouseX: -1, mouseY: -1, justPressed: new Set() });
  for (const [name, pattern] of [['worksUnreadable', /could not be read/], ['worksCorrupt', /damaged/]]) {
    const m = menuMod.createMenu();
    m.root = 'works';
    menuMod.openTitle(m);
    const a = acts({ [name]: () => true });
    assert.deepEqual(menuMod.menuLabels(m, {}, a)[0], 'New Game');
    menuMod.updateMenu(m, press(['confirm']), {}, a);
    assert.equal(m.screen, 'confirm', `${name}: New Game asks first`);
    assert.match(m.confirm.item.confirm, pattern);
    assert.equal(m.cursor, 1, 'the question defaults to No');
  }
});

test('S6-8: hasCorruptSave distinguishes a damaged record at the title', () => {
  reset();
  assert.equal(works.hasCorruptSave('main'), false, 'no record: nothing corrupt');
  LS.map.set(KEY, '{"v":1,"deaths":');
  assert.equal(works.hasCorruptSave('main'), true);
  assert.equal(works.hasSave('main'), false);
  reset();
});
