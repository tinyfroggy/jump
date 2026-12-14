import { room } from '../astra/world.js';
import { bone, iron, vein } from '../astra/engraving.js';
import { porterMotion } from '../astra/porter.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#0d0816', rust = '#8f3f42', brass = '#cc8e52', gold = '#f2c67c', ember = '#e67847';

// Towering cathedral foundry nave: soaring ribbed furnace vaults rising above glowing hearth-slits.
function porterSky({ box, oval, line, shape }, w, h) {
  box('#150c1f', 0, 0, w, h);
  const bands = ['#190e24', '#24132c', '#331934', '#49213b', '#662d41', '#853e46'];
  for (let i = 0; i < bands.length; i++) {
    const y0 = Math.floor((h * i) / bands.length);
    box(bands[i], 0, y0, w, h - y0);
  }
  // Soaring Gothic vertical furnace-bay arches across the 2-cell-tall room.
  for (let x = -20; x < w + 160; x += 164) {
    box('#4e2339', x + 22, 46, 102, h - 46);
    oval('#8a3c44', x + 73, Math.round(h * 0.66), 44, Math.round(h * 0.36));
    oval('#c76649', x + 73, Math.round(h * 0.78), 28, Math.round(h * 0.24));
    oval('#e89f5d', x + 73, Math.round(h * 0.88), 16, Math.round(h * 0.14));
    // Vaulted pointed spandrels & heavy vertical ribs.
    shape('#170e22', x, 0, x + 146, 0, x + 146, 118, x + 114, 62, x + 73, 24, x + 32, 62, x, 118);
    line('#3f2137', 2, x + 20, 118, x + 32, 62, x + 73, 24, x + 114, 62, x + 126, 118);
    // Tall slender furnace-flue mullions with glowing ember slits.
    for (const dx of [46, 73, 100]) {
      box('#191024', x + dx - 4, 34, 8, h - 34);
      box('#301b33', x + dx - 2, 34, 2, h - 34);
      for (let y = 78; y < h - 24; y += 30) {
        box('#0d0816', x + dx - 6, y, 12, 4);
        if ((y + dx) % 60 === 0) box('#ea9b5c', x + dx - 1, y + 10, 2, 6);
      }
    }
    box('#140c1d', x - 18, 0, 38, h);
    box('#2b1830', x - 12, 0, 4, h);
    // Mid-height cross-braced iron catwalk silhouette.
    const my = Math.round(h * 0.52);
    box('#120a1a', x - 18, my, 164, 6);
    line('#2f1a33', 1, x - 18, my - 10, x + 73, my + 12, x + 146, my - 10);
  }
  // Jagged foundry silhouette at floor level.
  shape('#120a1a', 0, h - 36, w * 0.28, h - 18, w * 0.52, h - 42, w * 0.78, h - 22, w, h - 34, w, h, 0, h);
}

// Cathedral split-sheave hoist wheel with dark radial spoke cutouts and bolted brake shoes.
function sheave({ box, oval, line, wheel }, x, y, r) {
  wheel(iron, x, y, r);
  oval(ink, x, y, Math.round(r * 0.68));
  oval('#1a1124', x, y, Math.round(r * 0.61));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x1 = x + Math.cos(a) * Math.round(r * 0.24);
    const y1 = y + Math.sin(a) * Math.round(r * 0.24);
    const x2 = x + Math.cos(a) * Math.round(r * 0.66);
    const y2 = y + Math.sin(a) * Math.round(r * 0.66);
    line(ink, 6, x1, y1, x2, y2);
    line(iron[2], 3, x1, y1, x2, y2);
    line(iron[3], 1, x1 - 1, y1 - 1, x2 - 1, y2 - 1);
  }
  oval(iron[0], x, y, Math.round(r * 0.27));
  oval(brass, x, y, Math.round(r * 0.17));
  oval(ink, x, y, Math.max(2, Math.round(r * 0.08)));
  // Side brake shoes gripping the outer rim.
  for (const d of [-1, 1]) {
    box(ink, x + d * (r - 2) - 4, y - 10, 8, 20);
    box(iron[2], x + d * (r - 2) - 2, y - 8, 4, 16);
    box(rust, x + d * (r - 2) - 1, y - 6, 2, 12);
  }
}

