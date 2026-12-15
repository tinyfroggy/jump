// The First Trial (M3): room data, doors, saves, damage / retry / death, boss restart,
// analytics isolation, developer flag. Full scripted-input runs live in tools/chapter/run-routes.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, resetStorage, arsenal, STEP } from '../support/harness.mjs';

const ch = await import('../../js/chapter/chapter.js');
const { ROOMS, DOORS, ROOM_ORDER, START_ROOM } = await import('../../js/chapter/rooms.js');
const { SAVE_KEY, validateSave, loadSave: chapterLoadSave } = await import('../../js/chapter/save.js');
const { ANALYTICS_KEY } = await import('../../js/chapter/analytics.js');
const { createBot, seedRandom } = await import('../../tools/chapter/bot.mjs');
const { ROUTES } = await import('../../tools/chapter/routes.mjs');

const TILE = 16;
const ALL = ['pistol', 'hook', 'machinegun', 'rpg', 'sniper'];

function trial(mode = 'new') {
  const sim = makeSim('flat');
  arsenal.setSwitchMode(sim.world, 'assisted', { save: false });
  ch.startChapter(sim.world, mode);
  return sim;
}
const run = sim => sim.world.chapter;
const stepFade = sim => { let n = 0; while (run(sim).fade && n < 600) { sim.step(1); n++; } return n * STEP; };

test('chapter content: 15 main rooms, 3 secrets, 1 boss arena', () => {
  const ids = Object.keys(ROOMS);
  const main = ids.filter(id => /^r\d\d$/.test(id)), secrets = ids.filter(id => ROOMS[id].secret);
  assert.equal(main.length, 15);
  assert.equal(secrets.length, 3);
  assert.ok(ROOMS.arena && ROOMS.arena.boss, 'boss arena');
  assert.deepEqual([...ROOM_ORDER].sort(), [...ids].sort(), 'room order lists every room');
  assert.equal(START_ROOM, 'r01');
});

