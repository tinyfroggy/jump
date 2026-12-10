import { VIEW_W, VIEW_H } from '../config.js';
import { makeCanvas } from '../core/art.js';

export class Screen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = makeCanvas(VIEW_W, VIEW_H);
    this.g = this.view.getContext('2d');
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  // The view size can change at runtime (camera mode D). Rebuild the low-res canvas and the
  // integer scale when it does.
  sync() {
    if (this.view.width === VIEW_W && this.view.height === VIEW_H) return;
    this.view = makeCanvas(VIEW_W, VIEW_H);
    this.g = this.view.getContext('2d');
    this.resize();
  }

  resize() {
    const c = this.canvas;
    c.width = innerWidth * devicePixelRatio;
    c.height = innerHeight * devicePixelRatio;
    this.scale = Math.max(1, Math.floor(Math.min(c.width / VIEW_W, c.height / VIEW_H)));
    this.offX = Math.floor((c.width - VIEW_W * this.scale) / 2);
    this.offY = Math.floor((c.height - VIEW_H * this.scale) / 2);
  }

  toWorld(clientX, clientY, cam) {
    return {
      x: (clientX * devicePixelRatio - this.offX) / this.scale + cam.x,
      y: (clientY * devicePixelRatio - this.offY) / this.scale + cam.y,
    };
  }

  present() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.view, this.offX, this.offY, VIEW_W * this.scale, VIEW_H * this.scale);
  }
}
