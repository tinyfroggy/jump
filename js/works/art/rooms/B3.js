import { room } from '../astra/world.js';
import { iron, bone, vein, reed } from '../astra/engraving.js';
import { repairMotion } from '../astra/repair.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#0d0917', soot = '#1d1428', rust = '#8f3f42', brass = '#c98e54', gold = '#f0c47a';

// Soot-dark workshop vault with warm foundry clerestory on the left and a faint cold Registry draft on the far right.
function repairSky({ box, oval, line, shape }, w, h) {
  box('#150f20', 0, 0, w, h);
  // Subtle horizontal district hint: furnace plum-amber left/center -> cool Registry slate on far right.
  const split = Math.round(w * 0.72);
  box('#1d1327', 0, 42, split, h - 42);
  box('#28182e', 0, 112, split, h - 112);
  box('#141f2d', split, 0, w - split, h);
  box('#1c2e3b', split, 84, w - split, h - 84);

  // Tall Gothic workshop clerestory bays.
  for (let x = 22; x < w + 60; x += 136) {
    const isReg = x >= split - 24;
    const glowA = isReg ? '#27434d' : '#4a2439';
    const glowB = isReg ? '#3a6063' : '#7a3843';
    const glowC = isReg ? '#5a827a' : '#ad5548';
    const archC = isReg ? '#121928' : '#181022';
    const rimC = isReg ? '#36545e' : '#3d2236';

    box(glowA, x + 16, 26, 86, h - 26);
    oval(glowB, x + 59, 136, 38, 72);
    oval(glowC, x + 59, 166, 24, 42);
    // Pointed Gothic window arch spandrels & iron mullions.
    shape(archC, x, 0, x + 118, 0, x + 118, 92, x + 94, 48, x + 59, 18, x + 24, 48, x, 92);
    line(rimC, 2, x + 18, 92, x + 26, 48, x + 59, 18, x + 92, 48, x + 100, 92);
    for (const mx of [x + 42, x + 59, x + 76]) box(archC, mx - 1, 22, 3, h - 22);
    for (let my = 68; my < h; my += 42) box(archC, x + 14, my, 90, 3);
    // Soot pier between bays.
    box('#130c1c', x - 18, 0, 34, h);
    box(rimC, x - 12, 0, 2, h);
  }
  // Distant overhead crane rails & sagging conduit cables across the workshop vault.
  for (let j = 0; j < 3; j++) {
    const y = 52 + j * 44;
    line('#100b19', 1, 0, y, w * 0.35, y + 14, w * 0.7, y + 4, w, y + 16);
  }
  // Dark shadowed industrial silhouette along the lower horizon.
  shape('#120b1b', 0, h - 38, w * 0.25, h - 24, w * 0.55, h - 42, w * 0.82, h - 28, w, h - 36, w, h, 0, h);
}

