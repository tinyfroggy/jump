// MV-04 secrets: Vessels (+1 max HP each, glyph 'o'), stamped into the maps by author-works.mjs
// after the doors and the density pass's foes.
//   pocket: a 1-wide hollow in thick rock behind a cracked face. (c, r) is the floor cell the
//           player stands on; the face is at c + dir (2 tall), the Vessel at c + 2*dir.
//   closet: a cracked closet built into a floor corner. (c, r) is the corner floor cell against
//           the wall at c + dir; the closet's inside is c .. c - 2*dir, its cracked face at
//           c - 3*dir (3 tall), its roof one row above the face, the Vessel at c - dir.
export const VESSELS = [
  { room: 'A8', kind: 'pocket', c: 53, r: 11, dir: 1 },   // Sealed Bin, east wall
  { room: 'B2', kind: 'closet', c: 1, r: 15, dir: -1 },   // Long Gallery, far west floor
  { room: 'B5', kind: 'closet', c: 28, r: 117, dir: 1 },  // Chute Sluice, deep east corner
  { room: 'B8', kind: 'closet', c: 138, r: 15, dir: -1 }, // Shutter Works, under the flayers
  { room: 'C4', kind: 'pocket', c: 5, r: 64, dir: -1 },   // Hanging Rail, west wall low down
  { room: 'A13', kind: 'closet', c: 28, r: 13, dir: 1 },  // Weighing Hall, the Weighmaster's reward
  { room: 'B13', kind: 'closet', c: 28, r: 15, dir: 1 },  // Mending Loft, the Stitch Matron's reward
  { room: 'C13', kind: 'closet', c: 1, r: 15, dir: -1 },  // Bell Chapel, the Cog Abbess's reward
  { room: 'B15', kind: 'closet', c: 28, r: 15, dir: 1 },  // Scriptorium, the Scrivener's reward
];

export function stampVessels(R, errors) {
  for (const v of VESSELS) {
    const g = R[v.room], d = v.dir;
    const need = (c, r, ch) => { if (g.at(c, r) !== ch) errors.push(`${v.room}: vessel ${v.kind} at ${v.c},${v.r}: ${c},${r} is '${g.at(c, r)}', wanted '${ch}'`); };
    if (v.kind === 'pocket') {
      need(v.c + d, v.r, '#'); need(v.c + d, v.r - 1, '#'); need(v.c + 2 * d, v.r, '#'); need(v.c + 2 * d, v.r - 1, '#'); need(v.c + 3 * d, v.r, '#');
      g.set(v.c + d, v.r, 'X').set(v.c + d, v.r - 1, 'X').set(v.c + 2 * d, v.r - 1, '.').set(v.c + 2 * d, v.r, 'o');
    } else {
      for (let k = 0; k <= 3; k++) for (let r = v.r - 3; r <= v.r; r++) need(v.c - k * d, r, '.');
      for (let k = 0; k <= 3; k++) g.set(v.c - k * d, v.r - 3, '#');
      for (let r = v.r - 2; r <= v.r; r++) g.set(v.c - 3 * d, r, 'X');
      g.set(v.c - d, v.r, 'o');
    }
  }
}
