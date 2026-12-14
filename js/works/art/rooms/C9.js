import { room } from '../astra/world.js';
import { officeMotion } from '../astra/registry789.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#090d1a';
const dusk = ['#0f1628', '#172537', '#233748', '#39505c'];
const leaf = ['#162235', '#283d4a', '#3c565c', '#69837b'];
const seal = ['#241b32', '#4c2b42', '#7a3f54', '#b0646c'];
const brass = '#c48f56', gold = '#edd28e';

// Vaulted midnight archive-dome sky behind the Clerk's Office.
function officeSky({ box, oval, line }, w, h) {
  box(dusk[0], 0, 0, w, h);
  for (let x = 58; x < w; x += 14) {
    for (let y = 0; y < h; y += 55) {
      const top = y + ((x * 7 + y) % 11);
      box(dusk[1], x, top, 10, y + 51 - top);
      box(dusk[2], x + 2, top + 6, 6, 3);
      if ((x + y) % 28 === 0) box('#4c2b42', x + 3, top + 14, 4, 2);
    }
  }
  for (let i = 0; i < 4; i++) {
    oval(dusk[(i % 2) + 1], 264, h / 2, 108 - i * 20, 206 - i * 32);
  }
  line('#1e3242', 1, 80, 120, 264, 56, 448, 120);
}

// One inked parchment roll keeps the original; the other tears off jaggedly halfway through an entry.
function roll({ shape, line, oval, box, wheel, tendon }, d) {
  const x = 264 + d * 119;
  const end = d < 0 ? 480 : 367;
  const drift = (y) => Math.round(10 * Math.sin((y - 120) / 43) + (y - 120) / 24);
  const edge = (y) => x + d * drift(y);
  for (let y = 113; y < end; y++) {
    const a = edge(y) - 30;
    box(ink, a - 3, y, 67, 1);
    box(y < 152 || y > 313 ? leaf[1] : leaf[2], a, y, 60, 1);
    box(leaf[0], a + 7, y, 1, 1);
    box(leaf[3], a + 2, y, 1, 1);
    if (y % 8 < 3) box(leaf[0], a + 2, y, 3, 1);
  }
  if (d > 0) {
    const a = edge(end) - 30;
    for (let i = 0; i < 60; i++) {
      const length = 25 - Math.floor(i / 4) + Math.round(4 * Math.cos(i * 0.3)) + ((i * 7) % 5);
      box(leaf[1], a + i, end, 1, length);
    }
    line(leaf[0], 1, a + 7, end, a + 7, end + 20);
    line(leaf[3], 1, a + 2, end, a + 2, end + 27, a - 1, end + 37);
    shape(leaf[2], a + 39, 384, a + 47, 368, a + 53, 375);
  }
  for (let i = 0; i < 6; i++) {
    const y = 159 + i * 55;
    if (y >= end) break;
    const a = edge(y);
    oval(ink, a + 15, y + 4, 8, 9);
    oval(seal[1], a + 15, y + 4, 7, 8);
    oval(seal[2], a + 14, y + 3, 5, 6);
    line(seal[3], 1, a + 11, y + 5, a + 14, y, a + 16, y + 3, a + 15, y + 6);
    for (let j = 0; j < 7; j++) {
      const b = y + j * 6;
      if (b >= end) break;
      const left = edge(b) - 17;
      const width = j < 3 ? 13 + ((i + j) % 7) : 20 + ((j * 7 + i * 11) % 20);
      for (let k = 0; k < width; k += 7) {
        const n = (j * 11 + k + i) % 5;
        if (n === 0 && k > 0) continue;
        if (n === 3) box(leaf[0], left + k + 1, b - 3, 1, 5);
        line(leaf[0], 1, left + k, b, left + k + 2, b - (n % 3), left + k + 3 + n, b);
      }
    }
  }
  tendon(dusk, x - 35, 119, 16, x + 35, 119, 16);
  for (const s of [-1, 1]) {
    wheel(leaf, x + s * 35, 119, 14);
    oval(brass, x + s * 35, 119, 4);
  }
  // Sculpted pale mechanical-flesh clerk hand pinning the parchment scrolls in register!
  tendon(seal, x + d * 120, 165, 24, x + d * 67, 189, 16, x + d * 43, 220, 15);
  wheel(dusk, x + d * 66, 189, 15);
  oval(brass, x + d * 66, 189, 5);
  for (let i = 0; i < 3; i++) {
    const y = 209 + i * 11;
    const tip = x + d * (16 + i * 3);
    tendon(seal, x + d * 48, y + 3, 7, x + d * 32, y - 2, 6, tip, y + 2, 5);
    line(ink, 1, x + d * 34, y - 3, x + d * 32, y + 4);
    line(seal[3], 2, tip, y + 1, tip + d * 5, y);
    box('#e2c8c4', tip - (d > 0 ? 2 : 1), y, 3, 2);
  }
}