export default room(
  (p) => {
    const { box, oval, shape, line, tendon, wheel, post } = p;

    // 1. Heavy workshop nave stanchions & vaulted ceiling girder.
    for (const x of [122, 482, 808]) {
      post(iron, x, 0, 30, 260);
      for (let y = 26; y < 246; y += 54) {
        box(ink, x + 8, y, 14, 28);
        box('#24172d', x + 10, y + 2, 10, 24);
        box(iron[3], x + 9, y + 2, 1, 24);
      }
    }
    // Overhead crane I-beam track running across the surgical bay.
    box(ink, 122, 14, 392, 14);
    box(iron[1], 124, 16, 388, 10);
    box(iron[3], 124, 16, 388, 2);
    for (let x = 148; x < 500; x += 28) box(ink, x, 19, 10, 4);

    // 2. Heavy cast-iron surgical turntable trestle (y = 148..180).
    // Supporting screw-jack legs & drip pans beneath the gantry.
    for (const lx of [166, 268, 366, 466]) {
      box(ink, lx - 6, 168, 13, 88);
      box(iron[1], lx - 4, 168, 9, 88);
      box(iron[3], lx - 4, 168, 2, 88);
      for (let sy = 178; sy < 246; sy += 8) box(ink, lx - 5, sy, 11, 2);
    }
    // Toothed iron turntable bedplate.
    box(ink, 134, 149, 384, 24);
    box(iron[1], 137, 152, 378, 18);
    box(iron[2], 137, 152, 378, 5);
    box(iron[3], 138, 152, 376, 2);
    for (let rx = 146; rx < 504; rx += 14) {
      box(ink, rx, 160, 6, 8);
      box(rust, rx + 7, 163, 4, 4);
    }
    // Hanging oil/ichor drip chains beneath the trestle.
    for (const dx of [226, 304, 344]) {
      for (let cy = 173; cy < 204; cy += 5) {
        box(ink, dx - 1, cy, 3, 4);
        box(iron[2], dx, cy + 1, 1, 2);
      }
      box('#7a2234', dx, 173, 2, 11);
    }
    // Twin massive spoked turntable lock-wheels.
    for (const wx of [188, 458]) {
      wheel(iron, wx, 168, 28);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 4;
        line(iron[3], 1, wx - Math.cos(a) * 18, 168 - Math.sin(a) * 18, wx + Math.cos(a) * 18, 168 + Math.sin(a) * 18);
      }
      oval(rust, wx, 168, 5);
      oval(ink, wx, 168, 2);
    }

    // 3. THE COLOSSAL PATIENT ON THE REPAIR JIG (x = 186..478, y = 82..152).
    // Back torso mass & flayed crimson thoracic cavity.
    tendon(bone, 256, 122, 27, 318, 120, 30, 372, 126, 21, 398, 92, 15, 452, 130, 11);
    // Dark recessed chest cavity opened by steel retractors.
    shape(ink, 258, 96, 360, 94, 366, 146, 256, 146);
    shape('#2b0f22', 262, 100, 356, 98, 360, 142, 260, 142);
    // Stretched visceral tendons & mechanical brass-and-flesh pump heart inside the chest.
    for (let i = 0; i < 5; i++) {
      line(vein[1], 3, 266 + i * 18, 102, 274 + i * 18, 140);
      line(vein[3], 1, 267 + i * 18, 104, 274 + i * 18, 136);
    }
    oval(ink, 294, 121, 15, 13);
    oval(vein[1], 294, 121, 13, 11);
    oval(vein[2], 292, 119, 9, 8);
    // Brass valve collar & cross-sutures over the exposed pump heart.
    box(iron[0], 284, 117, 20, 7);
    box(brass, 286, 118, 16, 4);
    box(gold, 288, 118, 8, 1);
    for (let sx = 285; sx <= 301; sx += 4) box('#e8d4b8', sx, 115, 1, 11);

    // Seven individually sculpted cracked ribs arching over the open chest, with bolted iron mend-plates!
    for (let i = 0; i < 7; i++) {
      const rx = 264 + i * 14;
      const topY = 93 + (i % 2) * 2;
      tendon(bone, rx, 138, 5, rx + 3, 114, 5, rx + 8, topY, 3);
      line(ink, 1, rx + 5, 136, rx + 8, 114, rx + 11, topY + 2);
      // Riveted cast-iron repair splint bolted across ribs 2 and 4.
      if (i === 2 || i === 4) {
        box(ink, rx - 1, 107, 10, 9);
        box(iron[2], rx, 108, 8, 7);
        box(iron[3], rx + 1, 108, 6, 1);
        box(gold, rx + 1, 110, 2, 2);
        box(gold, rx + 5, 112, 2, 2);
      }
    }
    // Gleaming steel surgical retractor clamps holding the ribcage spread wide.
    for (const [rx, ry] of [[262, 92], [352, 92]]) {
      line(ink, 5, rx, ry - 10, rx, ry + 8, rx + 6, ry + 12);
      line(iron[3], 2, rx, ry - 10, rx, ry + 8, rx + 5, ry + 11);
    }

    // Emaciated Blasphemous head strapped to an iron head-vise (x = 188..256, y = 84..148).
    // Strained crimson neck tendons bridging head to collar.
    for (let k = 0; k < 3; k++) tendon(vein, 242, 108 + k * 10, 4, 260, 106 + k * 11, 4);
    shape(ink, 190, 118, 202, 90, 232, 85, 254, 104, 254, 134, 236, 148, 206, 147, 191, 134);
    shape(bone[1], 193, 118, 204, 93, 231, 88, 250, 106, 250, 132, 234, 144, 208, 143, 194, 132);
    shape(bone[2], 197, 116, 207, 96, 230, 91, 246, 107, 244, 128, 228, 138, 208, 137);
    // Highlighted cranial brow ridge & hollow sunken cheekbone.
    shape(bone[3], 204, 97, 226, 92, 234, 100, 212, 104);
    shape(bone[0], 208, 118, 224, 114, 232, 126, 216, 133);
    // Stitched-shut weeping eye socket (dark socket + 4 iron cross-sutures + crimson tear).
    oval(ink, 216, 109, 9, 5);
    line(vein[1], 2, 209, 109, 223, 110);
    for (let sx = 211; sx <= 221; sx += 3) box('#c9baa6', sx, 106, 1, 7);
    line(vein[2], 2, 217, 114, 214, 128, 216, 136);
    // Sharp gaunt nose & iron speculum wedging open the clenched jaw (uneven pale teeth).
    shape(bone[3], 223, 100, 238, 93, 234, 105);
    shape(ink, 228, 106, 244, 112, 242, 128, 228, 120);
    for (let t = 0; t < 4; t++) {
      box(bone[3], 231 + t * 3, 109 + t, 2, 3);
      box(bone[2], 230 + t * 3, 120 + t, 2, 2);
    }
    // Brass auditory probe bolted into the temple + leather/iron forehead vise-strap clamped to the table.
    oval(iron[0], 215, 132, 8, 8);
    oval(brass, 215, 132, 5, 5);
    oval(ink, 215, 132, 2, 2);
    line(ink, 8, 203, 88, 198, 120, 204, 152);
    line(iron[1], 5, 203, 88, 198, 120, 204, 152);
    line(iron[3], 1, 202, 88, 197, 120, 203, 152);
    box(gold, 201, 95, 2, 2);
    box(gold, 199, 139, 2, 2);

    // Patient's gaunt arm in a carefully cross-stitched mended work-sleeve clutching the spare hand (BIBLE.md!).
    tendon(bone, 258, 136, 12, 316, 144, 10, 342, 112, 8);
    // Mended slate-cloth sleeve with neat pale cross-stitches along the forearm!
    shape('#2a283f', 260, 128, 312, 136, 310, 150, 256, 144);
    line('#494763', 1, 262, 130, 310, 138);
    for (let sx = 268; sx <= 304; sx += 6) {
      box('#e2d4be', sx, 135 + Math.round((sx - 268) / 14), 3, 1);
      box('#e2d4be', sx + 1, 134 + Math.round((sx - 268) / 14), 1, 3);
    }
    // Bolted wrist cuff & detached replacement spare hand held over the ribs.
    box(ink, 333, 106, 18, 7);
    box(iron[2], 334, 107, 16, 4);
    for (let i = 0; i < 4; i++) {
      tendon(bone, 336 + i * 5, 107, 3, 331 + i * 5, 92, 2);
      box(bone[3], 330 + i * 5, 89, 2, 3);
      box(ink, 331 + i * 5, 97, 2, 1);
    }
    tendon(bone, 334, 110, 3, 323, 104, 2);

    // Lower body: bolted rotary mechanical knee joint & iron work-boot clamped to the far turntable stirrup.
    line(vein[2], 2, 356, 116, 368, 126, 386, 120, 396, 102);
    wheel(iron, 398, 92, 15);
    oval(brass, 398, 92, 5);
    oval(ink, 398, 92, 2);
    // Bolted leg brace & heavy riveted iron boot.
    tendon(iron, 424, 122, 10, 444, 136, 12, 464, 118, 7);
    box(iron[3], 438, 126, 14, 2);
    box(ink, 456, 132, 14, 20);
    box(iron[2], 458, 134, 10, 16);

    // 4. Overhead articulated arc-welding gantry poised directly over the open ribcage.
    post(iron, 294, 0, 24, 68);
    // Coiled rubber power cable looping from ceiling rail to welding head.
    line(ink, 4, 286, 26, 276, 46, 284, 68, 298, 76);
    line('#3a253a', 1, 286, 26, 276, 46, 284, 68, 298, 76);
    wheel(iron, 306, 70, 18);
    oval(brass, 306, 70, 6);
    // Focused brass welding shroud & carbon-arc electrode tip.
    shape(ink, 296, 80, 316, 80, 312, 95, 300, 95);
    shape(iron[2], 298, 82, 314, 82, 311, 93, 301, 93);
    box(brass, 300, 84, 12, 3);
    line(ink, 4, 306, 94, 306, 105);
    line('#d6c6b2', 2, 306, 95, 306, 104);

    // 5. Sleek hanging inspection lamp mounted beneath the turntable girder above the gun pickup (x = 416, y = 160),
    // keeping the patient's mechanical knee & leg above 100% unobstructed.
    box(ink, 412, 148, 8, 4);
    shape(ink, 405, 150, 427, 150, 431, 157, 401, 157);
    shape(iron[2], 407, 151, 425, 151, 428, 156, 404, 156);
    box(gold, 410, 156, 12, 2);

    // 6. Right-middle spare-parts hoist rack (x = 588..690, y = 0..142): stitched limb, iron mask, rib cuirass.
    for (let j = 0; j < 3; j++) {
      const rx = 602 + j * 38;
      const py = [64, 86, 74][j];
      line(ink, 4, rx, 0, rx, py);
      line(iron[2], 1, rx, 0, rx, py);
      wheel(iron, rx, py, 13);
      line(ink, 3, rx, py + 11, rx, py + 22);
      if (j === 0) {
        // Hanging stitched spare forearm & pale curled fingers.
        tendon(bone, rx, py + 22, 5, rx + 4, py + 42, 5, rx + 2, py + 56, 4);
        for (let f = -3; f <= 3; f += 3) line(bone[3], 1, rx + 2 + f, py + 58, rx + 1 + f, py + 66);
        box(rust, rx - 3, py + 32, 7, 3);
      } else if (j === 1) {
        // Hanging weeping iron penitent faceplate mask.
        shape(ink, rx - 10, py + 20, rx + 10, py + 20, rx + 8, py + 42, rx, py + 50, rx - 8, py + 42);
        shape(iron[1], rx - 8, py + 22, rx + 8, py + 22, rx + 6, py + 40, rx, py + 47, rx - 6, py + 40);
        box(iron[3], rx - 7, py + 23, 14, 2);
        box(ink, rx - 5, py + 29, 3, 2);
        box(ink, rx + 2, py + 29, 3, 2);
        line(vein[2], 1, rx - 4, py + 32, rx - 4, py + 41);
        line(vein[2], 1, rx + 3, py + 32, rx + 3, py + 40);
      } else {
        // Hanging spare riveted rib-cuirass shell (clear above the right floor shelf at y = 144!).
        shape(ink, rx - 12, py + 20, rx + 12, py + 20, rx + 10, py + 46, rx - 10, py + 46);
        shape(iron[1], rx - 10, py + 22, rx + 10, py + 22, rx + 8, py + 44, rx - 8, py + 44);
        for (let k = 0; k < 4; k++) {
          box(bone[2], rx - 7, py + 25 + k * 5, 14, 2);
          box(ink, rx - 1, py + 24 + k * 5, 2, 4);
        }
      }
    }

    // 7. Hidden craftsman's module alcove behind the cracked wall (x = 756..940, y = 64..144).
    // Dark workshop wainscot & warm hanging bench lamp.
    box('#140d1e', 754, 64, 190, 80);
    box(ink, 756, 86, 186, 4);
    box(iron[2], 756, 87, 186, 2);
    // Glass suture jars & neatly folded linen bandages on the upper shelf.
    for (const [jx, jc] of [[772, '#86424a'], [784, '#6e8c82'], [796, '#b57b52']]) {
      box(ink, jx, 73, 9, 13);
      box('#2e3346', jx + 1, 75, 7, 10);
      box(jc, jx + 2, 79, 5, 5);
      box(iron[3], jx + 1, 73, 7, 2);
    }
    box(ink, 896, 75, 26, 11);
    box('#c7b9a3', 898, 77, 22, 3);
    box('#a89784', 898, 81, 22, 4);
    // Hanging warm bench lamp above the module pickup (x = 848, y = 128).
    line(ink, 2, 852, 64, 852, 78);
    shape(ink, 842, 78, 862, 78, 866, 86, 838, 86);
    shape(iron[2], 844, 79, 860, 79, 863, 85, 841, 85);
    box(gold, 846, 85, 12, 3);
    // Human trace (BIBLE.md): open tin toolbox with a quiet little charcoal drawing taped inside its raised lid!
    box(ink, 782, 122, 46, 22);
    box(iron[1], 784, 124, 42, 18);
    box(iron[3], 784, 124, 42, 2);
    box(rust, 798, 130, 14, 4);
    // Raised lid + taped paper drawing (tiny house & rising sun — human hope in the slaughterhouse).
    box(ink, 784, 96, 42, 27);
    box(iron[0], 786, 98, 38, 23);
    box('#d9c9ac', 791, 101, 28, 17);
    box('#b09c82', 791, 115, 28, 3);
    // Tiny charcoal house & sun on the taped paper.
    line('#2b2234', 1, 797, 115, 797, 109, 803, 104, 809, 109, 809, 115, 797, 115);
    box('#2b2234', 802, 111, 3, 4);
    oval('#d98648', 814, 105, 3);
    // Tiny corner tape tabs holding the drawing to the metal lid.
    box('#f0e5cc', 790, 100, 3, 2);
    box('#f0e5cc', 817, 100, 3, 2);

    // 8. Lower-right Registry pressure-bulkhead framing the C3 hatch (u at x = 864, y = 240).
    box(ink, 794, 176, 142, 80);
    box('#141f2b', 798, 180, 134, 76);
    // Heavy bolted bulkhead arch with Registry verdigris patina.
    for (const dx of [798, 922]) {
      box(reed[0], dx, 180, 10, 76);
      box(reed[2], dx + 2, 180, 2, 76);
    }
    oval(reed[0], 864, 226, 46, 42);
    oval(ink, 864, 226, 38, 34);
    oval('#172936', 864, 226, 34, 30);
    oval('#26454e', 864, 226, 22, 18);
    // Rivets around the Registry hatch collar & two fluttering paper Registry slips pinned beside it.
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      box(reed[3], 864 + Math.cos(a) * 41 - 1, 226 + Math.sin(a) * 37 - 1, 2, 2);
    }
    for (const [px, py] of [[809, 198], [912, 204]]) {
      box(ink, px - 1, py - 1, 10, 13);
      box('#c9d4b6', px, py, 8, 11);
      box('#4c6662', px + 2, py + 3, 4, 1);
      box('#4c6662', px + 2, py + 6, 5, 1);
    }
  },
  (p, t, f) => {
    const { box, line, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = repairMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Labored breathing heave of the exposed pump heart tucked INSIDE the open ribcage (behind the brass collar & sutures).
    const lift = Math.round(m.heave * 2);
    oval(m.heave > 0.55 ? '#9e2638' : '#6e1b2d', 294, 122 - lift, 6, 5);
    box(m.heave > 0.55 ? '#d95b58' : '#9c3642', 291, 119 - lift, 3, 3);
    box(iron[0], 286, 118 - lift, 16, 6);
    box(brass, 287, 119 - lift, 14, 3);
    box(gold, 289, 119 - lift, 8, 1);
    for (let sx = 287; sx <= 299; sx += 4) box('#e8d4b8', sx, 116 - lift, 1, 9);

    // 2. Intermittent carbon-arc welding burst between overhead electrode (306, 104) and rib-bracket (306, 111).
    if (m.weld > 0.05) {
      if (!noFlash) {
        const jag = Math.round(Math.sin(t * 73) * 3);
        oval('#ff9a4a44', 306, 108, Math.round(14 + m.weld * 12), Math.round(10 + m.weld * 8));
        line('#8ef0ff', 2, 306, 101, 306 + jag, 106, 306 - jag, 111);
        line('#fff8d6', 1, 306, 102, 306 + Math.round(jag * 0.5), 107, 306, 111);
        oval('#fffbe0', 306, 108, 4, 3);
        // Tight reflected rim flash along the adjacent iron rib-splint and turntable top.
        box('#ffd896', 293, 108, 7, 1);
        box('#ffd896', 321, 108, 7, 1);
      } else {
        // Reduced flashes: steady quiet warm amber filament glow.
        oval('#e89452', 306, 107, 3, 2);
      }
    }

    // 3. Cascading molten welding sparks arcing off the ribcage onto the turntable.
    if (m.sparks >= 0 && !noDust && !noFlash) {
      const k = m.sparks;
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 12; i += step) {
        const dir = i % 2 ? 1 : -1;
        const speed = 14 + (i % 5) * 9;
        const sx = Math.round(306 + dir * k * speed + Math.sin(i * 2.3) * 8);
        const sy = Math.round(108 - Math.sin(k * Math.PI) * (10 + (i % 3) * 5) + k * k * (48 + (i % 4) * 14));
        if (sy > 250) continue;
        box(k < 0.35 ? '#fff3c4' : k < 0.7 ? '#ffaa4f' : '#d64c38', sx, sy, 2, 2);
      }
    }

    // 4. Subtle workshop lamp voltage dip + swaying hooks on the spare-parts rack.
    if (m.lamp < 0.96 && !noFlash) {
      box('#0b071730', 130, 26, 360, 148);
    }
    const sw = Math.round(m.sway * 2);
    for (let j = 0; j < 3; j++) {
      const rx = 602 + j * 38;
      const py = [64, 86, 74][j];
      box(iron[3], rx + sw - 1, py + 18, 3, 2);
    }

    // 5. Cold Registry air wisps rising gently from the C3 bulkhead hatch (x = 824..904).
    if (!noDust) {
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 6; i += step) {
        const px = 834 + ((i * 19 + Math.round(Math.sin(t * 0.9 + i) * 6)) % 62);
        const py = 248 - ((i * 17 + Math.round(t * 11)) % 64);
        box('#b8d9c488', px, py, i % 2 ? 2 : 1, 1);
      }
    }
  },
  repairSky,
);
