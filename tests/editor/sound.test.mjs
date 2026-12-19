// A new room's sound (editor/rooms/sound-picker.js, js/works/world/room-sound.js): the lists of music
// tracks and room sounds a room may pick must be exactly the game's real ones, the resolution
// must fall back to exactly today's behaviour when a field is missing, and the music director
// and the observer must carry a room's own music into the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_TRACKS, AMBIENCE_BEDS, DISTRICT_MUSIC, DISTRICT_AMBIENCE, isMusicTrack, isAmbienceBed, districtMusic, districtAmbience, resolveMusic, resolveAmbience, roomSoundErrors } from '../../js/works/world/room-sound.js';
import { CUES, compileCue } from '../../js/works/audio/score.js';
import { ROOMS as AMB_ROOMS } from '../../js/works/audio/ambience.js';
import { ROOMS as ROOM_META } from '../../js/works/rooms.js';
import { LIKE, CUSTOM } from '../../js/works/custom/custom.js';
import { createDirector, HYST } from '../../js/works/audio/director.js';
import { createObserver } from '../../js/works/audio/observer.js';

test('room sound: the music list is every looping cue in the game, by a friendly name', () => {
  const looping = Object.keys(CUES).filter(n => !CUES[n].once).sort();
  assert.deepEqual(MUSIC_TRACKS.map(t => t.id).sort(), looping);
  for (const t of MUSIC_TRACKS) {
    assert.ok(isMusicTrack(t.id), t.id);
    assert.ok(t.name && t.name !== t.id, `${t.id} has a friendly name`);
    assert.doesNotThrow(() => compileCue(t.id), t.id);
  }
  // One-shot stings are not room music.
  for (const s of ['discovery', 'death', 'return']) assert.equal(isMusicTrack(s), false, s);
  assert.equal(isMusicTrack('nope'), false);
  assert.equal(isMusicTrack(''), false);
  assert.equal(isMusicTrack(undefined), false);
});

test('room sound: the ambience list is every shipped room sound, named after its room', () => {
  // The beds are the shipped rooms' sounds a room may borrow. AMB_ROOMS also lists your
  // own rooms (they borrow a shipped bed by fallback), so the list is pinned to the
  // shipped rooms, and every shipped room must still have its bed.
  const shippedBeds = Object.keys(AMB_ROOMS).filter(id => !ROOM_META[id].custom).sort();
  assert.deepEqual(AMBIENCE_BEDS.map(b => b.id).sort(), shippedBeds);
  for (const b of AMBIENCE_BEDS) {
    assert.ok(isAmbienceBed(b.id), b.id);
    assert.equal(b.name, ROOM_META[b.id].name, b.id);
  }
  assert.equal(isAmbienceBed('Z9'), false, 'a room with no shipped bed is not a bed to borrow');
  assert.equal(isAmbienceBed('hum'), false);
  assert.equal(isAmbienceBed(''), false);
  // The district defaults here are the defaults custom.js `like` falls back to.
  assert.deepEqual(DISTRICT_AMBIENCE, LIKE);
  assert.deepEqual(DISTRICT_MUSIC, { A: 'intake', B: 'vertebrae', C: 'registry' });
});

test('room sound: resolution is the district sound unless the room picks its own', () => {
  assert.equal(resolveMusic('A9', null), 'intake');
  assert.equal(resolveMusic('B9', {}), 'vertebrae');
  assert.equal(resolveMusic('C12', { music: '' }), 'registry');
  assert.equal(resolveMusic('A9', { music: 'registry' }), 'registry');
  assert.equal(resolveMusic('B3', { music: 'rest' }), 'rest');
  // An unknown or non-track name never reaches the game: the district cue plays instead.
  assert.equal(resolveMusic('A9', { music: 'discovery' }), 'intake');
  assert.equal(resolveMusic('A9', { music: 'nope' }), 'intake');
  assert.equal(resolveMusic('A9', { music: 3 }), 'intake');
  assert.equal(districtMusic('B'), 'vertebrae');
  assert.equal(districtMusic('Z9'), 'intake');

  assert.equal(resolveAmbience('A9', null, null), 'A2');
  assert.equal(resolveAmbience('B9', {}, undefined), 'B2');
  assert.equal(resolveAmbience('C9', {}, ''), 'C5');
  // The older `like` choice still decides when the room has no ambience of its own.
  assert.equal(resolveAmbience('A9', {}, 'B5'), 'B5');
  assert.equal(resolveAmbience('A9', { ambience: '' }, 'B5'), 'B5');
  // The room's own ambience wins over `like`.
  assert.equal(resolveAmbience('A9', { ambience: 'C8' }, 'B5'), 'C8');
  // Unknown names fall back instead of breaking the room sound.
  assert.equal(resolveAmbience('A9', { ambience: 'nope' }, 'B5'), 'B5');
  assert.equal(resolveAmbience('A9', { ambience: 'nope' }, 'nope'), 'A2');
  assert.equal(districtAmbience('C12'), 'C5');
});

