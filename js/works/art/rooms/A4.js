// Room A4, Keeper's Alcove (The Intake). See BIBLE.md §6 A4.
//
// A closed, warm pocket: the first place of human warmth. A weigh-station office of folded sheet is
// built against the left wall, one glazed window lit from inside; in front of it the Keeper's lamp
// (the rest prop, col 6) and the Keeper (npc, col 9) are drawn by the actors artist. Here the room
// itself warms: the lamp's light lies on the walls in hard bands, warmest at the booth, the cold
// Intake metal coming back toward both doors. Over the booth, the weigh dial the station was for,
// its needle stopped at nothing. Above, the planks climb to the open ceiling door to C1, where a
// narrow band of the Registry's green-grey light falls in: the first hint of C.
// Human trace (one thing): a cot made from an upturned weigh pan, a folded striped blanket on it.
// Live: the lamp's warmth breathes on the wall (steady under reduce motion / flashes); a drip
// falls from the C1 shaft into a tin pan at irregular intervals.
import { room, pal, stencil } from '../districts/intake.js';
import { box, line, poly, oval, ring, dither, band, hash, mix, at, time, still, ink, VW } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const LAMP = { x: 104, y: 222 };     // the lamp's glass (prop at col 6, its glass ~33 px above the floor)
const FLOOR = 256;

// The wall ramps: cold (the Intake's own metal) and warm (lamp-lit). A band of each per ring.
const COLD = { b0: '#121523', b1: '#181c2c', b2: '#1f2436', b3: '#2b3247', b4: '#3c4660' };
const WARM = [
  { b0: '#1a1622', b1: '#231c29', b2: '#2c2330', b3: '#3b2e38', b4: '#4f3d43' },     // outer
  { b0: '#221a24', b1: '#2e222b', b2: '#3b2c33', b3: '#523d3f', b4: '#6d524c' },
  { b0: '#2a1f26', b1: '#3a2a2e', b2: '#4a3637', b3: '#684d48', b4: '#8b6a58' },     // at the lamp
];
const RINGS = [150, 104, 62];        // radii of the warm bands around the lamp

// --- the back wall: folded sheet panels, then the lamp's bands painted over as copies ------------
function panels(g, R, x0, x1) {
  box(g, R.b1, x0, 0, x1 - x0, 272);
  for (let x = x0, i = 0; x < x1; i++) {
    const w = [42, 56, 34, 50, 38, 60, 36, 46][i % 8];
    box(g, R.b2, x + 2, 0, w - 3, 272); box(g, R.b3, x + 2, 0, 1, 272); box(g, R.b0, x + w - 1, 0, 1, 272);
    for (let y = 60 + (i * 37) % 50; y < 250; y += 58 + (i * 13) % 26) { box(g, R.b0, x + 2, y, w - 3, 1); box(g, R.b3, x + 2, y + 1, w - 3, 1); }
    x += w;
  }
  // a wainscot of heavier plate along the floor
  box(g, R.b0, x0, 226, x1 - x0, 2); box(g, R.b3, x0, 228, x1 - x0, 1); box(g, R.b1, x0, 229, x1 - x0, 27);
  for (let x = x0 + 6; x < x1; x += 24) box(g, R.b0, x, 236, 2, 2);
}

