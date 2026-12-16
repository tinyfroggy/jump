import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom/art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { hopperMotion } from '../astra/hopper.js';

const ink = '#0e0f1f', voidColor = '#070815';
const iron = [ink, '#202a3d', '#3a4b61', '#708491'];
const brass = [ink, '#4b2f38', '#8d5b44', '#cfa06b'];
const gut = ['#180d1e', '#441529', '#7d2638', '#bc514b'];
const skin = ['#1f1324', '#572d3e', '#92544f', '#bd886d'];
const cloth = [ink, '#292236', '#4a3d52', '#786878'];
const bone = '#dfd0ab', glint = '#ffe7ab';

// Cold storm-verdigris gulf behind the open gallery, lined with distant funnel silos.
function sky({ box, oval, line }, w, h) {
  box('#141c2c', 0, 0, w, h);
  for (const [y, c] of [[42, '#1f2d42'], [80, '#2e4557'], [118, '#4a6875'], [156, '#759291'], [196, '#a9b59e']])
    box(c, 0, y, w, h - y);
  oval('#d5d8bc', 268, 128, 42);
  oval('#a9b59e', 280, 138, 34);
  for (let i = 0; i < 26; i++)
    box('#d8e4cf33', (i * 89) % w, 74 + (i * 31) % 98, 10 + (i % 6) * 4, 1);
  // Distant silhouette funnel-silos and viaduct piers fading into mist.
  for (let i = 0; i < 36; i++) {
    const x = i * 17, y = 136 + (i * 43) % 58;
    box('#385060', x, y, 13, 150);
    box('#385060', x + 4, y - 16, 3, 18);
  }
  for (const [x, y] of [[36, 92], [122, 118], [218, 96], [312, 124], [408, 86], [496, 112]]) {
    box('#223044', x, y, 24, 190);
    box('#32485c', x + 2, y, 8, 188);
    box('#223044', x - 6, y + 8, 36, 5);
    for (let k = 0; k < 5; k++) box('#8ea7a1', x + 6, y + 18 + k * 14, 2, 4);
  }
  for (const [y0, y1] of [[112, 128], [164, 152]]) {
    line('#1e2a3c', 1, 0, y0, w * 0.52, y0 + 12, w, y1);
    for (let x = 28; x < w; x += 62) box('#1e2a3c', x, y0 + 8, 2, 14);
  }
  box('#141c2c', 0, 212, w, 60);
}

