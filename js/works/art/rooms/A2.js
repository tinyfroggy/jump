// Room A2, Sorting Floor (The Intake). Slice room. See BIBLE.md §6 A2.
// The Voice Sorter listens to everything that passes. Bodies with voices go to Line Two, bodies
// without to Line One (the drop to A6). The sorter's own tongue has been drawn out onto rollers.
import { room, pal, horn, bundle, pylons, causeway } from '../districts/intake.js';
import { box, line, poly, oval, stamp, dither, hash, at, time, still, ink } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
// Skin in cold daylight: grey, bloodless, a little violet in the shadows. Not the warm tissue ramp:
// the sorter has been indoors, listening, for a very long time.
const SK = ['#221d2d', '#43384a', '#6b5d68', '#978780', '#c2b5a2'];
const S = { o: ink, d: SK[1], b: SK[2], a: SK[3], w: SK[4], k: ink, e: '#d9d2b4', p: '#0a0b16', z: '#b7ad92', Z: '#6f6558', s: SK[0] };
const SHEET = [ink, '#77746f', '#a29d90', '#d0c9b2', SK[3]];
const APRON = ['#1a1d2c', '#262b3d', '#363d52', '#59637a'];

// The sorter's head, three-quarters to the left, listening; the jaw forced wide open (24 x 28, x2).
// A deep socket with one pale point, a cheek hollow, the mouth a tall dark hole between two broken rows.
const HEAD = [
  '.........oooooooo.......',
  '.......ooaaabbbbddoo....',
  '.....ooaawaabbbbbdddoo..',
  '....oaawaaaabbbbbbddddo.',
  '...oaawaaaaabbbbbbbdddo.',
  '...oawaaaaabbbbbbbbddddo',
  '..oawaaaaabbbbbbbbbbdddo',
  '..owaaaaddddddbbbbbbdddo',
  '..owaaddpppppdbbbbbbdddo',
  '.oaaaadpppeppdbbbbbbddo.',
  '.owaaaddpppddbbbbbbbddo.',
  '.oaaaaaaddddbbbbbbbbddo.',
  'owaaaaaabbbbbdbbbbbbddo.',
  'owwaaaaabbbbbdbbbbbddo..',
  '.oaaaaaaobbbbbdbbbssddo.',
  '..owaaaaddkbbbssssssddo.',
  '..oaakkkkkkkkkkkssddo...',
  '..okzpzZpzppZpkkbbddo...',
  '..okpppppppppppkbbddo...',
  '..okpppppppppppkbbddo...',
  '..okpppppppppppkbbddo...',
  '..okpppppppppppkbbddo...',
  '..okpzppZppzpZpkbbddo...',
  '..oakkkkkkkkkkkbbbddo...',
  '...oaabbbbbbbbbbbddo....',
  '....oabbbbbbbbbbddo.....',
  '.....oobbbbbbbddoo......',
  '.......oooooooo.........',
].map(r => r.padEnd(24, '.'));
const HX = 566, HY = 38; // head origin (world px); each stamp pixel is 2x2
export const EYE = { x: HX + 14, y: HY + 16 }; // the socket of the free eye (it flinches)

function inked(g, c, pts) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) poly(g, ink, pts.map((v, i) => v + (i % 2 ? dy : dx)));
  poly(g, c, pts);
}
// A starved limb: ink, shadow, body, a lit edge on the side facing the daylight (left/top).
function limb(g, x, y, u, v, r) {
  line(g, ink, x - 1, y - 1, u - 1, v - 1, r + 2);
  line(g, SK[1], x, y, u, v, r);
  line(g, SK[2], x, y, u, v, Math.max(1, r - 3));
  line(g, SK[3], x - 1, y, u - 1, v, 1);
}
function hand(g, x, y, flip) {
  // an open hand, palm up, the fingers half curled as if asking for something
  const s = flip ? -1 : 1;
  inked(g, SK[1], [x - 9 * s, y - 5, x + 8 * s, y - 6, x + 12 * s, y, x - 10 * s, y]);
  box(g, SK[2], Math.min(x - 8 * s, x + 6 * s), y - 5, 14, 3);
  box(g, SK[3], Math.min(x - 6 * s, x - 1 * s), y - 5, 6, 1);
  for (let j = 0; j < 4; j++) {
    const fx = x + s * (2 + j * 3), fy = y - 8 - (j === 1 || j === 2 ? 1 : 0);
    box(g, ink, fx - 1, fy - 1, 3, 5);
    box(g, SK[2], fx, fy, 1, 3);
    box(g, SK[4], fx, fy, 1, 1); // the nail
  }
  box(g, ink, x - 11 * s - (s > 0 ? 0 : 3), y - 7, 4, 4); // thumb
  box(g, SK[3], x - 10 * s - (s > 0 ? 0 : 1), y - 6, 2, 2);
}

