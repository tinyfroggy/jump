// Light painted into the space between the machinery and the playable floor.
// Nested contours keep the falloff on the same pixel grid as the scenery.
export function pool({ oval }, color, x, y, w, h, strength) {
  for (let i = 10; i > 0; i--) {
    const r = i / 10;
    const alpha = Math.round(strength * (1.12 - r) * (0.5 + r));
    oval(color + alpha.toString(16).padStart(2, '0'), x, y, Math.round(w * r), Math.round(h * r));
  }
}

export function shaft({ shape }, color, x, y, w, dx, dy, spread) {
  for (const [left, right, opacity] of [[0, 1, '10'], [0.08, 0.94, '0e'], [0.13, 0.19, '12'], [0.32, 0.65, '12'], [0.77, 0.8, '18']]) {
    const far = x + dx - spread;
    shape(color + opacity, x + w * left, y, x + w * right, y,
      far + (w + 2 * spread) * right, y + dy, far + (w + 2 * spread) * left, y + dy);
  }
}

// Let the original ink show through the haze on the focal silhouettes.
// This erases from the transparent lighting layer only.
function clearHaze({ g, oval }, x, y, w, h) {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  for (const r of [1, 0.86, 0.72, 0.58])
    oval('#00000066', x, y, Math.round(w * r), Math.round(h * r));
  g.restore();
}

function cradle(p) {
  p.box('#080c2644', 0, 0, 480, 272);
  pool(p, '#ffd589', 119, 127, 119, 112, 16);
  shaft(p, '#ffe5ad', 110, 98, 22, -67, 158, 22);
  shaft(p, '#9cdaee', 292, 20, 31, 51, 236, 28);
  pool(p, '#65ece9', 224, 129, 92, 112, 13);
  pool(p, '#7cd1de', 224, 189, 78, 22, 16);
  pool(p, '#12102e', 433, 153, 94, 136, 28);
  clearHaze(p, 224, 135, 32, 66);
}

function sorting(p) {
  p.box('#08092142', 0, 0, 960, 272);
  for (let x = 136; x < 640; x += 112) {
    pool(p, '#ff8c40', x, 100, 65, 100, 21);
    shaft(p, '#ffbd65', x - 16, 82, 24, -54, 142, 18);
    pool(p, '#f89b54', x - 48, 192, 56, 40, 9);
  }
  pool(p, '#09091e', 520, 130, 72, 192, 34);
  pool(p, '#ea4937', 768, 105, 146, 119, 8);
  shaft(p, '#ffb569', 705, 12, 22, -76, 176, 17);
  pool(p, '#ffb063', 736, 81, 39, 26, 12);
  pool(p, '#08091e', 888, 216, 106, 131, 36);
  clearHaze(p, 737, 82, 30, 16);
  clearHaze(p, 733, 139, 45, 29);
  p.line('#ffe0a980', 1, 709, 72, 730, 62, 748, 60);
  p.line('#fcb87880', 1, 695, 108, 707, 92);
}

function splitShaft(p) {
  p.box('#0909214c', 0, 0, 480, 544);
  shaft(p, '#a3dde7', 187, 16, 40, 38, 305, 33);
  shaft(p, '#b9e0eb', 219, 16, 10, 30, 252, 3);
  pool(p, '#99d5e9', 206, 104, 81, 165, 19);
  pool(p, '#a3c0d7', 223, 295, 66, 127, 18);
  pool(p, '#e8a75f', 359, 140, 78, 89, 16);
  pool(p, '#0a0b22', 61, 372, 117, 188, 40);
  pool(p, '#f84e3a', 183, 402, 103, 78, 15);
  pool(p, '#f78742', 206, 518, 136, 54, 24);
  for (const y of [160, 253, 346, 439]) pool(p, '#ffb468', 359, y + 7, 27, 46, 20);
  clearHaze(p, 185, 399, 43, 29);
  clearHaze(p, 356, 149, 62, 32);
  clearHaze(p, 197, 231, 42, 78);
}

