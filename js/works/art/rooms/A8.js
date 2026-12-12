// Room A8, Sealed Bin (The Intake). See BIBLE.md §6 A8.
//
// The bottom of everything. The back wall is strata of compressed discards: wavy bands of sheet,
// cloth and bodies in dull Intake values, crushed bundles, a boot sole, ribs, pressed flat over
// years; one hand at human scale reaches out of a band near the hidden nest. The slag pool (cols
// 9-18) is an incinerator mouth, its throat a dark arch glowing low red; the long spike run (cols
// 24-42) is a pressing comb under its press plate, hung on screws. The bin's lid is sealed; at the
// A6 door a sliver of daylight gets in and falls into the nest. Behind the cracked wall (col 44) is
// the sniper's nest: a crate rest, a folded sack, day tallies scratched in rows of five.
// Danger at maximum contrast: the strata stay dull and dark so the fire teeth and the slag win.
// Live: every 20 s the hand moves (one pixel, once); nothing else does. Still under reduce motion.
import { room, pal } from '../districts/intake.js';
import { box, line, poly, oval, dither, band, hash, plate, at, time, still, ink } from '../districts/common.js';

const W = 960, H = 272;
// strata colours: sheet, cloth, bodies, packed dust: all dull, all low
const ST = {
  sheet: ['#151927', '#1d2233', '#2a3144'],
  cloth: ['#191724', '#211d2b', '#2c2534'],
  body: ['#1f1a24', '#28202a', '#3a2c32'],
  dust: ['#121522', '#171b29', '#10131e'],
};
const KINDS = ['dust', 'sheet', 'cloth', 'dust', 'sheet', 'body', 'dust', 'sheet', 'cloth', 'dust', 'sheet', 'body'];
const HAND = { x: 676, y: 150 };

// --- the strata ---------------------------------------------------------------------------------
function strata(g) {
  // boundaries: wavy lines, sagging toward the middle of the bin (the weight above pressed them)
  const n = 46, bounds = [];
  for (let k = 0; k <= n; k++) bounds.push(k * (H / n));
  for (let x = 0; x < W; x++) {
    const sag = 8 * Math.sin((x / W) * Math.PI);
    let prev = 0;
    for (let k = 1; k <= n; k++) {
      const y = Math.round(bounds[k] + sag * (k / n) + 2.2 * Math.sin(x * 0.031 + k * 1.7) + 1.4 * Math.sin(x * 0.11 + k) + (hash(x >> 3, k, 2) - 0.5) * 1.5);
      const kind = KINDS[(k * 7 + (k >> 2)) % KINDS.length], C = ST[kind];
      const top = Math.max(prev, 0), h = Math.max(1, y - top);
      box(g, C[1], x, top, 1, h);
      box(g, C[0], x, y - 1, 1, 1);                     // a dark seam under each band
      if (kind === 'sheet' && (x + k * 5) % 23 < 2) box(g, C[2], x, top, 1, 1); // a crimped edge catching light
      if (kind === 'cloth' && ((x >> 1) + k) % 5 === 0) box(g, C[2], x, top + (h >> 1), 1, 1); // weave
      if (kind === 'body' && hash(x, k, 7) < 0.08) box(g, C[2], x, top + Math.floor(hash(x, k, 8) * h), 1, 1);
      prev = y;
    }
  }
  // embedded things, pressed flat: bundles, a boot sole, a run of ribs, a helmet crushed oval
  const kinds = ['bundle', 'ribs', 'boot', 'bundle', 'helm', 'sheetEdge', 'bundle', 'ribs'];
  const things = [];
  for (let k = 0; k < 40; k++) things.push([Math.floor(hash(k, 1, 4) * W), 12 + Math.floor(hash(k, 2, 4) * 220), kinds[k % kinds.length]]);
  for (const [x, y, w] of things) {
    if (w === 'bundle') { oval(g, '#0f111b', x, y, 14, 4); oval(g, '#262030', x, y - 1, 13, 3); for (let k = -10; k < 12; k += 5) box(g, '#1d1a26', x + k, y - 3, 1, 6); }
    if (w === 'ribs') for (let k = 0; k < 6; k++) { box(g, '#4a4040', x + k * 4, y - 3 + (k % 2), 2, 1); box(g, '#332b2e', x + k * 4, y - 2 + (k % 2), 1, 4); }
    if (w === 'boot') { box(g, '#0f111b', x - 1, y - 1, 14, 5); box(g, '#2a2626', x, y, 12, 3); for (let k = 0; k < 6; k++) box(g, '#0f111b', x + 1 + k * 2, y + 2, 1, 1); }
    if (w === 'sheetEdge') { box(g, '#0f111b', x, y, 18, 2); box(g, '#3e4860', x + 1, y, 16, 1); }
    if (w === 'helm') { oval(g, '#0f111b', x, y, 11, 4); oval(g, '#34405a', x, y - 1, 10, 3); box(g, '#536479', x - 6, y - 3, 8, 1); }
  }
}

