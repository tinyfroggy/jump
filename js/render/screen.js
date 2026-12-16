import { VIEW_W, VIEW_H } from '../config.js';
import { makeCanvas } from '../core/art.js';
import { SETTINGS } from '../core/settings.js';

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
    const fit = Math.min(c.width / VIEW_W, c.height / VIEW_H);
    const whole = Math.floor(fit);
    // 'pixel' keeps whole-pixel scaling (at least 1). 'fill' snaps to a whole number only
    // near one above 1; below 1 it scales down fractionally so a small window shows the
    // whole view instead of cropping it at scale 1.
    this.scale = this.mode === 'pixel'
      ? Math.max(1, whole)
      : (fit > 0 && (fit < 1 || whole < 1 || Math.abs(fit - whole) >= 0.01) ? fit : Math.max(1, whole));
    this.offX = Math.floor((c.width - VIEW_W * this.scale) / 2);
    this.offY = Math.floor((c.height - VIEW_H * this.scale) / 2);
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
    const w = VIEW_W * this.scale, h = VIEW_H * this.scale;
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
  }
}
