import { room } from '../astra/world.js';
import { bone, iron, vein } from '../astra/engraving.js';
import { bellowsMotion } from '../astra/bellows.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#0c0815', rust = '#8f3f42', brass = '#cc8d52', gold = '#f0c27a', ember = '#e87644';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

const bellows = [
  [166, 53],
  [667, 66],
  [1074, 85],
  [1672, 98],
  [2151, 73],
  [2752, 110],
  [3130, 63],
];

// Cathedral forced-air gallery sky: soaring soot-iron vaults that heat up from quiet bay 0 to climax bay 5, then cool in wreckage bay 6.
function gallerySky({ box, oval, line, shape }, w, h) {
  box('#130b1d', 0, 0, w, h);
  for (let x = -24; x < w + 160; x += 156) {
    const u = Math.max(0, Math.min(1, x / Math.max(1, w)));
    // Quiet cool-umber left -> hot crimson-amber middle & climax -> ash-cold wrecked far right.
    const dead = u > 0.84;
    const quiet = u < 0.15;
    const hot = u > 0.65 && !dead;
    const glowA = dead ? '#251529' : quiet ? '#2d182e' : hot ? '#5c2237' : '#461e34';
    const glowB = dead ? '#3d1f32' : quiet ? '#4c2638' : hot ? '#993740' : '#783040';
    const glowC = dead ? '#592e3a' : quiet ? '#703a42' : hot ? '#d46646' : '#ae4f45';

    box(glowA, x + 18, 28, 100, h - 28);
    oval(glowB, x + 68, 152, 46, 94);
    oval(glowC, x + 68, 198, 28, 56);
    // Pointed Gothic cast-iron furnace arch.
    shape('#160e21', x, 0, x + 136, 0, x + 136, 96, x + 108, 48, x + 68, 18, x + 28, 48, x, 96);
    line('#3a1e35', 2, x + 18, 96, x + 28, 48, x + 68, 18, x + 108, 48, x + 118, 96);
    // Distant forced-air flue stacks with glowing blast vents.
    for (const dx of [44, 68, 92]) {
      box('#191023', x + dx - 4, 34, 8, h - 34);
      box('#2c1830', x + dx - 2, 34, 2, h - 34);
      for (let y = 70; y < h - 24; y += 26) {
        box('#0d0815', x + dx - 6, y, 12, 3);
        if (!dead && !quiet && (y + dx) % 52 === 0) box(hot ? '#f0a25e' : '#cc6d4a', x + dx - 1, y + 8, 2, 5);
      }
    }
    box('#120a1b', x - 18, 0, 36, h);
    box('#28162e', x - 12, 0, 3, h);
    // Distant overhead air-duct catenary cables.
    line('#0f0918', 1, x - 18, 62, x + 68, 82, x + 138, 60);
  }
  shape('#110919', 0, h - 28, w * 0.2, h - 18, w * 0.5, h - 32, w * 0.8, h - 20, w, h - 28, w, h, 0, h);
}

function drawRoman({ box }, x, y, text, color) {
  let cx = x;
  for (const ch of text) {
    if (ch === 'I') {
      box(color, cx, y, 3, 1);
      box(color, cx + 1, y, 1, 7);
      box(color, cx, y + 6, 3, 1);
      cx += 5;
    } else if (ch === 'V') {
      box(color, cx, y, 1, 4);
      box(color, cx + 4, y, 1, 4);
      box(color, cx + 1, y + 4, 1, 2);
      box(color, cx + 3, y + 4, 1, 2);
      box(color, cx + 2, y + 6, 1, 1);
      cx += 7;
    }
  }
}