export default room(
  (p) => {
    const { box, oval, shape, line, wheel, tendon, post } = p;

    // 1. Monumental fluted nave columns framing the room.
    for (const x of [18, 474, 632, 876]) {
      post(iron, x, 0, 32, 544);
      for (let y = 28; y < 520; y += 64) {
        box(ink, x + 8, y, 16, 36);
        box('#24152b', x + 10, y + 2, 12, 32);
        box(iron[3], x + 9, y + 2, 1, 32);
      }
    }

    // 2. RIGHT HALF WORKING HOIST SHAFTS (x = 535 and x = 730): split sheaves, tension cables, ballast stacks.
    for (const x of [535, 730]) {
      // Twin heavy A-frame overhead beam brackets & taut cables floor-to-ceiling.
      for (const d of [-1, 1]) {
        box(ink, x + d * 38 - 2, 0, 5, 466);
        box(iron[2], x + d * 38 - 1, 0, 2, 466);
        box(iron[3], x + d * 38 - 1, 0, 1, 466);
      }
      // Structural bearing pedestal behind the upper sheave.
      post(iron, x - 18, 176, 36, 134);
      box(ink, x - 24, 180, 48, 8);
      box(iron[2], x - 22, 181, 44, 4);
      sheave(p, x, 184, 44);
      sheave(p, x, 458, 39);

      // Chained cast-iron counterweight ballast slabs stacked between the hoist cables.
      for (let i = 0; i < 4; i++) {
        const y = 318 + i * 30;
        box(ink, x - 40, y - 11, 80, 22);
        box(iron[1], x - 37, y - 9, 74, 18);
        box(iron[2], x - 37, y - 9, 74, 5);
        box(iron[3], x - 36, y - 9, 72, 1);
        box(rust, x - 36, y + 6, 72, 2);
        // Side cable guide lugs & engraved counterweight tally notches.
        for (const d of [-1, 1]) {
          box(ink, x + d * 38 - 5, y - 6, 10, 12);
          box(iron[3], x + d * 38 - 3, y - 4, 6, 3);
        }
        for (let a = -2; a <= 2; a++) {
          box(ink, x + a * 12 - 1, y - 5, 4, 9);
          box(bone[2], x + a * 12, y - 4, 2, 7);
        }
      }
    }

    // 3. THE COLOSSAL BOWED PORTER (left half, x = 44..404, y = 10..536).
    // Massive flayed shoulders & corded arms bracing the entire room upright.
    tendon(bone, 196, 106, 38, 132, 79, 32, 96, 178, 24, 70, 282, 29, 92, 388, 19, 130, 458, 27);
    // Exposed crimson muscle & sinew strands rippling down the left arm.
    tendon(vein, 130, 92, 12, 110, 154, 9, 80, 248, 12, 82, 314, 7, 106, 404, 9);
    for (let i = 0; i < 4; i++) {
      line(bone[3], 1, 95 + i * 3, 182, 91 + i * 3, 206, 82 + i * 3, 228);
      line(bone[1], 1, 82 + i * 3, 294, 88 + i * 3, 336, 98 + i * 3, 368);
    }
    // Curved bolted cast-iron manacle clamped around the Porter's left forearm (y = 294..326) with a snapped chain link.
    shape(ink, 52, 298, 94, 294, 92, 322, 50, 326);
    shape(iron[1], 54, 300, 91, 296, 89, 319, 53, 323);
    line(iron[3], 1, 55, 300, 90, 296);
    line(rust, 2, 54, 321, 89, 317);
    for (let i = 0; i < 4; i++) box(ink, 59 + i * 8, 303, 3, 14);
    box(gold, 56, 302, 2, 2);
    box(gold, 86, 299, 2, 2);
    for (let cy = 323; cy < 346; cy += 6) {
      box(ink, 56, cy, 4, 5);
      box(iron[2], 57, cy + 1, 2, 3);
    }
    // Far right strained arm gripping down into the central masonry wall.
    tendon(bone, 304, 108, 33, 358, 228, 21, 352, 338, 24, 302, 438, 16);
    tendon(vein, 312, 122, 9, 344, 226, 7, 342, 334, 8);
    // Hanging shoulder yoke chain on the right side.
    for (let cy = 128; cy < 208; cy += 7) {
      box(ink, 336, cy, 4, 6);
      box(iron[2], 337, cy + 1, 2, 4);
    }

    // Central iron spinal channel behind the 9 climbable lift carriages (x = 240, y = 64..534).
    box(ink, 206, 62, 68, 474);
    box('#140d20', 212, 66, 56, 466);
    // Nine colossal anatomical-iron vertebrae & curved ribs bracing each carriage plank!
    for (let i = 0; i < 9; i++) {
      const y = 104 + i * 48;
      const w = 92 - Math.abs(3 - i) * 9;
      // Sweeping curved bone ribs with dark etched undersides & crimson intercostal tendons.
      for (const d of [-1, 1]) {
        tendon(bone, 240 + d * 12, y, 10, 240 + d * w, y - 20, 9, 240 + d * (w + 18), y - 42, 4);
        line(ink, 2, 240 + d * 18, y + 6, 240 + d * (w + 2), y - 14, 240 + d * (w + 16), y - 34);
        line(bone[3], 1, 240 + d * 16, y - 6, 240 + d * (w - 4), y - 26, 240 + d * (w + 12), y - 42);
        tendon(vein, 240 + d * 32, y + 2, 4, 240 + d * (w - 4), y - 12, 4);
        // Riveted cast-iron rib bracket bracing the carriage edge.
        box(ink, 240 + d * 38 - 4, y - 14, 8, 12);
        box(iron[2], 240 + d * 38 - 2, y - 12, 4, 8);
        box(gold, 240 + d * 38 - 1, y - 10, 2, 2);
      }
      // Sculpted vertebral body + recessed crimson spinal socket (keeps plank lip area above it dark!).
      box(ink, 215, y - 18, 50, 34);
      box(iron[1], 218, y - 15, 44, 28);
      box(iron[2], 218, y - 15, 44, 5);
      box(iron[3], 220, y - 15, 40, 1);
      // Recessed spinal foramen ring.
      oval(ink, 240, y - 2, 14, 13);
      oval(bone[1], 240, y - 2, 11, 10);
      oval(ink, 240, y - 2, 7, 6);
      oval(vein[1], 240, y - 2, 5, 4);
      // Four corner anchor bolts per vertebra.
      for (const [bx, by] of [[221, y - 12], [257, y - 12], [221, y + 8], [257, y + 8]]) box(gold, bx, by, 2, 2);
    }

    // THE PORTER'S BOWED PENITENT HEAD (x = 78..204, y = 12..132) — Blasphemous anatomical sculpt!
    // Strained neck tendons behind the bowed skull.
    for (let k = 0; k < 4; k++) tendon(vein, 166 + k * 5, 96, 5, 198 + k * 4, 116, 6);
    // Outer silhouette & deeply sculpted gaunt cranium/cheek/jaw.
    shape(ink, 88, 44, 108, 14, 174, 12, 204, 48, 192, 92, 162, 126, 114, 122, 104, 102, 84, 92, 94, 70);
    shape(bone[1], 92, 46, 112, 18, 170, 16, 198, 48, 186, 88, 156, 120, 118, 116, 109, 98, 89, 90, 98, 69);
    shape(bone[2], 96, 46, 115, 22, 166, 20, 188, 46, 178, 82, 144, 108, 118, 110, 112, 94, 94, 88, 102, 68);
    // Highlighted emaciated brow ridge & hollow cheek shadow.
    shape(bone[3], 102, 42, 152, 48, 144, 58, 100, 52);
    shape(bone[0], 116, 72, 154, 70, 142, 94, 114, 92);
    // Deep furrow lines etched across the forehead.
    line(bone[0], 2, 110, 36, 142, 42, 164, 40);
    line(bone[1], 1, 114, 30, 142, 36, 158, 35);
    // Bolted cast-iron penitent yoke-crown clamped across the top of the bowed cranium!
    shape(ink, 104, 12, 182, 12, 196, 36, 116, 30);
    shape(iron[1], 108, 15, 178, 15, 190, 32, 118, 27);
    line(iron[3], 1, 110, 16, 176, 16, 188, 31);
    for (const bx of [122, 146, 170]) {
      box(ink, bx, 18, 6, 8);
      box(gold, bx + 2, 20, 2, 3);
    }
    // Riveted iron blindfold-visor clamped over the sunken eye socket, weeping dark crimson streaks!
    shape(ink, 95, 55, 152, 61, 149, 73, 93, 66);
    shape(iron[2], 97, 57, 149, 62, 147, 70, 95, 64);
    line(iron[3], 1, 97, 57, 149, 62);
    box(gold, 104, 60, 2, 2);
    box(gold, 141, 65, 2, 2);
    line(vein[2], 2, 116, 68, 112, 82, 114, 92);
    line(vein[1], 1, 126, 70, 123, 84);
    // Gaunt hooked nose & grimacing jaw clenching a heavy iron load-bit bar!
    shape(bone[2], 103, 66, 92, 86, 109, 89);
    line(bone[3], 2, 102, 68, 94, 85);
    box(ink, 95, 86, 7, 3);
    shape(ink, 109, 95, 148, 86, 134, 111, 113, 109);
    // Uneven pale clenched teeth biting down on the horizontal iron bar.
    for (let i = 0; i < 5; i++) {
      box(bone[3], 113 + i * 5, 95 - Math.floor(i * 1.2), 3, 4);
      box(bone[2], 114 + i * 5, 104 - Math.floor(i * 1.2), 3, 3);
    }
    line(iron[2], 3, 104, 102, 146, 94);
    line(iron[3], 1, 104, 101, 146, 93);
    // Heavy bolted ear-spindle & three taut anchor chains running straight to the ceiling girder.
    wheel(iron, 172, 68, 20);
    oval(brass, 172, 68, 6);
    oval(ink, 172, 68, 2);
    for (let i = 0; i < 3; i++) {
      line(ink, 6, 180 + i * 6, 70, 214 + i * 8, 60, 226 + i * 8, 0);
      line(iron[2], 2, 180 + i * 6, 70, 214 + i * 8, 60, 226 + i * 8, 0);
    }

    // THE COLOSSAL GRIPPING HAND AT THE BOTTOM LANDING SILL (x = 88..204, y = 432..494).
    // Sculpted palm, stretched wrist tendons, 5 gnarled white-knuckled fingers, and thin brass ring (BIBLE.md!).
    for (let i = 0; i < 4; i++) {
      line(bone[0], 2, 112 + i * 7, 434, 124 + i * 7, 452);
      line(bone[3], 1, 114 + i * 7, 436, 126 + i * 7, 452);
    }
    for (let i = 0; i < 4; i++) {
      const fx = 110 + i * 13;
      tendon(bone, fx, 446, 8, fx + 18, 470 - i * 2, 7, fx + 36, 476, 5);
      // Knuckle crease & pale chipped fingernail.
      line(ink, 2, fx + 15, 466 - i * 2, fx + 22, 472 - i * 2);
      box(bone[3], fx + 32, 472, 6, 3);
    }
    // Opposing thumb bracing the left lip of the landing.
    tendon(bone, 102, 458, 7, 96, 476, 6, 112, 484, 4);
    box(bone[3], 108, 481, 5, 3);
    // Human trace (BIBLE.md): thin glinting brass-gold ring on the gripping fourth finger!
    line(ink, 4, 157, 462, 165, 470);
    line(brass, 3, 158, 462, 164, 469);
    box('#fff0b5', 159, 463, 3, 2);

    // 4. THE ATTENDANT'S QUIET SANCTUARY CORNER (open wrought-iron Gothic shrine arch, no floating box!).
    // Slim fluted iron side posts anchored onto the rest dais (y = 496) supporting an arched iron canopy.
    for (const sx of [380, 488]) {
      box(ink, sx - 3, 444, 7, 52);
      box(iron[1], sx - 2, 444, 5, 52);
      box(iron[3], sx - 2, 444, 1, 52);
      box(gold, sx - 1, 446, 3, 2);
    }
    // Open Gothic pointed canopy gable & finial over the Rest Lamp (x = 434).
    line(ink, 6, 374, 446, 434, 424, 494, 446);
    line(iron[2], 3, 376, 445, 434, 425, 492, 445);
    line(iron[3], 1, 378, 444, 434, 424, 490, 444);
    line(ink, 3, 384, 446, 484, 446);
    line(iron[2], 1, 386, 446, 482, 446);
    // Small hanging brass oil sanctuary lantern suspended from the gable apex.
    line(ink, 2, 434, 426, 434, 438);
    box(ink, 430, 438, 8, 9);
    box(brass, 431, 439, 6, 7);
    box('#fff0b5', 432, 441, 4, 4);
    // Attendant's small worn wooden-and-iron stool (x = 458..480, y = 478..496).
    box(ink, 458, 477, 22, 5);
    box('#7c5244', 460, 478, 18, 3);
    box(bone[3], 462, 478, 12, 1);
    line(ink, 3, 462, 482, 460, 495);
    line(ink, 3, 476, 482, 478, 495);
    line(iron[2], 1, 462, 482, 460, 495);
    line(iron[2], 1, 476, 482, 478, 495);
    // Attendant's small clean brass call-bell on a hooked iron post (x = 398, y = 456..496).
    line(ink, 3, 398, 496, 398, 456, 408, 456, 408, 462);
    line(iron[3], 1, 398, 496, 398, 456, 407, 456);
    shape(ink, 403, 462, 413, 462, 415, 471, 401, 471);
    shape(brass, 405, 463, 411, 463, 413, 469, 403, 469);
    box(gold, 406, 464, 2, 4);
    box(gold, 407, 470, 2, 2);
  },
  (p, t, f) => {
    const { box, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = porterMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Cascading vertebral click wave rippling top-to-bottom down the 9 spinal joints on exhale!
    for (let j = 0; j < 9; j++) {
      const y = 102 + j * 48;
      let click = 0;
      if (m.cascade >= 0) {
        const dist = Math.abs(m.cascade * 8.5 - j);
        if (dist < 1.0) click = 1 - dist;
      }
      const shift = Math.round(m.strain * 2 + click * 1.5);
      // Pulsing crimson marrow core inside each vertebra foramen.
      oval(click > 0.35 ? '#f06e4d' : m.strain > 0.55 ? '#c93c46' : '#862336', 240, y + shift, 5, 4);
      if (click > 0.25 && !noFlash) {
        box('#ffe6ad', 236, y - 1 + shift, 8, 2);
        box(gold, 224, y - 2, 3, 3);
        box(gold, 253, y - 2, 3, 3);
      } else {
        box('#bc775f', 237, y - 1 + shift, 6, 2);
      }
    }

    // 2. Strained exhale vapor puff escaping the Porter's clenched jaw (x = 114, y = 104).
    if (!noDust && m.cascade >= 0) {
      const k = m.cascade;
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 5; i += step) {
        const vx = Math.round(112 - k * (26 + i * 7));
        const vy = Math.round(104 + i * 3 + Math.sin(k * 6 + i) * 3);
        box('#d9c2a866', vx, vy, 3 - Math.floor(k * 2), 2);
      }
    }

    // 3. Subtle warm glint on the gripping finger's thin brass ring synced to grip strain.
    if (!noFlash && m.grip > 0.6) {
      box('#fff6cc', 159, 463, 3, 2);
      box(gold, 161, 462, 1, 4);
    }

    // 4. Creeping hoist-cable cleats along all four working hoist cables in the right shaft.
    const off = ((m.cable % 48) + 48) % 48;
    for (const x of [535, 730]) {
      for (const d of [-1, 1]) {
        const cx = x + d * 38;
        const dir = d < 0 ? off : 48 - off;
        for (let y = Math.round(dir); y < 454; y += 48) {
          if (y < 16) continue;
          box(ink, cx - 4, y - 2, 8, 5);
          box(iron[3], cx - 3, y - 1, 6, 2);
          box(rust, cx - 2, y + 1, 4, 1);
        }
      }
    }

    // 5. Warm sanctuary lantern breath & ember shimmer around the Rest Lamp / Attendant bell.
    if (!noFlash) {
      const g = m.ember;
      box(g > 0.5 ? '#ffe8a8' : gold, 407, 465, 2, 3);
    }
  },
  porterSky,
);
