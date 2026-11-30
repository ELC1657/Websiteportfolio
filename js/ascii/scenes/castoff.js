// Cast Off: a container ship ploughing through a heavy swell at dusk. A
// lighthouse sweeps from its rock, a rescue helicopter holds a searchlight on
// a lifeboat, torn cloud runs past a veiled moon.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth } from '../kit.js';

const COLS = 200, ROWS = 112;
const HY = 48;                 // first sea row (the horizon)
const WL = 73;                 // screen row of the ship's design waterline
const SX0 = 56, SW = 88, SH = 34, DWL = 3; // ship sprite: stern column, size, waterline height above keel
const MX = 124, MY = 12, MR = 4.6;         // moon
const LX = 22, LY = HY - 17;               // lighthouse lantern

const SKY_TOP = hex('#04070f'), SKY_MID = hex('#0a1629'), SKY_LOW = hex('#1b3a5c'), EMBER = hex('#a8584a');
const CLD_DARK = hex('#303d5c'), CLD_LIT = hex('#a3b4d6'), MOON = hex('#f1ecd6');
const SEA_DEEP = hex('#04111f'), SEA_MID = hex('#0c3550'), SEA_LIT = hex('#23788a'), SEA_CREST = hex('#8fd0d2');
const FOAM = hex('#e6f3f5'), SEA_HAZE = hex('#16304a');
const WARM = hex('#ffd38a'), BEAM = hex('#ffe7ad'), BOLT = hex('#b4c4ff'), SPOT = hex('#d8f0ff');
const ORANGE = hex('#ff7a1c'), RED = hex('#ff3b30'), GREEN = hex('#35e07a'), WHITE = hex('#f4f7ff');

// Travelling wave trains: [direction x, direction z, wavelength, amplitude, angular speed].
const WAVES = [
  [-0.80, -0.60, 18.0, 1.00, 1.15],
  [-0.97, 0.24, 11.0, 0.55, 1.50],
  [-0.35, -0.94, 8.0, 0.42, 1.75],
  [-0.62, -0.78, 4.6, 0.19, 2.30],
  [-0.92, 0.39, 2.9, 0.10, 2.90],
  [-0.20, -0.98, 2.1, 0.06, 3.40],
];
const NW = WAVES.length, SHARP = 0.35;

const TS = 1024 / (Math.PI * 2);
const SIN = new Float32Array(1024);
for (let i = 0; i < 1024; i++) SIN[i] = Math.sin(i / TS);

const CONTAINER = ['#a8382c', '#2f5fa8', '#2f7d54', '#d9772b', '#cfd6dc', '#74303f', '#2a8c94', '#c9a63a', '#a8382c', '#2f5fa8', '#3d4c68']
  .map(hex);

