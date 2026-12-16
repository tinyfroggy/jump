// Intake masonry. Keep decorative cuts inside the iron. Only the pale cap
// marks standing height, even where a bracket has torn off underneath it.
const voidInk = '#090b1b', black = '#0e1124', joint = '#191e34';
export const metal = {
  // shadow, web, flange, edge, reflected light, worn copper
  A1: ['#171d32', '#263249', '#384960', '#536b80', '#879797', '#866253'],
  A2: ['#211b2e', '#342939', '#513845', '#775553', '#aa8061', '#974c40'],
  A3: ['#151a30', '#252d45', '#38445b', '#52637a', '#829599', '#82504d'],
  A4: ['#211c30', '#37283a', '#4d3644', '#755047', '#b49067', '#965944'],
  A5: ['#191729', '#2b263b', '#443a4d', '#685966', '#9d8a7b', '#9a5443'],
  A6: ['#141a2b', '#222d42', '#34475c', '#536d7c', '#88a19c', '#8b5146'],
  A7: ['#171a2d', '#292c42', '#424258', '#686475', '#a3998c', '#a85a46'],
  A8: ['#121222', '#201e31', '#353145', '#544e61', '#888284', '#9e4537'],
  // Vertebrae cast-iron foundry palettes (shadow, casting web, oxidized flange, copper rim, amber glint, ember rust)
  B1: ['#1c1324', '#331d34', '#542c41', '#864850', '#c47e62', '#cf5c40'],
  B2: ['#1b1324', '#311d34', '#502c41', '#82464f', '#bf7c61', '#cb5b40'],
  B3: ['#191425', '#2f1f35', '#4d2e43', '#7c4b54', '#b88369', '#c76143'],
  B4: ['#1d1325', '#351e35', '#572e43', '#8a4a52', '#c78566', '#d46342'],
  B5: ['#181629', '#2b2239', '#483249', '#754b57', '#b27f6b', '#bf5b42'],
  B7: ['#1b1323', '#321e34', '#522d41', '#844951', '#c18064', '#cf5e40'],
  B8: ['#1d1324', '#361f35', '#582f42', '#8c4c53', '#c88868', '#d66442'],
  // Registry compressed-folio & verdigris metal-shoe palettes (shadow, binding, verdigris, page edge, parchment glint, wax seal)
  C1: ['#101c2a', '#1d3240', '#2f505a', '#517976', '#8eb096', '#9a6858'],
  C2: ['#15182b', '#272940', '#444158', '#6b5f6c', '#a89284', '#b56c54'],
  C3: ['#0e1b29', '#1b303e', '#2d4d58', '#4d7675', '#85a993', '#9a6152'],
  C4: ['#0f1a28', '#1d2f3e', '#304d58', '#527876', '#8ba992', '#995f52'],
  C5: ['#12182a', '#222b3e', '#374857', '#5b7274', '#94a58c', '#a35c4e'],
  C6: ['#141628', '#27243b', '#41354f', '#6b4d61', '#a37b80', '#b54c4c'],
  C7: ['#111829', '#1f2b3c', '#334855', '#557072', '#8da08c', '#a1584d'],
  C8: ['#121728', '#21293a', '#354352', '#586a6e', '#8f9d8a', '#9c594d'],
  C9: ['#151627', '#262539', '#3f384d', '#675665', '#a18984', '#b05d4e'],
};

function rivet(box, x, y, m) {
  box(voidInk, x, y, 3, 3);
  box(m[3], x, y, 2, 2);
  box(m[4], x, y, 1, 1);
}

function rail({ box }, x, y, m, lip, seed, left, right) {
  box(lip, x, y, 16, 2);
  box(m[4], x, y + 2, 16, 1);
  box(m[2], x, y + 3, 16, 3);
  box(black, x, y + 6, 16, 2);
  box(m[1], x, y + 8, 16, 1);
  box(m[3], x + seed % 5, y + 3, 6, 1);
  if (seed % 4 === 0) {
    // A lapped patch with a folded, oxidised lower edge.
    box(m[5], x + 2, y + 3, 12, 5);
    box(m[1], x + 3, y + 4, 10, 4);
    rivet(box, x + 4, y + 4, m);
    rivet(box, x + 10, y + 4, m);
  } else {
    box(black, x + 11, y + 3, 1, 3);
    box(m[3], x + 12, y + 3, 1, 3);
    if (seed % 3) rivet(box, x + 4, y + 3, m);
  }
  for (const d of [left ? 0 : -1, right ? 12 : -1]) {
    if (d < 0) continue;
    box(m[3], x + d, y + 2, 4, 7);
    rivet(box, x + d + 1, y + 4, m);
  }
}