test('room maps are rectangular, at least 30x17, and use known tiles', () => {
  for (const [id, def] of Object.entries(ROOMS)) {
    const w = def.map[0].length;
    assert.ok(def.map.length >= 17 && w >= 30, `${id} size`);
    for (const row of def.map) assert.equal(row.length, w, `${id} row width`);
    for (const row of def.map) assert.match(row, /^[#=%XY^v<>~AG.PBWRSEKcdhosw]+$/, `${id} tiles`);
  }
});

test('every door links two real openings and every linked opening has a respawn point', () => {
  for (const [a, b] of DOORS) {
    for (const end of [a, b]) {
      const [room, key] = end.split(':');
      const info = ch.parseRoom(room);
      const o = info.openings[key[0]][+key.slice(1)];
      assert.ok(o, `${end} opening exists`);
      // A door used as an entry needs a checkpoint (B doors are exit-only falls).
      if (key[0] !== 'B') assert.ok(ch.entrySpawn(info, key) || info.spawn, `${end} respawn point`);
    }
  }
  // No unlinked side openings in the main rooms (an edge you can walk out of must go somewhere).
  for (const id of Object.keys(ROOMS)) {
    const info = ch.parseRoom(id);
    for (const side of ['L', 'R', 'T']) {
      info.openings[side].forEach((o, i) => assert.ok(info.links[`${side}${i}`], `${id}:${side}${i} is linked`));
    }
  }
});

test('the sword is there from the start and each firearm has exactly one main-path pickup', () => {
  const sim = trial();
  assert.equal(run(sim).owned.size, 0);
  assert.ok(sim.world.sword, 'sword from the start');
  const counts = {};
  for (const id of Object.keys(ROOMS)) {
    if (ROOMS[id].secret) continue;
    for (const e of ch.parseRoom(id).ents) if (e.type === 'pedestal') counts[e.weapon] = (counts[e.weapon] || 0) + 1;
  }
  assert.deepEqual(Object.keys(counts).sort(), [...ALL].sort());
  for (const w of ALL) assert.equal(counts[w], 1, w);
});

test('a corrupt or malformed save never breaks startup, and other settings are untouched', () => {
  for (const bad of ['{not json', '[]', 'null', JSON.stringify({ v: 1, checkpoint: { room: 'nope', x: 1, bottom: 1, key: 'k' } }),
    JSON.stringify({ v: 1, checkpoint: { room: 'r03', x: -5, bottom: 1, key: 'k' }, owned: [], time: 0, deaths: 0 }),
    JSON.stringify({ v: 1, checkpoint: { room: 'r03', x: 5, bottom: 1, key: 'k' }, owned: ['laser'], time: 0, deaths: 0 })]) {
    resetStorage();
    localStorage.setItem(SAVE_KEY, bad);
    localStorage.setItem('jump.loadout', '["rpg","pistol","sniper","hook","machinegun"]');
    localStorage.setItem('jump.switchMode', 'manual');
    const sim = trial('continue');
    assert.equal(run(sim).roomId, START_ROOM, `fresh start for ${bad.slice(0, 30)}`);
    assert.equal(localStorage.getItem('jump.loadout'), '["rpg","pistol","sniper","hook","machinegun"]');
    assert.equal(localStorage.getItem('jump.switchMode'), 'manual');
  }
  assert.equal(validateSave(null, new Set(['r01']), new Set()), null);
});

test('save round trip: continue restores room, weapons and relics; new run wipes them', () => {
  resetStorage();
  seedRandom(7);
  let sim = trial();
  const b = createBot(sim, { strict: true });
  b.wait(30);
  ROUTES.r01.run(b);
  b.expectRoom('r02', 300); // a door sets the checkpoint
  run(sim).owned.add('pistol').add('hook');
  run(sim).relics.add('s1:relic');
  ch.leaveChapter(sim.world);
  sim = trial('continue');
  assert.equal(run(sim).roomId, 'r02');
  assert.deepEqual([...run(sim).owned].sort(), ['hook', 'pistol']);
  assert.ok(run(sim).relics.has('s1:relic'));
  sim = trial('new');
  assert.equal(run(sim).roomId, START_ROOM);
  assert.equal(run(sim).owned.size, 0);
  assert.equal(run(sim).relics.size, 0);
});

test('damage: 3 HP, i-frames after a hit, death respawns at the checkpoint quickly with weapons kept', () => {
  resetStorage();
  const sim = trial();
  ch.devEnterRoom(sim.world, 'r15', 'L1', ['pistol']);
  sim.step(60);
  const r = run(sim), w = sim.world;
  assert.equal(r.hp, 3);
  assert.ok(w.damagePlayer(1, w.player.x - 20, w.player.y, 'test'));
  assert.equal(r.hp, 2);
  assert.equal(w.damagePlayer(1, w.player.x - 20, w.player.y, 'test'), false, 'i-frames block the second hit');
  assert.equal(r.hp, 2);
  sim.step(Math.ceil((ch.HEALTH.iframes + ch.HEALTH.hitstop) / STEP) + 2); // i-frames tick outside hitstop
  w.damagePlayer(1, w.player.x - 20, w.player.y, 'test');
  sim.step(Math.ceil((ch.HEALTH.iframes + ch.HEALTH.hitstop) / STEP) + 2); // i-frames tick outside hitstop
  w.damagePlayer(1, w.player.x - 20, w.player.y, 'test');
  assert.equal(r.hp, 0);
  assert.equal(r.fade.kind, 'death');
  const t = stepFade(sim);
  assert.ok(t >= 0.3 && t <= 0.6, `death to control in ${t.toFixed(2)} s`);
  assert.equal(r.hp, 3);
  assert.equal(r.deaths, 1);
  assert.equal(r.roomId, 'r15');
  assert.deepEqual([...r.owned], ['pistol'], 'weapons persist through death');
});

test('hazards return to safe ground within the retry budget; voluntary retry is quick too', () => {
  resetStorage();
  const sim = trial();
  ch.devEnterRoom(sim.world, 'r01', 'L0', []);
  sim.step(60);
  const r = run(sim), lv = sim.world.level;
  const spike = lv.spikes.find(s => s.ch === '^');
  assert.ok(spike, 'r01 has floor spikes');
  sim.place(spike.x + spike.w / 2, spike.y + 1);
  sim.step(2);
  assert.equal(r.fade && r.fade.kind, 'hazard');
  const t = stepFade(sim);
  assert.ok(t >= 0.3 && t <= 0.6, `hazard to control in ${t.toFixed(2)} s`);
  assert.equal(r.hp, 2);
  assert.ok(!lv.hazardAt(sim.world.player.x, sim.world.player.y, sim.world.player.w, sim.world.player.h), 'back on safe ground');
  sim.step(200);
  ch.chapterRetry(sim.world);
  const t2 = stepFade(sim);
  assert.ok(t2 >= 0.3 && t2 <= 0.6, `retry in ${t2.toFixed(2)} s`);
  assert.equal(r.deaths, 0, 'a voluntary retry is not a death');
  assert.equal(r.hp, 2, 'a voluntary retry is not a free heal');
  // Knocked into the spikes by a hit: back to safe ground, no second heart for the same mistake.
  sim.step(200);
  const w = sim.world;
  assert.ok(w.damagePlayer(1, w.player.x - 20, w.player.y, 'test'));
  assert.equal(r.hp, 1);
  sim.step(20);
  sim.place(spike.x + spike.w / 2, spike.y + 1);
  sim.step(2);
  assert.equal(r.fade && r.fade.kind, 'hazard');
  stepFade(sim);
  assert.equal(r.hp, 1, 'no extra heart for a hazard right after a hit');
});

test('hazard respawn and door i-frames never make hazards free (fast repeats still cost hearts)', () => {
  resetStorage();
  const sim = trial();
  ch.devEnterRoom(sim.world, 'r01', 'L0', []);
  sim.step(60);
  const r = run(sim), spike = sim.world.level.spikes.find(s => s.ch === '^');
  for (const hp of [2, 1]) {
    sim.place(spike.x + spike.w / 2, spike.y + 1); // straight back in, inside the respawn i-frames
    sim.step(2);
    assert.equal(r.fade && r.fade.kind, 'hazard');
    stepFade(sim);
    assert.equal(r.hp, hp);
  }
  sim.place(spike.x + spike.w / 2, spike.y + 1);
  sim.step(2);
  assert.equal(r.fade && r.fade.kind, 'death', 'the third quick hazard kills');
});

test('leaving the chapter clears its i-frames (never carried into the Tutorial or Sandbox)', () => {
  resetStorage();
  const sim = trial();
  ch.devEnterRoom(sim.world, 'r15', 'L1', []);
  sim.step(60);
  const w = sim.world;
  assert.ok(w.damagePlayer(1, w.player.x - 20, w.player.y, 'test'));
  assert.ok(w.player.iframeT > 0);
  ch.leaveChapter(w);
  assert.equal(w.player.iframeT, 0);
  assert.equal(w.player.hurtT, 0);
});

test('developer room entry never overwrites the player save', () => {
  resetStorage();
  const sim = trial();
  const before = localStorage.getItem(SAVE_KEY);
  assert.ok(before);
  ch.devEnterRoom(sim.world, 'r13', 'L0', ['pistol']);
  sim.step(120);
  ch.leaveChapter(sim.world);
  assert.equal(localStorage.getItem(SAVE_KEY), before);
});

test('a cleared arena room stays cleared; a beaten boss stays beaten', () => {
  resetStorage();
  const sim = trial();
  ch.devEnterRoom(sim.world, 'r09', 'L0', ALL);
  sim.step(10);
  for (const e of sim.world.enemies) if (e.kind !== 'pod') { e.dead = true; e.respawnT = Infinity; }
  sim.step(10);
  assert.ok(run(sim).flags.has('clear:r09'));
  ch.devEnterRoom(sim.world, 'r09', 'R1', ALL);
  sim.step(10);
  assert.equal(sim.world.enemies.filter(e => !e.dead && e.kind !== 'pod').length, 0, 'no enemies come back');
  assert.equal(sim.world.level.gatesOpen, true, 'gate open');
  run(sim).bossDone = true;
  ch.devEnterRoom(sim.world, 'arena', 'L0', ALL);
  sim.step(10);
  assert.equal(run(sim).boss, null, 'no second fight after the Examiner falls');
});

test('a checkpoint inside stone or outside its room falls back to a safe entry', () => {
  for (const cp of [{ room: 'r05', x: 8, bottom: 16, key: 'x' }, { room: 'r05', x: 99999, bottom: 99999, key: 'x' }]) {
    resetStorage();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, checkpoint: cp, owned: [], relics: [], broken: [], bells: [], pedestals: [], visited: ['r01'], flags: [], time: 1, deaths: 0, hits: 0, bossDone: false, complete: false }));
    const sim = trial('continue');
    const r = run(sim), p = sim.world.player;
    assert.equal(r.roomId, 'r05');
    assert.notDeepEqual([r.checkpoint.x, r.checkpoint.bottom], [cp.x, cp.bottom]);
    assert.ok(!sim.world.level.isSolidAt(p.x + p.w / 2, p.y + p.h / 2), 'spawned in open space');
  }
});

