import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom-art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { provingMotion } from '../astra/proving.js';

const ink = '#100e20', voidColor = '#080816';
const iron = [ink, '#252236', '#463f54', '#7f727d'];
const brass = [ink, '#51313a', '#996045', '#dba46a'];
const gut = ['#1a0e20', '#48152b', '#862739', '#c4564e'];
const skin = ['#221426', '#613242', '#a05c54', '#c58c6e'];
const cloth = [ink, '#35152a', '#642138', '#983c43'];
const bone = '#e6cca2', glint = '#ffe6a8';

// Beyond the broken outer wall of the firing lane, blackened blast-baffles and
// proving towers recede into bruised powder smoke.
function sky({ box, oval, line }, w, h) {
  box('#1c182b', 0, 0, w, h);
  for (const [y, c] of [[38, '#2d233a'], [74, '#47344b'], [110, '#704d57'], [146, '#a56c5e'], [184, '#d39a70']])
    box(c, 0, y, w, h - y);
  oval('#f2d6a6', 184, 118, 38);
  oval('#d39a70', 194, 128, 30);
  for (let i = 0; i < 28; i++)
    box('#ffe9bd3a', (i * 79) % w, 78 + (i * 29) % 92, 8 + (i % 7) * 4, 1);
  for (let i = 0; i < 42; i++) {
    const x = i * 15, y = 124 + (i * 37) % 58;
    box('#563d4d', x, y, 12, 160);
    box('#563d4d', x + 4, y - 18, 3, 20);
  }
  for (const [x, y] of [[32, 88], [104, 126], [176, 98], [262, 118], [336, 76], [424, 108], [508, 130]]) {
    box('#2b2238', x, y, 22, 196);
    box('#46354c', x + 2, y, 8, 192);
    box('#2b2238', x - 4, y + 6, 30, 4);
    for (let j = 0; j < 3; j++) {
      box('#2b2238', x + 3 + j * 6, y - 22 + j * 5, 3, 24);
      for (let k = 0; k < 5; k++) box('#b08268', x + 4 + j * 6, y + 16 + k * 11, 1, 4);
    }
  }
  // Distant overhead target return cables with tiny suspended silhouettes.
  for (const [y0, y1] of [[116, 98], [156, 144]]) {
    line('#271e34', 1, 0, y0, w * 0.48, y0 + 10, w, y1);
    for (let x = 22; x < w; x += 52) {
      const y = y0 + (y1 - y0) * (x / w) + 6;
      box('#271e34', x, y, 1, 11);
      oval('#271e34', x, y + 14, 3, 5);
    }
  }
  box('#1a1629', 0, 204, w, 68);
  box('#131022a0', 0, 220, w, 52);
}

// Gothic firing-bay lancets with smoked panes, broken glass, and soot-stained piers.
function lancet({ box, line, shape, oval }, x, top, bottom, dim = false) {
  const outer = dim ? '#3c2938' : '#4a3240';
  const mid = dim ? '#58333e' : '#6b3b42';
  const pane = dim ? '#7c4b47' : '#9b604e';
  for (const [r, c] of [[42, ink], [39, outer], [36, ink], [31, '#3b2534'], [28, mid], [24, pane]]) {
    shape(c, x, top + (42 - r), x + r, top + 58, x + r, bottom, x - r, bottom, x - r, top + 58);
  }
  for (let i = -2; i <= 2; i++) {
    const a = x + i * 10;
    box('#3a2232', a - 1, top + 20 + Math.abs(i) * 14, 3, bottom - top - 20 - Math.abs(i) * 14);
    line('#c08556', 1, a + 2, top + 52 + Math.abs(i) * 8, a + 2, bottom - 26);
  }
  for (let j = 0; j < 5; j++) {
    const y = top + 52 + j * 22;
    if (y >= bottom - 8) break;
    const span = Math.min(24, 10 + j * 6);
    line('#2f1c2b', 1, x - span, y, x + span, y);
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 10;
      if (Math.abs(i) * 10 > span) continue;
      if ((x + i * 5 + j * 3) % 6 === 0)
        shape('#251526', a + 2, y, a + 8, y, a + 7, y + 16, a + 4, y + 8, a + 2, y + 13);
      line('#582c38', 1, a + 2, y + 2, a + 6, y + 10, a + 2, y + 18);
    }
  }
  for (const d of [-1, 1]) {
    const a = x + d * 39;
    box('#2b1e31', a - 3, top + 46, 6, bottom - top - 46);
    box('#7d514c', a - 1, top + 52, 1, bottom - top - 62);
    for (let i = 0; i < 3; i++) {
      box(ink, a - 5, top + 72 + i * 28, 11, 4);
      oval(brass[2], a, top + 73 + i * 28, 1);
    }
  }
  shape('#f3a9591d', x - 9, top + 34, x + 13, top + 34, x - 22, bottom, x - 68, bottom);
}

// Recessed drainage troughs along the baseboard (painted behind the bench & fixtures).
function baseboard({ box }) {
  box('#121022', 0, 224, 960, 48);
  for (let x = 16; x < 940; x += 34) {
    box('#1e1a2c', x, 221, 26, 51);
    box(ink, x + 3, 224, 20, 42);
    for (let j = 0; j < 4; j++) box('#2b2333', x + 5, 227 + j * 7, 16, 2);
  }
}

