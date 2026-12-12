// Room C1, Rail Window (The Registry). See BIBLE.md §6 C1.
// The first room of the Registry is quiet. A membrane window stretched on a frame of binding fills
// the space right of the pillar, and behind the skin the filing rail of C4 carries people hung in
// suspension folders, seen only as shadows. Clerks stood on the sill to watch the traffic; they left
// a hand print and a breath mark at an adult's height, and another at a child's.
import { room, pal, membrane, backWall, rail, folder, SKIN, WALL } from '../districts/registry.js';
import { box, line, poly, oval, ring, dither, hash, time, still, at, ink, plate } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
// The window: an arched frame from WX0 to WX1, arch top AT, spring line AS, sill WS.
const WX0 = 248, WX1 = 440, AT = 22, AS = 66, WS = 172;
const WCX = (WX0 + WX1) >> 1, WRX = (WX1 - WX0) >> 1;
// Skin lit from behind, banded from the frame in to the thinnest middle (no gradient).
const GLOW = ['#2c4248', '#3e5a59', '#557769', '#71917b', '#8ea486'];
const SHADE = { far: '#6a8a76', near: '#304746' }; // the folders' shadows on the skin, two depths

// The membrane's outline as spans: an oval arch above AS, straight jambs below.
function pane(g, c, inset) {
  oval(g, c, WCX, AS, WRX - inset, AS - AT - inset);
  box(g, c, WX0 + inset, AS, WX1 - WX0 - inset * 2 + 1, WS - AS - inset);
}

function glow(g) {
  pane(g, GLOW[0], 0);
  pane(g, GLOW[1], 4);
  // what is behind the skin, far off: the ruled edges of shelving, seen only where the skin is thick
  for (let x = WX0 + 14; x < WX1 - 6; x += 22) box(g, GLOW[0], x, AS - 10, 1, WS - AS + 4);
  // the bright core sits low and a little right, where the skin is stretched thinnest
  oval(g, GLOW[2], WCX + 6, 104, 74, 62);
  oval(g, GLOW[3], WCX + 10, 110, 50, 44);
  oval(g, GLOW[4], WCX + 12, 114, 28, 26);
  // dither steps between bands, one pixel, so the bands meet without a smooth ramp
  for (const [rx, ry, c] of [[74, 62, GLOW[1]], [50, 44, GLOW[2]], [28, 26, GLOW[3]]]) {
    for (let a = 0; a < 360; a += 3) {
      const x = Math.round(WCX + 8 + Math.cos((a * Math.PI) / 180) * rx), y = Math.round(110 + Math.sin((a * Math.PI) / 180) * ry);
      if ((x + y) & 1) box(g, c, x, y, 1, 1);
    }
  }
  rail(g, WX0, WX1, 58, ['#4d6a63', '#5d7d6e', '#6c8a76']);   // the far rail, smaller and paler
  rail(g, WX0, WX1, 34, ['#26383d', '#2f4548', '#3b5352']);   // the near rail, close behind the skin
}

