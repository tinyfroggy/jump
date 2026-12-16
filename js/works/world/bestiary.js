// The Bestiary: a developer test room with every Works foe in a pen of its own. Open it with
// ?bestiary (http://127.0.0.1:8080/?bestiary). It exists only for that run: the room is added to
// the room tables when the run starts, it is not in ROOM_ORDER, the world map or any door, and the
// run is a dev run (never saved). Reload the page to bring every foe back.
//
// New foes join on their own. The pens are built from FOE_OF (../foes/roles.js), so a new glyph (or a
// foe made in the Enemy editor) gets a pen without editing this file. FEATURED only sets the order:
// the newest and the redrawn ones first, then everything else in FOE_OF order.
//
// The Pallbearer (../art/actors/pallbearer.js) is art without a fight yet. It stands here as a
// harmless preview: it wakes as you come near, screams while you stay, and sinks when you leave.
import { ROOMS } from '../rooms.js';
import { RECTS } from './layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED } from '../foes/roles.js';
import { REVENANT_GLYPH } from '../foes/revenant.js';
import { OCULIST_GLYPH } from '../foes/oculist.js';
import { CRUCIBLE_GLYPH } from '../foes/crucible.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { pallbearerSprite } from '../art/actors/pallbearer.js';
import { ROOMS as AMBIENCE_ROOMS } from '../audio/ambience.js';

export const BESTIARY = 'ZT';
const PALLBEARER = '♰'; // a glyph no real map uses, so the preview never reaches a real room