function alcove(p) {
  p.box('#0b071c45', 0, 0, 480, 272);
  for (const x of [90, 144, 198]) {
    pool(p, '#ff8935', x, 145, 68, 83, 20);
    shaft(p, '#ffac47', x - 12, 142, 25, -30, 114, 18);
  }
  for (const x of [53, 94, 185, 208]) pool(p, '#ffae4c', x, 182, 36, 27, 21);
  pool(p, '#ffc65f', 104, 232, 51, 57, 28);
  pool(p, '#ffc46e', 151, 243, 39, 44, 21);
  pool(p, '#ffa757', 304, 96, 57, 70, 15);
  pool(p, '#09071c', 411, 191, 87, 138, 32);
  pool(p, '#ff9655', 359, 145, 35, 30, 19);
  pool(p, '#dd7852', 264, 220, 65, 41, 17);
  clearHaze(p, 144, 133, 29, 29);
  clearHaze(p, 365, 144, 19, 23);
  clearHaze(p, 304, 111, 31, 31);
}

function proving(p) {
  p.box('#08071c44', 0, 0, 960, 272);
  // Dusty twilight daylight pouring down the entry drop and across the proving bay.
  shaft(p, '#dfb58a', 208, 0, 56, -42, 214, 26);
  pool(p, '#d89a6a', 226, 98, 92, 92, 16);
  shaft(p, '#c8926e', 114, 102, 26, -34, 150, 20);
  pool(p, '#08081b', 42, 208, 78, 96, 32);
  // Focused warm brass inspection lamp framing the pistol stand.
  shaft(p, '#ffbe66', 426, 150, 28, 0, 106, 24);
  pool(p, '#ffc46a', 440, 236, 64, 48, 22);
  // Smoked clerestory light raking across the hanging proving targets.
  for (const x of [524, 636, 748]) {
    pool(p, '#dc8b56', x, 88, 60, 82, 15);
    shaft(p, '#eab16e', x - 14, 42, 22, -44, 178, 20);
  }
  pool(p, '#07071a', 678, 172, 74, 58, 30);
  // Moody furnace-crimson and ochre light behind the Pleading Witness.
  pool(p, '#cf453a', 832, 174, 118, 98, 11);
  shaft(p, '#f0ba78', 754, 16, 36, 18, 198, 24);
  pool(p, '#f0b672', 816, 114, 46, 36, 14);
  pool(p, '#07071a', 918, 226, 78, 84, 34);
  // Preserve crisp ink outlines on the Witness's face, pierced chest, and raised hands.
  clearHaze(p, 818, 112, 32, 28);
  clearHaze(p, 834, 178, 36, 36);
  clearHaze(p, 756, 64, 28, 30);
  clearHaze(p, 892, 138, 24, 20);
  p.line('#ffd9a070', 1, 798, 94, 816, 86, 836, 92);
}

function hopper(p) {
  p.box('#070b1e44', 0, 0, 960, 272);
  // Cold mist shaft pouring down the open roof drop from A2.
  shaft(p, '#9bd0d8', 384, 0, 62, -26, 204, 28);
  pool(p, '#83b8c6', 402, 92, 84, 92, 16);
  // Warm shielded work-lamp framing the Ring alcove and hanging coat.
  pool(p, '#ffc266', 58, 166, 66, 56, 22);
  shaft(p, '#ffd17a', 46, 118, 22, 0, 74, 20);
  // Sickly organic under-glow beneath each breathing hopper maw.
  pool(p, '#c83e38', 228, 146, 82, 46, 13);
  pool(p, '#b83c36', 552, 152, 56, 40, 11);
  pool(p, '#b83c36', 712, 138, 56, 40, 11);
  pool(p, '#c83e38', 872, 166, 64, 48, 12);
  // Cold daylight raking through the right-side hopper gallery gaps.
  shaft(p, '#8cb8c4', 606, 0, 46, -18, 220, 20);
  shaft(p, '#8cb8c4', 766, 0, 46, -18, 220, 20);
  pool(p, '#070a1c', 228, 240, 120, 42, 26);
  pool(p, '#070a1c', 922, 224, 72, 84, 30);
  // Preserve razor-sharp ink detail on each fleshy hopper gullet & suspended victim.
  clearHaze(p, 228, 128, 56, 36);
  clearHaze(p, 552, 146, 42, 34);
  clearHaze(p, 712, 132, 42, 30);
  clearHaze(p, 872, 164, 46, 48);
}