function grate({ box }, grid, c, r, x, y, m, lip, id) {
  const endL = grid.kind(c - 1, r) !== 'oneway';
  const endR = grid.kind(c + 1, r) !== 'oneway';
  box(black, x, y, 16, 5);
  box(lip, x, y, 16, 1);
  box(m[4], x, y + 1, 16, 1);
  for (let j = 1; j < 16; j += 4) box(m[2], x + j, y + 2, 2, 2);
  box(m[3], x, y + 4, 16, 1);
  if (id && id[0] === 'B') box(m[5], x + 1, y + 3, 14, 1);
  if (!endL && !endR) {
    const peg = (c + r) % 2 === 0 ? 3 : 9;
    box(black, x + peg, y + 5, 5, 3);
    box(m[2], x + peg + 1, y + 5, 3, 2);
    box(m[4], x + peg + 1, y + 5, 1, 1);
  }
  for (const side of [-1, 1]) {
    if (side < 0 ? !endL : !endR) continue;
    const a = side < 0 ? x : x + 15;
    for (let j = 0; j < 5; j++) {
      const u = a - side * j;
      box(black, u, y + 2, 1, 8 - j);
      box(m[2], u, y + 2, 1, 6 - j);
      box(m[5], u, y + 7 - j, 1, 1);
    }
    rivet(box, side < 0 ? x + 1 : x + 12, y + 2, m);
  }
}

// Fluted pipes in the pier cores. The pairs share collars across courses.
function conduits({ box }, x, y, c, r, m) {
  const wide = c % 3 !== 0;
  if (c % 5 === 2) {
    box(m[0], x + 1, y, 14, 16);
    box(m[1], x + 2, y, 1, 16);
    box(voidInk, x + 5, y, 7, 16);
    box(m[0], x + 10, y, 1, 16);
    if (r % 2) {
      box(black, x + 1, y + 4, 14, 7);
      box(m[1], x + 1, y + 5, 14, 4);
      box(m[2], x + 2, y + 5, 10, 1);
    }
    return;
  }
  for (const d of wide ? [2, 11] : [1, 6, 11]) {
    const w = wide && d === 2 ? 7 : 4;
    box(m[0], x + d, y, w, 16);
    box(m[1], x + d + 1, y, 1, 16);
    box(joint, x + d + w - 1, y, 1, 16);
  }
  // Leaking joints leave short streaks down the inside of the channel.
  if ((c * 11 + r * 7) % 13 < 2) {
    box('#392138', x + 5, y, 3, 12);
    box('#563043', x + 6, y, 1, 8);
    box('#432338', x + 9, y, 1, 15);
    box(m[5], x + 5, y + 6, 1, 2);
  }
  if ((r + c * 3) % 4 === 0) {
    box(voidInk, x, y + 4, 16, 7);
    box(m[1], x, y + 5, 16, 4);
    box(m[2], x + 2, y + 5, 9, 1);
    box(black, x + 4, y + 6, 2, 2);
    box(black, x + 11, y + 6, 2, 2);
  }
}

function jamb({ box }, x, y, side, m, seed) {
  const edge = side < 0 ? x : x + 15;
  for (let d = 0; d < 6; d++) {
    const u = edge - side * d;
    box([black, m[3], m[2], m[1], m[2], black][d], u, y, 1, 16);
    if (seed % 3 === 0) {
      box(m[0], u, y + 3, 1, 6);
      box(m[2], u, y + 4, 1, 3);
    }
  }
  if (seed % 3 === 0) rivet(box, side < 0 ? x + 2 : x + 11, y + 4, m);
  if (seed % 5 === 1) box(m[5], edge - side * 2, y + 2, 1, 8);
}

