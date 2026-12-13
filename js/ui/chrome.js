// Shift records. Clipped corners, binding holes and short groups of index
// marks belong to the paper. The moving brass reader picks out a single line.
import { uiArt } from '../env/kit.js';
import { FX } from '../core/fx.js';
import { ENV_OPTS } from '../env/env.js';
import { ink, gold, milk, fire, ice, intake, vertebrae, registry } from '../works/art/palette.js';

export const PAL = { ink, gold, milk, fire, ice };

// District skins: rim metal (shadow to light), the well's core, the lip and the edge colour.
export const SKINS = {
  A: { id: 'A', metal: intake.metal, core: '#101625', lip: intake.lip, edge: intake.far[2], text: intake.lip, dim: '#acb9bd' },
  B: { id: 'B', metal: vertebrae.metal, core: '#1d1321', lip: vertebrae.lip, edge: vertebrae.far[3], text: '#f3dcc0', dim: '#d6aaa1' },
  C: { id: 'C', metal: registry.metal, core: '#0e1922', lip: registry.lip, edge: registry.far[2], text: registry.lip, dim: '#abc3b6' },
};
let current = SKINS.A;
// The skin of a world: the district of the Works room it is in (room ids start with the district
// letter), the Intake everywhere else (title, chapter, training).
export function skinFor(world) {
  const id = world && world.works && world.works.roomId;
  return SKINS[id && id[0]] || SKINS.A;
}
export function useSkin(k) { current = k && k.metal ? k : SKINS[k] || SKINS.A; return current; }
export const skin = () => current;

// Text and accent colours. `ink` is the primary text colour (the name predates MV-04; the drawing
// ink is PAL.ink). Values follow the current skin where the district should show.
export const UI = {
  get ink() { return FX.contrast ? milk : current.text; },
  get dim() { return FX.contrast ? '#c8ccc8' : current.dim; },
  gold,
  get ember() { return current.edge; },
  danger: fire,
  milk,
  ice,
  get panel() { return FX.contrast ? '#000000' : current.core; },
  sel: 'rgba(255,202,66,0.13)',
};

const still = () => !!ENV_OPTS.reduceMotion;

const paper = '#e8cd9b', brass = '#b98b60', carbon = '#11111f';

// The corner cuts are drawn inside the hit bounds. Keep the ink line on
// miniature slips too, since these often sit over the lightest sky.
export function plate(ctx, S, x, y, w, h, { fill = true, skin: k = current, lip = true } = {}) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const large = h >= 40*S && w >= 76*S, n = large ? 4 : 2;
  const cut = (c, d) => {
    ctx.fillStyle = c;
    const l = x+d*S, t = y+d*S, width = w-2*d*S, height = h-2*d*S;
    ctx.fillRect(l,t+n*S,width,height-2*n*S);
    for (let i = 0; i < n; i++) {
      const m = (n-i)*S;
      ctx.fillRect(l+m,t+i*S,width-2*m,S);
      ctx.fillRect(l+m,t+height-(i+1)*S,width-2*m,S);
    }
  };
  if (w < 10*S || h < 10*S) {
    ctx.fillStyle = carbon; ctx.fillRect(x,y,w,h); return;
  }
  cut(carbon,0);
  cut(FX.contrast ? milk : lip ? brass : k.metal[2],1);
  if (fill) cut(FX.contrast ? '#000000' : k.core,2);
  if (!large) return;
  for (const sign of [-1,1]) {
    const edge = sign < 0 ? x : x+w;
    for (const top of [y+6*S,y+h-8*S]) {
      ctx.fillStyle = k.metal[1];
      ctx.fillRect(edge-sign*2*S,top,-sign*3*S,3*S);
      ctx.fillStyle = paper;
      ctx.fillRect(edge-sign*2*S,top,-sign*2*S,S);
    }
  }
  ctx.fillStyle = k.metal[1];
  for (let i = -3; i <= 3; i++) ctx.fillRect(Math.round(x+w/2)+i*4*S,y+h-4*S,2*S,2*S);
}

