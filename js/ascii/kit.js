// Small painting toolkit for scenes: colours, a float layer, sprites.

export { hash, noise, fbm, rng, bayer, clamp, smooth } from './noise.js';

export const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

// Float RGB + level per cell. `l` > 0 marks a cell as painted.
export class Layer {
  constructor(cols, rows) {
    this.cols = cols; this.rows = rows;
    const n = cols * rows;
    this.r = new Float32Array(n); this.g = new Float32Array(n); this.b = new Float32Array(n); this.l = new Float32Array(n);
  }
  clear() { this.r.fill(0); this.g.fill(0); this.b.fill(0); this.l.fill(0); }
  set(x, y, c, l = 1) {
    x |= 0; y |= 0;
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return;
    const k = y * this.cols + x;
    this.r[k] = c[0]; this.g[k] = c[1]; this.b[k] = c[2]; this.l[k] = l;
  }
  // Add light on top of whatever is there.
  add(x, y, c, amt) {
    x |= 0; y |= 0;
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return;
    const k = y * this.cols + x;
    this.r[k] += c[0] * amt; this.g[k] += c[1] * amt; this.b[k] += c[2] * amt;
  }
  rect(x0, y0, w, h, c, l = 1) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.set(x, y, c, l); }
  copyFrom(src) { this.r.set(src.r); this.g.set(src.g); this.b.set(src.b); this.l.set(src.l); }
  // Write into the engine's byte buffer.
  flush(px) {
    const c = px.c, n = this.l.length;
    for (let k = 0, j = 0; k < n; k++, j += 4) {
      c[j] = this.r[k]; c[j + 1] = this.g[k]; c[j + 2] = this.b[k]; c[j + 3] = this.l[k] * 255;
    }
  }
}

// Stamp a sprite given as rows of characters; `pal` maps a character to [colour, level].
export function stamp(layer, x0, y0, rows, pal) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const p = pal[row[x]];
      if (p) layer.set(x0 + x, y0 + y, p[0], p[1] ?? 1);
    }
  }
}