function soffit({ box }, x, y, m, seed, left, right) {
  box(black, x, y + 9, 16, 7);
  if (left || right) {
    // Recess the bevel into an unbroken dark collision silhouette.
    for (let j = 0; j < 16; j++) {
      const d = Math.min(left ? j : 16, right ? 15 - j : 16);
      const h = Math.max(0, (left && right ? 4 : 7) - d);
      box(voidInk, x + j, y + 15 - h, 1, h + 1);
      box(m[2], x + j, y + 12 - h, 1, 3);
      box(m[3], x + j, y + 13 - h, 1, 1);
    }
  } else if (seed % 3 === 0) {
    box(m[2], x, y + 9, 16, 6);
    for (let j = 1; j < 16; j += 3) box(voidInk, x + j, y + 10, 2, 5);
    box(m[3], x + 1, y + 9, 13, 1);
  } else {
    box(m[1], x, y + 10, 16, 4);
    box(m[2], x, y + 13, 16, 1);
    box(m[3], x + 1, y + 13, seed % 9 + 3, 1);
    box(m[0], x + 8, y + 9, 4, 6);
  }
}

// Vertebrae hollow cast-iron masonry: deep recessed foundry coffers with copper underside reflections.
function casting({ box }, x, y, c, r, m) {
  const mode = (c * 5 + r * 3) % 7;
  if (mode === 0 || mode === 3) {
    // Deep recessed hollow coffer with warm reflected furnace rim along bottom/left.
    box(m[0], x + 1, y + 1, 14, 14);
    box(voidInk, x + 3, y + 2, 10, 11);
    box(m[2], x + 1, y + 1, 2, 13);
    box(m[3], x + 1, y + 13, 13, 1);
    box(m[1], x + 4, y + 3, 2, 9);
    if ((c + r) % 2 === 0) box(m[5], x + 12, y + 2, 2, 4);
    return;
  }
  if (mode === 5) {
    // Ribbed furnace flue plate with horizontal louver vents.
    box(m[1], x + 1, y, 14, 16);
    for (let j = 2; j < 14; j += 4) {
      box(voidInk, x + 2, y + j, 12, 2);
      box(m[2], x + 2, y + j + 2, 12, 1);
    }
    box(m[3], x + 1, y + 1, 1, 14);
    return;
  }
  // Heavy riveted cast-iron web with paired vertical heat-ribs and oxidized leak streaks.
  conduits({ box }, x, y, c, r, m);
  if ((c * 7 + r * 13) % 9 === 0) {
    box(m[5], x + 3, y + 11, 10, 2);
    box(m[4], x + 4, y + 12, 4, 1);
  }
}

// Registry compressed-folio masonry: stacked archival page blocks clamped in verdigris metal shoes.
function folio({ box }, x, y, c, r, m) {
  const mode = (c * 7 + r * 5) % 8;
  if (mode === 0 || mode === 3 || mode === 6) {
    // Compressed horizontal folio leaves clamped by a vertical verdigris metal binder shoe.
    box(m[0], x + 1, y + 1, 14, 14);
    for (let j = 2; j < 14; j += 3) {
      box(m[1], x + 2, y + j, 12, 2);
      box(m[3], x + 3 + ((c + j) % 3), y + j, 7, 1);
    }
    box(m[2], x + 6, y + 1, 4, 14);
    box(m[3], x + 7, y + 2, 1, 12);
    if ((c + r) % 3 === 0) box(m[5], x + 7, y + 6, 2, 3);
    return;
  }
  if (mode === 4) {
    // Recessed index-drawer slot with brass pull-tab & paper slip corner.
    box(m[1], x + 1, y + 1, 14, 14);
    box(voidInk, x + 3, y + 3, 10, 10);
    box(m[2], x + 4, y + 4, 8, 2);
    box(m[4], x + 6, y + 8, 4, 2);
    box(m[5], x + 11, y + 4, 2, 5);
    return;
  }
  conduits({ box }, x, y, c, r, m);
  if ((c * 5 + r * 11) % 7 === 0) {
    box(m[3], x + 2, y + 6, 12, 1);
    box(m[5], x + 10, y + 7, 3, 3);
  }
}