// the weigh-station office: a box of folded sheet against the left wall, a sloped roof, one glazed
// window lit from inside, a counter hatch, the weigh dial above the door
function booth(g, R, warm) {
  const X0 = 16, X1 = 86, TOP = 164;
  // body
  box(g, ink, X0, TOP - 1, X1 - X0 + 2, FLOOR - TOP + 1);
  box(g, R.b2, X0, TOP, X1 - X0, FLOOR - TOP);
  for (let x = X0 + 10; x < X1; x += 12) { box(g, R.b3, x, TOP + 6, 1, FLOOR - TOP - 6); box(g, R.b1, x + 5, TOP + 6, 1, FLOOR - TOP - 6); }
  // the roof: a sloped sheet with an overhang, its lit edge
  poly(g, ink, [X0 - 2, TOP + 2, X1 + 8, TOP - 8, X1 + 8, TOP - 3, X0 - 2, TOP + 7]);
  poly(g, R.b3, [X0 - 1, TOP + 2, X1 + 7, TOP - 7, X1 + 7, TOP - 4, X0 - 1, TOP + 5]);
  line(g, R.b4, X0 - 1, TOP + 2, X1 + 7, TOP - 7);
  // the window: four panes, lit from inside (a lamp's colour, not gold: it is not a thing to use)
  const WX = 40, WY = 182, WW = 34, WH = 22;
  box(g, ink, WX - 2, WY - 2, WW + 4, WH + 4); box(g, R.b4, WX - 2, WY - 2, WW + 4, 1);
  band(g, [['#e8c9a0', 4], ['#d9a679', 6], ['#b97f5e', 8], ['#8d5c4a', WH - 18]], WX, WY, WW, true);
  box(g, ink, WX + WW / 2 - 1, WY, 2, WH); box(g, ink, WX, WY + 11, WW, 2);
  // inside: a stool's back and the ledger on its shelf, in silhouette against the glow
  box(g, '#5a3c36', WX + 4, WY + 15, 10, 9); box(g, '#5a3c36', WX + 6, WY + 9, 2, 6);
  box(g, '#5a3c36', WX + 21, WY + 4, 11, 2); box(g, '#6d4a40', WX + 22, WY + 1, 3, 3); box(g, '#6d4a40', WX + 26, WY + 2, 2, 2);
  // a grime band on the lower panes, the glass cracked once
  dither(g, '#8d5c4a', WX, WY + 19, WW, 5);
  line(g, '#f4dcb4', WX + 3, WY + 2, WX + 9, WY + 9);
  // sill
  box(g, ink, WX - 4, WY + WH + 2, WW + 8, 3); box(g, R.b4, WX - 4, WY + WH + 2, WW + 8, 1);
  // the counter hatch below (shut), and its little shelf
  box(g, ink, X0 + 4, 214, 20, 30); box(g, R.b3, X0 + 5, 215, 18, 28); box(g, R.b1, X0 + 6, 217, 16, 24); box(g, R.b4, X0 + 5, 215, 18, 1);
  box(g, ink, X0 + 21, 228, 2, 3);
  // the station's plate over the window
  box(g, ink, 36, 170, 44, 9); box(g, R.b1, 37, 171, 42, 7);
  stencil(g, 39, 172, 'WEIGH 2', warm ? '#a88c76' : R.b4);
}

// the weigh dial: a big round face on the wall over the booth roof, its needle stopped at nothing
function dial(g, R) {
  const cx = 118, cy = 116, r = 20;
  oval(g, ink, cx, cy, r + 3, r + 3); oval(g, R.b3, cx, cy, r + 2, r + 2); oval(g, R.b4, cx - 1, cy - 1, r + 1, r + 1); oval(g, R.b3, cx, cy, r + 1, r + 1);
  oval(g, ink, cx, cy, r - 1, r - 1);
  oval(g, '#9c8b74', cx, cy, r - 2, r - 2); oval(g, '#b4a285', cx - 2, cy - 3, r - 6, r - 7);
  // ticks round three quarters of the face; the numerals are three dots of black
  for (let k = 0; k <= 20; k++) {
    const a = Math.PI * 0.75 + k * (Math.PI * 1.5 / 20), long = k % 5 === 0;
    const r0 = r - (long ? 8 : 5), r1 = r - 3;
    line(g, '#3a2e30', Math.round(cx + Math.cos(a) * r0), Math.round(cy + Math.sin(a) * r0), Math.round(cx + Math.cos(a) * r1), Math.round(cy + Math.sin(a) * r1));
  }
  // the needle at zero: there is nothing on the scale
  const a = Math.PI * 0.75;
  line(g, '#7a2a26', cx, cy, Math.round(cx + Math.cos(a) * (r - 5)), Math.round(cy + Math.sin(a) * (r - 5)), 2);
  oval(g, ink, cx, cy, 3, 3); oval(g, '#8f897a', cx, cy, 2, 2);
  // a stain run down from the rim
  for (let y = cy + r + 2; y < cy + r + 18; y++) box(g, '#3a2c2e', cx + 9 + (y % 5 === 0 ? 1 : 0), y, 1, 1);
  // the arm it hangs from, out of the roof
  // a bracket arm from the booth roof's high corner
  box(g, ink, cx - 2, cy + r + 2, 5, 152 - (cy + r + 2)); box(g, R.b3, cx - 1, cy + r + 2, 2, 152 - (cy + r + 2));
  box(g, ink, 86, 150, cx - 84, 4); box(g, R.b3, 87, 151, cx - 86, 1);
}

