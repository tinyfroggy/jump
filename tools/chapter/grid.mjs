// Tiny grid builder used by tools/chapter/author-rooms.mjs to draw room maps with exact geometry.
export class Grid {
  constructor(w, h, fill = '.') {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array(w).fill(fill));
    this.box(0, 0, w - 1, h - 1, '#');
  }

  // Outline of a rectangle (inclusive corners).
  box(c0, r0, c1, r1, ch) {
    this.fill(c0, r0, c1, r0, ch).fill(c0, r1, c1, r1, ch);
    return this.fill(c0, r0, c0, r1, ch).fill(c1, r0, c1, r1, ch);
  }

  fill(c0, r0, c1, r1, ch) {
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
      for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) this.set(c, r, ch);
    }
    return this;
  }

  set(c, r, ch) {
    if (r < 0 || r >= this.h || c < 0 || c >= this.w) throw new Error(`set ${c},${r} outside ${this.w}x${this.h}`);
    this.g[r][c] = ch;
    return this;
  }

  // Writes a string left to right starting at (c, r).
  text(c, r, s) {
    [...s].forEach((ch, i) => { if (ch !== ' ') this.set(c + i, r, ch); });
    return this;
  }

  // Opens a door: `rows` (L/R) or `cols` (T/B) cleared on the given edge.
  door(side, a, b) {
    if (side === 'L') return this.fill(0, a, 0, b, '.');
    if (side === 'R') return this.fill(this.w - 1, a, this.w - 1, b, '.');
    if (side === 'T') return this.fill(a, 0, b, 0, '.');
    return this.fill(a, this.h - 1, b, this.h - 1, '.');
  }

  lines() {
    return this.g.map(r => r.join(''));
  }

  print() {
    const head = n => '    ' + Array.from({ length: this.w }, (_, c) => String(n(c))).join('');
    const out = [head(c => Math.floor(c / 10) % 10), head(c => c % 10)];
    this.lines().forEach((l, i) => out.push(`${String(i).padStart(3)} ${l}`));
    return out.join('\n');
  }
}