test('S3-4 sibling: a checkpoint straddling a wall falls back, not just one inside stone (chapter)', () => {
  resetStorage();
  const cp = { room: 'r01', x: 17, bottom: 80, key: 'x' }; // centre column open, box reaches into the west wall
  localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, checkpoint: cp, owned: [], relics: [], broken: [], bells: [], pedestals: [], visited: ['r01'], flags: [], time: 1, deaths: 0, hits: 0, bossDone: false, complete: false }));
  const sim = trial('continue');
  const r = run(sim), p = sim.world.player;
  assert.equal(r.roomId, 'r01');
  assert.notDeepEqual([r.checkpoint.x, r.checkpoint.bottom], [cp.x, cp.bottom], 'the straddling checkpoint is not used');
  assert.ok(!sim.world.level.isSolidAt(p.x + p.w / 2, p.y + p.h / 2), 'spawned in open space');
});

test('dying to the boss restarts only the boss (arena checkpoint, phase 1, weapons kept)', () => {
  resetStorage();
  const sim = trial();
  ch.devEnterRoom(sim.world, 'r15', 'L0', ALL);
  const b = createBot(sim, { strict: false });
  b.wait(30).leave('right').expectRoom('arena', 300);
  const r = run(sim), w = sim.world;
  assert.equal(r.checkpoint.room, 'arena');
  b.hold('right').until(() => r.boss.active, 600, 'boss wakes');
  b.stop();
  r.boss.phase = 2; // whatever progress was made is discarded on death
  for (let i = 0; i < 3; i++) { w.player.iframeT = 0; w.damagePlayer(1, w.player.x + 20, w.player.y, 'test'); }
  assert.equal(r.fade.kind, 'death');
  stepFade(sim);
  assert.equal(r.roomId, 'arena');
  assert.equal(r.boss.phase, 1);
  assert.equal(r.boss.hp, r.boss.max);
  assert.equal(r.hp, 3);
  assert.deepEqual([...r.owned].sort(), [...ALL].sort());
});

