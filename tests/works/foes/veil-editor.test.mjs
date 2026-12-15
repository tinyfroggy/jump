// The author tool's check for the Veil Saint (z): a 22 x 32 aerial body centred on its glyph's tile
// (AIR_CENTRED in js/works/foes/roles.js), so a 3 x 3 tile box around the glyph must be open and inside the room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAirBodies, AIR_BODIES } from '../../../tools/works/custom-apply.mjs';
import { AIR_CENTRED } from '../../../js/works/foes/roles.js';

// A room grid like tools/works/world.mjs RoomGrid, except that out-of-range reads throw as a real one can.
function grid(w, h, put = {}) {
  const rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [key, ch] of Object.entries(put)) { const [c, r] = key.split(',').map(Number); rows[r][c] = ch; }
  return { w, h, at: (c, r) => { if (c < 0 || c >= w || r < 0 || r >= h) throw new Error(`read outside ${c},${r}`); return rows[r][c]; } };
}
const check = R => { const errors = []; checkAirBodies(R, errors); return errors; };

test('the body table agrees with where the game centres the foe', () => {
  assert.deepEqual(AIR_BODIES.z, [22, 32]);
  assert.equal(AIR_CENTRED.z, AIR_BODIES.z[1] / 2);
});

test('open air all round a centred Veil Saint is valid, rock just outside the body too', () => {
  const R = { T1: grid(7, 5, { '3,2': 'z', '0,0': '#', '6,4': '#', '1,2': '#', '5,2': '#', '3,0': '#', '3,4': '#' }) };
  assert.deepEqual(check(R), []);
});

test('rock inside the body box is refused, including the row under the glyph', () => {
  for (const at of ['2,1', '4,3', '3,3', '3,1', '2,2']) {
    const errors = check({ T1: grid(7, 5, { '3,2': 'z', [at]: '#' }) });
    assert.equal(errors.length, 1, at);
    assert.match(errors[0], new RegExp(`^T1: z at 3,2 needs 22 x 32 px of open air; ${at} is '#'`));
  }
});

test('a body clipped by the room edge is refused without reading outside the map', () => {
  for (const [c, r, out] of [[0, 2, '-1,1'], [6, 2, '7,1'], [3, 0, '2,-1'], [3, 4, '2,5']]) {
    const errors = check({ T1: grid(7, 5, { [`${c},${r}`]: 'z' }) });
    assert.equal(errors.length, 1, `${c},${r}`);
    assert.ok(errors[0].includes(`${out} is outside the room`), errors[0]);
  }
});

test('every glyph is judged on its own and errors name the room', () => {
  const errors = check({ A: grid(7, 5, { '3,2': 'z' }), B: grid(7, 5, { '0,0': 'z', '5,2': 'z' }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^B: z at 0,0 /);
});