// Distinct Blasphemous penitent stoker pulling bellows levers (with varied hood/iron-cage/shroud silhouettes).
function galleryStoker({ box, oval, shape, line, tendon }, x, y, dir, scale, variant, slumped = false) {
  const s = (v) => Math.round(v * scale);
  const px = (dx) => x + dir * s(dx);
  const py = (dy) => y + s(dy);

  if (slumped) {
    // Collapsed, exhausted stoker kneeling in the torn wreckage of bay 6.
    line(ink, Math.max(2, s(6)), px(-22), py(-14), px(-10), py(-2), px(4), py(-2));
    line(iron[1], Math.max(1, s(3)), px(-22), py(-14), px(-10), py(-2), px(2), py(-2));
    tendon(bone, px(-24), py(-16), Math.max(3, s(9)), px(-10), py(-28), Math.max(3, s(10)), px(6), py(-22), Math.max(2, s(7)));
    tendon(vein, px(-28), py(-18), Math.max(1, s(3)), px(-14), py(-32), Math.max(2, s(4)), px(2), py(-26), Math.max(1, s(3)));
    // Bowed shrouded head resting near dropped chain.
    oval(ink, px(12), py(-18), Math.max(3, s(8)), Math.max(3, s(8)));
    oval(bone[1], px(12), py(-18), Math.max(2, s(6)), Math.max(2, s(6)));
    shape('#23162c', px(-28), py(-20), px(-10), py(-34), px(6), py(-24), px(-18), py(-6));
    tendon(bone, px(2), py(-20), Math.max(2, s(5)), px(12), py(-8), Math.max(2, s(4)), px(24), py(-3), Math.max(1, s(3)));
    // Dropped iron wrist manacle & loose chain link.
    oval(iron[0], px(24), py(-3), Math.max(2, s(4)));
    box(iron[3], px(24), py(-4), 2, 2);
    return;
  }

  // Straining legs planted on the treadle rail.
  tendon(iron, px(-22), py(-34), Math.max(2, s(7)), px(-6), py(-28), Math.max(2, s(5)), px(-15), py(-4), Math.max(2, s(4)), px(-7), py(-2), Math.max(1, s(3)));
  tendon(bone, px(-28), py(-36), Math.max(2, s(7)), px(-31), py(-22), Math.max(2, s(5)), px(-46), py(-5), Math.max(2, s(4)), px(-40), py(-2), Math.max(1, s(3)));
  // Bowed scarred torso + crimson yoke-ridge + tattered loin shroud.
  tendon(bone, px(-24), py(-38), Math.max(3, s(9)), px(-19), py(-54), Math.max(3, s(11)), px(-4), py(-64), Math.max(3, s(11)), px(5), py(-64), Math.max(2, s(7)));
  tendon(vein, px(-31), py(-39), Math.max(2, s(4)), px(-29), py(-55), Math.max(2, s(5)), px(-16), py(-67), Math.max(2, s(5)), px(-5), py(-70), Math.max(1, s(3)));
  for (let i = 0; i < 4; i++) line(ink, 1, px(-22 + i * 2), py(-46 - i * 4), px(-13 + i * 2), py(-43 - i * 4));
  shape('#1c1226', px(-32), py(-40), px(-16), py(-46), px(-10), py(-26), px(-28), py(-20));
  line('#3b243c', 1, px(-28), py(-38), px(-16), py(-42), px(-14), py(-26));

  // Head silhouette by variant: 0 = tall crimson penitent capirote, 1 = bolted iron penance cage, 2 = blindfolded weeping cranium.
  if (variant === 0) {
    shape(ink, px(2), py(-54), px(18), py(-56), px(15), py(-70), px(-6), py(-90), px(-6), py(-66));
    shape('#631e32', px(4), py(-56), px(16), py(-58), px(13), py(-69), px(-4), py(-86), px(-4), py(-67));
    line('#a33844', 1, px(12), py(-68), px(-3), py(-84));
    box(ink, px(10), py(-64), Math.max(2, s(5)), Math.max(1, s(2)));
  } else if (variant === 1) {
    oval(ink, px(11), py(-65), Math.max(3, s(10)), Math.max(4, s(11)));
    oval(iron[1], px(11), py(-65), Math.max(2, s(8)), Math.max(3, s(9)));
    for (let k = -4; k <= 4; k += 4) line(iron[3], 1, px(11 + k), py(-73), px(11 + k), py(-57));
    line(iron[2], Math.max(1, s(2)), px(3), py(-65), px(19), py(-65));
    box(ember, px(13), py(-66), Math.max(1, s(2)), Math.max(1, s(2)));
  } else {
    oval(ink, px(11), py(-65), Math.max(3, s(9)), Math.max(4, s(11)));
    oval(bone[2], px(12), py(-66), Math.max(2, s(7)), Math.max(3, s(8)));
    box(ink, px(5), py(-69), Math.max(4, s(14)), Math.max(2, s(4)));
    box(iron[3], px(6), py(-68), Math.max(3, s(12)), Math.max(1, s(2)));
    line(vein[2], 1, px(13), py(-65), px(13), py(-58));
  }

  // Straining arm pinned into the iron bellows wrist-shackle.
  tendon(bone, px(-4), py(-60), Math.max(2, s(6)), px(13), py(-50), Math.max(2, s(5)), px(32), py(-57), Math.max(1, s(4)));
  oval(iron[0], px(32), py(-57), Math.max(2, s(5)));
  oval(iron[3], px(32), py(-57), Math.max(1, s(2)));
}

