// Montreux at night: Lac Léman, the Dents du Midi, Château de Chillon floodlit
// on its rock, the town climbing the hill, a lake steamer crossing.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth, stamp } from '../kit.js';

const COLS = 288, ROWS = 150, WY = 100; // WY: waterline row

const SKY_TOP = hex('#060a1c'), SKY_LOW = hex('#16264e'), HAZE = hex('#22386a');
const SNOW_LIT = hex('#e6edff'), SNOW_SHADE = hex('#6d84c6'), ROCK_LIT = hex('#5a668f'), ROCK_SHADE = hex('#27304f');
const FOREST = hex('#101b30'), FOREST_HI = hex('#1c2c48'), HILL = hex('#0a1120');
const MOON = hex('#f6ecc8'), MOON_MARE = hex('#c5b88f');
const WARM = hex('#ffcf7a'), WARM_DEEP = hex('#ff9d4d'), COOL = hex('#bcd4ff');
const STONE = hex('#f2bb68'), STONE_DARK = hex('#6e4526'), SLATE = hex('#3a3f63'), SLATE_HI = hex('#8089b8');
const WATER = hex('#050b1a');

// Summits of the far range: [column, height in rows, steepness].
const PEAKS = [[138, 30, 0.9], [152, 41, 1.2], [168, 50, 1.35], [183, 46, 1.5], [198, 58, 1.3], [213, 53, 1.55],
  [228, 62, 1.25], [245, 52, 1.25], [262, 43, 1.0], [284, 47, 0.85]];

const STEAMER = [
  '               r             ',
  '              KK             ',
  '              KK   |         ',
  '       wwwwwwwwwwwwwwww      ',
  '   wwwwYwYwYwYwYwYwYwYwww    ',
  ' hhhhhhhhhhhhhhhhhhhhhhhhhhh ',
  '  hhYhhhYhhhYhhhYhhhYhhhYhh  ',
  '   ddddddddddddddddddddddd   ',
];

