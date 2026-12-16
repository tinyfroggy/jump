// People who still answer. Each has a small repetitive job that stops when addressed.
import { PROPS, lazyFrames, sheet, listSheet, span } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { wrapIndex } from '../../../core/frames.js';
import { P, paintPad, put } from '../astra/cast.js';

function keeper(b, i, near) {
  // A keeper stooped over a wick. The candle goes inside the coat when a visitor comes.
  const dy = near ? -2 : i % 2, x = near ? 24 : 27 + (i >> 1);
  b.poly([4, 39, 8, 20, 14, 12, 21, 17, 24, 38], P.n);
  b.poly([6, 36, 9, 19, 14, 14, 20, 17, 15, 34], P.o);
  for (let j = 0; j < 3; j++) b.line(9 + j * 4, 25, 6 + j * 5, 36, P.e);
  b.stamp(8, 9 + dy, [
    '.....qqqqqq...', '...qwwwwwwwq..', '..qwwqqeeqqwq.', '.qweeooooeqqwq',
    'qweoovpppppaqq', 'qeoovpaaawwaae', 'qeoxvapvxxxxax', 'qeoxvpvxwmxxa.',
    'eeoxprvxppvpaw', 'eoxvrawqqqeeaa', 'oovpqeexxxxq..',
    'oopeqqqwaqqq..', '.oeeqqqwwqq...', '..ooeqqwwq....', '....oeqqq.....',
  ]);
  b.line(13, 23 + dy, 16, 29, P.n, 5).line(16, 29, x, 25 + dy, P.o, 4);
  b.line(15, 27, x, 24 + dy, P.e, 2).rect(x - 2, 23 + dy, 4, 3, P.a);
  b.rect(x, 18 + dy, 2, 6, P.q).rect(x, 15 + dy, 2, 3, P.g).set(x + i % 2, 14 + dy, P.w);
  b.line(10, 30, 13, 33, P.n).line(13, 30, 10, 33, P.n);
  b.rect(5, 37, 18, 2, P.k).rect(17, 37, 6, 1, P.b);
}

function attendant(b, i, near) {
  // The counter runs through the spine. One hand still offers a direction.
  const up = near || i < 2, y = up ? 1 : 3;
  b.rect(6, 2, 4, 36, P.b).rect(7, 2, 1, 36, P.k);
  for (let j = 0; j < 6; j++) b.rect(4, 4 + j * 5, 4, 2, P.e);
  b.poly([8, 13, 18, 15, 23, 30, 7, 30], P.s).rect(11, 22, 8, 15, P.k);
  b.rect(13, 30, 2, 8, P.b).rect(11, 37, 12, 2, P.s);
  b.stamp(9, 4 + y, [
    '.ssssssssss.', 'bbbbbqggqbb.', '.ksssssssk..', '.qqqqqqqqqqq', '.xxvxpppppp.',
    '.xrpaxxxxax.', '.xvaxxlxxaa.', '..vppvrpppaa', '..vprrrrxxx.', '...vpawwwa..', '...xvprpa...',
  ]);
  b.line(10, 17, 18, 21, P.e, 2).line(10, 21, 18, 25, P.o, 2);
  b.line(16, 18 + y, 23, 23, P.b, 4).line(23, 23, 27, up ? 15 : 29, P.s, 3);
  const hand = up ? 13 : 29;
  b.rect(24, hand, 6, 4, P.q);
  for (let j = 0; j < 3; j++) {
    const h = j < 2 ? 4 : 3;
    b.rect(24 + j * 2, up ? hand - h : hand + 4, 1, h, P.w);
  }
  b.line(25, hand + 1, 22, hand - 1, P.w, 2);
  b.rect(25, hand + 2, 3, 1, P.e);
  b.rect(11, 18, 2, 2, P.q).rect(11, 22, 2, 2, P.q);
  b.rect(10, 27, 11, 2, P.e).rect(14, 27, 3, 2, P.q);
}