// A single pale split runs through successive courses of the breakable panel.
function fracture({ box, line }, x, y, r, m, id) {
  const d = r % 2 ? 1 : -1;
  const mid = x + 8;
  box(m[1], x + 5, y, 6, 16);
  const path = [mid, y, mid + 3 * d, y + 4, mid - 2 * d, y + 8,
    mid + d, y + 11, mid, y + 15];
  // Keep the dark bevel inside this tile even when its neighbour is air.
  line(voidInk, 2, mid, y + 1, ...path.slice(2));
  line(id && id[0] === 'B' ? '#ebd0ae' : id && id[0] === 'C' ? '#d4e6bb' : '#b3c4bd', 1, ...path);
  line(m[4], 1, mid - 2 * d, y + 8, mid - 5 * d, y + 7, mid - 6 * d, y + 4);
  line(m[3], 1, mid + d, y + 11, mid + 4 * d, y + 12, mid + 5 * d, y + 10);
}

export function intakeTile(p, grid, id, c, r, lip) {
  const x = c * 16, y = r * 16, m = metal[id];
  if (grid.kind(c, r) === 'oneway') return grate(p, grid, c, r, x, y, m, lip, id);
  const seed = (c * 31 + r * 17 + c * r * 7) % 101;
  const left = !grid.solid(c - 1, r), right = !grid.solid(c + 1, r);
  p.box(black, x, y, 16, 16);
  if (id[0] === 'B') casting(p, x, y, c, r, m);
  else if (id[0] === 'C') folio(p, x, y, c, r, m);
  else conduits(p, x, y, c, r, m);
  if (left) jamb(p, x, y, -1, m, seed);
  if (right) jamb(p, x, y, 1, m, seed);
  if (!grid.solid(c, r + 1)) soffit(p, x, y, m, seed, left, right);
  if (grid.kind(c, r) === 'cracked') fracture(p, x, y, r, m, id);
  else if (!grid.solid(c, r - 1)) rail(p, x, y, m, lip, seed, left, right);
}

// The mouths of the drainpipes are cast around a worker's clenched jaw.
function drain({ box, oval, line }, x, y, m, long) {
  const bone = '#986958', bruise = '#532838', sinew = '#743644';
  const h = long ? 57 : 39;
  oval(voidInk, x, y + 18, 16, 18);
  box(voidInk, x - 16, y + 16, 33, h - 16);
  for (const d of [-1, 1]) {
    const a = x + d * 14;
    line(m[1], 4, a, y + h - 3, a, y + 11, x + d * 6, y + 4, x, y + 3);
    line(m[3], 1, a, y + h - 4, a, y + 10, x + d * 6, y + 3, x, y + 2);
    line(m[2], 2, a - d * 4, y + h - 3, a - d * 4, y + 23, a, y + 18);
    for (let j = 0; j < 3; j++) {
      const u = x + d * (3 + j * 2);
      line(bruise, 2, u, y + 19, u - d * 2, y + 26, u, y + h - 2);
      line(sinew, 1, u, y + 20, u - d * 2, y + 26, u, y + h - 8 - j * 3);
    }
    if (long) for (let j = 0; j < 4; j++) {
      const v = y + 31 + j * 5;
      line(m[1], 3, x + d * 3, v, a - d * 2, v - 5);
      line(m[3], 1, x + d * 3, v - 1, a - d * 2, v - 6);
    }
    for (const v of [y + 15, y + h - 5]) {
      box(black, a - 4, v - 2, 9, 6);
      box(m[2], a - 4, v - 1, 9, 3);
      rivet(box, a - 1, v - 1, m);
    }
  }
  for (let j = 26; j < h - 4; j += 5) {
    box(bruise, x - 3, y + j, 7, 4);
    box(bone, x - 2, y + j, 5, 1);
    box(sinew, x - 1, y + j + 1, 3, 2);
  }
  oval(bruise, x, y + 14, 10, 9);
  oval(sinew, x, y + 13, 8, 8);
  oval(bone, x, y + 12, 7, 6);
  box(bruise, x - 6, y + 12, 13, 6);
  for (const d of [-1, 1]) {
    line('#bd8870', 1, x + d, y + 7, x + d * 4, y + 8, x + d * 6, y + 10);
    line(voidInk, 3, x + d * 6, y + 12, x + d * 2, y + 14);
    line(bone, 2, x + d * 7, y + 15, x + d * 5, y + 17, x + d * 4, y + 23);
    line(m[3], 1, x + d * 12, y + 14, x + d * 7, y + 14, x + d * 5, y + 20);
    box(m[4], x + d * 8, y + 13, 1, 3);
  }
  box(voidInk, x - 3, y + 18, 7, 7);
  box(bone, x, y + 14, 1, 3);
  for (let j = -3; j <= 3; j += 2) {
    box('#c19078', x + j, y + 18, 1, j === 1 ? 1 : 2);
    box(bone, x + j, y + 23, 1, 2);
  }
  box(m[1], x - 13, y + h - 4, 27, 5);
  box(m[3], x - 12, y + h - 4, 25, 1);
  for (let i = -10; i <= 10; i += 3) box(voidInk, x + i, y + h - 3, 2, 4);
}