// Ballistic hide-and-wax witness tablet; each one bears different damage and wear.
function witnessPlate({ box, oval, line, shape }, x, y, variant) {
  const drop = variant === 1 ? 5 : 0;
  const yy = y + drop;
  // Suspension chains to the overhead rail (variant 1 hangs crooked on one snapped chain).
  line(ink, 2, x - 11, y - 15, x - 11, yy);
  box(brass[2], x - 12, yy - 3, 3, 3);
  if (variant === 1) {
    line(ink, 2, x + 11, y - 15, x + 13, y - 6);
    box(brass[2], x + 10, yy - 2, 3, 2);
  } else {
    line(ink, 2, x + 11, y - 15, x + 11, yy);
    box(brass[2], x + 10, yy - 3, 3, 3);
  }
  box(ink, x - 16, yy, 33, 56);
  box(iron[2], x - 15, yy + 1, 31, 54);
  box(ink, x - 13, yy + 3, 27, 50);
  box(skin[1], x - 12, yy + 4, 25, 48);
  box(skin[2], x - 11, yy + 5, 22, 44);
  // Stitched hide seam along the edge.
  for (let s = 0; s < 5; s++) {
    box(ink, x - 12, yy + 8 + s * 9, 3, 1);
    box(ink, x + 10, yy + 8 + s * 9, 3, 1);
  }
  // Concentric scoring rings pressed into the hide.
  oval(ink, x, yy + 27, 10, 12);
  oval(cloth[2], x, yy + 27, 8, 10);
  oval(skin[3], x, yy + 27, 5, 6);
  if (variant === 2) {
    // Blown-out center tear with dark cavity and bone-white frayed hide.
    shape(voidColor, x - 5, yy + 24, x + 2, yy + 21, x + 6, yy + 28, x + 1, yy + 34, x - 4, yy + 31);
    line(bone, 1, x - 5, yy + 24, x - 2, yy + 21, x + 4, yy + 22);
    line(gut[2], 2, x, yy + 33, x - 1, yy + 46, x + 1, yy + 52);
  } else {
    oval(gut[1], x, yy + 27, 2, 3);
  }
  // Corner iron rivets.
  for (const dx of [-13, 11]) for (const dy of [3, 49]) {
    box(ink, x + dx, yy + dy, 3, 3);
    box(brass[3], x + dx, yy + dy, 1, 1);
  }
  // Asymmetric bullet punctures weeping dark ichor downward.
  const holes = variant === 0
    ? [[-6, 13], [5, 20], [-2, 27], [6, 34], [-5, 40]]
    : variant === 1
    ? [[-4, 16], [3, 24], [-6, 30], [2, 38], [7, 15]]
    : [[-7, 14], [6, 18], [-6, 36], [5, 41]];
  for (let i = 0; i < holes.length; i++) {
    const [dx, dy] = holes[i];
    const hx = x + dx, hy = yy + dy;
    oval(gut[2], hx, hy, 2);
    box(voidColor, hx - 1, hy - 1, 2, 2);
    box(bone, hx - 1, hy - 2, 1, 1);
    if (i % 2 === 0) line(gut[1], 1, hx, hy + 1, hx, hy + 7 + (i * 3 + variant * 2) % 8);
  }
}

