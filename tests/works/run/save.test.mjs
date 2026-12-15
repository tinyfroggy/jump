// The Unending Works: the progress save (js/works/save.js, js/core/storage.js ssetJson).
// Atomic writes, full reload, no duplicate rewards across death / retry / reload, corrupt data,
// no currency and no corpse run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, saveMod, analytics, col } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { sgetJson, ssetJson } from '../../../js/core/storage.js';
import { REST_ROOMS, ROOM_ORDER } from '../../../js/works/rooms.js';

const KEY = saveMod.SAVE_KEY;
const raw = () => globalThis.localStorage.getItem(KEY);
const record = () => JSON.parse(raw());

// Activates a real rest with real input (interact), then leaves the rest menu.
function restIn(s, room) {
  works.devEnterRoom(s.world, room);
  s.run.dev = false; s.run.flags.delete('dev');
  const r = s.run.props.rests[0];
  s.place(r.x, r.bottom); s.p.grounded = false; s.step(10);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest', `rest menu in ${room}`);
  s.step(20); s.input.tap('back'); s.step(1);
  return r;
}
// Walks right from col `from` over ZP's pickups until `done`.
function walkPickups(s, from, done) {
  s.at(from);
  s.input.hold('right');
  s.until(x => done(x), 900);
  s.input.release('right');
  s.step(2);
}

test('save: writes are atomic (staged copy, a failed write keeps the previous record)', () => {
  const s = worksSim('ZP');
  walkPickups(s, 18, x => x.run.guns.has('pistol'));
  const before = raw();
  assert.ok(record().guns.includes('pistol'));
  assert.equal(globalThis.localStorage.getItem(`${KEY}~stage`), null, 'no staging copy left behind');
  // A write that dies on the record itself (quota, tab killed): the old record survives intact.
  const st = globalThis.localStorage, set = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === KEY) throw new Error('quota'); set(k, v); };
  try {
    s.run.guns.add('sniper');
    assert.equal(saveMod.writeSave({ ...record(), guns: ['pistol', 'sniper'] }), false);
  } finally { st.setItem = set; }
  assert.equal(raw(), before, 'the previous record is untouched');
  // A torn record with the staging copy present: the reader takes the staging copy.
  ssetJson('wk.test', { a: 1 });
  st.setItem('wk.test~stage', JSON.stringify({ a: 2 }));
  st.setItem('wk.test', '{"a":');
  assert.deepEqual(sgetJson('wk.test'), { a: 2 });
  // Unserialisable data never replaces a record.
  const cyc = {}; cyc.self = cyc;
  assert.equal(ssetJson(KEY, cyc), false);
  assert.equal(raw(), before);
});

test('save: a reload restores every piece of progress', () => {
  const s = worksSim('ZP');
  walkPickups(s, 18, x => x.run.hook.owned); // pistol, sniper, ring module, hook
  s.run.flags.add('shutter:B1');
  const r = restIn(s, REST_ROOMS[0]);
  // Fit a module at the rest (real input: the rest menu lists the ring first).
  s.input.tap('interact'); s.step(20);
  s.input.tap('jump'); s.step(1);
  assert.deepEqual(s.run.equipped, ['ring']);
  s.input.tap('back'); s.step(1);
  s.run.deaths = 2;
  s.step(30);
  works.leaveWorks(s.world);
  const saved = record();
  // A new session: Continue.
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.roomId, REST_ROOMS[0]);
  assert.ok(Math.abs(t.p.x + t.p.w / 2 - r.x) < 1 && Math.abs(t.p.y + t.p.h - r.bottom) < 1, 'at the rest');
  assert.deepEqual([...run.guns].sort(), ['pistol', 'sniper']);
  assert.deepEqual(t.world.arsenal.slots.map(w => w.id).sort(), ['pistol', 'sniper']);
  assert.equal(run.hook.owned, true);
  assert.deepEqual([...run.modules], ['ring']);
  assert.deepEqual(run.equipped, ['ring']);
  assert.ok(run.flags.has('shutter:B1'));
  for (const id of ['gun:pistol', 'gun:sniper', 'module:ring', 'hook']) assert.ok(run.taken.has(id), id);
  assert.ok(run.rests.has(`rest:${REST_ROOMS[0]}`));
  assert.ok(run.visited.has(REST_ROOMS[0]));
  assert.ok(run.seenExits.size > 0);
  assert.equal(run.deaths, 2);
  assert.ok(run.time > 0 && Math.abs(run.time - saved.time) < 1e-9);
  assert.equal(run.hp, works.HEALTH.max);
});

