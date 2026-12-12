// Punched brass dies, in module order. The dark cuts are transparent so the
// same die can be set into a socket or outlined for use over the play field.
export const dies = [
  [
    '............',
    '.....ww.....',
    '....bggb....',
    '..w.gwwg.w..',
    '.w.gw..wg.w.',
    '.i.g....g.i.',
    '.i.g....g.i.',
    '..swwwwwgs..',
    '..gggggggg..',
    '.....ww.....',
    '.....bb.....',
    '............',
  ],
  [
    '............',
    '...wwwww....',
    '..wi...is...',
    '.wi..g..is..',
    '.w..ggg..s..',
    '.w...g...s..',
    '.wi.....is..',
    '..iiiiiss...',
    '...ssss.wg..',
    '.........wg.',
    '..........b.',
    '............',
  ],
  [
    '............',
    '.....w...w..',
    '....ww..ww..',
    '...wg..wg...',
    '..wb..wb....',
    '.wb..wb..ii.',
    '.b..wb..ii..',
    '...wb..ii...',
    '...b..is....',
    '.....is.....',
    '....ss......',
    '............',
  ],
  [
    '............',
    '........www.',
    '.......wwi..',
    '......wwi...',
    '......ii....',
    '..g..w......',
    '..bgwwi.....',
    '...ggs......',
    '..wg.bg.....',
    '.wb...b.....',
    '.g..........',
    '............',
  ],
  [
    '............',
    '.wwwwwwwwww.',
    '.giiiiiiisb.',
    '.gi......sb.',
    '.gi.wwww.sb.',
    '.gi......sb.',
    '.gi.www..sb.',
    '..g......b..',
    '...giiisb...',
    '....gggb....',
    '.....bb.....',
    '............',
  ],
  [
    '............',
    '....wwww....',
    '..ww....gw..',
    '.wi...w..gg.',
    '.i...ww...b.',
    '.i..wwwww.b.',
    '.i....ww..b.',
    '.s...ww...g.',
    '..s..w..gg..',
    '...ssssgb...',
    '............',
    '............',
  ],
];

export const mapDies = [
  ['...k...', '..kik..', '.kiwik.', 'kiwwwik', '.kiwik.', '..kik..', '...k...'],
  ['..kkk..', '.kkgkk.', '.kgwgk.', '.kgwgk.', '..kgk..', '.kgggk.', 'kkkkkkk'],
  ['..kkk..', '.kwwwk.', '.kwwwk.', '..kwk..', '.kiwik.', 'kiiiiik', 'kkkkkkk'],
  ['.kkkkk.', '.kwkwk.', '.kwkwk.', 'kgggggk', 'kgkkkgk', 'kgggggk', 'kkkkkkk'],
  ['...kk..', '...kik.', 'kkkkwik', 'kiiiwwk', 'kkkkwik', '...kik.', '...kk..'],
  ['..kkk..', '..kgk..', '.kgwgk.', 'kgwwwgk', '.kgwgk.', '..kgk..', '..kkk..'],
  ['.kkkkk.', 'kfffffk', 'kfkwkfk', 'kfffffk', '.kfkwk.', '.kfffk.', '..kkk..'],
];

// The protected backdrop's mirrored bearers end at x=133 and begin
// again at 405. Its lower faces never rise above y=98. Use this fixed
// corridor first. When a live face enters, dock directly below it.
export function docket(x, width, height, st, cam) {
  const face = (x, y, w, h) => ({ x0: x - cam.x - w, x1: x - cam.x + w, y0: y - cam.y - h, y1: y - cam.y + h });
  const sy = Math.round(cam.y * 0.75);
  const faces = [
    face(st.wx, st.wy, 18, 12),
    face(st.bx, st.by, 11, 15),
    { x0: 0, x1: 480, y0: 304 - sy, y1: 363 - sy },
  ].sort((a, b) => a.y0 - b.y0);
  let top = 2;
  for (const f of faces) {
    if (x < f.x1 && f.x0 < x + width && top < f.y1 && f.y0 < top + height) top = Math.ceil(f.y1) + 1;
  }
  // During the return stroke both faces can line up over the arcade.
  // Use the space below the tools instead of dropping into the fight.
  if (top > 60) {
    const left = Math.max(4, 135 - Math.floor(cam.x * 0.75));
    const w = Math.min(width, 226);
    if (!faces.some((f) => left < f.x1 && f.x0 < left + w && 41 < f.y1 && f.y0 < 41 + height)) {
      return { x: left, y: 41, w };
    }
  }
  return { x, y: top, w: width };
}
