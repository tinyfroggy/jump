// The Unending Works: save failure handling in the live run (js/works/run.js, js/main.js).
// Unreadable/unsupported saves are never wiped, owned pickups stay hidden, fake vessels grant
// no hearts, write failures warn once, hazard rests fall back to the wake point, and progress
// persists on pagehide. Regression tests for the 2026-12-15 saves QA findings S1/S2/S3/S5/S7/S10/S11/S12.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { worksSim, works, saveMod, analytics, col } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';

const KEY = saveMod.SAVE_KEY;
const reset = () => { globalThis.localStorage.clear(); saveMod.clearSave(); globalThis.localStorage.clear(); };
const base = { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
const seed = obj => saveMod.writeSave({ ...base, ...obj });
const record = () => JSON.parse(globalThis.localStorage.getItem(KEY));
// The real vessel pickup ids of the shipped world, read from the maps (never a pinned count).
function realVessels() {
  const out = [];
  for (const [id, def] of Object.entries(ROOMS)) {
    if (!def.map || id.startsWith('Z')) continue;
    def.map.forEach((line, r) => [...line].forEach((ch, c) => { if (ch === 'o') out.push(`vessel:${id}:${c},${r}`); }));
  }
  return out;
}
function walkTo(s, from, done) {
  s.at(from);
  s.input.hold('right');
  s.until(x => done(x), 900);
  s.input.release('right');
  s.step(2);
}

test('S1: a throwing storage read starts a no-save run and leaves the real save untouched', () => {
  reset();
  seed({ guns: ['pistol'], taken: ['gun:pistol'] });
  const t = makeSim('flat');
  const st = globalThis.localStorage, get = st.getItem.bind(st);
  st.getItem = () => { throw new Error('blocked'); };
  let run;
  try {
    run = works.startWorks(t.world, 'continue', { skipScene: true });
  } finally { st.getItem = get; }
  assert.equal(run.dev, true, 'unreadable save: the run must not save (like a dev run)');
  assert.equal(run.guns.size, 0, 'fresh in memory only');
  assert.equal(run.banner && run.banner.title, 'SAVE UNAVAILABLE', 'the player is told once');
  assert.deepEqual(record().guns, ['pistol'], 'the stored record was not wiped or overwritten');
  assert.equal(globalThis.localStorage.getItem(`${KEY}~stage`), null);
  works.leaveWorks(t.world);
  assert.deepEqual(record().guns, ['pistol'], 'leaving also writes nothing');
  // Once reads work again, Continue finds the save intact.
  const t2 = makeSim('flat');
  const run2 = works.startWorks(t2.world, 'continue', { skipScene: true });
  assert.ok(run2.guns.has('pistol'));
  works.leaveWorks(t2.world);
});

test('S10: Continue over a newer-version save backs it up and runs without saving over it', () => {
  reset();
  globalThis.localStorage.setItem(KEY, JSON.stringify({ v: 2, guns: ['pistol'], time: 42 }));
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.dev, true, 'no-save run over an unsupported record');
  assert.equal(run.guns.size, 0);
  assert.equal(run.banner && run.banner.title, 'SAVE FROM A NEWER VERSION');
  assert.equal(JSON.parse(globalThis.localStorage.getItem(KEY)).v, 2, 'the v2 record is still there');
  const backup = JSON.parse(globalThis.localStorage.getItem(`${KEY}~backup-v2`) || 'null');
  assert.deepEqual(backup && backup.guns, ['pistol'], 'and a backup copy was made first');
  works.leaveWorks(t.world);
  assert.equal(JSON.parse(globalThis.localStorage.getItem(KEY)).v, 2, 'leaving does not overwrite it either');
  // An explicit New Game is the player asking to start over: backup kept, fresh v1 written.
  const t2 = makeSim('flat');
  works.startWorks(t2.world, 'new', { skipScene: true });
  assert.equal(record().v, 1);
  assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(`${KEY}~backup-v2`)).guns, ['pistol']);
  works.leaveWorks(t2.world);
});