// The binding round the window: ink, a metal shoe (drawn before the skin, which fills its inside).
function shoe(g) {
  pane(g, ink, -7); pane(g, m1, -5); pane(g, m0, -3); pane(g, ink, -1);
  for (let a = 184; a < 358; a += 11) {               // rivets on the arch
    const r = (a * Math.PI) / 180;
    box(g, m3, Math.round(WCX + Math.cos(r) * (WRX + 4)), Math.round(AS + Math.sin(r) * (AS - AT + 4)), 1, 1);
  }
}
// Everything that sits on the skin. Drawn on the wall and again over the passing shadows.
function marks(g) {
  // sutures: thread from the shoe into the skin, pulling it into scallops
  for (let a = 182; a < 358; a += 7) {
    const r = (a * Math.PI) / 180, x0 = Math.round(WCX + Math.cos(r) * (WRX + 1)), y0 = Math.round(AS + Math.sin(r) * (AS - AT + 1));
    const x1 = Math.round(WCX + Math.cos(r) * (WRX - 4)), y1 = Math.round(AS + Math.sin(r) * (AS - AT - 4));
    line(g, '#b9b08f', x0, y0, x1, y1); box(g, ink, x1, y1, 1, 1);
  }
  for (let y = AS + 4; y < WS - 3; y += 7) for (const [x0, x1] of [[WX0 - 1, WX0 + 4], [WX1 + 1, WX1 - 4]]) { line(g, '#b9b08f', x0, y, x1, y + 1); box(g, ink, x1, y + 1, 1, 1); }
  // veins: they enter at the sutures and branch inward, thinning toward the bright middle
  for (let i = 0; i < 7; i++) vein(g, i, i < 4 ? WX0 + 4 : WX1 - 4, AS - 20 + i * 19 - (i >= 4 ? 58 : 0), i < 4 ? 1 : -1, 34, 0);
  // the hand prints: an adult's at standing height above the sill, a child's lower down, smeared;
  // a fogged oval of breath beside each
  handPrint(g, WX1 - 52, WS - 40, 1);
  handPrint(g, WX1 - 26, WS - 20, 0.6);
  oval(g, '#8fa385', WX1 - 70, WS - 44, 6, 3); oval(g, '#a9b48e', WX1 - 70, WS - 44, 4, 2);   // breath
  oval(g, '#8fa385', WX1 - 38, WS - 25, 4, 2);
}
function vein(g, seed, x, y, dir, n, depth) {
  for (let k = 0; k < n; k++) {
    box(g, depth ? '#4a665e' : '#36504c', x, y, 1, 1);
    x += dir * (hash(seed, k, depth) < 0.75 ? 1 : 0); y += hash(seed, k, 2 + depth) < 0.4 ? 1 : hash(seed, k, 3) < 0.15 ? -1 : 0;
    if (depth < 1 && k > 6 && hash(seed, k, 9) < 0.12) vein(g, seed * 7 + k, x, y, dir, n - k, depth + 1);
  }
}
function sill(g) {
  box(g, ink, WX0 - 8, WS, WX1 - WX0 + 17, 4);
  box(g, m2, WX0 - 7, WS, WX1 - WX0 + 15, 1);
  box(g, m3, WX1 - 70, WS, 40, 1);                     // worn bright where elbows rested
}
function handPrint(g, x, y, s) {
  const c = '#5e786a', d = '#4b6359';
  oval(g, c, x, y, Math.round(5 * s), Math.round(6 * s));
  for (let i = 0; i < 4; i++) {
    const fx = x - Math.round(5 * s) + Math.round(i * 3.4 * s), fl = Math.round((8 + (i === 1 || i === 2 ? 2 : 0)) * s);
    box(g, c, fx, y - Math.round(5 * s) - fl, Math.max(1, Math.round(2 * s)), fl);
  }
  box(g, c, x + Math.round(5 * s), y - Math.round(2 * s), Math.round(4 * s), Math.max(1, Math.round(2 * s)));
  // the smear: two fingers dragged down
  box(g, d, x - Math.round(2 * s), y + Math.round(6 * s), 1, Math.round(10 * s));
  box(g, d, x + 1, y + Math.round(6 * s), 1, Math.round(7 * s));
}

