// MV-04 secrets: heart pieces ('o', saved as vessel:...), three make one more heart, hidden behind
// cracked faces (pockets in thick rock and cracked closets in floor corners). Kept in the save through `taken`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { MAPS } from '../../../js/works/room-maps.js';
import { HEALTH, heartPieces, PIECES_PER_HEART } from '../../../js/works/run.js';
import { VESSELS } from '../../../tools/works/secrets.mjs';

test('vessels: the maps hold exactly the Vessels listed in secrets.mjs, each behind a cracked face', () => {
  const found = [];
  for (const [id, m] of Object.entries(MAPS)) m.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'o') found.push([id, c, r]); }));
  assert.deepEqual(found.map(([id]) => id).sort(), VESSELS.map(v => v.room).sort(), 'one Vessel per listed room');
  assert.ok(found.length >= 7, 'no Vessel was lost (lower this only when one is removed on purpose)');
  for (const [id, c, r] of found) {
    const m = MAPS[id];
    // the Vessel's cell is enclosed: no open air path along its row without a cracked tile first
    const side = d => { for (let k = 1; k < 5; k++) { const ch = m[r][c + d * k]; if (ch === 'X') return 'X'; if (ch !== '.') return ch; } return '.'; };
    assert.ok(side(1) === 'X' || side(-1) === 'X', `${id} ${c},${r}: a cracked face beside it`);
    assert.ok(side(1) !== '.' && side(-1) !== '.', `${id} ${c},${r}: not open on either side`);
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
