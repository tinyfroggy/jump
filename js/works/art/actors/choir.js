// THE CHOIR (q, wk_choir; bulwark: 14x17, 6 HP, heavy; a frontal guard that blocks light hits,
// turns toward the player after 0.7 s, clangs, and is yanked round by the Hook, back exposed 1.2 s).
//
// Who: a chorister of the Registry, one of those who sang the names at every reading of the
// ledger. The task: read every entry aloud, without end, and keep the book. The body: the pipes of
// a small organ were set through his chest. His lungs feed them from behind, so his back has been
// opened: the ribs lift like a bellows over the bare lungs. He holds the pipes in front of him like
// a hymnal and walks behind them. The pipe mouths burn (the voice is the danger; the front is the
// guard). What remains: his cassock, worn through, and a page of the hymn still tucked under the
// pipe band. He keeps his eyes shut while he sings.
//
// Reading the guard: the pipes are the front; the open back is the way in (ice glints there when
// the Hook has turned him and the back is yours). States: stand (breathing), advance (4-step
// walk), turning (looks over his shoulder, then braces: the 0.7 s anticipation), clang (pipes
// driven back, mouths flash milk), yanked (staggered, pipes dragged down, mouths dark, back lit
// with ice), hurt (milk flash).
import { FOES, onInit } from '../actors.js';
import { P, paint, flashed, put, ink, fire, milk, ice } from './kit.js';

const W = 36, H = 32, G = 31, BX = 14; // BX: hitbox centre column in the plate

const FACE = [ // singing, eyes shut
  '.xxxxxx.',
  'xwwaaaax',
  'xaaaaapx',
  'xvvaavvx',
  'xaaaaapx',
  'xpavvapx',
  'xpvddvpx',
  '.xpvvpx.',
  '..xxxx..',
];
const FACE_LOOK = [ // turning: the eyes open and slide toward his back
  '.xxxxxx.',
  'xwwaaaax',
  'xaaaaapx',
  'xxwaxwax',
  'xaaaaapx',
  'xpaaaapx',
  'xpaxxapx',
  '.xpaapx.',
  '..xxxx..',
];
const FACE_SLACK = [ // yanked: the head lolls, mouth hanging
  '.xxxxxx.',
  'xwwaaaax',
  'xaxxaxxx',
  'xaaaaapx',
  'xpaaaapx',
  'xpavvapx',
  'xpvddvpx',
  '.xpddpx.',
  '..xxxx..',
];