// The same bolted housing serves a different purpose on each floor.
export function wallFitting(p, x, y, m, kind, long = true) {
  drain(p, x, y, m, long);
  inset(p, x, y, m, kind);
}

function inset({ box, oval, line, wheel }, x, y, m, kind) {
  if (kind === 'mouth') return;
  if (kind === 'winch') {
    for (const d of [-1, 1]) {
      box(black, x + d * 10 - 2, y + 13, 5, 21);
      box(m[2], x + d * 10 - 1, y + 13, 2, 21);
      for (let j = 16; j < 34; j += 4) box(m[4], x + d * 10 - 1, y + j, 2, 1);
    }
    wheel([voidInk, m[1], m[2], m[3]], x, y + 15, 13);
    for (let i = -1; i <= 1; i++) {
      box(m[5], x - 8 + i, y + 15 + i, 6, 1);
      box(m[5], x + 3 + i, y + 15 + i, 6, 1);
    }
    oval(m[4], x, y + 15, 2);
    box(black, x - 1, y + 14, 3, 2);
  } else if (kind === 'shroud') {
    oval(m[2], x, y + 13, 10, 11);
    oval(voidInk, x, y + 14, 9, 11);
    oval(m[3], x, y + 13, 6, 8);
    for (let j = 0; j < 6; j++) {
      const u = j < 2 ? 5 : 7, v = y + 9 + j * 3;
      line(m[1], 3, x - u, v, x + u, v + 3);
      line(m[3], 1, x - u, v - 1, x + u, v + 2);
    }
    line(black, 2, x - 6, y + 13, x + 5, y + 15);
    line(m[5], 1, x - 6, y + 15, x + 4, y + 17);
    for (const d of [-1, 1]) box(m[4], x + d * 8, y + 11, 1, 5);
  } else if (kind === 'seal') {
    // Petals of the Keeper's seal close over the face.
    oval(black, x, y + 15, 12);
    oval(m[3], x, y + 15, 11);
    oval(voidInk, x, y + 15, 10);
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      line(m[2], 3, x, y + 15, x + Math.cos(a) * 8, y + 15 + Math.sin(a) * 8);
      line(m[4], 1, x, y + 15, x + Math.cos(a) * 7, y + 15 + Math.sin(a) * 7);
    }
    oval(black, x, y + 15, 5);
    oval(m[5], x, y + 15, 3, 4);
    box(m[4], x, y + 12, 1, 5);
  } else if (kind === 'barred') {
    for (let j = -6; j <= 6; j += 4) {
      box(black, x + j - 1, y + 9, 3, 16);
      box(m[3], x + j, y + 9, 1, 15);
    }
    for (const v of [8, 23]) {
      box(m[2], x - 9, y + v, 19, 3);
      box(m[3], x - 9, y + v, 19, 1);
      rivet(box, x - 8, y + v, m);
      rivet(box, x + 6, y + v, m);
    }
  }
}

export function truss({ box, line }, x, y, w, h, m) {
  box(voidInk, x, y, w, h);
  for (let k = 0; k < 3; k++) {
    box(m[0], x, y + 3 + k * 4, w, 2);
    box(m[1], x, y + 3 + k * 4, w, 1);
  }
  const n = Math.max(1, Math.round(w / 40));
  for (let i = 0; i < n; i++) {
    const a = x + Math.round(w * i / n) + 2, b = x + Math.round(w * (i + 1) / n) - 3;
    const mid = Math.round((a + b) / 2);
    line(m[1], 5, a, y + 2, mid, y + h - 4, b, y + 2);
    line(m[3], 1, a, y + 1, mid, y + h - 5, b, y + 1);
    line(m[2], 1, a, y + 4, mid, y + h - 2, b, y + 4);
    box(m[2], mid - 4, y + h - 6, 9, 6);
    rivet(box, mid - 1, y + h - 5, m);
  }
  box(m[2], x, y, w, 1);
  box(m[1], x, y + h - 1, w, 1);
}

