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

function overlookSpine(p) {
  // Only paint the playable L-shape (bottom overlook y >= 2432 + shaft x >= 944).
  p.box('#0b071848', 0, 2432, 1440, 288);
  p.box('#0a07174c', 944, 0, 496, 2448);
  // Bottom overlook gulf: molten furnace warmth rising below the inspection bridge.
  for (const x of [220, 560, 880, 1200]) {
    pool(p, '#f26a3d', x, 2694, 152, 74, 19);
    shaft(p, '#f79c58', x - 34, 2448, 56, -32, 256, 30);
  }
  for (const x of [62, 389, 829, 1109]) pool(p, '#ffb662', x, 2554, 46, 42, 18);
  pool(p, '#080614', 44, 2652, 76, 86, 30);
  // Keep penitent chain-bearers and memorial helmet crisp on the catwalk.
  for (const x of [175, 290, 420]) clearHaze(p, x, 2584, 72, 34);
  // Vertical 10-vertebrae spine shaft: furnace crimson below cooling toward bleached crown light above.
  for (let j = 0; j < 10; j++) {
    const y = 101 + j * 264;
    const x = 1191 + Math.round(Math.sin(j * 0.9) * 54);
    const warm = j >= 5;
    shaft(p, warm ? '#f39153' : '#e8b982', x - 32, Math.max(0, y - 130), 64, j % 2 ? -24 : 24, 260, 26);
    pool(p, warm ? '#e85239' : '#c95c48', x, y + 6, 108, 72, warm ? 15 : 11);
    pool(p, '#090616', j % 2 ? 1012 : 1368, y + 84, 72, 86, 28);
    clearHaze(p, x, y, 54, 48);
  }
  // Highlight the B8 vertebral foramen shutter recess on the left wall of cell 3.
  pool(p, '#f79652', 996, 1040, 62, 54, 16);
}

function repairBay(p) {
  p.box('#09071748', 0, 0, 960, 272);
  // Warm furnace clerestory light raking across the surgical gantry.
  shaft(p, '#f0a666', 238, 0, 66, -34, 236, 28);
  pool(p, '#ffab5e', 306, 98, 92, 78, 17);
  // Surgical crimson cavity under-glow inside the patient's open ribcage.
  pool(p, '#d94139', 306, 122, 68, 38, 14);
  // Focused warm brass workbench cone framing the gun pickup on the central dais.
  shaft(p, '#ffc66e', 402, 82, 28, 0, 94, 24);
  pool(p, '#ffbf64', 416, 162, 62, 44, 22);
  // Moody furnace spill behind the swaying spare-parts rack.
  shaft(p, '#df8a56', 596, 0, 52, -22, 228, 22);
  pool(p, '#c85842', 632, 128, 74, 72, 12);
  // Warm craftsman lamp inside the hidden module alcove behind the cracked wall.
  pool(p, '#ffc46a', 852, 106, 76, 52, 23);
  shaft(p, '#ffd07d', 842, 64, 24, 0, 76, 22);
  // First whisper of District C: cold green-grey Registry air seeping around the C3 hatch.
  pool(p, '#79b29d', 864, 226, 86, 56, 18);
  shaft(p, '#93c8b2', 846, 176, 36, 12, 80, 20);
  // Deep shadow pockets beneath the gantry & right walkway.
  pool(p, '#080615', 142, 222, 92, 62, 30);
  pool(p, '#080615', 704, 214, 72, 66, 28);
  // Keep every anatomical detail on the patient, spare hand, and toolbox drawing razor-sharp.
  clearHaze(p, 224, 118, 40, 34);
  clearHaze(p, 314, 122, 62, 38);
  clearHaze(p, 634, 106, 48, 52);
  clearHaze(p, 822, 112, 36, 26);
}

