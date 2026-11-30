// Gili Trawangan at sunset, looking west to Bali: Mount Agung on the horizon,
// jukung outriggers at anchor, the beach swing in the shallows, and a thatched
// beach bar under the palms with its festoon lights on.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth, stamp } from '../kit.js';

const COLS = 288, ROWS = 120, HY = 62;       // HY: horizon row
const SUNX = 205, SUNY = HY - 4, SUNR = 9;
const AGX = 163;                             // Agung's summit column
const CW = 512;                              // width of the looping cloud field

// Sky ramps, zenith to horizon: towards the sun, and away from it.
const HOT = [[0, hex('#12477c')], [0.16, hex('#2c3a80')], [0.33, hex('#7a3585')], [0.52, hex('#d64a6c')], [0.7, hex('#f6733f')], [0.87, hex('#ffa23c')], [1, hex('#ffc660')]];
const DIM = [[0, hex('#081a38')], [0.35, hex('#151a42')], [0.6, hex('#3a2150')], [0.8, hex('#682c52')], [0.93, hex('#8e3d4c')], [1, hex('#a8523f')]];
const ramp = (stops, v) => {
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops[stops.length - 1][1];
};

const SUN_CORE = hex('#fffdf0'), SUN_EDGE = hex('#ffe07a'), SUN_LOW = hex('#ffb04e');
const AGUNG = hex('#4a2b63'), AGUNG_LIT = hex('#8a3f72');
const WATER = hex('#081a2c'), SHALLOW = hex('#1d6a72');
const GLINT = hex('#fff2c0'), GLINT_DEEP = hex('#ff9a40'), FOAM = hex('#ffe6d2');
const SAND = hex('#3b2521'), SAND_HI = hex('#7c4d3a'), SAND_WET = hex('#d0705a');
const SIL = hex('#150b14'), SIL_WARM = hex('#3a1c1c'), RIM = hex('#e8873a');
const LEAF = hex('#1b2616'), LEAF_LIT = hex('#6a5420'), LEAF_RIM = hex('#d98a30');
const TRUNK = hex('#1c1112'), TRUNK_LIT = hex('#b8642e');
const THATCH = hex('#24160f'), THATCH_HI = hex('#6b4526'), THATCH_GLOW = hex('#c98a42');
const WOOD = hex('#1d1210'), WOOD_LIT = hex('#8d5a2e');
const BULB = hex('#ffd590'), BULB_HOT = hex('#fff3d0'), LAMP = hex('#ffae4e');

const DIVEBOAT = [
  '           *        ',
  '    cccccccccccc    ',
  '    |    |     |    ',
  'b   | oo |oo   |    ',
  ' hhhhhhhhhhhhhhhhhh ',
  '  ssssssssssssssss  ',
];

// Frond directions in degrees (0 = right, -90 = up).
const FRONDS = [-190, -162, -135, -109, -83, -56, -29, -3, 27, 153];

