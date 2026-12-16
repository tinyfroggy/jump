// The Bestiary (js/works/world/bestiary.js): the ?bestiary developer test room with every foe in a pen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS, ROOM_ORDER } from '../../../js/works/rooms.js';
import { FOE_OF } from '../../../js/works/foes/roles.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { installBestiary, bestiaryPens, BESTIARY } from '../../../js/works/world/bestiary.js';
import { roomKeys } from '../../../js/works/audio/bank.js';
import { spotSchedule } from '../../../js/works/audio/ambience.js';
import { createAmbience } from '../../../js/works/audio/sched.js';

const room = installBestiary();

function enter() {
  const s = worksSim(null);
  works.devEnterRoom(s.world, room, null, null);
  s.player = s.world.player;
  return s;
}
const pallbearer = s => s.world.enemies.find(e => e.kind === 'wk_pallbearer');
const goTo = (s, x) => { s.player.x = x; s.player.vx = 0; };
const secs = t => Math.ceil(t / STEP);

test('the bestiary has one pen for every foe kind in FOE_OF, plus the Pallbearer preview', () => {
  const kinds = bestiaryPens().map(p => p.kind);
  assert.equal(new Set(kinds).size, kinds.length, 'no kind twice');
  for (const kind of new Set(Object.values(FOE_OF))) assert.ok(kinds.includes(kind), `${kind} has a pen`);
  assert.ok(kinds.includes('wk_pallbearer'));
  assert.deepEqual(kinds.slice(0, 3), ['wk_salvager', 'wk_tracker', 'wk_eye'], 'the redrawn Intake foes come first');
});

test('every pen spawns its foe, and the room keeps a sign for every pen', () => {
  const s = enter();
  assert.equal(s.world.works.roomId, BESTIARY);
  const spawned = s.world.enemies.map(e => e.kind);
  for (const { kind } of bestiaryPens()) assert.ok(spawned.includes(kind), `${kind} spawned`);
  const signs = s.world.works.info.ents.filter(e => e.type === 'sign');
  assert.equal(signs.length, bestiaryPens().length + 1, 'an intro sign and one per pen');
  assert.ok(signs.every(sg => typeof sg.text === 'string' && sg.text.length), 'every sign has text');
});

test('every foe in the bestiary wakes and fights without an error', () => {
  const s = enter();
  for (const e of [...s.world.enemies]) { goTo(s, e.x - 40); s.step(secs(0.5)); }
  s.step(secs(5));
  assert.equal(s.world.works.roomId, BESTIARY);
});

test('the Pallbearer preview wakes when you come near, screams, then sinks when you leave', () => {
  const s = enter(), pb = pallbearer(s);
  assert.equal(pb.contact, false, 'it never hurts on touch');
  goTo(s, pb.x - 400); s.step(secs(0.25));
  assert.equal(pb.pb.state, 'rest');
  goTo(s, pb.x - 60); s.step(2);
  assert.equal(pb.pb.state, 'awaken');
  s.step(secs(0.85));
  assert.equal(pb.pb.state, 'cry');
  const { x, y } = pb;
  goTo(s, pb.x - 400); s.step(2);
  assert.equal(pb.pb.state, 'sink');
  s.step(secs(0.85));
  assert.equal(pb.pb.state, 'rest');
  assert.deepEqual([pb.x, pb.y], [x, y], 'it never moves');
});

test('W6-4: entering the bestiary does not throw in the audio frame (roomKeys, spots, ambience scheduler)', () => {
  assert.doesNotThrow(() => roomKeys(BESTIARY), 'roomKeys(ZT) must not throw');
  assert.ok(roomKeys(BESTIARY).includes(`bed:${BESTIARY}`), 'the bestiary has a bed to load, like any room');
  assert.doesNotThrow(() => spotSchedule(BESTIARY, 0, 10), 'spotSchedule(ZT) must not throw');
  const amb = createAmbience({ info: () => true });
  assert.doesNotThrow(() => { amb.cmd({ type: 'ambience', room: BESTIARY, fade: 2 }, 0); amb.advance(0, 1); }, 'the ambience scheduler accepts ZT');
  // Sibling guard: any other room with no ambience entry degrades to silence, never a throw.
  assert.deepEqual(roomKeys('ZNOPE'), []);
  assert.deepEqual(spotSchedule('ZNOPE', 0, 10), []);
  const amb2 = createAmbience({ info: () => true });
  amb2.cmd({ type: 'ambience', room: 'A1', fade: 2 }, 0); amb2.advance(0, 0.1); // drain the A1 bed op
  assert.doesNotThrow(() => { amb2.cmd({ type: 'ambience', room: 'ZNOPE', fade: 2 }, 1); amb2.advance(1, 1.1); }, 'the scheduler accepts an unknown room as silence');
  amb2.cmd({ type: 'ambience', room: 'A1', fade: 2 }, 2); amb2.advance(2, 2.1);
  amb2.cmd({ type: 'ambience', room: 'ZNOPE', fade: 2 }, 3);
  const silenced = amb2.advance(3, 3.1);
  assert.equal(silenced.ops[0].key, null, 'leaving to an unknown room asks for no bed (silence)');
  assert.deepEqual(silenced.spots, [], 'and schedules no spots for it');
});

test('the bestiary stays out of the real game: no room order, no real map, no Pallbearer glyph', () => {
  assert.ok(!ROOM_ORDER.includes(BESTIARY));
  assert.ok(!REAL_ROOMS.includes(BESTIARY));
  assert.ok(!(BESTIARY in MAPS), 'not an authored room');
  assert.ok(ROOMS[BESTIARY], 'added only by installBestiary');
  const glyph = bestiaryPens().find(p => p.kind === 'wk_pallbearer').glyph;
  for (const [id, map] of Object.entries(MAPS)) assert.ok(!map.some(l => l.includes(glyph)), `${id} has no Pallbearer`);
});
