import { room } from '../astra/world.js';
import { reed, wax, vein } from '../astra/engraving.js';
import { throatMotion } from '../astra/registry456.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#0a0714', brass = '#c48f56', gold = '#edd28e';

// Deep organic tracheal abyss behind the living conduit throat.
function throatSky({ box, oval, line }, w, h) {
  box('#0e0a1a', 0, 0, w, h);
  for (let y = 0; y < h; y += 272) {
    box('#191124', 56, y, w - 112, 272);
    oval('#2d162c', Math.round(w * 0.5), y + 136, 136, 128);
    oval('#4d1e34', Math.round(w * 0.5), y + 136, 92, 96);
    oval('#7a2d40', Math.round(w * 0.5), y + 136, 48, 62);
    for (let k = 0; k < 5; k++) {
      line('#241226', 2, 64, y + 28 + k * 48, Math.round(w * 0.5), y + 48 + k * 48, w - 64, y + 28 + k * 48);
    }
  }
}

// Hands pressed desperately against the inside of a translucent throat conduit (BIBLE.md human trace!).
function pressedHand({ box, oval, line }, x, y, dir) {
  oval('#d9c4b044', x, y + 4, 12, 13);
  oval('#693949aa', x, y + 5, 5, 6);
  for (let i = -2; i <= 2; i++) {
    const fx = x + dir * i * 3;
    const fy = y - (7 - Math.abs(i));
    line('#824958bb', 2, x + dir * i * 2, y + 2, fx, fy);
    box('#d9beb0bb', fx - 1, fy - 1, 2, 2);
  }
}