// A riveted cathedral-iron hopper housing clamped around a flayed anatomical throat.
function hopperShell(p, x, y, w, style) {
  const { box, line, oval, shape, tendon, wheel } = p;
  // Main outer riveted steel funnel tapering to the fleshy throat collar.
  shape(ink, x - w, 0, x + w, 0, x + w, 54, x + 31, y - 6, x - 31, y - 6, x - w, 54);
  shape(iron[1], x - w + 3, 0, x + w - 3, 0, x + w - 3, 52, x + 28, y - 8, x - 28, y - 8, x - w + 3, 52);
  // Fluted Gothic iron ribs converging downward toward the gullet.
  const ribs = w > 100 ? 4 : 2;
  for (let i = -ribs; i <= ribs; i++) {
    const tx = x + (i * (w - 10)) / (ribs + 0.4);
    const bx = x + i * (w > 100 ? 6 : 9);
    line(ink, 4, tx, 0, tx, 50, bx, y - 10);
    line(i % 2 ? iron[2] : iron[3], 1, tx - 1, 0, tx - 1, 50, bx - 1, y - 10);
  }
  // Heavy bolted collar band across the waist of the hopper.
  box(ink, x - w - 2, 42, w * 2 + 4, 18);
  box(iron[2], x - w, 44, w * 2, 5);
  box(brass[2], x - w, 50, w * 2, 2);
  for (let i = -2; i <= 2; i++) wheel(brass, x + i * Math.round(w * 0.36), 51, w > 100 ? 8 : 6);

  // Hydraulic tension chains flanking the hopper neck.
  for (const d of [-1, 1]) {
    const ax = x + d * Math.round(w * 0.68), bx = x + d * 30;
    line(ink, 5, ax, 54, bx, y - 14);
    line(iron[3], 1, ax, 54, bx, y - 14);
    wheel(iron, ax, 54, 7);
    // Swollen sinew braces gripping the iron lip.
    tendon(skin, x + d * Math.round(w * 0.34), y - 42, 8, x + d * 24, y - 10, 8, x + d * 28, y + 4, 5);
    line(gut[2], 1, x + d * Math.round(w * 0.34), y - 40, x + d * 24, y - 10);
  }

  // Distinct grotesque horror landmark built into each hopper's front casing.
  if (style === 'main') {
    // Screaming flayed reliquary bust & splayed ribcage welded into Hopper 1's shroud collar.
    const cy = 74;
    oval(ink, x, cy, 38, 40);
    oval('#181426', x, cy, 34, 36);
    oval(brass[1], x, cy, 31, 33);
    oval(voidColor, x, cy, 27, 29);
    for (const d of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const ry = cy - 18 + i * 7;
        line(ink, 4, x + d * 8, ry, x + d * 22, ry + 3, x + d * 27, ry + 9);
        line(bone, 2, x + d * 9, ry, x + d * 21, ry + 2, x + d * 25, ry + 7);
        line(gut[2], 1, x + d * 10, ry + 2, x + d * 20, ry + 5);
      }
    }
    // Gaunt sculpted skull-face clamped in a nailed iron brow-band.
    shape(ink, x - 14, cy - 16, x + 14, cy - 16, x + 16, cy + 4, x + 10, cy + 20, x - 10, cy + 20, x - 16, cy + 4);
    shape(skin[1], x - 12, cy - 14, x + 12, cy - 14, x + 14, cy + 3, x + 8, cy + 18, x - 8, cy + 18, x - 14, cy + 3);
    shape(skin[2], x - 10, cy - 12, x + 10, cy - 12, x + 11, cy, x - 11, cy);
    // Nailed iron visor-band across the eye sockets.
    box(ink, x - 15, cy - 8, 30, 8);
    box(iron[2], x - 13, cy - 6, 26, 4);
    box(brass[3], x - 11, cy - 5, 2, 2);
    box(brass[3], x + 9, cy - 5, 2, 2);
    box(brass[3], x - 1, cy - 5, 2, 2);
    // Weeping crimson tears & screaming jaw with asymmetric teeth.
    for (const dx of [-7, -3, 3, 7]) line(gut[2], 2, x + dx, cy, x + dx, cy + 10);
    shape(voidColor, x - 9, cy + 5, x + 9, cy + 5, x + 7, cy + 17, x - 7, cy + 17);
    for (let i = 0; i < 5; i++) {
      const tx = x - 7 + i * 3.5;
      box(bone, tx, cy + 5, 2, [3, 4, 2, 4, 3][i]);
      box(bone, tx, cy + 17 - [2, 3, 4, 2, 3][i], 2, [2, 3, 4, 2, 3][i]);
    }
    line(gut[2], 2, x - 3, cy + 16, x - 4, cy + 32);
    line(gut[2], 2, x + 4, cy + 16, x + 5, cy + 30);
  } else if (style === 'split') {
    // Hopper 3: torn iron plating exposing pulsing wet tendon-valves & brass rib-clamps.
    shape(voidColor, x - 16, y - 54, x + 16, y - 54, x + 12, y - 16, x - 12, y - 16);
    for (let i = -2; i <= 2; i++) {
      tendon(i % 2 ? gut : skin, x + i * 5, y - 52, 3, x + i * 4, y - 34, 4, x + i * 3, y - 14, 3);
    }
    for (const ry of [y - 44, y - 28]) {
      box(ink, x - 18, ry, 36, 5);
      box(brass[2], x - 16, ry + 1, 32, 2);
    }
  }

  // Lower iron sphincter-ring framing the animated fleshy gullet.
  box(ink, x - 32, y - 14, 64, 14);
  box(brass[1], x - 30, y - 12, 60, 10);
  box(brass[3], x - 30, y - 12, 60, 1);
  for (let i = -3; i <= 3; i++) {
    box(ink, x + i * 8 - 1, y - 10, 3, 6);
    box(bone, x + i * 8, y - 3, 2, 4);
  }
  box(voidColor, x - 24, y - 5, 48, 8);
}