// Left-side firing gallery (with open sky arcade), inspector's proving bench, and pistol shrine.
function firingBay(p) {
  const { box, line, oval, shape, post, wheel } = p;
  // Open industrial bays let the parallax dusk sky and receding range towers breathe
  // behind the upper drop from A3, framed by dark masonry spandrels and iron piers.
  box('#171426', 0, 0, 108, 224);
  box('#171426', 368, 0, 92, 224);
  box('#171426', 104, 154, 270, 72);
  // Pointed iron-ribbed open bay arches looking out onto the smoke skyline.
  for (const x of [174, 298]) {
    shape('#171426', x - 68, 0, x + 68, 0, x + 68, 56, x + 52, 56, x, 10, x - 52, 56, x - 68, 56);
    line(ink, 4, x - 54, 58, x, 10, x + 54, 58);
    line(iron[2], 2, x - 54, 57, x, 10, x + 54, 57);
    line(brass[2], 1, x - 48, 58, x, 15, x + 48, 58);
  }
  // Receding steel girder & hanging acoustic baffles in the open firing bay.
  box(ink, 106, 152, 268, 9);
  box(iron[2], 106, 153, 268, 2);
  box(brass[2], 106, 158, 268, 1);
  for (const [bx, by] of [[156, 26], [274, 24]]) {
    line(ink, 2, bx + 6, 0, bx + 6, by);
    line(ink, 2, bx + 42, 0, bx + 42, by);
    box(ink, bx, by, 48, 12);
    box(iron[1], bx + 2, by + 2, 44, 8);
    box(iron[3], bx + 2, by + 2, 44, 1);
    for (let k = 0; k < 5; k++) box(voidColor, bx + 6 + k * 8, by + 5, 4, 3);
  }

  // Three asymmetric bullet-pocked hide witness tablets hung across the lower range bay.
  line(ink, 4, 134, 128, 302, 128);
  line(brass[2], 1, 134, 127, 302, 127);
  witnessPlate(p, 168, 143, 0);
  witnessPlate(p, 214, 143, 1);
  witnessPlate(p, 260, 143, 2);

  // Hanging leather-and-iron ear defenders on a peg left of the bench.
  box(ink, 136, 184, 5, 4);
  box(brass[3], 137, 185, 3, 1);
  line(ink, 3, 138, 187, 132, 195, 133, 203);
  line(ink, 3, 138, 187, 144, 195, 143, 203);
  line(iron[3], 1, 138, 187, 133, 195);
  line(iron[3], 1, 138, 187, 143, 195);
  oval(ink, 133, 204, 4, 5);
  oval(cloth[2], 133, 204, 2, 3);
  oval(ink, 143, 204, 4, 5);
  oval(cloth[2], 143, 204, 2, 3);

  // Inspector's iron proving bench, stool, brass barrel-vise, ammo crates, and shell pile.
  // Inspector's three-legged iron stool (left of the bench).
  box(ink, 122, 232, 24, 5);
  box(brass[2], 123, 233, 22, 2);
  line(ink, 3, 126, 237, 121, 256);
  line(ink, 3, 142, 237, 147, 256);
  line(iron[2], 1, 126, 237, 121, 256);
  line(iron[2], 1, 142, 237, 147, 256);
  box(iron[1], 125, 245, 18, 2);
  // Heavy proving table.
  box(ink, 156, 214, 138, 8);
  box(iron[2], 158, 215, 134, 2);
  box(brass[2], 158, 217, 134, 2);
  for (const x of [162, 222, 284]) {
    box(ink, x, 222, 7, 34);
    box(iron[2], x + 1, 222, 2, 34);
  }
  line(ink, 3, 168, 224, 222, 251);
  line(ink, 3, 222, 224, 168, 251);
  line(iron[2], 1, 168, 224, 222, 251);
  // Brass barrel-caliper & proving clamp mounted on top of the bench.
  box(ink, 196, 200, 28, 15);
  box(brass[1], 198, 202, 24, 11);
  box(brass[3], 198, 202, 24, 2);
  wheel(brass, 202, 208, 4);
  wheel(brass, 218, 208, 4);
  line(ink, 4, 188, 204, 238, 204);
  line(iron[3], 1, 189, 203, 237, 203);
  // Stacked iron ammo crates with chalk tally marks.
  for (const [cx, cy] of [[244, 243], [262, 243], [251, 230]]) {
    box(ink, cx, cy, 17, 13);
    box(iron[1], cx + 1, cy + 1, 15, 11);
    box(iron[3], cx + 1, cy + 1, 15, 1);
    for (let k = 0; k < 4; k++) box(bone, cx + 4 + k * 2, cy + 4, 1, 4);
  }
  // Overflowing spent brass casing tray & gleaming floor scatter.
  shape(ink, 172, 244, 198, 237, 218, 244, 222, 256, 168, 256);
  shape(brass[1], 175, 246, 198, 240, 215, 246, 218, 255, 171, 255);
  for (let i = 0; i < 34; i++) {
    const sx = 158 + (i * 17) % 136, sy = 244 + (i * 7) % 11;
    box(i % 3 ? brass[2] : glint, sx, sy, 3, 1);
  }
  for (const [sx, sy] of [[417, 253], [423, 252], [456, 253], [461, 251]])
    box(brass[3], sx, sy, 3, 1);

  // Sidearm Proving Shrine beneath the central hanging column (framing the Pistol at x=440).
  post(iron, 404, 140, 12, 118);
  post(iron, 464, 140, 12, 118);
  shape(ink, 408, 144, 472, 144, 472, 256, 408, 256);
  shape('#1a1426', 414, 150, 466, 150, 466, 254, 414, 254);
  // Etched brass sighting reticle behind the pistol stand.
  oval(brass[1], 440, 214, 21);
  oval('#1a1426', 440, 214, 19);
  oval(brass[2], 440, 214, 12);
  oval('#1a1426', 440, 214, 11);
  line(brass[1], 1, 416, 214, 464, 214);
  line(brass[1], 1, 440, 172, 440, 246);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    box(brass[3], 440 + Math.cos(a) * 19, 214 + Math.sin(a) * 19, 2, 2);
  }
  // Hooded overhead inspection lamp fixture.
  line(ink, 3, 440, 140, 440, 152);
  shape(ink, 428, 151, 452, 151, 456, 160, 424, 160);
  shape(brass[2], 430, 152, 450, 152, 453, 158, 427, 158);
  box(glint, 434, 158, 12, 2);
}

// Right-side colonnade, bullet-pocked backstop, and motorized return rail.
function targetRange(p) {
  const { box, line, post, wheel } = p;
  box('#151323', 454, 0, 506, 224);
  for (const x of [524, 636, 748]) lancet(p, x, 34, 224, true);
  // Bullet-scarred steel backstop plates along the lower half.
  for (let x = 474; x < 774; x += 48) {
    box(ink, x, 178, 44, 46);
    box(iron[1], x + 2, 180, 40, 42);
    box(iron[2], x + 2, 180, 40, 2);
    for (let k = 0; k < 5; k++) {
      const px = x + 7 + (k * 13 + x) % 28, py = 186 + (k * 11) % 30;
      box(voidColor, px, py, 3, 2);
      box(iron[3], px, py - 1, 2, 1);
      line(gut[1], 1, px + 1, py + 2, px + 1, py + 7);
    }
  }
  // Heavy riveted piers framing both halves of the range.
  for (const x of [104, 374, 454, 756, 926]) {
    post(iron, x - 9, 0, 19, 258);
    for (let i = 0; i < 3; i++) {
      const y = 78 + i * 54;
      box(ink, x - 14, y, 29, 8);
      box(brass[2], x - 12, y + 1, 25, 1);
      for (const d of [-1, 1]) wheel(brass, x + d * 9, y + 4, 3);
    }
  }
  // Motorized overhead target return rail (x = 448..818, y = 26..42).
  box(ink, 446, 26, 374, 15);
  box(brass[2], 448, 27, 370, 2);
  box(iron[2], 448, 38, 370, 2);
  for (let x = 452; x < 812; x += 16) box(iron[1], x, 31, 11, 5);
  for (const x of [468, 578, 688, 796]) {
    box(ink, x - 5, 14, 11, 24);
    wheel(iron, x, 34, 11);
    wheel(brass, x, 34, 6);
  }
}