function vertebralLift(p) {
  p.box('#09061648', 0, 0, 960, 544);
  // Slanted cathedral furnace shafts raking across the bowed Porter and right hoist bay.
  shaft(p, '#f5a964', 112, 0, 62, 36, 232, 28);
  shaft(p, '#eb9256', 510, 0, 58, -26, 480, 26);
  shaft(p, '#eb9256', 708, 0, 58, -26, 480, 26);
  // Rising hearth-ember radiance from the abyssal floor beneath the Porter & sheaves.
  pool(p, '#ef673c', 238, 522, 168, 76, 18);
  pool(p, '#e85a3a', 632, 514, 186, 82, 17);
  // Crimson skeletal depth wash along the Porter's spine (leaving plank landing gaps dark).
  for (let i = 0; i < 9; i++) {
    const y = 104 + i * 48;
    pool(p, '#c43e38', 240, y, 76, 28, 10);
  }
  // Sacred warm lantern sanctuary around the Rest Lamp, Attendant, and gripping hand's ring.
  pool(p, '#ffc46a', 432, 468, 86, 68, 25);
  pool(p, '#ffae54', 494, 476, 56, 48, 16);
  pool(p, '#f0a664', 148, 464, 74, 54, 17);
  // Deep shadow wells behind the left overhangs and right cliff corners.
  pool(p, '#080614', 56, 244, 78, 92, 30);
  pool(p, '#080614', 892, 182, 84, 108, 32);
  pool(p, '#080614', 892, 422, 84, 96, 30);
  // Keep Porter's bowed face, yoke crown, gripping hand, and sheaves razor-sharp.
  clearHaze(p, 144, 68, 56, 52);
  clearHaze(p, 142, 464, 52, 40);
  clearHaze(p, 535, 184, 54, 54);
  clearHaze(p, 730, 184, 54, 54);
  clearHaze(p, 535, 458, 48, 48);
  clearHaze(p, 730, 458, 48, 48);
}

function longGallery(p) {
  p.box('#0a06164a', 0, 0, 3360, 272);
  const bays = [
    [166, 53, '#9c6e58', '#68303b', 11],
    [667, 66, '#df8854', '#b83c38', 15],
    [1074, 85, '#eb9256', '#c83e38', 17],
    [1672, 98, '#f09454', '#d44239', 18],
    [2151, 73, '#eb8b52', '#cf4038', 17],
    [2752, 110, '#ff9d56', '#e64438', 21],
    [3130, 63, '#82524c', '#5e2330', 10],
  ];
  for (const [j, [x, w, shaftC, lungC, str]] of bays.entries()) {
    shaft(p, shaftC, x - 34, 0, 68, j % 2 ? -24 : 24, 246, 28);
    pool(p, lungC, x, 132, Math.round(w * 1.15), 88, str);
    if (j >= 1 && j <= 5) pool(p, '#f27844', x, 244, Math.round(w * 1.4), 48, 13);
    clearHaze(p, x, 132, Math.round(w * 0.78), 64);
  }
  // Bay 0 quiet bench lantern & hidden Vessel alcove glow.
  pool(p, '#ffc26a', 328, 212, 58, 44, 18);
  pool(p, '#78d8d6', 38, 228, 42, 34, 16);
  // Bay 4 spike-pit danger rim & Bay 6 slumped wreckage shadow.
  pool(p, '#e64934', 2272, 248, 72, 36, 15);
  pool(p, '#070512', 3260, 194, 92, 92, 30);
}

function chuteSluice(p) {
  p.box('#09081946', 0, 0, 480, 1904);
  // 7-cell vertical temperature crossfade: cold Intake sky top -> bruised plum mid -> furnace fire bottom.
  const xs = [312, 266, 194, 351, 288, 209, 325];
  for (let j = 0; j < 7; j++) {
    const y = 44 + j * 271;
    const x = xs[j];
    const shaftC = j < 2 ? '#98cad4' : j < 5 ? '#e6985e' : '#ff8c44';
    const poolC = j < 2 ? '#78aab8' : j < 5 ? '#cf4c3d' : '#f26036';
    const str = j < 2 ? 15 : j < 5 ? 16 : 21;
    shaft(p, shaftC, Math.max(92, x - 36), Math.max(0, y - 40), 72, j % 2 ? -22 : 22, 268, 26);
    pool(p, poolC, x, y + 118, 96, 86, str);
    // Keep the vertical glass cascade column softly lit behind the platforms.
    pool(p, j < 2 ? '#8bbcc8' : j < 5 ? '#b3534a' : '#e87948', 248, y + 150, 74, 118, 10);
    clearHaze(p, x, y + 78, 52, 56);
    clearHaze(p, x, y + 156, 48, 42);
  }
  // Cold skylight pouring straight down the top chute from A2.
  shaft(p, '#b2dfe4', 202, 0, 74, 0, 224, 24);
  // Warm furnace sump & brass control-shrine glow at the bottom lever (96, 1824) and Vessel alcove (432, 1872).
  pool(p, '#ff7a3c', 240, 1882, 168, 74, 22);
  pool(p, '#ffc268', 96, 1812, 68, 54, 22);
  pool(p, '#78d8d6', 432, 1864, 46, 36, 18);
  clearHaze(p, 96, 1814, 34, 30);
}