// Left alcove human trace (BIBLE.md): warm locker booth with a neatly hung coat & cap.
function coatAlcove({ box, line, oval, shape }) {
  box('#141728', 16, 112, 84, 80);
  box(ink, 16, 114, 82, 78);
  box('#1b2033', 20, 118, 74, 74);
  for (let x = 22; x < 92; x += 14) box('#15192a', x, 118, 2, 74);
  // Shielded work-lamp casting warm light onto the Ring pickup at (56, 176).
  line(ink, 2, 56, 112, 56, 122);
  shape(ink, 46, 121, 66, 121, 70, 129, 42, 129);
  shape(brass[2], 48, 122, 64, 122, 67, 127, 45, 127);
  box(glint, 51, 127, 10, 2);
  // Small chalked shift-slate beside the pickup.
  box(ink, 25, 134, 18, 22);
  box('#242b3c', 27, 136, 14, 18);
  for (let i = 0; i < 4; i++) box(bone, 29, 139 + i * 4, 8 - (i % 2) * 3, 1);
  // Neatly hung inspector's coat & brimmed cap on a brass peg (x = 82, y = 136..186).
  box(ink, 80, 132, 6, 4);
  box(brass[3], 81, 133, 4, 2);
  // Cap perched atop the peg.
  shape(ink, 74, 133, 83, 127, 91, 133, 92, 137, 73, 137);
  shape(cloth[2], 76, 133, 83, 129, 89, 133, 89, 135, 76, 135);
  // Coat shoulders, lapels, folded sleeves, and brass buttons.
  shape(ink, 75, 138, 89, 138, 93, 152, 91, 184, 74, 184, 72, 152);
  shape(cloth[1], 77, 140, 87, 140, 90, 153, 89, 182, 76, 182, 75, 153);
  shape(cloth[2], 77, 141, 82, 141, 82, 181, 77, 181);
  line(cloth[3], 1, 78, 141, 78, 179);
  line(ink, 1, 83, 143, 83, 182);
  for (let i = 0; i < 4; i++) oval(brass[3], 85, 149 + i * 7, 1);
}

// Recessed shredder housing behind the fire-tipped spike comb (cols 6..20, y = 192..256).
function combHousing({ box, line }) {
  box('#101322', 96, 192, 240, 64);
  box(ink, 96, 194, 240, 8);
  box(iron[2], 96, 195, 240, 2);
  for (let x = 104; x < 332; x += 28) {
    box('#191f30', x, 202, 22, 48);
    box(voidColor, x + 3, 205, 16, 40);
    line(gut[1], 1, x + 9, 205, x + 9, 244);
  }
}

function sprite(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')));
  return canvas;
}

// Half-swallowed shrouded worker protruding from Hopper 2's wet gullet (x = 552).
function cloggedVictim({ box, line, shape, tendon }) {
  // Trailing legs, torn shroud, and grasping skeletal hand reaching out of the maw.
  tendon(skin, 20, 4, 7, 14, 24, 5, 10, 46, 3);
  tendon(skin, 30, 4, 7, 36, 26, 5, 39, 48, 3);
  shape(ink, 12, 0, 38, 0, 40, 28, 31, 24, 24, 34, 15, 26, 10, 30);
  shape(cloth[1], 14, 0, 36, 0, 38, 25, 30, 21, 24, 30, 17, 23, 12, 26);
  line(cloth[2], 1, 19, 2, 18, 22);
  line(cloth[2], 1, 30, 2, 32, 21);
  // Heavy work boots dangling down.
  box(ink, 6, 45, 9, 7);
  box(iron[2], 7, 46, 7, 3);
  box(ink, 35, 47, 9, 7);
  box(iron[2], 36, 48, 7, 3);
  // One gaunt skeletal arm hanging down between the legs.
  tendon(skin, 25, 10, 4, 24, 30, 3, 22, 44, 2);
  for (let i = 0; i < 4; i++) line(bone, 1, 20 + i, 44, 19 + i * 2, 50);
  line(gut[2], 2, 22, 2, 21, 20, 22, 34);
}