export default room(
  (p) => {
    const { line, oval, tendon, wheel, post, box } = p;

    // 1. Flanking fluted archive piers, vaulted scroll-feed struts & twin hanging ledger scrolls.
    for (const d of [-1, 1]) {
      post(dusk, 254 + d * 173, 0, 21, 490);
      for (let i = 0; i < 6; i++) {
        const x = 264 + d * (76 + i * 22);
        tendon(dusk, 264 + d * 33, 150, 9, x, 52 + i * 35, 13, x + d * 56, i * 24, 8);
        line(dusk[2], 2, x, 52 + i * 35, x - d * 14, 155 + i * 37, x, 491);
      }
      tendon(dusk, 264 + d * 39, 114, 10, 264 + d * 93, 64, 14, 264 + d * 98, 0, 12);
      for (let j = 0; j < 5; j++) {
        const x = 264 + d * (74 + j * 11);
        tendon(dusk, x, 493, 10, x + d * 19, 445, 9, x + d * 77, 404 - j * 13, 6);
      }
      roll(p, d);
    }

    // 2. COLOSSAL SKELETON REGISTRY CLOCK FACE (264, 144) with gilded hour indices & exposed escapement gears!
    wheel(dusk, 264, 144, 76);
    oval(ink, 264, 144, 62);
    oval(leaf[1], 264, 144, 60);
    oval(dusk[1], 264, 144, 49);
    // Minute & gilded brass hour markers around the dial ring.
    for (let i = 0; i < 60; i++) {
      const angle = (i * Math.PI) / 30;
      const c = Math.cos(angle), s = Math.sin(angle);
      const major = i % 5 === 0;
      const r = major ? 47 : 55;
      line(major ? gold : dusk[0], major ? 3 : 1, 264 + r * c, 144 + r * s, 264 + 58 * c, 144 + 58 * s);
    }
    // Exposed brass-rimmed internal skeleton escapement wheels inside the lower clock dial.
    for (const [x, y, r] of [[291, 174, 21], [265, 188, 10], [299, 145, 11]]) {
      wheel(dusk, x, y, r);
      oval(brass, x, y, Math.max(3, Math.round(r * 0.28)));
      oval(ink, x, y, 2);
    }
    for (const d of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = 264 + d * (71 + i * 6);
        line(leaf[3], 2, x, 82 - i * 7, x + d * 10, 89 - i * 7);
      }
    }
    // Hour & minute gilded clock hands.
    line(ink, 7, 264, 144, 234, 125);
    line(gold, 4, 264, 144, 234, 125);
    line(ink, 4, 264, 144, 281, 102);
    line(leaf[3], 2, 264, 144, 281, 102);

    // 3. The appellant's chair put to work holding stacked crimson-sealed dossiers (207..255, y = 425..488)!
    box(ink, 206, 424, 12, 64);
    box(dusk[0], 207, 425, 10, 62);
    box(leaf[3], 209, 427, 3, 52);
    line(leaf[1], 3, 214, 438, 222, 453, 248, 458, 248, 478);
    box(ink, 213, 461, 40, 8);
    box(dusk[0], 214, 462, 38, 6);
    box(dusk[0], 245, 464, 6, 18);
    box(leaf[2], 246, 467, 2, 13);
    box(leaf[2], 212, 463, 38, 2);
    for (let i = 0; i < 4; i++) {
      const x = 217 + ((i * 7) % 5);
      const y = 456 - i * 6;
      box(ink, x - 1, y - 1, 34, 7);
      box(leaf[2], x + 1, y + 1, 27, 3);
      box(seal[2], x + 21, y, 4, 6);
      box(gold, x + 22, y + 1, 2, 2);
    }
    // Small brass clerk's lamp beside the dossier stack.
    line(ink, 2, 228, 398, 228, 412);
    box(ink, 222, 412, 12, 8);
    box(brass, 223, 413, 10, 6);
    box('#fff0b5', 225, 415, 6, 3);
  },
  (p, t, f) => {
    const { line, oval, box } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = officeMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;

    // 1. Turning internal brass escapement spoke inside the skeleton clock dial (291, 174).
    const gx = 291, gy = 174;
    line(brass, 1, gx - Math.cos(m.gearAngle) * 14, gy - Math.sin(m.gearAngle) * 14, gx + Math.cos(m.gearAngle) * 14, gy + Math.sin(m.gearAngle) * 14);
    line(brass, 1, gx - Math.sin(m.gearAngle) * 14, gy + Math.cos(m.gearAngle) * 14, gx + Math.sin(m.gearAngle) * 14, gy - Math.cos(m.gearAngle) * 14);

    // 2. Stepped-smooth sweeping crimson second-hand + crisp escapement glint on each 0.5s tick!
    const a = m.secondAngle;
    line(m.tick > 0.3 && !noFlash ? '#ff9488' : seal[3], 1, 264, 144, 264 + 54 * Math.cos(a), 144 + 54 * Math.sin(a));
    oval(ink, 264, 144, 8);
    oval(brass, 264, 144, 5);
    oval(gold, 263, 143, 2);

    // 3. Soft warm desk-lamp shimmer over the dossier chair.
    if (!noFlash) {
      box(m.lamp > 0.5 ? '#fff8d4' : gold, 225, 415, 6, 3);
    }
  },
  officeSky,
);
