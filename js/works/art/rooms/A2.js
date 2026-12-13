import { room } from '../astra/world.js';
import { salt, iron, wax, vein, sack } from '../astra/engraving.js';

// Line Two is the membranous belt drawn out of the listener's mouth.
export default room(
  (p) => {
    const { box, oval, line, shape, post, tendon, wheel } = p;
    for (const [x, y] of [
      [102, 122],
      [186, 148],
      [301, 127],
      [411, 108],
      [510, 119],
    ]) {
      line(salt[0], 5, x - 53, y + 9, x, y, x + 50, y - 7);
      line(salt[2], 1, x - 53, y + 6, x, y - 3, x + 50, y - 10);
      wheel(salt, x, y, 10);
      sack(p, x, y + 9, x === 301 ? 1.55 : 1.17, salt, x === 186 || x === 411 ? -1 : 1);
    }
    post(salt, 483, 0, 41, 275);
    post(salt, 888, 0, 53, 275);
    oval(iron[0], 762, 122, 117, 115);
    oval(iron[2], 762, 122, 112, 110);
    oval(iron[1], 762, 122, 106, 104);
    oval(iron[0], 762, 122, 100, 98);
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20;
      line(
        iron[3],
        2,
        762 + 108 * Math.cos(a),
        122 + 108 * Math.sin(a),
        762 + 103 * Math.cos(a),
        122 + 103 * Math.sin(a),
      );
    }
    tendon(wax, 863, 235, 51, 817, 174, 46, 788, 113, 29);
    for (let i = 0; i < 4; i++) tendon(vein, 783 + i * 8, 123, 5, 797 + i * 9, 168, 7, 840 + i * 9, 203, 4);
    shape(
      wax[0],
      736,
      57,
      773,
      44,
      806,
      54,
      818,
      79,
      808,
      115,
      790,
      128,
      781,
      158,
      743,
      158,
      733,
      139,
      716,
      130,
      724,
      111,
      718,
      96,
      724,
      70,
    );
    shape(
      wax[2],
      736,
      60,
      770,
      48,
      795,
      53,
      806,
      69,
      787,
      113,
      774,
      130,
      762,
      114,
      733,
      122,
      719,
      129,
      728,
      110,
      723,
      96,
      728,
      73,
    );
    shape(wax[3], 738, 61, 767, 50, 779, 52, 745, 68, 729, 90, 730, 74);
    shape(wax[1], 723, 96, 764, 84, 783, 93, 752, 99, 738, 113, 727, 110);
    shape(wax[0], 726, 100, 739, 94, 756, 94, 742, 105, 729, 105);
    shape(wax[3], 728, 113, 719, 128, 732, 125);
    shape(wax[1], 736, 124, 759, 108, 772, 108, 758, 135, 741, 136);
    shape(wax[0], 729, 135, 754, 130, 767, 139, 755, 157, 733, 150);
    for (let i = 0; i < 6; i++) box(wax[3], 731 + 4 * i, 135 - Math.floor(i / 2), 3, 4);
    tendon(vein, 749, 145, 6, 712, 151, 7, 672, 165, 6, 603, 155, 7, 549, 238, 5);
    wheel(salt, 614, 178, 22);
    wheel(salt, 668, 177, 12);
    for (let i = 0; i < 3; i++) tendon(iron, 784 + i * 6, 85, 6, 807 + i * 9, 55, 6, 809 + i * 15, 0, 7);
    for (let i = 0; i < 6; i++) line(wax[1], 1, 740 + i * 4, 80 - i * 2, 753 + i * 3, 72 - i, 766 + i * 2, 70 - i);
    line(wax[3], 1, 734, 117, 747, 108, 759, 106);
    for (let i = 0; i < 5; i++) line(wax[0], 1, 769 + i * 2, 139, 782 + i * 2, 122, 785 + i * 2, 111);
    for (let i = 0; i < 5; i++) {
      line(wax[1], 1, 801 + i * 4, 196, 812 + i * 4, 210, 843 + i * 4, 228);
      line(vein[0], 1, 765 + i * 5, 152, 778 + i * 5, 163, 787 + i * 5, 164);
    }
    line(wax[1], 2, 731, 91, 743, 87, 761, 86);
    line(wax[3], 1, 733, 92, 745, 89, 751, 89);
    for (let i = 0; i < 3; i++) line(wax[0], 1, 741 + i * 5, 112, 747 + i * 4, 109);
    for (let i = 0; i < 6; i++) {
      const x = 670 + i * 7;
      line(vein[3], 1, x, 160 - i * 2, x + 4, 159 - i * 2);
    }
    wheel(iron, 786, 92, 22);
    tendon(wax, 810, 202, 22, 762, 176, 13, 733, 173, 8);
    for (let i = 0; i < 4; i++) tendon(wax, 747 + i * 4, 172, 5, 726 + i * 5, 163, 4, 720 + i * 6, 156 + i, 3);
  },
  ({ oval, box }, t) => {
    if (t % 5.1 < 4.85) {
      oval(wax[3], 737, 99, 5, 3);
      box(wax[0], 734, 97, 3, 5);
    } else box(wax[2], 727, 98, 18, 6);
  },
);