export default room(
  (p) => {
    const { box, line, tendon, oval, wheel, shape } = p;

    // 1. Living fluted muscular throat walls constricting down the 2-cell shaft.
    for (const d of [-1, 1]) {
      shape(ink, 236 + d * 244, 0, 236 + d * 14, 0, 236 + d * 79, 271, 236 + d * 20, 544, 236 + d * 244, 544);
      shape(vein[0], 236 + d * 240, 0, 236 + d * 18, 0, 236 + d * 83, 271, 236 + d * 24, 544, 236 + d * 240, 544);
      for (let i = 0; i < 4; i++) {
        line(vein[1], 5, 236 + d * (30 + i * 10), 0, 236 + d * (74 + i * 8), 272, 236 + d * (23 + i * 9), 544);
      }
    }

    // 2. Ten heavy cartilage throat-rings banding both walls (glistening crimson muscle + pale cartilage arches).
    for (let i = 0; i < 10; i++) {
      const y = i * 60 - 30;
      for (const d of [-1, 1]) {
        const x = 236 + d * (78 + Math.sin(i * 1.6) * 35);
        tendon(vein, 236 + d * 261, y - 10, 34, x + d * 46, y + 13, 31, x, y + 47, 24);
        tendon(wax, 236 + d * 244, y - 22, 12, x + d * 68, y + 1, 10, x, y + 33, 6);
        line(ink, 2, 236 + d * 240, y + 16, x + d * 46, y + 40, x, y + 66);
        for (let n = 0; n < 4; n++) {
          line(vein[1], 2, x + d * (66 + n * 11), y + 14, x + d * (54 + n * 11), y + 26, x + d * (49 + n * 11), y + 39);
        }
      }
    }

    // 3. TWO COLOSSAL GASPING THROAT-MOUTHS WORN INTO THE CONDUIT WALLS (upper y=141, lower y=368)!
    for (let j = 0; j < 2; j++) {
      const y = 141 + j * 227;
      const x = 214 + j * 54;
      // Deep black gullet abyss surrounded by raw swollen gum-lips.
      oval(ink, x, y, 107, 73);
      oval(vein[0], x, y, 103, 69);
      oval('#130715', x, y, 86, 52);
      for (const d of [-1, 1]) {
        tendon(vein, x - 99, y, 9, x - 33, y + d * 42, 19, x + 23, y + d * 48, 16, x + 93, y + 4, 7);
        line(vein[3], 1, x - 78, y + d * 12, x - 26, y + d * 36, x + 28, y + d * 40, x + 76, y + d * 10);
        // Nine irregular cracked pale-bone teeth gripping the dark gullet!
        for (let i = 0; i < 9; i++) {
          const a = i * 15 - 60;
          const b = 30 - Math.abs(a) * 0.22;
          const chipped = (i + j) % 4 === 1 ? 4 : 0;
          shape(ink, x + a - 6, y + d * (b + 1), x + a + 7, y + d * (b + 1), x + a + 5, y + d * (b - 10 + chipped), x + a - 5, y + d * (b - 12 + chipped));
          shape(wax[2], x + a - 5, y + d * b, x + a + 6, y + d * b, x + a + 4, y + d * (b - 9 + chipped), x + a - 4, y + d * (b - 11 + chipped));
          shape(wax[3], x + a - 3, y + d * (b - 1), x + a + 2, y + d * (b - 1), x + a + 1, y + d * (b - 8 + chipped), x + a - 2, y + d * (b - 9 + chipped));
        }
      }
      // Hanging wet crimson uvula centered inside the open maw.
      tendon(vein, x + 16, y - 42, 7, x + 8, y - 13, 8, x + 17, y, 9);
    }

    // 4. Translucent vertical throat conduit on the left mid-wall with PRESSED HANDS INSIDE (BIBLE.md human trace!)
    box(ink, 118, 200, 44, 96);
    box('#2d3e48', 121, 202, 38, 92);
    box('#4f6b6b', 125, 202, 28, 92);
    box('#7ea092', 129, 202, 16, 92);
    pressedHand(p, 138, 232, 1);
    pressedHand(p, 142, 268, -1);
    // Bolted verdigris collars strapping the translucent conduit top & bottom.
    for (const cy of [198, 292]) {
      box(ink, 114, cy, 52, 8);
      box(reed[2], 116, cy + 1, 48, 5);
      box(gold, 120, cy + 2, 2, 2);
      box(gold, 156, cy + 2, 2, 2);
    }

    // 5. The speaking pipe curving into the bottom-right Voice NPC niche (x = 222..456, y = 382..440)!
    tendon(reed, 222, 382, 11, 301, 399, 12, 359, 440, 16, 456, 439, 17);
    // Cathedral spoked acoustic valve wheel & pale claw-fingers gripping the speaking pipe!
    wheel(reed, 346, 431, 24);
    oval(ink, 346, 431, 13);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      line(reed[2], 2, 346, 431, 346 + Math.cos(a) * 12, 431 + Math.sin(a) * 12);
    }
    oval(brass, 346, 431, 5);
    oval(ink, 346, 431, 2);
    for (let j = 0; j < 4; j++) {
      tendon(wax, 290 + j * 7, 412, 4, 295 + j * 7, 395, 4, 301 + j * 7, 394, 3);
      box('#f0dfd4', 300 + j * 7, 392, 2, 2);
    }
  },
  (p, t, f) => {
    const { oval, box } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = throatMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Quivering wet uvulas & deep 11s swallow contraction wave inside both throat-mouths!
    for (let j = 0; j < 2; j++) {
      const ux = 231 + 54 * j + Math.round(m.uvula * 3);
      const uy = 141 + 227 * j + Math.round(m.breath * 3 + m.swallow * 5);
      oval(m.swallow > 0.35 ? '#d94552' : vein[2], ux, uy, 7, 9);
      box('#f09288', ux - 2, uy - 3, 2, 4);
      // Swallow spasm tightening across the gullet cavity!
      if (!noFlash && m.swallow > 0.15) {
        oval('#a6243640', 214 + j * 54, 141 + j * 227, Math.round(64 - m.swallow * 20), Math.round(38 - m.swallow * 14));
      }
    }

    // 2. Wet saliva / viscous conduit drips falling down the throat!
    if (!noDust) {
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 6; i += step) {
        const dx = 182 + ((i * 29) % 126);
        const dy = 24 + Math.round(((m.drip + i * 87) % 492 + 492) % 492);
        box(i % 2 ? '#d4b4a888' : '#b83c4c88', dx, dy, 2, 6);
      }
    }
  },
  throatSky,
);