test('S2: owned modules/guns/hook stay hidden; taken-without-ownership pickups can be collected', async () => {
  async function casePickup(label, seedObj, idx, collect) {
    reset();
    seed(seedObj);
    const t = makeSim('flat');
    const run = works.startWorks(t.world, 'continue', { skipScene: true });
    works.devEnterRoom(t.world, 'ZP');
    t.world.works.dev = false; t.world.works.flags.delete('dev');
    const pk = run.props.pickups[idx];
    const wasTaken = pk.taken;
    const events0 = analytics.events().filter(e => e.type === 'pickup').length;
    t.place(pk.x, pk.bottom); t.p.grounded = false; t.step(30);
    const events1 = analytics.events().filter(e => e.type === 'pickup').length;
    works.leaveWorks(t.world);
    return { label, wasTaken, events1, events0, run, pk };
  }
  // Module owned but missing from taken: hidden by ownership, no second collection.
  {
    const r = await casePickup('module owned', { modules: ['ring'], taken: [] }, 2);
    assert.equal(r.wasTaken, true, 'owned module pickup is hidden on room entry');
    assert.equal(r.events1 - r.events0, 0, 'no second pickup event or banner');
    assert.ok(r.run.taken.has('module:ring'), 'taken reconciled on load');
  }
  // Module taken but not owned: the pickup is there and collectable.
  {
    const r = await casePickup('module taken only', { modules: [], taken: ['module:ring'] }, 2);
    assert.equal(r.wasTaken, false, 'a taken entry without ownership no longer hides the module forever');
    assert.ok(r.run.modules.has('ring'), 'collecting it owns the module');
    assert.equal(r.events1 - r.events0, 1);
  }
  // Gun taken but not owned: collectable again.
  {
    const r = await casePickup('gun taken only', { guns: [], taken: ['gun:pistol'] }, 0);
    assert.equal(r.wasTaken, false);
    assert.ok(r.run.guns.has('pistol'));
  }
  // Hook taken but not owned: collectable again.
  {
    const r = await casePickup('hook taken only', { hook: false, taken: ['hook'] }, 3);
    assert.equal(r.wasTaken, false);
    assert.equal(r.run.hook.owned, true);
  }
});

test('S3: fabricated vessel ids grant no hearts through Continue; real ones still count', () => {
  const vessels = realVessels();
  assert.ok(vessels.length >= 3, 'the world has real heart pieces to test with');
  reset();
  seed({ taken: ['vessel:fake:0,0', 'vessel:alsofake', 'vessel:', 'vessel:A1:999,999'] });
  let t = makeSim('flat');
  let run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.pieces, 0);
  assert.equal(run.maxHp, works.HEALTH.max);
  works.leaveWorks(t.world);
  // Three real vessels make exactly one heart.
  reset();
  seed({ taken: vessels.slice(0, 3) });
  t = makeSim('flat');
  run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.pieces, 3);
  assert.equal(run.maxHp, works.HEALTH.max + 1);
  works.leaveWorks(t.world);
  // A legitimately minted boss flag round-trips (never dropped).
  reset();
  seed({ flags: ['boss:counterweight', 'shutter:B1', 'trial:A8'], visited: ['B6', 'B8', 'A8'] });
  t = makeSim('flat');
  run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.ok(run.flags.has('boss:counterweight'), 'a real boss flag survives the round trip');
  assert.ok(run.flags.has('shutter:B1'));
  assert.ok(run.flags.has('trial:A8'));
  works.leaveWorks(t.world);
});

test('S5: a boss flag naming no boss of this world does not skip the fight', () => {
  reset();
  seed({ flags: ['boss:fakeboss', 'shutter:ZZ', 'trial:ZZ'] });
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.ok(!run.flags.has('boss:fakeboss'));
  assert.ok(!run.flags.has('shutter:ZZ'));
  assert.ok(!run.flags.has('trial:ZZ'));
  works.devEnterRoom(t.world, 'B6');
  assert.equal(run.boss && run.boss.name, 'counterweight', 'the Counterweight still spawns in B6');
  works.leaveWorks(t.world);
});