test('a legitimate start carries no developer flag; developer room entry does', () => {
  resetStorage();
  const sim = trial();
  assert.ok(!run(sim).flags.has('dev'));
  ch.devEnterRoom(sim.world, 'r02', 'L0', []);
  assert.ok(run(sim).flags.has('dev'));
});

test('analytics never changes gameplay (same route, storage blocked vs working)', () => {
  const play = blockAnalytics => {
    resetStorage();
    seedRandom(7);
    const orig = localStorage.setItem;
    if (blockAnalytics) localStorage.setItem = function (k, v) { if (k === ANALYTICS_KEY) throw new Error('quota'); return orig.call(this, k, v); };
    try {
      const sim = trial();
      const b = createBot(sim, { strict: true });
      b.wait(30);
      ROUTES.r01.run(b);
      b.expectRoom('r02', 300);
      const p = sim.world.player;
      return { steps: sim.steps, x: p.x, y: p.y, vx: p.vx, vy: p.vy, t: run(sim).time };
    } finally { localStorage.setItem = orig; }
  };
  assert.deepEqual(play(true), play(false));
});

test('room 1 is completable from a fresh New run with scripted input', () => {
  resetStorage();
  seedRandom(7);
  const sim = trial();
  const b = createBot(sim, { strict: true });
  b.wait(30);
  ROUTES.r01.run(b);
  b.expectRoom('r02', 300);
  assert.equal(run(sim).hits, 0);
});

test('backtracking: every entry point is safe to stand on and every side door can be walked back through', () => {
  // Each linked opening, entered with every weapon: idling 2 s at the entry point never takes a
  // hit, and holding back toward a side door returns to the room it links to within 4 s.
  // (Top / bottom openings are one-way drops into secrets; those rooms have a side exit.)
  const ends = DOORS.flatMap(([a, b]) => [[a, b], [b, a]]);
  for (const [a, b] of ends) {
    const [room, key] = a.split(':'), [to] = b.split(':');
    resetStorage();
    const sim = trial();
    ch.devEnterRoom(sim.world, room, key, ALL);
    sim.step(240);
    assert.equal(run(sim).hits, 0, `${a}: hit while idling at the entry point`);
    if (key[0] !== 'L' && key[0] !== 'R') continue;
    const dir = key[0] === 'L' ? 'left' : 'right';
    sim.input.hold(dir);
    for (let k = 0; k < 480 && run(sim).roomId === room; k++) sim.step(1);
    sim.input.release(dir);
    assert.equal(run(sim).roomId, to, `${a}: walking back ${dir} does not return to ${b}`);
    assert.equal(run(sim).hits, 0, `${a}: hit while walking back`);
  }
});