// the cot: a great weigh pan turned over on bricks (a low dome with a rolled rim), a striped
// blanket folded on it and one corner hanging down: a bed made from the station's own scale
function cot(g) {
  const cx = 212, rx = 30, base = FLOOR - 8, dome = 12;
  for (const x of [cx - 24, cx + 16]) { box(g, ink, x, FLOOR - 9, 9, 9); box(g, '#5b3e3a', x + 1, FLOOR - 8, 7, 7); box(g, '#7a5248', x + 1, FLOOR - 8, 7, 1); }
  // the dome, per column: shaded round (lamp on the left)
  for (let x = -rx; x <= rx; x++) {
    const u = x / rx, h = Math.round(dome * Math.sqrt(1 - u * u));
    const c = u < -0.55 ? '#6f6a72' : u < 0.1 ? '#5a5762' : u < 0.6 ? '#46444f' : '#35343f';
    box(g, ink, cx + x, base - h - 1, 1, 1); box(g, c, cx + x, base - h, 1, h + 1);
  }
  // the rolled rim, and the lamp's line on the shoulder
  box(g, ink, cx - rx - 2, base - 1, 2 * rx + 5, 4); box(g, '#6f6a72', cx - rx - 1, base, 2 * rx + 3, 1); box(g, '#2c2b36', cx - rx - 1, base + 1, 2 * rx + 3, 1);
  for (let x = -rx + 4; x < -6; x++) { const u = x / rx; box(g, '#8f8890', cx + x, base - Math.round(dome * Math.sqrt(1 - u * u)), 1, 1); }
  // the blanket: grey wool folded thick, two tissue stripes, the near corner hanging over the rim
  const bx = cx - 16, by = base - dome - 6;
  poly(g, ink, [bx - 2, by + 8, bx + 1, by - 1, bx + 33, by - 1, bx + 35, by + 8]);
  poly(g, '#6f6870', [bx - 1, by + 7, bx + 2, by, bx + 32, by, bx + 34, by + 7]);
  box(g, '#8f8890', bx + 2, by, 30, 1);
  for (const y of [2, 5]) box(g, '#a85d5a', bx + 1, by + y, 32, 1);
  box(g, '#4f4a55', bx - 1, by + 7, 36, 1);
  // the hanging corner, a fold with weight
  poly(g, ink, [bx + 28, by + 6, bx + 36, by + 6, bx + 38, by + 20, bx + 31, by + 17]);
  poly(g, '#6f6870', [bx + 29, by + 7, bx + 35, by + 7, bx + 37, by + 18, bx + 31, by + 16]);
  box(g, '#a85d5a', bx + 31, by + 11, 5, 1); box(g, '#a85d5a', bx + 32, by + 14, 5, 1);
}

// the tin pan under the drip, by the plank column's foot
function pan(g) {
  const x = 300;
  box(g, ink, x - 1, FLOOR - 6, 16, 6); box(g, '#5e6168', x, FLOOR - 5, 14, 4); box(g, '#8a8d90', x, FLOOR - 5, 14, 1);
  box(g, '#2d3b42', x + 2, FLOOR - 4, 10, 1);
}

// the C1 shaft above: the Registry's light falls in as a narrow green-grey band
const RG = ['#c7c792', '#83a58a', '#52776f', '#36515b'];
function shaftLight(g) {
  // the shaft's walls inside the ceiling door
  band(g, [['#83a58a', 3], ['#52776f', 8], ['#36515b', 14], ['#263441', 40]], 208, 0, 64, true);
  for (let x = 212; x < 268; x += 14) box(g, '#1c2430', x, 0, 1, 64);
}
function shaftBeam(g) {
  // a narrow slant band from the door down across the planks, three values, hard edges
  const strip = (x0, x1, c) => poly(g, c, [x0, 0, x1, 0, x1 + 38, 256, x0 + 38, 256]);
  g.save(); g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.14; strip(214, 266, '#83a58a');
  g.globalAlpha = 0.14; strip(226, 252, '#c7c792');
  g.restore();
}