// Hand-fit the large castings between existing rails. A level edited under
// a casting loses that whole fitting instead of bridging a new doorway.
const fittings = {
  A1: {
    drains: [[56, 11, 'shroud'], [417, 14, 'shroud'], [24, 217, 'barred', false]],
    braces: [[6, 72, 80, 18], [389, 94, 86, 23], [198, 6, 50, 18]],
  },
  A2: {
    drains: [[48, 38, 'winch'], [184, 14, 'barred'], [296, 14], [408, 14, 'barred'], [520, 7], [923, 32, 'winch']],
    braces: [[134, 234, 196, 19], [631, 205, 162, 29], [552, 236, 70, 19], [807, 236, 48, 19]],
  },
  A3: {
    drains: [[48, 43, 'winch'], [277, 33], [427, 32, 'winch'], [40, 321, 'winch'],
      [144, 491, 'barred', false], [389, 474, 'winch', false]],
    braces: [[8, 11, 137, 23], [310, 267, 165, 25], [61, 315, 75, 22], [262, 394, 68, 13]],
  },
  A4: {
    drains: [[73, 20, 'seal'], [409, 20, 'seal'], [352, 219, 'mouth', false]],
    braces: [[8, 79, 110, 14], [362, 79, 110, 14], [95, 12, 76, 22], [310, 12, 74, 22]],
  },
  A5: {
    drains: [
      [48, 16, 'shroud'],
      [124, 16, 'barred'],
      [416, 18, 'winch'],
      [336, 212, 'mouth', false],
      [888, 16, 'mouth'],
    ],
    braces: [
      [10, 102, 74, 20],
      [84, 82, 68, 18],
      [630, 124, 100, 16],
      [742, 236, 68, 16],
      [870, 92, 82, 20],
    ],
  },
  A6: {
    drains: [
      [48, 14, 'shroud'],
      [552, 14, 'mouth'],
      [712, 14, 'barred'],
      [872, 14, 'mouth'],
      [48, 210, 'winch', false],
    ],
    braces: [
      [344, 210, 144, 20],
      [500, 236, 56, 16],
      [742, 142, 84, 20],
    ],
  },
  A7: {
    drains: [
      [64, 16, 'winch'],
      [416, 16, 'winch'],
      [440, 742, 'shroud', false],
    ],
    braces: [
      [12, 270, 152, 20],
      [314, 270, 152, 20],
      [12, 379, 150, 16],
      [314, 491, 150, 16],
      [12, 603, 150, 16],
      [314, 715, 150, 16],
      [118, 766, 84, 22],
    ],
  },
  A8: {
    drains: [
      [64, 14, 'barred'],
      [344, 14, 'mouth'],
      [904, 16, 'shroud'],
      [344, 210, 'mouth', false],
    ],
    braces: [
      [12, 210, 120, 22],
      [700, 210, 114, 22],
      [830, 210, 118, 22],
    ],
  },
  B1: {
    drains: [
      [1000, 268, 'winch', false],
      [1000, 524, 'barred', false],
      [1352, 662, 'mouth', true],
      [1004, 782, 'shroud', true],
      [1396, 1170, 'winch', true],
      [1396, 1682, 'mouth', true],
      [1396, 2060, 'barred', true],
      [1000, 2190, 'shroud', true],
      [1400, 2560, 'mouth', true],
      [1400, 2636, 'barred', false],
    ],
    braces: [
      [24, 2436, 128, 22],
      [240, 2436, 144, 22],
      [520, 2436, 136, 22],
      [760, 2436, 120, 22],
      [392, 2666, 80, 22],
      [808, 2672, 96, 22],
      [960, 1082, 152, 20],
      [960, 1738, 120, 16],
    ],
  },
  B3: {
    drains: [
      [64, 14, 'shroud', true],
      [40, 98, 'barred', false],
      [752, 4, 'winch', true],
      [888, 4, 'mouth', true],
      [432, 194, 'mouth', false],
    ],
    braces: [
      [786, 16, 72, 22],
      [346, 224, 60, 22],
      [458, 224, 62, 22],
      [684, 155, 118, 16],
      [822, 155, 124, 16],
    ],
  },
  B4: {
    drains: [
      [872, 14, 'winch', true],
      [928, 14, 'shroud', true],
      [56, 174, 'barred', false],
      [48, 390, 'mouth', false],
      [896, 276, 'winch', true],
    ],
    braces: [
      [810, 70, 136, 20],
      [12, 154, 148, 18],
      [332, 266, 104, 18],
      [796, 268, 148, 18],
      [70, 378, 108, 18],
      [348, 512, 108, 22],
      [474, 512, 106, 22],
    ],
  },
  B2: {
    drains: [
      [504, 206, 'shroud', true],
      [1352, 8, 'winch', true],
      [1448, 8, 'mouth', true],
      [1608, 218, 'barred', false],
      [1848, 8, 'winch', true],
      [2152, 206, 'mouth', true],
      [2840, 8, 'shroud', true],
      [2904, 206, 'barred', true],
    ],
    braces: [
      [536, 236, 96, 18],
      [968, 236, 96, 18],
      [1272, 236, 96, 18],
      [1336, 68, 128, 18],
      [1480, 236, 96, 18],
      [1736, 236, 128, 18],
      [2424, 236, 96, 18],
      [2872, 68, 96, 18],
    ],
  },
  B5: {
    drains: [
      [408, 266, 'shroud', true],
      [24, 458, 'winch', true],
      [408, 512, 'barred', true],
      [24, 782, 'mouth', true],
      [392, 914, 'winch', true],
      [24, 1034, 'shroud', true],
      [24, 1418, 'barred', true],
      [392, 1652, 'mouth', true],
    ],
    braces: [
      [56, 460, 72, 18],
      [56, 780, 96, 18],
      [56, 820, 72, 18],
      [56, 1420, 96, 18],
      [56, 1460, 72, 18],
      [56, 1740, 72, 18],
    ],
  },
  B7: {
    drains: [
      [24, 8, 'shroud', true],
      [120, 8, 'winch', true],
      [24, 92, 'barred', false],
      [1096, 218, 'mouth', false],
      [1560, 218, 'barred', false],
      [2264, 218, 'mouth', false],
      [2360, 218, 'shroud', false],
    ],
    braces: [
      [152, 8, 56, 18],
      [152, 48, 56, 18],
      [8, 68, 128, 18],
      [56, 108, 72, 18],
    ],
  },
  B8: {
    drains: [
      [600, 206, 'shroud', true],
      [1048, 188, 'winch', true],
      [1304, 170, 'mouth', true],
      [2056, 188, 'barred', true],
      [2152, 218, 'mouth', false],
    ],
    braces: [
      [632, 204, 56, 18],
      [632, 244, 96, 18],
      [1672, 236, 128, 18],
      [2088, 188, 56, 18],
    ],
  },
  C1: {
    drains: [
      [184, 8, 'seal', false],
      [24, 92, 'shroud', false],
      [200, 92, 'barred', true],
    ],
    braces: [
      [216, 8, 56, 18],
      [184, 52, 56, 18],
      [408, 236, 72, 18],
    ],
  },
  C2: {
    drains: [
      [24, 8, 'seal', true],
      [24, 92, 'shroud', true],
      [24, 266, 'barred', true],
      [392, 266, 'seal', true],
      [24, 458, 'mouth', true],
      [120, 458, 'seal', true],
    ],
    braces: [
      [8, 68, 72, 18],
      [8, 328, 72, 18],
      [152, 460, 72, 18],
    ],
  },
  C3: {
    drains: [
      [24, 8, 'seal', true],
    ],
    braces: [],
  },
  C4: {
    drains: [
      [24, 8, 'shroud', true],
      [392, 8, 'winch', true],
      [24, 206, 'barred', true],
      [424, 266, 'seal', true],
      [24, 398, 'mouth', true],
      [424, 590, 'shroud', true],
      [24, 782, 'winch', true],
    ],
    braces: [
      [56, 8, 56, 18],
      [376, 68, 96, 18],
      [56, 204, 56, 18],
      [408, 328, 72, 18],
      [56, 396, 56, 18],
      [56, 780, 56, 18],
    ],
  },
  C5: {
    drains: [
      [24, 8, 'seal', true],
      [408, 8, 'shroud', true],
      [584, 8, 'seal', true],
      [968, 8, 'barred', true],
      [1160, 8, 'seal', true],
      [1352, 8, 'shroud', true],
    ],
    braces: [
      [440, 8, 56, 18],
      [1000, 8, 56, 18],
      [1192, 8, 56, 18],
      [8, 68, 120, 18],
      [1336, 68, 96, 18],
    ],
  },
  C6: {
    drains: [
      [24, 8, 'mouth', true],
      [200, 8, 'barred', true],
      [312, 8, 'mouth', true],
      [440, 206, 'shroud', true],
      [24, 266, 'mouth', true],
      [232, 266, 'barred', true],
      [392, 476, 'seal', true],
    ],
    braces: [
      [8, 68, 72, 18],
      [8, 140, 120, 18],
      [56, 268, 120, 18],
      [264, 268, 56, 18],
      [8, 328, 72, 18],
    ],
  },
  C7: {
    drains: [
      [24, 8, 'seal', true],
      [120, 8, 'shroud', true],
      [392, 8, 'seal', true],
      [24, 92, 'barred', true],
      [24, 218, 'winch', true],
      [408, 266, 'seal', true],
    ],
    braces: [
      [8, 68, 120, 18],
      [376, 68, 96, 18],
      [56, 220, 120, 18],
      [8, 280, 72, 18],
      [392, 328, 72, 18],
      [8, 412, 120, 18],
    ],
  },
  C8: {
    drains: [
      [24, 8, 'seal', true],
      [120, 8, 'shroud', true],
      [808, 8, 'shroud', true],
      [904, 8, 'seal', true],
      [24, 92, 'barred', false],
      [856, 92, 'barred', false],
    ],
    braces: [
      [8, 68, 96, 18],
      [840, 68, 120, 18],
      [56, 108, 56, 18],
      [888, 108, 72, 18],
      [8, 268, 72, 18],
    ],
  },
  C9: {
    drains: [
      [24, 8, 'seal', true],
      [232, 8, 'mouth', false],
      [440, 8, 'seal', true],
      [24, 92, 'shroud', true],
      [24, 176, 'barred', true],
      [24, 260, 'seal', true],
      [24, 398, 'mouth', true],
      [24, 482, 'seal', true],
    ],
    braces: [
      [56, 8, 56, 18],
      [8, 68, 56, 18],
      [8, 152, 56, 18],
      [8, 236, 56, 18],
      [8, 460, 56, 18],
    ],
  },
};

