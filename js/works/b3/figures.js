import { box, plate, stamp, cord, ink, gold, milk, fire, ice, spikes } from './masonry.js';

const skin = {
  x: ink,
  v: '#662744',
  r: '#bf4939',
  f: fire,
  a: '#ff9b63',
  w: milk,
  g: gold,
  i: ice,
  b: '#156379',
};
const flash = { ...skin, v: milk, r: milk, f: milk, a: milk, g: milk, b: milk };
const steps = [
  [-3, 2, 0, 0],
  [-5, 4, 2, 0],
  [-3, 2, 3, 0],
  [0, 1, 2, 0],
  [4, -5, 0, 2],
  [2, -2, 0, 3],
];
// Left/right boot offsets and their heights above the floor.
const boots = {
  push: [-3, 2, 0, 3], jump: [-4, 3, 0, 4], apex: [-6, 4, 3, 5], fall: [-4, 4, 4, 0],
  hit: [-1, 6, 3, 1], recoil: [-1, 6, 3, 1], dash: [-9, -5, 2, 0], wall: [3, 4, 1, 5],
  hook: [-3, 2, 3, 0], land: [-4, 3, 0, 0], brace: [-4, 3, 0, 0], idle: [-2, 2, 0, 0],
};
const scarfHeight = { fall: 1, push: 21, apex: 8, land: 10 };
const helmetHeight = { push: 4, recover: 8, land: 10, brace: 10, dash: 9 };

function surveyor(pose, i) {
  return plate(26, 24, (g) => {
    const run = pose === 'run',
      dash = pose === 'dash';
    const hit = pose === 'hit' || pose === 'recoil',
      rise = pose === 'jump',
      wall = pose === 'wall';
    const x = 12 + (dash ? 3 : hit ? -3 : run || pose === 'cut' ? 1 : 0);
    const y = helmetHeight[pose] ?? (run && i % 3 === 1 ? 6 : pose === 'idle' ? 7 + i : 7);
    const p = pose === 'hit' ? flash : skin;
    const [a, b, c, d] = run ? steps[i] : boots[pose] || boots.idle;
    for (const [dx, h] of [
      [a, c],
      [b, d],
    ]) {
      cord(g, ink, x - 1, y + 10, 11 + dx, 21 - h, 3);
      box(g, ink, 11 + dx, 22 - h, 4, 2);
      box(g, p.a, 12 + dx, 22 - h, 2);
    }
    const end = scarfHeight[pose];
    if (end !== undefined) {
      const bend = Math.round((y + 7 + end) / 2) + (pose === 'land' ? -3 : 1);
      for (const [color, width, off] of [[ink, 4, -1], [p.b, 2, 0], [p.i, 1, 0]]) {
        cord(g, color, x - 3 + off, y + 7 + off, 4 + off, bend + off, width);
        cord(g, color, 4 + off, bend + off, 1 + off, end + off, width);
      }
    } else {
      const tail = dash ? 0 : run || rise ? 2 : 6;
      cord(g, ink, x - 3, y + 6, x - 6 - (tail % 5), y + tail + 6, 3);
      cord(g, p.i, x - 3, y + 7, x - 6 - (tail % 5), y + tail + 7);
      if (dash || run) cord(g, p.i, x - 6, y + 7, 1, y + 5 + (i % 3));
    }
    stamp(
      g,
      x - 5,
      y,
      [
        '..xxxxxxx.',
        '.xwwggggxx',
        'xggggggggx',
        'xxxxxxxxxx',
        '...xbxiwx.',
        '..xxxxxxx.',
        '.xiiiiix..',
        'xibbbiixxx',
        'xbxwgggxix',
        'xxxbggxxxx',
        '..xbgax...',
        '.xbggggx..',
        '..xxxxxx..',
      ],
      p,
    );
    if (pose === 'push' || pose === 'fall' || pose === 'apex' || hit) {
      const hand = pose === 'push' ? 6 : pose === 'apex' ? 13 : hit ? 17 : 9;
      cord(g, ink, x + 2, y + 8, x + 7, hand, 3);
      cord(g, p.b, x + 3, y + 9, x + 8, hand + 1);
      box(g, p.i, x + 7, hand, 2, 2);
    }
    if (wall || pose === 'hook' || pose === 'cut') {
      const u = wall ? x + 4 : x + 8,
        v = pose === 'hook' ? y + 1 : wall ? y + 3 : y + 6;
      cord(g, ink, x + 2, y + 7, u, v, 3);
      box(g, ice, u, v, 2, 2);
    }
    if (pose === 'hit') box(g, milk, x - 6, y + 6, 13, 2);
  });
}
const bone = { ...skin, a: '#f3b290', w: '#ffedc2', b: '#8492a1' };
const scream = [
  '...xxxxxxx...',
  '.xxwwwwwaaxx.',
  '.xwwwaaaaarx.',
  'xwwaaaaaaaarx',
  'xaaxxxaxxxarx',
  'xaxxxxaxxxxrx',
  'xawwxaaaxwwrx',
  '.xaaarxraaax.',
  '.xwaxxxxxarx.',
  '.xaxwwwwwxrx.',
  '..axxxxxxra..',
  '..axxxxxxra..',
  '..xaxvvvxrx..',
  '...xawwwrx...',
  '....xxxxx....',
];