function wall(g, P) {
  // cold everywhere first
  panels(g, COLD, 0, VW);
  booth(g, COLD, false); dial(g, COLD);
  // the lamp's warmth: the same wall repainted warm inside rings round the lamp (hard bands with a
  // dithered 2 px edge, the A1 light language turned warm)
  for (let i = 0; i < 3; i++) {
    const R = WARM[i], r = RINGS[i];
    g.save();
    g.beginPath(); g.ellipse(LAMP.x, LAMP.y, r * 1.25, r, 0, 0, Math.PI * 2); g.clip();
    panels(g, R, 0, VW); booth(g, R, true); dial(g, R);
    g.restore();
    // dithered edge
    for (let a = 0; a < 720; a++) {
      const th = a / 720 * Math.PI * 2, x = Math.round(LAMP.x + Math.cos(th) * (r * 1.25 + 1)), y = Math.round(LAMP.y + Math.sin(th) * (r + 1));
      if (((x + y) & 1) === 0 && hash(x, y, i) < 0.6) box(g, R.b2, x, y, 1, 1);
    }
  }
  shaftLight(g);
  shaftBeam(g);
  cot(g);
  pan(g);
}

// --- terrain: the lamp warms the lips nearest it -------------------------------------------------
function terrain(g, T) {
  // the block at cols 20-23 is the weighbridge: chequer plate on its deck, a TARE plate on its face
  for (let x = 324; x < 380; x += 4) for (let y = 216; y < 252; y += 4) box(g, ((x + y) >> 2) & 1 ? '#262c42' : '#1e2336', x, y, 2, 1);
  box(g, ink, 338, 226, 30, 9); box(g, '#2b3247', 339, 227, 28, 7);
  stencil(g, 341, 228, 'TARE', '#536479');
  // the floor lip under the lamp catches it brightest
  for (let x = 40; x < 176; x++) {
    const d = Math.abs(x - LAMP.x) / 72;
    if (d < 1 && T.solid(x >> 4, 16) && !T.solid(x >> 4, 15)) box(g, d < 0.45 ? '#f1d8b0' : '#d8bf9e', x, FLOOR, 1, 1);
  }
}

// --- live: the warmth breathes; a drip into the tin pan ------------------------------------------
function backLive(g, f, S) {
  const cam = f.cam, t = time(f);
  // a drop every few seconds, irregular (from a fixed table, not random)
  if (!still(f)) {
    const T = [0, 2.9, 4.1, 7.6, 9.0, 12.8];
    const ph = t % 14.2;
    for (const t0 of T) {
      const u = ph - t0;
      if (u >= 0 && u < 0.62) {
        const p = at(cam, 1, 307, 64 + u * u * 490);
        if (p.y < FLOOR - 5 - cam.y) { box(g, '#83a58a', p.x, p.y, 1, 2); }
      } else if (u >= 0.62 && u < 0.8) {
        const p = at(cam, 1, 307, FLOOR - 6);
        box(g, '#8a8d90', p.x - 2, p.y, 1, 1); box(g, '#8a8d90', p.x + 2, p.y, 1, 1);
      }
    }
  }
}
function lightLive(g, f, S) {
  // the warmth breathes with the lamp's beat: a soft warm wash over the inner ring
  if (still(f) || (f.opts && f.opts.reduceFlashes)) return;
  const t = time(f), a = 0.035 + 0.02 * Math.sin(t * 2 * Math.PI / 2.4);
  const p = at(f.cam, 1, LAMP.x, LAMP.y);
  g.save(); g.globalAlpha = a; g.fillStyle = '#da916d';
  g.beginPath(); g.ellipse(p.x, p.y, RINGS[1] * 1.25, RINGS[1], 0, 0, Math.PI * 2); g.fill();
  g.restore();
}

export default room({
  far: null, mid: null, wall, terrain,
  live: { back: backLive, light: lightLive },
});
