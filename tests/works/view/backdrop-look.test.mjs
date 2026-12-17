// BGL-6: B6 (the only scene without its own sky/wall handling) must honour the editor's
// "my own sky colours" and "hide the painted back wall" at runtime, like every Astra room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { drawSceneBack } from '../../../js/works/view/look.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';

function stubG() {
  const stops = [], fills = [];
  const g = {
    fillStyle: '', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
    createLinearGradient() { return { addColorStop: (o, c) => stops.push([o, c]) }; },
    fillRect(x, y, w, h) { fills.push({ style: g.fillStyle, x, y, w, h }); },
    drawImage() {},
  };
  return { g, stops, fills };
}

test('BGL-6: hideSky draws the room sky colours and hideWall skips the backdrop in non-customSky scenes', () => {
  const s = worksSim('B6');
  const prev = CUSTOM.scenery.B6;
  try {
    let backCalls = 0;
    const fakeScene = { back() { backCalls++; } }; // no customSky, like B6
    const { g, stops, fills } = stubG();
    CUSTOM.scenery.B6 = { hideSky: true, sky: ['#ff0000', '#ff0000'], hideWall: true, items: [] };
    drawSceneBack(g, s.world, { x: 0, y: 0 }, fakeScene);
    assert.deepEqual(stops, [[0, '#ff0000'], [1, '#ff0000']], 'the custom sky gradient is drawn');
    assert.ok(fills.some(f => f.x === 0 && f.y === 0 && f.w === 480 && f.h === 270), 'the sky fills the screen');
    assert.equal(backCalls, 0, 'the painted back wall is hidden');

    backCalls = 0; stops.length = 0;
    CUSTOM.scenery.B6 = { items: [] };
    drawSceneBack(g, s.world, { x: 0, y: 0 }, fakeScene);
    assert.equal(backCalls, 1, 'without the flags the backdrop paints as shipped');
    assert.equal(stops.length, 0, 'and no custom sky is drawn over it');

    // Astra scenes paint the same settings inside their own back(): look.js must not double-draw.
    backCalls = 0; stops.length = 0;
    CUSTOM.scenery.B6 = { hideSky: true, sky: ['#ff0000', '#ff0000'], hideWall: true, items: [] };
    drawSceneBack(g, s.world, { x: 0, y: 0 }, { customSky: true, back() { backCalls++; } });
    assert.equal(backCalls, 1, 'customSky scenes keep their own handling');
    assert.equal(stops.length, 0, 'look.js does not draw their sky for them');
  } finally {
    if (prev === undefined) delete CUSTOM.scenery.B6; else CUSTOM.scenery.B6 = prev;
    works.leaveWorks(s.world);
  }
});