test('save: collect, die, retry and reload never duplicate a reward', () => {
  const s = worksSim('ZP');
  walkPickups(s, 18, x => x.run.modules.has('ring'));
  const count = () => analytics.events().filter(e => e.type === 'pickup').length;
  const n0 = count();
  // Die (combat), come back, walk over the spots again.
  s.run.hp = 1;
  const c = s.center();
  s.world.damagePlayer(1, c.x + 4, c.y, 'test');
  s.idle(); s.step(1);
  assert.equal(s.run.roomId, 'ZP');
  walkPickups(s, 18, x => x.p.x > col(34));
  // Retry (R), and again.
  s.input.tap('reset'); s.step(1); s.idle();
  walkPickups(s, 18, x => x.p.x > col(34));
  assert.equal(count(), n0, 'no pickup collected twice');
  // Reload: a new session, back into the room.
  works.leaveWorks(s.world);
  const t = makeSim('flat');
  works.startWorks(t.world, 'continue', { skipScene: true });
  works.devEnterRoom(t.world, 'ZP');
  t.world.works.dev = false;
  const run = t.world.works;
  assert.ok(run.props.pickups.filter(p => p.id !== 'hook').every(p => p.taken), 'collected pickups stay gone');
  t.place(col(18), 256); t.step(2);
  t.input.hold('right'); t.until(x => x.world.works.hook.owned || x.p.x > col(37), 900); t.input.release('right');
  assert.equal(count(), n0 + 1, 'only the hook (never collected before) was new');
  const rec = record();
  for (const k of ['guns', 'modules', 'taken', 'flags', 'visited', 'rests', 'seenExits']) {
    assert.equal(new Set(rec[k]).size, rec[k].length, `${k} has no duplicates`);
  }
  assert.deepEqual(rec.guns.sort(), ['pistol', 'sniper']);
  assert.deepEqual(rec.modules, ['ring']);
  assert.deepEqual(t.world.arsenal.slots.map(w => w.id).sort(), ['pistol', 'sniper']);
});

test('save: corrupted or hand-edited data falls back safely', () => {
  const ids = { rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(['ring', 'sense', 'gunjam', 'edge', 'plate', 'haste']) };
  const cases = [
    'not json', '', '[]', 'null', '42', '{}', JSON.stringify({ v: 2, guns: ['pistol'] }),
    JSON.stringify({ v: 1, guns: 'pistol', modules: { a: 1 }, taken: [1, 2], time: 'x', deaths: -3, rest: 'A4' }),
    JSON.stringify({ v: 1, guns: ['pistol', 'pistol', 'laser', 'hook', 'sword'], modules: ['ring', 'ring', 'nope'], equipped: ['plate', 'ring'] }),
    JSON.stringify({ v: 1, modules: ['plate', 'gunjam', 'edge'], equipped: ['plate', 'gunjam', 'edge'] }),
    JSON.stringify({ v: 1, rest: { room: 'NOPE', x: 10, bottom: 10 } }),
    JSON.stringify({ v: 1, rest: { room: 'A1', x: 0, bottom: 16 } }), // inside rock
    JSON.stringify({ v: 1, rest: { room: 'A1', x: Infinity, bottom: NaN } }),
  ];
  for (const text of cases) {
    globalThis.localStorage.setItem(KEY, text);
    globalThis.localStorage.removeItem(`${KEY}~stage`);
    const s = makeSim('flat');
    let run;
    assert.doesNotThrow(() => { works.hasSave(); works.saveSummary(); run = works.startWorks(s.world, 'continue', { skipScene: true }); }, text);
    assert.ok(ROOM_ORDER.includes(run.roomId), `${text}: a real room (${run.roomId})`);
    assert.ok(!run.info.def.map[Math.floor((s.p.y + s.p.h - 1) / 16)][Math.floor((s.p.x + s.p.w / 2) / 16)].match(/[#%XYAGH]/), `${text}: not inside rock`);
    for (const g of run.guns) assert.ok(works.GUN_IDS.includes(g), `${text}: gun ${g}`);
    assert.ok(!run.guns.has('hook') && !run.guns.has('sword'));
    for (const m of run.equipped) assert.ok(run.modules.has(m));
    const cost = run.equipped.reduce((a, m) => a + { ring: 1, sense: 1, gunjam: 2, edge: 2, plate: 3, haste: 2 }[m], 0);
    assert.ok(cost <= 3, `${text}: equipped within capacity (${run.equipped})`);
    assert.equal(new Set(run.equipped).size, run.equipped.length);
    assert.ok(Number.isFinite(run.time) && run.time >= 0 && run.deaths >= 0);
    s.step(30);
    works.leaveWorks(s.world);
  }
  const v = saveMod.validateSave({ v: 1, guns: ['pistol', 'pistol'], modules: ['ring', 'ring'], equipped: ['ring', 'ring'] }, ids);
  assert.deepEqual(v.guns, ['pistol']);
  assert.deepEqual(v.equipped, ['ring']);
});

test('save: no currency and no corpse run', () => {
  const s = worksSim('ZE');
  s.step(5);
  const keys = Object.keys(record()).sort();
  assert.deepEqual(keys, ['bestTime', 'complete', 'deaths', 'equipped', 'flags', 'guns', 'hits', 'hook', 'modules', 'rest', 'rests', 'seenExits', 'shieldUsed', 'taken', 'time', 'v', 'visited']);
  for (const k of keys) assert.ok(!/money|currency|coin|geo|shard|scrap|corpse|shade|soul|drop|lost/i.test(k), k);
  // Die: nothing is dropped where the player fell, nothing is taken away.
  const props = JSON.stringify(Object.fromEntries(Object.entries(s.run.props).map(([k, v]) => [k, v.length])));
  const foes = s.world.enemies.length;
  s.run.hp = 1;
  s.at(20);
  s.input.hold('right'); s.until(x => x.run.fade, 900); s.input.release('right');
  assert.equal(s.run.fade.kind, 'death');
  s.idle(); s.step(1);
  assert.equal(JSON.stringify(Object.fromEntries(Object.entries(s.run.props).map(([k, v]) => [k, v.length]))), props, 'no corpse or drop entity');
  assert.equal(s.world.enemies.length, foes);
  assert.deepEqual(Object.keys(record()).sort(), keys);
});