// The ear trumpet: from the collar at the right ear, up and right, flaring toward the B5 hole.
function trumpet(g) {
  const p = t => {
    const a = [616, 70], c = [650, 72], b = [662, 40];
    return [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  };
  const R = t => 4 + Math.pow(t, 4) * 15, N = 160;
  for (let i = 0; i <= N; i++) { const t = i / N, [x, y] = p(t); oval(g, ink, Math.round(x), Math.round(y), Math.round(R(t)) + 1, Math.round(R(t)) + 1); }
  for (let i = 0; i <= N; i++) {
    const t = i / N, [x, y] = p(t), r = Math.round(R(t));
    oval(g, m1, Math.round(x), Math.round(y), r, r);
    oval(g, m2, Math.round(x - r * 0.3), Math.round(y - r * 0.3), Math.max(1, Math.round(r * 0.55)), Math.max(1, Math.round(r * 0.55)));
  }
  for (let i = 0; i <= N; i += 2) { const t = i / N, [x, y] = p(t), r = Math.round(R(t)); box(g, m3, Math.round(x - r * 0.7), Math.round(y - r * 0.7), 1, 1); }
  // the bell's mouth, tipped toward the hole above: an ellipse, rim lit on the near side
  poly(g, ink, [644, 32, 660, 22, 682, 24, 688, 34, 676, 46, 652, 46]);
  poly(g, '#0a0b16', [648, 33, 661, 25, 679, 27, 684, 34, 674, 43, 654, 43]);
  line(g, m3, 648, 34, 660, 26); line(g, m3, 648, 35, 654, 43);
  // riveted collars
  for (const t of [0.22, 0.5]) { const [x, y] = p(t), r = Math.round(R(t)) + 1; box(g, ink, Math.round(x) - 1, Math.round(y - r), 3, 2 * r + 1); box(g, m3, Math.round(x), Math.round(y - r + 1), 1, r); }
  // the ear collar, clamped over the right side of the head
  inked(g, m1, [608, 58, 624, 58, 626, 82, 608, 84]);
  box(g, m2, 610, 60, 5, 22); box(g, m3, 610, 60, 1, 22);
  for (let j = 0; j < 3; j++) { box(g, ink, 616, 63 + j * 7, 7, 2); box(g, m3, 617, 63 + j * 7, 1, 1); }
}

function sorter(g) {
  // the apron: a dark rubber bib from the chest to the lap, its straps over the shoulders
  inked(g, APRON[1], [556, 124, 640, 122, 650, 230, 548, 230]);
  poly(g, APRON[2], [560, 126, 600, 125, 596, 230, 552, 230]);
  box(g, APRON[3], 558, 127, 1, 100);
  // the rubber hangs in long creases from the straps; a dark wet run down the bib from the mouth
  for (const [x, y0] of [[570, 140], [584, 132], [612, 136], [628, 150], [640, 128]]) { box(g, APRON[0], x, y0, 2, 228 - y0); box(g, APRON[2], x + 2, y0 + 4, 1, 222 - y0); }
  for (let y = 126; y < 200; y++) { const w = 3 + Math.round(2 * Math.sin(y / 9)) + (y > 170 ? 1 : 0); box(g, '#2c1c2a', 594 - (w >> 1), y, w, 1); }
  box(g, '#2c1c2a', 592, 200, 4, 6); box(g, '#2c1c2a', 593, 206, 2, 5);
  box(g, ink, 548, 226, 102, 2); box(g, APRON[3], 552, 225, 40, 1);
  // shoulders sloping off a starved frame, the clavicles standing out, the bolted neck collar
  inked(g, SK[1], [540, 124, 556, 110, 580, 102, 610, 102, 634, 110, 650, 124, 646, 132, 544, 132]);
  poly(g, SK[2], [544, 124, 558, 112, 580, 104, 596, 104, 590, 130, 548, 130]);
  line(g, SK[3], 545, 123, 558, 112); line(g, SK[3], 559, 111, 580, 104);
  line(g, ink, 566, 114, 590, 120, 2); line(g, SK[3], 566, 113, 588, 118);
  line(g, ink, 600, 120, 626, 113, 2); line(g, SK[2], 602, 119, 624, 112);
  for (const x of [556, 634]) { box(g, ink, x - 2, 112, 6, 22); box(g, APRON[2], x - 1, 113, 4, 20); box(g, APRON[3], x - 1, 113, 1, 20); }
  // neck: two tendons, a hollow between them
  inked(g, SK[1], [578, 90, 604, 90, 606, 108, 576, 108]);
  box(g, SK[2], 580, 90, 6, 16); box(g, SK[3], 580, 90, 1, 14); box(g, SK[2], 594, 92, 5, 14); box(g, SK[0], 587, 94, 6, 12);
  box(g, ink, 572, 104, 40, 6); box(g, m2, 573, 105, 38, 3); box(g, m3, 573, 105, 38, 1);
  for (const x of [578, 592, 604]) { box(g, ink, x, 106, 2, 2); }
  // arms: long and starved; the left down to the base, the right out to the dais; palms up
  limb(g, 546, 124, 530, 170, 8);
  oval(g, ink, 530, 170, 6, 6); oval(g, SK[1], 530, 170, 5, 5); oval(g, SK[2], 529, 169, 3, 3); box(g, SK[3], 526, 166, 2, 2); // elbow
  limb(g, 530, 170, 552, 216, 6);
  limb(g, 644, 124, 666, 156, 8);
  oval(g, ink, 666, 156, 6, 6); oval(g, SK[1], 666, 156, 5, 5); oval(g, SK[2], 665, 155, 3, 3); box(g, SK[3], 662, 152, 2, 2);
  limb(g, 666, 156, 652, 186, 6);
  hand(g, 556, 222, false);
  hand(g, 650, 190, true);
  trumpet(g);
  // the head (x2)
  g.save(); g.translate(HX, HY); g.scale(2, 2); stamp(g, 0, 0, HEAD, S); g.restore();
  // the speculum: a screw frame forcing the jaw open, braced against the brow and the chin
  box(g, ink, 562, 66, 5, 34); box(g, m2, 563, 67, 3, 32); box(g, m3, 563, 67, 1, 32);
  box(g, ink, 560, 64, 16, 5); box(g, m2, 561, 65, 14, 3); box(g, m3, 561, 65, 14, 1);
  box(g, ink, 560, 96, 16, 5); box(g, m2, 561, 97, 14, 3);
  for (let y = 72; y < 94; y += 3) box(g, ink, 562, y, 5, 1);
  // the tongue, drawn out of the mouth over three rollers, the tip hanging past the last one
  const ty = 80;
  for (let x = 532; x < 572; x++) {
    const v = ty + (x < 540 ? Math.round((540 - x) * 0.6) : 0) + ((x - 532) % 13 === 0 ? 1 : 0);
    box(g, ink, x, v - 2, 1, 7);
    box(g, '#8c3a4c', x, v - 1, 1, 5);
    box(g, '#b4555e', x, v - 1, 1, 3);
    box(g, '#d98a7e', x, v - 1, 1, 1);
  }
  for (let j = 0; j < 8; j++) { box(g, ink, 529 - (j > 4 ? 1 : 0), 86 + j, 6, 1); box(g, '#9c4252', 530 - (j > 4 ? 1 : 0), 86 + j, 4, 1); }
  box(g, '#d98a7e', 531, 87, 1, 4);
  box(g, ink, 526, 84, 46, 1);
  for (const x of [540, 552, 564]) { box(g, ink, x - 4, ty + 3, 9, 8); box(g, m1, x - 3, ty + 4, 7, 6); box(g, m3, x - 3, ty + 4, 3, 1); box(g, ink, x, ty + 7, 1, 1); }
  box(g, ink, 532, ty + 10, 40, 3); box(g, m1, 533, ty + 11, 38, 1);
  box(g, ink, 548, ty + 12, 3, 22); box(g, m0, 549, ty + 12, 1, 22);
}

// Hall back wall: dark iron panels, a painted shift number worn off, Line Two's belt housing.
function hall(g) {
  const x0 = 522;
  box(g, '#171a2b', x0, 0, 440, 272);
  for (let x = x0; x < 960; x += 40) {
    const top = x % 80 ? 0 : 6;
    box(g, '#1f2337', x + 2, top, 36, 272);
    box(g, '#272c42', x + 2, top, 1, 272);
    for (let y = 30 + (x % 3) * 11; y < 272; y += 58) { box(g, '#131626', x + 2, y, 36, 2); box(g, '#272c42', x + 2, y + 2, 36, 1); }
  }
  // the torn edge of the exterior wall: sheet ends bent outward, a gap at each end
  for (let y = 0; y < 272; y += 3) { const w = Math.round(5 + 4 * Math.sin(y / 11) + hash(y, 7) * 5); box(g, '#11131f', x0 - w, y, w, 3); box(g, '#2a3045', x0 - w, y, 1, 2); }
  // painted shift number "2", chipped, and the stub of a "1" cut by the seam
  const paint = '#465063';
  const two = ['.####.', '#....#', '.....#', '....#.', '...#..', '..#...', '.#....', '######'];
  g.save();
  stamp(g, 774, 40, two, { '#': paint }, 5);
  for (let i = 0; i < 40; i++) { const x = 774 + Math.floor(hash(i, 1) * 30), y = 40 + Math.floor(hash(i, 2) * 40); box(g, '#1f2337', x, y, 2, 1); }
  g.restore();
  box(g, paint, 836, 40, 5, 40); box(g, paint, 831, 44, 5, 5);
  for (let i = 0; i < 9; i++) box(g, '#1f2337', 836 + Math.floor(hash(i, 5) * 4), 40 + Math.floor(hash(i, 6) * 40), 2, 1);
  // Line Two: from behind the dais, up to the right wall
  for (let x = 760; x < 884; x++) {
    const y = 186 - Math.round((x - 760) * 0.62);
    box(g, ink, x, y - 1, 1, 10);
    box(g, m1, x, y, 1, 6);
    box(g, m2, x, y, 1, 1);
    if (x % 31 === 0) { box(g, ink, x, y + 9, 2, 272 - y); box(g, m0, x, y + 9, 1, 272 - y); }
  }
  // chalk tallies on the housing: someone counted the voices
  for (let j = 0; j < 4; j++) box(g, '#8f9a9c', 812 + j * 3, 118 - j * 2, 1, 6);
  line(g, '#8f9a9c', 809, 122, 824, 114);
  // a tin cup hooked on the dais rail
  box(g, ink, 790, 182, 7, 9); box(g, m2, 791, 183, 5, 7); box(g, m3, 791, 183, 1, 7); box(g, ink, 797, 184, 2, 4);
}

// The four receiving horns in the ceiling pockets of the left cell, bells opening down to the floor.
function ceilingHorns(g) {
  const C = [ink, '#20263b', '#2f374f', '#46516a', '#8c979c'];
  for (const [cx, top, len, bell, dir] of [[138, 10, 86, 28, 1], [238, 6, 112, 40, 0], [346, 8, 96, 34, -1], [458, 10, 90, 30, 0]]) horn(g, cx, top, len, bell, dir, C);
}

// Two torn I-beams of the missing exterior wall, broken off at different heights.
function beams(g) {
  for (const [x, y1] of [[86, 176], [300, 150]]) {
    box(g, ink, x - 1, 96, 9, y1 - 96);
    box(g, '#232941', x, 96, 7, y1 - 96);
    box(g, '#3a435b', x, 96, 2, y1 - 96);
    box(g, ink, x - 4, 96, 15, 3);
    // a torn panel flap hanging from the beam, and the bent end of the beam itself
    poly(g, ink, [x + 7, 120, x + 30, 124, x + 27, 150, x + 7, 142]);
    poly(g, '#2c344b', [x + 8, 122, x + 28, 125, x + 26, 147, x + 8, 140]);
    box(g, '#46516a', x + 8, 122, 20, 1);
    poly(g, ink, [x - 1, y1, x + 8, y1, x + 12, y1 + 7, x + 3, y1 + 5]);
  }
}

function far(g, P) {
  // a colossal receiving horn far out in the gulf: the same horn at a third size
  horn(g, P.x(600), P.margin - 10, 150, 90, -1, [f1, f1, f2, f2, f3, f0]);
  pylons(g, P, { seed: 7, step: 70, foot: P.margin + 170, colors: [f1, f2, f3] });
  causeway(g, -20, P.w + 20, P.margin + 116, 16, [f1, f2, f3], 3, 37);
  causeway(g, -20, P.w + 20, P.margin + 142, 8, [f0, f1, f3], 8, 53);
}

function mid(g, P) {
  // the feed belt that carries arrivals past the horns
  const y = P.y(176);
  for (let x = 0; x < P.w; x++) {
    box(g, '#3d4c64', x, y, 1, 6);
    box(g, '#6b7f8c', x, y, 1, 1);
    if (x % 74 === 10) { box(g, '#34425a', x, y + 6, 4, 80); box(g, '#52647a', x, y + 6, 1, 80); }
  }
  // a weigh pan on a chain, its counter-arm broken
  const x = P.x(200);
  box(g, '#3d4c64', x, 0, 1, y - 52);
  box(g, '#3d4c64', x - 18, y - 52, 37, 2);
  line(g, '#3d4c64', x - 16, y - 50, x - 22, y - 30);
  line(g, '#3d4c64', x - 16, y - 50, x - 8, y - 30);
  box(g, '#3d4c64', x - 26, y - 30, 22, 3);
  box(g, '#6b7f8c', x - 25, y - 30, 14, 1);
}

// Live: arrivals ride the feed belt; the sorter's free eyelid flinches as each one passes.
function backLive(g, f, St) {
  const t = time(f), k = St.planes[1] ? St.planes[1].kx : 0.5;
  const edge = at(f.cam, 1, 522, 0).x; // the hall wall hides the belt beyond its torn edge
  if (edge <= 0) return;
  g.save(); g.beginPath(); g.rect(0, 0, edge, 270); g.clip();
  for (let i = 0; i < 5; i++) {
    const wx = ((i * 230 + t * 7) % 1150) - 60, p = at(f.cam, k, wx, 176);
    if (p.x > -30 && p.x < edge) bundle(g, p.x, p.y, 15 + (i % 3) * 3, i, SHEET);
  }
  g.restore();
}
function worldLive(g, f) {
  if (still(f)) return;
  const ph = ((f.t || 0) % 3.7) / 3.7;
  if (ph < 0.05) { box(g, SK[1], EYE.x, EYE.y, 12, 6); box(g, SK[2], EYE.x, EYE.y, 12, 2); box(g, ink, EYE.x, EYE.y + 4, 12, 1); }
}

export default room({
  far, mid,
  wall(g) { hall(g); beams(g); ceilingHorns(g); sorter(g); },
  live: { back: backLive, world: worldLive },
});