function gearTeeth(p) {
  p.box('#0a06164a', 0, 0, 2400, 272);
  // Slanted furnace shafts & crimson transmission glow across the 7 colossal meshing gears.
  const hubs = [
    [266, 111, 94], [570, 30, 173], [885, 214, 154], [1192, 44, 152],
    [1512, 256, 196], [1875, 78, 187], [2210, 237, 134],
  ];
  for (const [j, [x, y, r]] of hubs.entries()) {
    shaft(p, j % 2 ? '#eb8f54' : '#f2a25d', x - 34, 0, 68, j % 2 ? -24 : 24, 244, 26);
    pool(p, j % 2 ? '#cc3f38' : '#e0633d', x, Math.min(238, Math.max(46, y)), Math.round(r * 0.72), 68, 15);
    clearHaze(p, x, Math.min(236, Math.max(46, y)), Math.round(r * 0.44), 48);
  }
  // Danger rim glow along the long spike-teeth floor gum belt (cells 1..4) without washing out spike tips.
  for (let x = 620; x < 2160; x += 220) pool(p, '#e64934', x, 254, 108, 36, 13);
  // Warm inspection spotlight framing the module ledge at far right (x = 2320, y = 192).
  shaft(p, '#ffc970', 2306, 106, 28, 0, 96, 22);
  pool(p, '#ffc266', 2320, 194, 58, 44, 21);
  // Deep shadow behind entry ceiling wall so hero & mimic pop cleanly.
  pool(p, '#080514', 64, 218, 84, 72, 26);
}

function shutterWorks(p) {
  p.box('#0a06164c', 0, 0, 2400, 272);
  const banks = [
    [165, 51], [530, 82], [904, 128], [1336, 157], [1752, 115], [2081, 69],
  ];
  for (const [i, [x, y]] of banks.entries()) {
    // Furnace plenum warmth glowing behind each shutter bank & downward beam across its operator.
    pool(p, i % 2 === 0 ? '#f06c3c' : '#d6503a', x + 44, Math.max(48, y - 42), 116, 72, 18);
    shaft(p, '#f5a15c', x - 18, 0, 56, -24, 254, 26);
    clearHaze(p, x + 44, Math.max(48, y - 42), 84, 56);
    clearHaze(p, x + 12, Math.min(236, y + 72), 48, 46);
  }
  // Warm work-lamp sanctuary framing the lever (2080, 160), operator's stool, and cyan Vessel alcove (2256, 240).
  pool(p, '#ffc268', 2074, 162, 68, 52, 21);
  pool(p, '#78d8d6', 2256, 236, 44, 36, 17);
  // Dramatic rim light & crisp ink preservation on the colossal cuffed hand above the B1 shutter!
  shaft(p, '#f5a864', 2254, 0, 74, 28, 192, 26);
  clearHaze(p, 2292, 92, 74, 68);
}

function railWindow(p) {
  p.box('#070d1946', 0, 0, 480, 272);
  // Luminous transilluminated pale olive-parchment glow pouring through the two stretched membrane windows!
  pool(p, '#c7cf95', 98, 139, 96, 128, 22);
  pool(p, '#cfd69d', 345, 117, 136, 136, 24);
  shaft(p, '#d8dfa8', 298, 18, 92, -26, 232, 30);
  // Subtle crimson arterial under-glow where the conduit tendons burst under the central pillar.
  pool(p, '#b33842', 208, 206, 48, 56, 12);
  clearHaze(p, 98, 139, 64, 90);
  clearHaze(p, 345, 117, 94, 96);
}

function techPost(p) {
  p.box('#0a081948', 0, 0, 480, 544);
  // Cold pale-jade Registry daylight filtering down the upper climb around the living speaking horn.
  shaft(p, '#9ac4ad', 120, 0, 74, -22, 246, 26);
  pool(p, '#c94c52', 159, 139, 76, 118, 14);
  // Warmest human sanctuary glow in the Registry: cozy amber pool around Technician NPC, Rest Lamp, cot & steaming kettle!
  pool(p, '#ffc46a', 168, 424, 92, 74, 26);
  pool(p, '#ffab54', 102, 428, 66, 56, 20);
  pool(p, '#f29e58', 256, 404, 86, 56, 18);
  shaft(p, '#ffd280', 152, 346, 36, 0, 92, 26);
  pool(p, '#070a18', 416, 468, 76, 84, 30);
  clearHaze(p, 159, 139, 54, 86);
  clearHaze(p, 244, 404, 58, 34);
  clearHaze(p, 62, 422, 42, 34);
}