// Inverted bound penitent hanging from Hopper 4 above the drop into A8 (x = 872).
function invertedBurden({ box, line, oval, shape, tendon }) {
  // Suspension chain descending from the hopper throat into ankle irons.
  line(ink, 3, 26, 0, 26, 20);
  line(iron[3], 1, 26, 0, 26, 20);
  box(ink, 17, 16, 19, 6);
  box(brass[2], 18, 17, 17, 2);
  // Upside-down bound legs, rib-strapped torso, and drooping shrouded head.
  tendon(skin, 21, 20, 5, 19, 36, 6, 24, 52, 8);
  tendon(skin, 31, 20, 5, 33, 36, 6, 28, 52, 8);
  shape(ink, 14, 32, 38, 32, 36, 60, 16, 60);
  shape(cloth[1], 16, 34, 36, 34, 34, 58, 18, 58);
  for (let i = 0; i < 4; i++) {
    line(ink, 3, 15, 38 + i * 6, 37, 40 + i * 6);
    line(brass[2], 1, 16, 37 + i * 6, 36, 39 + i * 6);
  }
  // Inverted blindfolded gaunt head, trailing shroud strips, and dangling skeletal arms.
  shape(ink, 19, 59, 33, 59, 35, 70, 29, 77, 23, 77, 17, 70);
  shape(skin[2], 21, 61, 31, 61, 32, 69, 28, 75, 24, 75, 20, 69);
  box(iron[1], 19, 66, 14, 4);
  box(brass[3], 21, 67, 2, 2);
  box(brass[3], 29, 67, 2, 2);
  box(voidColor, 23, 62, 6, 3);
  box(bone, 24, 62, 1, 2);
  box(bone, 27, 62, 1, 2);
  line(gut[2], 2, 26, 70, 26, 83);
  line(cloth[2], 1, 21, 72, 19, 84);
  line(cloth[2], 1, 31, 72, 33, 83);
  tendon(skin, 18, 54, 4, 13, 68, 3, 15, 81, 2);
  tendon(skin, 34, 54, 4, 39, 68, 3, 36, 81, 2);
}

function gallery(p) {
  const { box, line, post } = p;
  // Open industrial bay with heavy iron framing columns and rear catwalk girders.
  for (const x of [108, 352, 488, 632, 792, 944]) post(iron, x - 8, 0, 17, 256);
  box(ink, 96, 172, 850, 7);
  box(iron[2], 96, 173, 850, 2);
  for (let x = 112; x < 936; x += 28) line(iron[1], 1, x, 172, x + 14, 156);
  coatAlcove(p);
  combHousing(p);
  // Four monumental breathing iron-and-flesh hoppers aligned to the room's ceiling mass.
  hopperShell(p, 228, 134, 134, 'main');
  hopperShell(p, 552, 148, 68, 'clogged');
  hopperShell(p, 712, 134, 64, 'split');
  hopperShell(p, 872, 158, 72, 'drop');
}

let clogged, burden;