test('S7: a failed save write warns the player once and later persists retry', () => {
  reset();
  const s = worksSim('ZP');
  const st = globalThis.localStorage, set = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === KEY) throw new Error('quota'); set(k, v); };
  try {
    walkTo(s, 18, x => x.run.guns.has('pistol'));
    assert.ok(s.run.guns.has('pistol'), 'the pickup is held in memory');
    assert.equal(s.run.banner && s.run.banner.title, 'COULD NOT SAVE', 'the failure is shown to the player');
    assert.ok(!record().guns.includes('pistol'), 'the main record still lacks it while writes fail');
    const warned = s.run.banner;
    works.persistWorks(s.world);
    assert.equal(s.run.banner, warned, 'still failing: not warned a second time');
  } finally { st.setItem = set; }
  works.leaveWorks(s.world); // retries and now succeeds
  assert.ok(record().guns.includes('pistol'), 'a later persist saves the progress');
});

test('S11: a rest saved on a hazard tile falls back to the wake point; a real rest still works', () => {
  const hazardRest = (room, ch) => {
    const map = ROOMS[room].map;
    for (let r = 0; r < map.length; r++) for (let c = 0; c < map[r].length; c++) {
      if (map[r][c] === ch) return { room, x: c * 16 + 8, bottom: (r + 1) * 16, id: null };
    }
    throw new Error(`no ${ch} in ${room}`);
  };
  for (const [room, ch] of [['A6', '^'], ['A8', '~']]) {
    reset();
    seed({ rest: hazardRest(room, ch), visited: [room] });
    const t = makeSim('flat');
    const run = works.startWorks(t.world, 'continue', { skipScene: true });
    assert.notEqual(run.roomId, room, `a ${ch} rest in ${room} is not used`);
    assert.equal(run.roomId, 'A1', 'falls back to the wake point');
    works.leaveWorks(t.world);
  }
  // A real rest (the first 'r' room) is honoured exactly.
  const restRoom = Object.keys(ROOMS).find(id => ROOMS[id].map && ROOMS[id].map.some(l => l.includes('r')));
  const map = ROOMS[restRoom].map;
  let cell = null;
  for (let r = 0; r < map.length && !cell; r++) for (let c = 0; c < map[r].length; c++) if (map[r][c] === 'r') { cell = { c, r }; break; }
  reset();
  seed({ rest: { room: restRoom, x: cell.c * 16 + 8, bottom: (cell.r + 1) * 16, id: `rest:${restRoom}` } });
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.roomId, restRoom);
  assert.ok(Math.abs(t.p.x + t.p.w / 2 - (cell.c * 16 + 8)) < 1 && Math.abs(t.p.y + t.p.h - (cell.r + 1) * 16) < 1, 'at the real rest');
  works.leaveWorks(t.world);
});

test('S12: pagehide persistence keeps hits, time and the ending choice across an abrupt close', () => {
  reset();
  const s = worksSim('ZF');
  s.step(30);
  s.run.hits = 7;
  s.run.time = 123.5;
  s.run.flags.add('ending:1'); // chosen in the ending scene, before the scene closes
  works.persistWorks(s.world); // the call js/main.js makes on pagehide / hidden
  // Abrupt reload: a brand-new session Continue, with no leaveWorks in between.
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.hits, 7);
  assert.equal(run.time, 123.5);
  assert.ok(run.flags.has('ending:1'), 'the ending choice survives the abrupt close');
  works.leaveWorks(t.world);
});

test('S12: js/main.js wires pagehide and visibilitychange-hidden to the Works persist', () => {
  const main = readFileSync(fileURLToPath(new URL('../../../js/main.js', import.meta.url)), 'utf8');
  assert.match(main, /addEventListener\('pagehide'/, 'pagehide listener present');
  assert.match(main, /persistWorks\(world\)/, 'the hide handler persists the Works run');
  assert.match(main, /visibilitychange/, 'hidden-tab persistence present');
});
