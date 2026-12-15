// MV-04 secrets: Vessels ('o'), +1 max health each, hidden behind cracked faces (pockets in thick
// rock and cracked closets in floor corners). Collected once, kept in the save through `taken`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { MAPS } from '../../../js/works/room-maps.js';
import { HEALTH } from '../../../js/works/run.js';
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

test('vessels: taking one raises max health, heals, and is kept in the save', () => {
  const s = worksSim('A8', { grant: { guns: ['pistol'] } });
  assert.equal(s.run.maxHp, HEALTH.max);
  const pk = s.run.props.pickups.find(p => p.item === 'vessel');
  assert.ok(pk, 'A8 holds a vessel');
  s.run.hp = 1;
  s.place(pk.x, pk.bottom);
  s.step(10);
  assert.ok(pk.taken, 'collected');
  assert.equal(s.run.maxHp, HEALTH.max + 1);
  assert.equal(s.run.hp, HEALTH.max + 1);
  assert.ok(s.run.taken.has(pk.id));
  // a continued run starts with the extra health; the vessel does not come back
  const s2 = worksSim(null, { mode: 'continue' });
  assert.equal(s2.run.maxHp, HEALTH.max + 1);
  works.devEnterRoom(s2.world, 'A8');
  assert.ok(s2.world.works.props.pickups.filter(p => p.item === 'vessel').every(p => p.taken));
});