// The Colossal Pleading Witness: a flayed-and-shrouded giant bolted into a toothed
// reliquary target wheel at the end of the range.
function witness(p) {
  const { box, line, oval, shape, tendon, wheel } = p;
  const cx = 830, cy = 166;

  // Giant toothed iron-and-brass backstop reliquary wheel.
  for (const [r, c] of [
    [76, ink], [73, brass[1]], [70, ink], [65, brass[2]],
    [62, '#2a1a2d'], [55, ink], [52, brass[3]], [50, '#211223'], [44, voidColor],
  ]) oval(c, cx, cy, r);
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24;
    const x = r => cx + Math.cos(a) * r, y = r => cy + Math.sin(a) * r;
    line(i % 2 ? brass[1] : brass[2], 2, x(64), y(64), x(55), y(55));
    line(i % 3 ? '#411c2f' : '#6e2c39', 1, x(49), y(49), x(24), y(24));
    if (i % 4 === 0) wheel(brass, x(69), y(69), 4);
  }
  // Heavy chains bolting the wheel and shoulders into the upper-right steel mass.
  for (const [x0, y0, x1, y1] of [[784, 140, 766, 94], [858, 134, 876, 90], [872, 152, 912, 136]]) {
    line(ink, 5, x0, y0, x1, y1);
    line(iron[3], 1, x0, y0 - 1, x1, y1 - 1);
  }

  // Tattered dark-crimson penitent mantle falling behind the lower-right dais.
  shape(ink, 772, 152, 796, 134, 862, 136, 886, 162, 898, 256, 764, 256);
  shape(cloth[1], 777, 155, 799, 138, 859, 140, 881, 165, 891, 256, 772, 256);
  for (let i = 0; i < 7; i++) {
    const x = 782 + i * 16;
    line(cloth[2], 3, x, 148 + (i % 2) * 5, x - 3 + i, 198, x - 5 + i * 2, 252);
    line(cloth[3], 1, x + 1, 152, x - 1 + i, 192);
  }

  // Broad flayed shoulders and torso tendons.
  tendon(skin, 794, 154, 16, 816, 146, 18, 846, 148, 17, 868, 160, 14);
  tendon(skin, 804, 164, 20, 830, 180, 26, 854, 168, 18);
  for (let i = 0; i < 6; i++) {
    const y = 148 + i * 9;
    line(gut[1], 2, 788, y, 812, y + 6, 848, y + 6, 870, y);
    line(skin[3], 1, 792, y - 1, 808, y + 4);
    line(skin[3], 1, 852, y + 4, 866, y - 1);
  }
  // Curved exposed ivory ribs flaring around the pierced chest.
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = 158 + i * 9;
      line(ink, 4, cx + d * 12, y, cx + d * 28, y + 4, cx + d * 38, y + 11);
      line(bone, 2, cx + d * 13, y, cx + d * 28, y + 3, cx + d * 36, y + 9);
      line(gut[2], 1, cx + d * 14, y + 2, cx + d * 27, y + 6);
    }
    // Iron shoulder clamps biting into the collarbones (also seats the animated left arm cleanly).
    box(ink, cx + d * 34 - 6, 140, 13, 21);
    box(iron[2], cx + d * 34 - 5, 141, 11, 19);
    box(iron[3], cx + d * 34 - 5, 141, 11, 1);
    wheel(brass, cx + d * 34, 150, 5);
  }

  // Giant riveted bone-and-brass bullseye seal driven straight into his sternum.
  const tx = 830, ty = 181;
  for (const [r, c] of [
    [29, ink], [27, brass[2]], [25, ink], [23, bone], [21, skin[2]],
    [18, ink], [16, gut[2]], [14, gut[1]], [11, ink], [9, voidColor],
  ]) oval(c, tx, ty, r);
  // Ragged blown-out central gunshot cavern exposing spine vertebrae and wet torn viscera.
  shape(voidColor, tx - 10, ty - 7, tx - 3, ty - 12, tx + 6, ty - 10, tx + 11, ty - 2, tx + 8, ty + 9, tx - 3, ty + 12, tx - 11, ty + 4);
  // Exposed spine column receding inside the dark chest cavity.
  for (let i = 0; i < 4; i++) {
    const vy = ty - 7 + i * 5;
    box(skin[1], tx - 3, vy, 6, 4);
    box(bone, tx - 2, vy, 4, 2);
    box(gut[1], tx - 1, vy + 2, 2, 2);
  }
  // Asymmetric fractured rib shards jutting into the void rim.
  line(bone, 2, tx - 10, ty - 4, tx - 5, ty - 2);
  line(bone, 1, tx - 9, ty + 4, tx - 4, ty + 3);
  line(bone, 2, tx + 9, ty - 6, tx + 5, ty - 3);
  line(bone, 1, tx + 10, ty + 2, tx + 6, ty + 4);
  line(gut[3], 1, tx - 6, ty - 8, tx - 4, ty + 8);
  line(gut[2], 1, tx + 5, ty - 7, tx + 4, ty + 9);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    wheel(brass, tx + Math.cos(a) * 26, ty + Math.sin(a) * 26, 3);
  }
  for (const [dx, dy] of [[-14, -10], [13, -12], [-16, 8], [15, 10], [4, -18], [-7, 17]]) {
    oval(gut[1], tx + dx, ty + dy, 3);
    box(voidColor, tx + dx - 1, ty + dy - 1, 2, 2);
    line(gut[2], 1, tx + dx, ty + dy + 2, tx + dx - 1, ty + dy + 11);
  }
  for (let i = 0; i < 5; i++) {
    const sx = tx - 7 + i * 3;
    tendon(i % 2 ? gut : skin, sx, ty + 8, 2, sx - 2, ty + 21 + i * 2, 2, sx + 1, ty + 35 + i * 2, 1);
  }

  // Right arm & sculpted splayed hand: lowered cleanly below y=128 and left of x=912.
  tendon(skin, 864, 160, 10, 880, 168, 8, 894, 159, 6);
  line(gut[2], 1, 866, 159, 880, 166, 892, 158);
  box(ink, 887, 156, 12, 6);
  box(iron[2], 888, 157, 10, 4);
  box(brass[3], 889, 157, 8, 1);
  wheel(brass, 893, 159, 3);
  // Taut chain pulling the right wrist upward to the underside of the y=128 wall step.
  line(ink, 3, 893, 156, 898, 128);
  line(iron[3], 1, 893, 156, 898, 128);
  // Sculpted open right hand matching the raised left hand's anatomical weight.
  shape(ink, 889, 156, 886, 146, 891, 141, 901, 142, 906, 149, 903, 156);
  shape(skin[2], 891, 155, 889, 147, 893, 143, 900, 144, 904, 149, 901, 155);
  shape(skin[3], 892, 153, 891, 147, 896, 145, 900, 148, 897, 153);
  for (const [x0, y0, x1, y1, x2, y2] of [
    [890, 147, 884, 142, 881, 138],
    [892, 143, 889, 137, 887, 133],
    [896, 142, 896, 136, 896, 132],
    [900, 144, 903, 138, 905, 135],
    [903, 149, 907, 146, 910, 143],
  ]) {
    tendon(skin, x0, y0, 2.5, x1, y1, 2, x2, y2, 1);
    box(bone, x1 - 1, y1 - 1, 2, 1);
    box(ink, x2 - 1, y2 - 1, 2, 2);
  }
  oval(gut[1], 896, 149, 3);
  box(brass[3], 895, 148, 2, 2);

  // Taut separated neck tendons & exposed trachea rings rising into the screaming jaw.
  shape(voidColor, 807, 134, 833, 134, 839, 150, 802, 150);
  for (let i = 0; i < 4; i++) {
    const ry = 136 + i * 3;
    box(skin[1], 814, ry, 11, 2);
    box(bone, 816, ry, 7, 1);
  }
  tendon(skin, 806, 151, 5, 810, 140, 4, 809, 132, 3);
  tendon(skin, 836, 151, 5, 831, 140, 4, 829, 132, 3);
  line(gut[2], 2, 815, 135, 814, 149);
  line(gut[2], 2, 824, 135, 826, 149);

  // Gaunt, carved skull & stretched skin of the agonized head (cx=818, cy=112, below y=80).
  shape(ink, 795, 114, 798, 94, 807, 84, 828, 84, 841, 96, 841, 119, 833, 131, 829, 141, 807, 140, 802, 131, 795, 122);
  shape(skin[1], 798, 114, 801, 95, 809, 87, 827, 87, 838, 98, 838, 118, 827, 138, 809, 137, 798, 122);
  shape(skin[2], 799, 111, 803, 95, 811, 88, 826, 89, 833, 100, 825, 112, 808, 116, 799, 118);
  // Highlighted gaunt cheekbones and brow ridge.
  shape(skin[3], 803, 98, 810, 89, 823, 89, 828, 95, 817, 96, 805, 101);
  shape(skin[3], 799, 115, 808, 114, 807, 120, 799, 121);
  shape(skin[3], 827, 114, 836, 116, 834, 121, 827, 119);
  line(bone, 1, 805, 94, 813, 89, 824, 90);
  // Cruel iron penance spikes bolted into the skull crown.
  for (const [sx, sy, tx0, ty0] of [[803, 90, 797, 81], [817, 86, 817, 78], [831, 90, 837, 81]]) {
    line(ink, 4, sx, sy, tx0, ty0);
    line(iron[3], 1, sx, sy, tx0, ty0);
    box(brass[2], sx - 2, sy - 1, 4, 3);
  }
  // Engraved brow sutures and hollow cheek furrows.
  line(ink, 1, 817, 86, 816, 98);
  for (let i = 0; i < 4; i++) box(bone, 814, 88 + i * 3, 5, 1);
  for (let i = 0; i < 5; i++) line(gut[1], 1, 801 + i * 5, 115, 799 + i * 5, 121);

  // Nailed iron-and-brass penance blindfold clamped across the eye sockets.
  shape(ink, 794, 102, 817, 97, 843, 103, 842, 114, 817, 110, 795, 113);
  shape(iron[1], 796, 104, 817, 99, 841, 105, 840, 112, 817, 108, 797, 111);
  line(iron[3], 1, 797, 104, 817, 99, 840, 105);
  line(brass[2], 1, 797, 110, 817, 107, 839, 111);
  for (const [rx, ry] of [[800, 107], [817, 103], [835, 108]]) {
    oval(ink, rx, ry, 3);
    box(brass[3], rx - 1, ry - 1, 2, 2);
  }
  // Weeping dark crimson streaks leaking from underneath the iron blindfold.
  for (const [tx0, ty0, len] of [[803, 111, 14], [809, 110, 17], [824, 109, 16], [831, 111, 12]]) {
    line(gut[2], 2, tx0, ty0, tx0 - 1, ty0 + Math.floor(len * 0.6), tx0, ty0 + len);
    box(gut[3], tx0, ty0 + 2, 1, 3);
  }
  // Hollow nasal notch above the screaming mouth.
  shape(voidColor, 815, 111, 819, 111, 820, 116, 814, 116);
  // Wide screaming mouth wired open by brass corner-hooks, with asymmetric broken teeth.
  shape(voidColor, 803, 121, 817, 118, 832, 121, 830, 137, 817, 140, 805, 136);
  // Dark wet tongue recessed in the lower throat.
  shape(gut[1], 809, 132, 817, 128, 825, 131, 824, 136, 810, 136);
  line(gut[3], 1, 812, 131, 818, 129, 822, 131);
  line(gut[2], 2, 803, 121, 817, 118, 832, 121);
  line(gut[2], 2, 805, 136, 817, 139, 830, 136);
  const topTeeth = [4, 5, 2, 5, 0, 4, 3];
  const botTeeth = [3, 4, 5, 0, 4, 3, 2];
  for (let i = 0; i < 7; i++) {
    const ux = 805 + i * 3.6;
    if (topTeeth[i]) {
      box(skin[2], ux, 120, 3, topTeeth[i]);
      box(bone, ux, 120, 2, Math.max(1, topTeeth[i] - 1));
    }
    if (botTeeth[i]) {
      box(skin[2], ux, 137 - botTeeth[i], 3, botTeeth[i]);
      box(bone, ux + 1, 137 - botTeeth[i], 2, Math.max(1, botTeeth[i] - 1));
    }
  }
  // Brass corner-hooks pulling the cheeks wide.
  for (const d of [-1, 1]) {
    const hx = 817 + d * 15;
    line(ink, 3, hx, 126, hx + d * 9, 124, hx + d * 13, 116);
    line(brass[3], 1, hx, 126, hx + d * 9, 124, hx + d * 13, 116);
    oval(brass[2], hx + d * 11, 117, 2);
  }
}

