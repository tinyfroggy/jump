// 1v1 (js/works/world/showme.js): the roster and test arena, reached from the title.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ROOMS, ROOM_ORDER, WORLDS } from '../../../js/works/rooms.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { FOE_OF } from '../../../js/works/foes/roles.js';
import { BOSSES } from '../../../js/works/bosses/registry.js';
import { enemyKindDef, damageEnemy } from '../../../js/entities/enemy.js';
import { showMeRoster, installShowMeArena, SHOWME_PAGE } from '../../../js/works/world/showme.js';
import { roomKeys } from '../../../js/works/audio/bank.js';
import { spotSchedule } from '../../../js/works/audio/ambience.js';

function enter(item) {
  const s = worksSim(null);
  const room = installShowMeArena(item);
  works.devEnterRoom(s.world, room, null, { guns: [...works.GUN_IDS], hook: true });
  s.player = s.world.player;
  return { s, room };
}

test('1v1 roster: every foe and every boss, grouped, with no duplicates', () => {
  const roster = showMeRoster();
  const keys = roster.map(r => r.key);
  assert.equal(new Set(keys).size, keys.length, 'no target twice');
  for (const kind of new Set(Object.values(FOE_OF))) assert.ok(roster.some(r => r.kind === kind), `${kind} is in the roster`);
  for (const boss of Object.keys(BOSSES)) assert.ok(roster.some(r => r.boss === boss && !r.kind), `${boss} is in the roster`);
  assert.ok(roster.some(r => r.boss === 'clerk' && r.group === 'mini'));
  assert.ok(roster.some(r => r.boss === 'registrar' && r.group === 'boss'));
  assert.ok(roster.some(r => r.kind === 'wk_hound' && r.group === 'enemy' && r.tag === 'ENEMY'));
  assert.ok(roster.some(r => r.kind === 'wk_custom1' && r.group === 'enemy'), 'editor-made foes join too');
  assert.ok(roster.some(r => r.kind === 'wk_revenant' && r.group === 'enemy'), 'Revenant Engine joins dynamically');
  assert.ok(roster.some(r => r.kind === 'wk_crucible' && r.group === 'enemy'), 'Crucible Knight joins dynamically');
  assert.ok(roster.some(r => r.kind === 'wk_oculist' && r.group === 'enemy' && r.air), 'Astrolabe Oculist joins dynamically as air foe');
  assert.ok(!roster.some(r => r.kind === 'wk_pallbearer'), 'harmless art-only preview stays out of 1v1');
  assert.ok(SHOWME_PAGE >= 4 && roster.length > SHOWME_PAGE, 'the list needs more than one page');
});

test('1v1 arena: regular foe 1v1 starts a dev run with every gun and the Hook, and is no real room', () => {
  const item = showMeRoster().find(r => r.kind === 'wk_hound');
  const { s, room } = enter(item);
  assert.equal(s.world.works.roomId, room);
  assert.equal(s.world.works.dev, true, 'a dev run: nothing is saved');
  assert.ok(!ROOM_ORDER.includes(room) && !WORLDS.main.rooms.includes(room) && !(room in MAPS), 'never in the real room tables');
  assert.deepEqual([...s.world.works.guns].sort(), [...works.GUN_IDS].sort());
  assert.equal(s.world.works.hook.owned, true);
  const foes = s.world.enemies.filter(e => e.kind === 'wk_hound');
  assert.equal(foes.length, 1, 'exactly the chosen foe');
  s.step(60);
  assert.equal(s.world.works.roomId, room, 'the player stays in the arena');
  assert.ok(foes[0].x < 44 * 16 && !Number.isNaN(foes[0].y), 'the foe acts');
});

test('1v1 arena: every target installs, enters, and wakes its boss (or spawns its foe) without errors', () => {
  for (const item of showMeRoster()) {
    const { s, room } = enter(item);
    assert.equal(s.world.works.roomId, room, item.label);
    assert.ok(roomKeys(room).length > 0, `${item.label}: has an ambience bed`);
    assert.doesNotThrow(() => spotSchedule(room, 0, 1), `${item.label}: ambience spots`);
    if (item.boss) {
      assert.ok(s.run.boss && s.run.boss.name === item.boss, `${item.label}: boss created`);
      s.step(90);
      assert.equal(s.run.boss.st.active, true, `${item.label}: boss wakes`);
      s.step(120);
    } else {
      assert.ok(s.world.enemies.some(e => e.kind === item.kind), `${item.label}: foe spawned`);
      s.step(60);
    }
    assert.equal(s.world.works.roomId, room, `${item.label}: stays in the arena`);
  }
});

test('1v1 arena: a defeated Registrar does not end the session (it is a test fight)', () => {
  const item = showMeRoster().find(r => r.boss === 'registrar');
  const { s } = enter(item);
  s.step(60);
  const st = s.run.boss.st;
  assert.equal(st.active, true);
  st.phase = 3; st.hp = 1; st.state = 'open'; st.open = true; st.iframe = 0;
  st.core.hitBy = 'reflect';
  assert.equal(enemyKindDef('reg_core').block(s.world, st.core, 2), false, 'the finishing hit lands (block returns false when hurt)');
  s.step(30);
  assert.equal(s.run.flags.has(s.run.boss.flag), true, 'the fight counts as won in this dev room');
  assert.equal(s.run.complete, false, 'the real game is not completed');
  assert.equal(s.run.ui, null, 'no ending scene');
});

test('1v1 result screen: winning or losing in a showMe fight opens Play again / 1v1 menu', () => {
  const item = showMeRoster().find(r => r.kind === 'wk_hound');
  const { s } = enter(item);
  s.run.showMe = item;
  // Kill the foe -> victory overlay opens after the brief victory beat
  for (const e of s.world.enemies) damageEnemy(s.world, e, 999, 'sword');
  s.step(90);
  assert.ok(s.run.ui && s.run.ui.kind === 'showmeResult', 'victory opens showmeResult UI');
  assert.equal(s.run.ui.won, true);
  assert.equal(s.run.ui.sel, 0, 'defaults to Play again');

  // Losing (player death) opens defeat overlay instead of respawning at a rest lamp
  const lose = enter(item);
  lose.s.run.showMe = item;
  lose.s.run.hp = 1;
  lose.s.world.damagePlayer(1, lose.s.player.x, lose.s.player.y, 'wk_hound');
  lose.s.step(90);
  assert.ok(lose.s.run.ui && lose.s.run.ui.kind === 'showmeResult', 'defeat opens showmeResult UI');
  assert.equal(lose.s.run.ui.won, false);
});
