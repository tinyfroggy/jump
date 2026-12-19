import { room } from '../astra/world.js';
import { ink } from '../../../core/palette.js';

const wood = [ink, '#372138', '#603043', '#92514d'];
const vellum = [ink, '#533044', '#8f5353', '#bd805e'];
const wax = [ink, '#562039', '#922944', '#c75551'];

// Crowded book presses. Some volumes are chained shut, others have slipped
// down on their sides. Let the writing floor fall into shadow below the desk.
function presses({ box, line }, w, h) {
  box('#21182f', 0, 0, w, h);
  for (let y = 18; y < h; y += 48) {
    for (let x = 0; x < w; x += 73) {
      const side = (x + y) % 4 === 0, n = y > 206 ? 1 : 2;
      for (let i = 0; i < (side ? 4 : 7); i++) {
        const a = x + i * 9, b = y + (i * 13 + x + y) % 17;
        box(i % 3 === 0 ? wood[1] : wood[n], a, b, 7, y + 39 - b);
        box(wood[n + 1], a + 1, b + 2, 1, 9);
        box(ink, a, b + 6, 7, 2);
        box(wood[n + 1], a + 1, y + 31, 5, 1);
      }
      if (side) for (let i = 0; i < 3; i++) {
        box(wood[n], x + 36, y + 32 - i * 8, 26, 6);
        box(wood[n + 1], x + 39, y + 33 - i * 8, 19, 2);
      }
      if ((x + y) % 3 === 0) line(ink, 2, x, y, x + 27, y + 21, x + 52, y + 23, x + 68, y + 9);
      box(ink, x + 64, y - 5, 9, 48);
      box(wood[n], x + 66, y - 6, 2, 48);
    }
    box(ink, 0, y + 39, w, 7);
    box(wood[y > 206 ? 1 : 2], 0, y + 40, w, 2);
  }
}

// The master ledger fans out from a stitched spine. Follow each page's
// curve with the marginal rules and rows of names.
function folio({ box, line, oval, shape, tendon }, d) {
  const edge = i => 78 - Math.round(17 * Math.sin(Math.PI * i / 98)) - Math.floor(i / 10);
  for (let i = 102; i >= 0; i--) {
    const x = 222 + i * d, y = edge(i);
    box(ink, x, y + 8, 1, 99);
    box(wood[2], x, y + 10, 1, 92);
    if (i > 95) continue;
    for (let j = 3; j >= 0; j--) {
      const top = y + j * 4;
      box(vellum[1], x, top, 1, 90);
      box(j ? vellum[2] : vellum[3], x, top + 1, 1, 87);
    }
    if (i < 12 || i > 91) box(vellum[i < 5 ? 1 : 2], x, y, 1, 89);
    for (const a of [7, 78]) box(wood[2], x, y + a, 1, 1);
    if (i === 84) box(wood[2], x, y + 4, 1, 79);
  }
  for (let j = 0; j < 10; j++) {
    for (let i = d > 0 && j < 3 ? 36 : 17; i < 76 - (j * 7 + d) % 21; i += 5) {
      const n = (i * 7 + j * 13 + d) % 9;
      if (n < 2) continue;
      const x = 222 + i * d, y = edge(i) + 15 + j * 6;
      line(vellum[1], 1, x, y, x + 2 * d, y - n % 4, x + 3 * d, y, x + d * 5, y - 1);
    }
  }
  if (d > 0) {
    box(wax[2], 236, 84, 16, 15);
    line(vellum[3], 2, 241, 96, 241, 87, 247, 87, 248, 91, 242, 92, 247, 96);
  } else {
    shape(wax[1], 149, 130, 163, 131, 162, 197, 156, 190, 149, 205);
    for (const [r, c] of [[13, ink], [11, wax[2]], [8, wax[3]], [6, wax[1]]]) oval(c, 156, 138, r);
    line(vellum[3], 1, 153, 139, 156, 134, 159, 139, 156, 141, 153, 139);
  }
  // Hands grown into the reading stand hold the curling leaves open.
  const x = 222 + d * 99;
  tendon(wood, x + d * 24, 213, 14, x + d * 11, 157, 8, x, 117, 10);
  for (let i = 0; i < 4; i++) {
    const y = 103 + i * 7;
    tendon(vellum, x + d * 3, y + 8, 4, x - d * (12 - i), y, 4, x - d * (21 - i * 2), y + 5, 2);
  }
}

function stand(p) {
  const { box, line, oval, post, wheel, shape } = p;
  for (const x of [108, 334]) post(wood, x - 6, 0, 13, 229);
  for (const [r, c] of [[86, ink], [82, wood[3]], [80, wood[1]], [74, wood[2]], [67, ink], [64, '#bb6047']])
    oval(c, 222, 97, r);
  for (let i = -6; i <= 6; i++) {
    const a = i * Math.PI / 12;
    line(wood[1], 3, 222, 97, 222 + Math.sin(a) * 72, 97 - Math.cos(a) * 72);
    oval(vellum[3], 222 + Math.sin(a) * 77, 97 - Math.cos(a) * 77, 2);
  }
  for (const d of [-1, 1]) {
    line(ink, 15, 222 + d * 121, 161, 222 + d * 44, 227);
    line(wood[2], 5, 222 + d * 121, 161, 222 + d * 44, 227);
    folio(p, d);
  }
  for (let i = 0; i < 9; i++) line(wood[3], 2, 217, 81 + i * 10, 227, 85 + i * 10);
  wheel(wood, 222, 182, 13);
  // Split vane and the brass ferrule of the scribe's great quill.
  shape(ink, 374, 169, 378, 108, 400, 77, 442, 69, 427, 110, 407, 134);
  for (let i = 0; i < 21; i++) {
    const x = 381 + i * 2, y = 145 - i * 3;
    if (i !== 6 && i !== 16) line(vellum[2], 3, x, y, x + 4, y - 31 + Math.abs(i - 11));
    if (i !== 8) line(wood[3], 2, x, y, x + 23 - Math.abs(i - 9), y - 14);
  }
  line(vellum[3], 2, 362, 181, 382, 142, 415, 94, 437, 73);
  for (const [x, y] of [[386, 123], [401, 105], [416, 84]])
    shape(ink, x - 4, y - 6, x + 2, y - 6, x + 4, y + 6);
  line(ink, 2, 403, 117, 422, 111);
  line(ink, 1, 388, 137, 407, 128);
  line(vellum[2], 5, 367, 171, 371, 164);
  box(ink, 343, 179, 38, 21);
  box(wood[1], 346, 182, 30, 14);
  box(wood[3], 348, 184, 3, 7);
  box(wood[2], 353, 184, 1, 4);
  box(wood[2], 350, 177, 24, 4);
  box(vellum[3], 352, 178, 7, 1);
  for (const x of [99, 345]) {
    wheel(wood, x, 205, 12);
    box(wood[3], x - 2, 203, 4, 4);
  }
  for (let i = 0; i < 5; i++) box('#d882591b', 0, 199 + i * 11, 480, 57 - i * 11);
}

export default room(stand, null, presses);
