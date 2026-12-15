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
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  // The view size can change at runtime (camera mode D). Rebuild the low-res canvas and the
  // scale when it does.
  sync() {
    if (this.mode !== SETTINGS.scaling) this.resize();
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
    const w = Math.round(innerWidth * devicePixelRatio), h = Math.round(innerHeight * devicePixelRatio);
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
    return {
      x: (clientX * devicePixelRatio - this.offX) / this.scale + cam.x,
      y: (clientY * devicePixelRatio - this.offY) / this.scale + cam.y,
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
