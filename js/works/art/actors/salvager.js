// THE SALVAGER (c, wk_salvager; crawler: 12x9, 2 HP, ground patrol, contact).
//
// Who: a floor sorter on the Intake line, the one who pulled reusable parts out of what came down
// the chute. The task: strip every body that arrives. The body: on all fours for good, the lower
// back carries a riveted hod that grew into it and is never emptied (a hand stands up out of it);
// the right forearm became a pry bar that rises and comes down with every step, its hook the only
// hot part (fire); the face hangs below the shoulders, a lamp strapped across it, mouth open a
// hand's width off the floor. What remains: the left hand is a fist that never opens. It still
// holds a shift tag (one paper pixel) and the Salvager walks on those knuckles rather than let go.
//
// States: crawl (4 frames: the bar rises, strikes, pries, draws back; fist and knees trade), hurt
// (milk flash of the recoil, then the recoil itself: face thrown up, bar flung back), stun (bar
// dropped, face on the floor, hod slumped forward), knocked (airborne: limbs out, fist still shut).
import { FOES, onInit } from '../actors.js';
import { P, paint, flashed, put, fire, ink } from './kit.js';

const W = 32, H = 22, G = 21; // plate, ground row

const FACE = [
  '.xxxxxx.',
  'xwwaaaax',
  'xaaaaapx',
  'xssssssx',
  'xaxlaxlx',
  'xpaaaapx',
  'xpxxxxpx',
  'xvxwwxvx',
  '.xxxxxx.',
];
const FACE_SHUT = [
  '.xxxxxx.',
  'xwwaaaax',
  'xaaaaapx',
  'xssssssx',
  'xaxxaxxx',
  'xpaaaapx',
  'xpavvapx',
  'xvxxxxvx',
  '.xxxxxx.',
];

// o: bob (body drop), bar: [elbow, tip] of the pry arm, fist: knuckles, kn/kf: near/far knee x,
// face: face drop, tilt: hod tilt, mode: 'crawl'|'recoil'|'stun'|'air'
function salvager(o) {
  return paint(W, H, b => {
    const y = (o.bob || 0) + 3, air = o.mode === 'air', g = air ? G - 3 : G;
    // far leg and far arm (the fist), in shadow
    leg(b, 6, 9 + y, o.kf, g, P.v, P.r, air);
    const [fx, fy] = o.fist;
    b.line(21, 8 + y, fx, fy - 3, P.v, 3);
    b.rect(fx - 1, fy - 2, 4, 3, P.r).set(fx + 2, fy - 2, P.p).set(fx, fy - 3, P.q);
    // the hod on the lower back, tilted, a hand standing out of it
    const t = o.tilt || 0, hx = 3, hy = y + 2 + (o.mode === 'stun' ? 1 : 0);
    const mx = hx + 1, my = hy - 5 + Math.round(t / 2);
    hand(b, mx, my);
    b.poly([hx, hy + t, hx + 9, hy - t, hx + 9, hy + 6, hx + 1, hy + 6 + t], P.b);
    b.line(hx, hy + t, hx + 9, hy - t, P.l, 1);
    b.line(hx + 1, hy + 1 + t, hx + 8, hy + 1 - t, P.c, 1);
    b.line(hx + 1, hy + 4, hx + 8, hy + 4, P.s, 1);
    b.set(hx + 2, hy + 3 + t, P.l).set(hx + 7, hy + 3, P.l);
    // torso: low and long, arched at the middle, ribs showing on the flank
    b.line(5, 8 + y, 12, 6 + y, P.r, 4);
    b.line(12, 6 + y, 21, 7 + y, P.r, 4);
    b.line(5, 7 + y, 12, 5 + y, P.a, 2);
    b.line(12, 5 + y, 21, 6 + y, P.a, 2);
    b.line(6, 6 + y, 12, 4 + y, P.p, 1);
    b.line(12, 4 + y, 20, 5 + y, P.p, 1);
    for (let i = 0; i < 3; i++) b.set(12 + i * 3, 5 + y - (i === 0 ? 1 : 0), P.w);
    for (let i = 0; i < 3; i++) b.line(14 + i * 2, 7 + y, 13 + i * 2, 9 + y, P.v, 1);
    // straps from the hod sunk into the back
    b.line(hx + 8, hy + 3, 13, 5 + y, P.k, 1);
    // near leg
    leg(b, 7, 10 + y, o.kn, g, P.r, P.a, air);
    // face, hanging under the shoulders
    const fy0 = 7 + y + (o.face || 0);
    b.stamp(20, fy0, o.mode === 'stun' ? FACE_SHUT : FACE);
    if (o.mode === 'recoil') b.rect(22, fy0 + 6, 4, 1, ink).set(23, fy0 + 7, P.w);
    // the pry arm: shoulder -> raised elbow -> bar -> hook
    const [ex, ey] = o.bar[0], [kx, ky] = o.bar[1];
    b.line(19, 6 + y, ex, ey + 2, P.a, 3);
    b.set(ex, ey - 1, P.w);
    b.line(ex, ey, kx, ky, P.c, 2);
    b.line(ex, ey, kx, ky, P.l, 1);
    const d = Math.sign(ky - ey) || 1;
    b.set(kx + 1, ky, P.c).set(kx + 1, ky + d, fire).set(kx, ky + d, fire).set(kx - 1, ky + d, ink);
    b.outline(ink);
    b.underside(ink);
  });
}