function sprite(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')));
  return canvas;
}

// The Witness's raised left arm and open pleading hand, animated with subtle tremor.
function raisedArm({ box, line, oval, shape, tendon, wheel }) {
  // Muscular forearm rising from the iron shoulder clamp (46, 97) -> elbow (27, 72) -> wrist (22, 36).
  tendon(skin, 46, 97, 10, 27, 72, 9, 22, 36, 6);
  line(bone, 1, 41, 95, 22, 70, 18, 37);
  line(gut[2], 2, 49, 94, 32, 70, 26, 38);
  // Exposed forearm sinew cords and dark crimson veins.
  line(gut[1], 1, 23, 39, 26, 56, 34, 78, 46, 97);
  for (let i = 0; i < 5; i++) {
    const y = 44 + i * 8;
    line(gut[1], 1, 20 + i, y, 27 + i, y - 3);
  }
  // Heavy iron wrist manacle, dangling snapped chain, and frayed penitent cloth strip.
  box(ink, 14, 32, 16, 7);
  box(iron[2], 15, 33, 14, 5);
  box(brass[3], 16, 33, 12, 1);
  wheel(brass, 22, 35, 3);
  shape(cloth[1], 24, 39, 30, 39, 33, 55, 29, 51, 26, 59, 23, 47);
  line(cloth[2], 1, 27, 40, 28, 53);
  for (let i = 0; i < 4; i++) {
    oval(ink, 14 - i * 2, 40 + i * 6, 3, 4);
    oval(iron[3], 14 - i * 2, 40 + i * 6, 1, 2);
  }
  // Huge pale skeletal-flesh open hand raised high in surrender/plea.
  shape(ink, 12, 33, 8, 22, 12, 14, 24, 13, 33, 19, 31, 31, 24, 34);
  shape(skin[2], 14, 31, 11, 22, 14, 16, 23, 15, 30, 20, 28, 30, 23, 32);
  shape(skin[3], 14, 29, 13, 21, 16, 17, 23, 17, 25, 25, 20, 29);
  const fingers = [
    [13, 24, 5, 19, 2, 13],
    [14, 17, 10, 9, 8, 3],
    [19, 15, 18, 7, 18, 1],
    [24, 16, 26, 8, 28, 2],
    [29, 20, 34, 14, 38, 10],
  ];
  for (const [x0, y0, x1, y1, x2, y2] of fingers) {
    tendon(skin, x0, y0, 3, x1, y1, 2, x2, y2, 1);
    box(bone, x1 - 1, y1 - 1, 2, 2);
    box(ink, x2 - 1, y2 - 1, 2, 2);
  }
  // Brass sighting nail pierced straight through the palm, weeping crimson.
  oval(gut[1], 21, 23, 4);
  oval(ink, 21, 23, 2);
  box(brass[3], 20, 22, 2, 2);
  line(gut[2], 1, 21, 25, 20, 31, 22, 39);
}