function runner(i) {
  return plate(30, 22, (g) => {
    const wind = i === 2,
      rush = i === 3,
      stun = i === 4;
    const p = i === 5 ? flash : bone;
    const y = wind ? 0 : rush ? 5 : stun ? 7 : 2 + (i % 2);
    const knee = rush ? 0 : wind ? 8 : 3 + (i % 2) * 3;
    const wrist = rush ? 5 : wind ? 14 : 12 - (i % 2) * 3;
    // One knee folds under the hip. The other drags behind the carriage.
    for (const [x, joint, foot, c] of [
      [9, 13, 7, p.r],
      [6, knee, 0, p.a],
      [16, 21, 22, p.r],
      [13, 9, wrist, p.a],
    ]) {
      const h = x < 10 ? 16 : 13;
      cord(g, ink, x, y + 5, joint, h, 4);
      cord(g, ink, joint, h, foot, 18, 4);
      cord(g, c, x + 1, y + 6, joint + 1, h + 1, 2);
      cord(g, c, joint + 1, h + 1, foot + 1, 19, 2);
      box(g, ink, foot, 19, 7, 3);
      box(g, c, foot + 1, 20, 5);
    }
    const carriage = [
      '....xx.xx.xx.xx.......xxxxx',
      '...xwwxwwxwwxwwxxxxxxxxbbbx',
      '..xaaaaaaaaaaaaaaaaaaaaxwwx',
      '.xwarrrrrrrrrrrrrrrrrrxxxx',
      'xwaavxxxxxxxxxxxxxxxxxxbbx',
      'xwaaxwrrwrrwrrwrrax...xxxx',
      'xaarxwarwarwarwarax',
      '.xrrvxarxarxarxarx',
      '..xxx.xvxxvxxvxxx',
    ];
    // The rack tips up under tension, then snaps level above the dragged face.
    carriage.forEach((row, j) => {
      for (let k = 0; k < row.length; k++) {
        const c = p[row[k]];
        if (c) box(g, c, k + 2, y + j + (wind ? Math.max(0, 6 - Math.floor(k / 3)) : 0));
      }
    });
    stamp(g, wind ? 14 : 17, wind ? 4 : 7, scream, p);
    if (wind || rush) {
      box(g, fire, wind ? 18 : 10, y + 3, wind ? 10 : 18, 2);
      box(g, milk, 21, y + 3, 7);
    }
    if (stun) for (let k = 0; k < 3; k++) box(g, ice, 7 + 6 * k, 3 + (k % 2) * 2, 3);
  });
}

