// Meridian: an OSINT run seen from orbit. A lit, slowly turning Earth with a
// crisp graticule, a locked target, ten source satellites firing query pulses
// at it, and a readout of per-source progress and risk flags.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth } from '../kit.js';

const COLS = 200, ROWS = 112, CX = 72, CY = 56, R = 38;
const PI = Math.PI, TAU = PI * 2, D2R = PI / 180;
const LOOP = 18;                       // seconds per run
const FIRE0 = 1.2, SLOT = 1.12;        // first source fires, spacing between sources
const GAP = 0.4, FLIGHT = 1.2;         // spacing of a source's three pulses, time in flight
const SPIN = TAU / 100, ROT0 = -0.84;  // globe rotation rate and starting angle
const STEP = 15 * D2R;                 // graticule spacing

const DEEP = hex('#03060f'), NAVY = hex('#0c1a3d'), RADAR = hex('#1a5f7c'), ATM = hex('#5fb6ff'), GALAXY = hex('#2b2f6e');
const OCEAN_DEEP = hex('#0c3a78'), OCEAN = hex('#2277c2'), SHELF = hex('#2f95cf');
const GREEN = hex('#3fb27a'), GREEN_DARK = hex('#23805f'), BOREAL = hex('#2f8f78'), SAND = hex('#d1bb7c'), ICE = hex('#eef6ff');
const GRAT = hex('#8cecff'), ARC = hex('#49d6e8');
const AMBER = hex('#ffb84a'), HOT = hex('#fff3cf'), CORAL = hex('#ff6a4d'), WHITE = hex('#ffffff');
const RED = hex('#ff3d3d'), RISK_AMBER = hex('#ffa826');
const LABEL = hex('#6f8fb8'), LABEL_DONE = hex('#dbe9ff'), TRACK = hex('#1b2c52'), HEAD = hex('#7fe3f5');
const STAR_A = hex('#cfe0ff'), STAR_B = hex('#fff0d0');

// Land, as west/east longitude pairs per 5-degree band, north to south.
const BANDS = [
  [],
  [-92, -18],
  [-122, -76, -72, -18, 14, 26, 56, 68, 88, 112],
  [-126, -69, -56, -22, 52, 57, 68, 150],
  [-180, -171, -166, -62, -53, -26, -23, -14, 14, 180],
  [-165, -94, -78, -65, -50, -41, 5, 18, 22, 179],
  [-160, -153, -136, -93, -77, -61, -7, -2, 8.5, 11, 12, 18.5, 21, 140, 156, 163],
  [-131, -56, -10, -6, -4.5, 1.5, 5, 141, 156, 158.5],
  [-124, -65, -59, -53, -2, 138, 142, 143.5],
  [-124, -70, -9, 3, 10, 14, 18, 28, 41, 49.5, 52.5, 131.5, 140, 145.5],
  [-122.5, -76, -9, 0, 12.5, 16.5, 20.5, 24, 26.5, 49, 54, 122.5, 126, 129.5, 136.5, 141],
  [-117, -80.5, -9.5, 15.5, 20, 23.5, 35, 121.5, 130, 137],
  [-114.5, -112.5, -110, -97, -82.5, -80, -13, 34, 34.5, 50, 52.5, 120.5],
  [-106, -97.5, -90.5, -87, -84, -77, -17, 37, 39, 59.5, 69, 116, 120, 122],
  [-103, -88, -74, -68.5, -16.5, 38.5, 42.5, 56, 73, 83.5, 94.5, 108, 120, 122.5],
  [-88, -83.5, -16.5, 49, 74.8, 80.2, 98.5, 100, 102.5, 109.3, 122, 125],
  [-84, -58.5, -13, 49.5, 80, 82, 98.5, 101.5, 122.5, 126.5],
  [-78, -50.5, 9.5, 45.5, 96, 104, 109.5, 118],
  [-80.5, -44.5, 9.5, 41, 100, 106, 110, 117, 119.5, 122.5, 131, 134.5, 136, 146],
  [-79.5, -35, 13, 39.5, 106, 114.5, 138, 147.5],
  [-77, -37.5, 13.5, 40.5, 48.5, 50, 130.5, 136.5, 141.5, 143.5],
  [-72.5, -39, 12, 38, 44, 50, 122.5, 146],
  [-70, -41.5, 14.5, 35.5, 43.5, 48, 113.7, 150.5],
  [-70.8, -48.5, 15.5, 32.7, 114, 153.3],
  [-71.5, -51, 18, 29, 115.7, 127, 133.5, 152.5],
  [-73.5, -57, 140, 150, 174.5, 178],
  [-74, -63.5, 145, 148.3, 170.5, 174],
  [-75.5, -66, 167, 170.5],
  [-74.5, -68.5],
  [],
  [-62, -57],
  [-68, -62, 40, 160],
  [-125, -60, -15, 170],
  [-180, 180],
  [-180, 180],
  [-180, 180],
];

