import { room } from '../astra/world.js';
import { reed, wax, vein, iron } from '../astra/engraving.js';
import { hookCradleMotion } from '../astra/registry123.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#09101c', brass = '#c48f56', gold = '#f0cc84';

// Quiet pale-jade archival crypt — a dark Registry mirror of A1 Wake Cradle.
function cradleSky({ box, oval, line, shape }, w, h) {
  box('#0d1624', 0, 0, w, h);
  for (let x = -12; x < w + 140; x += 148) {
    box('#142534', x + 16, 18, 102, h - 18);
    oval('#213d49', x + 67, 132, 44, 92);
    oval('#376063', x + 67, 146, 30, 64);
    oval('#5d887e', x + 67, 154, 18, 38);
    // Pointed Gothic crypt arch & hanging archival paper slips.
    shape('#0e1827', x, 0, x + 134, 0, x + 134, 72, x + 98, 34, x + 67, 12, x + 36, 34, x, 72);
    line('#2a4952', 2, x + 16, 72, x + 36, 34, x + 67, 12, x + 98, 34, x + 118, 72);
    for (const sx of [x + 42, x + 67, x + 92]) {
      box('#132433', sx, 22, 1, 74 + (sx % 34));
      box('#7a9e8b', sx - 2, 86 + (sx % 28), 5, 11);
    }
    box('#0c1522', x - 14, 0, 30, h);
    box('#233f4a', x - 8, 0, 2, h);
  }
}

export default room(
  ({ tendon, wheel, line, box, oval, shape }) => {
    // 1. Three hanging Gothic page-press / tool-crib claw cradles above the fire-tipped spike press (cols 7..18).
    for (const x of [109, 234, 362]) {
      const center = x === 234;
      const r = center ? wax : reed;
      // Fluted suspension column & cathedral spoked ceiling sheave.
      tendon(reed, x, 0, 13, x, 92, 11);
      wheel(reed, x, 93, 25);
      oval(ink, x, 93, 14);
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        line(reed[2], 2, x, 93, x + Math.cos(a) * 13, 93 + Math.sin(a) * 13);
      }
      oval(center ? brass : reed[3], x, 93, 5);
      oval(ink, x, 93, 2);

      // Curved skeletal claw-cradle arms with inward-facing page-press ribs.
      for (const d of [-1, 1]) {
        tendon(r, x + d * 12, 104, 9, x + d * 43, 132, 8, x + d * 42, 184, 8, x + d * 16, 200, 5, x + d * 9, 180, 3);
        line(ink, 2, x + d * 45, 134, x + d * 44, 184, x + d * 18, 202);
        for (let j = 0; j < 4; j++) {
          const y = 129 + j * 15;
          tendon(r, x + d * 40, y, 5, x + d * 24, y + 9, 3, x + d * 14, y + 8, 2);
        }
        // Bolted bronze clamp joints on the outer claw elbows.
        box(ink, x + d * 41 - 3, 130, 7, 8);
        box(center ? brass : reed[2], x + d * 41 - 2, 131, 5, 6);
      }
      if (!center) {
        for (let i = 0; i < 3; i++) {
          line(reed[2], 1, x - 20 + i * 13, 123, x - 23 + i * 16, 144, x - 19 + i * 15, 154);
        }
      }
    }

    // 2. Center Relic Cradle (x = 234): the former operator's flayed forearm & gnarled pale hand overgrown into the claw!
    tendon(vein, 230, 108, 9, 239, 145, 14, 227, 169, 9);
    for (let i = 0; i < 4; i++) {
      tendon(wax, 219 + i * 6, 164, 4, 215 + i * 7, 180, 4, 221 + i * 7, 190, 2);
      box('#f0dcd0', 219 + i * 7, 188, 3, 2);
    }
    for (let i = 0; i < 3; i++) {
      line(vein[3], 2, 228 + i * 4, 118, 236 + i * 3, 135, 232 + i * 4, 154);
      line(wax[3], 2, 220 + i * 7, 178, 224 + i * 7, 184);
    }
    // Bolted 4-stud verdigris wrist-clamp strapping the preserved limb.
    box(ink, 214, 150, 42, 12);
    box(reed[0], 216, 151, 38, 10);
    box(reed[2], 216, 151, 38, 2);
    for (let i = 0; i < 4; i++) {
      oval(ink, 222 + i * 8, 156, 3);
      box(gold, 221 + i * 8, 155, 2, 2);
    }

    // 3. RIGHT RELIC SHRINE (framing the Hook pickup at x = 416, y = 216 & B3 hatch at x = 360, y = 240)!
    // Warm arched tool-crib canopy + hanging brass relic lamp directly above the Hook.
    line(ink, 2, 416, 128, 416, 162);
    shape(ink, 405, 162, 427, 162, 431, 169, 401, 169);
    shape(iron[2], 407, 163, 425, 163, 428, 168, 404, 168);
    box(gold, 410, 168, 12, 2);
    // Human Trace (BIBLE.md): cloth-wrapped grip bandages & coiled linen tape resting on a small wall bracket beside the Hook!
    box(ink, 434, 198, 22, 4);
    box(reed[2], 435, 199, 20, 2);
    oval(ink, 444, 193, 6, 5);
    oval('#d9ccb0', 444, 193, 4, 3);
    box('#9c8b76', 443, 192, 2, 2);
    line('#d9ccb0', 1, 448, 194, 452, 204, 450, 212);
    // Subtle warm iron pressure-collar around the B3 furnace floor hatch (x = 360, y = 240).
    oval(iron[0], 360, 240, 26, 22);
    oval('#3d1c2b', 360, 240, 20, 16);
    oval('#7a3239', 360, 240, 12, 10);
  },
  (p, t, f) => {
    const { line, oval, box } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = hookCradleMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Slow swaying linen grip-wrap / tendon filament hanging from the preserved hand.
    line(wax[3], 1, 217, 159, 211, 174, 213 + Math.round(m.sway * 3), 188);

    // 2. Quiet decaying harmonic metallic glint around the Hook relic (x = 416, y = 212).
    if (!noFlash && m.ring > 0.12) {
      const rr = Math.round(14 + (1 - m.ring) * 14);
      oval('#e0f0bf22', 416, 212, rr, Math.round(rr * 0.75));
      if (m.ring > 0.5) box('#fff8d4', 415, 206, 2, 2);
    }

    // 3. Drifting papery archival motes across the quiet crypt.
    if (!noDust) {
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 6; i += step) {
        const px = 42 + ((i * 79 + Math.round(Math.sin(t * 0.5 + i) * 8)) % 396);
        const py = 26 + Math.round(((m.motes + i * 37) % 210 + 210) % 210);
        box('#d8e8bd77', px, py, 2, 1);
      }
    }
  },
  cradleSky,
);