export default function castoff() {
  const f = new Layer(COLS, ROWS);
  const sky = new Layer(COLS, HY);            // static sky gradient, moon, rock, lighthouse
  const ship = new Layer(SW, SH);
  const solid = new Uint8Array(COLS * HY);    // sky cells covered by something static
  const moonGlow = new Float32Array(COLS * HY), emberGlow = new Float32Array(COLS * HY);
  const dens = new Float32Array(COLS * HY);
  const CW = 512;
  const cloudA = new Float32Array(CW * HY), cloudB = new Float32Array(CW * HY), cloudProf = new Float32Array(HY);
  const TEX = new Float32Array(256 * 256);    // tileable foam noise
  const SR = ROWS - HY;
  const wStep = new Float32Array(SR * NW), wBase = new Float32Array(SR * NW), wAmp = new Float32Array(SR * NW);
  const wGx = new Float32Array(SR * NW), wGz = new Float32Array(SR * NW);
  const rowXs = new Float32Array(SR), rowWz = new Float32Array(SR), rowHaze = new Float32Array(SR), rowNorm = new Float32Array(SR);
  const hWL = new Float32Array(COLS);         // wave height along the ship's row
  const colRefl = new Float32Array(SW);       // lit-window weight per ship column, for reflections
  let stars = [], shipLights = [], built = false;

  function build() {
    built = true;

    // ── Foam texture, blended across its edges so it tiles ──
    {
      const N = 256, g = (x, y) => fbm(x * 0.11, y * 0.11, 4);
      let lo = 1, hi = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N;
        const val = (g(x, y) * (1 - u) + g(x - N, y) * u) * (1 - v) + (g(x, y - N) * (1 - u) + g(x - N, y - N) * u) * v;
        TEX[y * N + x] = val; if (val < lo) lo = val; if (val > hi) hi = val;
      }
      for (let i = 0; i < TEX.length; i++) TEX[i] = (TEX[i] - lo) / (hi - lo);
    }

    // ── Cloud textures: torn masses and faster wisps, tileable in x ──
    {
      const a = (x, y) => { const r = 1 - Math.abs(2 * fbm(x * 0.021, y * 0.075 + 4, 4) - 1); return 0.55 * fbm(x * 0.013 + 9, y * 0.05, 3) + 0.45 * r; };
      const b = (x, y) => 1 - Math.abs(2 * fbm(x * 0.05 + 31, y * 0.16 + 7, 4) - 1);
      for (let y = 0; y < HY; y++) {
        for (let x = 0; x < CW; x++) {
          const u = smooth(CW - 96, CW, x);
          cloudA[y * CW + x] = a(x, y) * (1 - u) + a(x - CW, y) * u;
          cloudB[y * CW + x] = b(x, y) * (1 - u) + b(x - CW, y) * u;
        }
        // Heavier overhead, a clearer band low down, a bank on the horizon.
        const v = y / HY;
        cloudProf[y] = 0.88 - 0.44 * smooth(0.25, 0.8, v) + 0.35 * smooth(0.82, 1, v);
      }
    }

    // ── Static sky: gradient, dusk ember in the west, moon ──
    for (let y = 0; y < HY; y++) {
      const v = y / (HY - 1);
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        let c = v < 0.55 ? mix(SKY_TOP, SKY_MID, v / 0.55) : mix(SKY_MID, SKY_LOW, ((v - 0.55) / 0.45) ** 1.3);
        const em = Math.exp(-(((x - 18) / 70) ** 2)) * smooth(0.5, 1, v) ** 2;
        c = mix(c, EMBER, em * 0.7);
        emberGlow[k] = em;
        const d = Math.hypot(x - MX, (y - MY) * 1.15);
        const mg = Math.exp(-Math.max(0, d - MR) / 16);
        moonGlow[k] = mg;
        c = mix(c, hex('#31486f'), mg * 0.7);
        let l = 0.1 + 0.08 * v + 0.2 * em + 0.24 * mg;
        if (d < MR) {
          const mare = smooth(0.48, 0.66, fbm((x - MX) * 0.3 + 4, (y - MY) * 0.3 + 2, 3));
          c = mix(MOON, hex('#b9b294'), mare * 0.8);
          l = 1 - 0.3 * smooth(MR - 1.5, MR, d) - 0.12 * mare;
        }
        sky.set(x, y, c, l);
      }
    }

    // ── Lighthouse rock and tower ──
    for (let x = 6; x <= 41; x++) {
      const u = (x - 6) / 35;
      const top = Math.round(Math.sin(u * Math.PI) ** 0.7 * 3.2 + 2.2 * noise(x * 0.33, 7.1) - 0.6 + (Math.abs(x - LX) < 5 ? 1.4 : 0));
      for (let a = 1; a <= top; a++) {
        const y = HY - a, tex = noise(x * 0.7, a * 0.9);
        const edge = a === top ? 0.35 : 0;
        sky.set(x, y, mix(hex('#0a0f1a'), hex('#39384a'), tex * 0.5 + edge), 0.42 + 0.2 * tex + edge * 0.3);
        solid[y * COLS + x] = 1;
      }
    }
    const put = (x, y, c, l) => { sky.set(x, y, c, l); if (y >= 0 && y < HY && x >= 0 && x < COLS) solid[y * COLS + x] = 1; };
    for (let y = LY + 2; y < HY - 3; y++) {
      const band = ((y - LY) >> 1) % 2 === 1;
      const w = y > HY - 10 ? 4 : 2;                             // tower steps out towards its base
      for (let i = 0; i < w; i++) {
        const x = LX - (w > 2 ? 1 : 0) + i;
        const shade = i === w - 1 ? 0.62 : 1;
        put(x, y, band ? [200 * shade, 52 * shade, 44 * shade] : [214 * shade, 220 * shade, 232 * shade], 0.82);
      }
    }
    for (let x = LX - 1; x <= LX + 2; x++) put(x, LY + 1, hex('#5d6478'), 0.7);   // gallery
    put(LX, LY - 1, hex('#2c3142'), 0.6); put(LX + 1, LY - 1, hex('#2c3142'), 0.6); // cap
    put(LX, LY, WARM, 1); put(LX + 1, LY, WARM, 1);                             // lantern, relit each frame
    // Keeper's cottage.
    for (let x = LX + 5; x <= LX + 9; x++) { put(x, HY - 5, hex('#9aa3b6'), 0.6); put(x, HY - 6, hex('#5a3136'), 0.55); }
    put(LX + 7, HY - 5, WARM, 0.9);

    stars = [];
    for (let i = 0; i < 260; i++) {
      const x = Math.floor(hash(i, 1) * COLS), y = Math.floor(hash(i, 2) ** 1.2 * (HY - 6));
      if (solid[y * COLS + x] || Math.hypot(x - MX, y - MY) < MR + 2) continue;
      const m = hash(i, 4);
      stars.push({ k: y * COLS + x, p: hash(i, 3) * 6.28, s: 0.7 + hash(i, 6) * 2.2, m, c: hash(i, 8) > 0.6 ? hex('#cfe0ff') : hex('#f2eedc') });
    }

    // ── Sea projection: per-row wave coefficients ──
    for (let r = 0; r < SR; r++) {
      const dy = r + 0.5, d = 40 / (dy + 4);
      const xs = d * 0.4, wz = d * 35, dz = 40 * 35 / ((dy + 4) ** 2);
      rowXs[r] = xs; rowWz[r] = wz; rowHaze[r] = smooth(16, 0, dy);
      let tot = 0;
      for (let i = 0; i < NW; i++) {
        const [dx, dzz, lam, a] = WAVES[i];
        const kk = Math.PI * 2 / lam, kx = kk * dx, kz = kk * dzz;
        // Fade a train out once it is finer than the grid can carry.
        const cells = Math.PI * 2 / (Math.abs(kx) * xs + 1e-6), rws = Math.PI * 2 / (Math.abs(kz) * dz + 1e-6);
        const fade = Math.max(smooth(2.2, 5, cells) * smooth(1.2, 3.5, rws), smooth(2.6, 6, rws));
        const j = r * NW + i;
        wStep[j] = kx * xs; wBase[j] = kz * wz - kx * 100 * xs;
        wAmp[j] = a * fade; wGx[j] = a * fade * kx; wGz[j] = a * fade * kz;
        tot += a * fade;
      }
      rowNorm[r] = 1 / (tot + 0.35);
    }

    buildShip();
  }

  // The ship, bow to the right, painted once into its own layer.
  function buildShip() {
    const P = (x, h, c, l = 1) => ship.set(x, SH - 1 - h, c, l);
    const HULL = hex('#2a3552'), HULL_HI = hex('#4d5c80'), ANTI = hex('#7c2722'), BOOT = hex('#d8392d');
    const SUPER = hex('#dbe3ee'), SUPER_SH = hex('#8f9cb6'), GLASS = hex('#1c2740'), STEEL = hex('#6a758c');
    const FUN = hex('#1b2848'), CRANE = hex('#b8962f'), CRANE_SH = hex('#74591c');

    // Hull: counter stern, raked and flared stem, bulbous bow below the waterline.
    const xEnd = [81, 84, 85, 84, 82, 82, 83, 84, 85, 85, 86, 87];
    for (let h = 0; h <= 11; h++) {
      const x0 = h >= 10 ? 74 : h >= 6 ? 0 : h === 5 ? 1 : h === 4 ? 2 : 4;
      for (let x = x0; x <= xEnd[h]; x++) {
        if (h < 4) P(x, h, mix(ANTI, hex('#4a1a1a'), 0.5 * noise(x * 0.6, h * 1.3)), 0.78);
        else if (h === 4) P(x, h, BOOT, 0.95);
        else {
          const seam = x % 9 === 4 ? 0.14 : 0, rust = hash(x, 91) < 0.12 && h < 8 ? 0.22 : 0;
          const flare = smooth(66, 86, x) * 0.3;
          const top = (h === 9 && x < 74) || h === 11;
          let c = mix(HULL, HULL_HI, clamp((h - 5) * 0.11 + flare - seam + (top ? 0.75 : 0)));
          if (rust) c = mix(c, hex('#6b3a2a'), 0.6);
          P(x, h, c, top ? 0.82 : 0.66 + 0.04 * (h - 5) - seam * 0.5);
        }
      }
    }
    P(83, 8, STEEL, 0.5); P(83, 7, hex('#141a2a'), 0.5);                 // hawse pipe and anchor

    // Funnel, aft of the house.
    for (let h = 10; h <= 19; h++) for (let x = 3; x <= 7; x++) {
      let c = mix(FUN, hex('#31456f'), (x - 3) / 4 * 0.7);
      if (h >= 15 && h <= 17) c = h === 16 ? hex('#f1f1ea') : hex('#e2742a');
      if (h === 19) c = hex('#0b0d14');
      P(x, h, c, 0.78);
    }
    P(4, 20, hex('#0b0d14'), 0.6); P(6, 20, hex('#0b0d14'), 0.6);
    // Free-fall lifeboat on the stern, with its davit.
    for (const [x, h] of [[0, 11], [1, 11], [2, 11], [1, 12], [2, 12], [0, 10], [1, 10], [2, 10]]) P(x, h, h === 10 ? STEEL : ORANGE, h === 10 ? 0.5 : 0.95);

    // Accommodation block: decks of windows, bridge with wings on top.
    for (let h = 10; h <= 21; h++) for (let x = 9; x <= 21; x++) {
      const win = h % 2 === 1 && x % 2 === 0 && x > 9 && x < 21;
      if (win) {
        const on = hash(x * 5, h * 11) < 0.62;
        P(x, h, on ? WARM : GLASS, on ? 1 : 0.55);
        if (on) colRefl[x] += 1;
      } else {
        const sh = x === 9 ? 0.75 : x === 21 ? 0.3 : h % 2 === 0 ? 0.32 : 0.05;
        P(x, h, mix(SUPER, SUPER_SH, sh), 0.84 - sh * 0.2);
      }
    }
    for (let x = 7; x <= 23; x++) {
      P(x, 22, x % 4 === 3 ? SUPER_SH : hex('#8fe3d0'), x % 4 === 3 ? 0.7 : 0.8);   // bridge windows, dim instrument glow
      P(x, 23, SUPER, 0.88);
    }
    colRefl[15] += 1.5;
    for (let x = 10; x <= 20; x += 2) P(x, 24, STEEL, 0.42);                       // monkey island rail
    for (let h = 24; h <= 30; h++) P(16, h, hex('#b9c2d2'), 0.6);                   // main mast
    for (let x = 14; x <= 18; x++) P(x, 28, hex('#b9c2d2'), 0.55);
    P(12, 25, STEEL, 0.6); P(13, 25, STEEL, 0.6);                                   // radar pedestal, scanner drawn per frame

    // Container stacks: bays of two forty-footers, four cells each.
    const bays = [[25, 6], [34, 7], [45, 7], [54, 6], [65, 5]];
    for (const [bx, tiers] of bays) for (let col = 0; col < 2; col++) {
      const n = tiers - (hash(bx + col, 17) < 0.35 ? 1 : 0);
      for (let tier = 0; tier < n; tier++) {
        const split = hash(bx * 3 + col, tier * 7 + 1) < 0.22;                      // sometimes two twenty-footers
        for (let i = 0; i < 4; i++) {
          const id = split ? (i >> 1) : 0;
          const c = CONTAINER[Math.floor(hash(bx * 13 + col * 5 + id * 3, tier * 29 + 3) * CONTAINER.length)];
          const end = i === 3 || (split && i === 1) ? 0.62 : 1;                      // door end reads as a seam
          const lit = (0.78 + 0.22 * hash(bx + col + i, tier)) * end * (1 - 0.18 * smooth(30, 72, bx)) * (tier === n - 1 ? 1.12 : 1);
          P(bx + col * 4 + i, 10 + tier, [c[0] * lit * 1.18, c[1] * lit * 1.18, c[2] * lit * 1.18], 0.97);
        }
      }
    }
    for (const x of [33, 53]) for (let h = 10; h <= 14; h++) P(x, h, STEEL, 0.4);  // lashing bridges
    for (let x = 22; x <= 24; x++) P(x, 10, STEEL, 0.45);

    // Deck cranes: pedestal, cab, jib stowed over the next bay.
    for (const cx of [43, 63]) {
      for (let h = 10; h <= 18; h++) { P(cx, h, CRANE, 0.7); P(cx + 1, h, CRANE_SH, 0.6); }
      for (let x = cx - 1; x <= cx + 1; x++) for (let h = 19; h <= 20; h++) P(x, h, x === cx + 1 ? CRANE_SH : CRANE, 0.85);
      P(cx, 20, hex('#9fe0ff'), 0.7);
      const len = cx === 43 ? 14 : 12;
      for (let i = 0; i <= len; i++) P(cx + 2 + i, 20 + Math.floor(i / 5), i % 3 === 2 ? CRANE_SH : CRANE, 0.55);
      for (let h = 17 + (cx === 43 ? 1 : 0); h < 20 + Math.floor((len - 1) / 5); h++) P(cx + 1 + len, h, STEEL, 0.34); // hoist wire
      shipLights.push({ x: cx + 2 + len, h: 21 + Math.floor(len / 5), c: RED, blink: 1.1, ph: cx * 0.1 });
    }

    // Forecastle: windlass, foremast.
    P(77, 12, STEEL, 0.55); P(78, 12, STEEL, 0.55); P(84, 12, STEEL, 0.5);
    for (let h = 12; h <= 18; h++) P(81, h, hex('#b9c2d2'), 0.55);

    shipLights.push({ x: 16, h: 31, c: WHITE, blink: 0 }, { x: 81, h: 19, c: WHITE, blink: 0 },
      { x: 24, h: 22, c: GREEN, blink: 0 }, { x: 14, h: 29, c: RED, blink: 0 }, { x: 18, h: 29, c: GREEN, blink: 0 },
      { x: 5, h: 21, c: RED, blink: 1.6, ph: 2 }, { x: 0, h: 13, c: WHITE, blink: 0, dim: 0.75 });
    for (const x of [26, 38, 50, 60, 70]) colRefl[x] += 0.35;
  }

  // Height of the long swell under the ship at screen column x.
  function swell(x, t) {
    const j = (WL - HY) * NW;
    let h = 0;
    for (let i = 0; i < 2; i++) h += WAVES[i][3] * Math.sin(wBase[j + i] + wStep[j + i] * x - WAVES[i][4] * t);
    return h;
  }
  const bowH = t => swell(SX0 + 68, t), sternH = t => swell(SX0 + 18, t);

  // Blend a cell towards a colour, raising its level.
  function blend(x, y, c, a, l) {
    x |= 0; y |= 0;
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS || a <= 0) return;
    if (a > 1) a = 1;
    const k = y * COLS + x;
    f.r[k] += (c[0] - f.r[k]) * a; f.g[k] += (c[1] - f.g[k]) * a; f.b[k] += (c[2] - f.b[k]) * a;
    if (l > f.l[k]) f.l[k] += (l - f.l[k]) * a;
  }
  function glow(x, y, c, a) {
    x |= 0; y |= 0;
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
    const k = y * COLS + x;
    f.r[k] += c[0] * a; f.g[k] += c[1] * a; f.b[k] += c[2] * a; f.l[k] = Math.min(1, f.l[k] + a * 0.45);
  }
  const tex = (u, v) => TEX[((v & 255) << 8) | (u & 255)];

  function frame(t, px) {
    if (!built) build();

    // ── Sky: cloud density first, then shade it ──
    const offA = t * 0.9 + 40, offB = t * 2.1 + 200;
    const ia = Math.floor(offA), fa = offA - ia, ib = Math.floor(offB), fb = offB - ib;
    // Lightning inside the cloud, now and then.
    const LP = 8.5, ln = Math.floor(t / LP), lu = t - ln * LP - (1.5 + hash(ln, 21) * 5);
    let bolt = 0;
    if (hash(ln, 7) < 0.8 && lu > 0 && lu < 0.9) bolt = Math.max(Math.exp(-lu * 10), lu > 0.2 ? 0.75 * Math.exp(-(lu - 0.2) * 13) : 0, lu > 0.46 ? 0.4 * Math.exp(-(lu - 0.46) * 9) : 0);
    const bcx = 45 + hash(ln, 3) * 130, bcy = 5 + hash(ln, 5) * 15;

    for (let y = 0; y < HY; y++) {
      const ra = y * CW, prof = cloudProf[y];
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        const xa = (x + ia) & 511, xb = (x + ib) & 511;
        const a = cloudA[ra + xa] * (1 - fa) + cloudA[ra + ((xa + 1) & 511)] * fa;
        const b = cloudB[ra + xb] * (1 - fb) + cloudB[ra + ((xb + 1) & 511)] * fb;
        let d = ((a * 0.64 + b * 0.36) * prof - 0.34) / 0.2;
        d = d < 0 ? 0 : d > 1 ? 1 : d;
        dens[k] = d * d * (3 - 2 * d);
      }
    }
    for (let y = 0; y < HY; y++) {
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        if (solid[k]) { f.r[k] = sky.r[k]; f.g[k] = sky.g[k]; f.b[k] = sky.b[k]; f.l[k] = sky.l[k]; continue; }
        const d = dens[k], mg = moonGlow[k], em = emberGlow[k];
        // Rim light: cloud thinner towards the moon than here catches it.
        const sx = x + (x < MX ? 2 : -2), sy = y + (y < MY ? 1 : -2);
        const toward = sy >= 0 && sy < HY && sx >= 0 && sx < COLS ? dens[sy * COLS + sx] : 0;
        let rim = (d - toward) * 3; rim = rim < 0 ? 0 : rim > 1 ? 1 : rim;
        const lit = rim * (0.25 + 0.75 * mg) + mg * 0.35 * (1 - d * 0.5);
        const under = em * 0.75;                                   // ember under-light in the west
        let cr = CLD_DARK[0] + (CLD_LIT[0] - CLD_DARK[0]) * lit + (EMBER[0] - CLD_DARK[0]) * under;
        let cg = CLD_DARK[1] + (CLD_LIT[1] - CLD_DARK[1]) * lit + (EMBER[1] - CLD_DARK[1]) * under * 0.8;
        let cb = CLD_DARK[2] + (CLD_LIT[2] - CLD_DARK[2]) * lit + (EMBER[2] - CLD_DARK[2]) * under * 0.7;
        const cov = d * (sky.l[k] > 0.6 ? 0.55 : 0.92);
        let r = sky.r[k] + (cr - sky.r[k]) * cov, g = sky.g[k] + (cg - sky.g[k]) * cov, bl = sky.b[k] + (cb - sky.b[k]) * cov;
        let l = sky.l[k] * (1 - cov * 0.5) + d * (0.32 + 0.45 * lit + 0.14 * under);
        if (bolt > 0) {
          const e = bolt * 0.8 * Math.exp(-(((x - bcx) / 17) ** 2) - ((y - bcy) / 7) ** 2) * (0.14 + 0.75 * d);
          r += BOLT[0] * e; g += BOLT[1] * e; bl += BOLT[2] * e; l += e * 0.5;
        }
        f.r[k] = r; f.g[k] = g; f.b[k] = bl; f.l[k] = l > 1 ? 1 : l;
      }
    }
    for (const s of stars) {
      if (dens[s.k] > 0.1) continue;
      const tw = 0.6 + 0.4 * Math.sin(t * s.s + s.p), a = 1 - dens[s.k] * 10;
      f.r[s.k] = s.c[0]; f.g[s.k] = s.c[1]; f.b[s.k] = s.c[2]; f.l[s.k] = Math.max(f.l[s.k], (0.14 + 0.6 * s.m ** 3) * tw * a);
    }

    // ── Lighthouse: two opposed beams turning, a flash when one faces us ──
    const la = t * 0.75;
    const flash = Math.abs(Math.sin(la)) ** 14;
    for (let bm = 0; bm < 2; bm++) {
      const ang = la + bm * Math.PI, c = Math.cos(ang), s = Math.sin(ang);
      const dir = c > 0 ? 1 : -1, ac = Math.abs(c);
      const len = 14 + 150 * ac, power = (s > 0 ? 1.0 : 0.62) * (0.45 + 0.55 * ac) + (s > 0 ? 0.4 * (1 - ac) : 0);
      for (let i = 1; i < len; i++) {
        const x = LX + (dir > 0 ? 1 : 0) + dir * i;
        if (x < 0 || x >= COLS) break;
        const w = 0.6 + i * (0.045 + 0.06 * (1 - ac)), cy = LY - i * 0.035;
        const fall = power * (1 - i / len) ** 0.7;
        for (let y = Math.floor(cy - w); y <= Math.ceil(cy + w); y++) {
          if (y < 0 || y >= HY) continue;
          const k = y * COLS + x;
          if (solid[k]) continue;
          const e = fall * clamp(1 - Math.abs(y - cy) / (w + 0.6)) * (0.55 + 0.9 * dens[k]);
          f.r[k] += BEAM[0] * e; f.g[k] += BEAM[1] * e; f.b[k] += BEAM[2] * e; f.l[k] = Math.min(1, f.l[k] + e * 0.55);
        }
      }
    }
    for (let y = LY - 7; y <= LY + 7; y++) for (let x = LX - 9; x <= LX + 10; x++) {
      const d = Math.hypot(x - LX - 0.5, (y - LY) * 1.3);
      const e = (0.2 + 0.9 * flash) * Math.exp(-d / (1.3 + 2.6 * flash));
      if (e > 0.02 && y < HY) glow(x, y, BEAM, e);
    }
    glow(LX, LY, WHITE, 0.6); glow(LX + 1, LY, WHITE, 0.6);

    // ── Helicopter position and the lifeboat it is holding its light on ──
    const hx = 171 + 3.2 * Math.sin(t * 0.21), hy = 22 + 1.4 * Math.sin(t * 0.33 + 1);
    const boatRow = HY + 12;
    const bxF = 163 + 1.5 * Math.sin(t * 0.17);
    const spx = bxF + 2.5 + 2.2 * Math.sin(t * 0.5), spy = boatRow + 0.5;   // where the searchlight lands

    // ── Sea ──
    const pr = [0, 0, 0, 0, 0, 0], drift = t * 4;
    for (let r = 0; r < SR; r++) {
      const y = HY + r, j = r * NW;
      for (let i = 0; i < NW; i++) pr[i] = (wBase[j + i] - WAVES[i][4] * t) * TS + 4096 * TS * 6.283185307;
      const xs = rowXs[r], haze = rowHaze[r], norm = rowNorm[r];
      const tu = xs * 7, tv = (rowWz[r] * 16) | 0, tv2 = (rowWz[r] * 2.3 + 77) | 0;
      const pathW = 4 + r * 0.3, isWL = y === WL;
      const spotRy = 1.6 + r * 0.05, foamFar = 0.5 + 0.5 * smooth(8, 36, r);
      for (let x = 0; x < COLS; x++) {
        let h = 0, gx = 0, gz = 0;
        for (let i = 0; i < NW; i++) {
          const p = (pr[i] + wStep[j + i] * x * TS) | 0;
          const s = SIN[p & 1023], c = SIN[(p + 256) & 1023];
          h += wAmp[j + i] * (s + SHARP * (s * s - 0.5));
          const dd = c * (1 + 2 * SHARP * s);
          gx += wGx[j + i] * dd; gz += wGz[j + i] * dd;
        }
        if (isWL) hWL[x] = h;
        const u = ((x - 100) * tu + drift) | 0;
        const n1 = TEX[((tv & 255) << 8) | (u & 255)];
        const n2 = TEX[((tv2 & 255) << 8) | ((u >> 3) & 255)];
        let lit = 0.47 + 0.16 * h - 0.52 * gz + 0.15 * gx + (n2 - 0.5) * 0.1;
        lit = lit < 0 ? 0 : lit > 1 ? 1 : lit;
        let cr, cg, cb;
        if (lit < 0.5) { const q = lit * 2; cr = SEA_DEEP[0] + (SEA_MID[0] - SEA_DEEP[0]) * q; cg = SEA_DEEP[1] + (SEA_MID[1] - SEA_DEEP[1]) * q; cb = SEA_DEEP[2] + (SEA_MID[2] - SEA_DEEP[2]) * q; }
        else if (lit < 0.8) { const q = (lit - 0.5) / 0.3; cr = SEA_MID[0] + (SEA_LIT[0] - SEA_MID[0]) * q; cg = SEA_MID[1] + (SEA_LIT[1] - SEA_MID[1]) * q; cb = SEA_MID[2] + (SEA_LIT[2] - SEA_MID[2]) * q; }
        else { const q = (lit - 0.8) / 0.2; cr = SEA_LIT[0] + (SEA_CREST[0] - SEA_LIT[0]) * q; cg = SEA_LIT[1] + (SEA_CREST[1] - SEA_LIT[1]) * q; cb = SEA_LIT[2] + (SEA_CREST[2] - SEA_LIT[2]) * q; }
        let l = 0.17 + 0.55 * lit;

        // Moonlight breaking on the crests under the moon.
        const pm = (x - MX) / pathW, path = Math.exp(-pm * pm);
        let sp = (lit + n1 * 0.9 - 1.3 + path * 0.34) * 3.2; sp = sp < 0 ? 0 : sp > 1 ? 1 : sp;
        sp *= 0.25 + 0.75 * path;
        if (sp > 0.02) { cr += (MOON[0] - cr) * sp; cg += (MOON[1] - cg) * sp; cb += (MOON[2] - cb) * sp; l += (0.95 - l) * sp; }

        // Whitecaps: on the crests, trailing off behind them downwind.
        let fo = (h * norm * 2.3 + (gx + gz) * 0.55 - 1.12) * 2.4; fo = fo < 0 ? 0 : fo > 1 ? 1 : fo;
        fo *= (n1 - 0.47) * 5 * foamFar; fo = fo < 0 ? 0 : fo > 1 ? 1 : fo;
        if (fo > 0.02) { cr += (FOAM[0] - cr) * fo * 0.92; cg += (FOAM[1] - cg) * fo * 0.92; cb += (FOAM[2] - cb) * fo * 0.92; l += (0.98 - l) * fo; }

        // Searchlight pool around the lifeboat.
        const ex = (x - spx) / 7.5, ey = (y - spy) / spotRy, e2 = ex * ex + ey * ey;
        if (e2 < 2.2) {
          const e = Math.exp(-e2 * 1.6) * 0.75;
          cr += (SPOT[0] * (0.35 + 0.65 * lit) - cr) * e; cg += (SPOT[1] * (0.4 + 0.6 * lit) - cg) * e; cb += (SPOT[2] * (0.5 + 0.5 * lit) - cb) * e;
          l += (0.5 + 0.5 * lit - l) * e;
        }

        if (haze > 0) {
          const q = haze * 0.82;
          cr += (SEA_HAZE[0] + emberGlow[(HY - 1) * COLS + x] * 46 - cr) * q; cg += (SEA_HAZE[1] + emberGlow[(HY - 1) * COLS + x] * 6 - cg) * q; cb += (SEA_HAZE[2] - cb) * q;
          l += (0.2 + 0.1 * n1 - l) * haze * 0.7;
        }
        const k = y * COLS + x;
        f.r[k] = cr; f.g[k] = cg; f.b[k] = cb; f.l[k] = l;
      }
    }

    // Lighthouse flash laid down the water towards us.
    for (let i = 0; i < 26; i++) {
      const y = HY + i, wob = Math.round(Math.sin(i * 1.7 + t * 2.3) * (0.4 + i * 0.07));
      const e = (0.16 + 0.8 * flash) * Math.exp(-i / 11) * (0.55 + 0.45 * Math.sin(i * 2.4 - t * 3.1));
      if (e > 0.03) { glow(LX + wob, y, BEAM, e); glow(LX + 1 + wob, y, BEAM, e * 0.8); }
    }

    // ── Lifeboat in the searchlight, riding the local swell ──
    {
      const br = boatRow - HY, jb = br * NW;
      let hb = 0;
      for (let i = 0; i < 3; i++) hb += wAmp[jb + i] * Math.sin(wBase[jb + i] + wStep[jb + i] * bxF - WAVES[i][4] * t);
      const by = boatRow - Math.round(hb * 0.7), bx = Math.round(bxF);
      const tilt = Math.sin(t * 1.3) > 0.3 ? 1 : 0;
      for (let i = 0; i < 7; i++) {
        const yy = by + (i > 4 ? -tilt : 0);
        f.set(bx + i, yy, i === 6 ? hex('#ffa24a') : ORANGE, 1);
        if (i > 0 && i < 6) f.set(bx + i, yy - 1, i === 3 || i === 4 ? hex('#f3f5f8') : ORANGE, 0.95);
      }
      f.set(bx + 3, by - 2, hex('#dfe6ee'), 0.7);
      if (Math.sin(t * 5.2) > 0.2) { f.set(bx + 3, by - 3, hex('#7fc8ff'), 1); glow(bx + 2, by - 3, hex('#7fc8ff'), 0.2); glow(bx + 4, by - 3, hex('#7fc8ff'), 0.2); }
      for (let i = -1; i < 8; i++) if (tex(bx + i + (t * 4 | 0), by * 7) > 0.42) blend(bx + i, by + 1, FOAM, 0.7, 0.8);
      for (let i = 1; i < 9; i++) blend(bx - i, by + (i > 4 ? 1 : 0), FOAM, 0.6 * Math.exp(-i / 4) * (0.4 + tex(bx - i + (t * 5 | 0), 40)), 0.7);
    }

    // ── Searchlight cone, then the helicopter itself ──
    {
      const ox = hx - 1, oy = hy + 2, ddx = spx - ox, ddy = spy - oy, L = Math.hypot(ddx, ddy);
      const steps = Math.ceil(ddy);
      for (let i = 1; i < steps; i++) {
        const y = Math.round(oy) + i, q = i / steps, cx = ox + ddx * q, w = 0.8 + 5.5 * q * (L / ddy);
        for (let x = Math.floor(cx - w); x <= Math.ceil(cx + w); x++) {
          const e = clamp(1 - Math.abs(x - cx) / (w + 0.5)) * (0.5 - 0.22 * q) * (y < HY ? 1 + 0.8 * dens[Math.min(COLS * HY - 1, Math.max(0, y * COLS + x))] : 0.55);
          if (e > 0.01) glow(x, y, SPOT, e);
        }
      }
      const X = Math.round(hx), Y = Math.round(hy);
      const body = hex('#e9edf2'), stripe = hex('#e2452f'), dark = hex('#232a3a');
      const rot = Math.floor(t * 9) % 2;
      for (let i = -5; i <= 5; i++) if ((i + rot + 10) % 2 === 0 || Math.abs(i) < 2) f.set(X + i, Y - 1, hex('#9aa6ba'), Math.abs(i) < 2 ? 0.55 : 0.42);
      for (let i = -3; i <= 2; i++) f.set(X + i, Y, i === -3 ? hex('#8fe3ff') : i < 0 ? body : stripe, 0.95);
      for (let i = -2; i <= 1; i++) f.set(X + i, Y + 1, i < 0 ? stripe : body, 0.9);
      for (let i = 3; i <= 7; i++) f.set(X + i, Y, i === 7 ? stripe : body, 0.7);
      f.set(X + 7, Y - 1, Math.floor(t * 11) % 2 ? body : dark, 0.6);
      f.set(X - 1, Y + 2, dark, 0.5); f.set(X + 1, Y + 2, dark, 0.5);
      f.set(X - 2, Y + 2, WHITE, 1); glow(X - 3, Y + 2, SPOT, 0.4); glow(X - 2, Y + 3, SPOT, 0.4);
      if (Math.sin(t * 6.3) > 0.55) { f.set(X + 2, Y + 1, RED, 1); glow(X + 3, Y + 1, RED, 0.3); }
      if (Math.sin(t * 6.3 + 2) > 0.8) f.set(X + 7, Y - 2, WHITE, 1);
    }

    // ── Ship motion: heave and pitch taken from the swell under bow and stern ──
    const hb = bowH(t), hs = sternH(t);
    const heave = (hb + hs) * 0.42, pitch = clamp((hb - hs) * 1.05, -2.4, 2.4);
    const offAt = sx => -Math.round(heave + pitch * (sx / (SW - 1) - 0.5));
    const waterTop = x => WL + 1 - Math.round(hWL[x < 0 ? 0 : x >= COLS ? COLS - 1 : x] * 0.55); // first row of water at the hull
    const dip = clamp(0.55 - 0.5 * (hb - hs) + 0.25 * (bowH(t - 0.5) - hb), 0, 1.4);   // how hard the bow is digging in

    // Funnel smoke, torn aft by the wind.
    {
      const fx = SX0 + 5, fy = WL - (21 - DWL) + offAt(5);
      for (let i = 0; i < 34; i++) {
        const T = 5.5, age = (t + hash(i, 61) * T) % T, q = age / T;
        const x = fx - age * (5.5 + 2 * hash(i, 62)) + Math.sin(age * 1.7 + i) * 1.2;
        const y = fy - (age ** 0.75) * (1.6 + 1.6 * hash(i, 63)) + Math.sin(age * 2.3 + i * 2) * 0.6;
        const a = (1 - q) ** 1.5 * 0.5;
        blend(x, y, hex('#59627a'), a, 0.32); blend(x - 1, y, hex('#59627a'), a * 0.6, 0.28); blend(x, y - 1, hex('#59627a'), a * 0.5, 0.26);
      }
    }

    // Hull shadow and window light on the water beneath her.
    for (let sx = 0; sx < SW; sx++) {
      const x = SX0 + sx, wt = waterTop(x);
      if (sx > 1 && sx < 84) for (let i = 0; i < 6; i++) {
        const xx = x + Math.round(Math.sin(i * 1.3 + t * 1.8 + sx * 0.2) * i * 0.25);
        blend(xx, wt + i, SEA_DEEP, 0.6 * (1 - i / 6), 0);
        if (xx >= 0 && xx < COLS && wt + i < ROWS) f.l[(wt + i) * COLS + xx] *= 0.72 + 0.28 * i / 6;
      }
      const w = colRefl[sx];
      if (w > 0) for (let i = 1; i < 11; i++) {
        const e = w * 0.2 * Math.exp(-i / 5) * (0.5 + 0.5 * Math.sin(i * 2.1 - t * 3.4 + sx));
        if (e > 0.02) glow(x + Math.round(Math.sin(i * 0.9 + t * 2 + sx) * i * 0.22), wt + i, WARM, e);
      }
    }

    // ── The ship, column by column so she tilts with the pitch ──
    for (let sx = 0; sx < SW; sx++) {
      const x = SX0 + sx, o = offAt(sx), wt = waterTop(x);
      for (let sr = 0; sr < SH; sr++) {
        const ks = sr * SW + sx;
        if (ship.l[ks] <= 0) continue;
        const y = WL - (SH - 1 - sr - DWL) + o;
        if (y >= wt || y < 0) continue;
        const k = y * COLS + x;
        f.r[k] = ship.r[ks]; f.g[k] = ship.g[ks]; f.b[k] = ship.b[ks]; f.l[k] = ship.l[ks];
      }
    }
    // Radar scanner turning.
    {
      const o = offAt(13), y = WL - (26 - DWL) + o, ph = Math.floor(t * 2.5) % 4;
      const w = ph === 0 ? 2 : ph === 2 ? 2 : ph === 1 ? 1 : 0;
      for (let i = -w; i <= w; i++) f.set(SX0 + 12 + i, y, hex('#e8edf5'), 0.75);
    }
    for (const li of shipLights) {
      const on = li.blink ? Math.sin(t * 6.283 / li.blink + (li.ph || 0)) > 0.2 : true;
      if (!on) continue;
      const x = SX0 + li.x, y = WL - (li.h - DWL) + offAt(li.x), a = li.dim || 1;
      f.set(x, y, li.c, a);
      glow(x - 1, y, li.c, 0.22 * a); glow(x + 1, y, li.c, 0.22 * a); glow(x, y - 1, li.c, 0.16 * a); glow(x, y + 1, li.c, 0.16 * a);
    }

    // ── Foam along the waterline, the bow wave, the wake ──
    const bowX = SX0 + 83;
    for (let sx = -2; sx < 86; sx++) {
      const x = SX0 + sx, wt = waterTop(x);
      const fromBow = 83 - sx;
      const n = tex(x * 3 + ((t * 14) | 0), 31 + sx);
      const a = clamp(0.35 + 0.75 * Math.exp(-fromBow / 26) + (n - 0.5) * 0.9);
      blend(x, wt, FOAM, a, 0.55 + 0.4 * a);
      if (n > 0.55) blend(x, wt + 1, FOAM, a * 0.55, 0.6);
      if (n > 0.72 && fromBow < 40) blend(x, wt - 1, FOAM, 0.7, 0.8);
    }
    // Bow wave: a mound of white water that grows as the bow buries itself.
    for (let dx = -13; dx <= 6; dx++) {
      const x = bowX + dx, wt = waterTop(x);
      const shape = dx > 0 ? Math.exp(-((dx / 2.6) ** 2)) : Math.exp(-((dx / 7) ** 2));
      const top = (1.3 + 4.2 * dip) * shape + (tex(x * 5 + ((t * 9) | 0), 3) - 0.5) * 1.6 * shape;
      for (let i = 0; i < top; i++) blend(x, wt - i, FOAM, clamp(1.15 - i / (top + 0.6)), 0.95 - 0.12 * i);
      blend(x, wt + 1, FOAM, 0.75 * shape, 0.85); blend(x, wt + 2, FOAM, 0.45 * shape, 0.7);
    }
    // Diverging arm of the bow wave, running aft on the near side.
    for (let i = 2; i < 96; i++) {
      const x = bowX + 3 - i, y = waterTop(Math.max(0, x)) + 1 + i * 0.17 + Math.sin(i * 0.25 - t * 1.6) * 0.7;
      const n = tex(x * 2 + ((t * 10) | 0), 90 + (i >> 3));
      const a = (0.2 + 0.75 * Math.exp(-i / 36)) * smooth(0.25, 0.6, n) * (0.6 + 0.5 * dip);
      blend(x, y, FOAM, a, 0.85); blend(x, y + 1, FOAM, a * 0.5, 0.65);
      if (i < 20) blend(x, y - 1, FOAM, a * 0.6, 0.7);
    }
    // Wake: churned water astern, widening and fading.
    for (let i = 0; i < 62 && SX0 - i >= 0; i++) {
      const x = SX0 + 1 - i, wt = waterTop(Math.max(0, x));
      const wide = 2.2 + i * 0.09, fade = Math.exp(-i / 34);
      for (let j = 0; j < wide; j++) {
        const n = tex(x * 2 + ((t * 11) | 0), 140 + j * 9 + (i >> 4));
        const a = fade * (i < 5 ? 1 : smooth(0.22, 0.62, n)) * (1 - 0.5 * j / wide);
        blend(x, wt + j, FOAM, a * 0.95, 0.9 * (0.5 + 0.5 * fade));
      }
      // Smoothed green water either side of the churn.
      blend(x, wt + Math.ceil(wide), SEA_LIT, fade * 0.5, 0.5);
    }

    // ── Spray thrown off the bow, blown back over the forecastle ──
    {
      const ox = bowX + 2, oy = waterTop(bowX) - 1;
      for (let i = 0; i < 90; i++) {
        const T = 1.5 + hash(i, 71) * 1.3, age = (t + hash(i, 72) * T) % T, tb = t - age;
        const str = clamp(0.35 + 0.9 * (0.55 - 0.5 * (bowH(tb) - sternH(tb))), 0, 1.5);
        const life = 0.8 + 1.0 * hash(i, 73);
        if (age > life || str < 0.22) continue;
        const vx = 3 - 11 * hash(i, 74), vy = -(5 + 10 * hash(i, 75)) * str;
        const x = ox + vx * age - 2.5 * age * age, y = oy + vy * age + 9 * age * age;
        if (y > oy + 1) continue;
        const a = (1 - age / life) * clamp(str);
        blend(x, y, FOAM, 0.35 + 0.65 * a, 0.3 + 0.7 * a);
      }
    }

    // ── Rain, slanting with the wind ──
    for (let i = 0; i < 80; i++) {
      const sp = 46 + 30 * hash(i, 81), per = ROWS + 12;
      const yy = (hash(i, 82) * per + t * sp) % per - 6;
      const lap = Math.floor((hash(i, 82) * per + t * sp) / per);
      const x0 = hash(i + lap * 131, 83) * (COLS + 40), x = x0 - yy * 0.42;
      const a = 0.13 + 0.13 * hash(i, 84);
      for (let j = 0; j < 5; j++) {
        const cx = (x + j * 0.42) | 0, cy = (yy - j) | 0;
        if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) continue;
        const k = cy * COLS + cx;
        const e = a * (1 - j * 0.18);
        f.r[k] += 150 * e; f.g[k] += 175 * e; f.b[k] += 215 * e; f.l[k] = Math.min(1, f.l[k] + e * 0.5);
      }
    }

    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 18, ground: '#02050c', still: 6.4, frame };
}