// one hand at human scale (the hero is 14x24), reaching out of a band: palm out, fingers spread
function hand(g, x, y) {
  const S = '#5a4246', L = '#7a5a58', D = '#2c2028';
  // the forearm, coming out of the strata, its sleeve
  poly(g, ink, [x - 4, y + 16, x + 3, y + 16, x + 3, y + 6, x - 4, y + 6]);
  box(g, '#2d2234', x - 3, y + 10, 6, 6); box(g, '#3a2a3c', x - 3, y + 10, 6, 1);
  // the palm
  box(g, ink, x - 4, y + 1, 9, 9); box(g, S, x - 3, y + 2, 7, 7); box(g, L, x - 3, y + 2, 2, 5); box(g, D, x + 3, y + 3, 1, 6);
  // fingers: four up, spread, one bent; the thumb out
  for (const [dx, h, bend] of [[-3, 5, 0], [-1, 7, 0], [1, 6, 0], [3, 4, 1]]) {
    box(g, ink, x + dx - 1, y + 2 - h - 1, 3, h + 1);
    box(g, S, x + dx, y + 2 - h, 1, h);
    if (bend) box(g, S, x + dx + 1, y + 2 - h, 1, 1);
  }
  box(g, ink, x - 7, y + 3, 4, 3); box(g, S, x - 6, y + 4, 3, 1);
  box(g, L, x - 1, y - 4, 1, 1); // a lit knuckle
}

// the incinerator mouth over the slag: a dark arch, a low red throat
function incinerator(g) {
  const x0 = 144, x1 = 304, top = 196;
  // the arch: iron voussoirs
  for (let x = x0 - 8; x < x1 + 8; x++) {
    const u = (x - (x0 + x1) / 2) / ((x1 - x0) / 2 + 8), y = Math.round(top - 14 * Math.sqrt(Math.max(0, 1 - u * u)));
    box(g, ink, x, y - 6, 1, 7); box(g, (x >> 3) % 2 ? '#2c3447' : '#232a3c', x, y - 5, 1, 4);
  }
  // the throat: banded low red, darkest at the top
  for (let x = x0; x < x1; x++) {
    const u = (x - (x0 + x1) / 2) / ((x1 - x0) / 2), y = Math.round(top - 14 * Math.sqrt(Math.max(0, 1 - u * u)));
    band(g, [['#0b0a12', 10], ['#1a0d16', 10], ['#2a1018', 10], ['#3a1420', 240 - y - 30]], x, y, 1, false);
  }
  dither(g, '#5c1a1e', x0, 228, x1 - x0, 6);
  // the grate bars across the throat's top
  for (let x = x0 + 8; x < x1; x += 14) { box(g, ink, x, top - 10, 3, 22); box(g, '#343e54', x + 1, top - 10, 1, 20); }
}