function hookCradle(p) {
  p.box('#070d1948', 0, 0, 480, 272);
  // Quiet pale-jade archival crypt shafts behind the three hanging page-press claw cradles.
  shaft(p, '#8bc2b0', 76, 0, 62, -16, 232, 22);
  shaft(p, '#9ed0b8', 204, 0, 64, 0, 232, 22);
  shaft(p, '#8bc2b0', 332, 0, 62, 16, 232, 22);
  // Soft fleshy crimson rim inside the center preserved-hand relic cradle.
  pool(p, '#b83c48', 234, 154, 62, 66, 13);
  // Warm brass relic spotlight framing the Hook pickup (416, 216) + faint warm furnace whisper from the B3 hatch (360, 240)!
  shaft(p, '#ffd07d', 404, 132, 26, 0, 98, 22);
  pool(p, '#ffc46a', 416, 214, 54, 42, 23);
  pool(p, '#f08b4c', 360, 242, 48, 34, 15);
  // Deep shadow over the fire-tipped spike press so teeth pop crisply.
  pool(p, '#060a16', 208, 242, 118, 36, 24);
  clearHaze(p, 234, 154, 48, 54);
  clearHaze(p, 109, 150, 42, 46);
  clearHaze(p, 362, 150, 42, 46);
}

function hangingRail(p) {
  p.box('#070d1948', 0, 0, 480, 1088);
  // Transmitted pale olive-jade archive daylight pouring down the vertical hanging-file loom shaft!
  shaft(p, '#9ac9b4', 178, 0, 118, -16, 1060, 28);
  for (let j = 0; j < 5; j++) {
    const y = 104 + j * 192;
    pool(p, j < 2 ? '#8abaa6' : j === 2 ? '#b89f82' : '#b8424a', 236, y, 108, 76, 15);
    clearHaze(p, 131, y, 48, 48);
    clearHaze(p, 224, y, 64, 52);
  }
  // Warm subtle sheen over the needle-eye suture loom exit at the bottom (241, 987).
  pool(p, '#c4464e', 241, 987, 74, 72, 16);
  clearHaze(p, 241, 987, 46, 66);
}

function ledgerStacks(p) {
  p.box('#070c184a', 0, 0, 1440, 272);
  // Quiet cool archive library shafts along the left and right towering ledger shelves.
  for (const x of [176, 420, 1020, 1260]) {
    shaft(p, '#8cb8a8', x - 26, 0, 52, -18, 246, 22);
    pool(p, '#79a69b', x, 138, 72, 86, 12);
  }
  // Dramatic cathedral skylight framing the open Giant Ledger & Bound Clerk in the center cell (x = 720)!
  shaft(p, '#d8dfa8', 656, 0, 128, 0, 212, 34);
  pool(p, '#d4dca6', 720, 108, 124, 96, 20);
  // Crimson binding-suture glow at the clerk's sewn wrist & palm (leaving Choir's dark half readable).
  pool(p, '#b83c48', 706, 142, 68, 62, 14);
  pool(p, '#070b17', 580, 198, 92, 68, 28);
  clearHaze(p, 704, 114, 96, 86);
}

function conduitThroat(p) {
  p.box('#0b07144a', 0, 0, 480, 544);
  // Wet organic crimson glow inside the two colossal throat-mouths (leaving trackers & spikes sharp).
  pool(p, '#c93a46', 214, 141, 114, 76, 17);
  pool(p, '#c93a46', 268, 368, 114, 76, 17);
  // Cold sickly Registry light leaking down the narrow throat gullet center.
  shaft(p, '#8fb8a8', 194, 0, 86, 8, 520, 22);
  // Focused eerie teal-amber halo over the Voice speaking-pipe niche at bottom right (418, 439).
  pool(p, '#e69f64', 416, 438, 68, 48, 20);
  pool(p, '#070612', 92, 486, 112, 68, 28);
  clearHaze(p, 214, 141, 88, 56);
  clearHaze(p, 268, 368, 88, 56);
  clearHaze(p, 356, 434, 58, 34);
}

