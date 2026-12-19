// BGL-10: the shipped painters are sized for their native rooms. Pin the plate contract every
// shipped scene's bake must keep (far plate sized to cover the screen at both camera extremes;
// wall/span plates room-sized, the B1 bridge sliced by the single-sourced offsets), and pin
// the opaque-wall rooms' behaviour at twice their native size — the far plate must appear
// there, so a future resize feature can never silently inherit a gap. Pixel-level coverage of
// the painted scenes is verified in the browser (evidence/backdrops/), this pins the sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import '../../support/harness.mjs';
import { SCENES } from '../../../js/works/view/look.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { BRIDGE_X, BRIDGE_Y } from '../../../js/works/art/astra/world.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function levelOf(id, scale = 1) {
  const src = MAPS[id];
  const cols = src[0].length * scale, rows = src.length * scale;
  const glyph = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (scale === 1 ? src[r][c] : '.')).join(''));
  return { def: { id }, cols, rows, glyph, width: cols * 16, height: rows * 16, cracked: [] };
}
function frameOf(id, level) {
  return {
    id, level, grid: richGrid(level), cam: { x: 0, y: 0 }, t: 0, view: { w: 480, h: 270 },
    opts: { parallax: 'full', detail: 'high', highContrast: false, reduceMotion: false, particles: false },
    world: { t: 0 }, noHud: true,
  };
}

test('BGL-10: every shipped Astra scene bakes plates sized to cover its room at the camera extremes', () => {
  for (const [id, scene] of Object.entries(SCENES)) {
    if (!scene.customSky) continue;
    const level = levelOf(id), st = scene.bake(frameOf(id, level));
    assert.ok(st.wall, `${id}: a wall plate is baked`);
    if (st.span) {
      assert.equal(st.wall.width, 480, `${id}: the bridge wall plate is the shaft slice`);
      assert.equal(st.span.width, level.width, `${id}: the bridge span plate spans the room`);
      assert.equal(st.span.height, 272, `${id}: the bridge span plate is one screen tall`);
      assert.ok(BRIDGE_X <= level.width && BRIDGE_Y + 272 <= level.height, `${id}: bridge offsets land inside the painter`);
    } else {
      assert.equal(st.wall.width, level.width, `${id}: wall plate is room wide`);
      assert.equal(st.wall.height, level.height, `${id}: wall plate is room tall`);
    }
    if (st.far) {
      assert.equal(st.far.width, 480 + Math.ceil(Math.max(0, level.width - 480) * st.k), `${id}: far plate covers the screen at the right camera extreme`);
      assert.equal(st.far.height, 270 + Math.ceil(Math.max(0, level.height - 270) * st.k), `${id}: far plate covers the screen at the bottom extreme`);
    } else {
      // No far plate only where the wall painter floods the whole native room opaque (A2, A4).
      assert.ok(['A2', 'A4'].includes(id), `${id}: far plate skipped only under a fully opaque native wall`);
      assert.ok(st.farPaint, `${id}: the far plate can still be painted on demand`);
    }
  }
});

test('BGL-10: at twice native size the opaque-wall rooms gain their far plate instead of a gap', () => {
  for (const id of ['A2', 'A4']) {
    const level = levelOf(id, 2), st = SCENES[id].bake(frameOf(id, level));
    assert.ok(st.far, `${id} at 2x: far plate baked (the opaque flood only covers the native size)`);
    assert.equal(st.far.width, 480 + Math.ceil((level.width - 480) * st.k), `${id} at 2x: far plate covers the screen`);
    assert.equal(st.wall.width, level.width, `${id} at 2x: wall plate follows the room size`);
  }
});

test('BGL-10: the B1 bridge offsets live in one place (runtime), the editor imports them', () => {
  assert.equal(BRIDGE_X, 960);
  assert.equal(BRIDGE_Y, 2448);
  const editor = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.ok(!/\b960\b|\b2448\b/.test(editor), 'rooms.js carries no bridge literals of its own');
  assert.match(editor, /BRIDGE_X/, 'rooms.js reads the offsets from the runtime module');
});
