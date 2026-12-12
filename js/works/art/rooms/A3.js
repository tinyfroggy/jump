// Room A3, Split Shaft (The Intake). See BIBLE.md §6 A3.
//
// A gravity splitter for falling material. The room is a slice of a shaft that has no bottom: two
// feed shafts come down from the ceiling and meet over a great hinged blade that hangs from the
// divider and points right, toward the Keeper's weigh station (A4); what misses it goes down
// through the floor door to the Proving Lane (A5). Behind the play plane the shaft goes on below
// the floor without end: work lights at three diminishing scales, dimmer the deeper they are.
// Every 26 s something falls through the far shaft and never lands.
//
// Danger: the Lookout floats at col 8, row 13. Everything behind it is a calm dark wall (no lights,
// no openings within three tiles).
// Human trace: a knotted rope tied to a rung on the left wall, cut halfway down.
import { room, pal } from '../districts/intake.js';
import { box, line, poly, oval, dither, band, hash, plate, time, still, at, ink } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const LAMP = '#c9c4aa', GLOW = '#627b89';
// The far shaft: air thickening into black with depth.
const DEEP = ['#2e3953', '#252e45', '#1d2437', '#171c2b', '#121621', '#0d1019', '#0a0c14'];

// --- far: the shaft, seen across its bore from just below the rim --------------------------------
// A cylinder: the far wall curves away (lighter where it faces us, black at the sides), its ring
// girders bow into arcs that tighten and crowd together as the bore drops away, its posts converge on
// a point far below the floor. Work lights hang on the rings, smaller and dimmer the deeper they hang.
function far(g, P) {
  const W = P.w, H = P.h, cx = W / 2, eye = 18;
  const vx = cx, vy = H + 520; // where the posts meet
  // the bore: per column, a cylinder shade; per row, the dark thickening downward
  const shades = DEEP;
  for (let x = 0; x < W; x++) {
    const u = Math.abs(x - cx) / (W / 2), face = Math.sqrt(Math.max(0, 1 - u * u * 0.92));
    for (let y = 0; y < H; y += 2) {
      const d = y / H, v = face * (1 - d * 0.85) + hash(x >> 1, y >> 1, 7) * 0.1;
      const i = Math.max(0, Math.min(shades.length - 1, Math.round((1 - v) * (shades.length - 1))));
      box(g, shades[i], x, y, 1, 2);
    }
  }
  // posts, converging downward
  for (let k = -4; k <= 4; k++) {
    const x0 = cx + k * 70, steps = 60;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, x = Math.round(x0 + (vx - x0) * t0 * (H / (vy))), y = Math.round(t0 * H);
      const u = Math.abs(x - cx) / (W / 2), d = y / H;
      if (u > 0.98) continue;
      box(g, d < 0.45 && u < 0.7 ? '#222a3e' : '#171c2a', x, y, 1, Math.ceil(H / steps));
    }
  }
  // ring girders: arcs bowing up at the middle (we see the far half from above), crowding with depth
  let yc = eye + 26, gap = 40, i = 0;
  while (yc < H + 20) {
    const d = Math.min(1, yc / H), ry = 6 + d * 30, t = d < 0.3 ? 2 : 1;
    const c = d < 0.35 ? '#3e4a63' : d < 0.65 ? '#2a3348' : '#1a1f2e', hi = d < 0.35 ? '#5a6880' : d < 0.65 ? '#36415a' : null;
    let prev = null;
    for (let x = 0; x < W; x++) {
      const u = (x - cx) / (W * 0.56);
      if (Math.abs(u) >= 1) continue;
      const y = Math.round(yc - ry * Math.sqrt(1 - u * u));
      box(g, ink, x, y + t, 1, 1); box(g, c, x, y, 1, t); if (hi && Math.abs(u) < 0.6) box(g, hi, x, y, 1, 1);
      if (prev !== null && Math.abs(y - prev) > 1) box(g, c, x, Math.min(y, prev), 1, Math.abs(y - prev));
      prev = y;
    }
    // work lights on this ring
    const n = d < 0.3 ? 7 : d < 0.6 ? 9 : 11;
    for (let j = 0; j < n; j++) {
      const u = -0.85 + 1.7 * (j + 0.5 * (i % 2)) / n;
      if (Math.abs(u) >= 0.95 || hash(j, i, 11) < 0.3 + d * 0.3) continue;
      const x = Math.round(cx + u * W * 0.56), y = Math.round(yc - ry * Math.sqrt(1 - u * u)) + t + 1;
      const side = Math.abs(u);
      if (d < 0.3 && side < 0.75) { box(g, '#4a5a6e', x - 2, y + 2, 5, 1); box(g, LAMP, x, y, 2, 2); }
      else box(g, d < 0.65 && side < 0.8 ? LAMP : GLOW, x, y, 1, 1);
    }
    yc += gap; gap = Math.max(7, Math.round(gap * 0.8)); i++;
  }
  // the bottom: nothing
  for (let y = H - 40; y < H; y += 2) dither(g, DEEP[6], 0, y, W, 1, y >> 1);
  box(g, DEEP[6], 0, H - 16, W, 16);
}

