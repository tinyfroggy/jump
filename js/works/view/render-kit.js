// Shared presentation primitives for the Works view (render.js, render-hud.js, render-map.js):
// colours, masks, the HUD's edge helper, screen/camera helpers and the cell-run cache.
import { ART, makeCanvas } from '../../core/art.js';
import { blinkOn } from '../../core/flash.js';
import { FX } from '../../core/fx.js';
import { bindingOf, codeName } from '../../core/input.js';
import { UI, footer, skin } from '../../ui/chrome.js';
import { setFont } from '../../ui/theme.js';
import { VIEW_W, VIEW_H } from '../../config.js';
import { ink, milk, ice, fire } from '../art/palette.js';
import { ENV_OPTS } from '../../env/env.js';
import { dies } from '../art/astra/ui/records.js';

// Colours: the game's warm bone-and-ember UI, with one cold tint per district for the map.
export const INK = UI.ink, DIM = UI.dim, GOLD = UI.gold, EMBER = UI.ember, DANGER = UI.danger;
export const GLINT = '#dff4f4';       // pickups (art contract: pale cyan-white)
export const COLD = '#9fb8c8';        // cold artificial light (the Works' lamps)
export const WARM = '#f0b060';        // the only warm light: an activated rest
export const DISTRICT_TINT = {
  A: { room: '#1e262d', air: '#334049', edge: '#8fa2b0', name: '#a8bccb' }, // cold blue-grey
  B: { room: '#2a2119', air: '#4a3926', edge: '#c8a070', name: '#d8b080' }, // amber furnace
  C: { room: '#2a1b1e', air: '#4a3034', edge: '#c8a0a0', name: '#d8b8b0' }, // surgical crimson
};
export const MAP_ICON = { player: 0, rest: 1, npc: 2, blocked: 3, shortcut: 4, item: 5, boss: 6 };
// Opened-shortcut flags shown on the map (the lift and the arch are drawn as links).
export const SHORTCUT_FLAGS = ['shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7'];

// Mouse hit boxes of the open Works UI (canvas px), written while drawing, read by js/works/view/ui.js.
export const UI_HITS = { kind: null, list: [] };

export const art = key => ART[key] && ART[key].length ? ART[key] : null;
export const blink = (t, hz = 2) => blinkOn(t, hz * 2); // steady when flashes are reduced (ANIM-5)

// The key / button name of an action, for prompts ("S", "D-pad down", "Right click").
export function keyName(action, padActive) {
  const b = bindingOf(action);
  if (padActive) return codeName(b.pad.find(Boolean));
  return codeName(b.keys.find(Boolean) || b.mouse[0]);
}

// Shutter ('H') and ladder (':') cells of the current room, grouped in vertical runs.
const runsCache = new WeakMap();
export function cellRuns(info) {
  let r = runsCache.get(info);
  if (r) return r;
  const map = info.def.map, out = { H: [], ':': [] };
  for (const ch of ['H', ':']) {
    for (let c = 0; c < info.cols; c++) {
      let start = -1;
      for (let row = 0; row <= info.rows; row++) {
        const on = row < info.rows && map[row][c] === ch;
        if (on && start < 0) start = row;
        if (!on && start >= 0) { out[ch].push({ c, r0: start, r1: row - 1 }); start = -1; }
      }
    }
  }
  runsCache.set(info, out);
  return out;
}

// MV-04 interface: every panel is a Works plate (js/ui/chrome.js) in the metal of the district the
// player stands in; type is cream, what can be chosen is gold, danger is fire, the player's own
// side is ice. HUD pieces carry a one-pixel ink edge so they read over the darkest and the
// brightest rooms without a backing plate (the HUD covers no more of the play field than before).
// Every blink and pulse is steady under reduced motion and scaled by the reduce-flashes setting.
export const toScreen = (screen, cam, x, y) => ({ x: screen.offX + Math.round((x - cam.x) * screen.scale), y: screen.offY + Math.round((y - cam.y) * screen.scale) });

export function px(ctx, S, img, x, y, k = 1) { ctx.drawImage(img, x, y, img.width * S * k, img.height * S * k); }

export const still = () => !!ENV_OPTS.reduceMotion;
export const calm = () => still() || FX.flashes < 1; // no blinking cues: show them steady instead
// A blink that holds steady (on) when motion or flashes are reduced.
export const cue = (t, hz) => calm() || blink(t, hz);

// The map's district colours (MV-04 palettes): solid rock, open air, the room edge and the name.
export const MAP_TINT = {
  A: { room: '#121927', air: '#415c72', edge: '#9abdd0', name: '#c7dfec' },
  B: { room: '#211b24', air: '#705444', edge: '#d59766', name: '#efbd8d' },
  C: { room: '#101c25', air: '#38605d', edge: '#81b39c', name: '#b9dec4' },
};

// A sprite with a one-pixel ink silhouette around it (cached per frame). Drawn one pixel up and left.
const edgeMemo = new WeakMap();
export function edged(img) {
  let c = edgeMemo.get(img);
  if (c) return c;
  const sil = makeCanvas(img.width, img.height), sg = sil.getContext('2d');
  sg.drawImage(img, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = ink;
  sg.fillRect(0, 0, img.width, img.height);
  c = makeCanvas(img.width + 2, img.height + 2);
  const g = c.getContext('2d');
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]]) g.drawImage(sil, dx, dy);
  g.drawImage(img, 1, 1);
  edgeMemo.set(img, c);
  return c;
}
export const pxEdged = (ctx, S, img, x, y) => px(ctx, S, edged(img), x - S, y - S);

// Pixel art from a mask: rows of characters, a colour per character ('.' clear).
export const maskMemo = new Map();
export function maskArt(key, rows, colors) {
  if (maskMemo.has(key)) return maskMemo.get(key);
  const c = makeCanvas(rows[0].length, rows.length), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (colors[ch]) { g.fillStyle = colors[ch]; g.fillRect(x, y, 1, 1); } }));
  maskMemo.set(key, c);
  return c;
}

export const enamel = { k: '#101321', w: milk, g: '#e8b97c', b: '#945852', i: ice, s: '#5099a0', f: fire };
let modules;
export function moduleDies() {
  return modules ??= dies.map((rows, i) => maskArt('die'+i, rows, enamel));
}

export function panelBox(screen, w, h, dy = 0) {
  const S = screen.scale;
  return { x: Math.round(screen.offX + (VIEW_W * S - w) / 2), y: Math.round(screen.offY + (VIEW_H * S - h) / 2 + dy * S) };
}

export function footerHint(ctx, screen, text, size, padActive) {
  setFont(ctx, size, 'normal');
  footer(ctx, screen, text, size, padActive, VIEW_W, VIEW_H);
  setFont(ctx, size);
}

export const hint = (padActive, keys, pad) => padActive ? pad : keys;

// A recessed well (portraits, the rest's detail column): ink edge, dark core, shadow at the top and
// left, the rim's light along the bottom.
export function well(ctx, S, x, y, w, h) {
  const k = skin();
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = FX.contrast ? '#000000' : '#101222';
  ctx.fillRect(x + S, y + S, w - 2 * S, h - 2 * S);
  ctx.fillStyle = k.metal[2];
  ctx.fillRect(x + S, y + h - S, w - 2 * S, S);
  for (const end of [x+S,x+w-3*S]) {
    ctx.fillStyle = '#c59569';
    ctx.fillRect(end,y+S,2*S,2*S);
  }
}

