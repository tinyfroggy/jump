import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom-art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { liftMotion } from '../astra/lift.js';

const ink = '#0e0f20', voidColor = '#070816';
const iron = [ink, '#23263b', '#41445c', '#7b7c8e'];
const brass = [ink, '#4f3039', '#995f43', '#dca368'];
const furnace = ['#261425', '#5a2534', '#9e443d', '#e48d53'];
const skin = ['#1f1224', '#582c3d', '#935450', '#c08a6d'];
const gut = ['#170d1e', '#431428', '#7d2437', '#bc5149'];
const cloth = [ink, '#271a2d', '#49293e', '#764351'];
const bone = '#e4cba0', glint = '#ffe6a8';

// Vertical district crossfade sky: blazing Vertebrae furnace haze above, cold steel Intake below.
function sky({ box, oval, line }, w, h) {
  const bands = [
    [0, '#4a2639'], [48, '#733845'], [96, '#a5564c'], [140, '#6e4551'],
    [186, '#40384e'], [240, '#2a3048'], [310, '#1e283e'], [370, '#171f34'],
  ];
  box('#171f34', 0, 0, w, h);
  for (const [y, c] of bands) if (y < h) box(c, 0, y, w, Math.min(64, h - y));
  // Furnace sun-slit glowing from the Vertebrae breach on the upper right.
  oval('#e8995d', w - 42, 86, 68, 86);
  oval('#f5c07d', w - 26, 86, 38, 52);
  // Endless receding vertical hoist shafts and distant catwalks.
  for (let i = 0; i < 24; i++) {
    const x = 10 + i * 20, top = (i * 43) % 120;
    box(i % 2 ? '#23293e' : '#2d3247', x, top, 14, h - top);
    box('#191d30', x + 2, top, 5, h - top);
    for (let y = top + 16; y < h; y += 22)
      box(y < 140 ? '#d88b5a' : '#6d8190', x + 9, y, 2, 5);
  }
  for (let y = 78; y < h; y += 84) {
    line('#1c2034', 2, 0, y, w, y + 18);
    for (let x = 24; x < w; x += 48) box('#1c2034', x, y + 6, 1, 12);
  }
}

// Heavy cathedral drive-sheave with toothed rim, iron spokes, and brass hubs.
function sheave({ box, line, oval, wheel }, cx, cy, r) {
  for (const [f, c] of [[1, ink], [0.95, brass[2]], [0.89, ink], [0.82, iron[2]], [0.76, voidColor]])
    oval(c, cx, cy, Math.round(r * f));
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const x = k => cx + Math.cos(a) * r * k, y = k => cy + Math.sin(a) * r * k;
    if (i % 3 === 0) {
      line(ink, 5, x(0.28), y(0.28), x(0.78), y(0.78));
      line(iron[2], 2, x(0.28), y(0.28), x(0.78), y(0.78));
    }
    if (i % 2 === 0) box(brass[3], x(0.88) - 1, y(0.88) - 1, 2, 2);
  }
  wheel(iron, cx, cy, Math.round(r * 0.36));
  wheel(brass, cx, cy, Math.round(r * 0.22));
}

// Top-right furnace louvre opening toward District B (The Vertebrae).
function vertebraeBreach({ box, line, shape, wheel }) {
  shape(ink, 314, 48, 480, 18, 480, 246, 314, 232);
  shape(furnace[0], 320, 54, 480, 24, 480, 240, 320, 226);
  // Slatted glowing furnace louvres pouring warm Vertebrae light westward.
  for (let i = 0; i < 7; i++) {
    const y0 = 60 + i * 24, y1 = 34 + i * 28;
    shape(furnace[1], 324, y0, 480, y1, 480, y1 + 16, 324, y0 + 14);
    shape(furnace[2], 328, y0 + 2, 480, y1 + 2, 480, y1 + 11, 328, y0 + 10);
    line(furnace[3], 2, 330, y0 + 4, 478, y1 + 4);
  }
  // Heavy vertical iron blast-mullions bolted across the breach.
  for (const x of [336, 378, 420, 462]) {
    box(ink, x - 4, 34, 9, 206);
    box(iron[1], x - 2, 34, 4, 206);
    box(brass[2], x - 2, 34, 1, 206);
    for (let y = 66; y < 220; y += 46) wheel(brass, x, y, 3);
  }
  shape('#ffaa581c', 324, 58, 476, 30, 310, 252, 210, 252);
}