// --- mid: the near side of the great shaft: two pylons, a ring catwalk, a feed horn ---------------
function mid(g, P) {
  const C = { d: '#121624', b: '#1a2030', a: '#252d40', l: '#3a465a' };
  // pylons, losing their feet in the dark
  for (const [wx, w] of [[330, 22], [452, 16]]) {
    const x = P.x(wx);
    box(g, C.d, x, 0, w, P.h); box(g, C.b, x + 2, 0, w - 5, P.h); box(g, C.a, x + 2, 0, 1, P.h);
    for (let yy = 20; yy < P.h; yy += 36) { box(g, C.d, x - 3, yy, w + 6, 3); box(g, C.a, x - 3, yy, w + 4, 1); }
  }
  // a ring catwalk crossing the shaft at two depths
  for (const [wy, t] of [[250, 4], [470, 3]]) {
    const y = P.y(wy);
    box(g, C.d, 0, y, P.w, t + 2); box(g, C.a, 0, y, P.w, 1);
    for (let x = 4; x < P.w; x += 48) box(g, C.d, x, y + t + 2, 2, 7);
    // its lights: the near scale of the work lights
    for (let x = 30; x < P.w; x += 96) { box(g, C.d, x - 1, y + t + 2, 5, 3); box(g, LAMP, x, y + t + 4, 3, 2); box(g, GLOW, x - 2, y + t + 6, 7, 1); }
  }
}

