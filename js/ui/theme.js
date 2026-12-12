// Shared UI colours and type (MV-04). Text is the system monospace, bold, at a whole-pixel size
// that never drops below 11 px; the colours are the world's: cream type, cool grey for secondary
// text, gold for what can be chosen, fire for danger, ice for the player's own side, on the
// nearly black core of the Works' masonry.
import { FX } from '../core/fx.js';

export const COLORS = {
  accent: '#ffca42',   // gold: titles, selection, interactables
  dim: '#8d99a0',      // secondary text (cool iron grey)
  border: '#536479',   // light rim metal
  text: '#ecead2',     // cream type (the Intake's lip colour)
  panel: 'rgba(23,25,49,0.62)',
  panelSolid: 'rgba(23,25,49,0.92)',
  active: 'rgba(255,202,66,0.16)',
  shade: 'rgba(12,13,26,0.62)',
  empty: '#ff4c26',    // fire: out of something, danger
  reload: '#ffca42',
  dash: '#88fffa',     // ice: the player's own abilities
};

export function fontSize(screen) {
  return Math.max(11, Math.round(3.6 * screen.scale * FX.textScale));
}

export function setFont(ctx, size, weight = 'bold') {
  ctx.font = `${weight} ${size}px ui-monospace, monospace`;
  ctx.textBaseline = 'top';
}