// Operator's call board, numbered bell pulls, and warm lantern beside the locked lift gate.
function operatorPost({ box, line, oval, shape }) {
  box(ink, 38, 166, 62, 88);
  box(iron[1], 40, 168, 58, 84);
  box(iron[2], 40, 168, 58, 2);
  // Numbered brass signal plates (3 floors).
  for (let i = 0; i < 3; i++) {
    const py = 176 + i * 20;
    box(ink, 45, py, 24, 14);
    box(brass[1], 47, py + 2, 20, 10);
    box(brass[3], 47, py + 2, 20, 1);
    for (let k = 0; k <= i; k++) box(glint, 51 + k * 4, py + 5, 2, 4);
  }
  // Three hanging braided bell-pull ropes with brass pull rings.
  for (let i = 0; i < 3; i++) {
    const rx = 76 + i * 8, end = 210 + i * 10;
    line(ink, 3, rx, 174, rx, end);
    line(brass[2], 1, rx, 174, rx, end);
    oval(ink, rx, end + 3, 4);
    oval(brass[3], rx, end + 3, 2);
    oval(voidColor, rx, end + 3, 1);
  }
  // Warm operator's lantern hanging above the call board.
  shape(ink, 60, 152, 76, 152, 79, 162, 57, 162);
  shape(brass[2], 62, 154, 74, 154, 76, 160, 60, 160);
  box(glint, 64, 160, 8, 2);
}

// Monumental ossuary counterweight housing suspended in the central hoist core (y = 332..488).
function counterweight({ box, line, oval, shape, tendon, wheel }) {
  // Heavy iron sarcophagus ballast casing with riveted arched hood.
  shape(ink, 186, 332, 286, 332, 290, 490, 182, 490);
  shape(iron[1], 190, 336, 282, 336, 286, 486, 186, 486);
  box(brass[2], 188, 336, 96, 3);
  box(brass[2], 185, 482, 102, 3);
  // Horizontal iron rib-plates down the ballast casing.
  for (let i = 0; i < 6; i++) {
    const y = 346 + i * 22;
    box(ink, 192, y, 88, 17);
    box('#26283c', 194, y + 2, 84, 13);
    box(iron[3], 194, y + 2, 84, 1);
  }
  // Recessed Gothic reliquary arch & weeping iron saint bust cast into the ballast core!
  shape(ink, 236, 344, 272, 372, 272, 476, 200, 476, 200, 372);
  shape(voidColor, 236, 350, 266, 376, 266, 472, 206, 472, 206, 376);
  // Twin interlocking brass gear-halos behind the bound counterweight figure.
  wheel(brass, 236, 392, 26);
  wheel(iron, 236, 444, 22);
  // Bound flayed saint torso & exposed spine bolted upright inside the ballast arch.
  tendon(skin, 236, 466, 12, 236, 428, 15, 236, 396, 11);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const ry = 414 + i * 8;
      line(ink, 3, 236 + d * 4, ry, 236 + d * 18, ry + 3, 236 + d * 22, ry + 8);
      line(bone, 1, 236 + d * 5, ry, 236 + d * 17, ry + 2, 236 + d * 20, ry + 6);
    }
  }
  // Hooded iron-crowned head weeping crimson down the chest.
  shape(ink, 222, 396, 225, 372, 236, 362, 247, 372, 250, 396, 236, 406);
  shape(cloth[1], 225, 394, 227, 374, 236, 366, 245, 374, 247, 394, 236, 403);
  shape(skin[2], 228, 378, 244, 378, 242, 398, 230, 398);
  box(iron[2], 227, 382, 18, 4);
  box(brass[3], 229, 383, 2, 2);
  box(brass[3], 241, 383, 2, 2);
  box(voidColor, 231, 391, 10, 5);
  for (let i = 0; i < 3; i++) box(bone, 232 + i * 3, 391, 2, 2);
  line(gut[2], 2, 231, 386, 231, 412);
  line(gut[2], 2, 241, 386, 241, 410);
  // Horizontal iron harness straps bolting the figure into the counterweight.
  for (const sy of [416, 444]) {
    box(ink, 200, sy, 72, 6);
    box(brass[2], 202, sy + 1, 68, 2);
    wheel(brass, 208, sy + 3, 3);
    wheel(brass, 264, sy + 3, 3);
  }
  // Scratched operator tallies on the upper left corner plate.
  for (let i = 0; i < 4; i++) line(bone, 1, 194 + i * 4, 348, 196 + i * 4, 356);
  line(glint, 1, 192, 355, 210, 349);
}