// The northern mid-latitudes again at 2.5 degrees (67.5-70N down to 30-32.5N),
// where the coastlines carry the most recognisable detail.
const FINE = [
  [-180, -177, -166, -95, -94, -82, -78, -67, -54, -22, 15, 43, 44, 180],
  [-180, -170, -168, -84, -74, -62, -53.5, -34, -23, -14.5, 12.5, 34, 40, 180],
  [-165, -91, -78, -64, -51.5, -40.5, -22, -14, 8, 20.5, 21.5, 178],
  [-166, -94.5, -78, -64.5, -48.5, -42.5, 5, 17.5, 21.5, 172],
  [-162, -152, -137, -94, -78, -63, -6.5, -2.5, 5.5, 8, 11.5, 18.5, 22.5, 142, 157, 163],
  [-161, -158, -132, -88, -77, -61, -8, -2, 8.2, 10.5, 12.5, 16.5, 21, 138, 156, 163],
  [-131, -82, -79, -57, -10, -6, -3, 0.3, 5.5, 140.5, 142, 143.3, 155.7, 160.5],
  [-128, -56, -10, -6.2, -5, 1.3, 2.5, 141, 142, 143.5, 156.3, 157.5],
  [-125, -64.5, -59, -53, -4.7, 140, 142, 144.5],
  [-124, -67, -65, -60.5, -1.5, 35, 38.5, 48.5, 52, 58.5, 61.5, 137.5, 141.8, 143.3],
  [-124.3, -69.5, -66, -63, -9, 13.5, 15, 28.5, 33.5, 35.5, 39.5, 47.5, 50.5, 58.5, 61, 133, 141, 145.3],
  [-124.3, -70, -8.8, 3, 8.7, 9.5, 11.5, 16, 19.5, 49.3, 52.8, 129.7, 140, 141.7],
  [-123.5, -75.5, -9.3, 0, 8.4, 9.7, 15.5, 17, 20, 24, 26.3, 48.8, 53.5, 118, 125, 128.5, 139.5, 141.5],
  [-122, -76, -6.3, -5.2, -1, 11, 12.5, 15.5, 21.5, 23.3, 28, 31, 32, 120.5, 126.3, 129.5, 136, 140.8],
  [-120, -77.5, -9, 11, 35.5, 120, 126.3, 129, 130.5, 140],
  [-116.5, -81.3, -9.8, 121.8, 130.2, 131.7],
];
const FINE_ROW = 8;

// Cities: [latitude, longitude]. They seed the night lights and serve as targets.
const CITIES = [
  [40.7, -74], [34, -118.2], [41.9, -87.6], [29.8, -95.4], [43.7, -79.4], [19.4, -99.1], [25.8, -80.2], [37.8, -122.4],
  [47.6, -122.3], [39.7, -105], [33.7, -84.4], [32.8, -96.8], [38.9, -77], [45.5, -73.6], [4.7, -74.1], [-12, -77],
  [-33.4, -70.7], [-34.6, -58.4], [-23.5, -46.6], [-22.9, -43.2], [10.5, -66.9], [-3.1, -60], [51.5, -0.1], [48.9, 2.3],
  [40.4, -3.7], [52.5, 13.4], [41.9, 12.5], [45.5, 9.2], [47.4, 8.5], [52.4, 4.9], [59.3, 18.1], [52.2, 21],
  [50.5, 30.5], [55.8, 37.6], [41, 29], [38, 23.7], [30, 31.2], [6.5, 3.4], [-1.3, 36.8], [-26.2, 28],
  [-33.9, 18.4], [33.6, -7.6], [24.7, 46.7], [25.2, 55.3], [35.7, 51.4], [24.9, 67], [28.6, 77.2], [19.1, 72.9],
  [13, 77.6], [22.6, 88.4], [23.8, 90.4], [13.8, 100.5], [1.3, 103.8], [-6.2, 106.8], [14.6, 121], [22.3, 114.2],
  [31.2, 121.5], [39.9, 116.4], [37.6, 127], [35.7, 139.7], [34.7, 135.5], [-33.9, 151.2], [-37.8, 145], [-32, 115.9],
  [-36.8, 174.8], [55, 82.9], [41.3, 69.2], [-4.3, 15.3], [9, 38.7], [5.6, -0.2], [30.7, 104], [25, 121.5],
  [14.7, -17.4], [36.8, 10.2], [56.9, 60.6], [43.1, 131.9], [21.3, -157.9], [61.2, -149.9], [64.1, -21.9], [-17.8, 31],
];

const SOURCES = [
  ['SHODAN', '#4fd8ff'], ['VT', '#6f8fff'], ['CRT.SH', '#37e0b0'], ['URLSCAN', '#b48cff'], ['WHOIS', '#8fe36a'],
  ['ASN', '#e6de5a'], ['DNS', '#ff9d5c'], ['WAYBACK', '#ff7fb6'], ['BREACH', '#e56bff'], ['GITHUB', '#c8d6f0'],
].map(([name, c]) => ({ name, c: hex(c) }));

// Orbits: radius, apparent flattening, roll on screen, angular speed.
const ORBITS = [
  { a: 49, sq: 0.36, roll: 0.85, w: TAU / 46 },
  { a: 56, sq: 0.30, roll: -0.35, w: -TAU / 63 },
  { a: 64, sq: 0.46, roll: 0.08, w: TAU / 82 },
].map(o => ({ ...o, cq: Math.sqrt(1 - o.sq * o.sq), cr: Math.cos(o.roll), sr: Math.sin(o.roll) }));
const SAT_ORBIT = [0, 1, 2, 0, 1, 2, 1, 0, 2, 1];
const SAT_PHASE = [0.3, 0.9, 0.2, 2.4, 2.5, 2.3, 4.1, 4.5, 4.4, 5.6];

// Five-row pixel font, three columns wide except where a letter needs five.
const FONT = {
  A: '010 101 111 101 101', B: '110 101 110 101 110', C: '011 100 100 100 011', D: '110 101 101 101 110', E: '111 100 110 100 111',
  G: '011 100 101 101 011', H: '101 101 111 101 101', I: '111 010 010 010 111', K: '101 101 110 101 101', L: '100 100 100 100 111',
  N: '10001 11001 10101 10011 10001', O: '010 101 101 101 010', R: '110 101 110 101 101', S: '011 100 010 001 110', T: '111 010 010 010 010',
  U: '101 101 101 101 111', V: '10001 10001 01010 01010 00100', W: '10001 10001 10101 10101 01010', Y: '10001 01010 00100 00100 00100',
  0: '111 101 101 101 111', 2: '111 001 111 100 111', '+': '000 010 111 010 000', '.': '0 0 0 0 1', ' ': '00 00 00 00 00',
};
for (const k in FONT) FONT[k] = FONT[k].split(' ');