function technician(b, i, near) {
  // Carbon copy on a wrist platen. The free hand cups an ear at a familiar sound.
  const y = near ? 0 : 2, dx = near ? -1 : 1;
  b.rect(8, 26, 5, 12, P.s).rect(16, 26, 4, 12, P.s);
  for (const x of [8, 16]) b.rect(x, 36, 7, 3, P.k).rect(x + 1, 36, 5, 1, P.c);
  b.poly([4, 31, 8, 15, 17, 15, 22, 30], '#346369');
  b.line(11, 17, 9, 29, '#73a49a', 2).rect(16, 22, 3, 8, P.b);
  b.stamp(7 + dx, 5 + y, [
    '....kkkkkk...', '..kbbbssssk..', '.kbcsskksssk.', 'kbsskspaaaap.',
    'kskkspawwaaa.', 'ksksapxkkkxx.', '.kksapxclxapa', '..ksprxxxrppw',
    '.kskvrappvax.', '.kkxvprrxxa..', 'ksk..vpaaa...', 'kss..vprr....',
  ]);
  b.line(16, 21, 25, 25, P.b, 3).rect(21, 19, 9, 7, P.q).rect(22, 20, 5, 1, P.e);
  b.rect(23, 22, 6, 1, P.o).rect(25, 23, 3, 1, P.e).rect(25, 25, 3, 2, P.a);
  b.line(10, 20, 12, 26, '#67958b', 4);
  const x = near ? 10 : 21 + i, v = near ? 12 : 22;
  b.line(12, 26, x, v, P.o, 3).rect(x - 1, v - 1, 4, 4, P.a);
  b.rect(7, 26, 3, 3, P.q).set(8, 27, P.o);
  if (near) b.rect(8, 9, 1, 6, P.w).rect(10, 12, 2, 2, P.v);
  else b.line(x - 3, v - 5, x + 2, v + 1, P.k);
}

function conduit(b, i, near) {
  // Pressure has squeezed a profile through the pipe joint, lips first.
  b.rect(3, 3, 13, 35, P.k).rect(4, 3, 3, 35, P.b).rect(8, 3, 4, 35, P.s);
  for (const y of [2, 31]) b.rect(1, y, 18, 5, P.s).rect(2, y, 16, 1, P.l).rect(4, y + 1, 3, 3, P.c);
  for (let j = 0; j < 4; j++) b.line(6, 10 + j * 6, 21, 15 + j * 4, P.v, 4).line(7, 9 + j * 6, 20, 14 + j * 4, P.p, 2);
  const gap = [0, 1, 3, 1][i], x = near ? 14 : 12;
  b.stamp(x, 10, [
    '..pppaaaa...', '.paaawwwaa..', 'vaawwqqqqaa.', 'vappprrrrra.', 'rppvxxxxxpa.',
    'ppvxxwwxxraa', 'prvxxxvvrapaw', 'pvrrppprxxaa.', 'varpppvrrr..', 'rappvpaawwa.',
    'vaprvrxxxxx.', 'vprvvxxxxxx.', 'vrpvxxxxxx..', 'vrppprrvv...',
  ]);
  b.rect(x + 5, 20, 7, 2 + gap, P.x).line(x + 2, 25, x + 10, 22 + gap, P.a, 2);
  b.rect(x + 6, 20, 2, 1, P.w).set(x + 9, 20, P.w);
  b.line(x + 7, 25, 13, 31, P.r, 2);
  b.rect(5, 8, 2, 22, P.b).rect(5, 16, 2, 4, P.l);
  b.line(9, 28, 12, 27 - gap, P.a);
}
const people = { keeper, attendant, technician, conduit };
// One frame bakes on first use (R-PLAY-1): the first Works frame paints the NPC frame it draws,
// not all four people × eight frames. warmSheet('npc-<id>') still bakes the whole set.
const frames = Object.fromEntries(Object.entries(people).map(([id, draw]) => [id, lazyFrames(8, i =>
  paintPad(34, 40, { left: 1 }, b => { draw(b, i % 4, i >= 4); b.outline(); }).canvas())]));
PROPS.npc = (g, world, n, t) => {
  const p = world.player, row = frames[n.npc];
  if (!row) return false;
  const dx = p ? p.x + p.w / 2 - n.x : Infinity;
  const close = Math.abs(dx) < 44 && (!p?.h || Math.abs(p.y + p.h - n.bottom) < 36);
  const speed = n.npc === 'conduit' ? (close ? 7 : 3) : n.npc === 'attendant' ? .65 : 2;
  const i = ENV_OPTS.reduceMotion ? 0 : wrapIndex(t * speed + n.x * .02, 4);
  put(g, row[i + (close ? 4 : 0)], n.x, n.bottom, dx < 0 && n.npc !== 'conduit', 16, 40);
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
for (const id of Object.keys(people)) sheet(`npc-${id}`, { group: 'npc', file: import.meta.url, hook: 'npc', ...listSheet(() => frames[id], { idle: span(0, 3), near: span(4, 7) }, { anchor: { x: 16, y: 40, base: 'feet' } }) });