// The left half: the ladder shaft, a small lancet (the window again, at a smaller size), and three
// slits up by the C4 door (smaller still).
function leftWall(g) {
  // the ladder recess (cols 6–8): a dark shaft with two jambs, nothing on it
  box(g, WALL[0], 94, 64, 52, 192);
  box(g, ink, 94, 64, 2, 192); box(g, ink, 144, 64, 2, 192);
  box(g, WALL[3], 96, 64, 1, 192); box(g, WALL[3], 143, 64, 1, 192);
  for (let y = 70; y < 256; y += 48) { box(g, ink, 92, y, 6, 3); box(g, ink, 142, y, 6, 3); }
  // the lancet on the left wall
  membrane(g, 40, 158, 16, 56, 4, [m1, GLOW[1], GLOW[2], '#2f4548']);
  box(g, ink, 36, 216, 26, 3); box(g, m2, 37, 216, 24, 1);
  // three slits above, by the door to the hanging rail
  for (const x of [34, 50, 66]) { box(g, ink, x - 1, 22, 6, 26); box(g, GLOW[1], x, 23, 4, 24); box(g, GLOW[2], x + 1, 30, 2, 12); }
  // a clerk's stool on the floor below the lancet, one leg short and shimmed with folded paper
  const sx = 52, sy = 256;
  box(g, ink, sx - 9, sy - 15, 20, 4); box(g, '#3e3f4c', sx - 8, sy - 15, 18, 2); box(g, '#5d5c66', sx - 8, sy - 15, 18, 1);
  for (const [dx, h] of [[-7, 11], [6, 9]]) { box(g, ink, sx + dx, sy - 11, 3, h); box(g, '#3e3f4c', sx + dx + 1, sy - 11, 1, h); }
  box(g, '#a49b86', sx + 6, sy - 3, 4, 2); box(g, ink, sx + 6, sy - 1, 4, 1);
}

function near(g) {
  // ragged page corners hanging in the two closed upper corners, dark cut paper
  const corner = (x, y, s) => {
    poly(g, '#0e1018', [x, y, x + s * 26, y, x + s * 20, y + 10, x + s * 9, y + 17, x + s * 4, y + 13]);
    poly(g, '#161a26', [x + s * 3, y, x + s * 18, y, x + s * 12, y + 6, x + s * 6, y + 9]);
    line(g, '#232a38', x + s * 5, y + 12, x + s * 19, y + 2);
  };
  corner(158, 16, -1);
  corner(464, 16, -1);
}

// Live: the files pass behind the skin. The near rail moves faster, both leftward toward C4.
function backLive(g, f, S) {
  const t = time(f), cx = Math.round(f.cam.x), cy = Math.round(f.cam.y);
  g.save();
  g.beginPath(); g.rect(WX0 - cx, AT - cy, WX1 - WX0 + 1, WS - AT); g.clip();
  for (let i = 0; i < 4; i++) {
    const span = WX1 - WX0 + 120, x = WX1 + 40 - (((t * 4 + i * 61) % span) + span) % span;
    folder(g, x - cx, 60 - cy, 40 + (i % 2) * 6, i + 11, [SHADE.far]);
  }
  for (let i = 0; i < 2; i++) {
    const span = WX1 - WX0 + 200, x = WX1 + 60 - (((t * 9 + i * 151) % span) + span) % span;
    folder(g, x - cx, 36 - cy, 96 + i * 12, i + 3, [SHADE.near]);
  }
  g.restore();
  g.drawImage(S.over, WX0 - 10 - cx, AT - 10 - cy);
}

export default room({
  far: null,
  wall(g) {
    backWall(g, 0, 0, 480, 272, 11);
    leftWall(g);
    shoe(g);
    glow(g);
    marks(g);
    sill(g);
  },
  near,
  bake(f, S) {
    // the frame overlay: the wall plane round the window with the skin's interior cut out, plus
    // the marks on the skin; it covers the shadows' edges and keeps the veins in front of them
    const w = WX1 - WX0 + 21, h = WS - AT + 16;
    S.over = plate(w, h, g => {
      g.drawImage(S.wall.canvas, -(WX0 - 10), -(AT - 10));
      g.globalCompositeOperation = 'destination-out';
      g.translate(-(WX0 - 10), -(AT - 10));
      pane(g, '#000', 2);
      g.globalCompositeOperation = 'source-over';
      marks(g);
    });
  },
  live: { back: backLive },
});

