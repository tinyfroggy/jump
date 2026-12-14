// The bell is carried in a cradle of spine. Its cracked lip opens like a second mouth.
import { FOES } from '../actors.js';
import { paint, P, put, cord, box } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';

const ink = '#140f23',
  fur = '#292135',
  slate = '#47415a',
  ash = '#82768b';
const rust = '#633039',
  bronze = '#ad633a',
  gilt = '#ebac52',
  light = '#ffdf89';
const bone = '#e4c194',
  shadow = '#936054',
  scar = '#a72a39',
  silk = '#e64a42';
const swing = [0, 2, 3, 2, 0, -2, -3, -2];

function bell(b, x, y, hot, tilt) {
  // Tilt the crown while keeping the rim seated in the saddle.
  const u = x + tilt;
  b.oval(u, y - 18, 3, 4, bronze).oval(u, y - 18, 2, 3, ink);
  b.line(u - 2, y - 20, u, y - 22, light);
  b.poly(
    [x - 10, y, x - 7, y - 5, u - 6, y - 13, u - 3, y - 17, u + 3, y - 17, u + 6, y - 13, x + 7, y - 5, x + 11, y],
    rust
  );
  b.poly([x - 8, y - 2, u - 5, y - 13, u - 3, y - 16, u + 2, y - 16, x + 4, y - 3], bronze);
  b.line(u - 3, y - 14, x - 5, y - 4, gilt, 2).line(u - 3, y - 13, x - 4, y - 9, light);
  b.line(u + 4, y - 13, x + 6, y - 5, bronze);
  for (const h of [13, 5]) {
    const c = h === 13 ? u : x,
      r = h === 13 ? 5 : 7;
    b.rect(c - r, y - h, 2 * r + 1, 2, rust)
      .line(c - r, y - h, c + r, y - h, gilt)
      .rect(c - r + 1, y - h, 3, 1, light);
  }
  for (const d of [-1, 1]) {
    const a = x + d * 5;
    b.oval(a, y - 8, 2, 3, rust)
      .oval(a, y - 8, 1, 2, '#265351')
      .set(a, y - 9, '#9abfa0');
    b.set(a - 1, y - 10, light).set(a + 1, y - 7, gilt);
  }
  b.oval(x, y - 1, 11, 3, ink)
    .oval(x, y - 2, 11, 2, bronze)
    .line(x - 9, y - 3, x + 5, y - 3, gilt);
  b.oval(x, y, 10, 2, ink).oval(x, y, 8, 1, hot ? P.f : scar);
  b.line(x, y, x - tilt, y + 4, ink, 3)
    .oval(x - tilt, y + 4, 2, 2, hot ? P.g : bronze)
    .set(x - tilt - 1, y + 3, light);
  b.line(u + 2, y - 16, u, y - 10, ink, 2)
    .line(u, y - 10, x + 3, y - 8, ink, 2)
    .line(x + 3, y - 8, x, y - 1, ink, 2);
  b.line(u + 1, y - 14, u, y - 10, hot ? P.g : scar).line(u, y - 10, x + 3, y - 8, hot ? P.m : silk);
  b.line(x + 3, y - 8, x, y - 1, hot ? P.f : scar);
}

function leg(b, x, y, hind, far, phase, stride, lift) {
  const dx = Math.round(swing[phase] * stride);
  const foot = x + dx + (hind ? -4 : 2),
    ground = 62 - Math.round(lift * Math.max(0, swing[(phase + 2) % 8]));
  const knee = x + (hind ? 5 : -2) + Math.round(dx / 2),
    hock = hind ? foot - 3 : foot - 1;
  const joint = Math.min(y + 7, ground - 4);
  const thigh = far ? fur : slate,
    shin = far ? rust : shadow;
  b.line(x, y, knee, joint, ink, 7)
    .line(knee, joint, hock, ground - 4, ink, 4)
    .line(hock, ground - 4, foot, ground, ink, 3);
  b.line(x, y, knee, joint, thigh, 5)
    .line(knee, joint, hock, ground - 4, shin, 2)
    .line(hock, ground - 4, foot, ground, shin);
  b.rect(foot - 1, ground - 2, 5, 3, thigh).line(foot + 1, ground - 2, foot + 4, ground, shin);
  if (!far) {
    b.line(x + 1, y, knee + 1, joint - 1, ash).line(knee, joint, hock, ground - 4, bone);
    b.rect(hock - 1, ground - 4, 4, 2, bronze).set(hock, ground - 4, light);
    for (let i = 0; i < 3; i++) b.set(foot + i * 2, ground, bone);
  }
}

