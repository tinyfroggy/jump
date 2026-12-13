// Extend only poses absent from B3. Keep its helmet and scarf stamp.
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

function pose(kind, i) {
  return plate(32, 26, g => {
    const p = kind === 'impact' && !i ? flash : skin;
    if (kind === 'rest') {
      // Sit back on the heels, gloved hands together around a wick.
      stamp(g, 10, 10 + i, TORSO, p);
      stamp(g, 6, 19, ['.xxxxx...xxxxx', 'xbbiixxxxggggx', 'xxbbxxxxxbggxx', '..xxxxxxxxxxxx', '..xaax....xxax', '..xxxx....xxxx'], p);
      cord(g, ink, 12, 18 + i, 21, 21, 3);
      box(g, gold, 11, 20, 5, 2);
      box(g, ice, 20, 20, 3, 2);
      box(g, gold, 21, 17 - i, 1, 3);
      box(g, milk, 21, 16 - i);
      cord(g, ink, 11, 17, 5, 22, 3);
      cord(g, ice, 11, 17, 5, 22);
    } else if (kind === 'impact') {
      // Spine arched away from the landing. Scarf snaps down after the first hit.
      const y = i ? 5 : 3;
      stamp(g, 9, y, TORSO.slice(0, 7), p);
      stamp(g, 11, y + 7, TORSO.slice(7), p);
      cord(g, ink, 13, y + 8, 5, y + 10, 3);
      cord(g, ink, 18, y + 8, 22, y + 11, 3);
      box(g, p.i, 22, y + 11, 2, 2);
      box(g, p.a, 5, y + 10, 2, 2);
      cord(g, ink, 17, y + 12, 14, y + 17, 3);
      box(g, p.a, 17, y + 13, 2, 2);
      cord(g, ink, 18, y + 12, 23, y + 15, 3);
      box(g, p.a, 13, y + 17, 2, 1);
      box(g, p.a, 23, y + 15, 2, 1);
      cord(g, p.i, 11, y + 7, 3, i ? 10 : 3);
    } else {
      // Knees give first. The empty helmet rolls clear of the coat.
      const fall = [0, 3, 6, 8][i];
      stamp(g, 8, 18, ['..xxxxxxx....', '.xbbggggxxx..', 'xxxbgggbxaxxx', 'xaxxxggxxxxax', 'xxxxxxxxxxxxx'], p);
      stamp(g, 9 - i, 11 + fall, TORSO.slice(6, 11), p);
      cord(g, ink, 11, 15 + fall, 3, 23, 3);
      cord(g, ice, 11, 15 + fall, 3, 23);
      stamp(g, 10 + i * 3, [6, 9, 15, 21][i], TORSO.slice(0, i < 2 ? 6 : 4), p);
      if (i > 1) {
        box(g, ice, 17, 22, 2, 1);
        box(g, ink, 17, 24, 13, 1);
      }
    }
  });
}
const frames = {};
onInit(() => {
  for (const id of ['rest', 'impact', 'death']) frames[id] = Array.from({ length: id === 'death' ? 4 : 2 }, (_, i) => pose(id, i));
});
HERO.draw = (g, world, h) => {
  const run = world.works, f = run?.fade;
  if (f?.kind === 'hazard' && f.t < f.mid) {
    drawSprite(g, frames.impact[Number(ENV_OPTS.reduceFlashes || f.t > .055)], h.x, h.bottom - 13, { flip: h.flip });
  } else if (run?.ui?.kind === 'rest' && h.grounded && !f) {
    const i = ENV_OPTS.reduceMotion ? 0 : Math.floor((world.t || 0) * 1.5) % 2;
    drawSprite(g, frames.rest[i], h.x, h.bottom - 13, { flip: run.rest ? run.rest.x < h.x : h.flip });
  } else return false;
  return true;
};
HERO.death = (g, world, h, t, freeze) => {
  const i = ENV_OPTS.reduceMotion ? 2 : Math.min(3, Math.floor(t / freeze * 5));
  drawSprite(g, frames.death[i], h.x, h.bottom - 13, { flip: h.flip });
  return true;
};