function sprite(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')));
  return canvas;
}

// Suspended iron reliquary ballast cage holding three bound shrouded penitents.
function ballastCage({ box, line, oval, shape, tendon }) {
  // Iron cage frame & vertical prison bars.
  box(ink, 4, 0, 104, 6);
  box(brass[2], 6, 1, 100, 2);
  box(ink, 2, 86, 108, 8);
  box(iron[2], 4, 87, 104, 2);
  box(brass[2], 4, 91, 104, 1);
  for (let i = 0; i < 3; i++) {
    const x = 22 + i * 32;
    // Bound shrouded penitent hanging from the upper crossbar.
    line(ink, 3, x, 4, x, 16);
    box(brass[2], x - 3, 12, 6, 4);
    tendon(skin, x, 54, 7, x - 2, 38, 8, x + 1, 22, 6);
    shape(ink, x - 11, 24, x + 11, 24, x + 13, 66, x + 4, 61, x - 3, 69, x - 12, 62);
    shape(cloth[1], x - 9, 26, x + 9, 26, x + 11, 63, x + 4, 59, x - 3, 66, x - 10, 60);
    // Exposed ivory ribs & brass binding straps across each figure.
    for (let r = 0; r < 4; r++) {
      line(bone, 1, x - 6, 32 + r * 5, x + 5, 34 + r * 5);
    }
    line(ink, 3, x - 10, 44, x + 10, 48);
    line(brass[2], 1, x - 10, 43, x + 10, 47);
    // Bowed shrouded head with iron collar & bleeding slit.
    oval(ink, x + (i === 1 ? -1 : 2), 20, 6, 8);
    oval(i === 1 ? iron[2] : skin[2], x + (i === 1 ? -1 : 2), 20, 4, 6);
    box(voidColor, x - 2, 19, 6, 2);
    line(gut[2], 1, x, 22, x, 33);
    // Dangling legs resting above the cage stirrup.
    tendon(skin, x - 3, 62, 4, x - 6, 76, 3, x - 4, 85, 2);
    tendon(skin, x + 4, 62, 4, x + 7, 75, 3, x + 5, 85, 2);
    // Small brass weight tag on the collar.
    box(brass[3], x + 7, 29, 3, 5);
  }
  // Vertical iron cage bars in front of the suspended figures.
  for (let j = 0; j < 5; j++) {
    const bx = 6 + j * 25;
    line(ink, 3, bx, 4, bx, 88);
    line(iron[3], 1, bx - 1, 4, bx - 1, 88);
  }
}