// the press over the comb: a heavy plate on two screws, its face scored
function press(g) {
  const x0 = 386, x1 = 686, y = 34;
  for (const x of [x0 + 20, x1 - 24]) {
    box(g, ink, x - 1, 0, 7, y); box(g, '#2c3447', x, 0, 5, y);
    for (let k = 2; k < y; k += 4) box(g, '#46516a', x, k, 5, 1);
  }
  box(g, ink, x0 - 2, y - 2, x1 - x0 + 4, 26);
  box(g, '#262c3e', x0, y, x1 - x0, 22); box(g, '#3e4860', x0, y, x1 - x0, 1); box(g, '#1a1f2e', x0, y + 20, x1 - x0, 2);
  // its teeth: matching the comb below, blunt, stained
  for (let x = x0 + 4; x < x1 - 4; x += 16) { poly(g, ink, [x, y + 22, x + 10, y + 22, x + 5, y + 31]); poly(g, '#2c3447', [x + 1, y + 22, x + 9, y + 22, x + 5, y + 29]); box(g, '#3a1420', x + 4, y + 27, 2, 2); }
  for (let x = x0 + 30; x < x1 - 30; x += 60) box(g, '#1a1f2e', x, y + 6, 30, 1);
}

// the sniper's nest, behind the cracked wall: crate rest, folded sack, tallies in rows of five
function nest(g) {
  // a darker hollow dug into the strata
  box(g, '#0e1019', 722, 112, 132, 80);
  for (let x = 722; x < 854; x++) { const d = Math.round(3 * hash(x >> 2, 3, 3)); box(g, '#141724', x, 112 - d, 1, d + 2); }
  // tallies, scratched pale into the hollow's back wall: rows of five, the last row short
  for (let row = 0; row < 4; row++) {
    const n = row < 3 ? 6 : 2;
    for (let gp = 0; gp < n; gp++) {
      const x0 = 732 + gp * 18, y0 = 120 + row * 12;
      for (let k = 0; k < 4; k++) box(g, '#3e4456', x0 + k * 3, y0, 1, 7);
      if (row < 3 || gp < n - 1) line(g, '#3e4456', x0 - 1, y0 + 6, x0 + 11, y0 + 1);
    }
  }
  // the crate rest, under the daylight sliver; a folded sack on it
  box(g, ink, 790, 168, 30, 24); box(g, '#3a2f2c', 791, 169, 28, 23); box(g, '#4e3f38', 791, 169, 28, 1);
  for (const y of [176, 184]) box(g, '#2a2220', 791, y, 28, 1);
  box(g, ink, 793, 163, 22, 6); box(g, '#5a524c', 794, 164, 20, 4); box(g, '#6a6258', 794, 164, 20, 1);
}

function wall(g, P) {
  strata(g);
  incinerator(g);
  press(g);
  nest(g);
  // the sliver of daylight from the A6 door, down into the nest
  g.save();
  g.globalAlpha = 0.1; poly(g, '#91a8a7', [754, 0, 774, 0, 812, 192, 790, 192]);
  g.globalAlpha = 0.14; poly(g, '#dcd6b8', [762, 0, 768, 0, 804, 192, 798, 192]);
  g.restore();
  box(g, '#c9c4aa', 798, 163, 8, 1); // where it lands on the sack
}

// --- far: none: the bin is closed. Its sky is the lid: sealed, seamed, cold. -------------------------
function sky(g) { band(g, [['#0b0c14', 270]], 0, 0, 480); }

// --- terrain: the hard path is lit along its lips --------------------------------------------------
function terrain(g, T) {
  // the incinerator's glow on the jambs either side of the slag
  for (const [x, s] of [[143, -1], [304, 1]]) for (let k = 0; k < 3; k++) box(g, k === 0 ? '#a52a1e' : '#5c1a1e', x + s * k, 200, 1, 40);
}

// --- live: the hand moves, once, every 20 s ------------------------------------------------------
function backLive(g, f, S) {
  const t = time(f), ph = t % 20, moved = !still(f) && ph > 0 && ph < 0.5;
  const p = at(f.cam, 1, HAND.x - 10, HAND.y - 10 + (moved ? 1 : 0));
  g.drawImage(moved ? S.hand[1] : S.hand[0], p.x, p.y);
}

export default room({
  sky, far: null, wall, terrain,
  bake(f, S) { S.hand = [plate(20, 30, g => hand(g, 10, 10)), plate(20, 30, g => { hand(g, 10, 10); box(g, '#5a4246', 12, 2, 1, 1); box(g, ink, 13, 4, 1, 1); })]; },
  live: { back: backLive },
});
