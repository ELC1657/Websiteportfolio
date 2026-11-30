// Small deterministic noise toolkit shared by the scenes.

export function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * sx + (c + (d - c) * sx - (a + (b - a) * sx)) * sy;
}

export function fbm(x, y, octaves = 4) {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * amp;
    total += amp;
    x = x * 2 + 17.3; y = y * 2 + 9.1; amp *= 0.5;
  }
  return sum / total;
}

// Seeded PRNG (mulberry32) for scenes that need a repeatable stream.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 4x4 ordered dither, centred on zero.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.47);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Brightness ramp, darkest to brightest.
export const RAMP = ' .:-=+*#%@';
export function rampChar(level, x, y) {
  // Static white-noise dither: grainier than ordered dither, but no stripes.
  const i = Math.round(clamp(level) * (RAMP.length - 1) + (hash(x * 3 + 1, y * 7 + 2) - 0.5) * 0.9);
  return RAMP.charCodeAt(i < 0 ? 0 : i >= RAMP.length ? RAMP.length - 1 : i);
}