function palm(i) {
  const alert = i > 0 && i < 4, fold = i === 4 || i === 5;
  const spread = alert ? i : 0;
  return plate(26, 26, g => {
    const p = i === 6 ? flash : bone;
    // The tendons pull the four fingers apart as the pupil dilates.
    for (let j = 0; j < 4; j++) {
      const u = j * 3 + 8, d = j * 2 - 3;
      const tip = u + Math.round(d * spread * .55);
      const y = [5, 3, 4, 7][j] - Math.min(2, spread);
      const joint = Math.round((tip + u) / 2);
      cord(g, ink, u - 2, 10, joint - 2, y + 2, 5);
      cord(g, p.r, u - 1, 10, joint - 1, y + 2, 3);
      cord(g, ink, joint - 2, y + 1, tip - 2, y - 1, 5);
      cord(g, p.a, joint - 1, y + 2, tip - 1, y, 3);
      box(g, p.w, tip - 1, y, 2, 2);
      box(g, p.v, joint, y + 3, 2);
    }
    stamp(g, 3, 8, [
      'xx..xwaxxwaxxwaxxarx','xwx.xwaxaaaaaaaxarx','xwaxxwaaaaaaaaararx',
      '.xwaaaaxxxxxxxaarx','.xwaaxxwwwwwwwxxrx','..xaaxwwggxggwwxrx',
      '...xaxwwgxxxgwwxrx','....xaxwggxggwxrx','.....xaxxxxxxarx',
      '......xraaaaaax','......xvarrrarx','......xaxvvxarx','......xwwxxwwrx',
      '.......xwx.xwrx','.......xxx.xxrx','............xx',
    ], p);
    if (alert) {
      box(g, fire, 9, 14 - spread, 10, 1 + spread * 2);
      box(g, gold, 11, 14 - spread, 6, 1 + spread * 2);
      box(g, milk, 13, 13 - spread, 2, 3 + spread * 2);
      box(g, ink, 13, 13, 2, 3);
      if (i === 3) box(g, milk, 9, 14, 10);
    }
    if (fold) {
      box(g, ink, 8, 11, 12, 6);
      box(g, p.r, 10, 15, 8);
      for (let j = 0; j < 4; j++) {
        const x = 7 + 3 * j, y = (i === 5 ? 12 : 10) + j % 2;
        box(g, ink, x - 1, 4, 5, y - 1);
        box(g, p.r, x, 5, 3, y - 3);
        box(g, p.a, x, 5, 2, 3);
        box(g, p.v, x, 8, 3);
        box(g, p.w, x, y, 2, 2);
      }
      box(g, p.v, 14, 16, 2, 5);
    }
  });
}

function foreman(i) {
  return plate(32, 38, (g) => {
    const open = i === 3,
      p = i === 4 ? flash : bone;
    const hand = open ? 22 : i === 1 ? 1 : i === 2 ? 10 : 5;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(16, 0);
      g.scale(s, 1);
      cord(g, ink, 0, 0, 13, hand, 2);
      cord(g, p.b, 0, 0, 13, hand);
      const elbow = open ? 21 : hand + 9;
      cord(g, ink, 3, 14, 9, elbow, 5);
      cord(g, ink, 9, elbow, 12, hand, 4);
      cord(g, p.a, 4, 15, 10, elbow + 1, 2);
      cord(g, p.w, 10, elbow + 1, 13, hand + 1, 2);
      stamp(g, 10, hand, ['xxxxxx', 'xawawx', 'xawawx', 'xraarx', 'xxxxxx', 'xbbbbx', 'xxxxxx'], p);
      // The lower ribs pull apart on the return stroke.
      for (let j = 0; j < 3; j++) {
        const x = (open ? 7 : 3) + j;
        cord(g, ink, x - 2, 16 + j * 4, 7, 13 + j * 4, 5);
        cord(g, p.a, x - 1, 17 + j * 4, 8, 14 + j * 4, 2);
        box(g, p.w, x - 1, 17 + j * 4, 2, 2);
      }
      g.restore();
    }
    stamp(g, 9, 0, scream, p);
    box(g, ink, 7, 2, 17, 3);
    box(g, p.b, 8, 3, 15);
    stamp(
      g,
      11,
      15,
      [
        'xxxrrrrxxx',
        '..xarrrx',
        '..xarrrx',
        '..xwwwwx',
        '..xrvvrx',
        '..xrvvrx',
        '..xwwwwx',
        '..xrvvrx',
        '..xrvvrx',
        'xxxxxxxxxx',
        'xbbbbbbbbx',
        'xxaxxxxaxx',
        '.xarrrrax',
        '.xxwwwaxx',
        '..xvrrvx',
        '..xwwwax',
        '...xvrx',
        '...xwax',
        '...xvrx',
        '..xwax',
        '..xrx',
        '.xrx',
        '.xx',
      ],
      p,
    );
    if (open || i === 2) {
      const c = open ? ice : fire;
      for (let j = -5; j <= 5; j++) {
        const r = 5 - Math.abs(j);
        box(g, ink, 14 - r, 19 + j, 4 + 2 * r);
        box(g, c, 15 - r, 19 + j, 2 + 2 * r);
      }
      box(g, milk, 15, 16, 2, 7);
    }
  });
}

