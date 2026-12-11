import { FX } from '../core/fx.js';

export const COLORS = {
  accent: '#fff2a0',
  dim: '#8a7f94',
  border: '#3a3046',
  text: '#c8bca8',
  panel: 'rgba(13,10,18,0.6)',
  panelSolid: 'rgba(13,10,18,0.88)',
  active: 'rgba(255,242,160,0.18)',
  shade: 'rgba(5,3,8,0.6)',
  empty: '#e0463c',
  reload: '#f6cf75',
  dash: '#7fe8ff',
};

export function fontSize(screen) {
  return Math.max(11, Math.round(3.6 * screen.scale * FX.textScale));
}

export function setFont(ctx, size, weight = 'bold') {
  ctx.font = `${weight} ${size}px ui-monospace, monospace`;
  ctx.textBaseline = 'top';
}
