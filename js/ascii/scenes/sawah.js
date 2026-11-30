// Sawah: flooded rice terraces on Lombok at dawn. Mount Rinjani stands in the
// haze, the paddies mirror the sky, mist lies in the valley, egrets cross.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth, stamp } from '../kit.js';

const COLS = 200, ROWS = 112;
const HZ = 47;                 // horizon row
const N = 7;                   // terrace count scale
const SUNX = 47, SUNY = 38, SUNR = 4.6;

// Cell kinds, used for mist depth, reflections and shimmer.
const SKY = 0, FAR = 1, RIDGE = 2, NEAR = 3, WATER = 4, EARTH = 5, THING = 6, SHOOT = 7, CHANNEL = 8;

// Sky from horizon (0) to zenith (1).
const SKY_STOPS = [[0, hex('#ffe3a3')], [0.10, hex('#ffbf85')], [0.24, hex('#f48d8a')], [0.42, hex('#b9659a')],
  [0.62, hex('#6a4590')], [0.82, hex('#35296a')], [1, hex('#1a1746')]];
const ramp = (stops, e) => {
  if (e <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (e <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (e - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops[stops.length - 1][1];
};

const SUN = hex('#fff7d6'), GLOW = hex('#ffe9a8'), GLOW_ROSE = hex('#ffb07c');
const CLOUD_LIT = hex('#ffc98f'), CLOUD_ROSE = hex('#f08d96'), CLOUD_SHADE = hex('#7c5c9c');
const MIST_WARM = hex('#ffd9b4'), MIST_COOL = hex('#c3a6cf');
const VOLC_SHADE = hex('#34357a'), VOLC_DEEP = hex('#262660'), VOLC_LIT = hex('#e596a0'), VOLC_MID = hex('#6a5aa2'), VOLC_HAZE = hex('#c995ac');
const R1_A = hex('#463c7c'), R1_B = hex('#6b548f'), R1_RIM = hex('#d79a9c');
const R2_A = hex('#0f2a2b'), R2_B = hex('#2a6146'), R2_RIM = hex('#9db45a');
const EARTH_D = hex('#24130e'), EARTH_L = hex('#5b3320'), EARTH_WET = hex('#3a1f19');
const GRASS_D = hex('#2f6a2c'), GRASS_L = hex('#a9d657'), GRASS_GOLD = hex('#dfe07a');
const SHOOT_A = hex('#8fe36a'), SHOOT_B = hex('#3fae52'), SHOOT_C = hex('#c9ef7a');
const TERR_HAZE = hex('#c191ab');
const GLINT = hex('#fff6dc'), CHAN = hex('#cfeaf7'), CHAN_D = hex('#7fb4d6');
const TRUNK_D = hex('#3b2a22'), TRUNK_L = hex('#b98a5a');
const FROND_D = hex('#17402a'), FROND_M = hex('#3f8a3c'), FROND_L = hex('#b5dc5c');
const BAN_D = hex('#1f5a30'), BAN_M = hex('#4fae48'), BAN_L = hex('#c4ea6a');
const WHITE = hex('#ffffff'), EGRET_SH = hex('#d9d3ea');

const HUT = [
  '          RRRRRR         ',
  '         rRRRRRRt        ',
  '        rrrRRRRttt       ',
  '      rrrrrrRRttttt      ',
  '     rrrrrrrrRtttttt     ',
  '   rrrrrrrrrrrtttttttt   ',
  '  rrrrrrrrrrrrttttttttt  ',
  ' rrrrrrrrrrrrrtttttttttt ',
  'eeeeeeeeeeeeeeeeeeeeeeeee',
  '    p  ...:.....:...q    ',
  '    p  ...:.....:...q    ',
  '    p  ...:.....:...q    ',
  '   bbbbbbbbbbbbbbbbbbb   ',
  '   ddddddddddddddddddd   ',
  '    p    :       :  q    ',
  '    p    :       :  q    ',
];

const FARMER_A = [
  '     k K ',
  '  h   k  ',
  ' hhh  k  ',
  'hhhhhk   ',
  '  s aa   ',
  ' bbb     ',
  ' bbb     ',
  ' l l     ',
  ' l l     ',
];
const FARMER_B = [
  '         ',
  '   h     ',
  '  hhh    ',
  ' hhhhh   ',
  '   s     ',
  ' bbbaa   ',
  ' bbb  k  ',
  ' l l   k ',
  ' l l   KK',
];

const EGRET = [
  ['w     w ', ' ww ww  ', '  wwWWy '],
  ['        ', 'wwwwwW  ', '   wwWWy'],
  ['  wwWWy ', ' ww ww  ', 'w     w '],
  ['        ', 'wwwwwW  ', '   wwWWy'],
];

export default function sawah() {
  const land = new Layer(COLS, ROWS);   // static picture
  const f = new Layer(COLS, ROWS);      // composed frame
  const kind = new Uint8Array(COLS * ROWS);
  const dyn = new Uint8Array(COLS * ROWS);      // cells covered by moving things this frame
  const sunD = new Float32Array(COLS * ROWS);   // distance to the sun's centre
  const rowsFar = new Uint8Array(COLS * ROWS);  // water: rows from the paddy's far edge
  let skyCells, waterCells, chanCells, stars = [], palms = [], contours = {}, built = false;

  // ── Terrain profiles ──
  const volcano = x => {
    const d = x - 127;
    const flank = 37 * Math.exp(-Math.pow(Math.abs(d) / (d < 0 ? 43 : 50), 1.22));
    // Crater rim: the summit tooth on the left, a notch, a lower tooth on the right.
    const cap = 30.5 + 3.6 * Math.max(0, 1 - Math.abs(d + 8) / 4.5) + 2.0 * Math.max(0, 1 - Math.abs(d - 9) / 3.5)
      - 1.6 * Math.max(0, 1 - Math.abs(d - 1) / 5) + (noise(x * 0.85, 3.3) - 0.5) * 1.7;
    let h = Math.min(flank, cap);
    h += (noise(x * 0.33, 7.1) - 0.5) * 1.5 * smooth(30, 12, h);
    // A lower shoulder to the right and a distant range to the left.
    const d2 = x - 186;
    h = Math.max(h, 17 * Math.exp(-Math.pow(Math.abs(d2) / 30, 1.4)) + (noise(x * 0.5, 9) - 0.5) * 1.6);
    h = Math.max(h, 5 + 7 * fbm(x * 0.03 + 11, 4.2, 3) * smooth(110, 20, x));
    return h;
  };
  const ridge1 = x => 3.2 + 9 * fbm(x * 0.021 + 3.7, 2.2, 3) * (0.55 + 0.45 * smooth(60, 150, x)) + (noise(x * 0.6, 12) - 0.5) * 1.2
    - 3 * Math.exp(-(((x - SUNX) / 14) ** 2));
  const terrTop = x => 52.5 + 2.4 * Math.sin(x * 0.031 + 1) + 2.4 * (fbm(x * 0.04, 3.1, 2) - 0.5);
  const ridge2 = x => 2.2 + 8.5 * fbm(x * 0.027 + 20, 5.1, 3) * (0.5 + 0.5 * smooth(120, 0, x) + 0.45 * smooth(150, 200, x)) + (noise(x * 0.8, 15) - 0.5) * 1.6;
  const warp = x => 1.05 * Math.sin(x * 0.024 + 0.5) + 0.3 * Math.sin(x * 0.067 + 2) + 1.5 * (fbm(x * 0.021 + 9, 1.7, 3) - 0.5) - 0.3;
  // Terrace coordinate: integer steps are terrace edges, bands widen towards the viewer.
  const sAt = (x, y) => {
    const y0 = terrTop(x), v = (y - y0) / (ROWS - y0);
    if (v <= 0) return -9;
    return N * Math.pow(v, 0.72) + warp(x) + ((x - 100) / 100) * 0.9 * v;
  };
  const contour = sT => {
    if (contours[sT]) return contours[sT];
    const a = new Float32Array(COLS);
    for (let x = 0; x < COLS; x++) { let y = 50; while (y < ROWS + 6 && sAt(x, y) < sT) y++; a[x] = y; }
    return (contours[sT] = a);
  };
  const sunPath = x => Math.exp(-(((x - SUNX) / 28) ** 2));
  const chanX = y => 157 + 15 * ((y - 52) / 60) + 2.6 * Math.sin(y * 0.2 + 0.6);

  const setK = (x, y, c, l, kd) => {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
    land.set(x, y, c, l); kind[(y | 0) * COLS + (x | 0)] = kd;
  };

  function build() {
    built = true;

    // Sky base.
    for (let y = 0; y < 62; y++) for (let x = 0; x < COLS; x++) {
      const k = y * COLS + x;
      const warm = Math.exp(-(((x - SUNX) / 75) ** 2));
      const e = clamp(Math.pow(Math.max(0, 1 - y / HZ), 1.3) * (1 - 0.2 * warm) + (noise(x * 0.03, y * 0.09) - 0.5) * 0.04);
      const c = ramp(SKY_STOPS, e);
      land.set(x, y, c, 0.40 + 0.42 * (1 - e) ** 1.4);
      kind[k] = SKY;
      sunD[k] = Math.hypot(x - SUNX, (y - SUNY) * 1.05);
    }

    // Rinjani and the far range.
    const vh = Float32Array.from({ length: COLS + 8 }, (_, i) => volcano(i - 4));
    for (let x = 0; x < COLS; x++) {
      const h = vh[x + 4], slope = vh[x + 7] - vh[x + 1];
      const lit = 0.7 * smooth(150, 100, x) + 0.3 * smooth(-1.2, 2.2, slope);                    // the sun is low on the left
      for (let y = Math.max(0, Math.floor(HZ - h)); y < 60; y++) {
        const a = HZ - y;
        if (a > h) continue;
        // Ravines radiate from the crater.
        const ang = Math.atan2(40 - a, x - 127);
        const rav = 1 - Math.abs(2 * fbm(ang * 30 + 3, a * 0.03 + 1, 3) - 1);
        const grain = fbm(x * 0.45 + 2, a * 0.5, 2);
        const face = clamp(lit * 0.5 + 0.22 + (rav - 0.5) * 0.75 * smooth(0, 10, h - a + 3) + (grain - 0.5) * 0.3);
        let c = face < 0.5 ? mix(VOLC_DEEP, VOLC_MID, face * 2) : mix(VOLC_MID, VOLC_LIT, (face - 0.5) * 2);
        c = mix(VOLC_SHADE, c, 0.85);
        let l = 0.6 + 0.3 * face;
        if (h - a < 1.3) { c = mix(c, VOLC_LIT, 0.35 + 0.3 * lit); l += 0.1; }   // crest catches first light
        const haze = smooth(22, 1, a) ** 1.4;
        c = mix(c, mix(VOLC_HAZE, MIST_WARM, 0.5 * sunPath(x)), haze * 0.72);
        setK(x, y, c, l * (1 - haze * 0.12), FAR);
      }
    }

    // First ridge: violet, hazy, back-lit along its crest.
    for (let x = 0; x < COLS; x++) {
      const h = ridge1(x), top = 49 - h;
      for (let y = Math.max(0, Math.ceil(top)); y < 62; y++) {
        const crest = y - top;
        const tex = fbm(x * 0.35 + 4, y * 0.6, 3);
        let c = mix(R1_A, R1_B, tex);
        if (crest < 1.4) c = mix(c, mix(R1_RIM, GLOW, sunPath(x) * 0.8), 0.35 + 0.5 * sunPath(x));
        c = mix(c, VOLC_HAZE, smooth(1, 9, crest) * 0.45);
        setK(x, y, c, 0.5 + 0.2 * tex, RIDGE);
      }
    }

    // Second ridge (forest) and the terraces.
    for (let x = 0; x < COLS; x++) {
      const y0 = terrTop(x), h2 = ridge2(x), top = y0 - h2;
      for (let y = Math.max(0, Math.ceil(top)); y < ROWS; y++) {
        const s = sAt(x, y);
        if (s < 0) {
          // Forest canopy, then a grassy foot above the first paddy.
          const crest = y - top;
          const tex = fbm(x * 0.42 + 1, y * 0.75, 3);
          const crown = smooth(0.45, 0.8, noise(x * 0.9 + 0.5 * y, y * 1.1));
          let c = mix(R2_A, R2_B, tex * 0.7 + crown * 0.4);
          if (crest < 1.5) c = mix(c, mix(R2_RIM, GLOW, 0.6 * sunPath(x)), 0.3 + 0.4 * sunPath(x));
          if (y > y0) c = mix(c, GRASS_D, 0.55);
          setK(x, y, c, 0.5 + 0.22 * tex + 0.1 * crown, NEAR);
          continue;
        }
        const v = (y - y0) / (ROWS - y0);
        const ds = Math.max(0.02, sAt(x, y + 1) - s), th = 1 / ds;      // band thickness in rows
        const idx = Math.floor(s), fs = s - idx;
        const rb = (1 - fs) * th, rf = fs * th;
        const riserH = clamp(th * 0.2, 1, 2.4), bundH = th > 4.2 ? 1 : 0;
        const haze = (1 - smooth(0, 0.33, v)) * 0.5;
        // Cross bunds, converging with distance.
        const persp = 0.3 + 0.7 * Math.pow(v, 0.62);
        const q = ((x - 100) / persp + hash(idx, 5) * 90 + 800) / 84;
        const seg = Math.floor(q), qd = (q - seg) * 84 * persp;
        const stage = hash(idx * 7 + seg * 13, 91);
        let c, l, kd;
        if (rb < riserH) {
          // Earth face of the step.
          const tex = noise(x * 0.7, y * 0.9 + idx * 3);
          c = mix(EARTH_D, EARTH_L, tex * 0.5 + (rb > riserH - 1 ? 0.2 : 0));
          if (hash(x * 3 + 1, y * 5 + idx) < 0.16) c = mix(c, GRASS_D, 0.6);
          l = 0.6 + 0.15 * tex; kd = EARTH;
        } else if (rb < riserH + bundH || qd < (th > 7 ? 1.8 : 1)) {
          // Bund top: grass catching the low sun.
          const tex = noise(x * 0.55 + idx * 9, y * 0.4);
          c = mix(GRASS_D, GRASS_L, tex * 0.6 + 0.1);
          c = mix(c, GRASS_GOLD, 0.5 * sunPath(x) * tex);
          c = mix(c, EARTH_L, 0.25);
          l = 0.72 + 0.15 * tex; kd = EARTH;
        } else {
          // Flooded paddy: a mirror for the sky, gold at the far edge, rose then violet near.
          const r = Math.floor(rf);
          const t1 = clamp(rf / Math.max(1, th * 0.75));
          const e = 0.01 + t1 * (0.12 + 0.3 * v) + 0.07 * v - 0.07 * sunPath(x) + (hash(idx, seg) - 0.5) * 0.05;
          c = ramp(SKY_STOPS, clamp(e));
          l = 0.9 + 0.1 * (1 - t1); kd = WATER;
          rowsFar[y * COLS + x] = Math.min(255, r);
          const big = th > 6.5;
          if (stage > 0.5 && th > 4.5 && r >= 1 && rb > riserH + bundH + 0.6) {
            const lush = stage > 0.84;
            const on = big ? r % 2 === 1 && (lush ? x % 2 === 0 : (x + (r >> 1)) % 3 === 0)
              : r % 2 === 1 && (lush ? x % 2 === 0 : x % 3 === 0);
            if (on) {
              const tex = hash(x * 5 + 2, y * 3 + 7);
              c = lush ? mix(SHOOT_B, SHOOT_A, tex) : mix(SHOOT_A, SHOOT_C, tex * 0.8);
              l = lush ? 0.66 : 0.46 + 0.1 * tex; kd = SHOOT;
            }
          }
        }
        if (kd === SHOOT) c = mix(c, TERR_HAZE, haze * 0.3); else if (kd !== WATER) c = mix(c, TERR_HAZE, haze); else c = mix(c, MIST_WARM, haze * 0.35);
        setK(x, y, c, l, kd);
      }
    }

    // Irrigation channel running down the slope, with earthen banks.
    chanCells = [];
    for (let y = 53; y < ROWS; y++) {
      const cx = chanX(y), hw = 0.6 + 1.5 * ((y - 52) / 60);
      for (let x = Math.floor(cx - hw - 2); x <= Math.ceil(cx + hw + 2); x++) {
        if (x < 0 || x >= COLS || sAt(x, y) < 0) continue;
        const d = Math.abs(x - cx);
        if (d <= hw) {
          setK(x, y, mix(CHAN_D, CHAN, 0.5 + 0.5 * noise(x * 0.8, y * 0.5)), 0.85, CHANNEL);
          chanCells.push(y * COLS + x);
        } else if (d <= hw + 1.2) {
          const g = hash(x, y * 3) < 0.45;
          setK(x, y, g ? mix(GRASS_D, GRASS_L, 0.4) : mix(EARTH_D, EARTH_L, 0.4), 0.68, EARTH);
        }
      }
    }

    // Small palms and trees along the forest crest.
    for (let x = 3; x < COLS - 3; x++) {
      if (hash(x, 411) > 0.09) continue;
      const base = Math.round(terrTop(x) - ridge2(x)), tall = 2 + Math.floor(hash(x, 6) * 4);
      const c = mix(R2_A, R2_B, 0.2);
      for (let i = 0; i < tall; i++) setK(x, base - i, c, 0.45, NEAR);
      const ty = base - tall, cc = mix(R2_B, mix(R2_RIM, GLOW, 0.4 * sunPath(x)), 0.35);
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [2, 0], [-2, 0], [0, 0], [-1, 0], [1, 0]]) setK(x + dx, ty + dy, cc, 0.5, NEAR);
    }

    hut(127, 68);
    foreground();

    // Sway palms: [base x, base y, height, lean, frond length, tone 0 far .. 1 near]
    const c5 = contour(3), c6 = contour(5);
    palms = [
      [119, 85, 21, -3, 9, 0.8], [174, 88, 25, 3, 10, 0.85], [180, 90, 16, 4, 8, 0.75],
      [12, 109, 46, 5, 14, 1], [27, 111, 35, -2, 12, 1], [189, 110, 40, -5, 13, 1],
      [70, Math.round(c5[70]) - 1, 12, 2, 6, 0.55], [76, Math.round(c5[76]) - 1, 9, -1, 5, 0.5],
      [36, Math.round(c6[36]) - 1, 15, 2, 7, 0.7],
    ].map((p, i) => ({ x: p[0], y: p[1], h: p[2], lean: p[3], L: p[4], tone: p[5], seed: i * 1.7 + 0.4 }));

    // Fading stars at the top of the sky.
    for (let i = 0; i < 30; i++) {
      const x = Math.floor(hash(i, 1) * COLS), y = Math.floor(hash(i, 2) ** 1.6 * 15);
      stars.push({ k: y * COLS + x, p: hash(i, 3) * 6.28, s: 0.5 + hash(i, 4) * 1.5, m: 0.14 + 0.2 * hash(i, 5) * smooth(16, 0, y) });
    }

    skyCells = []; waterCells = [];
    for (let k = 0; k < COLS * ROWS; k++) {
      if (kind[k] === SKY && k < 62 * COLS) skyCells.push(k);
      else if (kind[k] === WATER) waterCells.push(k);
    }
    skyCells = Int32Array.from(skyCells); waterCells = Int32Array.from(waterCells); chanCells = Int32Array.from(chanCells);
  }

  // A broad leaf: a tapering arc with a pale midrib.
  function leaf(x0, y0, ang, len, wid, bend, kd = THING) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let i = 0; i <= len * 2; i++) {
      const u = i / (len * 2);
      const px = x0 + ca * len * u, py = y0 - sa * len * u + bend * len * u * u;
      const w = wid * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.08)) * 0.5;
      for (let j = -Math.ceil(w); j <= Math.ceil(w); j++) {
        if (Math.abs(j) > w + 0.3) continue;
        // Offset across the leaf, roughly perpendicular to its run.
        const ox = Math.abs(ca) > 0.7 ? 0 : j, oy = Math.abs(ca) > 0.7 ? j : 0;
        const edge = Math.abs(j) / (w + 0.5);
        const litSide = (ox < 0 || oy < 0) ? 0.3 : 0;
        const c = j === 0 ? BAN_L : mix(BAN_M, BAN_D, clamp(edge * 0.7 - litSide + 0.2 * hash(i, j + 9)));
        setK(Math.round(px + ox), Math.round(py + oy), c, j === 0 ? 0.9 : 0.78, kd);
      }
    }
  }
  function banana(x, y, size) {
    for (let i = 0; i < size * 0.9; i++) { setK(x, y - i, mix(BAN_D, BAN_M, 0.5), 0.75, THING); if (size > 7) setK(x + 1, y - i, BAN_D, 0.7, THING); }
    const cy = y - Math.round(size * 0.8);
    leaf(x, cy, 2.8, size * 1.05, size * 0.6, 0.45);
    leaf(x, cy, 0.35, size * 1.05, size * 0.6, 0.45);
    leaf(x, cy, 2.15, size * 1.1, size * 0.55, 0.2);
    leaf(x, cy, 1.0, size * 1.1, size * 0.55, 0.2);
    leaf(x, cy, 1.55, size * 0.95, size * 0.5, 0);
  }

  // Berugak: thatched roof on four posts over a raised platform, on a grassy pad.
  function hut(x0, y0) {
    const base = y0 + HUT.length;
    for (let x = x0 - 10; x < x0 + 36; x++) {
      const u = (x - (x0 + 12.5)) / 23, hgt = 3.4 * Math.sqrt(Math.max(0, 1 - u * u));
      for (let y = Math.round(base - hgt * 0.45); y <= Math.round(base + hgt); y++) {
        const top = y <= base - hgt * 0.45 + 1;
        const tex = noise(x * 0.6, y * 0.8);
        const c = top ? mix(GRASS_D, GRASS_L, 0.3 + 0.6 * tex) : y > base + hgt - 1.2 ? mix(EARTH_D, EARTH_L, tex * 0.6) : mix(GRASS_D, EARTH_L, 0.25 + 0.3 * tex);
        setK(x, y, c, top ? 0.8 : 0.66, EARTH);
      }
    }
    const TH_L = hex('#f1c06a'), TH_M = hex('#b98244'), TH_D = hex('#6b4631'), TH_R = hex('#ffe09a');
    for (let y = 0; y < HUT.length; y++) for (let x = 0; x < HUT[y].length; x++) {
      const ch = HUT[y][x];
      if (ch === ' ') continue;
      const tex = hash(x * 3 + 1, y * 7 + 2);
      let c, l = 0.9;
      if (ch === 'R') { c = TH_R; l = 0.95; }
      else if (ch === 'r') c = mix(TH_L, TH_M, tex * 0.7 + (y % 2 ? 0.15 : 0));           // sunlit thatch
      else if (ch === 't') { c = mix(TH_M, TH_D, 0.3 + tex * 0.6 + (y % 2 ? 0.1 : 0)); l = 0.82; }
      else if (ch === 'e') { c = mix(TH_D, EARTH_D, 0.3 + (x > 12 ? 0.3 : 0)); l = 0.85; }
      else if (ch === 'p') { c = hex('#d59a5c'); l = 0.85; }
      else if (ch === 'q') { c = hex('#7a4c30'); l = 0.8; }
      else if (ch === ':') { c = hex('#4a2c20'); l = 0.6; }
      else if (ch === '.') { c = mix(hex('#2a1a2c'), hex('#5a3a48'), tex * 0.5); l = 0.42; }  // shade under the roof
      else if (ch === 'b') { c = mix(hex('#e3b070'), hex('#a8703c'), x / 26 + tex * 0.2); l = 0.92; }
      else if (ch === 'd') { c = hex('#4a2a1c'); l = 0.8; }
      setK(x0 + x, y0 + y, c, l, THING);
    }
    banana(x0 - 5, base, 6);
    banana(x0 + 31, base + 1, 7);
  }

  // Dark framing growth in the lower corners.
  function foreground() {
    for (let x = 0; x < COLS; x++) {
      const hl = 15 * Math.exp(-((x / 34) ** 2)) + 2.5 * noise(x * 0.25, 31) * smooth(60, 20, x);
      const hr = 12 * Math.exp(-(((COLS - 1 - x) / 24) ** 2)) + 2 * noise(x * 0.25, 33) * smooth(150, 185, x);
      const h = Math.max(hl, hr);
      if (h < 0.8) continue;
      for (let y = Math.round(ROWS - h); y < ROWS; y++) {
        const crest = y - (ROWS - h), tex = noise(x * 0.6, y * 0.7);
        const blade = hash(x, 71) < 0.5 && crest < 2;
        let c = mix(hex('#10221a'), GRASS_D, tex * 0.6 + (crest < 1.5 ? 0.35 : 0));
        if (blade) c = mix(c, GRASS_L, 0.45);
        setK(x, y, c, 0.55 + 0.2 * tex, EARTH);
      }
      // Tall grass blades.
      if (hash(x, 72) < 0.4) for (let i = 1; i <= 1 + Math.floor(hash(x, 73) * 3); i++) setK(x, Math.round(ROWS - h) - i, mix(GRASS_D, GRASS_L, 0.25 + 0.2 * i), 0.6, EARTH);
    }
    banana(44, 111, 10);
    banana(148, 112, 9);
  }

  const put = (x, y, c, l) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
    const k = y * COLS + x;
    f.r[k] = c[0]; f.g[k] = c[1]; f.b[k] = c[2]; f.l[k] = l; dyn[k] = 1;
  };

  function palm(p, t) {
    const sway = Math.sin(t * 0.55 + p.seed) * 1.1 + Math.sin(t * 1.35 + p.seed * 2.3) * 0.45;
    const dim = c => mix(mix(TERR_HAZE, R2_A, 0.5), c, 0.35 + 0.65 * p.tone);
    const tl = 0.6 + 0.3 * p.tone;
    let cx = p.x, cy = p.y;
    for (let i = 0; i <= p.h; i++) {
      const u = i / p.h;
      cx = p.x + p.lean * u * u + sway * 0.35 * u * u * (p.h / 20); cy = p.y - i;
      const ring = i % 3 === 0 ? 0.25 : 0;
      put(cx, cy, dim(mix(TRUNK_L, TRUNK_D, 0.25 + ring)), tl);
      if (p.h > 30 && u < 0.75) put(cx + 1, cy, dim(mix(TRUNK_D, TRUNK_L, 0.12)), tl);
      if (p.h > 18 && u < 0.3) put(cx + 1, cy, dim(TRUNK_D), tl);
    }
    const nF = p.L > 10 ? 9 : 7;
    for (let j = 0; j < nF; j++) {
      const a0 = 3.65 - (j / (nF - 1)) * 4.15 + (hash(j, p.x) - 0.5) * 0.22;
      const a = a0 + Math.sin(t * 0.8 + p.seed + j * 0.9) * 0.05;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = p.L * (0.82 + 0.3 * hash(j + 3, p.x));
      const droop = 0.3 + 0.5 * Math.abs(ca);
      const steps = Math.ceil(len * 1.6);
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        const fx = cx + ca * len * u + sway * 0.5 * u * (p.L / 9);
        const fy = cy - sa * len * u * 0.8 + droop * len * u * u;
        const litf = clamp(0.55 - ca * 0.45 + sa * 0.2 - u * 0.25);
        const c = litf > 0.5 ? mix(FROND_M, FROND_L, (litf - 0.5) * 2) : mix(FROND_D, FROND_M, 0.35 + litf * 1.3);
        put(fx, fy, dim(c), tl + 0.08);
        // Leaflets hang from the rib.
        if (u > 0.18 && u < 0.97 && p.L > 5) {
          const hang = p.L > 10 ? (i % 2 ? 2 : 0) : (i % 2 && p.L > 6 ? 1 : 0);
          for (let q = 1; q <= hang; q++) put(fx, fy + q, dim(mix(c, FROND_D, 0.45 + 0.2 * q)), tl - 0.1 * q);
          
        }
      }
    }
    // Coconuts under the crown.
    if (p.L > 6) { put(cx - 1, cy + 1, dim(hex('#7a4a22')), tl); put(cx + 1, cy + 1, dim(hex('#c98a3a')), tl); put(cx, cy + 2, dim(hex('#8a5626')), tl); }
    put(cx, cy, dim(FROND_D), tl);
  }

  function frame(t, px) {
    if (!built) build();
    f.copyFrom(land);
    dyn.fill(0);

    // ── Sky: breathing sun glow, sun disc, thin lit cloud ──
    const breath = 0.86 + 0.14 * Math.sin(t * 0.42);
    for (let i = 0; i < skyCells.length; i++) {
      const k = skyCells[i], x = k % COLS, y = (k / COLS) | 0, d = sunD[k];
      if (d < SUNR) {
        const limb = smooth(SUNR - 1.5, SUNR, d);
        f.r[k] = SUN[0]; f.g[k] = SUN[1] - 22 * limb; f.b[k] = SUN[2] - 70 * limb; f.l[k] = 1;
        continue;
      }
      let r = f.r[k], g = f.g[k], b = f.b[k], l = f.l[k];
      const g1 = Math.exp(-(d - SUNR) / 7) * breath, g2 = Math.exp(-(d - SUNR) / 30) * breath;
      const band = Math.exp(-Math.abs(y - SUNY - 2) / 5) * Math.exp(-Math.abs(x - SUNX) / 90) * 0.35 * breath;
      let a = clamp(g2 * 0.5 + band);
      r += (GLOW_ROSE[0] - r) * a * 0.6; g += (GLOW_ROSE[1] - g) * a * 0.6; b += (GLOW_ROSE[2] - b) * a * 0.6;
      a = clamp(g1 * 0.95 + g2 * 0.22);
      r += (GLOW[0] - r) * a; g += (GLOW[1] - g) * a; b += (GLOW[2] - b) * a;
      l += g2 * 0.22 + g1 * 0.2;
      if (y > 5 && y < 44) {
        const env = smooth(5, 13, y) * smooth(44, 34, y);
        const cl = smooth(0.46, 0.70, fbm(x * 0.017 - t * 0.011, y * 0.27 + 2.3, 3)) * env;
        if (cl > 0.01) {
          // Lit from below by the sun: gold near it, rose further off, violet on top.
          const under = smooth(0.46, 0.66, fbm(x * 0.017 - t * 0.011, (y + 1.3) * 0.27 + 2.3, 3));
          const near = Math.exp(-d / 75);
          const lc = mix(CLOUD_ROSE, CLOUD_LIT, clamp(near * 1.5));
          const cc = mix(lc, CLOUD_SHADE, clamp(under * 0.75 - near * 0.3 + (1 - y / 44) * 0.25));
          const am = cl * 0.9;
          r += (cc[0] - r) * am; g += (cc[1] - g) * am; b += (cc[2] - b) * am; l += cl * (0.22 - 0.2 * under);
        }
      }
      f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l;
    }
    for (const s of stars) {
      if (kind[s.k] !== SKY) continue;
      const tw = 0.6 + 0.4 * Math.sin(t * s.s + s.p);
      f.r[s.k] = 236; f.g[s.k] = 226; f.b[s.k] = 255; f.l[s.k] = s.m * tw;
    }

    // ── Egrets crossing in front of the mountain ──
    for (let i = 0; i < 5; i++) {
      const span = COLS + 60, sp = 2.6 + 0.5 * hash(i, 61);
      const ex = COLS + 20 - ((t * sp + 96 + i * 9 + hash(i, 62) * 6 + (i > 2 ? 150 : 0)) % span);
      const ey = 26 + (i % 3) * 4 + hash(i, 63) * 3 + (i > 2 ? 7 : 0) + Math.sin(t * 0.4 + i * 1.9) * 1.6;
      const fr = EGRET[Math.floor(t * 3.2 + i * 1.3) % 4];
      for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 8; xx++) {
        const ch = fr[yy][xx];
        if (ch === 'w') put(ex - xx, ey + yy, EGRET_SH, 0.92);
        else if (ch === 'W') put(ex - xx, ey + yy, WHITE, 1);
        else if (ch === 'y') put(ex - xx, ey + yy, hex('#ffb040'), 0.6);
      }
    }

    // ── Valley mist, drifting; nearer land shows through it ──
    for (let y = 33; y < 66; y++) {
      const env = Math.exp(-(((y - 47.5) / 5) ** 2)) + 0.6 * Math.exp(-(((y - 58) / 4) ** 2));
      if (env < 0.03) continue;
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x, kd = kind[k];
        if (kd === SKY || dyn[k]) continue;
        const m0 = fbm(x * 0.022 - t * 0.016, y * 0.2 + t * 0.004 + 5, 3);
        const m1 = noise(x * 0.06 + t * 0.03, y * 0.5 + 9);
        let m = smooth(0.28, 0.62, m0 * 0.8 + m1 * 0.2) * env;
        m *= kd === FAR ? 1 : kd === RIDGE ? 0.95 : kd === NEAR ? 0.8 : 0.55;
        if (m < 0.01) continue;
        const mc = mix(MIST_COOL, MIST_WARM, clamp(sunPath(x) * 1.1 + 0.15));
        const a = clamp(m * 0.95);
        f.r[k] += (mc[0] - f.r[k]) * a; f.g[k] += (mc[1] - f.g[k]) * a; f.b[k] += (mc[2] - f.b[k]) * a;
        f.l[k] += (0.74 - f.l[k]) * a;
      }
    }

    // ── Things that move on the terraces ──
    for (const p of palms) palm(p, t);

    // Farmer with a hoe, working along a paddy.
    const cF = contour(4.5);
    const fx = Math.round(92 + 5 * Math.sin(t * 0.05)), fy = Math.round(cF[fx + 2]);
    const swing = (t * 0.6) % 1;
    stamp({ set: put }, fx, fy - 8, swing < 0.5 ? FARMER_A : FARMER_B, {
      h: [hex('#f3d98a'), 0.95], s: [hex('#b9774e'), 0.8], b: [hex('#2c3566'), 0.9], a: [hex('#b9774e'), 0.7],
      l: [hex('#2a1c1a'), 0.8], k: [hex('#e0b070'), 0.75], K: [hex('#c9cbd6'), 0.85],
    });

    // A line of ducks paddling across a paddy.
    const cD = contour(5.62);
    for (let i = 0; i < 7; i++) {
      const dxp = ((t * 0.7 + 138 - i * 4.4 + Math.sin(i * 2.1) * 0.6) % 250) - 25;
      const dx = Math.round(dxp);
      if (dx < 1 || dx >= COLS - 2) continue;
      const dy = Math.round(cD[dx]) + (Math.sin(t * 2.2 + i * 1.7) > 0.6 ? 1 : 0);
      if (dy >= ROWS - 1) continue;
      const body = i % 3 === 1 ? hex('#d9c9a8') : hex('#fbf7ea');
      put(dx, dy, body, 0.95); put(dx - 1, dy, body, 0.85); put(dx + 1, dy - 1, body, 0.8);
      put(dx + 2, dy - 1, hex('#ff9a3c'), 0.6);
    }

    // ── Flooded paddies: ripple, mirrored banks and things, sun glints ──
    for (let i = 0; i < waterCells.length; i++) {
      const k = waterCells[i];
      if (dyn[k]) continue;
      const x = k % COLS, y = (k / COLS) | 0, rf = rowsFar[k];
      let r = f.r[k], g = f.g[k], b = f.b[k];
      const near = y / ROWS;
      const rip = Math.sin(rf * 2.3 + t * 1.5 + x * 0.11 + Math.sin(x * 0.05 + t * 0.3) * 2);
      let l = f.l[k] * (0.86 + 0.14 * rip);
      // Mirror what stands beyond the far edge.
      const sy = y - rf - 1 - Math.floor(rf * 1.25);
      const sx = x + Math.round(Math.sin(y * 1.3 + t * 1.2 + x * 0.07) * (0.3 + near * 1.1));
      if (sy >= 0 && sx >= 0 && sx < COLS) {
        const m = sy * COLS + sx, mk = kind[m];
        if (dyn[m] || mk === THING || mk === NEAR || (mk === EARTH && rf < 1)) {
          const a = mk === EARTH && !dyn[m] ? 0.3 : 0.55 - 0.02 * rf;
          if (a > 0) { r += (f.r[m] * 0.72 - r) * a; g += (f.g[m] * 0.72 - g) * a; b += (f.b[m] * 0.78 - b) * a; l *= 1 - 0.18 * a; }
        }
      }
      const gl = smooth(0.68, 0.9, noise(x * 0.33 + t * 0.32, y * 1.5 - t * 0.75)) * (0.3 + 0.7 * sunPath(x));
      if (gl > 0.04) { r += (GLINT[0] - r) * gl; g += (GLINT[1] - g) * gl; b += (GLINT[2] - b) * gl; l = Math.max(l, 0.8 + 0.2 * gl); }
      f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l;
    }

    // Water running down the channel.
    for (let i = 0; i < chanCells.length; i++) {
      const k = chanCells[i], x = k % COLS, y = (k / COLS) | 0;
      const run = smooth(0.52, 0.85, noise(x * 0.9 + 3, y * 0.55 - t * 2.4));
      f.r[k] += (255 - f.r[k]) * run; f.g[k] += (255 - f.g[k]) * run; f.b[k] += (250 - f.b[k]) * run;
      f.l[k] = 0.74 + 0.26 * run;
    }

    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 18, ground: '#120c1c', still: 6, frame };
}