// Readout geometry.
const PX = 144, HEAD_Y = 8, ROW_Y = 19, ROW_H = 7, BAR_X = 177, BAR_W = 15, TICK_X = 193, RISK_Y = 99;
const LED_X = [167, 176, 185, 194], LED_ON = [5.0, 8.2, 11.2, 13.9], LED_C = [RISK_AMBER, RED, RISK_AMBER, RED];

// Earth's frame in view space (x right, y down, z towards the viewer): north
// pole tipped towards the viewer, then rolled a little.
const TILT = 0.36, ROLL = -0.16;
const rollv = v => [v[0] * Math.cos(ROLL) - v[1] * Math.sin(ROLL), v[0] * Math.sin(ROLL) + v[1] * Math.cos(ROLL), v[2]];
const AX = rollv([0, -Math.cos(TILT), Math.sin(TILT)]), EX = rollv([1, 0, 0]), EZ = rollv([0, Math.sin(TILT), Math.cos(TILT)]);
const unit = v => { const m = Math.hypot(v[0], v[1], v[2]); return [v[0] / m, v[1] / m, v[2] / m]; };
const SUN = unit([-0.74, -0.36, 0.56]), HALF = unit([SUN[0], SUN[1], SUN[2] + 1]);

const wrap = a => a - TAU * Math.floor((a + PI) / TAU); // to [-PI, PI)
const box = (v, a, b, s) => smooth(a - s, a + s, v) * smooth(b + s, b - s, v);