function skull(b, x, y, gape, hot) {
  const tooth = hot ? P.m : bone;
  // The paired branches grow back over the ears.
  for (const d of [-3, 1]) {
    const a = x + d;
    b.line(a, y - 3, a - 6, y - 12, ink, 3).line(a - 6, y - 12, a - 7, y - 17, shadow, 2);
    b.line(a - 6, y - 12, a - 11, y - 15, shadow, 2).line(a - 10, y - 14, a - 13, y - 20, bone);
    b.line(a, y - 3, a - 6, y - 12, bronze, 2).line(a - 2, y - 7, a - 6, y - 12, gilt);
    b.line(a - 6, y - 12, a - 6, y - 18, bone).line(a - 3, y - 9, a - 2, y - 14, light);
  }
  b.poly([x - 7, y - 1, x - 12, y - 10, x - 3, y - 6, x + 3, y - 4, x + 10, y + 1, x + 9, y + 5, x - 3, y + 7], fur);
  b.line(x - 10, y - 8, x - 5, y - 4, scar, 2);
  const jaw = y + 5 + gape;
  b.poly([x - 5, y + 2, x + 9, y + 3, x + 7, jaw, x - 2, jaw + 1], ink);
  b.line(x - 3, y + 5, x + 6, jaw, silk, 2).line(x - 4, y + 5, x + 6, jaw + 1, shadow, 2);
  b.line(x - 2, y + 6, x + 6, jaw + 1, bone).line(x + 6, jaw + 1, x + 8, jaw - 1, tooth);
  for (let j = 0; j < 4; j++) b.line(x + j * 2, y + 3, x + j * 2, y + 4 + (j % 2), tooth);
  b.poly(
    [x - 7, y - 4, x - 3, y - 7, x + 3, y - 5, x + 6, y, x + 11, y + 1, x + 10, y + 4, x + 1, y + 3, x - 3, y + 5],
    shadow
  );
  b.poly(
    [x - 6, y - 4, x - 2, y - 6, x + 3, y - 5, x + 6, y, x + 11, y + 1, x + 10, y + 3, x + 2, y + 2, x - 4, y + 4],
    bone
  );
  b.line(x - 3, y - 6, x + 2, y - 5, P.m).line(x + 4, y - 2, x + 9, y + 1, P.w);
  b.oval(x, y, 4, 3, ink).line(x - 3, y - 2, x + 2, y, P.v);
  b.line(x - 2, y - 1, x + 2, y, hot ? P.g : P.f).set(x + 1, y, P.m);
  b.rect(x + 9, y + 1, 3, 2, ink)
    .set(x + 6, y + 1, shadow)
    .line(x + 3, y + 3, x + 3, y + 7, tooth);
  b.line(x - 5, y - 3, x - 4, y + 2, bronze).set(x - 5, y - 3, light);
  if (hot) b.line(x - 2, y - 1, x - 12, y - 3, P.f).line(x + 1, y, x - 4, y - 1, P.m);
}

