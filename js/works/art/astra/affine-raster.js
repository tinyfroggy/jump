// A tiny software raster for drawings that rotate: a 2D-context stand-in that records what a
// drawing covers under full affine transforms (translate, rotate, scale), in plain JS.
//
// The game draws some bosses live with g.rotate() (the Vesper Regent's folding fans). The art
// tools' pixel canvas (tools/works/art/pixel-canvas.mjs) and the hurtbox fit only know integer
// transforms, so a sheet that must show such a pose bakes it here instead: every fillRect and
// drawImage is rasterised the way a nearest-neighbour canvas does it, by mapping each target
// pixel centre back into the source and testing the rect or reading the source texel. Later
// draws paint over earlier ones (no blending): the result is the pose's silhouette with the
// colour of the topmost draw on each pixel.
//
// Only what a hard-pixel body drawing calls is supported: save/restore, translate/rotate/scale,
// fillStyle, globalAlpha (ignored: a faded pixel is still there), fillRect and drawImage(img, x, y).
// Plain JS, no DOM beyond reading a source canvas's pixels.

const texels = new WeakMap();
function pixelsOf(cv) {
  let px = texels.get(cv);
  if (!px) {
    const w = cv.width, h = cv.height;
    px = cv.data && cv.data.length === w * h * 4 ? cv.data : null;
    if (!px) {
      // A stub canvas (the headless test harness) has no pixels to read: it draws nothing.
      const ctx = cv.getContext && cv.getContext('2d');
      const im = ctx && typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, w, h) : null;
      px = im && im.data && im.data.length === w * h * 4 ? im.data : new Uint8ClampedArray(w * h * 4);
    }
    texels.set(cv, px);
  }
  return px;
}

function rgba(c) {
  if (typeof c !== 'string') return 0xff000000;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return 0xff000000;
  const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1];
  const n = parseInt(h, 16);
  return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255)) >>> 0; // ABGR, little-endian RGBA bytes
}

// A W x H target. `color` holds one RGBA word per pixel (0 = empty).
export function affineTarget(W, H) {
  const color = new Uint32Array(W * H);
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let fill = 0xff000000;
  // Paint every target pixel whose centre maps inside the local box [x0, x1) x [y0, y1): with the
  // fill colour (`pick` null) or with the image `pick` ({ w, px }) drawn at (x0, y0), skipping its
  // transparent texels.
  function paint(x0, y0, x1, y1, pick) {
    const [a, b, c, d, e, f] = m;
    const det = a * d - b * c;
    if (!det) return;
    const ax0 = a * x0, ax1 = a * x1, cy0 = c * y0, cy1 = c * y1;
    const bx0 = b * x0, bx1 = b * x1, dy0 = d * y0, dy1 = d * y1;
    const minX = Math.max(0, Math.floor(Math.min(ax0, ax1) + Math.min(cy0, cy1) + e));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(ax0, ax1) + Math.max(cy0, cy1) + e));
    const minY = Math.max(0, Math.floor(Math.min(bx0, bx1) + Math.min(dy0, dy1) + f));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(bx0, bx1) + Math.max(dy0, dy1) + f));
    const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
    for (let py = minY; py <= maxY; py++) {
      const Y = py + 0.5 - f;
      for (let px = minX; px <= maxX; px++) {
        const X = px + 0.5 - e;
        const u = ia * X + ic * Y, v = ib * X + id * Y;
        if (u < x0 || u >= x1 || v < y0 || v >= y1) continue;
        if (pick === null) { color[py * W + px] = fill; continue; }
        // An image: read the source texel under (u, v).
        const i = ((Math.floor(v - y0) * pick.w) + Math.floor(u - x0)) * 4, src = pick.px;
        if (src[i + 3]) color[py * W + px] = (0xff000000 | (src[i + 2] << 16) | (src[i + 1] << 8) | src[i]) >>> 0;
      }
    }
  }
  const g = {
    W, H, color,
    globalAlpha: 1,
    set fillStyle(c) { fill = rgba(c); },
    get fillStyle() { return fill; },
    save() { stack.push(m.slice()); },
    restore() { if (stack.length) m = stack.pop(); },
    translate(x, y) { const [a, b, c, d, e, f] = m; m = [a, b, c, d, e + a * x + c * y, f + b * x + d * y]; },
    scale(sx, sy) { const [a, b, c, d, e, f] = m; m = [a * sx, b * sx, c * sy, d * sy, e, f]; },
    rotate(r) {
      const cs = Math.cos(r), sn = Math.sin(r), [a, b, c, d, e, f] = m;
      m = [a * cs + c * sn, b * cs + d * sn, c * cs - a * sn, d * cs - b * sn, e, f];
    },
    fillRect(x, y, w, h) {
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      if (!(w > 0 && h > 0)) return;
      paint(x, y, x + w, y + h, null);
    },
    drawImage(img, x, y) {
      const w = img.width, h = img.height;
      if (!w || !h) return;
      paint(x, y, x + w, y + h, { w, px: pixelsOf(img) });
    },
  };
  return g;
}

// Grow a target's silhouette by one pixel (8-neighbour) in colour `c` (a '#rrggbb' string). A
// browser canvas rasterises a rotated drawImage with its own pixel-centre rounding, so a shape
// measured here may land one pixel off there; the grown ring absorbs that.
export function grow(t, c) {
  const { W, H, color } = t, src = color.slice(), word = rgba(c);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (src[y * W + x]) continue;
    let near = false;
    for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1) && !near; v++)
      for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) if (src[v * W + u]) { near = true; break; }
    if (near) color[y * W + x] = word;
  }
  return t;
}

// Copy a target's pixels into a new canvas (document.createElement: the game's canvas in the
// browser, the pixel canvas in Node).
export function targetCanvas(t) {
  const cv = document.createElement('canvas');
  cv.width = t.W;
  cv.height = t.H;
  const ctx = cv.getContext('2d');
  const im = ctx && typeof ctx.createImageData === 'function' ? ctx.createImageData(t.W, t.H) : null;
  if (!im || !im.data) return cv; // a stub canvas (the headless test harness)
  new Uint32Array(im.data.buffer, im.data.byteOffset, t.W * t.H).set(t.color);
  ctx.putImageData(im, 0, 0);
  return cv;
}