export function frame(ctx, S, x, y, w, h, opts = {}) { plate(ctx, S, x, y, w, h, opts); }

export function headerBand(ctx, S, x, y, w, h, k = current) {
  ctx.fillStyle = FX.contrast ? '#000000' : k.metal[0];
  ctx.fillRect(x+6*S,y+4*S,w-12*S,h);
  ctx.fillStyle = FX.contrast ? milk : brass;
  ctx.fillRect(x+5*S,y+4*S+h,w-10*S,S);
  for (const dir of [-1,1]) {
    const end = dir === 1 ? x : x+w;
    ctx.fillStyle = paper;
    ctx.fillRect(end+dir*5*S,y+4*S+h,dir*10*S,S);
    ctx.fillRect(end+dir*5*S,y+2*S+h,dir*3*S,3*S);
  }
  return y+5*S+h;
}

export function rule(ctx, S, x, y, w, k = current) {
  ctx.fillStyle = FX.contrast ? milk : k.metal[2];
  ctx.fillRect(x+4*S,y,w-8*S,S);
  ctx.fillStyle = FX.contrast ? milk : brass;
  ctx.fillRect(x,y-S,2*S,3*S);
  ctx.fillRect(x+w-2*S,y-S,2*S,3*S);
}

export function selection(ctx, S, x, y, w, h, color = gold) {
  ctx.fillStyle = color === gold ? '#4a352c' : '#561f2b';
  ctx.fillRect(x+2*S,y,w-4*S,h);
  ctx.fillStyle = color;
  ctx.fillRect(x,y,2*S,h);
  for (let i = 0; i < 4; i++) {
    const d = (4-i)*S;
    ctx.fillRect(x+w-d,y+i*S,d,S);
    ctx.fillRect(x+w-d,y+h-(i+1)*S,d,S);
  }
}

// The chevron cursor: a 4 x 7 pixel arrow with an ink edge. t (seconds) nudges it one pixel at
// 1.5 Hz unless motion is reduced.
export function chevron(ctx, S, x, y, color = gold, t = null) {
  const u = S, dx = t !== null && !still() && Math.floor(t * 3) % 2 ? u : 0;
  x = Math.round(x + dx); y = Math.round(y);
  ctx.fillStyle = ink;
  for (let i = 0; i < 7; i++) { const n = 4 - Math.abs(3 - i); ctx.fillRect(x - u, y + i * u, (n + 2) * u, u); }
  ctx.fillStyle = color;
  for (let i = 1; i < 6; i++) { const n = 3 - Math.abs(3 - i); ctx.fillRect(x, y + i * u, n * u, u); }
}

// Kept for callers of the M4 API: the chevron.
export function cursor(ctx, S, x, y, t = 0) { chevron(ctx, S, x + S, y, gold, t); }

// A divider centred at cx (M4 API): a short ruled line with a gold gauge mark in the middle.
export function divider(ctx, S, cx, y, w = 64) {
  const u = S, x = Math.round(cx - (w * u) / 2);
  rule(ctx, S, x, y + 2 * u, w * u);
  ctx.fillStyle = ink;
  ctx.fillRect(Math.round(cx - 3 * u), y, 6 * u, 5 * u);
  ctx.fillStyle = gold;
  ctx.fillRect(Math.round(cx - 2 * u), y + u, 4 * u, 3 * u);
}

export function emblem(ctx, S, key, x, y, k = 1) {
  const f = uiArt(key);
  if (!f) return false;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f[0], x, y, f[0].width * S * k, f[0].height * S * k);
  return true;
}

// Zone emblem key for a chapter zone name (rooms.js 'zone' field) or an env zone id.
const ZONE_EMBLEM = {
  'The Intake': 'ui_zone_intake', 'The Vertebrae': 'ui_zone_vertebrae', 'The Registry': 'ui_zone_registry',
  'The Gatehouse': 'ui_zone_gate', 'The Bellows Shafts': 'ui_zone_bellows', 'The Forge Halls': 'ui_zone_forge',
  'The Slag Works': 'ui_zone_slag', 'The Crucible Spire': 'ui_zone_spire', 'The Examiner': 'ui_zone_heart', Secret: 'ui_zone_secret',
};
export const emblemFor = zoneName => ZONE_EMBLEM[zoneName] || 'ui_zone_gate';

