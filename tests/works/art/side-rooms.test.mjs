import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ROOM_ART } from '../../../js/works/art/rooms/index.js';
import { sceneFrame } from '../../../js/works/view/look.js';

// Sample the baked wall itself: a generic room already has a full sky and terrain.
// Only count marks in open space, where they can actually be seen.
function paintedWall(id) {
  const s = worksSim(id);
  const create = document.createElement;
  try {
    const f = sceneFrame(s.world, s.world.cam);
    document.createElement = tag => {
      const canvas = create.call(document, tag);
      const samples = [];
      const g = {
        __proto__: canvas.getContext('2d'),
        fillStyle: '',
        fillRect(x, y, w, h) {
          for (let j = y; j < y + h; j++) {
            if (j % 4 !== 2) continue;
            for (let i = x; i < x + w; i++) {
              if (i % 4 === 2 && f.grid.authored(i >> 4, j >> 4) === '.') {
                samples[(j >> 2) * (f.level.width >> 2) + (i >> 2)] = this.fillStyle;
              }
            }
          }
        },
      };
      return { samples, getContext: () => g };
    };
    return ROOM_ART[id].bake(f).wall.samples;
  } finally {
    document.createElement = create;
    works.leaveWorks(s.world);
  }
}

test('side arenas and the Tolling Walk have distinct painted walls behind the playfield', async t => {
  const seen = new Set();
  for (const id of ['A13', 'B13', 'B14', 'B15', 'C13']) {
    await t.test(id, () => {
      const samples = paintedWall(id);
      assert.ok(samples.length, `${id}: empty wall, only the district sky shows`);
      assert.ok(new Set(samples.filter(Boolean)).size > 1, `${id}: flat wash without detail`);
      const picture = samples.join();
      assert.ok(!seen.has(picture), `${id}: duplicate painting`);
      seen.add(picture);
    });
  }
});
