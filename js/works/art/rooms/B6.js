// Only staging. B3 owns the three original planes, every tile and both boss bodies.
import * as B3 from '../../b3/b3.js';
import { bake } from '../../b3/figures.js';
import { box, cord, plate } from '../../b3/masonry.js';
import { b3Grid } from '../grid.js';

const slate = '#535b6c', shade = '#35364b', sand = '#cfac8c';
// With K at x=488, a centred camera has x=248. The mirrored near axis lands at
// 480 + round((480-248)*.75) - 422 = 232. Shift eight to land at screen x=240.
const shift = 8;

function dressing(g) {
  // The two innermost mouths remain exposed. One shift is already under canvas.
  for (const side of [-1, 1]) {
    const x = side * 82;
    box(g, shade, x - 11, 336, 22, 5);
    box(g, slate, x - 10, 337, 20, 2);
    if (side < 0) {
      box(g, sand, x - 8, 332, 3, 12);
      box(g, shade, x - 8, 333, 2, 2);
    } else {
      cord(g, shade, x - 8, 325, x + 6, 342, 3);
      cord(g, sand, x - 8, 325, x + 6, 342);
    }
  }
  for (let j = -12; j <= 12; j++) {
    const y = 301 + Math.floor(Math.abs(j) / 3);
    box(g, (j + 12) % 8 < 3 ? shade : slate, -110 + j, y, 1, 340 - y - Math.abs(j % 5));
  }
  box(g, '#846662', -123, 313, 27, 4);
  box(g, sand, -122, 313, 25, 1);
  cord(g, '#846662', -118, 317, -114, 331, 2);
  cord(g, '#846662', -113, 317, -114, 331, 2);
  cord(g, shade, 108, 296, 108, 307, 2);
  box(g, shade, 103, 305, 10, 14);
  box(g, sand, 104, 306, 8, 11);
  for (const x of [105, 109]) box(g, slate, x, 310, 2, 4);
}

function hoists(g, x, y, size) {
  const d = size, h = d * 4;
  box(g, '#847980', x, y - 180, 1, 180);
  box(g, '#847980', x + 3 * d, y - 180, 1, 180);
  box(g, '#847980', x - d, y, 5 * d, d);
  box(g, '#847980', x + d, y + d, d, h);
  box(g, '#a58e82', x + d, y + d, d + 1, d);
  box(g, '#847980', x - d, y + h + d, 5 * d, 1);
  for (const side of [-1, 1]) {
    cord(g, '#847980', x + d, y + 3 * d, x + d + side * d * 2, y + d, d);
    cord(g, '#847980', x + d, y + h, x + d + side * d, y + h + d, d);
  }
}

let shadows;
export default {
  protected: 'b3',
  bakeReads: [], // the shadow plates are static; no presentation option rebakes them (R4-5)
  bakeGridSensitive: false, // the bake ignores the frame entirely (static plates, R7-2)
  bake() {
    shadows ??= bake({}).body.slice(0, 4).map(frame => plate(32, 38, g => {
      g.drawImage(frame, 0, 0);
      g.globalCompositeOperation = 'source-in';
      box(g, '#211d35', 0, 0, 32, 38);
    }));
    return shadows;
  },
  terrain(f) { return B3.terrain(f.level, b3Grid(f.level)); },
  back(g, f, cast) {
    const { cam, world, level } = f;
    const opts = f.opts || {};
    // R4-1: the presentation settings apply here too. Parallax stills/halves every
    // backdrop layer's camera follow (via the shared parallax camera); detail low drops
    // the hoist machinery; highContrast veils the backdrop live at the end (the Astra
    // rooms' veil). At the defaults every offset is the camera's, pixel-identical to
    // before. The boss shadow is a world object, not backdrop: it keeps the real camera.
    const pc = B3.parallaxCam(cam, level, opts);
    g.save();
    g.translate(shift, 0);
    B3.drawBack(g, cam, level, true, opts);
    const axis = 480 + Math.round((level.width - 480 - pc.x) * .75) - 422;
    g.translate(axis, -Math.round(pc.y * .75));
    dressing(g);
    g.restore();
    if (opts.detail !== 'low') {
      for (const d of [-1, 1]) {
        const x = 240 + d * 196 - Math.round((pc.x - 248) * .35);
        hoists(g, x, 277 - Math.round(pc.y * .45), 3);
        hoists(g, 240 + d * 166 - Math.round((pc.x - 248) * .08), 258 - Math.round(pc.y * .27), 1);
      }
    }
    const s = world.works.boss?.st;
    if (s && !s.defeated && s.by - cam.y < 19) {
      const i = s.open ? 3 : s.state.endsWith('_tele') || s.state === 'transition' ? 1 :
        s.state === 'rivet_fire' || s.hot || s.phase === 2 ? 2 : 0;
      g.save();
      g.globalAlpha = .40 * Math.min(1, (19 + cam.y - s.by) / 38);
      g.drawImage(cast[i], Math.round(s.bx - cam.x) - 207, Math.round(s.by - cam.y) + 185, 56, 67);
      g.restore();
    }
    if (opts.highContrast) {
      g.fillStyle = '#090c20a6';
      g.fillRect(0, 0, 480, 270);
    }
  },
  light(g, f) { B3.drawLight(g, f.world, f.cam, f.opts); },
  sceneArt: () => B3.sceneArt,
};
