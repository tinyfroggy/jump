// Optional frame-rate counter (Settings > Video). Measures real frame intervals; display only.
import { FX } from '../core/fx.js';
import { fontSize, setFont } from './theme.js';
import { VIEW_H } from '../config.js';

const times = [];
export function drawFps(screen) {
  if (!FX.fps) { times.length = 0; return; }
  const t = performance.now();
  times.push(t);
  while (times.length > 2 && t - times[0] > 1000) times.shift();
  const fps = times.length > 1 ? Math.round((times.length - 1) * 1000 / (t - times[0])) : 0;
  const ctx = screen.ctx, size = fontSize(screen);
  setFont(ctx, size);
  const text = `${fps} FPS`, w = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  const y = screen.offY + VIEW_H * screen.scale - size - 8;
  ctx.fillRect(screen.offX + 2, y, w + 8, size + 6);
  ctx.fillStyle = '#e8dcc0';
  ctx.fillText(text, screen.offX + 6, y + 3);
}