function shaft(p) {
  const { box, line, post, wheel } = p;
  // Massive vertical hoist columns running the entire 816 px height.
  for (const x of [76, 376]) {
    post(iron, x - 14, 0, 29, 816);
    for (let y = 52; y < 800; y += 96) {
      box(ink, x - 20, y, 41, 10);
      box(brass[2], x - 18, y + 1, 37, 2);
      for (const d of [-1, 1]) wheel(brass, x + d * 13, y + 5, 3);
    }
  }
  // Diagonal structural cross-girders bracing the shaft.
  for (let i = 0; i < 4; i++) {
    const y = 266 + i * 144;
    line(ink, 9, 84, y, 386, y + 84);
    line(iron[2], 3, 84, y - 1, 386, y + 83);
    line(brass[2], 1, 84, y - 3, 386, y + 81);
    for (let j = 0; j < 7; j++) box(iron[1], 106 + j * 42, y + 5 + j * 11, 5, 11);
  }
  vertebraeBreach(p);
  operatorPost(p);
  // Twin braided main hoist cables descending from top sheaves to bottom tension pit.
  for (const x of [171, 301]) {
    line(ink, 9, x, 0, x, 816);
    line(iron[2], 3, x - 1, 0, x - 1, 816);
    line(iron[3], 1, x - 2, 0, x - 2, 816);
    sheave(p, x, 109, 46);
    sheave(p, x, 705, 35);
  }
  // Horizontal yoke linking the twin upper sheaves.
  box(ink, 162, 101, 148, 16);
  box(iron[2], 164, 103, 144, 3);
  box(brass[2], 164, 112, 144, 2);
  counterweight(p);

  // Human trace at bottom landing (BIBLE.md): a battered tin lunch-box on the plinth edge.
  box(ink, 190, 742, 14, 10);
  box(iron[3], 191, 743, 12, 8);
  box(brass[3], 191, 743, 12, 2);
  box(ink, 195, 746, 4, 2);
  line(iron[2], 1, 193, 742, 195, 739, 199, 739, 201, 742);
}

let cage;
function animate(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box, line, oval } = p;
  const m = liftMotion(f.world?.works?.roomT ?? t, f.opts.reduceMotion);

  // Moving cable cleats creeping along both 816px hoist runs.
  const step = 24;
  const off = Math.floor(m.cable) % step;
  for (let y = off; y < 816; y += step) {
    if (y < f.cam.y - 12 || y > f.cam.y + f.view.h + 12) continue;
    box(brass[3], 168, y, 6, 3);
    box(brass[3], 298, (816 - y) % 816, 6, 3);
  }

  // Rotating brass hub pins on the upper and lower cathedral sheaves.
  for (const [cx, cy, r, dir] of [[171, 109, 26, 1], [301, 109, 26, -1], [171, 705, 20, 1], [301, 705, 20, -1]]) {
    if (cy + r < f.cam.y || cy - r > f.cam.y + f.view.h) continue;
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3 + (dir * m.cable) / r;
      oval(brass[3], cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1);
    }
  }

  // Warm pulsing furnace glow spilling from the Vertebrae breach at top-right.
  if (f.cam.y < 270 && !f.opts.reduceFlashes) {
    g.globalAlpha = 0.08 + m.pulse * 0.1;
    p.shape('#ff9d4c', 324, 58, 480, 28, 360, 250, 220, 250);
    g.globalAlpha = 1;
  }

  // Swaying suspended penitent ballast cage beneath the counterweight (y = 488..584).
  if (f.cam.y + f.view.h >= 478 && f.cam.y <= 598) {
    cage ??= sprite(112, 96, ballastCage);
    const sw = Math.round(m.sway * 5);
    for (const ax of [196, 276]) {
      line(ink, 4, ax, 484, ax + sw, 494);
      line(brass[2], 1, ax, 484, ax + sw, 494);
    }
    g.drawImage(cage, 180 + sw, 490);
  }

  // Falling metallic brake sparks from the upper sheaves on each brake-tick.
  if (m.spark < 0 || f.opts.particles === 'off' || f.opts.detail === 'low' || f.opts.reduceMotion) return;
  for (let j = 0; j < 14; j += f.opts.particles === 'reduced' ? 3 : 1) {
    const a = m.spark - (j % 5) / 16;
    if (a < 0 || a > 0.65) continue;
    const sx = (j % 2 ? 171 : 301) + ((j * 23) % 36 - 18) * a;
    const sy = 148 + a * a * (160 + j * 9);
    if (sy < f.cam.y || sy > f.cam.y + f.view.h) continue;
    box(j % 2 ? glint : '#ff9044', sx, sy, 2, 2);
  }
}

export default room(shaft, animate, sky);