// Cathedral spoked pulley wheel with dark cutout interior.
function spokedWheel({ oval, line }, x, y, r) {
  oval(ink, x, y, r);
  oval(iron[2], x, y, r - 2);
  oval(iron[1], x, y, r - 4);
  oval(ink, x, y, Math.max(3, r - 6));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    line(iron[2], 2, x - Math.cos(a) * (r - 5), y - Math.sin(a) * (r - 5), x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
  }
  oval(brass, x, y, Math.max(2, Math.round(r * 0.25)));
  oval(ink, x, y, 2);
}

export default room(
  (p) => {
    const { tendon, oval, shape, line, post, box } = p;

    for (const [j, [x, w]] of bellows.entries()) {
      const quiet = j === 0;
      const climax = j === 5;
      const torn = j === 6;

      // Framing fluted iron stanchions & Roman bay numeral plaque on left pier.
      for (const d of [-1, 1]) {
        const px = x + d * (w + 84);
        post(iron, px, 0, 18, 258);
        for (let py = 28; py < 236; py += 58) {
          box(ink, px + 5, py, 8, 28);
          box('#25152b', px + 6, py + 2, 6, 24);
        }
      }
      const plaqueX = x - (w + 84) - 4;
      box(ink, plaqueX, 24, 26, 15);
      box(iron[1], plaqueX + 2, 26, 22, 11);
      box(iron[3], plaqueX + 2, 26, 22, 1);
      drawRoman(p, plaqueX + 6, 28, ROMAN[j], gold);

      // Twin colossal bellows lung chambers (pleated leather in bays 0-1, raw crimson flesh-lung in bays 2-5, ripped dark cavity in bay 6).
      for (const d of [-1, 1]) {
        const a = x + d * w;
        const b = torn && d > 0 ? 186 : 109;
        // Overhead cast-iron bronchial intake flue curving from ceiling into lung collar.
        tendon(iron, x + d * 15, 0, 12, x + d * 18, 48, 12, a, 78, 10);
        // Riveted collar bands around the intake flue.
        box(ink, x + d * 15 - 12, 24, 24, 6);
        box(iron[3], x + d * 15 - 11, 25, 22, 2);

        // Main bellows lung sac.
        const lx = x + d * w * 0.53;
        const lw = Math.floor(w * 0.54);
        oval(ink, lx, 130, lw + 2, 87);
        oval(quiet ? '#24182c' : torn ? '#1f1021' : climax ? '#3b0e20' : vein[0], lx, 130, lw, 84);
        oval(quiet ? '#342238' : torn ? '#2c1425' : climax ? '#57152a' : vein[1], lx, 130, Math.floor(w * 0.46), 76);

        // Vertical leather/pleural bellows pleats inside the lung sac.
        for (let k = 1; k <= 3; k++) {
          const px = Math.round(x + d * (w * 0.24 * k));
          line(ink, 2, px, 64 + k * 6, px + d * 4, 130, px, 196 - k * 6);
          if (!quiet && !torn) line(vein[2], 1, px - d * 2, 74 + k * 6, px + d * 2, 130, px - d * 2, 186 - k * 6);
        }

        // Bay 5 climax surprise (BIBLE.md): trapped hooded penitent stokers chained INSIDE the giant ribcage!
        if (climax) {
          galleryStoker(p, x + d * 48, 176, -d, 0.72, d < 0 ? 0 : 1, false);
          line(ink, 2, x + d * 48, 134, x + d * 12, 128);
          line(iron[3], 1, x + d * 46, 133, x + d * 13, 127);
        }

        // Seven colossal curved ribs (iron-cased in bays 0-1, cracked bleached bone in bays 2-5, splintered sagging wreckage in bay 6).
        for (let i = 0; i < 7; i++) {
          const y = 75 + i * 19;
          const l = Math.round(Math.sin((i + 2) * 0.29) * w);
          const ribPal = j < 2 ? iron : bone;
          const droop = torn ? i * 10 + (d < 0 ? 6 : 0) : 0;
          tendon(ribPal, x + d * 9, y, 5, x + d * l * 0.76, y - 12 + Math.round(droop * 0.4), 6, x + d * l, y - 23 + droop, 4);
          // Dark engraved underside & bolted iron mend-straps on alternate ribs.
          line(ink, 2, x + d * 12, y + 3, x + d * l * 0.74, y - 8 + Math.round(droop * 0.4));
          if (i === 2 || i === 4) {
            const mx = Math.round(x + d * l * 0.52);
            const my = Math.round(y - 11 + droop * 0.3);
            box(ink, mx - 3, my - 5, 7, 11);
            box(iron[2], mx - 2, my - 4, 5, 9);
            box(gold, mx - 1, my - 2, 2, 2);
          }
        }

        // Side tension pulley wheel & chained stoker pump teams.
        spokedWheel(p, a, b, 16);
        const n = quiet ? 0 : torn ? 1 : j > 2 ? 3 : 2;
        if (n) {
          // Riveted treadle beam & haul chain.
          line(ink, 8, a + d * 22, 237, a + d * (56 + n * 59), 237);
          line(iron[1], 5, a + d * 22, 237, a + d * (56 + n * 59), 237);
          line(iron[3], 1, a + d * 24, 234, a + d * (55 + n * 59), 234);
          line(ink, 4, a + d * 24, 236, a, 165);
          line(iron[2], 1, a + d * 24, 235, a, 165);
        }
        for (let k = 0; k < n; k++) {
          galleryStoker(p, a + d * (40 + k * 59), 236, -d, k === 0 ? 1.18 : 0.88, (j + k + (d > 0 ? 1 : 0)) % 3, torn);
        }
        if (n && !torn) {
          line(ink, 3, a, b, a, 164, a + d * (n - 1) * 59, 182);
          line(iron[3], 1, a, b, a, 164, a + d * (n - 1) * 59, 182);
        }
      }

      // Central iron sternum spine & reliquary valve plaque down the middle of the bellows.
      post(iron, x - 9, 24, 18, 212);
      // Bolted bronze sternum grille / weeping iron reliquary mask in bay 5!
      if (climax) {
        box(ink, x - 14, 72, 28, 36);
        box(iron[1], x - 12, 74, 24, 32);
        box(iron[3], x - 11, 75, 22, 2);
        // Weeping blindfolded reliquary face bolted onto the climax sternum.
        oval(bone[1], x, 90, 9, 12);
        oval(bone[2], x, 89, 7, 10);
        box(ink, x - 9, 84, 18, 5);
        box(iron[3], x - 8, 85, 16, 2);
        line(vein[2], 1, x - 4, 89, x - 4, 98);
        line(vein[2], 1, x + 4, 89, x + 4, 98);
        box(ink, x - 4, 95, 8, 4);
      } else {
        // Valve flap louvers down the sternum column.
        for (let i = 0; i < 4; i++) {
          const vy = 136 + i * 11;
          box(ink, x - 13, vy, 26, 7);
          box(iron[2], x - 11, vy + 1, 22, 4);
          box(rust, x - 10, vy + 4, 20, 1);
        }
      }

      // Bay 6 Torn Aftermath: severed crimson arterial coils & jagged tattered leather shreds pouring onto the floor!
      if (torn) {
        for (let i = 0; i < 6; i++) {
          const sx = x - 44 + i * 13;
          tendon(vein, sx, 134 + (i % 2) * 8, 5, sx + 7, 186, 4, sx - 14 + i * 4, 240, 3);
        }
        // Jagged, ripped-open pleural leather shreds with ragged teeth & broken pale rib-splinters poking through.
        shape(ink, x - 58, 128, x - 34, 144, x - 38, 168, x - 31, 184, x - 44, 214, x - 52, 192, x - 62, 204, x - 60, 162);
        shape('#3a192a', x - 55, 133, x - 37, 146, x - 41, 168, x - 35, 183, x - 45, 206, x - 52, 188, x - 59, 197, x - 57, 162);
        line('#6e2b3e', 1, x - 53, 142, x - 44, 174, x - 47, 198);
        shape(ink, x + 28, 142, x + 54, 132, x + 56, 166, x + 46, 208, x + 38, 188, x + 30, 202, x + 26, 172);
        shape('#3a192a', x + 30, 146, x + 51, 137, x + 53, 166, x + 45, 200, x + 38, 184, x + 32, 194, x + 29, 172);
        line('#6e2b3e', 1, x + 46, 146, x + 42, 176, x + 44, 194);
        // Splintered pale bone shards snapping out through the torn leather.
        line(bone[3], 2, x - 46, 142, x - 33, 152);
        line(bone[3], 2, x + 42, 148, x + 28, 158);
        // Dark pooled ichor on the floor beneath the ruined bellows.
        oval('#3b1021', x - 12, 254, 48, 4);
        oval('#63192c', x - 8, 254, 26, 2);
      }

      // Bay 0 Human Trace (BIBLE.md): polished stoker's rest bench + hanging work-lantern + chalk work-song rhythm marks!
      if (quiet) {
        // Hanging warm work-lantern above the bench (x = 328, y = 176..202).
        line(ink, 2, 328, 160, 328, 184);
        box(ink, 322, 184, 12, 14);
        box(iron[2], 323, 185, 10, 12);
        box(gold, 325, 188, 6, 6);
        box('#fff4c4', 326, 189, 4, 4);
        // Work song scratched as rhythmic chalk beat-marks on the wall above the bench (`||| / ||| / ||`).
        for (const gx of [302, 324, 346]) {
          for (let k = 0; k < 3; k++) box('#d8ccb2', gx + k * 4, 204, 1, 9);
          line('#c4b49a', 1, gx - 2, 212, gx + 10, 205);
        }
        // Polished worn wooden-and-iron bench (x = 292..368, y = 224..256).
        box(ink, 290, 223, 80, 9);
        box('#6e483d', 292, 224, 76, 6);
        box('#bd9272', 300, 224, 58, 2);
        box('#e0bd96', 312, 224, 32, 1);
        for (const bx of [300, 352]) {
          box(ink, bx, 232, 8, 26);
          box(iron[1], bx + 1, 232, 6, 26);
          box(iron[3], bx + 1, 232, 1, 26);
        }
      }
    }
  },
  (p, t, f) => {
    const { box, line, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    for (const [j, [x, w]] of bellows.entries()) {
      if (x < f.cam.x - 160 || x > f.cam.x + 640) continue;
      const m = bellowsMotion(t, j, f.opts.reduceMotion);

      if (j === 6) {
        // Bay 6 torn aftermath: pathetic intermittent shudder of severed entrails + slow dark ichor drip.
        if (m.shudder > 0.1) {
          const jolt = Math.round(m.shudder * 3);
          line(vein[2], 2, x - 34, 168 + jolt, x - 26, 198 + jolt);
          line(vein[3], 1, x - 22, 174 + jolt, x - 18, 206 + jolt);
        }
        if (!noDust && !f.opts.reduceMotion) {
          const dy = 198 + Math.round((t * 36) % 54);
          box('#781c30', x - 28, dy, 2, 4);
        }
        continue;
      }

      const lift = Math.round((m.swell - 0.5) * 16);
      // Expanding/contracting thoracic lung glow tucked inside the intercostal rib gaps (never cutting across the bone ribs).
      for (const d of [-1, 1]) {
        const lungC = j === 5 ? (m.swell > 0.6 ? '#d43d3e66' : '#851f3244') : j === 0 ? '#4d2b3f44' : (m.swell > 0.55 ? '#b3304255' : '#6e1c3044');
        for (let k = 0; k < 3; k++) {
          const gy = 86 + k * 19 + Math.round(lift * 0.25);
          box(lungC, x + (d < 0 ? -Math.round(w * 0.48) : 14), gy, Math.round(w * 0.34), 4);
        }
        // Active glowing inner ribcage heart-pulse illuminating the trapped stokers in Bay 5 climax!
        if (j === 5 && !noFlash) {
          oval(m.swell > 0.5 ? '#e04c3c3a' : '#8a223228', x + d * 48, 142, 28, 36);
        }
        // Subtle gleaming haul-chain tug synced to lever stroke.
        if (j >= 1) {
          const cy = 128 + Math.round(m.lever * 10);
          box(iron[3], x + d * w - 2, cy, 4, 4);
          box(gold, x + d * w - 1, cy + 1, 2, 2);
        }
      }
      // Sliding bronze-and-bone sternum piston carriage.
      box(ink, x - 8, 94 + lift, 16, 22);
      box(j === 0 ? iron[2] : bone[2], x - 6, 96 + lift, 12, 18);
      box(gold, x - 5, 97 + lift, 10, 2);
      box(rust, x - 5, 111 + lift, 10, 2);

      // Exhaled hot steam & glowing ember puffs venting from the top flue collar during forceful exhale.
      if (m.exhaust >= 0 && !noDust) {
        const k = m.exhaust;
        const step = f.opts.particles === 'reduced' ? 2 : 1;
        for (let i = 0; i < 6; i += step) {
          const dir = i % 2 ? 1 : -1;
          const sx = Math.round(x + dir * (14 + k * (26 + i * 5)));
          const sy = Math.round(52 - k * (22 + (i % 3) * 8));
          box(k < 0.4 && !noFlash ? '#ffcf86' : '#c98b6888', sx, sy, 3 - Math.floor(k * 2), 2);
        }
      }
    }
  },
  gallerySky,
);