// Baked petal/comb frames (F3): the pose parameters are already quantized to small integers
// (drop, spread, per-tendon sway), so each distinct pose is drawn once to a sprite and
// blitted per frame instead of scan-converting hundreds of fillRects every frame. Sprites
// are drawn in hopper-local coordinates (origin at PETAL_OX/PETAL_OY) with the same pen
// calls as the old live path, so the pixels are identical.
const PETAL_W = 72, PETAL_H = 44, PETAL_OX = 36, PETAL_OY = 12;
const petalCache = new Map();
const combCache = new Map();
function drawPetals(p, hx, hy, count, drop, spread, sws) {
  // Dark hollow gullet cavity behind the flexing flesh-petals.
  p.shape(voidColor, hx - 22, hy - 4, hx + 22, hy - 4, hx + 16 + spread, hy + 10 + drop, hx - 16 - spread, hy + 10 + drop);
  for (let i = -count; i <= count; i++) {
    const a = hx + i * (count > 3 ? 6 : 7);
    const len = 11 + ((Math.abs(i) * 3) % 5) + drop - Math.abs(i);
    const tipX = a - Math.sign(i) * (3 + Math.round(spread * 0.5)) + sws[i + count];
    p.tendon(i % 2 ? gut : skin, a, hy - 3, 4, a + Math.sign(i) * 2, hy + Math.round(len * 0.55), 3, tipX, hy + len, 1);
  }
}
function petalSprite(count, drop, spread, sws) {
  const key = `${count}|${drop}|${spread}|${sws.join(',')}`;
  let c = petalCache.get(key);
  if (!c) {
    c = sprite(PETAL_W, PETAL_H, p => drawPetals(p, PETAL_OX, PETAL_OY, count, drop, spread, sws));
    petalCache.set(key, c);
    while (petalCache.size > 256) petalCache.delete(petalCache.keys().next().value);
  }
  return c;
}
// Comb rollers for one phase (0..15): the strip x=96..336, y=226..238 behind the spike bed.
function combSprite(phase) {
  let c = combCache.get(phase);
  if (!c) {
    c = sprite(240, 12, p => {
      for (let x = 100 - phase; x < 332; x += 16) {
        if (x < 96) continue;
        p.box(iron[1], x - 96, 0, 8, 12);
        p.box(iron[3], x - 96, 0, 6, 2);
      }
    });
    combCache.set(phase, c);
  }
  return c;
}

function animate(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box, line, oval } = p;
  const m = hopperMotion(f.world?.works?.roomT ?? t, f.opts.reduceMotion);

  // Rotating iron comb rollers turning slowly behind the fire-tipped spike bed.
  if (f.cam.x < 380) {
    const phase = Math.floor(m.comb) % 16;
    g.drawImage(combSprite(phase), 96, 226);
  }

  // Animated curved organic sphincter-petals & dripping sinew fangs beneath each hopper throat.
  const specs = [
    [228, 134, 4, 0],
    [552, 148, 3, 1.3],
    [712, 134, 3, 2.5],
    [872, 158, 3, 3.8],
  ];
  for (const [hx, hy, count, offset] of specs) {
    if (hx + 50 < f.cam.x || hx - 50 > f.cam.x + f.view.w) continue;
    const localBreath = f.opts.reduceMotion ? 0 : 0.5 + 0.5 * Math.sin(m.breath * Math.PI + offset);
    const drop = Math.round(localBreath * 6);
    const spread = Math.round(localBreath * 4);
    const sws = [];
    for (let i = -count; i <= count; i++) sws.push(Math.round(m.sway * 2 + Math.sin(offset + i * 1.1) * localBreath * 2));
    g.drawImage(petalSprite(count, drop, spread, sws), hx - PETAL_OX, hy - PETAL_OY);
    // Wet dripping ichor drop falling when a hopper exhales.
    if (m.drip >= 0 && f.opts.particles !== 'off' && f.opts.detail !== 'low') {
      const dy = Math.round(m.drip * m.drip * 78);
      box(gut[3], hx + Math.round(Math.sin(offset) * 10), hy + 12 + dy, 2, 4);
      box(bone, hx + Math.round(Math.sin(offset) * 10), hy + 12 + dy, 1, 1);
    }
  }

  // Right-side swaying victims protruding from Hopper 2 and Hopper 4.
  if (f.cam.x + f.view.w >= 500) {
    clogged ??= sprite(52, 58, cloggedVictim);
    const sw2 = Math.round(m.sway * 3);
    g.drawImage(clogged, 526 + sw2, 146);

    burden ??= sprite(54, 86, invertedBurden);
    const sw4 = Math.round(m.sway * 4);
    line(ink, 3, 872, 156, 872 + sw4, 166);
    g.drawImage(burden, 845 + sw4, 162);
    oval(gut[2], 872, 158, 8, 3);
  }
}

export default room(gallery, animate, sky);