// Text with a one-pixel ink shadow (down and right) for legibility over busy backgrounds.
export function shadowText(ctx, S, text, x, y, color = UI.ink) {
  ctx.fillStyle = ink;
  ctx.fillText(text, x + S, y + S);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Text with a full one-pixel ink outline (eight directions), for type that sits straight on the
// play field (banners, the boss name).
export function inkText(ctx, S, text, x, y, color = UI.ink) {
  ctx.fillStyle = ink;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillText(text, x + dx * S, y + dy * S);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// ------------------------------------------------------------------------------------------------
// Input glyphs: keyboard keys as key caps, mouse buttons as a mouse with the button lit, controller
// face buttons as round buttons, the D-pad as a cross with the named arm lit, shoulders and system
// buttons as pills. glyph() measures and draws (draw = false only measures) and returns the width.
// h is the glyph's height in canvas px (default: the text size plus two pixels above and below).
// ------------------------------------------------------------------------------------------------
// Glyphs are type: their pixel follows the text size, not the view scale.
export const gu = size => Math.max(1, Math.round(size / 11));
const FACE = new Set(['A', 'B', 'X', 'Y']);
const ARROWS = { Up: 'up', Down: 'down', Left: 'left', Right: 'right' };
const CAP = () => (FX.contrast ? '#303746' : '#435468');
const CAP_DARK = '#1f293c';

function arrow(ctx, u, cx, cy, dir, color) {
  // An arrow five pixels long: a three-step head and a two-pixel shaft, centred on (cx, cy).
  ctx.fillStyle = color;
  cx = Math.round(cx); cy = Math.round(cy);
  const h = Math.floor(u / 2);
  for (let i = 0; i < 3; i++) {
    const n = 2 * i + 1, along = -2 * u + i * u; // head steps from the tip
    if (dir === 'left') ctx.fillRect(cx + along - h, cy - i * u - h, u, n * u);
    else if (dir === 'right') ctx.fillRect(cx - along - h, cy - i * u - h, u, n * u);
    else if (dir === 'up') ctx.fillRect(cx - i * u - h, cy + along - h, n * u, u);
    else ctx.fillRect(cx - i * u - h, cy - along - h, n * u, u);
  }
  const s0 = u; // the shaft: two pixels behind the head
  if (dir === 'left') ctx.fillRect(cx + s0 - h, cy - h, 2 * u, u);
  else if (dir === 'right') ctx.fillRect(cx - s0 - 2 * u - h + u, cy - h, 2 * u, u);
  else if (dir === 'up') ctx.fillRect(cx - h, cy + s0 - h, u, 2 * u);
  else ctx.fillRect(cx - h, cy - s0 - 2 * u - h + u, u, 2 * u);
}

export function glyph(ctx, S, name, x, y, size, { pad = false, draw = true, lit = false, h = size + 4 * gu(size) } = {}) {
  const u = gu(size);
  x = Math.round(x); y = Math.round(y); h = Math.round(h);
  const ty = y + Math.round((h - size) / 2);
  if (name === '—' || name === '-') {
    const w = ctx.measureText('—').width;
    if (draw) { ctx.fillStyle = UI.dim; ctx.fillText('—', x, ty); }
    return w;
  }
  let m = /^D-pad(?: (up|down|left|right))?$/.exec(name);
  if (!m && pad && ARROWS[name]) m = [name, ARROWS[name]];
  if (m) {
    // The D-pad: a plus of square arms; the pressed arm (if any) gold, the hub a milk dot when none.
    const a = Math.max(u * 2, Math.floor((h - 2 * u) / 3 / u) * u), w = a * 3 + 2 * u, ox = x + u, oy = y + Math.round((h - a * 3) / 2);
    if (!draw) return w;
    ctx.fillStyle = ink;
    ctx.fillRect(ox - u, oy + a - u, a * 3 + 2 * u, a + 2 * u);
    ctx.fillRect(ox + a - u, oy - u, a + 2 * u, a * 3 + 2 * u);
    ctx.fillStyle = CAP();
    ctx.fillRect(ox, oy + a, a * 3, a);
    ctx.fillRect(ox + a, oy, a, a * 3);
    const d = m[1];
    ctx.fillStyle = gold;
    if (d === 'up') ctx.fillRect(ox + a, oy, a, a);
    if (d === 'down') ctx.fillRect(ox + a, oy + 2 * a, a, a);
    if (d === 'left') ctx.fillRect(ox, oy + a, a, a);
    if (d === 'right') ctx.fillRect(ox + 2 * a, oy + a, a, a);
    if (!d) { ctx.fillStyle = milk; ctx.fillRect(ox + a + Math.floor(a / 2 / u) * u, oy + a + Math.floor(a / 2 / u) * u, u, u); }
    return w;
  }
  const mouse = /^(Left|Right|Middle) click$/.exec(name);
  if (mouse) {
    // A mouse seen from above: two buttons over a body, the named one gold.
    const w = Math.max(5 * u, Math.round(h * 0.62 / u) * u + u), bh = Math.round(h * 0.42 / u) * u, half = Math.floor((w - 3 * u) / 2 / u) * u;
    if (!draw) return w;
    ctx.fillStyle = ink;
    ctx.fillRect(x + u, y, w - 2 * u, h);
    ctx.fillRect(x, y + u, w, h - 2 * u);
    ctx.fillStyle = CAP();
    ctx.fillRect(x + u, y + u, w - 2 * u, h - 2 * u);
    ctx.fillStyle = CAP_DARK;
    ctx.fillRect(x + u, y + bh, w - 2 * u, u);
    ctx.fillRect(x + u + half, y + u, u, bh - u);
    ctx.fillStyle = gold;
    if (mouse[1] === 'Left') ctx.fillRect(x + u, y + u, half, bh - u);
    else if (mouse[1] === 'Right') ctx.fillRect(x + 2 * u + half, y + u, w - 3 * u - half, bh - u);
    else ctx.fillRect(x + u + half, y + u, u, bh - u);
    return w;
  }
  if (pad && FACE.has(name)) {
    // A round face button: an octagon one glyph high, the letter in milk.
    const tw = ctx.measureText(name).width, w = Math.max(h, Math.round(tw + 4 * u));
    if (!draw) return w;
    const c = Math.max(u, Math.floor(h / 4 / u) * u);
    ctx.fillStyle = ink;
    ctx.fillRect(x + c, y, w - 2 * c, h);
    ctx.fillRect(x, y + c, w, h - 2 * c);
    ctx.fillRect(x + u, y + u, w - 2 * u, h - 2 * u);
    ctx.fillStyle = lit ? gold : '#98d1ce';
    ctx.fillRect(x + c, y + u, w - 2 * c, h - 2 * u);
    ctx.fillRect(x + u, y + c, w - 2 * u, h - 2 * c);
    ctx.fillStyle = carbon;
    ctx.fillText(name, Math.round(x + (w - tw) / 2), ty);
    return w;
  }
  // A key cap (keyboard: square corners, a bright top edge, a dark front lip) or a pill (controller
  // shoulders and system buttons: clipped corners, no top edge).
  const arrowKey = !pad && ARROWS[name], label = arrowKey ? '' : name;
  const tw = arrowKey ? 5 * u : ctx.measureText(label).width, w = Math.round(tw + 6 * u);
  if (!draw) return w;
  ctx.fillStyle = ink;
  if (pad) { ctx.fillRect(x + u, y, w - 2 * u, h); ctx.fillRect(x, y + u, w, h - 2 * u); } else ctx.fillRect(x, y, w, h);
  ctx.fillStyle = lit ? '#b98a1e' : CAP_DARK;
  ctx.fillRect(x + u, y + u, w - 2 * u, h - 2 * u);
  ctx.fillStyle = lit ? gold : pad ? '#98d1ce' : paper;
  ctx.fillRect(x + u, y + u, w - 2 * u, h - 3 * u);
  if (!pad) { ctx.fillStyle = lit ? milk : '#fff1bf'; ctx.fillRect(x + u, y + u, w - 2 * u, u); }
  const fg = carbon;
  if (arrowKey) arrow(ctx, u, x + w / 2, y + (h - u) / 2, arrowKey, fg);
  else { ctx.fillStyle = fg; ctx.fillText(label, x + 3 * u, ty - (h>size ? Math.round(u/2) : 0)); }
  return w;
}

// A hint: "Enter: choose · Esc: back" drawn as glyphs and words. Segments split on " · ", keys on
// " / ". Returns the width (draw = false only measures).
export function hintLine(ctx, S, text, x, y, size, { pad = false, draw = true, color = UI.ink, h = size + 4 * gu(size) } = {}) {
  const u = gu(size), gap = Math.round(size * 0.3), sep = Math.round(size * 0.9), ty = y + Math.round((h - size) / 2);
  let cx = Math.round(x);
  const segs = text.split(' · ');
  segs.forEach((seg, si) => {
    const i = seg.indexOf(': ');
    const keys = i < 0 ? [] : seg.slice(0, i).split(' / '), what = i < 0 ? seg : seg.slice(i + 2);
    keys.forEach((k, ki) => {
      cx += glyph(ctx, S, k, cx, y, size, { pad, draw, h });
      if (ki < keys.length - 1) {
        if (draw) { ctx.fillStyle = UI.dim; ctx.fillText('/', cx + u, ty); }
        cx += ctx.measureText('/').width + 2 * u;
      }
    });
    if (keys.length) cx += gap;
    if (draw) shadowText(ctx, u, what, cx, ty, color);
    cx += ctx.measureText(what).width;
    if (si < segs.length - 1) {
      if (draw) { ctx.fillStyle = UI.dim; ctx.fillRect(cx + Math.round(sep / 2) - u, y + Math.round(h / 2) - u, 2 * u, 2 * u); }
      cx += sep;
    }
  });
  return cx - Math.round(x);
}

// A list of key names ("A / Left") as glyphs only. Returns the width.
export function glyphRow(ctx, S, names, x, y, size, opts = {}) {
  const u = gu(size), h = opts.h || size + 4 * u, ty = y + Math.round((h - size) / 2);
  let cx = Math.round(x);
  names.forEach((k, i) => {
    cx += glyph(ctx, S, k, cx, y, size, opts);
    if (i < names.length - 1) {
      if (opts.draw !== false) { ctx.fillStyle = UI.dim; ctx.fillText('/', cx + u, ty); }
      cx += ctx.measureText('/').width + 2 * u;
    }
  });
  return cx - Math.round(x);
}

// The footer hint at the bottom right of the view, on a slim plate. In a narrow column (col: { x, w,
// bottom }) the segments stack, one per line, right-aligned. Returns the plate's top.
export function footer(ctx, screen, text, size, pad, VIEW_W, VIEW_H, col = null) {
  const S = screen.scale, u = S, h = size + 4 * gu(size);
  const right = col ? col.x + col.w : Math.round(screen.offX + VIEW_W * S - 6 * u);
  const bottom = col ? col.bottom : Math.round(screen.offY + VIEW_H * S - 4 * u);
  const lines = col ? text.split(' · ') : [text];
  const ws = lines.map(l => hintLine(ctx, S, l, 0, 0, size, { pad, draw: false }));
  const lh = h + 3 * u, ph = lh * lines.length - 3 * u + 8 * u, pw = Math.max(...ws) + 10 * u;
  const top = bottom - ph;
  plate(ctx, S, right - pw, top, pw, ph, { lip: false });
  lines.forEach((l, i) => hintLine(ctx, S, l, right - 5 * u - ws[i], top + 4 * u + i * lh, size, { pad }));
  return top;
}