// Three distinct Blasphemous suspended proving targets riding the overhead return rail.
function targetBody(p, kind) {
  const { box, line, oval, shape, tendon, wheel } = p;
  const pale = ['#180e1f', '#4e2736', '#894e4c', '#c88c68'];

  // Overhead iron hook & suspension yoke.
  box(ink, 31, 0, 5, 13);
  box(brass[2], 32, 2, 2, 9);
  if (kind === 1) {
    // Crucified Husk: iron crossbeam with wired skeletal arms.
    line(ink, 5, 10, 29, 58, 29);
    line(iron[2], 2, 10, 28, 58, 28);
    for (const d of [-1, 1]) {
      line(ink, 2, 33, 6, 33 + d * 19, 28);
      line(iron[3], 1, 33, 6, 33 + d * 19, 28);
      tendon(pale, 33 + d * 8, 31, 4, 33 + d * 19, 30, 3, 33 + d * 25, 36, 2);
      box(brass[3], 33 + d * 20 - 1, 27, 3, 5);
    }
  } else {
    line(ink, 3, 33, 8, 22, 22);
    line(ink, 3, 33, 8, 44, 22);
    line(iron[3], 1, 33, 8, 23, 21);
    line(iron[3], 1, 33, 8, 43, 21);
  }

  // Bowed slumped torso & dangling legs in ragged penitent cloth.
  tendon(pale, 34, 54, 9, 31, 39, 10, 34, 25, 8);
  shape(ink, 22, 46, 44, 46, 47, 74, 38, 70, 31, 78, 23, 72, 19, 76);
  shape(cloth[1], 24, 48, 42, 48, 44, 71, 37, 67, 31, 74, 25, 69, 21, 72);
  line(cloth[2], 2, 28, 50, 27, 69);
  line(cloth[2], 2, 37, 50, 39, 66);
  const legA = kind === 1 ? [25, 76, 27, 90] : [22, 74, 18, 89];
  const legB = kind === 2 ? [41, 75, 45, 91] : [38, 73, 34, 88];
  for (const [ax, ay, bx, by] of [legA, legB]) {
    tendon(pale, 32, 60, 5, ax, ay, 3, bx, by, 2);
    box(ink, bx - 3, by - 1, 6, 4);
  }

  // Three completely distinct horrifying heads.
  if (kind === 0) {
    // Riveted iron penance cage mask with weeping eye-slit & hanging chains.
    const hx = 34, hy = 17;
    shape(ink, hx - 7, hy - 9, hx + 7, hy - 9, hx + 8, hy + 5, hx + 4, hy + 10, hx - 4, hy + 10, hx - 8, hy + 5);
    shape(iron[1], hx - 5, hy - 7, hx + 5, hy - 7, hx + 6, hy + 4, hx + 3, hy + 8, hx - 3, hy + 8, hx - 6, hy + 4);
    box(iron[3], hx - 5, hy - 7, 10, 1);
    box(voidColor, hx - 5, hy - 2, 10, 3);
    for (let i = -3; i <= 3; i += 2) box(iron[2], hx + i, hy - 2, 1, 3);
    box(brass[3], hx - 5, hy - 4, 2, 1);
    box(brass[3], hx + 3, hy - 4, 2, 1);
    line(gut[2], 2, hx - 1, hy + 1, hx - 1, hy + 12);
    line(gut[2], 1, hx + 2, hy + 1, hx + 3, hy + 10);
  } else if (kind === 1) {
    // Slumped gaunt skull tilted sharply sideways beneath a barbed iron yoke-crown.
    const hx = 28, hy = 20;
    // Barbed iron halo-yoke bolted behind the tilted neck.
    for (const [ax, ay, bx, by] of [[24, 14, 18, 8], [33, 12, 33, 4], [40, 15, 46, 9], [20, 22, 14, 20], [43, 22, 49, 20]]) {
      line(ink, 3, ax, ay, bx, by);
      line(brass[3], 1, ax, ay, bx, by);
    }
    oval(ink, 33, 19, 10, 9);
    oval(iron[1], 33, 19, 8, 7);
    oval(voidColor, 33, 19, 6, 5);
    // Tilted skeletal head hanging forward to the left.
    shape(ink, hx - 7, hy - 7, hx + 4, hy - 9, hx + 9, hy - 1, hx + 6, hy + 9, hx - 3, hy + 10, hx - 8, hy + 3);
    shape(pale[2], hx - 5, hy - 5, hx + 3, hy - 7, hx + 7, hy - 1, hx + 4, hy + 7, hx - 2, hy + 8, hx - 6, hy + 2);
    shape(bone, hx - 4, hy - 4, hx + 2, hy - 6, hx + 3, hy - 1, hx - 3, hy);
    // Deep hollow eye sockets & sagging jaw with exposed teeth.
    box(voidColor, hx - 5, hy - 1, 4, 3);
    box(voidColor, hx + 1, hy - 2, 4, 3);
    box(voidColor, hx - 3, hy + 4, 6, 4);
    for (let i = 0; i < 3; i++) box(bone, hx - 2 + i * 2, hy + 4, 1, 2);
    line(gut[2], 2, hx - 1, hy + 7, hx - 2, hy + 16);
  } else {
    // Tall pointed crimson capirote / penitent hood torn open across a muzzled jaw.
    const hx = 36, hy = 18;
    shape(ink, hx - 2, 2, hx + 6, 5, hx + 9, hy + 7, hx - 7, hy + 8, hx - 6, 10);
    shape(cloth[1], hx - 1, 4, hx + 4, 7, hx + 7, hy + 5, hx - 5, hy + 6, hx - 4, 11);
    line(cloth[3], 1, hx - 1, 5, hx - 3, 14, hx - 4, hy + 4);
    box(brass[2], hx - 4, hy - 1, 10, 2);
    oval(brass[2], hx + 2, hy + 4, 4);
    oval(voidColor, hx + 2, hy + 4, 2);
    line(gut[2], 2, hx + 2, hy + 7, hx + 4, hy + 17, hx + 1, hy + 24);
  }

  // Riveted concentric bullseye target bolted straight across the ribcage!
  const tx = 33, ty = 43;
  for (const [r, c] of [[15, ink], [13, brass[2]], [12, ink], [10, bone], [8, gut[2]], [6, ink], [4, voidColor]])
    oval(c, tx, ty, r);
  for (let i = 0; i < 4; i++) {
    const ry = ty - 6 + i * 4;
    line(bone, 1, tx - 9, ry, tx - 4, ry + 1);
    line(bone, 1, tx + 4, ry + 1, tx + 9, ry);
  }
  for (const [dx, dy] of [[-7, -5], [6, -6], [-6, 6], [7, 5], [0, 0]]) {
    box(voidColor, tx + dx - 1, ty + dy - 1, 3, 3);
    box(gut[3], tx + dx, ty + dy + 2, 1, 2);
  }
  line(gut[2], 2, tx - 2, ty + 4, tx - 4, ty + 18, tx - 3, ty + 28);
  line(gut[1], 1, tx + 3, ty + 6, tx + 4, ty + 20);
  if (kind !== 1) {
    tendon(pale, 22, 33, 4, 15, 48, 3, 18, 61, 2);
    tendon(pale, 44, 35, 4, 51, 49, 3, 47, 62, 2);
  }
  wheel(brass, tx, ty - 13, 3);
  box(brass[2], tx + 10, ty + 16, 5, 7);
  box(ink, tx + 12, ty + 18, 1, 3);
}

