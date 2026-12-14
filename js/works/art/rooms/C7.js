import { room } from '../astra/world.js';
import { reed, wax, vein, iron } from '../astra/engraving.js';
import { gateMotion } from '../astra/registry789.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#090e1b', brass = '#c48f56', gold = '#edd28e';

// Solemn vaulted Registry threshold sky before the Registrar boss arena.
function gateSky({ box, oval, line, shape }, w, h) {
  box('#0c1423', 0, 0, w, h);
  for (let y = 0; y < h; y += 272) {
    box('#132231', 36, y, w - 72, 272);
    oval('#1f3844', Math.round(w * 0.5), y + 136, 132, 122);
    oval('#32565c', Math.round(w * 0.5), y + 136, 86, 86);
    oval('#567d75', Math.round(w * 0.5), y + 136, 44, 52);
    shape('#0d1625', 24, y, w - 24, y, w - 24, y + 66, w - 72, y + 26, Math.round(w * 0.5), y + 8, 72, y + 26, 24, y + 66);
    line('#233f4a', 2, 36, y + 66, 72, y + 26, Math.round(w * 0.5), y + 8, w - 72, y + 26, w - 36, y + 66);
    box('#0b1320', 0, y + 266, w, 6);
  }
}

export default room(
  ({ box, oval, shape, tendon, line, wheel, post }) => {
    // 1. Twin monumental fluted verdigris gate piers framing the vertical threshold.
    for (const x of [106, 359]) {
      post(reed, x, 0, 32, 540);
      for (let y = 26; y < 516; y += 64) {
        box(ink, x + 8, y, 16, 34);
        box('#172836', x + 10, y + 2, 12, 30);
      }
    }

    // 2. UPPER LANDMARK: THE GREAT CLASP OF INTERLOCKED FINGERS GUARDING THE REGISTRAR HALL!
    for (const d of [-1, 1]) {
      // Heavy verdigris forearm casings & pale gaunt wrists clamped by riveted iron manacles.
      tendon(reed, 240 + d * 201, 48, 37, 240 + d * 106, 92, 39, 240 + d * 52, 125, 36);
      tendon(wax, 240 + d * 92, 101, 23, 240 + d * 46, 122, 32);
      // Four colossal interlocked fingers weaving tightly across the center seal!
      for (let i = 0; i < 4; i++) {
        const y = 100 + i * 16 + d * 4;
        tendon(wax, 240 + d * 48, y, 8, 240 - d * (12 + i * 3), y + 3, 7, 240 - d * 34, y + 9, 5);
        line(ink, 2, 240 + d * 42, y + 6, 240 - d * (10 + i * 3), y + 9, 240 - d * 34, y + 13);
        line(wax[3], 2, 240 - d * 24, y + 5, 240 - d * 31, y + 7);
        box('#f2e2d6', 240 - d * 35 - (d > 0 ? 3 : 0), y + 7, 4, 3);
      }
      // Interlocked opposing thumbs clamping the top ridge.
      tendon(wax, 240 + d * 55, 116, 11, 240 + d * 20, 89, 10, 240 - d * 4, 89, 7);
      // Cathedral spoked wrist-pin lock wheel & heavy tension chain anchoring down to the wax seal!
      wheel(reed, 240 + d * 110, 97, 29);
      oval(ink, 240 + d * 110, 97, 15);
      oval(brass, 240 + d * 110, 97, 6);
      oval(ink, 240 + d * 110, 97, 2);
      line(ink, 9, 240 + d * 72, 156, 240 + d * 49, 277, 240 + d * 12, 330);
      line(reed[1], 5, 240 + d * 72, 156, 240 + d * 49, 277, 240 + d * 12, 330);
      line(reed[3], 1, 240 + d * 71, 156, 240 + d * 48, 277, 240 + d * 11, 330);
    }
    // Engraved knuckle creases & taut metacarpal tendons across both clasped hands.
    for (let i = 0; i < 4; i++) {
      const y = 104 + i * 16;
      line(wax[1], 2, 220 + i * 7, y - 4, 223 + i * 7, y + 3);
      line(wax[1], 1, 223 + i * 7, y - 4, 226 + i * 7, y + 2);
      line(wax[3], 2, 208, y + 8, 215, y + 7);
    }
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        line(wax[1], 1, 240 + d * (59 + i * 7), 110, 240 + d * (67 + i * 7), 119, 240 + d * (77 + i * 7), 120);
      }
      line(wax[3], 2, 240 + d * 23, 87, 240 + d * 32, 93);
    }

    // 3. HUMAN TRACE (BIBLE.md): GIANT CRIMSON WAX SEAL WITH ENGRAVED THUMBPRINT WHORLS (240, 364)!
    wheel(reed, 240, 364, 75);
    oval(ink, 240, 364, 52, 55);
    oval('#4d1626', 240, 364, 49, 52);
    oval(vein[1], 240, 364, 45, 48);
    // Melted wax drips bulging along the bottom rim of the crimson seal.
    for (const [dx, dl] of [[-24, 14], [-8, 22], [12, 16], [26, 10]]) {
      tendon(vein, 240 + dx, 404, 5, 240 + dx, 404 + dl, 3);
    }
    // Crisp fingerprint whorls pressed deep into the molten crimson wax!
    for (let i = 0; i < 7; i++) {
      const r = 40 - i * 5;
      line(
        wax[2],
        2,
        240 - r, 374,
        241 - r, 355,
        240 - r * 0.66, 360 - r * 0.72,
        240, 360 - r,
        240 + r * 0.72, 360 - r * 0.75,
        240 + r, 356,
        237 + r, 381,
        220 + r, 398,
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      box(gold, 240 + Math.cos(a) * 63 - 1, 364 + Math.sin(a) * 63 - 1, 2, 2);
    }

    // 4. QUIET PRE-BOSS REST SANCTUARY CANOPY (bottom right around Rest Lamp r at x = 376, planted on floor y = 528)!
    for (const sx of [332, 422]) {
      box(ink, sx - 2, 444, 5, 84);
      box(reed[2], sx - 1, 444, 3, 84);
    }
    line(ink, 5, 326, 446, 377, 424, 428, 446);
    line(reed[3], 2, 328, 445, 377, 425, 426, 445);
    line(ink, 2, 377, 426, 377, 438);
    box(ink, 372, 438, 10, 10);
    box(brass, 373, 439, 8, 8);
    box('#fff2bf', 375, 441, 4, 4);
  },
  (p, t, f) => {
    const { line, box, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = gateMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Slow swaying wax-seal ribbon & falling warm wax droplet.
    line(wax[2], 2, 238, 412, 239, 424, 237 + Math.round(m.creak * 3), 432);
    if (!noDust) {
      const dy = 426 + Math.round(((m.drip % 62) + 62) % 62);
      box(vein[2], 232, dy, 2, 4);
    }

    // 2. Muffled double-thump tremor from the Registrar waiting above (tiny dust shake & crimson seal throb)!
    if (m.thump > 0.15) {
      if (!noFlash) {
        oval('#d9464e28', 240, 364, Math.round(36 + m.thump * 12), Math.round(38 + m.thump * 12));
      }
      if (!noDust) {
        for (let i = 0; i < 4; i++) {
          box('#d8e6b877', 176 + i * 44, Math.round(18 + m.thump * 28 + i * 7), 2, 2);
        }
      }
    }

    // 3. Soft warm Rest Lamp lantern shimmer.
    if (!noFlash) {
      box(m.warmth > 0.5 ? '#fff8d4' : gold, 375, 441, 4, 4);
    }
  },
  gateSky,
);