test('room sound: validation names the room and the bad choice, and allows missing fields', () => {
  assert.deepEqual(roomSoundErrors('A9', {}), []);
  assert.deepEqual(roomSoundErrors('A9', { music: 'registry', ambience: 'B2' }), []);
  assert.deepEqual(roomSoundErrors('A9', { music: '', ambience: '' }), []);
  assert.deepEqual(roomSoundErrors('A9', null), []);
  const badMusic = roomSoundErrors('A9', { music: 'nope' });
  assert.equal(badMusic.length, 1);
  assert.match(badMusic[0], /^A9: unknown music 'nope'/);
  const badAmb = roomSoundErrors('B12', { ambience: 'drips' });
  assert.equal(badAmb.length, 1);
  assert.match(badAmb[0], /^B12: unknown ambience 'drips'/);
  // A sting is a real sound in the game, but not a room's music.
  assert.match(roomSoundErrors('A9', { music: 'death' })[0], /unknown music 'death'/);
  assert.equal(roomSoundErrors('A9', { music: 3, ambience: {} }).length, 2);
});

test('NEW-rooms-data-2: a room\'s `like` must name one of the game\'s rooms', () => {
  for (const b of AMBIENCE_BEDS) assert.deepEqual(roomSoundErrors('A9', { like: b.id }), [], `like ${b.id}`);
  assert.deepEqual(roomSoundErrors('A9', { like: '' }), []);
  assert.deepEqual(roomSoundErrors('A9', { like: null }), []);
  assert.match(roomSoundErrors('A9', { like: 'B12' })[0], /^A9: unknown Sounds room 'B12'/, 'a room of your own has no sound to borrow');
  assert.equal(roomSoundErrors('A9', { like: 7 }).length, 1);
});

// A snapshot as the observer makes it, with the room's resolved music on it.
const snap = (o = {}) => ({ mode: 'works', room: 'A9', district: 'A', boss: null, ui: null, scene: null, fade: null, ending: null, threat: 0, paused: false, ...o });

test('room sound: the director plays a room\'s own music through the district crossfade', () => {
  const D = createDirector();
  let t = 0;
  // Fresh run in the new room: its music starts, like a district cue would.
  for (; t < 1; t += 0.1) D.update(snap({ music: 'registry' }), t);
  assert.equal(D.cue, 'registry');
  // Leaving to a district-only room crosses back after the usual agreement time.
  let got = [];
  for (let u = 0; u <= HYST + 0.2; u += 0.1) got.push(...D.update(snap({ room: 'A2', music: 'intake' }), t + u));
  assert.ok(got.some(c => c.type === 'cue' && c.name === 'intake'), 'district cue after the border wait');

  // Without the field (an old snapshot), the district cue plays, exactly as before.
  const D2 = createDirector();
  for (let u = 0; u < 1; u += 0.1) D2.update(snap(), u);
  assert.equal(D2.cue, 'intake');
  // An unknown name in the snapshot falls back to the district too.
  const D3 = createDirector();
  for (let u = 0; u < 1; u += 0.1) D3.update(snap({ music: 'nope' }), u);
  assert.equal(D3.cue, 'intake');
  // A boss in the room still wins over the room's own music, at once.
  const boss = { name: 'counterweight', active: true, defeated: false, phase: 1 };
  const gotBoss = D2.update(snap({ music: 'rest', boss }), 2);
  assert.ok(gotBoss.some(c => c.type === 'cue' && c.name === 'cw1' && c.when === 'now'));
});

test('room sound: the observer snapshot carries the room\'s resolved music', () => {
  const obs = createObserver();
  const world = {
    works: { roomId: 'A9', ui: null, fade: null, hp: 3, boss: null, flags: new Set() },
    player: { x: 0, y: 0, w: 12, h: 16, vx: 0, vy: 0, grounded: true },
    enemies: [], level: null,
  };
  try {
    CUSTOM.rooms.A9 = { name: 'Sound Test', music: 'vertebrae' };
    assert.equal(obs.snapshot(world).music, 'vertebrae');
    CUSTOM.rooms.A9 = { name: 'Sound Test' };
    assert.equal(obs.snapshot(world).music, 'intake', 'no music field: the district cue');
    delete CUSTOM.rooms.A9;
    assert.equal(obs.snapshot(world).music, 'intake', 'a shipped room: the district cue');
  } finally {
    delete CUSTOM.rooms.A9;
  }
});
