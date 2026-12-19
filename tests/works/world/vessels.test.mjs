// MV-04 secrets: heart pieces ('o', saved as vessel:...), three make one more heart, hidden behind
// cracked faces (pockets in thick rock and cracked closets in floor corners). Kept in the save through `taken`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { MAPS, DOOR_TABLE } from '../../../js/works/room-maps.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { HEALTH, heartPieces, PIECES_PER_HEART } from '../../../js/works/run.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { VESSELS } from '../../../tools/works/secrets.mjs';
import { hiddenHearts, sealedHearts } from '../../../tools/works/custom-apply.mjs';

const openVessels = () => {
  const found = [];
  for (const [id, m] of Object.entries(MAPS)) m.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'o') found.push([id, c, r]); }));
  return found;
};

// The listed Vessels are the game's hidden secrets (secrets.mjs stamps them into shipped rooms).
// A person may paint heart pieces openly into rooms of their own, on either map, and into rooms
// they repaint: those are rewards, not secrets, so only rooms nobody repainted are pinned exactly.
test('vessels: shipped rooms hold the Vessels listed in secrets.mjs, each behind a cracked face', () => {
  const found = openVessels(), repainted = id => Object.hasOwn(CUSTOM.overrides || {}, id);
  const untouched = found.filter(([id]) => !ROOMS[id].custom && !repainted(id));
  assert.deepEqual(untouched.map(([id]) => id).sort(), VESSELS.map(v => v.room).filter(id => !repainted(id)).sort(), 'one Vessel per listed room, none elsewhere');
  assert.ok(VESSELS.length >= 7, 'no Vessel was lost (lower this only when one is removed on purpose)');
  for (const id of new Set(VESSELS.map(v => v.room))) {
    const listed = VESSELS.filter(v => v.room === id).length;
    assert.ok(hiddenHearts(MAPS[id]) >= listed, `${id}: its Vessel is there, with a cracked face beside it and not open on either side`);
  }
  for (const [id, c, r] of untouched) assert.equal(hiddenHearts([MAPS[id][r]]), MAPS[id][r].split('o').length - 1, `${id} ${c},${r}: behind a cracked face`);
});

test('vessels: no heart piece in any room, shipped or editor-made, is sealed where nobody can reach it', () => {
  for (const id of new Set(openVessels().map(([room]) => room))) {
    assert.deepEqual(sealedHearts(MAPS[id], DOOR_TABLE[id]), [], `${id}: every heart piece can be reached from a door or the start`);
  }
});

test('heart pieces: one piece heals a heart, three make a new heart, and they are kept in the save', () => {
  const s = worksSim('A8', { grant: { guns: ['pistol'] } });
  assert.equal(s.run.maxHp, HEALTH.max);
  assert.equal(s.run.pieces, 0);
  const pk = s.run.props.pickups.find(p => p.item === 'vessel');
  assert.ok(pk, 'A8 holds a heart piece');
  s.run.hp = 1;
  s.place(pk.x, pk.bottom);
  s.step(10);
  assert.ok(pk.taken, 'collected');
  assert.equal(s.run.pieces, 1);
  assert.equal(s.run.maxHp, HEALTH.max, 'one piece is not a heart yet');
  assert.equal(s.run.hp, 2, 'a piece heals one heart');
  assert.equal(s.run.banner.title, 'HEART PIECE');
  assert.equal(s.run.banner.pieces, 1, 'the banner shows 1 of 3');
  assert.ok(s.run.pieceFx, 'the HUD flashes the new piece');
  assert.ok(s.run.taken.has(pk.id));
  // a continued run keeps the piece; the pickup does not come back
  const s2 = worksSim(null, { mode: 'continue' });
  assert.equal(s2.run.pieces, 1);
  assert.equal(s2.run.maxHp, HEALTH.max);
  works.devEnterRoom(s2.world, 'A8');
  assert.ok(s2.world.works.props.pickups.filter(p => p.item === 'vessel').every(p => p.taken));
});

test('heart pieces: the third piece makes a new heart and heals in full', () => {
  const s = worksSim('A8', { grant: { guns: ['pistol'] } });
  s.run.taken.add('vessel:B2:2,15').add('vessel:B5:27,117'); // two pieces from elsewhere
  s.run.pieces = 2;
  const pk = s.run.props.pickups.find(p => p.item === 'vessel');
  s.run.hp = 1;
  s.place(pk.x, pk.bottom);
  s.step(10);
  assert.ok(pk.taken);
  assert.equal(s.run.pieces, 3);
  assert.equal(s.run.maxHp, HEALTH.max + 1, 'three pieces: one more heart');
  assert.equal(s.run.hp, HEALTH.max + 1, 'healed in full');
  assert.equal(s.run.banner.title, 'A NEW HEART');
  const s2 = worksSim(null, { mode: 'continue' });
  assert.equal(s2.run.maxHp, HEALTH.max + 1, 'a continued run starts with the new heart');
  assert.equal(s2.run.hp, HEALTH.max + 1);
});

test('heart pieces: max health from a save is the base plus one heart per three pieces', () => {
  const ids = ['vessel:A8:55,11', 'vessel:B2:2,15', 'vessel:B5:27,117', 'vessel:B8:137,15', 'vessel:C4:7,64'];
  assert.equal(heartPieces(ids), 5);
  assert.equal(heartPieces(['hook', 'gun:pistol']), 0);
  assert.equal(PIECES_PER_HEART, 3);
});
