import { VIEW_W, VIEW_H } from '../config.js';
import { makeCanvas } from '../core/art.js';
import { SETTINGS } from '../core/settings.js';
import { gold } from '../core/palette.js';

// The low-res view drawn to the window. 'fill' (default) fits the window with sharp scaling: the view
// is scaled up by a whole number with nearest-neighbour pixels, then smoothly down to the exact fit,
// so pixels stay crisp and evenly sized without black borders. 'pixel' keeps whole-pixel scaling.
export class Screen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = makeCanvas(VIEW_W, VIEW_H);
    this.g = this.view.getContext('2d');
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.up = null; // the whole-number upscale for 'fill'
    this.mode = null;
    this.dpr = 1; // the devicePixelRatio scale/offX/offY were computed for (set in resize)
    addEventListener('resize', () => this.resize());
    this.resize();
    this.watchDpr();
  }

  // B6-1: a devicePixelRatio change does not always fire a window resize event (moving
  // the window between mixed-DPI monitors, browser zoom, device emulation). Watch the
  // resolution media query for the current DPR and resize when it stops matching, the
  // way a resize event would; re-arm for the new DPR each time. sync() is the backstop.
  watchDpr() {
    if (typeof matchMedia !== 'function') return;
    let mq;
    try { mq = matchMedia(`(resolution: ${this.dpr}dppx)`); } catch { return; }
    const onChange = () => { this.watchDpr(); this.resize(); };
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange, { once: true });
    else if (typeof mq.addListener === 'function') mq.addListener(onChange);
  }

  // The view size can change at runtime (camera mode D). Rebuild the low-res canvas and the
  // scale when it does.
  sync() {
    // B6-1: also resize when the DPR changed without a resize event (see watchDpr), so
    // the canvas buffer, scale and offsets never stay sized for the old DPR.
    const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
    if (this.mode !== SETTINGS.scaling || this.dpr !== dpr) this.resize();
    if (this.view.width === VIEW_W && this.view.height === VIEW_H) return;
    this.view = makeCanvas(VIEW_W, VIEW_H);
    this.g = this.view.getContext('2d');
    this.resize();
  }

  resize() {
    const c = this.canvas;
    // Assigning canvas.width clears (and reallocates) it even at the same size, and resize
    // events fire in bursts while dragging: only touch the canvas when its size changes,
    // and reuse the upscale canvas while its size still matches (present() redraws it whole
    // every frame, so reuse cannot show stale pixels) (R2-5).
    const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
    this.dpr = dpr;
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    this.mode = SETTINGS.scaling;
    const L = screenLayout(c.width, c.height, this.mode);
    this.scale = L.scale;
    this.offX = L.offX;
    this.offY = L.offY;
    this.drawW = L.drawW;
    this.drawH = L.drawH;
    this.portrait = L.portrait;
    const k = Math.ceil(this.scale);
    if (this.scale === Math.floor(this.scale)) this.up = null;
    else if (!this.up || this.up.width !== VIEW_W * k || this.up.height !== VIEW_H * k) this.up = makeCanvas(VIEW_W * k, VIEW_H * k);
  }

  toWorld(clientX, clientY, cam) {
    // Convert with the DPR this layout was computed for, not the live one (B6-1):
    // scale/offX/offY are in device px of that DPR, so mixing in a newer live DPR
    // (before resize/sync has caught up) would aim at the wrong world point.
    const dpr = typeof this.dpr === 'number' ? this.dpr : 1;
    return {
      x: (clientX * dpr - this.offX) / this.scale + cam.x,
      y: (clientY * dpr - this.offY) / this.scale + cam.y,
    };
  }

  present() {
    const ctx = this.ctx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const w = this.drawW, h = this.drawH;
    if (this.up && this.up.width === VIEW_W * Math.ceil(this.scale)) {
      const ug = this.up.getContext('2d');
      ug.imageSmoothingEnabled = false;
      ug.drawImage(this.view, 0, 0, this.up.width, this.up.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.up, this.offX, this.offY, w, h);
    } else {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.view, this.offX, this.offY, w, h);
    }
    if (this.portrait) drawRotateHint(ctx, this);
  }
}

// The layout of the view in a canvas of cw x ch device px, as plain numbers (PLAY-3/4/7).
// - 'fill': the exact fit, snapped to a whole number when within 0.01 of one above 1.
// - 'pixel': whole-number scaling while the canvas holds the view at 1x; a smaller canvas
//   scales down to the exact fit instead of cropping the view (and the HUD with it).
// The drawn size is rounded to whole device px and never exceeds the canvas, so offsets are
// never negative (floating point once made 861 - 270*(861/270) a hair below 0, offY = -1).
// A portrait canvas (taller than 1.2x its width) puts the view in the upper part, leaving the
// space below for the rotate hint (see drawRotateHint), instead of centring it in black.
export function screenLayout(cw, ch, mode) {
  const fit = Math.min(cw / VIEW_W, ch / VIEW_H);
  const whole = Math.floor(fit);
  let scale;
  if (!(fit > 0)) scale = 1;
  else if (mode === 'pixel') scale = fit >= 1 ? whole : fit;
  else scale = fit < 1 || Math.abs(fit - whole) >= 0.01 ? fit : whole;
  const drawW = Math.min(cw, Math.round(VIEW_W * scale));
  const drawH = Math.min(ch, Math.round(VIEW_H * scale));
  const portrait = ch > cw * 1.2;
  const offX = Math.max(0, Math.floor((cw - drawW) / 2));
  const gapY = Math.max(0, ch - drawH);
  const offY = Math.floor(portrait ? gapY * 0.3 : gapY / 2);
  return { scale, offX, offY, drawW, drawH, portrait };
}

// Portrait phones: a clear "turn your device" hint in the free space under the view: a phone
// outline with a turning arrow, and one line of text, in the UI's gold and cream.
export function drawRotateHint(ctx, s) {
  const top = s.offY + s.drawH, room = s.canvas.height - top;
  const cw = s.canvas.width;
  const u = Math.max(2, Math.round(Math.min(cw, room) / 60)); // one hint "pixel" in device px
  if (room < u * 24) return;
  const cx = Math.round(cw / 2), cy = Math.round(top + room * 0.42);
  // Phone: 10x16 hint px, outlined, lying on its side next to an upright one.
  const box = (x, y, w, h) => {
    ctx.fillRect(x, y, w, u); ctx.fillRect(x, y + h - u, w, u);
    ctx.fillRect(x, y, u, h); ctx.fillRect(x + w - u, y, u, h);
  };
  ctx.fillStyle = '#acb9bd';
  box(cx - 15 * u, cy - 8 * u, 10 * u, 16 * u);
  ctx.fillStyle = gold;
  box(cx + 3 * u, cy - 5 * u, 16 * u, 10 * u);
  // Arrow from the upright phone to the turned one: a shaft and a three-step head.
  ctx.fillRect(cx - 4 * u, cy - u, 6 * u, u);
  ctx.fillRect(cx, cy - 3 * u, u, 5 * u);
  ctx.fillRect(cx + u, cy - 2 * u, u, 3 * u);
  const size = Math.max(12, Math.min(Math.round(cw / 18), 4 * u));
  ctx.font = `bold ${size}px ui-monospace, monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ecead2';
  const lines = ['Turn your device', 'sideways to play'];
  lines.forEach((t, i) => ctx.fillText(t, cx, cy + 11 * u + i * Math.round(size * 1.3)));
  ctx.textAlign = 'left';
}