export default function montreux() {
  const land = new Layer(COLS, ROWS);   // static: mountains, hills, castle
  const f = new Layer(COLS, ROWS);      // composed frame
  let lights = [], stars = [], built = false;

  const far = x => {
    let h = 13 + 7 * fbm(x * 0.021 + 3, 1.5, 3);
    for (const [c, top, steep] of PEAKS) h = Math.max(h, top - Math.abs(x - c) * steep);
    const rough = (1 - Math.abs(2 * fbm(x * 0.11, 8.8, 4) - 1)) * 5 - 2.5;
    return h + rough * smooth(14, 34, h) + (noise(x * 0.9, 2.2) - 0.5) * 1.6;
  };
  const mid = x => 9 + 15 * fbm(x * 0.018 + 40, 7.7, 4) * (0.55 + 0.45 * smooth(120, 20, x)) + (x > 150 ? -4 * smooth(150, 180, x) : 0);
  // Montreux's hillside, rising to the left.
  const town = x => Math.max(0, 46 * smooth(150, -10, x) ** 1.4 + 3 * fbm(x * 0.05 + 70, 3.3, 3) - 1.5);

  function build() {
    built = true;
    const farH = Float32Array.from({ length: COLS + 8 }, (_, i) => far(i - 4));
    for (let x = 0; x < COLS; x++) {
      const h0 = farH[x + 4], h1 = mid(x), h2 = town(x);
      const slope = farH[x + 7] - farH[x + 1];
      const lit = smooth(1.6, -1.6, slope);                     // moon is upper right
      const snowline = 25 + 6 * noise(x * 0.06, 4.4);
      for (let y = 0; y < WY; y++) {
        const a = WY - y;
        if (a <= h2) {
          // Hillside: dark, a little terraced texture.
          const tex = noise(x * 0.5, y * 0.9);
          land.set(x, y, mix(HILL, FOREST, tex * 0.6), 0.22 + 0.12 * tex);
        } else if (a <= h1) {
          // Wooded pre-Alps with a ragged spruce crest.
          const crest = h1 - a;
          const tex = fbm(x * 0.33, y * 0.6, 3);
          land.set(x, y, mix(FOREST, FOREST_HI, tex * (crest < 2 ? 1.5 : 0.8)), 0.3 + 0.22 * tex);
        } else if (a <= h0) {
          const depth = (h0 - a) / h0;
          // Gullies run down the fall line, leaning with the face.
          const lean = slope > 0 ? 1 : -1;
          const gully = 1 - Math.abs(2 * fbm((x + a * lean * 0.9) * 0.17, a * 0.07 + 3, 4) - 1);
          const grain = fbm(x * 0.5 + 9, a * 0.5, 3);
          const strata = noise(x * 0.07 + 2, a * 0.55);               // near-horizontal rock bands
          const face = clamp(lit * 0.78 + (gully - 0.5) * 0.95 + (grain - 0.5) * 0.4 + (strata - 0.5) * 0.3 - 0.04);
          const snow = smooth(-4, 4, a - snowline + (gully - 0.5) * 26 + (strata - 0.5) * 10) * (0.55 + 0.45 * smooth(0.25, 0.6, gully + lit * 0.4));
          const rock = mix(ROCK_SHADE, ROCK_LIT, face);
          const sn = mix(SNOW_SHADE, SNOW_LIT, face);
          let c = mix(rock, sn, snow);
          let l = 0.30 + 0.22 * face + snow * (0.14 + 0.34 * face);
          if (h0 - a < 1.2) { c = mix(c, SNOW_LIT, 0.55 * snow + 0.15); l += 0.14; } // crest catches the light
          const haze = smooth(16, 0, a - h1);
          land.set(x, y, mix(c, HAZE, haze * 0.75), l * (1 - haze * 0.45));
        }
      }
    }
    // Spruce tips along the wooded crest.
    for (let x = 2; x < COLS - 2; x++) {
      if (hash(x, 311) > 0.42) continue;
      const base = WY - Math.round(mid(x)), tall = 2 + Math.floor(hash(x, 5) * 3);
      if (WY - base <= town(x)) continue;
      for (let i = 0; i < tall; i++) land.set(x, base - 1 - i, FOREST, 0.3 + 0.05 * i);
      land.set(x - 1, base - 1, FOREST, 0.3); land.set(x + 1, base - 1, FOREST, 0.3);
    }
    castle();

    // Town lights: dense by the shore, thinning uphill. Quay lamps along the water.
    lights = [];
    for (let x = 0; x < 168; x++) {
      const h = town(x);
      for (let a = 1; a < h; a++) {
        const dens = 0.20 * Math.exp(-a / 15) + 0.02;
        if (hash(x * 7 + 1, a * 13 + 5) < dens) {
          const warm = hash(x, a) < 0.8;
          lights.push({ x, y: WY - a, c: warm ? (hash(a, x) < 0.3 ? WARM_DEEP : WARM) : COOL, p: hash(x, a + 9) * 6.28, s: 0.5 + hash(a, x + 3) * 2, b: 0.5 + 0.5 * hash(x + 2, a) });
        }
      }
      if (x % 6 === 2) lights.push({ x, y: WY - 1, c: WARM, p: x, s: 0.3, b: 1 });
    }
    // A few chalet lights on the far shore.
    for (let x = 232; x < COLS; x++) if (hash(x, 77) < 0.16) lights.push({ x, y: WY - 1 - Math.floor(hash(x, 3) * 4), c: WARM, p: x, s: 1.2, b: 0.7 });

    stars = [];
    for (let i = 0; i < 620; i++) {
      const x = Math.floor(hash(i, 1) * COLS), y = Math.floor(hash(i, 2) ** 1.3 * 78);
      if (land.l[y * COLS + x] > 0) continue;
      const m = hash(i, 4);
      stars.push({ x, y, p: hash(i, 3) * 6.28, s: 0.6 + hash(i, 6) * 2.4, m, c: m > 0.9 ? MOON : hash(i, 8) > 0.5 ? COOL : SNOW_LIT });
    }
  }

  // Château de Chillon, floodlit from below.
  function castle() {
    const BASE = WY - 3;
    // A block of masonry. `round` shades it like a cylinder (towers).
    const wall = (x0, top, w, round = false, dim = 0) => {
      for (let y = top; y < BASE; y++) for (let x = x0; x < x0 + w; x++) {
        const up = (BASE - y) / 40;                                         // floodlight falls off with height
        const u = w > 1 ? (x - x0) / (w - 1) : 0.5;
        const side = round ? (1 - Math.sin(u * Math.PI)) * 0.42 + (u > 0.5 ? 0.1 : 0) : 0;
        const course = (y % 3 === 0 ? 0.07 : 0) + (hash(x * 3, y * 5) < 0.10 ? 0.16 : 0); // courses and odd stones
        const tex = noise(x * 0.8, y * 0.8) * 0.18;
        const dark = clamp(up * 0.9 + side + course + tex + dim);
        land.set(x, y, mix(STONE, STONE_DARK, dark), 0.98 - dark * 0.42);
      }
    };
    const cone = (x0, top, w, tall) => {
      const cx = x0 + (w - 1) / 2;
      for (let i = 0; i < tall; i++) {
        const half = (w / 2 + 0.8) * (1 - i / tall);
        for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) land.set(x, top - 1 - i, x > cx + half * 0.25 ? SLATE_HI : SLATE, x > cx + half * 0.25 ? 0.72 : 0.58);
      }
      land.set(Math.round(cx), top - 1 - tall, SLATE_HI, 0.5);
    };
    const gable = (x0, top, w, tall) => {
      for (let i = 0; i < tall; i++) for (let x = x0 - 1 + i; x <= x0 + w - i; x++) land.set(x, top - 1 - i, i === tall - 1 || x === x0 + w - i ? SLATE_HI : SLATE, 0.62);
    };
    const lit = (x, y, n = 1) => { for (let i = 0; i < n; i++) land.set(x, y + i, hex('#fff0b8'), 1); };
    const slit = (x, y, n = 2) => { for (let i = 0; i < n; i++) land.set(x, y + i, hex('#3b2616'), 0.55); };

    // Rock the castle stands on.
    for (let x = 166; x <= 242; x++) {
      const edge = Math.min(x - 166, 242 - x);
      const top = WY - 1 - Math.round(Math.min(3, edge * 0.5) + 1.2 * noise(x * 0.3, 5));
      for (let y = top; y < WY; y++) land.set(x, y, mix(HILL, STONE_DARK, 0.3 + 0.3 * noise(x * 0.7, y)), 0.5);
    }
    // Back ranges first, so nearer masonry overlaps them.
    wall(184, 78, 14, false, 0.18); gable(184, 78, 14, 5);
    wall(212, 80, 13, false, 0.18); gable(212, 80, 13, 4);
    wall(200, 60, 9, false, 0.05);                    // the keep
    gable(200, 60, 9, 5);
    for (let y = 49; y < 55; y++) land.set(204, y, SLATE_HI, 0.45);
    land.set(205, 49, hex('#d23b33'), 0.8); land.set(206, 49, hex('#d23b33'), 0.8); land.set(205, 50, hex('#f2f2f2'), 0.8); land.set(206, 50, hex('#d23b33'), 0.8);
    wall(171, 84, 68);                                // curtain wall on the lake side
    for (let x = 172; x < 238; x += 2) land.set(x, 83, mix(STONE, STONE_DARK, 0.6), 0.8); // battlements
    // Lake-side towers: [x, top, width, roof height]
    for (const [x, top, w, rh] of [[168, 76, 8, 8], [180, 80, 6, 6], [194, 77, 7, 7], [211, 79, 6, 6], [222, 76, 8, 8], [234, 81, 7, 6]]) {
      wall(x, top, w, true); cone(x, top, w, rh);
    }
    // Arrow slits, shutters and lit rooms.
    for (const [x, y] of [[171, 80], [174, 86], [183, 84], [197, 81], [214, 83], [225, 80], [228, 87], [237, 85], [204, 64], [203, 71]]) slit(x, y);
    for (const [x, y, n] of [[172, 88, 2], [197, 86, 2], [226, 86, 2], [204, 68, 2], [206, 74, 1], [188, 80, 1], [192, 80, 1], [216, 82, 1], [220, 82, 1],
      [177, 90, 1], [186, 89, 2], [190, 89, 2], [201, 90, 1], [207, 89, 2], [218, 90, 2], [231, 90, 1]]) lit(x, y, n);
    // Floodlamps at the foot of the wall.
    for (const x of [176, 189, 203, 217, 230]) land.set(x, BASE, hex('#fff6d8'), 1);
    // Covered bridge to the shore.
    for (let x = 241; x < 254; x++) { land.set(x, WY - 4, SLATE, 0.6); land.set(x, WY - 3, STONE_DARK, 0.75); if (x % 3 === 0) land.set(x, WY - 2, STONE_DARK, 0.6); }
  }

  function frame(t, px) {
    if (!built) build();
    const n = COLS * ROWS;
    const mx = 226, my = 24, mr = 8.5;

    // ── Sky, then land over it ──
    for (let y = 0; y < WY; y++) {
      const v = y / WY;
      const base = mix(SKY_TOP, SKY_LOW, v ** 1.5);
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        if (land.l[k] > 0) { f.r[k] = land.r[k]; f.g[k] = land.g[k]; f.b[k] = land.b[k]; f.l[k] = land.l[k]; continue; }
        const d = Math.hypot(x - mx, y - my);
        let c, l;
        if (d < mr) {
          // The moon, with maria and a soft limb.
          const mare = smooth(0.50, 0.66, fbm((x - mx) * 0.21 + 4, (y - my) * 0.21 + 2, 3));
          c = mix(MOON, MOON_MARE, mare * 0.8);
          l = 1 - 0.25 * smooth(mr - 1.6, mr, d) - mare * 0.12;
        } else {
          const glow = Math.exp(-(d - mr) / 15);
          // Thin cloud, lit where it passes the moon.
          const cl = smooth(0.50, 0.74, fbm(x * 0.022 - t * 0.012, y * 0.085 + 3, 4)) * smooth(0, 10, y) * (1 - 0.6 * v);
          c = mix(base, HAZE, glow * 0.9);
          c = mix(c, mix(hex('#3d4f80'), MOON, glow * 0.7), cl * 0.8);
          l = 0.13 + 0.05 * v + glow * 0.34 + cl * 0.30;
        }
        f.r[k] = c[0]; f.g[k] = c[1]; f.b[k] = c[2]; f.l[k] = l;
      }
    }

    for (const s of stars) {
      const k = s.y * COLS + s.x;
      if (f.l[k] > 0.3) continue; // behind cloud or moon glow
      const tw = 0.6 + 0.4 * Math.sin(t * s.s + s.p);
      f.r[k] = s.c[0]; f.g[k] = s.c[1]; f.b[k] = s.c[2]; f.l[k] = (0.16 + 0.75 * s.m ** 3) * tw;
    }

    for (const li of lights) {
      const k = li.y * COLS + li.x;
      const tw = 0.82 + 0.18 * Math.sin(t * li.s + li.p);
      f.r[k] = li.c[0]; f.g[k] = li.c[1]; f.b[k] = li.c[2]; f.l[k] = li.b * tw;
    }

    // Steamer, right to left, with lit saloon windows.
    const span = COLS + 70, bx = Math.round(COLS + 20 - ((t * 1.1 + span * 0.52) % span));
    const flick = 0.9 + 0.1 * Math.sin(t * 5);
    stamp(f, bx, WY - STEAMER.length, STEAMER, {
      w: [hex('#dfe6f5'), 0.85], h: [hex('#f2f4fb'), 0.95], d: [hex('#7a1f24'), 0.8], K: [hex('#c9392c'), 0.85],
      Y: [WARM, flick], r: [hex('#7b879f'), 0.4], '|': [hex('#aab4cc'), 0.5],
    });

    // ── Water: a rippling mirror ──
    for (let y = WY; y < ROWS; y++) {
      const dy = y - WY, d = dy / (ROWS - WY);
      const sy = WY - 1 - Math.floor(dy * 1.55);
      const band = 0.55 + 0.45 * Math.sin(y * 2.2 + t * 1.6 + Math.sin(y * 0.37 + t * 0.4) * 2);
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        const rip = Math.sin(y * 1.7 + t * 1.4 + x * 0.09) * (0.4 + d * 3.4) + Math.sin(y * 0.6 - t * 0.9 + x * 0.045) * d * 2.4;
        const sx = Math.round(x + rip);
        let r = WATER[0], g = WATER[1], b = WATER[2], l = 0.1;
        if (sy >= 0 && sx >= 0 && sx < COLS) {
          const m = sy * COLS + sx, keep = 0.62 - 0.32 * d;
          r = WATER[0] + (f.r[m] - WATER[0]) * keep; g = WATER[1] + (f.g[m] - WATER[1]) * keep; b = WATER[2] + (f.b[m] - WATER[2]) * keep;
          l = f.l[m] * (0.5 + 0.5 * band) * (0.92 - 0.35 * d);
        }
        // Moonlight breaking on the swell.
        const path = Math.exp(-(((x - mx) / (4 + d * 30)) ** 2));
        const glit = path * smooth(0.52, 0.78, noise(x * 0.45 + t * 0.5, y * 1.9 - t * 1.8));
        if (glit > 0.05) { r += (MOON[0] - r) * glit; g += (MOON[1] - g) * glit; b += (MOON[2] - b) * glit; l = Math.max(l, glit * 0.95); }
        f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = Math.max(0.07, l);
      }
    }
    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 18, ground: '#03050d', still: 7, frame };
}