test('pause menu items resolve inside the chapter (no sandbox station lookup on a room)', async () => {
  const { stations } = await import('../../js/game.js');
  resetStorage();
  const sim = trial();
  assert.deepEqual(stations(sim.world), []);
  // Open the pause menu during a run and step it once, as the browser does on Escape.
  globalThis.devicePixelRatio ??= 1; // menu hit-testing reads it (browser global)
  const { createMenu, openMenu, updateMenu } = await import('../../js/ui/menu.js');
  const menu = createMenu();
  openMenu(menu);
  const actions = { stationList: () => stations(sim.world), trialSaved: () => true };
  assert.doesNotThrow(() => updateMenu(menu, sim.input, sim.world, actions));
  assert.ok(menu.open);
});

test('title screen offers the local play-data export only once there is play data, and stays open', async () => {
  resetStorage();
  globalThis.devicePixelRatio ??= 1;
  const { createMenu, openTitle, updateMenu } = await import('../../js/ui/menu.js');
  const { clearAnalytics, track } = await import('../../js/chapter/analytics.js');
  const sim = trial();
  const world = sim.world;
  let exported = 0, played = false;
  const actions = { stationList: () => [], trialSaved: () => false, trialPlayed: () => played, exportAnalytics: () => { exported++; } };
  const press = names => ({ pressed: a => names.includes(a), mouseMoved: false, mouseX: -1, mouseY: -1 });
  const menu = createMenu();
  openTitle(menu);
  clearAnalytics(); track('chapter_start', {}); played = true;
  openTitle(menu);
  updateMenu(menu, press(['up']), world, actions); // wraps to the last item: the export
  updateMenu(menu, press(['confirm']), world, actions);
  assert.equal(exported, 1);
  assert.ok(menu.open && menu.screen === 'title', 'title stays open after the export');
  played = false;
  openTitle(menu);
  updateMenu(menu, press(['up']), world, actions);
  updateMenu(menu, press(['confirm']), world, actions); // last item is now Credits (no export without play data)
  assert.equal(exported, 1);
});

test('chapter save: loadSave returns independent lists; mutating one cannot poison the cache (S13)', () => {
  resetStorage();
  const data = { v: 1, checkpoint: { room: 'r01', x: 16, bottom: 16, key: 'k' }, owned: ['pistol'], relics: ['s1'], broken: ['b1'], bells: [], pedestals: [], visited: ['r01'], flags: ['f1'], time: 1, deaths: 0, hits: 0 };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  const rooms = new Set(['r01']), weapons = new Set(['pistol']);
  const a = chapterLoadSave(rooms, weapons);
  a.relics.push('POISON'); a.owned.push('rpg'); a.flags.push('POISON'); a.broken.push('POISON'); a.checkpoint.x = 999;
  const b = chapterLoadSave(rooms, weapons);
  assert.deepEqual(b.relics, ['s1'], 'relics are not aliased to the memo');
  assert.deepEqual(b.owned, ['pistol'], 'owned is not aliased (the weapons set already rejected rpg once)');
  assert.deepEqual(b.flags, ['f1']);
  assert.deepEqual(b.broken, ['b1']);
  assert.equal(b.checkpoint.x, 16);
  // validateSave copies its input lists too.
  const v = validateSave(data, rooms, weapons);
  data.relics.push('LATE');
  assert.deepEqual(v.relics, ['s1']);
});

test('chapter save: writes are staged, so a torn record recovers the stage copy (S14 sibling)', () => {
  resetStorage();
  const good = { v: 1, checkpoint: { room: 'r01', x: 16, bottom: 16, key: 'k' }, owned: ['pistol'], relics: [], broken: [], bells: [], pedestals: [], visited: ['r01'], flags: [], time: 3, deaths: 0, hits: 0 };
  localStorage.setItem(`${SAVE_KEY}~stage`, JSON.stringify(good));
  localStorage.setItem(SAVE_KEY, '{"v":1,"checkpoint":');
  const s = chapterLoadSave(new Set(['r01']), new Set(['pistol']));
  assert.ok(s, 'the staged chapter save loads');
  assert.deepEqual(s.owned, ['pistol']);
  assert.equal(s.time, 3);
});
