// GAMEPLAY-4: grounded means the feet are on the surface. A falling body whose feet stop
// within the grounded probe's reach (0.5 px for stone, 0.6 px for a one-way plank) used to
// report grounded a step before the landing snap, a fraction of a pixel in the air. Every
// landing, at every frame step, on planks and on stone, under normal and flipped gravity,
// must report grounded only with the body exactly on the surface.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs';
import { RoomLevel } from '../../js/chapter/room-level.js';
import { moveBody } from '../../js/world/physics.js';

const edges = () => ({ L: new Set(), R: new Set(), T: new Set() });
function room(rowGlyph) {
  const map = [];
  for (let r = 0; r < 12; r++) map.push(r === 0 || r === 11 ? '#'.repeat(20) : '#' + '.'.repeat(18) + '#');
  map[5] = '#' + rowGlyph.repeat(10) + '........#';
  return new RoomLevel({ id: 'T', map }, edges());
}

function landings(level, flip) {
  const bad = [];
  let n = 0;
  for (const dt of [1 / 120, 1 / 60, 1 / 30]) for (const vy0 of [100, 430, 900]) {
    for (const xo of [0, 3, 7.9, 8, 15.9]) for (const off of [0, 0.2, 0.45, 1, 4, 7.9]) {
      // Plank / stone row 5: top at y 80, underside at y 96. Body 8x14.
      const b = flip
        ? { x: 48 + xo, y: 96 + off, w: 8, h: 14, vx: 0, vy: -vy0, grounded: false, gravSign: -1 }
        : { x: 48 + xo, y: 80 - 14 - off, w: 8, h: 14, vx: 0, vy: vy0, grounded: false, gravSign: 1 };
      for (let i = 0; i < 240; i++) {
        moveBody(level, b, dt);
        if (b.grounded) break;
        if (b.y > 160 || b.y < 0) break;
      }
      if (!b.grounded) continue; // planks are passable from the far side: no landing expected
      n++;
      const gap = flip ? b.y - 96 : 80 - (b.y + b.h);
      if (Math.abs(gap) > 1e-9) bad.push(`dt ${dt.toFixed(4)} vy ${vy0} xo ${xo} off ${off}: grounded ${gap.toFixed(3)} px off the surface`);
    }
  }
  return { bad, n };
}

test('GAMEPLAY-4: landing on a one-way plank reports grounded only with the feet on it', () => {
  const { bad, n } = landings(room('='), false);
  assert.ok(n > 50, `landings happened (${n})`);
  assert.deepEqual(bad, []);
});

test('GAMEPLAY-4: the same holds on stone, and under flipped gravity', () => {
  for (const [glyph, flip] of [['#', false], ['#', true], ['=', true]]) {
    const { bad, n } = landings(room(glyph), flip);
    assert.ok(n > 50, `${glyph} flip=${flip}: landings happened (${n})`);
    assert.deepEqual(bad, [], `${glyph} flip=${flip}`);
  }
});

test('GAMEPLAY-4: standing still on a plank stays exactly on it', () => {
  const level = room('=');
  const b = { x: 48, y: 66, w: 8, h: 14, vx: 0, vy: 0, grounded: true, gravSign: 1 };
  for (let i = 0; i < 240; i++) {
    b.vy = Math.min(430, b.vy + 900 / 120);
    moveBody(level, b, 1 / 120);
    assert.ok(b.grounded && b.y + b.h === 80, `step ${i}: bottom ${b.y + b.h}`);
  }
});