export default function gili() {
  const sky = new Layer(COLS, ROWS);    // static: sky gradient, sun, Agung
  const beach = new Layer(COLS, ROWS);  // static: sand
  const near = new Layer(COLS, ROWS);   // static: bar, swing frame, beach furniture
  const f = new Layer(COLS, ROWS);      // composed frame
  const hot = new Float32Array(COLS);   // how sunward each column is
  const base = new Float32Array(COLS);  // low-water line of the beach
  const front = new Float32Array(COLS); // this frame's swash front
  const landMask = new Uint8Array(COLS * HY);
  const cd = new Float32Array(CW * HY), cu = new Float32Array(CW * HY);
  const bodyC = [], underC = [];
  let stars = [], bulbs = [], lamps = [], built = false;

  const agung = x => {
    const dx = x - AGX, ax = Math.abs(dx);
    // Concave cone with a slightly notched summit, on a long low coast.
    let h = 22 * Math.exp(-ax / 15.5) + 3.2 * Math.exp(-((ax / 60) ** 2));
    h = Math.min(h, 20.6 + 0.5 * Math.sin(dx * 1.3));
    h += 4.5 * Math.exp(-(((x - 112) / 20) ** 2)) + 2.6 * Math.exp(-(((x - 68) / 26) ** 2)); // lower hills trailing off
    h += (fbm(x * 0.09, 3.1, 3) - 0.5) * 1.8 * smooth(0, 4, h);
    return h * smooth(SUNX - 6, SUNX - 26, x) * smooth(20, 70, x);
  };

  function build() {
    built = true;
    for (let x = 0; x < COLS; x++) {
      hot[x] = Math.exp(-(((x - SUNX) / 112) ** 2)) * (0.35 + 0.65 * smooth(60, 170, x));
      base[x] = x <= 122 ? 999 : ROWS - 36 * ((x - 122) / 166) ** 0.8;
    }

    // ── Sky gradient, sun and its glow ──
    for (let y = 0; y < HY; y++) {
      const v = y / (HY - 1);
      const cHot = ramp(HOT, v), cDim = ramp(DIM, v);
      for (let x = 0; x < COLS; x++) {
        const w = hot[x];
        let c = mix(cDim, cHot, w);
        let l = 0.2 + 0.08 * w + v ** 1.2 * (0.18 + 0.42 * w);
        const d = Math.hypot(x - SUNX, (y - SUNY) * 1.15);
        if (d < SUNR) {
          const e = (d / SUNR) ** 2;
          c = mix(mix(SUN_CORE, SUN_EDGE, e), SUN_LOW, smooth(SUNY - 1, HY + 2, y) * 0.5);
          l = 1;
        } else {
          const glow = Math.exp(-(d - SUNR) / 16);
          c = mix(c, hex('#ffb84e'), glow * 0.75);
          l = Math.min(0.84, l + glow * 0.22);
        }
        sky.set(x, y, c, Math.min(1, l));
      }
    }
    // ── Agung and the Bali coast: hazy violet, warmer on the sunward flank ──
    for (let x = 0; x < COLS; x++) {
      const h = agung(x);
      if (h < 0.5) continue;
      const slope = agung(x + 2) - agung(x - 2);
      for (let a = 1; a <= Math.round(h); a++) {
        const y = HY - a, k = y * COLS + x;
        const lit = smooth(0.5, -2.5, slope) * smooth(140, 175, x);
        const gully = noise((x - AGX) * 0.55 + a * 0.2 * Math.sign(x - AGX), a * 0.3);
        let c = mix(AGUNG, AGUNG_LIT, lit * 0.7 + (gully - 0.5) * 0.3);
        const haze = smooth(9, 0, a) * 0.5 + 0.22;                   // sea haze thickens towards the foot
        c = mix(c, [sky.r[k], sky.g[k], sky.b[k]], haze);
        const crest = h - a < 1 ? 0.06 : 0;
        sky.set(x, y, c, 0.5 + 0.12 * lit + crest + (gully - 0.5) * 0.08);
        landMask[k] = 1;
      }
    }

    // ── Cloud field: long streaks, with an "underside" term for the lit bellies ──
    const raw = (x, y) => {
      const env = smooth(3, 13, y) * (1 - 0.55 * smooth(44, 60, y));
      const d1 = smooth(0.42, 0.66, fbm(x * 0.016, y * 0.10 + 5, 4));
      const d2 = smooth(0.56, 0.74, fbm(x * 0.034 + 50, y * 0.2, 3)) * 0.75;
      const bar = smooth(0.60, 0.72, fbm(x * 0.012 + 9, y * 0.36 + 20, 3)) * smooth(40, 50, y) * 0.8; // thin bars low down
      return Math.max(d1 * env, d2 * env, bar);
    };
    const dens = (x, y) => {
      const w = smooth(CW - 72, CW, x);                               // cross-fade so the field loops
      return w > 0 ? raw(x, y) * (1 - w) + raw(x - CW, y) * w : raw(x, y);
    };
    for (let y = 0; y < HY; y++) for (let x = 0; x < CW; x++) {
      const d = dens(x, y);
      cd[y * CW + x] = d;
      cu[y * CW + x] = d > 0.01 ? clamp((d - dens(x, y + 2.4)) * 2.6 + 0.12) : 0;
    }
    for (let y = 0; y < HY; y++) {
      const v = y / (HY - 1);
      bodyC.push(mix(hex('#2a2452'), hex('#7b3458'), v));
      underC.push(mix(hex('#ff4f86'), hex('#ffb04a'), v ** 1.4));
    }

    stars = [];
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(hash(i, 1) ** 1.5 * 230), y = Math.floor(hash(i, 2) ** 1.6 * 26);
      stars.push({ x, y, p: hash(i, 3) * 6.28, s: 0.5 + hash(i, 4) * 1.6, m: 0.2 + 0.4 * hash(i, 5) });
    }

    lamps = [[238, 81], [262, 81], [284, 81], [201, 110]];
    sand();
    bar();
    swingFrame();
  }

  // Beach: grain, wind ripples, and pools of lamplight around the bar.
  function sand() {
    for (let x = 118; x < COLS; x++) {
      for (let y = Math.max(0, Math.floor(base[x]) - 1); y < ROWS; y++) {
        const grain = fbm(x * 0.5, y * 0.8, 3), ripple = noise(x * 0.12 + y * 0.5, y * 0.9);
        let c = mix(SAND, SAND_HI, grain * 0.55 + ripple * 0.25);
        let pool = 0;
        for (const [lx, ly] of [[238, 107], [262, 107], [284, 107], [203, 113], [222, 110]]) pool += Math.exp(-(((x - lx) / 13) ** 2 + ((y - ly) / 5) ** 2));
        pool = Math.min(1, pool);
        c = mix(c, hex('#d98a45'), pool * 0.55);
        beach.set(x, y, c, 0.34 + 0.14 * grain + pool * 0.3);
      }
    }
  }

  function bar() {
    const EAVE = 76, RIDGE = 56, RX = 252, LX = 220;
    const left = y => RX - (y - RIDGE) * (RX - LX) / (EAVE - RIDGE);
    // Posts, behind the roof fringe.
    for (const px of [229, 251, 273]) {
      for (let y = EAVE; y <= 106; y++) {
        const glow = smooth(96, 80, y);
        near.set(px, y, mix(WOOD_LIT, hex('#e0a050'), glow * 0.5), 0.75);
        near.set(px + 1, y, mix(WOOD, WOOD_LIT, glow * 0.35), 0.7);
      }
      near.set(px - 1, 106, WOOD, 0.6); near.set(px + 2, 106, WOOD, 0.6);
      // Angled braces up to the roof beam.
      for (let i = 1; i <= 4; i++) { near.set(px - i, EAVE + 6 - i, WOOD, 0.6); near.set(px + 1 + i, EAVE + 6 - i, WOOD, 0.6); }
    }
    // Back bar: lit shelves of bottles, then the bamboo-fronted counter.
    for (let y = 83; y <= 92; y++) for (let x = 259; x < COLS; x++) {
      if (x === 273 || x === 274) continue;
      const shelf = y === 87 || y === 92;
      near.set(x, y, shelf ? hex('#3a2212') : mix(hex('#7a421a'), hex('#b86a28'), noise(x * 0.4, y * 0.5)), shelf ? 0.6 : 0.5);
    }
    const BOTTLES = [hex('#7fd08a'), hex('#ffd27a'), hex('#e6553c'), hex('#f4efe2'), hex('#6fb6d8'), hex('#ffb04a')];
    for (let x = 260; x < COLS; x += 2) for (const y of [85, 86, 90, 91]) {
      if (x === 272 || x === 274 || hash(x, y >> 1) < 0.2) continue;
      const c = BOTTLES[Math.floor(hash(x, (y - 85) >> 2) * BOTTLES.length)];
      near.set(x, y, y === 85 || y === 90 ? mix(c, BULB_HOT, 0.3) : c, y === 85 || y === 90 ? 0.6 : 0.85);
    }
    for (let x = 255; x < COLS; x++) {
      near.set(x, 95, hex('#e0a65c'), 0.95);                          // counter top catches the lamps
      near.set(x, 96, hex('#8a5a2c'), 0.8);
      for (let y = 97; y <= 105; y++) {
        const slat = x % 3 === 0;
        near.set(x, y, mix(slat ? hex('#2a190f') : hex('#6a4322'), hex('#a8743a'), smooth(105, 96, y) * 0.35 + (hash(x, y) - 0.5) * 0.15), slat ? 0.5 : 0.72);
      }
    }
    // Stools at the open end of the counter.
    for (const sx of [236, 243]) {
      for (let x = sx; x < sx + 4; x++) near.set(x, 98, hex('#9a6534'), 0.85);
      for (let y = 99; y <= 105; y++) { near.set(sx, y, WOOD, 0.6); near.set(sx + 3, y, WOOD, 0.6); }
      near.set(sx + 1, 102, WOOD, 0.5); near.set(sx + 2, 102, WOOD, 0.5);
    }

    // Alang-alang roof: overlapping courses of grass, sunlit along the hip.
    for (let y = RIDGE; y <= EAVE + 2; y++) {
      const xl = Math.round(left(Math.min(y, EAVE))) + (y > EAVE ? 1 : 0);
      for (let x = xl; x < COLS; x++) {
        if (y > EAVE && hash(x, y * 3) < (y - EAVE) * 0.38) continue;  // shaggy fringe
        const course = (y - RIDGE + Math.floor(noise(x * 0.25, 7) * 2)) % 4;
        const strand = noise(x * 1.1, y * 0.22 + x * 0.05);
        const under = smooth(EAVE - 7, EAVE + 2, y);                   // lamplight from below the eave
        const edge = x - xl;
        let c = mix(THATCH, THATCH_HI, strand * 0.85 + (course === 0 ? -0.25 : course === 3 ? 0.2 : 0));
        c = mix(c, THATCH_GLOW, under * 0.5);
        let l = 0.5 + 0.2 * strand + under * 0.2 - (course === 0 ? 0.14 : 0);
        if (edge < 3) { c = mix(RIM, c, edge / 3 * 0.8); l = 0.9 - edge * 0.08; }
        near.set(x, y, c, l);
      }
    }
    // Ridge cap: a thicker bound roll with tufts.
    for (let x = RX - 2; x < COLS; x++) {
      near.set(x, RIDGE - 1, mix(THATCH_HI, RIM, 0.35 + 0.3 * hash(x, 9)), 0.8);
      if (hash(x, 77) < 0.3) near.set(x, RIDGE - 2, THATCH_HI, 0.55);
      if ((x - RX) % 9 === 4) near.set(x, RIDGE, hex('#d8a060'), 0.8);  // bindings
    }
    // Satellite dish on a pole clamped to the ridge: flat panel, tilted skyward.
    for (let y = 48; y <= RIDGE - 2; y++) near.set(268, y, hex('#3a3040'), 0.75);
    near.set(267, 49, hex('#3a3040'), 0.7); near.set(269, 49, hex('#3a3040'), 0.7);
    for (let i = 0; i < 9; i++) {
      const y = 47 - Math.round(i * 0.45);
      near.set(264 + i, y, i < 2 ? hex('#ffc890') : hex('#e9e4ee'), 0.98);
      near.set(264 + i, y + 1, hex('#8d86a0'), 0.85);
    }
    near.set(273, 48, hex('#5fd08a'), 0.9);                             // status light

    // Lantern cords from the eave.
    for (const [lx, ly] of lamps.slice(0, 3)) for (let y = EAVE + 1; y < ly - 1; y++) near.set(lx, y, WOOD, 0.5);

    // Festoon pole on the beach, and a low table between two beanbags.
    for (let y = 85; y <= 112; y++) { near.set(196, y, y < 100 ? SIL_WARM : WOOD_LIT, 0.75); }
    near.set(195, 112, WOOD, 0.6); near.set(197, 112, WOOD, 0.6);
    const bag = (cx, cy, rx, ry, c) => {
      for (let y = -ry; y <= 0; y++) for (let x = -rx; x <= rx; x++) {
        const e = (x / rx) ** 2 + (y / ry) ** 2;
        if (e > 1.05) continue;
        const hi = clamp(0.75 - e * 0.5 - x / rx * 0.25 + (y / ry) * -0.2);
        near.set(cx + x, cy + y, mix(mix(c, SIL, 0.55), mix(c, BULB, 0.25), hi), 0.6 + 0.3 * hi);
      }
    };
    bag(211, 114, 6, 5, hex('#2f9aa0'));
    bag(226, 115, 7, 5, hex('#e2603f'));
    bag(189, 116, 5, 4, hex('#e9a13a'));
    for (let x = 199; x <= 204; x++) near.set(x, 112, hex('#a8713a'), 0.85);
    for (let y = 113; y <= 116; y++) { near.set(200, y, WOOD, 0.6); near.set(203, y, WOOD, 0.6); }

    // Festoon bulbs: along the eave, then a sagging run out to the pole.
    bulbs = [];
    for (let x = 226; x < COLS; x += 4) bulbs.push({ x, y: EAVE + 3 + (x % 8 === 2 ? 0 : 1), p: x * 1.7 });
    for (let i = 0; i <= 8; i++) {
      const u = i / 8, x = Math.round(197 + u * 24), y = Math.round(85 + (78 - 85) * u + 4.2 * Math.sin(u * Math.PI));
      bulbs.push({ x, y, p: i * 2.3 });
    }
    // The wire itself, between bulbs.
    for (let i = 0; i <= 48; i++) {
      const u = i / 48, x = Math.round(197 + u * 24), y = Math.round(85 + (78 - 85) * u + 4.2 * Math.sin(u * Math.PI));
      if (near.l[y * COLS + x] === 0) near.set(x, y, SIL, 0.45);
    }
  }

  // The swing in the shallows: two posts, a beam, braces.
  function swingFrame() {
    const x0 = 148, x1 = 164, top = 90;
    for (let x = x0 - 2; x <= x1 + 3; x++) { near.set(x, top, hex('#3a1f1c'), 0.85); near.set(x, top - 1, mix(SIL_WARM, RIM, 0.3 + 0.5 * smooth(x0, x1 + 3, x)), 0.8); }
    for (const px of [x0, x1]) for (let y = top + 1; y <= 106; y++) {
      near.set(px, y, hex('#3a1f1c'), 0.85);
      near.set(px + 1, y, mix(SIL_WARM, RIM, px === x1 ? 0.75 : 0.4), 0.85);      // sunward edge
    }
    for (let i = 1; i <= 3; i++) { near.set(x0 + 1 + i, top + 4 - i, SIL, 0.7); near.set(x1 - i, top + 4 - i, SIL, 0.7); }
  }

  // One coconut palm. Trunk is a bent curve from (bx,by) to the crown (cx,cy).
  function palm(t, bx, by, cx, cy, bow, size, seed) {
    const sway = Math.sin(t * 0.55 + seed) * 0.9 + Math.sin(t * 1.3 + seed * 2) * 0.3;
    const steps = Math.ceil(Math.hypot(cx - bx, cy - by) * 1.6);
    const mxp = (bx + cx) / 2 + bow, myp = (by + cy) / 2;
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, q = 1 - s;
      const x = q * q * bx + 2 * q * s * mxp + s * s * cx + sway * s * s;
      const y = q * q * by + 2 * q * s * myp + s * s * cy;
      const th = s < 0.25 ? 4 : s < 0.7 ? 3 : 2;
      const ring = Math.round(y) % 3 === 0;
      for (let k = 0; k < th; k++) {
        const c = k === 0 ? mix(TRUNK_LIT, RIM, ring ? 0.5 : 0.15) : k === 1 ? mix(TRUNK, TRUNK_LIT, ring ? 0.4 : 0.22) : TRUNK;
        f.set(Math.round(x) + k, Math.round(y), c, k === 0 ? 0.8 : 0.62);
      }
    }
    const hx = cx + sway, hy = cy;
    for (let j = 0; j < FRONDS.length; j++) {
      const a = (FRONDS[j] + (hash(j, seed) - 0.5) * 12) * Math.PI / 180 + Math.sin(t * 0.7 + j * 1.9 + seed) * 0.035;
      const len = size * (0.82 + 0.36 * hash(j + 3, seed));
      const ca = Math.cos(a), sa = Math.sin(a);
      const droop = 0.16 + 0.34 * Math.abs(ca) + (sa > 0 ? 0.12 : 0);
      const tip = Math.sin(t * 0.9 + j * 2.4 + seed) * 1.6 + sway * 0.6;
      const sun = 0.18 + 0.82 * smooth(0.5, -0.9, ca) * (0.4 + 0.6 * hash(j, seed + 5)); // fronds reaching towards the sun catch it
      const n = Math.ceil(len * 1.25);
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const xf = hx + ca * len * s + tip * s * s, yf = hy + sa * len * s + droop * len * s * s;
        const x = Math.round(xf), y = Math.round(yf);
        f.set(x, y, mix(LEAF, LEAF_RIM, sun * 0.85), 0.86);
        if ((i + j) % 2 || i < 2) continue;
        // Leaflets leave the rib on both sides and sag, longest mid-frond.
        const prof = Math.sin(Math.PI * Math.min(1, s * 1.04)) ** 0.65;
        const tx = ca, ty = sa + 2 * droop * s, tl = Math.hypot(tx, ty) || 1;   // rib direction here
        for (const side of [1, -1]) {
          let dx = -ty / tl * side * 0.75, dy = tx / tl * side * 0.75 + 0.6;
          const dl = Math.hypot(dx, dy);
          const reach = Math.round(size * 0.18 * prof * Math.min(1, dl * 1.1) * (0.8 + 0.4 * hash(i, j * 7 + seed)));
          if (dl < 0.3 || reach < 1) continue;
          dx /= dl; dy /= dl;
          for (let k = 1; k <= reach; k++) {
            const e = k / reach;
            f.set(Math.round(xf + dx * k), Math.round(yf + dy * k), mix(mix(LEAF, LEAF_LIT, sun), LEAF_RIM, sun * e * e * 0.7), 0.76 - 0.3 * e);
          }
        }
      }
    }
    // Crown boss and a cluster of coconuts.
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [1, 1], [0, -1]]) f.set(Math.round(hx) + dx, hy + dy, TRUNK, 0.85);
    for (const [dx, dy] of [[-1, 2], [1, 2], [0, 3], [2, 1]]) f.set(Math.round(hx) + dx, hy + dy, hex('#3b2414'), 0.9);
    f.set(Math.round(hx) - 1, hy + 2, hex('#a8622c'), 0.9);
  }

  // A jukung: slim hull with upswept ends, mast and furled lateen sail (or a
  // small canopy), outrigger arms arching down to a float on the near side.
  function jukung(t, cx, wy, L, dir, seed, canopy) {
    const half = L >> 1;
    const tilt = Math.sin(t * 0.8 + seed) * 0.035, heave = Math.sin(t * 0.55 + seed * 1.7) > 0.55 ? -1 : 0;
    const big = L > 16;
    const yAt = i => wy + heave + Math.round(i * tilt);
    for (let i = -half; i <= half; i++) {
      const u = Math.abs(i) / half, rise = Math.round(u ** 4 * (big ? 2.4 : 1.3)), y = yAt(i) - 1 - rise;
      f.set(cx + i, y, big ? mix(hex('#b98a98'), hex('#ffd0a0'), 0.5 * (1 - u)) : hex('#8a6478'), 0.9); // gunwale, sky-lit
      if (u < 0.9) f.set(cx + i, y + 1, big ? hex('#6d4f72') : hex('#3a2638'), 0.9);
      if (big && u < 0.6) f.set(cx + i, y + 1, i % 2 === 0 ? hex('#2f6f96') : hex('#6d4f72'), 0.9); // a faded painted stripe
    }
    // Beaked prow and upturned stern.
    const rb = big ? 2 : 1;
    for (let k = 1; k <= (big ? 3 : 1); k++) f.set(cx + dir * (half + k), yAt(dir * half) - 1 - rb - k, SIL, 0.85);
    f.set(cx - dir * (half + 1), yAt(-dir * half) - 2 - rb, SIL, 0.8);
    // Outrigger: arms arch over the hull and drop to the float.
    const fy = wy + heave + (big ? 2 : 1);
    for (const ai of [-Math.round(half * 0.5), Math.round(half * 0.45)]) {
      const ax = cx + ai, ay = yAt(ai);
      const BAMBOO = hex('#b98850');
      f.set(ax, ay - 2, BAMBOO, 0.8); f.set(ax + dir, ay - 3, BAMBOO, 0.8); f.set(ax + 2 * dir, ay - 3, BAMBOO, 0.75); f.set(ax + 3 * dir, ay - 2, BAMBOO, 0.7);
      if (big) { f.set(ax + 3 * dir, ay - 1, mix(BAMBOO, SIL, 0.4), 0.7); f.set(ax + 3 * dir, fy - 1, BAMBOO, 0.7); }
    }
    for (let i = -Math.round(half * 0.85); i <= Math.round(half * 0.85); i++) f.set(cx + i + dir, fy, big ? hex('#a8744a') : hex('#6a4a40'), 0.8);
    const mx = cx + dir * Math.round(half * 0.15), deck = yAt(dir * half * 0.15) - 2;
    if (canopy) {
      const w = Math.round(L * 0.22);
      for (let i = -w; i <= w; i++) f.set(mx + i, deck - 3, mix(SIL_WARM, hex('#7a5a70'), 0.5), 0.85);
      for (let y = deck - 2; y <= deck; y++) { f.set(mx - w + 1, y, SIL, 0.7); f.set(mx + w - 1, y, SIL, 0.7); }
    } else {
      const mh = Math.round(L * 0.5);
      for (let k = 0; k <= mh; k++) f.set(mx + Math.round(k * tilt * -3), deck - k, SIL, 0.8);
      // Lateen yard with the sail furled along it.
      const yl = Math.round(L * 0.62);
      for (let k = 0; k <= yl; k++) {
        const u = k / yl, x = mx - dir * Math.round(L * 0.26) + dir * Math.round(u * L * 0.46), y = deck - 2 - Math.round(u * mh * 1.05);
        f.set(x, y, mix(hex('#6d4a5c'), hex('#d8a48a'), 0.25 + 0.5 * u), 0.85);
        if (big && k % 2 === 0 && u > 0.1 && u < 0.9) f.set(x + dir, y, hex('#5a3c50'), 0.7);
      }
      if (big) for (let k = 1; k < mh; k += 2) f.set(mx + dir * Math.round(k * 0.55), deck - mh + k, SIL, 0.35); // stay
    }
    darken(cx - half, cx + half, fy + 1, big ? 4 : 2, t, seed);
  }

  // Broken dark reflection under something afloat.
  function darken(x0, x1, y0, depth, t, seed) {
    for (let d = 0; d < depth; d++) {
      const y = y0 + d;
      if (y >= ROWS) break;
      const sh = Math.round(Math.sin(t * 1.4 + y * 1.7 + seed) * (0.6 + d * 0.5));
      for (let x = x0 + d; x <= x1 - d; x++) {
        if (noise(x * 0.6 + t * 0.4, y * 1.3 + seed) < 0.3 + d * 0.1) continue;
        const k = y * COLS + clamp(x + sh, 0, COLS - 1), m = 0.38 + d * 0.12;
        f.r[k] *= m; f.g[k] *= m; f.b[k] *= m;
      }
    }
  }

  function glow(x, y, c, r, amt) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || xx >= COLS || yy < 0 || yy >= ROWS) continue;
      const g = amt * Math.exp(-(dx * dx + dy * dy) / (r * r * 0.35));
      const k = yy * COLS + xx;
      f.r[k] += (c[0] - f.r[k]) * g * 0.6; f.g[k] += (c[1] - f.g[k]) * g * 0.6; f.b[k] += (c[2] - f.b[k]) * g * 0.6;
      f.l[k] = Math.min(1, f.l[k] + g * 0.22);
    }
  }

  function frame(t, px) {
    if (!built) build();

    // ── Sky with slowly drifting cloud ──
    const off = (t * 0.22 + 150) % CW, o0 = Math.floor(off), of = off - o0;
    for (let y = 0; y < HY; y++) {
      const body = bodyC[y], under = underC[y], row = y * CW, v = y / (HY - 1);
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        let r = sky.r[k], g = sky.g[k], b = sky.b[k], l = sky.l[k];
        if (!landMask[k]) {
          const a = row + (x + o0) % CW, a2 = row + (x + o0 + 1) % CW;
          let d = cd[a] + (cd[a2] - cd[a]) * of;
          if (d > 0.02) {
            const u = cu[a] + (cu[a2] - cu[a]) * of, w = hot[x];
            const onSun = l > 0.99 ? 0.45 : 1;
            d *= onSun * 0.9;
            const lit = u * (0.3 + 0.7 * w);
            // Bellies go from rose to gold as they near the sun.
            const ur = under[0] + (255 - under[0]) * w * v * 0.5, ug = under[1] + (214 - under[1]) * w * v * 0.6, ub = under[2] + (140 - under[2]) * w * v * 0.4;
            const cr = body[0] + (ur - body[0]) * lit, cg = body[1] + (ug - body[1]) * lit, cb = body[2] + (ub - body[2]) * lit;
            r += (cr - r) * d; g += (cg - g) * d; b += (cb - b) * d;
            l = l * (1 - d * 0.35) + d * (0.12 + lit * 0.7);
          }
        }
        f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l;
      }
    }
    // Birds heading home across the glow.
    for (let i = 0; i < 3; i++) {
      const span = COLS + 40;
      const bx = Math.round(COLS + 20 - ((t * (1.5 + i * 0.25) + 150 + i * 17) % span));
      const by = Math.round(27 + i * 5 + Math.sin(t * 0.3 + i * 2) * 2.5 - (i === 1 ? 9 : 0));
      const flap = Math.sin(t * 4.2 + i * 1.9);
      const tipY = flap > 0.35 ? -1 : flap < -0.35 ? 1 : 0;
      f.set(bx, by, SIL, 0.8);
      f.set(bx - 1, by + (tipY < 0 ? -1 : 0), SIL, 0.75); f.set(bx + 1, by + (tipY < 0 ? -1 : 0), SIL, 0.75);
      f.set(bx - 2, by + tipY, SIL, 0.65); f.set(bx + 2, by + tipY, SIL, 0.65);
      if (i === 0) { f.set(bx - 3, by + tipY, SIL, 0.5); f.set(bx + 3, by + tipY, SIL, 0.5); }
    }

    // ── Sea: mirror of the sky, swell, sun glitter, and the swash on the beach ──
    for (let x = 118; x < COLS; x++) front[x] = base[x] + 3.1 + 2.7 * Math.sin(t * 0.5 + x * 0.03) + 0.7 * Math.sin(t * 1.25 + x * 0.11);
    for (let y = HY; y < ROWS; y++) {
      const dy = y - HY, d = dy / (ROWS - HY);
      const sy = Math.max(0, HY - 1 - Math.floor(dy * 0.95));
      const ph = 30 * Math.log(1 + dy * 0.2) - t * 0.85;
      const keep = 0.94 - 0.3 * d, pw = 4.5 + d * 36;
      const srow = sy * COLS, v = sy / (HY - 1);
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        const fr = x >= 118 ? front[x] : 999;
        if (y >= fr) {
          // Sand, wet and glossy where the last wave reached.
          let r = beach.r[k], g = beach.g[k], b = beach.b[k], l = beach.l[k];
          const wet = smooth(base[x] + 9.5, base[x] + 6, y), gloss = smooth(4, 0, y - fr);
          const w = hot[x] * (0.35 * wet + 0.5 * gloss);
          r = r * (1 - 0.3 * wet) + (SAND_WET[0] - r) * w; g = g * (1 - 0.3 * wet) + (SAND_WET[1] - g) * w; b = b * (1 - 0.25 * wet) + (SAND_WET[2] - b) * w;
          f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l + gloss * 0.25 + wet * 0.05;
          continue;
        }
        const rip = Math.sin(y * 1.7 + t * 1.4 + x * 0.09) * (0.4 + d * 3) + Math.sin(y * 0.6 - t * 0.9 + x * 0.045) * d * 2.4;
        let sx = Math.round(x + rip); sx = sx < 0 ? 0 : sx >= COLS ? COLS - 1 : sx;
        const m = srow + sx;
        const band = 0.5 + 0.5 * Math.sin(ph + x * 0.03 + Math.sin(x * 0.021 + y * 0.31) * 1.3);
        const kb = keep * (0.78 + 0.22 * band);
        let r = WATER[0] + (f.r[m] - WATER[0]) * kb, g = WATER[1] + (f.g[m] - WATER[1]) * kb, b = WATER[2] + (f.b[m] - WATER[2]) * kb;
        let l = (0.1 + f.l[m] * 0.9) * (0.62 + 0.38 * band) * (1 - 0.22 * d);

        // The sun's path, breaking up on the swell as it nears the beach.
        const path = Math.exp(-(((x - SUNX) / pw) ** 2));
        if (path > 0.02) {
          const spark = smooth(0.50 - 0.25 * path * (1 - d), 0.76, noise(x * 0.5 + t * 0.5, y * 1.9 - t * 1.8));
          const gl = path * spark;
          if (gl > 0.04) {
            const e = Math.min(1, d * 0.7 + (1 - path) * 0.6);
            r += (GLINT[0] + (GLINT_DEEP[0] - GLINT[0]) * e - r) * gl; g += (GLINT[1] + (GLINT_DEEP[1] - GLINT[1]) * e - g) * gl; b += (GLINT[2] + (GLINT_DEEP[2] - GLINT[2]) * e - b) * gl;
            l = Math.max(l, gl);
          }
        }
        // Stray glints on the sunward half.
        const stray = hot[x] * smooth(0.84, 0.94, noise(x * 0.7 - t * 0.3, y * 2.3 + t * 1.1));
        if (stray > 0.05) { r += (255 - r) * stray * 0.5; g += (170 - g) * stray * 0.5; b += (110 - b) * stray * 0.4; l = Math.max(l, stray * 0.7); }

        if (x >= 118) {
          const ds = base[x] - y;
          if (ds < 14) {
            // Shallows over sand, a small wave running in, lace and the foam edge.
            const sh = smooth(14, 0, ds) * 0.32;
            r += (SHALLOW[0] - r) * sh; g += (SHALLOW[1] - g) * sh; b += (SHALLOW[2] - b) * sh;
            for (let wv = 0; wv < 2; wv++) {
              const p = (t * 0.085 + wv * 0.5 + noise(x * 0.018, wv * 7) * 0.35) % 1;
              const yc = base[x] - 12 + 12.5 * p, dd = y - yc;
              if (dd > -1.6 && dd < 0.9) {
                const crest = Math.sin(Math.PI * p) * (dd > -0.6 ? 1 : 0.45) * (0.55 + 0.45 * noise(x * 0.3 + wv * 9, t * 0.6));
                r += (FOAM[0] - r) * crest * 0.75; g += (FOAM[1] - g) * crest * 0.75; b += (FOAM[2] - b) * crest * 0.75;
                l = Math.max(l, crest * 0.9);
              } else if (dd >= 0.9 && dd < 2.5) { r *= 0.8; g *= 0.82; b *= 0.85; }
            }
          }
          const df = fr - y;
          if (df < 8) {
            const lace = smooth(0.55, 0.78, noise(x * 0.55 + t * 0.15, (y - fr) * 0.9 + x * 0.1)) * smooth(6, 0.5, df) * 0.6;
            const edge = df < 1.5 ? 1 : lace;
            r += (FOAM[0] - r) * edge * 0.92; g += (FOAM[1] - g) * edge * 0.92; b += (FOAM[2] - b) * edge * 0.92;
            l = Math.max(l, df < 1.5 ? 0.95 : lace * 0.85);
          }
        }
        f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l < 0.08 ? 0.08 : l;
      }
    }

    for (const s of stars) {
      const k = s.y * COLS + s.x;
      if (f.l[k] > 0.26) continue;
      f.r[k] = 226; f.g[k] = 224; f.b[k] = 255; f.l[k] = s.m * (0.65 + 0.35 * Math.sin(t * s.s + s.p));
    }

    // ── Boats at anchor ──
    jukung(t, 60, 66, 11, -1, 1.3, false);
    jukung(t, 136, 72, 23, -1, 4.1, true);
    jukung(t, 170, 80, 35, 1, 2.2, false);
    const by = 69 + (Math.sin(t * 0.6 + 5) > 0.5 ? -1 : 0);
    stamp(f, 109, by - DIVEBOAT.length + 1, DIVEBOAT, {
      c: [hex('#3a2038'), 0.85], '|': [SIL, 0.6], o: [hex('#c9a13a'), 0.7], h: [hex('#c79aa0'), 0.85], s: [hex('#4a2c44'), 0.85],
      b: [SIL, 0.7], '*': [BULB, 0.55 + 0.3 * Math.sin(t * 2.1)],
    });
    darken(110, 127, by + 1, 2, t, 8);

    // ── Swing: frame is static, the seat drifts on its ropes ──
    const sw = Math.sin(t * 0.9) * 1.6;
    for (let y = 91; y <= 101; y++) {
      const u = (y - 90) / 11, dx = Math.round(sw * u * u);
      f.set(153 + dx, y, hex('#5a3524'), 0.4); f.set(160 + dx, y, hex('#7a4526'), 0.4);
    }
    for (let x = 152; x <= 161; x++) f.set(x + Math.round(sw), 102, mix(hex('#6a3a22'), RIM, x > 157 ? 0.7 : 0.25), 0.9);
    darken(147, 150, 107, 5, t, 3); darken(163, 166, 107, 5, t, 6);

    // ── Palms behind the bar, then everything static in the foreground ──
    palm(t, 262, 100, 220, 29, 12, 24, 1);
    palm(t, 292, 100, 274, 19, 7, 24, 2);
    for (let y = 40; y < ROWS; y++) for (let x = 140; x < COLS; x++) {
      const k = y * COLS + x;
      if (near.l[k] > 0) {
        f.r[k] = near.r[k]; f.g[k] = near.g[k]; f.b[k] = near.b[k]; f.l[k] = near.l[k];
      }
    }

    // Lanterns and festoon bulbs.
    for (let i = 0; i < lamps.length; i++) {
      const [lx, ly] = lamps[i];
      const fl = 0.88 + 0.08 * Math.sin(t * 6.3 + i * 2.1) + 0.04 * Math.sin(t * 13.7 + i);
      glow(lx, ly, LAMP, 5, 0.5 * fl);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) f.set(lx + dx, ly + dy, dx === 0 && dy === 0 ? BULB_HOT : mix(LAMP, BULB_HOT, 0.3 * fl), dx === 0 ? fl : 0.85 * fl);
      f.set(lx, ly - 2, WOOD, 0.6);
    }
    for (const bl of bulbs) {
      const tw = 0.78 + 0.22 * Math.sin(t * 2.6 + bl.p) * Math.sin(t * 0.9 + bl.p * 0.37);
      glow(bl.x, bl.y, BULB, 2, 0.32 * tw);
      f.set(bl.x, bl.y, mix(BULB, BULB_HOT, tw), tw);
    }
    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 18, ground: '#07060f', still: 6, frame };
}