function houndFrame(state, i) {
  const ready = state === 'crouch',
    run = state === 'rush',
    tired = state === 'recover';
  const stride = run ? 4.5 : state === 'stalk' ? 1.5 : 0;
  const lift = run ? 2 : stride ? 1 : 0;
  const breath = Math.round(swing[i] / 3);
  const y = (ready ? 50 : tired ? 52 : run ? 45 : 43) + (stride ? Math.abs(swing[i]) - 2 : breath);
  const hip = ready ? 43 : run ? y - 3 : y + 1,
    neck = ready ? 50 : tired ? 54 : run ? y + 2 : y - 4;
  return paint(88, 64, (b) => {
    // Segmented tail, with strips of the procession cloth caught on the tip.
    let px = 32,
      py = hip;
    for (let j = 1; j <= 14; j++) {
      const tx = 32 - 2 * j,
        ty = Math.round(
          hip - Math.sin(j * 0.33) * 5 - j * (tired ? 0.1 : run ? 0.8 : 1.5) + swing[(i + Math.floor(j / 3)) % 8]
        );
      b.line(px, py, tx, ty, ink, 4)
        .line(px, py, tx, ty, j % 2 ? shadow : bone, 2)
        .set(tx, ty - 1, light);
      px = tx;
      py = ty;
    }
    b.line(px, py, px + 5, py + 7, scar, 3).line(px + 4, py + 6, px, py + 11, silk);
    leg(b, 36, hip, true, true, (i + 4) % 8, stride, lift);
    leg(b, 51, neck + 3, false, true, i, stride, lift);
    b.line(32, hip, 54, neck, fur, 12).oval(32, hip, 8, 7, slate).oval(52, neck, 9, 9, fur);
    b.line(32, hip - 6, 54, neck - 7, ash, 2);
    b.oval(44, y, 10, 7, ink).oval(45, y, 8, 5, scar);
    for (let j = 0; j < 5; j++) {
      const x = 36 + j * 3,
        h = y + Math.round(Math.sin(j * 0.7) * 3);
      b.line(x, y - 5, x + 2, h, shadow, 2).line(x + 2, h, x + 1, h + 4, shadow, 2);
      b.line(x, y - 5, x + 2, h, bone).line(x + 2, h, x + 1, h + 3, bone);
    }
    leg(b, run ? 27 : 30, hip, true, false, i, stride, lift);
    leg(b, run ? 59 : 55, neck + 4, false, false, (i + 4) % 8, stride, lift);
    if (run) b.line(54, neck, 64, neck, fur, 9);
    for (let j = 0; j < 5; j++) {
      const x = 54 + j * 2,
        h = neck - 10 + j;
      b.poly([x, h, x + 5, h + 7, x - 5, h + 14, x - 1, h + 8, x - 7, h + 11], j % 2 ? slate : fur);
      b.line(x, h, x - 4, h + 7, ash);
    }
    for (let j = 0; j < 3; j++) {
      const end = 10 + j * 5,
        h = y - 9 + j * 4 + swing[(i + j) % 8];
      b.poly(
        [49, neck - 7, 30, y - 6 + j * 3, end, h, end + 6, h - 1, end - 3, h - 5, 33, y - 12 + j * 3],
        j === 1 ? scar : P.t
      );
      b.line(end - 3, h - 5, 31, y - 12 + j * 3, silk);
    }
    b.line(24, hip - 3, 30, y - 10, bronze, 3).line(27, hip - 4, 36, y - 11, gilt);
    b.line(50, y - 10, 54, neck + 6, bronze, 3).line(49, y - 10, 53, neck + 6, gilt);
    bell(b, 34, y - 10, ready || run, run ? -4 : ready ? 3 : breath);
    for (let j = 0; j <= 10; j++) {
      const h = Math.round(y - 9 + ((neck - y) * j) / 10 + 4 * Math.sin((j * Math.PI) / 10));
      b.oval(44 + j, h, 1, 1, ink).set(44 + j, h, j % 2 ? gilt : bronze);
    }
    skull(b, run ? 66 : 61, neck, run ? 6 : ready ? 3 : tired ? 1 : 0, ready || run);
  })
    .outline(ink)
    .canvas();
}

const frames = new Map();
export function houndSprite(state, i) {
  const key = state + i;
  if (!frames.has(key)) frames.set(key, houndFrame(state, i));
  return frames.get(key);
}

FOES.wk_hound = (g, e) => {
  const state = e.stunT > 0 || e.grabbed ? 'recover' : e.state;
  const fps = state === 'rush' ? 20 : state === 'watch' ? 6 : 12;
  const i = ENV_OPTS.reduceMotion ? 0 : Math.floor(e.animT * fps) % 8;
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h);
  if (state === 'rush' && !ENV_OPTS.reduceMotion) {
    for (let j = 0; j < 5; j++) {
      const u = (j * 7 + i * 4) % 26;
      const px = x - e.dir * (16 + u),
        py = y - 2 - Math.round((u * (j + 1)) / 10);
      cord(g, j % 2 ? P.f : gilt, px, py, px + e.dir * (6 - j), py + 1);
    }
  }
  put(g, houndSprite(state, i), x, y, e.dir < 0);
  if (state === 'crouch') {
    const r = ENV_OPTS.reduceMotion ? 12 : Math.round(19 - 9 * Math.min(1, e.t / 0.55));
    const cx = x - 10 * e.dir;
    const h = y - 45;
    for (const d of [-1, 1]) {
      cord(g, ink, cx + d * 5, h, cx + d * 10, h - 5, 2);
      cord(g, P.g, cx + d * 5, h, cx + d * 10, h - 5);
    }
    cord(g, P.f, cx, h - 1, cx, h - 8, 2);
    cord(g, P.m, cx, h - 2, cx, h - 6);
    for (const d of [-1, 1]) {
      cord(g, P.f, cx + d * r, y - 38, cx + d * (r + 3), y - 34, 2);
      cord(g, P.g, cx + d * (r + 3), y - 34, cx + d * (r + 3), y - 29);
      box(g, P.m, cx + d * r, y - 38);
    }
  }
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) {
      cord(g, P.m, x + d * 3, y - 14, x + d * 9, y - 18);
      cord(g, P.m, x + d * 3, y - 10, x + d * 9, y - 6);
    }
  }
  return true;
};

FOES.wk_hound.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.45) return true;
  const k = deadT / 0.45,
    x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h);
  g.save();
  g.globalAlpha *= 1 - k * k;
  const img = houndSprite('recover', 0);
  const drop = ENV_OPTS.reduceMotion ? 0 : Math.round(32 * k * k);
  g.beginPath();
  g.rect(x - 45, y - 64, 90, 64);
  g.clip();
  put(g, img, x, y + drop, e.dir < 0);
  g.restore();
  return true;
};