function hand(b, x, y) {
  // an open hand standing out of the hod, fingers apart, the wrist sunk in
  b.stamp(x, y, [
    '.w.w.w',
    '.a.a.a',
    'wa.a.a',
    '.aaaaa',
    '..aapa',
    '..aap.',
    '...p..',
  ]);
}

function leg(b, x, y, knee, g, dark, light, air) {
  if (air) {
    b.line(x, y, knee, y + 4, dark, 3);
    b.line(knee, y + 4, knee - 6, y + 2, dark, 2);
    b.set(knee, y + 4, light);
    return;
  }
  b.line(x, y, knee, g - 2, dark, 3);
  b.set(knee + 1, g - 2, light);
  b.line(knee, g - 1, knee - 8, g - 1, dark, 2);
  b.set(knee - 8, g - 2, light); // toes turned up
}

// crawl cycle (8 fps): the bar rises, strikes, pries, draws back; fist and knees trade.
const CRAWL = [
  { bob: 0, bar: [[23, 3], [28, 7]], fist: [20, 21], kn: 13, kf: 9, tilt: 0 },
  { bob: 0, bar: [[24, 5], [30, 13]], fist: [21, 20], kn: 12, kf: 11, tilt: 1 },
  { bob: 1, bar: [[24, 8], [30, 19]], fist: [23, 20], kn: 10, kf: 13, tilt: 1 },
  { bob: 1, bar: [[23, 6], [28, 15]], fist: [23, 21], kn: 11, kf: 12, tilt: 0 },
];
let F = null;
onInit(() => {
  const recoil = salvager({ bob: -1, bar: [[19, 2], [14, 1]], fist: [22, 21], kn: 12, kf: 10, face: -2, tilt: 1, mode: 'recoil' });
  const stun = salvager({ bob: 2, bar: [[24, 11], [29, 20]], fist: [22, 21], kn: 12, kf: 10, face: 1, tilt: 2, mode: 'stun' });
  const air = salvager({ bob: -2, bar: [[24, 2], [29, 5]], fist: [24, 17], kn: 12, kf: 8, tilt: -1, mode: 'air' });
  F = {
    crawl: CRAWL.map(o => salvager(o).canvas()),
    hurt: flashed(recoil).canvas(),
    recoil: recoil.canvas(),
    stun: stun.canvas(),
    air: air.canvas(),
  };
});

FOES.wk_salvager = (g, e, world, t) => {
  if (!F) return false;
  const flip = e.dir < 0, x = e.x + e.w / 2, y = e.y + e.h;
  let img;
  if (e.hurtT > 0) img = e.hurtT > 0.1 ? F.hurt : F.recoil;
  else if (!e.grounded && e.vy < -20) img = F.air;
  else if (e.stunT > 0) img = F.stun;
  else if (Math.abs(e.vx) < 4) img = F.crawl[0]; // turning at a ledge: bar raised
  else img = F.crawl[Math.floor(e.animT * 8) % 4];
  put(g, img, x + (flip ? 2 : -2), y, flip);
  return true;
};