// The world-pixel rects the fittings below can paint into (braces as authored;
// drains are drawn centred at x with a 37-wide, 58/40-high body). The terrain
// patch expands its dirty tiles to cover a fitting rect it touches, so a
// fitting that appears or vanishes after a grid change is repainted correctly.
export function fittingRects(id) {
  const f = fittings[id];
  if (!f) return [];
  const out = [];
  for (const [x, y, w, h] of f.braces) out.push({ x, y, w, h });
  for (const [x, y, , long = true] of f.drains) out.push({ x: x - 18, y, w: 37, h: long ? 58 : 40 });
  return out;
}

export function intakeFittings(p, { grid, id }) {
  const m = metal[id];
  function clear(x, y, w, h) {
    for (let r = y >> 4; r <= (y + h - 1) >> 4; r++)
      for (let c = x >> 4; c <= (x + w - 1) >> 4; c++)
        if (c >= grid.cols || r >= grid.rows || grid.authored(c, r) !== '#' || (!grid.solid(c, r - 1) && y < r * 16 + 9)) return false;
    return true;
  }
  for (const [x, y, w, h] of fittings[id].braces)
    if (clear(x, y, w, h)) truss(p, x, y, w, h, m);
  for (const [x, y, kind = 'mouth', long = true] of fittings[id].drains) {
    if (!clear(x - 18, y, 37, long ? 58 : 40)) continue;
    wallFitting(p, x, y, m, kind, long);
  }
}