// --- the room's own back wall (k = 1): only where it stands --------------------------------------
function wall(g, P) {
  // the two feed shafts: their back walls, guide rails, the wear of what slid down them
  for (const x0 of [160, 320]) {
    box(g, '#141826', x0, 0, 80, 160);
    for (const x of [x0 + 8, x0 + 66]) { box(g, ink, x, 0, 6, 160); box(g, m1, x + 1, 0, 4, 160); box(g, m2, x + 1, 0, 1, 160); }
    for (let y = 8; y < 160; y += 22) box(g, '#1d2233', x0 + 14, y, 52, 1);
    // the wear: long bright scrapes down the centre, where material slid
    for (let k = 0; k < 5; k++) { const x = x0 + 26 + k * 7 + Math.floor(hash(k, x0) * 4); box(g, '#2c3449', x, 20 + k * 9, 1, 120 - k * 12); }
    dither(g, '#1d2233', x0, 150, 80, 10);
  }
  // the calm wall behind the Lookout: plain sheet, no lights, no openings
  calmWall(g, 16, 96, 168, 208);
  // the lower-left landing wall
  calmWall(g, 16, 336, 160, 208);
  // rungs on the left wall and the cut rope
  rope(g);
  // the floor door to A5: a black throat between two jambs
  box(g, '#07080f', 208, 528, 64, 16);
}
function calmWall(g, x0, y0, w, h) {
  box(g, '#161a29', x0, y0, w, h);
  for (let x = x0, i = 0; x < x0 + w; i++) {
    const pw = [38, 52, 30, 46][i % 4];
    box(g, '#1b2031', x + 2, y0, pw - 3, h); box(g, '#222839', x + 2, y0, 1, h); box(g, '#121522', x + pw - 1, y0, 1, h);
    for (let y = y0 + 30 + (i * 17) % 40; y < y0 + h; y += 70) { box(g, '#121522', x + 2, y, pw - 3, 1); box(g, '#222839', x + 2, y + 1, pw - 3, 1); }
    x += pw;
  }
  // the edges dissolve into the shaft
  for (const x of [x0 + w - 1]) for (let y = y0; y < y0 + h; y += 2) box(g, '#161a29', x + Math.floor(hash(y, x) * 4), y, 2, 2);
  dither(g, '#161a29', x0, y0 + h, w, 2);
}
// Iron rungs on the left wall face (col 6, rows 6-9) and the rope tied to the top one: knotted for
// climbing, cut halfway down, the cut end frayed.
function rope(g) {
  const x = 99;
  for (const y of [100, 120, 140]) { box(g, ink, 96, y, 9, 3); box(g, m2, 96, y, 8, 1); }
  // the knot on the top rung
  box(g, ink, 98, 98, 6, 6); box(g, '#7d7768', 99, 99, 4, 4); box(g, '#a29d90', 99, 99, 2, 1);
  for (let y = 104; y < 178; y++) {
    const u = x + Math.round(Math.sin(y / 14) * 1.2);
    box(g, ink, u - 1, y, 4, 1); box(g, '#6e6a5e', u, y, 2, 1); if (y % 3 === 0) box(g, '#8f897a', u, y, 1, 1);
    if ((y - 104) % 13 === 12) { box(g, ink, u - 2, y - 1, 6, 4); box(g, '#7d7768', u - 1, y, 4, 2); box(g, '#a29d90', u - 1, y, 2, 1); }
  }
  // frayed end
  for (const [dx, l] of [[-1, 4], [0, 6], [1, 3], [2, 5]]) box(g, '#6e6a5e', x + dx, 178, 1, l);
}

// --- the splitter blade: a hinged cast wedge hanging from the divider, its lip toward A4 ---------
// One flat working face (the left, lit, scoured by everything that slid down it), a dark back, two
// cast ribs, a hard lip worn bright at the point. Never pale enough to read as footing.
const HUB = { x: 280, y: 166 };
const WEDGE = [[-21, -7], [17, -7], [16, 14], [8, 46], [1, 66], [-3, 71], [-7, 64], [-15, 34], [-21, 10]];
const FACE = [[-19, 2], [-9, 2], [-5, 40], [-3, 66], [-7, 62], [-14, 34], [-19, 12]];
const BACK = [[9, -5], [16, -5], [15, 14], [7, 46], [1, 64], [4, 44], [8, 14]];
function blade(g, ang, ox, oy) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const P = (u, v) => [Math.round(ox + u * ca - v * sa), Math.round(oy + u * sa + v * ca)];
  const flat = sh => sh.flatMap(([u, v]) => P(u, v));
  const pts = flat(WEDGE);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 2], [3, 3]]) poly(g, dx > 1 ? '#0b0d16' : ink, pts.map((v, i) => v + (i % 2 ? dy : dx)));
  poly(g, '#2c344a', pts);
  poly(g, '#465169', flat(FACE));
  poly(g, '#1a2031', flat(BACK));
  // scour on the face: long streaks running to the lip
  for (let k = 0; k < 6; k++) {
    const u0 = -18 + k * 2.2, a = P(u0, 4 + k * 3), b = P(-6 + k * 0.4, 58 - k * 2);
    line(g, k % 2 ? '#56637a' : '#3b4660', a[0], a[1], b[0], b[1]);
  }
  // two cast ribs across, ink under a lit edge
  for (const v of [16, 36]) {
    const w0 = v < 20 ? -20 : -16, w1 = v < 20 ? 15 : 11;
    const a = P(w0 + 1, v), b = P(w1 - 1, v), a2 = P(w0 + 1, v - 1), b2 = P(-6, v - 1);
    line(g, ink, a[0], a[1], b[0], b[1], 2); line(g, '#6c7a8c', a2[0], a2[1], b2[0], b2[1]);
  }
  // the lip, worn bright along the last span of the face edge
  for (let v = 44; v <= 70; v++) {
    const u = -15 + (v - 34) * 0.33;
    const p = P(Math.min(u, -3), v);
    box(g, v > 58 ? '#a2abab' : '#849096', p[0], p[1], 2, 1);
  }
  // the hub: a great pin through the divider's foot, its cheek plates bolted
  box(g, ink, ox - 15, oy - 9, 30, 6); box(g, '#2c344a', ox - 14, oy - 8, 28, 4); box(g, '#465169', ox - 14, oy - 8, 28, 1);
  oval(g, ink, ox, oy, 11, 11); oval(g, '#343e54', ox, oy, 10, 10); oval(g, '#46516a', ox - 2, oy - 2, 6, 6);
  oval(g, ink, ox, oy, 4, 4); oval(g, '#536479', ox, oy, 3, 3); box(g, '#849096', ox - 2, oy - 2, 2, 1);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.3; box(g, ink, Math.round(ox + Math.cos(a) * 7) - 1, Math.round(oy + Math.sin(a) * 7) - 1, 2, 2); }
}
const BLADE_ANG = -0.62; // radians: the lip swung toward the right exit
function bakeBlade(S) {
  // three frames of the slow creak (11 s): the blade never moves more than a degree
  S.blade = [-0.016, 0, 0.016].map(d => plate(220, 180, g => blade(g, BLADE_ANG + d, 110, 30)));
}

