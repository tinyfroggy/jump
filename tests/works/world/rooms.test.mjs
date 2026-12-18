// The Unending Works: room data contract. Every parameterised glyph in a map has exactly one META
// param (and the reverse), the brief's fixed placements hold, and the lore data is complete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ROOMS, ROOM_ORDER, REST_ROOMS } from '../../../js/works/rooms.js';
import { LORE, NPCS } from '../../../js/works/lore.js';
import { MODULES } from '../../../js/works/abilities/modules.js';
import { parseRoom } from '../../../js/works/run.js';
import { RECTS } from '../../../js/works/world/layout.js';

const PARAM_GLYPHS = ['g', 'm', 'n', 'l', 'j', 'u', 'i', 'S'];

test('every parameterised glyph has exactly one param and the reverse', () => {
  for (const id of ROOM_ORDER) {
    const def = ROOMS[id];
    for (const ch of PARAM_GLYPHS) {
      const n = def.map.reduce((s, l) => s + l.split(ch).length - 1, 0);
      const want = ((def.params || {})[ch] || []).length;
      assert.equal(n, want, `${id}: ${n} '${ch}' glyphs but ${want} params`);
    }
  }
});

test('brief placements: rests, guns, modules, hook, NPCs, bosses, start', () => {
  // The brief's fixed placements are the shipped game's. Your own rooms may hold rests,
  // a wake spawn (a separate map's start room) and the like, so every list here is read
  // over the shipped rooms only.
  const shipped = ROOM_ORDER.filter(id => !ROOMS[id].custom);
  assert.deepEqual(REST_ROOMS.filter(id => shipped.includes(id)).sort(), ['A4', 'B4', 'C2', 'C7']);
  const where = {};
  for (const id of shipped) for (const e of parseRoom(id).ents) {
    if (e.type === 'pickup') where[e.id] = id;
    if (e.type === 'npc') where[`npc:${e.npc}`] = id;
  }
  assert.deepEqual(
    { pistol: where['gun:pistol'], machinegun: where['gun:machinegun'], rpg: where['gun:rpg'], sniper: where['gun:sniper'] },
    { pistol: 'A5', machinegun: 'B3', rpg: 'B6', sniper: 'A8' });
  for (const [mid, m] of Object.entries(MODULES)) assert.equal(where[`module:${mid}`], m.room, `module ${mid}`);
  assert.equal(where.hook, 'C3');
  assert.deepEqual([where['npc:keeper'], where['npc:attendant'], where['npc:technician'], where['npc:conduit']], ['A4', 'B4', 'C2', 'C6']);
  assert.equal(ROOMS.B6.boss, 'counterweight');
  assert.equal(ROOMS.C8.boss, 'registrar');
  assert.ok(parseRoom('A1').spawn, 'A1 has the wake spawn');
  for (const id of shipped) if (id !== 'A1') assert.equal(parseRoom(id).spawn, null, `${id} has no stray P`);
});

// V6-beginner-4: a sign with no words (or only spaces) is left out by the game, so the editor
// warning ("the game leaves it out") is literally true; a sign with words appears.
test('a sign with no words is left out of the game; a sign with words appears (V6-beginner-4)', () => {
  const rows = Array.from({ length: 17 }, (_, r) => Array.from({ length: 30 }, (_, c) =>
    (r === 0 || c === 0 || c === 29 || r >= 15) ? '#' : c === 5 && r === 14 ? 'S' : '.').join(''));
  const made = [];
  const signsOf = (id, text) => {
    made.push(id);
    ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: rows, params: { S: [text] } };
    RECTS[id] = [[40, 40, 1, 1]];
    return parseRoom(id).ents.filter(e => e.type === 'sign');
  };
  try {
    assert.deepEqual(signsOf('ZSGNA', ''), [], 'empty text: no sign in the game');
    assert.deepEqual(signsOf('ZSGNB', '   '), [], 'spaces only: no sign in the game');
    const [sign] = signsOf('ZSGNC', 'hello');
    assert.equal(sign.text, 'hello', 'words: the sign is there with its text');
  } finally {
    for (const id of made) { delete ROOMS[id]; delete RECTS[id]; }
  }
});

test('lore and NPC data are complete', () => {
  for (const id of ROOM_ORDER) for (const e of parseRoom(id).ents) {
    if (e.type === 'lore') assert.ok(LORE[e.lore], `${id}: lore ${e.lore}`);
    if (e.type === 'npc') assert.ok(NPCS[e.npc], `${id}: npc ${e.npc}`);
  }
  for (const n of Object.values(NPCS)) assert.ok(n.react.length >= 1, `${n.name} reacts to a discovery`);
});