// o: bob, step (walk phase 0..3, or -1 standing), face, pipe [dx, dy], lean (torso dx at the
// shoulder), mouths: 'fire'|'milk'|'dark', breath 0|1, open (ice on the back)
function choir(o) {
  return paint(W, H, b => {
    const y = o.bob || 0, ln = o.lean || 0, [pdx, pdy] = o.pipe || [0, 0];
    // legs under the cassock
    const st = o.step;
    const fa = st < 0 ? [10, 15] : [[9, 16], [11, 14], [15, 10], [13, 12]][st];
    b.line(fa[1], 25 + y, fa[1] + 1, G - 1, P.v, 2).rect(fa[1], G - 1, 3, 1, P.v);
    b.line(fa[0], 25 + y, fa[0] - 1, G - 1, P.r, 2).rect(fa[0] - 2, G - 1, 4, 1, P.r).set(fa[0] - 1, G - 2, P.p);
    // the cassock: a heavy skirt from the hips, hem worn into tongues
    b.poly([8 + ln / 2, 18 + y, 19 + ln / 2, 18 + y, 21, 27 + y, 6, 27 + y], P.n);
    b.line(9 + ln / 2, 19 + y, 7, 26 + y, P.o, 1);
    b.line(13, 20 + y, 12, 26 + y, P.d, 1).line(17, 20 + y, 18, 26 + y, P.d, 1);
    b.set(7, 27 + y, P.n).set(10, 28 + y, P.n).set(16, 28 + y, P.n).set(20, 27 + y, P.n);
    // the hunched back, opened: lungs bare under lifted ribs
    const sx = 13 + ln, sy = 9 + y;
    b.poly([7 + ln / 2, 19 + y, sx - 6, sy + 2, sx + 1, sy - 1, sx + 6, sy + 3, 20 + ln / 2, 19 + y], P.n);
    const lr = o.breath ? 3 : 2.5;
    b.oval(sx - 4, sy + 7, lr, lr + 1.5, P.u);
    b.oval(sx - 3.5, sy + 6, lr - 1.5, lr - 0.5, P.r, true);
    b.set(sx - 5, sy + 5, P.p);
    for (let i = 0; i < 3; i++) b.line(sx - 8 + i, sy + 3 + i * 3, sx - 1, sy + 1 + i * 3 + (o.breath ? 0 : 1), P.a, 1).set(sx - 8 + i, sy + 3 + i * 3, P.w);
    if (o.open) b.set(sx - 4, sy + 5, ice).set(sx - 6, sy + 7, ice).set(sx - 3, sy + 8, ice).set(sx - 5, sy + 10, ice);
    // the pipes, through the chest, held in front like a hymnal
    const px = 19 + pdx, py = pdy + y, tops = [3, 0, 2, 6], mouthY = 18 + py;
    b.line(sx + 3, sy + 5, px, mouthY + 4, P.u, 2); // the feed: flesh tubes from the chest into the pipe feet
    for (let i = 0; i < 4; i++) {
      const x = px + i * 3, top = tops[i] + py;
      b.rect(x, top, 2, 24 + py - top, P.c).rect(x, top, 1, 24 + py - top, P.l).set(x, top, P.b).set(x + 1, top, P.b);
      b.rect(x, 24 + py, 2, 2, P.b).set(x + 1, 25 + py, P.s);
      b.set(x, top + 1, P.k).set(x + 1, top + 1, P.k); // the open top
      // the mouth: a notch with the voice burning in it
      const m = o.mouths === 'milk' ? milk : o.mouths === 'dark' ? P.k : fire;
      const my = mouthY + (i & 1);
      b.rect(x, my - 1, 2, 1, P.s).rect(x, my, 2, 2, m).set(x + 1, my + 1, o.mouths === 'fire' ? P.h : m).rect(x, my + 2, 2, 1, P.l);
    }
    // the bands and the hymn page under the upper band
    b.rect(px - 1, 11 + py, 12, 1, P.k).rect(px - 1, 22 + py, 12, 1, P.k);
    b.rect(px + 4, 9 + py, 3, 4, P.q).set(px + 6, 12 + py, P.e).set(px + 4, 10 + py, P.e);
    // the near arm round the pipes, fingers keeping time on the second pipe
    b.line(sx + 2, sy + 2, sx + 3, sy + 9, P.n, 3);
    b.line(sx + 3, sy + 9, px + 3, 14 + py, P.a, 2).set(px + 4, 13 + py, P.w).set(px + 5, 14 + py, P.a).set(px + 6, 14 + py, P.p);
    // the head above the pipes
    b.stamp(sx - 1 + (o.mode === 'yank' ? -2 : 0), sy - 9 + (o.mode === 'yank' ? 2 : 0), o.face || FACE);
    b.outline(ink);
    b.underside(ink);
  });
}

let F = null;
onInit(() => {
  const S = (o) => choir(o);
  const stand = [S({ step: -1, breath: 0, mouths: 'fire' }), S({ step: -1, breath: 1, bob: 0, pipe: [0, -1], mouths: 'fire' })];
  const walk = [0, 1, 2, 3].map(st => S({ step: st, bob: st & 1, breath: st >> 1, mouths: 'fire' }));
  const look = S({ step: -1, breath: 1, face: FACE_LOOK, mouths: 'fire' });
  const brace = S({ step: 0, lean: -1, pipe: [-1, -1], face: FACE_LOOK, mouths: 'fire', breath: 1 });
  const clang = S({ step: -1, lean: -2, pipe: [-2, 0], mouths: 'milk', breath: 1 });
  const yank = [S({ step: 2, lean: 3, pipe: [2, 4], face: FACE_SLACK, mouths: 'dark', breath: 1, open: true, mode: 'yank', bob: 1 }),
    S({ step: 3, lean: 2, pipe: [2, 3], face: FACE_SLACK, mouths: 'dark', breath: 0, open: true, mode: 'yank', bob: 1 })];
  F = {
    stand: stand.map(b => b.canvas()), walk: walk.map(b => b.canvas()), look: look.canvas(), brace: brace.canvas(),
    clang: clang.canvas(), yank: yank.map(b => b.canvas()), hurt: flashed(clang).canvas(),
  };
});

const TURN = 0.7; // FOES.bulwark.turnDelay (js/chapter/enemies.js)

FOES.wk_choir = (g, e) => {
  if (!F) return false;
  const flip = e.dir < 0, x = e.x + e.w / 2, y = e.y + e.h;
  let img;
  if (e.hurtT > 0) img = F.hurt;
  else if (e.turnT < 0) img = F.yank[Math.floor(e.animT * 3) % 2]; // yanked round: back exposed
  else if (e.clangT > 0) img = F.clang;
  else if (e.turnT > TURN * 0.55) img = F.brace;
  else if (e.turnT > 0.08) img = F.look;
  else if (Math.abs(e.vx) > 2) img = F.walk[Math.floor(e.animT * 6) % 4];
  else img = F.stand[Math.floor(e.animT * 1.6) % 2];
  put(g, img, x, y, flip, BX, H);
  return true;
};