// --- the floor door's jambs and the warm hint at the A4 exit (over the terrain) -----------------
function terrainOver(g, T) {
  // floor door (cols 13-16, row 33): lit rims on the jamb tiles, a black throat between
  for (const [x, s] of [[192, 1], [272, -1]]) {
    const e = s > 0 ? x + 15 : x;
    box(g, ink, e, 528, 1, 16); box(g, '#849096', e - s, 528, 1, 16); box(g, '#536479', e - 2 * s, 528, 1, 16);
  }
  box(g, '#a2abab', 192, 528, 16, 1); box(g, '#a2abab', 272, 528, 16, 1);
  // the Keeper's lamp through the A4 door: the last metre of floor catches a little warmth
  for (let x = 432; x < 480; x++) if (!T.solid(x >> 4, 15) && T.solid(x >> 4, 16)) {
    const w = (x - 432) / 48;
    box(g, w > 0.5 ? '#e8c9a0' : '#c9b79a', x, 256, 1, 1);
    if (w > 0.3) box(g, '#a88c76', x, 257, 1, 1);
  }
}

// --- live: the blade creaks; something falls through the far shaft and never lands --------------
function backLive(g, f, S) {
  const cam = f.cam, t = time(f);
  // the falling one: every 26 s, down the far shaft into the black. It shows only through the
  // open air right of the calm walls and below the divider, and passes behind the blade.
  const farP = S.planes[0];
  if (farP && !still(f)) {
    const ph = (t % 26) / 26;
    if (ph < 0.2) {
      const u = ph / 0.2, p = at(cam, farP.kx, 330, 0), q = at(cam, farP.ky, 0, 150 + u * u * 520);
      const c0 = at(cam, 1, 232, 168), c1 = at(cam, 1, 470, 528);
      g.save(); g.beginPath(); g.rect(c0.x, c0.y, c1.x - c0.x, c1.y - c0.y); g.clip();
      const tw = Math.floor(t * 3) % 2;
      box(g, ink, p.x - 1, q.y - 1, 4, 7); box(g, '#2c3449', p.x, q.y, 2, 5); box(g, '#3e4860', p.x + tw, q.y, 1, 2);
      g.restore();
    }
  }
  // clip the blade under the divider's foot (it hangs from inside the solid)
  const k = still(f) ? 1 : Math.round(1 + Math.sin(t * 2 * Math.PI / 11));
  g.drawImage(S.blade[k], HUB.x - 110 - Math.round(cam.x), HUB.y - 30 - Math.round(cam.y));
}

export default room({
  far, mid, wall,
  k: { far: [0.12, 0.08], mid: [0.5, 0.4] },
  terrain: terrainOver,
  bake(f, S) { bakeBlade(S); },
  live: { back: backLive },
});