function freightLift(p) {
  p.box('#08091e42', 0, 0, 480, 816);
  // Furnace heat pouring from the Vertebrae breach at top-right (B1 crossfade).
  shaft(p, '#ff9848', 360, 46, 120, -148, 212, 42);
  pool(p, '#ff8d40', 432, 156, 146, 114, 24);
  pool(p, '#f5b268', 326, 198, 96, 78, 16);
  // Quiet operator's lantern glow by the call board on the left landing.
  pool(p, '#ffbe68', 112, 220, 62, 54, 18);
  // Cold steel-blue vertical shaft light falling down the hoist core.
  shaft(p, '#88b6c8', 188, 248, 96, 0, 520, 18);
  pool(p, '#79a8be', 238, 468, 98, 138, 15);
  pool(p, '#79a8be', 238, 706, 108, 96, 14);
  // Deep shadow wells behind the staggered landings.
  for (const [x, y] of [[56, 456], [420, 572], [56, 676], [420, 774]])
    pool(p, '#07081a', x, y, 74, 88, 32);
  // Preserve crisp ink silhouettes on the cathedral sheaves and hanging counterweight.
  clearHaze(p, 236, 109, 104, 48);
  clearHaze(p, 236, 412, 62, 84);
  clearHaze(p, 236, 536, 56, 46);
}

function sealedBin(p) {
  p.box('#07071852', 0, 0, 960, 272);
  // Lonely warm oil-lamp pool in the hidden Sniper's Nest (behind the sealed gate).
  pool(p, '#ffb95e', 94, 154, 78, 62, 24);
  shaft(p, '#ffca72', 94, 96, 20, -14, 96, 24);
  // Fierce ember-crimson glow rising from the slag incinerator mouth.
  pool(p, '#f65336', 224, 244, 114, 72, 26);
  pool(p, '#ff8e42', 224, 214, 88, 54, 16);
  // Moody crimson rim over the colossal straining hand above the pressing comb.
  pool(p, '#c84238', 488, 144, 108, 86, 14);
  // Piercing cold sliver of Intake daylight through the bin lid opening from A6.
  shaft(p, '#a8dbd6', 754, 0, 60, -24, 214, 24);
  pool(p, '#93c8c9', 776, 94, 76, 98, 18);
  pool(p, '#060616', 528, 228, 128, 48, 28);
  pool(p, '#060616', 908, 156, 68, 88, 32);
  // Keep every knuckle, nail, and crushed skull in the press strata razor sharp.
  clearHaze(p, 492, 148, 72, 56);
  clearHaze(p, 224, 160, 64, 42);
  clearHaze(p, 76, 154, 44, 34);
}

export const intakeLights = {
  A1: cradle, A2: sorting, A3: splitShaft, A4: alcove, A5: proving,
  A6: hopper, A7: freightLift, A8: sealedBin,
};

export function paintIntakeLight(p, { id, grid }) {
  intakeLights[id](p);
  paintEdgeShadows(p, grid);
}

export function paintEdgeShadows(p, grid) {
  const { box } = p;
  const { cols, rows, tile, solid, kind } = grid;
  // Only exposed edges cast shadows. A broken wall leaves its opening clear.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tile, y = r * tile;
      const plank = kind(c, r) === 'oneway';
      if (!plank && !solid(c, r)) continue;
      if (!solid(c, r - 1)) {
        for (const height of [23, 17, 12, 8, 5, 3])
          box('#06081c20', x, y - height, tile, height);
      }
      if (plank) {
        box('#06081d75', x + 3, y + 5, tile, 6);
        continue;
      }
      if (!solid(c, r + 1)) {
        box('#08082060', x + 4, y + tile, tile, 14);
        box('#08082058', x, y + tile, tile, 5);
      }
      for (const d of [-1, 1]) {
        if (solid(c + d, r)) continue;
        const edge = d < 0 ? x : x + tile;
        box('#06081c38', edge, y, d * 12, tile);
        box('#06081c48', edge, y, d * 4, tile);
      }
    }
  }
}
