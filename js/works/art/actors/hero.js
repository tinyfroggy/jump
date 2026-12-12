// HERO.draw: only the states the protected B3 surveyor has no frames for. Every B3 pose stays B3's
// (this returns false for all of them). Drawn with B3's own primitives (js/works/b3/masonry.js, read
// only) and a copy of the surveyor's head-and-torso stamp and palette (js/works/b3/figures.js), so
// the new poses are the same figure, line for line.
//
//   rest     kneeling at the lamp while the rest menu is open: one knee down, the ice glove held out
//            to the warmth, the scarf hanging still; breathing (steady under reduceFlashes).
//   struck   the hazard freeze (a fall onto spikes or into slag, before the return to the foothold):
//            thrown back, arms up, legs buckled; flickers milk like B3's hit (steady under
//            reduceFlashes).
// Not drawn (by contract): the death and travel fades hide the player (worksHidePlayer), so a death
// collapse cannot show; see dist/mv04/notes/actors.md.
import { HERO, onInit } from '../actors.js';
import { drawSprite } from '../../../core/art.js';
import { ENV_OPTS } from '../../../env/env.js';
import { box, plate, stamp, cord, ink, gold, milk, fire, ice } from '../../b3/masonry.js';

// the surveyor's palette and torso, as B3 has them
const skin = { x: ink, v: '#662744', r: '#bf4939', f: fire, a: '#ff9b63', w: milk, g: gold, i: ice, b: '#156379' };
const flash = { ...skin, v: milk, r: milk, f: milk, a: milk, g: milk, b: milk };
const TORSO = [
  '..xxxxxxx.',
  '.xwwggggxx',
  'xggggggggx',
  'xxxxxxxxxx',
  '...xbxiwx.',
  '..xxxxxxx.',
  '.xiiiiix..',
  'xibbbiixxx',
  'xbxwgggxix',
  'xxxbggxxxx',
  '..xbgax...',
  '.xbggggx..',
  '..xxxxxx..',
];

// one knee down at the lamp; i: 0|1 breath (the glove and scarf move, the body stays planted)
function kneel(i) {
  return plate(26, 24, (g) => {
    const p = skin, x = 12, y = 9;
    // the back leg: knee on the floor, the shin laid behind, the sole up
    cord(g, ink, x - 1, y + 10, x - 2, 21, 3);
    cord(g, ink, x - 2, 21, x - 8, 21, 3);
    box(g, ink, x - 10, 19, 3, 3); box(g, p.a, x - 9, 20, 1, 2);
    // the front leg: thigh level, shin straight down, the foot flat
    cord(g, ink, x, y + 10, x + 5, y + 10, 3);
    cord(g, ink, x + 5, y + 10, x + 5, 21, 3);
    box(g, ink, x + 5, 21, 4, 2); box(g, p.a, x + 6, 21, 2);
    box(g, p.i, x + 1, y + 10, 4); // the knee catches the light
    // the scarf hangs straight down
    cord(g, ink, x - 3, y + 6, x - 5, y + 12 + i, 3);
    cord(g, p.i, x - 3, y + 7, x - 5, y + 12 + i);
    stamp(g, x - 5, y, TORSO, p);
    // the ice glove held out to the warmth, resting over the knee
    cord(g, ink, x + 2, y + 7, x + 8, y + 7 - i, 3);
    box(g, ice, x + 8, y + 7 - i, 2, 2);
  });
}

// thrown back by a hazard, off the ground; pal: skin | flash
function struck(pal) {
  return plate(26, 24, (g) => {
    const p = pal, x = 11, y = 5;
    // the legs kicked out forward
    cord(g, ink, x - 1, y + 10, x + 4, y + 14, 3); box(g, ink, x + 4, y + 13, 3, 3); box(g, p.a, x + 5, y + 14, 2);
    cord(g, ink, x, y + 10, x + 6, y + 12, 3); box(g, ink, x + 6, y + 10, 3, 3); box(g, p.a, x + 7, y + 11, 1, 2);
    // the scarf whipped forward over the head
    cord(g, ink, x - 3, y + 6, x + 1, y - 2, 3);
    cord(g, p.i, x - 3, y + 7, x + 1, y - 1);
    stamp(g, x - 5, y, TORSO, p);
    // the arms flung back
    cord(g, ink, x - 2, y + 7, x - 9, y + 3, 3); box(g, p.a, x - 10, y + 2, 2, 2);
    cord(g, ink, x + 1, y + 8, x - 6, y + 11, 3); box(g, pal === flash ? milk : ice, x - 8, y + 11, 2, 2);
  });
}

const F = {};
onInit(() => {
  F.kneel = [kneel(0), kneel(1)];
  F.struck = [struck(skin), struck(flash)];
});

HERO.draw = (g, world, h) => {
  const run = world.works;
  if (!run || !F.kneel) return false;
  const steady = !!ENV_OPTS.reduceFlashes;
  const ui = run.ui, f = run.fade;
  if (f && f.kind === 'hazard' && f.t < f.mid) {
    const i = !steady && Math.floor(f.t * 30) % 2 === 0 ? 1 : 0;
    drawSprite(g, F.struck[i], h.x, h.bottom - 12, { flip: h.flip });
    return true;
  }
  if (ui && ui.kind === 'rest' && h.grounded && !f) {
    const i = steady ? 0 : Math.floor((world.t || 0) * 0.8) % 2;
    const lamp = run.rest && run.rest.room === run.roomId ? run.rest.x : null;
    const flip = lamp != null ? lamp < h.x : h.flip; // face the lamp
    drawSprite(g, F.kneel[i], h.x, h.bottom - 12, { flip });
    return true;
  }
  return false;
};