// The order of the pens. Anything in FOE_OF that is not listed follows, in FOE_OF order.
const FEATURED = ['c', 't', 'e', REVENANT_GLYPH, PALLBEARER, CRUCIBLE_GLYPH, OCULIST_GLYPH, 'z', 'd', 'b', 'y'];
const NOTE = {
  c: 'redrawn', t: 'redrawn', e: 'redrawn',
  [PALLBEARER]: 'art preview, harmless',
  [REVENANT_GLYPH]: 'new, preview',
  [CRUCIBLE_GLYPH]: 'new grounded, sculpt.js',
  [OCULIST_GLYPH]: 'relentless smart AI, sculpt/pixelship',
};
const NAMES = {
  wk_salvager: 'Salvager', wk_eye: 'Lookout', wk_carrier: 'Carrier', wk_piston: 'Piston', wk_tracker: 'Tracker',
  wk_choir: 'Choir', wk_hanged: 'Hanged', wk_flayer: 'Flayer', wk_crier: 'Crier', wk_veil: 'Veil Saint',
  wk_hound: 'Bell Hound', wk_cantor: 'Marrow Cantor', wk_mimic: 'Ossuary Mimic', wk_censer: 'Censer Warden',
  wk_spindle: 'Spindle Weaver', wk_reaver: 'Ink Reaver', wk_moth: 'Ink Nautilus', wk_kiln: 'Tithe-Bearer',
  wk_lantern: 'Spine Lantern', wk_pallbearer: 'Pallbearer', wk_revenant: 'Revenant Engine',
  wk_crucible: 'Crucible Knight', wk_oculist: 'Astrolabe Oculist',
};
const nameOf = kind => NAMES[kind] || kind.replace(/^wk_/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

const H = 17, PEN = 18, START = 12, CELL = 30; // rows; columns per pen; start area; columns per map cell
const FLOOR = H - 2, WALL = 3, AIR_ROW = FLOOR - 5;

// --- the Pallbearer preview ----------------------------------------------------------------------
const STATES = { rest: 6, awaken: 10, cry: 10, sink: 10 }; // frames per second; 8 frames each
const NEAR = 120, FAR = 170; // px between centres: wakes inside NEAR, sinks beyond FAR
registerEnemyKind('wk_pallbearer', {
  w: 44, h: 40, hp: 12, anchored: true, contact: false,
  init(e) { e.contact = false; e.pb = { state: 'rest', t: 0 }; },
  update(world, e, dt) {
    e.x = e.spawnX; e.y = e.spawnY; e.vx = e.vy = 0; e.grabbed = false;
    const pb = e.pb, p = world.player;
    const dx = (p.x + p.w / 2) - (e.x + e.w / 2), dist = Math.abs(dx);
    e.dir = dx < 0 ? -1 : 1;
    pb.t += dt;
    const done = pb.t >= 8 / STATES[pb.state];
    const go = s => { pb.state = s; pb.t = 0; };
    if (pb.state === 'rest' && dist < NEAR) go('awaken');
    else if (pb.state === 'awaken' && done) go('cry');
    else if (pb.state === 'cry' && dist > FAR) go('sink');
    else if (pb.state === 'sink' && done) go('rest');
  },
  render(g, e) {
    const pb = e.pb || { state: 'rest', t: 0 };
    const n = Math.floor(pb.t * STATES[pb.state]);
    const i = pb.state === 'awaken' || pb.state === 'sink' ? Math.min(7, n) : n % 8;
    const img = pallbearerSprite(e.hurtT > 0 ? 'cry' : pb.state, e.hurtT > 0 ? 3 : i);
    g.save();
    g.translate(Math.round(e.x + e.w / 2), Math.round(e.y + e.h));
    if (e.dir < 0) g.scale(-1, 1);
    g.drawImage(img, -60, -img.height);
    g.restore();
  },
});

// --- the room ------------------------------------------------------------------------------------
export function bestiaryPens() {
  const foes = { ...FOE_OF, [PALLBEARER]: 'wk_pallbearer', [REVENANT_GLYPH]: 'wk_revenant', [CRUCIBLE_GLYPH]: 'wk_crucible', [OCULIST_GLYPH]: 'wk_oculist' };
  const order = [...FEATURED.filter(ch => foes[ch]), ...Object.keys(FOE_OF).filter(ch => !FEATURED.includes(ch))];
  return order.map(ch => ({ glyph: ch, kind: foes[ch], name: nameOf(foes[ch]), note: NOTE[ch] || '', air: AIR_FOES.has(ch) || ch === OCULIST_GLYPH }));
}

// Builds the room and adds it to ROOMS and RECTS. Safe to call more than once.
export function installBestiary() {
  FOE_OF[PALLBEARER] = 'wk_pallbearer';
  FOE_OF[REVENANT_GLYPH] = 'wk_revenant';
  FOE_OF[CRUCIBLE_GLYPH] = 'wk_crucible';
  FOE_OF[OCULIST_GLYPH] = 'wk_oculist';
  AIR_FOES.add(OCULIST_GLYPH);
  AIR_CENTRED[OCULIST_GLYPH] = 14;
  const pens = bestiaryPens();
  const cols = Math.ceil((START + pens.length * PEN + 4) / CELL) * CELL;
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(cols) : `#${'.'.repeat(cols - 2)}#`).split(''));
  const signs = [];
  g[FLOOR][3] = 'P'; g[FLOOR][6] = 'r'; g[FLOOR][9] = 'S';
  signs.push(`THE BESTIARY: ${pens.length} foes, one pen each. Jump the low walls to move on. Rest at the lamps. Reload the page to bring every foe back.`);
  pens.forEach((pen, n) => {
    const x0 = START + n * PEN;
    for (let r = FLOOR - WALL + 1; r <= FLOOR; r++) g[r][x0] = '#'; // a low wall: you jump it, walkers stay in
    g[FLOOR][x0 + 2] = 'S';
    signs.push(`${n + 1}. ${pen.name.toUpperCase()}${pen.note ? ` (${pen.note})` : ''}`);
    if (n % 4 === 3) g[FLOOR][x0 + 4] = 'r';
    g[pen.air ? AIR_ROW : FLOOR][x0 + 11] = pen.glyph;
  });
  ROOMS[BESTIARY] = {
    name: 'The Bestiary', district: 'A', zone: 'Test', zoneId: 'wk_intake',
    map: g.map(row => row.join('')), params: { S: signs },
  };
  // The ambience table is built at import time, before this runtime room exists, so register
  // ZT there too (borrowing the district-A default bed, A2) or the audio frame throws on the
  // missing entry when the bestiary is entered (W6-4).
  if (!AMBIENCE_ROOMS[BESTIARY]) AMBIENCE_ROOMS[BESTIARY] = AMBIENCE_ROOMS.A2;
  RECTS[BESTIARY] = [[200, 200, cols / CELL, 1]];
  return BESTIARY;
}