function fist(i) {
  return plate(40, 28, (g) => {
    const p = i ? { ...bone, r: fire, a: gold } : bone;
    box(g, ink, 0, 4, 40, 17);
    box(g, p.v, 1, 5, 38, 14);
    for (const x of [1, 20]) {
      stamp(
        g,
        x,
        0,
        [
          '.....xxxxxxxx.....',
          '...xxwwwwwaaaxx...',
          '..xwwwwaaaaaaarx..',
          '.xwwwaaaaaaaaaarx.',
          '.xwwaaaaaaaaaaarx.',
          'xwaaaaaaaaaraaaavx',
          'xaaxxxxxaaxxxxxarx',
          'xaxxxxxxxxxxxxxxrx',
          'xaxwwwwxaaxwwwwxrx',
          'xaarrrraaaaarrrarx',
          '.xaaaaarxxraaaaarx',
          '.xwaaxxxxxxxxaarx',
          '.xaaxwwwwwwwwxarx',
          '.xaxxxxxxxxxxxxrx',
          '..xaxxxxxxxxxxrx',
          '..xaxxxxxxxxxxrx',
          '..xaxxxvvvvxxxrx',
          '..xaxvvvvvvvvxrx',
          '...xawwwwwwwwrx',
          '....xaaaaaaaarx',
          '.....xxxxxxxxx',
        ],
        p,
      );
    }
    box(g, ink, 0, 20, 40, 8);
    box(g, p.r, 1, 21, 38, 2);
    for (let k = 0; k < 8; k++) box(g, p.a, 4 + 4 * k, 24, 3, 2);
    if (i) box(g, milk, 2, 24, 36, 2);
  });
}
const pair = (fn) => [fn(0), fn(1)];
export function bake(art) {
  const orb = (c, i) =>
    plate(6, 6, (g) => {
      box(g, ink, 1, 0, 4, 6);
      box(g, ink, 0, 1, 6, 4);
      box(g, c, 1, 1, 4, 4);
      box(g, milk, 2, 1 + i, 2, 3);
    });
  art.proj_orb = pair((i) => orb(fire, i));
  art.proj_orb_reflected = pair((i) => orb(ice, i));
  art.wk_rivet = art.proj_orb;
  art.ch_spikes = [plate(16, 16, spikes)];
  art.ch_gate = pair((i) =>
    plate(16, 48, (g) => {
      box(g, ink, 1, 0, 14, 48);
      for (let y = 0; y < 48; y += 8) box(g, i ? gold : '#937061', 3, y, 10, 4);
    }),
  );
  art.wk_lever = pair((i) =>
    plate(12, 16, (g) => {
      const x = i ? 8 : 0;
      cord(g, ink, 4, 11, x, 3, 3);
      cord(g, milk, 5, 11, x + 1, 3);
      box(g, ink, x, 1, 4, 5);
      box(g, i ? ice : gold, x + 1, 2, 2, 3);
      box(g, ink, 0, 11, 12, 5);
      box(g, i ? ice : gold, 2, 12, 8, 2);
    }),
  );
  const hero = {};
  for (const pose of [
    'idle',
    'run',
    'push', 'apex', 'recover', 'recoil',
    'jump',
    'fall',
    'wall',
    'hook',
    'land',
    'dash',
    'brace',
    'cut',
    'hit',
  ]) {
    hero[pose] = Array.from({ length: pose === 'run' ? 6 : pose === 'idle' ? 2 : 1 }, (_, i) =>
      surveyor(pose, i),
    );
  }
  return {
    hero,
    runner: Array.from({ length: 6 }, (_, i) => runner(i)),
    palm: [0, 1, 2, 3, 4, 5, 6].map(palm),
    body: [0, 1, 2, 3, 4].map(foreman),
    weight: pair(fist),
  };
}