function archiveGate(p) {
  p.box('#080d1948', 0, 0, 480, 544);
  // Cold solemn skylight pouring down from the C8 boss door across the colossal clasped fingers!
  shaft(p, '#a8ceb8', 176, 0, 128, 0, 268, 28);
  pool(p, '#9ac2b0', 240, 122, 128, 86, 17);
  // Deep ceremonial crimson glow behind the giant thumbprint wax seal (240, 364).
  pool(p, '#ba3946', 240, 364, 96, 86, 16);
  // Warm quiet pre-boss Rest Lamp sanctuary glow at bottom right (376, 488) & lift/lever pool at left (104, 198).
  pool(p, '#ffc46a', 376, 484, 88, 66, 25);
  shaft(p, '#ffd280', 360, 412, 32, 0, 96, 24);
  pool(p, '#d8bc7e', 112, 196, 68, 52, 16);
  clearHaze(p, 240, 124, 108, 62);
  clearHaze(p, 240, 364, 68, 68);
}

function registrarHall(p) {
  // Deliberately calm, low-contrast cathedral wash for the boss arena (BIBLE.md: background stays low-contrast during the fight).
  p.box('#070b1852', 0, 0, 960, 544);
  shaft(p, '#8cb4a6', 416, 0, 128, 0, 480, 42);
  pool(p, '#79a098', 480, 248, 224, 176, 12);
  // Quiet lonely beam illuminating the empty appellant's chair (244, 496).
  shaft(p, '#d6cf9e', 218, 324, 52, 0, 206, 22);
  pool(p, '#d8cc9c', 244, 498, 62, 46, 15);
  clearHaze(p, 244, 496, 42, 40);
}

function clerksOffice(p) {
  p.box('#080b184c', 0, 0, 480, 544);
  // Solemn moonlight shaft framing the colossal skeleton clock face (264, 144) & twin inked scrolls!
  shaft(p, '#9ac0b2', 200, 0, 128, 0, 340, 30);
  pool(p, '#9cbca8', 264, 144, 114, 108, 17);
  // Subtle crimson wax-seal rim over the flanking flesh-hands holding the scrolls in register.
  pool(p, '#b53c48', 114, 214, 66, 64, 13);
  pool(p, '#b53c48', 414, 214, 66, 64, 13);
  // Warm lonely desk-lamp glow framing the dossier-piled appellant's chair (228, 456).
  pool(p, '#f5ba6e', 228, 456, 76, 62, 20);
  clearHaze(p, 264, 144, 78, 78);
  clearHaze(p, 228, 456, 44, 42);
}

export const intakeLights = {
  A1: cradle, A2: sorting, A3: splitShaft, A4: alcove, A5: proving,
  A6: hopper, A7: freightLift, A8: sealedBin,
  B1: overlookSpine, B2: longGallery, B3: repairBay, B4: vertebralLift, B5: chuteSluice,
  B7: gearTeeth, B8: shutterWorks,
  C1: railWindow, C2: techPost, C3: hookCradle,
  C4: hangingRail, C5: ledgerStacks, C6: conduitThroat,
  C7: archiveGate, C8: registrarHall, C9: clerksOffice,
};

export function paintIntakeLight(p, { id, grid }) {
  paintIntakePools(p, id);
  paintEdgeShadows(p, grid);
}

// The fixed light pools alone (no edge shadows): they depend only on the room
// id, so a grid change (wall break, shutter) never repaints them — the intake
// plate patch in world.js repaints pools clipped to the dirty region instead.
export function paintIntakePools(p, id) {
  intakeLights[id]?.(p);
}

// Edge shadows for the whole grid, or only for the given [c, r] tiles when
// `tiles` is given (the intake plate patch paints just the tiles whose shadows
// a grid change can affect, R7-2).
export function paintEdgeShadows(p, grid, tiles = null) {
  const { box } = p;
  const { cols, rows, tile, solid, kind } = grid;
  const spine = grid.id === 'B1';
  const paintTile = (c, r) => {
    const x = c * tile, y = r * tile;
    const plank = kind(c, r) === 'oneway';
    if (!plank && !solid(c, r)) return;
    if (!solid(c, r - 1)) {
      for (const height of [23, 17, 12, 8, 5, 3])
        box('#06081c20', x, y - height, tile, height);
    }
    if (plank) {
      box('#06081d75', x + 3, y + 5, tile, 6);
      return;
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
  };
  // Only exposed edges cast shadows. A broken wall leaves its opening clear.
  if (tiles) { for (const [c, r] of tiles) paintTile(c, r); return; }
  for (let r = 0; r < rows; r++)
    for (let c = spine && r < 152 ? 59 : 0; c < cols; c++) paintTile(c, r);
}