function makeTarget(kind) {
  const body = sprite(68, 98, p => targetBody(p, kind));
  const shadow = sprite(68, 98, ({ g, box }) => {
    g.drawImage(body, 0, 0);
    g.globalCompositeOperation = 'source-in';
    box(voidColor, 0, 0, 68, 98);
  });
  return { body, shadow };
}

function shrineBeam() {
  const canvas = makeCanvas(64, 98);
  const { shape, box } = pen(canvas.getContext('2d'));
  box(glint, 26, 0, 12, 2);
  shape('#ffca7226', 26, 2, 38, 2, 62, 97, 2, 97);
  shape('#ffe29c16', 28, 2, 36, 2, 46, 97, 18, 97);
  return canvas;
}

function hall(p) {
  baseboard(p);
  firingBay(p);
  targetRange(p);
  witness(p);
  // Subtle lower haze over the right backstop only so the proving bench stays crisp.
  for (let j = 0; j < 5; j++) p.box('#0e0c1e1c', 454, 184 + j * 10, 506, 88);
}

const targets = [];
let leftArm, lampCone;

function animate(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box, line, oval } = p;
  const m = provingMotion(f.world?.works?.roomT ?? t, f.opts.reduceMotion);

  // Pulsing warm amber inspection lamp cone framing the pistol stand.
  if (f.cam.x < 480) {
    lampCone ??= shrineBeam();
    g.globalAlpha = f.opts.reduceFlashes ? 1 : m.lamp;
    g.drawImage(lampCone, 408, 158);
    g.globalAlpha = 1;
  }

  // Right half: moving return rail, swaying Blasphemous targets, and the Witness's trembling hand.
  if (f.cam.x + f.view.w < 446) return;

  // Clip suspended targets cleanly inside the right return-rail bay.
  g.save();
  g.beginPath();
  g.rect(456, 26, 304, 198);
  g.clip();
  for (let x = 452 - Math.round(m.travel) % 16; x < 768; x += 16)
    box(brass[3], x, 33, 6, 1);

  const spacing = 108;
  const first = Math.floor(m.travel / spacing);
  for (let i = first; i < first + 5; i++) {
    const x = Math.round(502 + i * spacing - m.travel);
    const kind = ((i % 3) + 3) % 3;
    const sway = Math.round(2 * Math.sin(m.travel / 14 + i * 1.4) + 11 * m.jolt);
    const y = 50 + (i % 2) * 8 + Math.round(Math.abs(m.jolt) * 3);
    const { body, shadow } = targets[kind] ??= makeTarget(kind);
    g.save();
    g.translate(x + sway, y);
    g.globalAlpha = 0.24;
    g.drawImage(shadow, -22, 6);
    g.globalAlpha = 1;
    g.drawImage(body, -34, 0);
    g.restore();
    // Suspension chain & trolley roller on the overhead rail.
    line(ink, 3, x, 35, x + sway, y + 4);
    line(iron[3], 1, x, 35, x + sway, y + 4);
    oval(ink, x, 34, 7);
    oval(iron[2], x, 34, 5);
    oval(ink, x, 34, 3);
    box(brass[3], x - 1, 33, 3, 2);
  }
  g.restore();

  // Rotating brass spokes on the return-rail pulleys.
  for (const x of [468, 578, 688, 796]) {
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI * 0.5 - m.travel / 9;
      box(brass[3], x + Math.cos(a) * 6 - 1, 34 + Math.sin(a) * 6 - 1, 2, 2);
    }
  }

  // The Witness's raised left arm shivers upward when the winch catches; cap the shoulder bolt.
  leftArm ??= sprite(56, 108, raisedArm);
  const tremorX = Math.round(Math.sin(t * 17) * m.flinch * 1.6);
  const tremorY = -Math.round(m.flinch * 3);
  g.drawImage(leftArm, 738 + tremorX, 46 + tremorY);
  p.wheel(brass, 796, 150, 5);

  // Wet saliva/ichor strands trembling inside the Witness's screaming jaw.
  for (const [sx, sy] of [[810, 122], [817, 121], [824, 122]]) {
    line('#b87460', 1, sx, sy, sx + tremorX, sy + 7, sx, sy + 13);
    box(bone, sx, sy + 6, 1, 2);
  }

  // Falling rust & plaster dust from the jammed overhead rail pulley.
  if (m.dust < 0 || f.opts.particles === 'off' || f.opts.detail === 'low' || f.opts.reduceMotion) return;
  for (let j = 0; j < 20; j += f.opts.particles === 'reduced' ? 3 : 1) {
    const a = m.dust - (j % 5) / 18;
    if (a < 0 || a > 0.72) continue;
    box(j % 3 ? '#c69f8488' : '#7b5f58', 562 + (j * 47) % 190 - a * 18, 42 + a * a * (110 + j * 5), 1, j % 2 + 1);
  }
}

export default room(hall, animate, sky);
