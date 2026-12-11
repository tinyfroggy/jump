// Menu chrome (M4): the forged-iron 9-slice frame, the ember cursor, dividers, zone emblems and
// the JUMP logo, drawn on the full-resolution canvas at the screen's integer scale so pixels stay
// square. Falls back to plain rectangles when the UI sprites are not loaded.
import { uiArt } from '../env/kit.js';
import { COLORS } from './theme.js';
import { FX } from '../core/fx.js';

export const UI = {
  ink: '#e8dcc0',      // primary text (warm parchment)
  dim: '#9a8c7c',      // secondary text
  gold: '#f0c060',     // selection / titles
  ember: '#f08a30',    // accents
  danger: '#e0463c',
  panel: '#0e0a0e',
  sel: 'rgba(240,160,64,0.16)',
};

export function frame(ctx, S, x, y, w, h, { fill = true } = {}) {
  const f = uiArt('ui_frame');
  if (fill) {
    ctx.fillStyle = FX.contrast ? '#000000' : UI.panel;
    ctx.fillRect(x + 2 * S, y + 2 * S, w - 4 * S, h - 4 * S);
  }
  if (!f) {
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = Math.max(1, S / 2);
    ctx.strokeRect(x, y, w, h);
    return;
  }
  const img = f[0], c = 8, m = img.width - 2 * c, cs = c * S;
  ctx.imageSmoothingEnabled = false;
  // Corners.
  ctx.drawImage(img, 0, 0, c, c, x, y, cs, cs);
  ctx.drawImage(img, img.width - c, 0, c, c, x + w - cs, y, cs, cs);
  ctx.drawImage(img, 0, img.height - c, c, c, x, y + h - cs, cs, cs);
  ctx.drawImage(img, img.width - c, img.height - c, c, c, x + w - cs, y + h - cs, cs, cs);
  // Edges (stretched along their length; the edge art is uniform along it).
  ctx.drawImage(img, c, 0, m, c, x + cs, y, w - 2 * cs, cs);
  ctx.drawImage(img, c, img.height - c, m, c, x + cs, y + h - cs, w - 2 * cs, cs);
  ctx.drawImage(img, 0, c, c, m, x, y + cs, cs, h - 2 * cs);
  ctx.drawImage(img, img.width - c, c, c, m, x + w - cs, y + cs, cs, h - 2 * cs);
}

export function cursor(ctx, S, x, y, t = 0) {
  const f = uiArt('ui_cursor');
  if (!f) {
    ctx.fillStyle = UI.gold;
    ctx.fillText('›', x, y);
    return;
  }
  const img = f[Math.floor(t * 3) % f.length];
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, img.width * S, img.height * S);
}

export function divider(ctx, S, cx, y) {
  const f = uiArt('ui_divider');
  if (!f) return;
  const img = f[0];
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.round(cx - img.width * S / 2), y, img.width * S, img.height * S);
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

// Text with a 1-px (scaled) dark drop shadow, for legibility over busy backgrounds.
export function shadowText(ctx, S, text, x, y, color = UI.ink) {
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillText(text, x + Math.max(1, Math.round(S / 2)), y + Math.max(1, Math.round(S / 2)));
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