export default function meridian() {
  const bg = new Layer(COLS, ROWS);   // static: space, radar grid, orbits, readout frame
  const f = new Layer(COLS, ROWS);    // composed frame
  let built = false;

  // Surface textures in geographic space.
  const MW = 288, MH = 72, TXW = 480, TXH = 240, LW = 180, LH = 90;
  const mask = new Float32Array(MW * MH);
  const tr = new Uint8Array(TXW * TXH), tg = new Uint8Array(TXW * TXH), tb = new Uint8Array(TXW * TXH);
  const tl = new Uint8Array(TXW * TXH), tf = new Uint8Array(TXW * TXH);
  const lightTex = new Uint8Array(LW * LH);

  // Per-cell globe data.
  let gn = 0, gk, glat, glon, ggl, gmf, gpar, gday, gdif, gspec, grim, gcov, gtv, glv;
  let stars = [], radarCells = [], radarAng, frontOrbit = [];
  const plans = new Map();

  const landAt = (lat, lon) => {   // degrees; bilinear over the band mask
    let u = (lon + 180) / 1.25 - 0.5, v = clamp((90 - lat) / 2.5 - 0.5, 0, MH - 1);
    const u0 = Math.floor(u), v0 = Math.min(MH - 2, Math.floor(v)), fu = u - u0, fv = v - v0;
    const a = ((u0 % MW) + MW) % MW, b = (a + 1) % MW;
    const top = mask[v0 * MW + a] * (1 - fu) + mask[v0 * MW + b] * fu;
    const bot = mask[(v0 + 1) * MW + a] * (1 - fu) + mask[(v0 + 1) * MW + b] * fu;
    return top + (bot - top) * fv;
  };

  const toView = (lat, lam, out) => {   // radians; lam is longitude relative to the view
    const cl = Math.cos(lat), sl = Math.sin(lat), sx = cl * Math.sin(lam), sz = cl * Math.cos(lam);
    out[0] = sx * EX[0] + sl * AX[0] + sz * EZ[0];
    out[1] = sx * EX[1] + sl * AX[1] + sz * EZ[1];
    out[2] = sx * EX[2] + sl * AX[2] + sz * EZ[2];
    return out;
  };

  const geo = (dx, dy, out) => {       // cell offset from the centre -> [lat, lon0]
    let nx = dx / R, ny = dy / R, r2 = nx * nx + ny * ny;
    if (r2 > 0.994) { const s = Math.sqrt(0.994 / r2); nx *= s; ny *= s; r2 = 0.994; }
    const nz = Math.sqrt(1 - r2);
    out[0] = Math.asin(clamp(nx * AX[0] + ny * AX[1] + nz * AX[2], -1, 1));
    out[1] = Math.atan2(nx * EX[0] + ny * EX[1] + nz * EX[2], nx * EZ[0] + ny * EZ[1] + nz * EZ[2]);
    out[2] = nz; out[3] = nx; out[4] = ny;
    return out;
  };

  const satPos = (i, t, out) => {
    const o = ORBITS[SAT_ORBIT[i]], th = SAT_PHASE[i] + t * o.w;
    const x0 = o.a * Math.cos(th), s = o.a * Math.sin(th), y0 = s * o.sq;
    out.x = CX + x0 * o.cr - y0 * o.sr; out.y = CY + x0 * o.sr + y0 * o.cr; out.z = s * o.cq; out.q = 0.5 + 0.5 * out.z / o.a;
    return out;
  };
  const hidden = p => p.z < 0 && Math.hypot(p.x - CX, p.y - CY) < R + 2.5;

  const text = (layer, x, y, s, c, l) => {
    for (const ch of s) {
      const g = FONT[ch];
      for (let r = 0; r < 5; r++) for (let i = 0; i < g[r].length; i++) if (g[r][i] === '1') layer.set(x + i, y + r, c, l);
      x += g[0].length + 1;
    }
  };

  function buildTextures() {
    for (let j = 0; j < MH; j++) {
      const band = FINE[j - FINE_ROW] || BANDS[j >> 1];
      for (let q = 0; q < band.length; q += 2) for (let i = 0; i < MW; i++) {
        const lo = -180 + i * 1.25, ov = Math.min(lo + 1.25, band[q + 1]) - Math.max(lo, band[q]);
        if (ov > 0) mask[j * MW + i] = Math.min(1, mask[j * MW + i] + ov / 1.25);
      }
    }
    for (let v = 0; v < TXH; v++) {
      const lat = 90 - (v + 0.5) * 180 / TXH, al = Math.abs(lat);
      for (let u = 0; u < TXW; u++) {
        const lon = -180 + (u + 0.5) * 360 / TXW, k = v * TXW + u;
        const m = landAt(lat, lon) + (fbm(lon * 0.22 + 40, lat * 0.22 + 40, 3) - 0.5) * 0.2;
        const n1 = noise(lon * 0.11 + 9, lat * 0.11 + 3), n2 = noise(lon * 0.5, lat * 0.5);
        let c, l;
        if (m > 0.5) {
          const arid = Math.max(
            box(lat, 14, 33, 3) * box(lon, -17, 62, 4),
            box(lat, 36, 47, 3) * box(lon, 54, 110, 5) * 0.75,
            box(lat, -31, -19, 3) * box(lon, 116, 143, 4) * 0.9,
            box(lat, 23, 38, 3) * box(lon, -117, -102, 3) * 0.65,
            box(lat, -30, -18, 3) * box(lon, 13, 25, 3) * 0.6) * (0.55 + 0.6 * n1);
          const ice = Math.max(smooth(74, 80, al + n1 * 5), lat < -60 ? 1 : 0, box(lat, 61, 90, 2) * box(lon, -58, -18, 3));
          c = mix(mix(GREEN_DARK, GREEN, n1), BOREAL, smooth(46, 58, lat));
          c = mix(c, SAND, clamp(arid));
          c = mix(c, ICE, clamp(ice));
          l = 0.74 + 0.16 * n2 + 0.08 * clamp(ice);
          tf[k] = 1;
        } else {
          c = mix(mix(OCEAN_DEEP, OCEAN, n1 * 0.6), SHELF, smooth(0.2, 0.5, m) * 0.7);
          const pack = smooth(80, 86, lat + n1 * 6);
          c = mix(c, ICE, pack * 0.8);
          l = 0.33 + 0.07 * n2 + smooth(0.25, 0.5, m) * 0.08 + pack * 0.3;
        }
        tr[k] = c[0]; tg[k] = c[1]; tb[k] = c[2]; tl[k] = l * 255;
      }
    }
    // Night lights: cities, their sprawl, and denser belts where people live.
    const light = (lat, lon, v) => {
      if (landAt(lat, lon) < 0.5) return;
      const k = Math.floor((90 - lat) / 2) * LW + ((Math.floor((lon + 180) / 2) % LW) + LW) % LW;
      lightTex[k] = Math.max(lightTex[k], v);
    };
    CITIES.forEach(([lat, lon], i) => {
      const k = Math.floor((90 - lat) / 2) * LW + Math.floor((lon + 180) / 2);
      lightTex[k] = 255;
      for (let j = 0; j < 5; j++) light(lat + (hash(i, j * 3 + 1) - 0.5) * 9, lon + (hash(i, j * 3 + 2) - 0.5) * 13, 110 + hash(i, j) * 90);
    });
    for (let v = 0; v < LH; v++) for (let u = 0; u < LW; u++) {
      const lat = 89 - v * 2, lon = -179 + u * 2;
      const dense = Math.max(box(lat, 36, 58, 2) * box(lon, -8, 40, 3), box(lat, 9, 31, 2) * box(lon, 70, 90, 2),
        box(lat, 22, 41, 2) * box(lon, 103, 122, 2), box(lat, 29, 46, 2) * box(lon, -98, -72, 2), box(lat, 33, 37, 1) * box(lon, 130, 141, 1));
      const p = 0.035 * box(lat, -38, 60, 4) + 0.2 * dense;
      if (hash(u * 5 + 3, v * 7 + 1) < p) light(lat, lon, 80 + hash(u, v) * 90);
    }
  }

  function buildGlobe() {
    const cap = (2 * R + 3) ** 2, F = () => new Float32Array(cap);
    gk = new Int32Array(cap); gtv = new Int32Array(cap); glv = new Int32Array(cap);
    glat = F(); glon = F(); ggl = F(); gmf = F(); gpar = F(); gday = F(); gdif = F(); gspec = F(); grim = F(); gcov = F();
    const o = [0, 0, 0, 0, 0], a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0];
    for (let y = CY - R - 1; y <= CY + R + 1; y++) for (let x = CX - R - 1; x <= CX + R + 1; x++) {
      const dx = x - CX, dy = y - CY, d = Math.hypot(dx, dy);
      if (d >= R + 0.5) continue;
      const i = gn++;
      geo(dx, dy, o);
      const lat = o[0], nz = o[2], nx = o[3], ny = o[4];
      // Screen-space gradients of latitude and longitude, for one-cell-wide lines.
      geo(dx + 0.5, dy, a); geo(dx - 0.5, dy, b);
      const latx = a[0] - b[0], lonx = wrap(a[1] - b[1]);
      geo(dx, dy + 0.5, a); geo(dx, dy - 0.5, b);
      const laty = a[0] - b[0], lony = wrap(a[1] - b[1]);
      const gLat = Math.max(1e-4, Math.hypot(latx, laty)), gLon = Math.max(1e-4, Math.hypot(lonx, lony));
      // Measured along the dominant axis, a line claims exactly one cell per row or column.
      const aLat = Math.max(1e-4, Math.abs(latx), Math.abs(laty)), aLon = Math.max(1e-4, Math.abs(lonx), Math.abs(lony));
      gk[i] = y * COLS + x; glat[i] = lat; glon[i] = o[1]; ggl[i] = aLon;
      gmf[i] = smooth(2.2, 4.5, STEP / gLon) * 0.9;
      const pa = lat / STEP, pd = Math.abs(pa - Math.round(pa)) * STEP / aLat;
      gpar[i] = (pd < 0.5 ? 1 - 0.5 * pd : 0) * smooth(2.2, 4.5, STEP / gLat) * (Math.round(pa) === 0 ? 0.9 : 0.6);
      const ndl = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
      gday[i] = smooth(-0.12, 0.2, ndl); gdif[i] = Math.max(0, ndl);
      gspec[i] = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]) ** 46;
      grim[i] = (1 - nz) ** 3 * (0.32 + 0.68 * gday[i]) + smooth(R - 2.2, R - 0.2, d) * 0.3;
      gcov[i] = clamp(R + 0.5 - d);
      gtv[i] = Math.min(TXH - 1, Math.floor((PI / 2 - lat) / PI * TXH)) * TXW;
      glv[i] = Math.min(LH - 1, Math.floor((PI / 2 - lat) / PI * LH)) * LW;
    }
  }

  // A faint band of the galaxy crossing behind everything.
  const galaxy = (x, y) => Math.exp(-(((x * 0.42 - y * 0.91 + 38) / 15) ** 2)) * smooth(0.3, 0.7, fbm(x * 0.05 + 11, y * 0.05 + 7, 3)) * smooth(146, 120, x);

  function buildBackdrop() {
    radarAng = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const dx = x - CX, dy = y - CY, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      const glow = Math.exp(-Math.max(0, d - R) / 46);
      const neb = fbm(x * 0.035 + 5, y * 0.05 + 2, 3);
      const band = galaxy(x, y);
      let c = mix(mix(DEEP, NAVY, clamp(glow * 0.85 + (neb - 0.5) * 0.35)), GALAXY, band * 0.5);
      let l = 0.105 + 0.06 * glow + 0.04 * neb + 0.05 * band;
      // Radar grid: range rings and dotted bearing spokes, fading under the readout.
      const fade = smooth(143, 129, x), rr = d - R - 10;
      let grid = 0;
      if (rr > -1) {
        const ring = Math.abs(rr / 10 - Math.round(rr / 10)) * 10;
        grid = clamp(1 - ring * 1.5) * 0.9;
        const sp = ang / (PI / 6), across = Math.abs(sp - Math.round(sp)) * (PI / 6) * d;
        if (across < 0.5 && (Math.round(d) & 1) === 0) grid = Math.max(grid, 0.55);
        // Bearing ticks on the innermost ring.
        const tk = ang / (PI / 18);
        if (rr > 0.5 && rr < 2.6 && Math.abs(tk - Math.round(tk)) * (PI / 18) * d < 0.5) grid = Math.max(grid, 0.7);
      }
      grid *= fade * Math.exp(-Math.max(0, d - R) / 90);
      if (grid > 0.05) { c = mix(c, RADAR, grid * 0.75); l += grid * 0.13; radarCells.push(y * COLS + x); radarAng.push(ang, grid); }
      // Shadow cast away from the sun.
      const sh = smooth(R + 17, R - 4, Math.hypot(x - CX - 10, y - CY - 7)) * 0.8;
      c = mix(c, DEEP, sh); l *= 1 - sh * 0.4;
      // Atmosphere, brighter over the sunlit limb.
      if (d > R - 1 && d < R + 9) {
        const w = smooth(-0.55, 0.45, (dx * SUN[0] + dy * SUN[1]) / d);
        const g = Math.exp(-Math.max(0, d - R) / 2.0) * (0.26 + 0.74 * w);
        c = mix(c, ATM, clamp(g * 0.9)); l += g * 0.55;
      }
      bg.set(x, y, c, l);
    }
    // Orbit tracks. The part behind the globe is simply painted over later.
    ORBITS.forEach((o, oi) => {
      const n = Math.round(o.a * TAU * 0.9);
      for (let q = 0; q < n; q++) {
        if (q % 2) continue;
        const th = q / n * TAU, x0 = o.a * Math.cos(th), s = o.a * Math.sin(th), y0 = s * o.sq;
        const x = Math.round(CX + x0 * o.cr - y0 * o.sr), y = Math.round(CY + x0 * o.sr + y0 * o.cr), z = s * o.cq;
        const near = 0.5 + 0.5 * z / o.a, inside = Math.hypot(x - CX, y - CY) < R + 0.5;
        if (inside) { if (z > 0) frontOrbit.push(x, y, near); continue; }
        if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
        const k = y * COLS + x, am = 0.35 + 0.4 * near;
        bg.r[k] += (ARC[0] - bg.r[k]) * am; bg.g[k] += (ARC[1] - bg.g[k]) * am; bg.b[k] += (ARC[2] - bg.b[k]) * am;
        bg.l[k] = Math.max(bg.l[k], 0.2 + 0.2 * near);
      }
    });
    // Readout frame.
    text(bg, PX, HEAD_Y, '20+ SOURCES', HEAD, 0.92);
    for (let x = PX; x <= 197; x++) { bg.set(x, HEAD_Y + 7, x % 2 ? TRACK : mix(TRACK, HEAD, 0.45), 0.3); bg.set(x, RISK_Y - 9, x % 2 ? TRACK : mix(TRACK, HEAD, 0.45), 0.3); }
    for (let i = 0; i < 10; i++) {
      const y = ROW_Y + i * ROW_H;
      for (let r = 1; r <= 3; r++) for (let x = 0; x < BAR_W; x++) bg.set(BAR_X + x, y + r, TRACK, r === 2 ? 0.3 : 0.2);
      for (let m = 0; m < 3; m++) bg.set(TICK_X + m * 2, y + 2, TRACK, 0.3);
    }
    text(bg, PX, RISK_Y - 2, 'RISK', mix(LABEL, RED, 0.35), 0.8);

    for (let i = 0; i < 1100; i++) {
      const x = Math.floor(hash(i, 11) * 141), y = Math.floor(hash(i, 12) * ROWS), d = Math.hypot(x - CX, y - CY);
      if (d < R + 3 || (i >= 420 && hash(i, 19) > galaxy(x, y) * 1.2)) continue;   // the later ones crowd into the galactic band
      const m = hash(i, 14);
      stars.push({ k: y * COLS + x, p: hash(i, 13) * TAU, s: 0.5 + hash(i, 16) * 2.2, m, c: hash(i, 18) > 0.75 ? STAR_B : STAR_A });
    }
  }

  // Everything decided once per run: the target and the order sources fire in.
  function plan(run) {
    let p = plans.get(run);
    if (p) return p;
    const t0 = run * LOOP, rotMid = ROT0 + (t0 + LOOP * 0.5) * SPIN;
    let best = 0, bestScore = 1e9;
    CITIES.forEach(([lat, lon], i) => {
      if (lat < -38 || lat > 58) return;
      const s = Math.abs(wrap(lon * D2R + rotMid + 0.1)) + 0.2 * Math.abs(lat - 28) * D2R + hash(i, run) * 0.04;
      if (s < bestScore) { bestScore = s; best = i; }
    });
    // Give each firing slot a source that stays in view while its pulses fly.
    const pos = { x: 0, y: 0, z: 0, q: 0 }, ok = [], rank = [];
    for (let j = 0; j < 10; j++) {
      const ft = t0 + FIRE0 + j * SLOT, zs = [];
      ok.push([]);
      for (let i = 0; i < 10; i++) {
        zs.push(satPos(i, ft, pos).q);
        ok[j].push(!hidden(pos) && !hidden(satPos(i, ft + 1.1, pos)) && !hidden(satPos(i, ft + 2.2, pos)));
      }
      rank.push([...zs.keys()].sort((a, b) => zs[b] - zs[a] + (hash(a + run * 31, j) - hash(b + run * 31, j)) * 0.5));
    }
    const order = new Array(10).fill(-1), used = new Array(10).fill(false);
    let budget = 4000;
    const solve = j => {
      if (j === 10) return true;
      for (const i of rank[j]) {
        if (used[i] || !ok[j][i] || budget-- < 0) continue;
        used[i] = true; order[j] = i;
        if (solve(j + 1)) return true;
        used[i] = false;
      }
      return false;
    };
    if (!solve(0)) {
      used.fill(false);
      for (let j = 0; j < 10; j++) { const i = rank[j].find(s => !used[s] && ok[j][s]) ?? rank[j].find(s => !used[s]); used[i] = true; order[j] = i; }
    }
    const slot = new Array(10);
    order.forEach((i, j) => { slot[i] = j; });
    p = { t0, lat: CITIES[best][0] * D2R, lon: CITIES[best][1] * D2R, slot };
    if (plans.size > 8) plans.clear();
    plans.set(run, p);
    return p;
  }

  function frame(t, px) {
    if (!built) { built = true; buildTextures(); buildGlobe(); buildBackdrop(); }
    const run = Math.floor(t / LOOP), P = plan(run), tr0 = t - P.t0;
    const rot = ROT0 + t * SPIN;
    const vis = smooth(0.1, 0.8, tr0) * smooth(17.5, 16.4, tr0);

    const put = (x, y, c, a, l) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
      const k = y * COLS + x;
      f.r[k] += (c[0] - f.r[k]) * a; f.g[k] += (c[1] - f.g[k]) * a; f.b[k] += (c[2] - f.b[k]) * a;
      if (l > f.l[k]) f.l[k] = l;
    };

    f.copyFrom(bg);

    // ── Radar sweep and stars ──
    const sweep = wrap(t * 0.42);
    for (let i = 0; i < radarCells.length; i++) {
      let da = sweep - radarAng[i * 2]; da -= TAU * Math.floor(da / TAU);
      if (da > 1.6) continue;
      const a = Math.exp(-da * 2.6) * radarAng[i * 2 + 1], k = radarCells[i];
      f.r[k] += (ARC[0] - f.r[k]) * a * 0.6; f.g[k] += (ARC[1] - f.g[k]) * a * 0.6; f.b[k] += (ARC[2] - f.b[k]) * a * 0.6;
      f.l[k] += a * 0.22;
    }
    for (const s of stars) {
      const tw = 0.62 + 0.38 * Math.sin(t * s.s + s.p), k = s.k;
      const l = (0.15 + 0.6 * s.m ** 4) * tw;
      if (l < f.l[k]) continue;
      f.r[k] = s.c[0]; f.g[k] = s.c[1]; f.b[k] = s.c[2]; f.l[k] = l;
    }

    // ── The globe ──
    for (let i = 0; i < gn; i++) {
      const k = gk[i];
      let G = glon[i] - rot; G -= TAU * Math.floor((G + PI) / TAU);
      const fu = (G + PI) / TAU;
      const ti = gtv[i] + Math.min(TXW - 1, (fu * TXW) | 0);
      const day = gday[i], dif = gdif[i], land = tf[ti], sh = 0.32 + 0.8 * dif;
      let r = tr[ti] * sh, g = tg[ti] * sh, b = tb[ti] * sh, l = tl[ti] / 255 * (0.74 + 0.26 * dif);
      if (!land) { const s = gspec[i]; r += s * 170; g += s * 190; b += s * 200; l += s * 0.5; }
      const nr = land ? 30 : 13, ng = land ? 56 : 29, nb = land ? 88 : 72, nl = land ? 0.44 : 0.29;
      r = nr + (r - nr) * day; g = ng + (g - ng) * day; b = nb + (b - nb) * day; l = nl + (l - nl) * day;
      // Graticule: moving meridians, fixed parallels.
      let a = G / STEP; a = Math.abs(a - Math.round(a)) * STEP / ggl[i];
      const ga = Math.max(a < 0.5 ? (1 - 0.5 * a) * gmf[i] : 0, gpar[i]);
      if (ga > 0.02) {
        const s = ga * (0.42 + 0.48 * day) * (land ? 0.62 : 1);
        r += (GRAT[0] - r) * s; g += (GRAT[1] - g) * s; b += (GRAT[2] - b) * s;
        l = Math.max(l, ga * (0.42 + 0.3 * day));
      }
      // City lights on the night side.
      if (day < 0.55) {
        const li = glv[i] + Math.min(LW - 1, (fu * LW) | 0), lt = lightTex[li];
        if (lt) {
          const s = lt / 255 * (1 - day / 0.55) * (0.82 + 0.18 * Math.sin(t * 2.3 + li));
          r += (AMBER[0] - r) * s; g += (AMBER[1] - g) * s; b += (AMBER[2] - b) * s;
          l = Math.max(l, 0.3 + s * 0.65);
        }
      }
      const rim = grim[i];
      r += ATM[0] * rim * 0.7; g += ATM[1] * rim * 0.7; b += ATM[2] * rim * 0.7; l += rim * 0.2;
      const cov = gcov[i];
      if (cov < 1) { r = f.r[k] + (r - f.r[k]) * cov; g = f.g[k] + (g - f.g[k]) * cov; b = f.b[k] + (b - f.b[k]) * cov; l = f.l[k] + (l - f.l[k]) * cov; }
      f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l > 1 ? 1 : l;
    }
    for (let i = 0; i < frontOrbit.length; i += 3) put(frontOrbit[i], frontOrbit[i + 1], ARC, 0.5, 0.5);

    // ── Target and what has been found around it ──
    const tv = toView(P.lat, P.lon + rot, [0, 0, 0]);
    const tx = CX + R * tv[0], ty = CY + R * tv[1], tShow = tv[2] > 0.05 ? smooth(0.2, 0.9, tr0) * smooth(17.5, 16.6, tr0) : 0;
    // A circle drawn on the sphere around the target, so it foreshortens properly.
    let ux = tv[1], uy = -tv[0]; const um = Math.hypot(ux, uy) || 1; ux /= um; uy /= um;
    const vx = -tv[2] * uy, vy = tv[2] * ux, vz = tv[0] * uy - tv[1] * ux;
    const ring = (rho, n, c, a, l) => {
      const cr = Math.cos(rho), sr = Math.sin(rho);
      for (let q = 0; q < n; q++) {
        const th = q / n * TAU, ct = Math.cos(th), st = Math.sin(th);
        if (tv[2] * cr + vz * st * sr < 0.02) continue;
        put(CX + R * (tv[0] * cr + (ux * ct + vx * st) * sr), CY + R * (tv[1] * cr + (uy * ct + vy * st) * sr), c, a, l);
      }
    };

    const sat = [], pos = [0, 0, 0];
    for (let i = 0; i < 10; i++) {
      const s = satPos(i, t, { x: 0, y: 0, z: 0, q: 0 });
      s.tau = tr0 - FIRE0 - P.slot[i] * SLOT;
      s.hidden = hidden(s);
      sat.push(s);
    }

    if (tShow > 0) {
      for (let i = 0; i < 10; i++) for (let m = 0; m < 3; m++) {
        const age = sat[i].tau - m * GAP - FLIGHT;
        if (age < 0) continue;
        // A persistent finding near the target.
        const fl = P.lat + (hash(i * 3 + m, run * 7 + 1) - 0.5) * 0.44, fo = P.lon + (hash(i * 3 + m, run * 7 + 2) - 0.5) * 0.56;
        toView(fl, fo + rot, pos);
        if (pos[2] > 0.05) put(CX + R * pos[0], CY + R * pos[1], mix(SOURCES[i].c, WHITE, 0.35), 0.9 * tShow, (0.72 + 0.2 * smooth(0.6, 0, age)) * tShow);
        // The ripple of its arrival.
        if (age < 0.9) { const w = 1 - age / 0.9; ring(0.05 + age * 0.3, 44, HOT, w * 0.85 * tShow, (0.45 + 0.5 * w) * tShow); }
      }
      const lock = smooth(1.3, 0.2, tr0);
      if (lock > 0.01) ring(0.1 + lock * 0.6, 56, CORAL, 0.8 * tShow, 0.75 * tShow);
      const beat = (t * 0.6) % 1;
      ring(0.1 + beat * 0.16, 36, CORAL, (1 - beat) * 0.8 * tShow, (0.35 + 0.5 * (1 - beat)) * tShow);
      ring(0.085, 24, CORAL, 0.9 * tShow, 0.85 * tShow);
      put(tx, ty, WHITE, tShow, tShow);
    }

    // ── Sources, their query arcs and pulses ──
    for (let i = 0; i < 10; i++) {
      const s = sat[i], src = SOURCES[i], tau = s.tau;
      const lineA = smooth(0, 0.2, tau) * smooth(2 * GAP + FLIGHT + 0.55, 2 * GAP + FLIGHT, tau) * tShow;
      if (lineA > 0.01 && !s.hidden) {
        const mx = (s.x + tx) / 2, my = (s.y + ty) / 2, len = Math.hypot(s.x - tx, s.y - ty);
        const ox = mx - CX, oy = my - CY, om = Math.hypot(ox, oy) || 1;
        const bx = mx + ox / om * len * 0.34, by = my + oy / om * len * 0.34;
        const n = Math.ceil(len * 1.5), first = clamp(tau / FLIGHT);
        for (let q = 0; q <= n; q++) {
          const u = q / n, w = 1 - u;
          const x = w * w * s.x + 2 * w * u * bx + u * u * tx, y = w * w * s.y + 2 * w * u * by + u * u * ty;
          let hot = 0;
          for (let m = 0; m < 3; m++) {
            const h = (tau - m * GAP) / FLIGHT;
            if (h <= 0 || h >= 1) continue;
            const d = h - u;
            if (d >= 0 && d < 0.2) hot = Math.max(hot, 1 - d / 0.2);
            else if (d < 0 && d > -0.02) hot = Math.max(hot, 0.8);
          }
          if (hot > 0) put(x, y, hot > 0.8 ? HOT : mix(src.c, AMBER, 0.35 + 0.65 * hot), (0.55 + 0.45 * hot) * lineA, (0.42 + 0.58 * hot * hot) * lineA);
          else if (u <= first) put(x, y, mix(ARC, src.c, 0.5), 0.6 * lineA, 0.36 * lineA);
        }
      }
      if (s.hidden) continue;
      // The satellite: bright bus, two solar wings, antenna stubs.
      const q = s.q, live = tau > 0 && tau < 2 * GAP + FLIGHT, br = 0.5 + 0.5 * q;
      const x = Math.round(s.x), y = Math.round(s.y);
      if (live) for (let e = 0; e < 12; e++) {
        const th = e / 12 * TAU + t * 2, pr = 3.4 + 0.6 * Math.sin(t * 7);
        put(x + Math.cos(th) * pr, y + Math.sin(th) * pr, AMBER, 0.7, 0.55);
      }
      put(x - 1, y, src.c, 1, 0.8 * br + 0.15); put(x + 1, y, src.c, 1, 0.8 * br + 0.15);
      if (q > 0.3) { put(x - 2, y, src.c, 0.85, 0.62 * br + 0.1); put(x + 2, y, src.c, 0.85, 0.62 * br + 0.1); }
      put(x, y - 1, src.c, 0.6, 0.4 * br + 0.12); put(x, y + 1, src.c, 0.6, 0.4 * br + 0.12);
      put(x, y, mix(src.c, WHITE, live ? 1 : 0.65), 1, 0.7 + 0.3 * q);
    }

    // ── Readout ──
    for (let i = 0; i < 10; i++) {
      const src = SOURCES[i], y = ROW_Y + i * ROW_H, tau = sat[i].tau;
      let prog = 0;
      for (let m = 0; m < 3; m++) prog += [0.42, 0.33, 0.25][m] * smooth(0, 0.4, tau - m * GAP - FLIGHT);
      const live = tau > 0 && prog < 1, done = prog >= 1;
      const lc = live ? mix(src.c, WHITE, 0.25 + 0.2 * Math.sin(t * 9)) : done ? mix(LABEL_DONE, src.c, 0.25) : LABEL;
      text(f, PX, y, src.name, mix(LABEL, lc, vis), 0.7 + 0.25 * vis * (live || done ? 1 : 0));
      const w = prog * BAR_W * vis;
      for (let x = 0; x < BAR_W; x++) {
        const a = clamp(w - x);
        if (a <= 0) break;
        const head = !done && x >= w - 1.5;
        const sheen = done ? 0.12 * smooth(0.25, 0, Math.abs(((t * 0.5 + i * 0.13) % 1) * (BAR_W + 8) - 4 - x) / 6) : 0;
        const c = head ? mix(src.c, WHITE, 0.7) : mix(src.c, WHITE, sheen * 2.5);
        for (let r = 1; r <= 3; r++) put(BAR_X + x, y + r, c, a, (r === 2 ? 0.98 : 0.66) * a);
      }
      for (let m = 0; m < 3; m++) {
        const age = tau - m * GAP - FLIGHT;
        if (age < 0 || vis <= 0) continue;
        const fl = smooth(0.5, 0, age);
        for (let r = 1; r <= 3; r++) put(TICK_X + m * 2, y + r, mix(AMBER, HOT, fl), vis, (r === 2 ? 0.95 : 0.5 + 0.3 * fl) * vis);
      }
    }
    for (let i = 0; i < 4; i++) {
      const age = tr0 - LED_ON[i], on = smooth(0, 0.25, age) * vis, pop = smooth(0.7, 0, age) * (age > 0 ? 1 : 0);
      const pulse = 0.86 + 0.14 * Math.sin(t * (i % 2 ? 5.5 : 3.2) + i);
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > 4.3) continue;
        if (d <= 3.3) {
          const rimOff = d > 2.4 ? 0.36 : 0.2;
          const c = mix(mix(TRACK, LED_C[i], 0.22), mix(LED_C[i], WHITE, smooth(2.4, 0, d) * (0.45 + 0.4 * pop)), on);
          put(LED_X[i] + dx, RISK_Y + dy, c, 1, rimOff + (0.98 * pulse - 0.1 * d * (1 - pop) - rimOff) * on);
        } else if (on > 0) put(LED_X[i] + dx, RISK_Y + dy, LED_C[i], 0.5 * on * (0.5 + 0.5 * pop), (0.22 + 0.3 * pop) * on);
      }
    }
    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 20, ground: '#03060f', still: 11.6, frame };
}
