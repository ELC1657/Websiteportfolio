// Oxford at blue hour in winter rain: the Radcliffe Camera floodlit from below,
// St Mary's spire and the All Souls towers behind it, slate rooftops running
// off to the left, wet cobbles in front carrying the window light.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth, stamp } from '../kit.js';

const COLS = 288, ROWS = 120, GY = 100; // GY: first row of the street
const CX = 196;                         // axis of the Camera
const MX = 269, MY = 15;                // moon

const SKY_TOP = hex('#0a1034'), SKY_MID = hex('#26348a'), SKY_PLUM = hex('#6e3f84'), EMBER = hex('#ec8f58');
const FLOOD = hex('#a86a44'), MOON = hex('#f3ecd2'), MOON_GLOW = hex('#5a66a8');
const CLOUD_COOL = hex('#5a61a8'), CLOUD_WARM = hex('#e08a80');
const S_LIT = hex('#ffd890'), S_MID = hex('#d4914e'), S_SHADE = hex('#4a2f46'), HAZE = hex('#3a3160');
const LEAD_DARK = hex('#1e2440'), LEAD = hex('#7f8cb0'), LEAD_HI = hex('#c3cde6'), LEAD_WARM = hex('#c79a72');
const WARM = hex('#ffcf7a'), WARM_DEEP = hex('#ff9d4d'), WARM_PALE = hex('#fff0be'), COOL = hex('#a9c4ff'), ROSE = hex('#d98aa8');
const GLASS = hex('#1c2244'), RECESS = hex('#2a1b2c'), IRON = hex('#0b0d1c');
const FAR = hex('#3a3470'), ROOF_FAR = hex('#303a74'), WALL_FAR = hex('#1b1e44');
const ROOF_NEAR = hex('#232b5c'), ROOF_SHEEN = hex('#6474b4'), WALL_NEAR = hex('#0d1026'), BRICK = hex('#2a1c2a');
const BARK = hex('#130f1e'), BARK_LIT = hex('#7c5334');
const STREET = hex('#080a18'), RAIN = hex('#9fb0dc'), BIRD = hex('#8f8cc0');

const RIDER = [
  '      hh     ',
  '     jjh     ',
  '    jjjj     ',
  '   jjjj===L  ',
  '  r jl   =   ',
  ' www ll  www ',
  'w   wfffw   w',
  'w   w   w   w',
  ' www     www ',
];

const DEG = Math.PI / 180;

export default function oxford() {
  const land = new Layer(COLS, ROWS);   // static: every building, tree and lamp post
  const sky = new Layer(COLS, ROWS);    // static: dusk gradient, horizon band, glows
  const f = new Layer(COLS, ROWS);      // composed frame
  const N = COLS * ROWS;
  const cob = new Float32Array(N), puddle = new Float32Array(N);
  const accR = new Float32Array(COLS), accG = new Float32Array(COLS), accB = new Float32Array(COLS), accW = new Float32Array(COLS);
  const tmpW = new Float32Array(COLS);
  let lights = [], stars = [], lamps = [], drops = [], moonCells = [], toggle = [], built = false;

  const up = y => clamp((GY - y) / 95);

  // Honey limestone: `d` runs from floodlit (0) to plum shadow (1).
  function stone(x, y, d, haze = 0) {
    d = clamp(d + (hash(x * 5 + 1, y * 3 + 7) - 0.5) * 0.07);
    let c = d < 0.5 ? mix(S_LIT, S_MID, d * 2) : mix(S_MID, S_SHADE, (d - 0.5) * 2);
    if (haze) c = mix(c, HAZE, haze);
    land.set(x, y, c, (1 - d * 0.5) * (1 - haze * 0.35));
  }
  // A lit window cell. Cells sharing `gid` flicker together.
  function lightAt(x, y, c, b, gid) {
    if (x < 0 || x >= COLS || y < 0 || y >= GY) return;
    land.set(x, y, c, b);
    lights.push({ k: y * COLS + x, x, y, c, b, p: hash(gid, 11) * 6.28, s: 0.35 + hash(gid, 12) * 1.5 });
  }
  const glass = (x, y, l = 0.5) => land.set(x, y, mix(GLASS, COOL, 0.12 * hash(x, y)), l);

  // ── Far skyline and the two rows of houses ──
  function skyline() {
    for (let x = 0; x < COLS; x++) {
      let h = 20 + 7 * fbm(x * 0.045 + 5, 2.2, 3) + (hash(x >> 2, 91) < 0.3 ? 2 : 0);
      for (const [c, top, w] of [[22, 31, 3], [61, 35, 2], [84, 29, 4], [109, 33, 2], [171, 30, 3]]) {
        const dx = Math.abs(x - c);
        if (dx <= w) h = Math.max(h, top - dx * (w < 3 ? 4 : 1.5));   // distant spires and towers
      }
      for (let y = GY - Math.round(h); y < GY; y++) {
        const a = (GY - y) / h;
        land.set(x, y, mix(FAR, SKY_PLUM, 0.35 * (1 - a) + 0.15 * noise(x * 0.4, y * 0.6)), 0.2 + 0.05 * a);
      }
    }
  }

  function houses(x0, x1, topLo, topHi, wallC, roofC, winP, winB, seed, lv) {
    let x = x0, i = 0;
    while (x < x1) {
      const w = 11 + Math.floor(hash(i, seed) * 12);
      const top = topLo + Math.floor(hash(i, seed + 1) * (topHi - topLo + 1));
      const gableFront = hash(i, seed + 2) < 0.42;
      const quiet = smooth(150, 95, x + w / 2);                    // dimmer where the page text sits
      for (let y = top; y < GY; y++) for (let xx = x; xx < x + w; xx++) {
        const tex = noise(xx * 0.7 + seed, y * 0.9);
        land.set(xx, y, mix(wallC, BRICK, tex * 0.5 * (1 - quiet * 0.6)), lv * (0.62 + 0.2 * tex));
      }
      let peak = top;
      if (gableFront) {
        const rh = Math.min(8, Math.floor(w / 2));
        for (let j = 0; j < rh; j++) {
          const inset = Math.round((j + 1) * (w / 2) / (rh + 0.5));
          for (let xx = x + inset; xx < x + w - inset; xx++) {
            const edge = xx === x + inset || xx === x + w - inset - 1;
            land.set(xx, top - 1 - j, edge ? mix(roofC, ROOF_SHEEN, xx > x + w / 2 ? 0.85 : 0.3) : mix(wallC, BRICK, 0.35), lv * (edge ? 1.45 : 0.85));
          }
        }
        peak = top - rh;
        // Attic window under the gable.
        if (rh > 4) { if (hash(i, seed + 20) < winP * 1.3) lightAt(x + (w >> 1), top - 2, WARM, winB, seed * 131 + i); else glass(x + (w >> 1), top - 2); }
      } else {
        const rh = 3 + Math.floor(hash(i, seed + 3) * 4);
        for (let j = 0; j < rh; j++) for (let xx = x - 1 + (j >> 1); xx <= x + w - (j >> 1); xx++) {
          const sheen = smooth(0.45, 0.8, noise(xx * 0.22 + seed, (top - j) * 1.3)) * (0.35 + 0.65 * (j / rh));
          const ridge = j === rh - 1;
          land.set(xx, top - 1 - j, mix(roofC, ROOF_SHEEN, ridge ? 0.8 : sheen * 0.6), lv * (ridge ? 1.5 : 1.15 + 0.25 * sheen));
        }
        peak = top - rh;
        // Dormers with their own little gables.
        for (let dx = 3; dx < w - 3; dx += 6) if (rh >= 4 && hash(i * 9 + dx, seed + 4) < 0.5) {
          land.set(x + dx, top - 2, wallC, lv); land.set(x + dx + 1, top - 2, wallC, lv);
          land.set(x + dx, top - 3, ROOF_SHEEN, lv * 1.1); land.set(x + dx + 1, top - 3, ROOF_SHEEN, lv * 1.1);
          if (hash(i * 5 + dx, seed + 5) < winP) lightAt(x + dx, top - 2, WARM_DEEP, winB * 0.85, seed * 77 + i * 9 + dx);
        }
      }
      // Chimney stacks with pots.
      const nch = 1 + (hash(i, seed + 6) < 0.5 ? 1 : 0);
      for (let c = 0; c < nch; c++) {
        const cxx = x + 2 + Math.floor(hash(i, seed + 7 + c) * (w - 5));
        const base = gableFront ? top - 1 - Math.floor(Math.min(cxx - x, x + w - 1 - cxx) * 0.8) : peak;
        const ct = Math.min(base, peak + 1) - 3;
        for (let y = ct; y <= base; y++) { land.set(cxx, y, mix(BRICK, wallC, 0.3), lv * 1.05); land.set(cxx + 1, y, mix(BRICK, ROOF_SHEEN, 0.25), lv * 1.15); }
        land.set(cxx, ct - 1, BRICK, lv * 0.9);
        if (hash(i, seed + 9 + c) < 0.6) land.set(cxx + 1, ct - 1, BRICK, lv * 0.9);
      }
      // Sash windows in rows.
      for (let wy = top + 2; wy < GY - 3; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) {
        const gid = seed * 1000 + wx * 37 + wy;
        const on = hash(wx * 3 + seed, wy * 7) < winP * (1 - quiet * 0.72);
        for (let j = 0; j < 2; j++) {
          if (on) lightAt(wx, wy + j, hash(gid, 2) < 0.3 ? WARM_DEEP : hash(gid, 3) < 0.12 ? COOL : WARM, winB * (1 - quiet * 0.4) * (0.75 + 0.25 * hash(gid, 4)), gid);
          else glass(wx, wy + j, lv * 0.8);
        }
      }
      x += w + (hash(i, seed + 12) < 0.25 ? 1 : 0);
      i++;
    }
  }

  // ── University Church of St Mary: nave, tower, pinnacle cluster, spire ──
  function church() {
    const cx = 246, HZ = 0.2;
    for (let x = 222; x <= 272; x++) {
      if (x % 2 === 0) stone(x, 80, 0.8, HZ + 0.2);
      for (let y = 81; y < GY; y++) stone(x, y, 0.72 + up(y) * 0.5 + (y === 81 ? -0.1 : 0), HZ + 0.2);
    }
    for (let wx = 224; wx < 271; wx += 7) {
      const on = hash(wx, 51) < 0.5, tint = hash(wx, 52) < 0.4 ? ROSE : hash(wx, 53) < 0.4 ? COOL : WARM;
      for (let y = 85; y <= 93; y++) for (let j = 0; j < 3; j++) {
        if (y === 85 && j !== 1) continue;
        if (on && !(j === 1 && y > 86 && y % 3 === 0)) lightAt(wx + j, y, tint, 0.72, wx * 5 + 900); else glass(wx + j, y);
      }
    }
    // Tower with corner buttresses.
    for (let y = 50; y < GY; y++) for (let x = 238; x <= 254; x++) {
      const butt = x === 238 || x === 254;
      if (butt && y < 58) continue;
      const u = (x - cx) / 8;
      let d = 0.5 + up(y) * 0.45 + (u < 0 ? 0.14 : 0) + (butt ? -0.1 : 0);
      if (y === 70 || y === 53 || y === 84) d -= 0.16;
      stone(x, y, d, HZ);
    }
    // Belfry lancets with louvres.
    for (const x0 of [241, 247]) for (let y = 55; y <= 67; y++) for (let j = 0; j < 3; j++) {
      if (y === 55 && j !== 1) continue;
      land.set(x0 + j + (x0 === 247 ? 1 : 0), y, y % 2 ? RECESS : mix(RECESS, S_SHADE, 0.6), 0.55);
    }
    for (let y = 74; y <= 78; y++) { lightAt(245, y, WARM, 0.7, 941); lightAt(247, y, WARM, 0.7, 941); land.set(246, y, RECESS, 0.5); }
    // Pinnacles crowding the base of the spire.
    for (const [px, top, w] of [[239, 37, 1], [253, 37, 1], [242, 33, 0], [250, 33, 0], [246, 41, 2]]) {
      for (let y = top; y < 50; y++) {
        const half = Math.min(w, Math.floor((y - top) / 3));
        for (let x = px - half; x <= px + half; x++) stone(x, y, 0.42 + up(y) * 0.55 + (x < px ? 0.1 : -0.04), HZ);
        if ((y - top) % 3 === 2 && y < 47) { stone(px - half - 1, y, 0.7, HZ); stone(px + half + 1, y, 0.55, HZ); }
      }
    }
    // The spire: shaded west face, lit east face, crockets up the arrises.
    for (let y = 11; y < 50; y++) {
      const half = 5.4 * (y - 10) / 39;
      for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
        const d = 0.5 + up(y) * 0.2 + (x < cx ? 0.2 : x === cx ? -0.22 : -0.08);
        stone(x, y, d, HZ + 0.08);
      }
      if (y % 3 === 0 && y > 13) { stone(Math.ceil(cx - half) - 1, y, 0.85, HZ + 0.1); stone(Math.floor(cx + half) + 1, y, 0.62, HZ + 0.1); }
    }
    for (const [x, y] of [[244, 41], [248, 41], [244, 42], [248, 42], [245, 28], [247, 28]]) land.set(x, y, RECESS, 0.5);
    land.set(cx, 10, S_MID, 0.75); land.set(cx, 9, S_MID, 0.7); land.set(cx, 8, WARM, 0.7);
    land.set(cx - 1, 9, S_MID, 0.5); land.set(cx + 1, 9, S_MID, 0.5);
  }

  // ── All Souls: Hawksmoor's twin towers and the wall between ──
  function allSouls() {
    const HZ = 0.26;
    for (let x = 256; x < COLS; x++) {
      if (x % 2) stone(x, 82, 0.85, HZ + 0.2);
      for (let y = 83; y < GY; y++) stone(x, y, 0.78 + up(y) * 0.5, HZ + 0.2);
    }
    for (let wx = 258; wx < COLS - 2; wx += 5) for (let y = 88; y <= 93; y++) {
      if (hash(wx, 71) < 0.45) lightAt(wx, y, WARM, 0.7, wx + 700); else glass(wx, y);
    }
    for (const cx of [264, 278]) {
      for (let y = 46; y < GY; y++) {
        const half = y < 58 ? 2 : y < 74 ? 3 : 4;
        for (let x = cx - half; x <= cx + half; x++) {
          let d = 0.46 + up(y) * 0.4 + (x < cx ? 0.16 : 0) + (Math.abs(x - cx) === half ? -0.08 : 0);
          if (y === 58 || y === 74 || y === 46) d -= 0.18;
          stone(x, y, d, HZ);
        }
      }
      for (let y = 48; y <= 55; y++) { land.set(cx - 1, y, RECESS, 0.5); land.set(cx + 1, y, RECESS, 0.5); }
      for (let y = 62; y <= 71; y++) { land.set(cx - 1, y, RECESS, 0.5); land.set(cx + 1, y, RECESS, 0.5); }
      for (let y = 78; y <= 81; y++) lightAt(cx, y, WARM, 0.75, cx + 800);
      // Corner pinnacles at each set-back, then the crown.
      for (const [dx, base, tall] of [[-4, 74, 3], [4, 74, 3], [-3, 58, 4], [3, 58, 4], [-2, 46, 4], [2, 46, 4]]) {
        for (let j = 1; j <= tall; j++) stone(cx + dx, base - j, 0.5 + up(base) * 0.5 + (dx < 0 ? 0.1 : 0), HZ);
      }
      for (let y = 38; y < 46; y++) { stone(cx, y, 0.62, HZ); if (y > 41) { stone(cx - 1, y, 0.74, HZ); stone(cx + 1, y, 0.6, HZ); } }
      land.set(cx, 37, S_MID, 0.5);
    }
  }

  // ── The Schools range with its gate tower, left of the Camera ──
  function schools() {
    for (let x = 120; x <= 167; x++) {
      const fade = smooth(166, 120, x) * 0.2;
      if (x % 2 === 0) stone(x, 76, 0.78 + fade, 0.3);
      for (let y = 77; y < GY; y++) stone(x, y, 0.68 + up(y) * 0.5 + fade + (y === 77 || y === 95 ? -0.12 : 0) + (y % 4 === 0 ? 0.04 : 0), 0.3);
    }
    for (let px = 123; px <= 167; px += 8) {
      for (let y = 70; y <= 76; y++) stone(px, y, 0.74, 0.3);
      stone(px - 1, 73, 0.9, 0.3); stone(px + 1, 73, 0.78, 0.3);
    }
    for (let wx = 125; wx < 164; wx += 8) {
      if (wx + 4 >= 137 && wx <= 149) continue;
      const on = hash(wx, 31) < 0.62, gid = wx * 3 + 400;
      for (let y = 81; y <= 92; y++) for (let j = 0; j < 5; j++) {
        if (y === 81 && (j === 0 || j === 4)) continue;
        if (j === 2 || y === 86) { land.set(wx + j, y, on ? mix(S_SHADE, WARM_DEEP, 0.35) : RECESS, 0.55); continue; }
        if (on) lightAt(wx + j, y, y < 86 ? WARM_PALE : WARM, 0.82 * (0.8 + 0.2 * smooth(120, 160, wx)), gid); else glass(wx + j, y);
      }
    }
    // Gate tower.
    for (let y = 60; y < GY; y++) for (let x = 138; x <= 148; x++) {
      let d = 0.6 + up(y) * 0.45 + (x < 141 ? 0.1 : 0) + (x === 138 || x === 148 ? -0.1 : 0);
      if (y === 60 || y === 67 || y === 75 || y === 84) d -= 0.16;
      stone(x, y, d, 0.25);
    }
    for (let x = 138; x <= 148; x += 2) stone(x, 59, 0.78, 0.25);
    for (const [px, tall] of [[138, 6], [148, 6], [143, 4]]) for (let j = 1; j <= tall; j++) stone(px, 59 - j, 0.78 + j * 0.02, 0.28);
    for (const y of [63, 64]) for (const x of [142, 143, 144]) { glass(x, y); toggle.push(y * COLS + x); }
    for (let y = 69; y <= 73; y++) for (const x of [141, 142, 144, 145]) lightAt(x, y, WARM, 0.85, 451);
    for (let y = 78; y <= 82; y++) for (const x of [141, 142, 144, 145]) glass(x, y);
    for (let y = 89; y < GY; y++) for (let x = 141; x <= 145; x++) if (!(y === 89 && (x === 141 || x === 145))) land.set(x, y, RECESS, 0.5);
  }

  // ── The Radcliffe Camera ──
  function camera() {
    const cyl = (y0, y1, hw, fn) => {
      for (let y = y0; y <= y1; y++) for (let x = CX - hw; x <= CX + hw; x++) {
        const u = (x - CX) / (hw + 0.5);
        fn(x, y, x - CX, (1 - Math.sqrt(1 - u * u)) * 0.62 + (u < 0 ? 0.05 : 0));
      }
    };
    const bays = [0, 22.5, -22.5, 45, -45, 67.5, -67.5], pairs = [11.25, 33.75, 56.25, 78.75];
    const proj = (hw, deg) => Math.round((hw + 0.5) * Math.sin(deg * DEG));
    const pairSet = hw => { const s = new Set(); for (const p of pairs) for (const o of [-3, 3]) for (const sg of [-1, 1]) s.add(sg * proj(hw, p + o)); return s; };

    // Rusticated ground storey.
    cyl(79, GY - 1, 33, (x, y, o, side) => {
      const course = (y - 79) % 3 === 0 ? 0.15 : 0, joint = (o + ((y - 79) / 3 | 0) * 2 + 400) % 5 === 0 ? 0.07 : 0;
      stone(x, y, 0.04 + side + up(y) * 0.45 + course + joint);
    });
    for (let x = CX - 35; x <= CX + 35; x++) stone(x, GY - 1, 0.1 + Math.abs(x - CX) / 120);
    for (const b of bays) {
      const bx = CX + proj(33, b), half = Math.round(3.3 * Math.cos(b * DEG)), c = Math.cos(b * DEG);
      const gid = 500 + Math.round(b);
      for (let y = 84; y < GY - 1; y++) {
        const h = y === 84 ? Math.max(0, half - 2) : y === 85 ? Math.max(0, half - 1) : half;
        if (y === 84 && half < 2) continue;
        for (let x = bx - h; x <= bx + h; x++) {
          const frame = Math.abs(x - bx) === h || y === 84 || (half > 1 && y === 85 && Math.abs(x - bx) === h);
          if (frame && half > 1) land.set(x, y, RECESS, 0.6);
          else if (half > 1 && (x === bx || y === 90 || y === 95)) land.set(x, y, mix(RECESS, WARM_DEEP, 0.45), 0.6);
          else lightAt(x, y, y < 90 ? WARM_PALE : WARM, (0.72 + 0.26 * c) * (y > 95 ? 0.85 : 1), gid);
        }
      }
      // Keystone and pediment over each arch.
      if (half > 1) { for (let x = bx - half; x <= bx + half; x++) stone(x, 82, 0.02); stone(bx, 81, 0.02); stone(bx - 1, 81, 0.1); stone(bx + 1, 81, 0.1); }
    }
    for (let x = CX - 34; x <= CX + 34; x++) { stone(x, 78, 0.0 + Math.abs(x - CX) / 90); stone(x, 77, 0.3 + Math.abs(x - CX) / 110); }

    // Main drum: paired Corinthian columns, two tiers of windows in each bay.
    const cols27 = pairSet(27);
    cyl(52, 76, 27, (x, y, o, side) => {
      if (cols27.has(o)) stone(x, y, -0.03 + side * 0.75 + up(y) * 0.5 + (y === 52 ? -0.08 : 0) + (y === 76 ? -0.05 : 0));
      else stone(x, y, 0.4 + side + up(y) * 0.5 + (y % 4 === 1 ? 0.05 : 0));
    });
    for (const [a, b, id] of [[-1, 1, 0], [10, 12, 1], [-12, -10, 2], [19, 20, 3], [-20, -19, 4], [25, 25, 5], [-25, -25, 6]]) {
      const lowOn = hash(id, 601) < 0.72 || id === 0, hiOn = hash(id, 602) < 0.45;
      const dim = 1 - Math.abs(a) / 60;
      for (let x = CX + a; x <= CX + b; x++) {
        stone(x, 62, 0.05); // pediment
        for (let y = 63; y <= 72; y++) {
          const bar = y === 67 || (b - a === 2 && x === CX + a + 1 && y > 63);
          if (lowOn) { if (bar) land.set(x, y, mix(RECESS, WARM_DEEP, 0.5), 0.6); else lightAt(x, y, y < 67 ? WARM_PALE : WARM, 0.95 * dim, 610 + id); }
          else if (bar) land.set(x, y, RECESS, 0.5); else glass(x, y);
        }
        stone(x, 73, 0.08);
        for (let y = 55; y <= 58; y++) { if (hiOn) lightAt(x, y, WARM_DEEP, 0.8 * dim, 630 + id); else glass(x, y); }
      }
      if (b - a === 2) stone(CX + a + 1, 61, 0.05);
    }

    // Entablature, then the balustrade with urns over each column pair.
    for (let y = 49; y <= 51; y++) for (let x = CX - 28 - (y === 49 ? 1 : 0); x <= CX + 28 + (y === 49 ? 1 : 0); x++) {
      const u = (x - CX) / 30;
      stone(x, y, (y === 50 ? 0.26 : 0.06) + u * u * 0.4 + (u < 0 ? 0.04 : 0));
    }
    // Attic storey behind the balustrade, with scrolled buttresses under the ribs.
    const ribs22 = new Set(); for (const p of pairs) for (const sg of [-1, 1]) ribs22.add(sg * proj(22, p));
    cyl(39, 48, 22, (x, y, o, side) => {
      if (ribs22.has(o)) stone(x, y, 0.2 + side * 0.8 + (48 - y) * 0.02);
      else stone(x, y, 0.5 + side + (48 - y) * 0.015 + (y === 39 ? -0.22 : 0));
    });
    for (const [a, b, id] of [[-1, 1, 0], [8, 9, 1], [-9, -8, 2], [15, 16, 3], [-16, -15, 4], [20, 20, 5], [-20, -20, 6]]) {
      const on = hash(id, 651) < 0.5;
      for (let x = CX + a; x <= CX + b; x++) for (let y = 41; y <= 43; y++) { if (on) lightAt(x, y, WARM, 0.8, 660 + id); else glass(x, y); }
    }
    for (let x = CX - 23; x <= CX + 23; x++) stone(x, 38, 0.3 + Math.abs(x - CX) / 60);
    const ped = pairSet(28);
    for (let x = CX - 28; x <= CX + 28; x++) {
      const o = x - CX, u = o / 30, side = u * u * 0.4 + (u < 0 ? 0.04 : 0);
      const solid = ped.has(o) || ped.has(o - 1) && ped.has(o + 1);
      stone(x, 46, 0.1 + side);
      if (solid || (o + 100) % 2 === 0) { stone(x, 47, 0.14 + side); stone(x, 48, 0.12 + side); }
      if (ped.has(o) && Math.abs(o) < 27) { stone(x, 45, 0.2 + side); if (ped.has(o + 1) || ped.has(o + 2) || ped.has(o + 3)) stone(x + 1, 44, 0.3 + side); }
    }

    // Lead dome: sixteen ribs, moonlit from the right, warmed underneath by the floodlights.
    const R = 22;
    for (let y = 17; y <= 37; y++) {
      const v = (38 - y) / 21.5, a = R * Math.sqrt(1 - v ** 2.3), cphi = a / R, sphi = Math.sqrt(1 - cphi * cphi);
      const hw = Math.round(a);
      const ribX = new Set(); if (a > 6.5) for (const p of pairs) for (const sg of [-1, 1]) ribX.add(sg * Math.round(a * Math.sin(p * DEG)));
      for (let x = CX - hw; x <= CX + hw; x++) {
        const u = clamp((x - CX) / (a + 0.4), -1, 1), st = u, ct = Math.sqrt(1 - u * u);
        const nx = cphi * st, ny = sphi, nz = cphi * ct;
        const sky1 = clamp(nx * 0.72 + ny * 0.5 + nz * 0.3) ** 1.3;
        const warm = clamp(-ny * 0.45 + nz * 0.9) * smooth(0.75, 0.0, v);
        const rib = ribX.has(x - CX), seam = (y % 4 === 2 ? 0.08 : 0) + (hash(x, y * 3) - 0.5) * 0.08;
        let lum = clamp(0.08 + sky1 * 0.95 - seam + (rib ? 0.26 : -0.03) - (1 - ct) * 0.1);
        let c = lum < 0.6 ? mix(LEAD_DARK, LEAD, lum / 0.6) : mix(LEAD, LEAD_HI, (lum - 0.6) / 0.4);
        c = mix(c, LEAD_WARM, warm * 0.6);
        land.set(x, y, c, 0.46 + 0.4 * lum + 0.22 * warm + (rib ? 0.1 : 0));
      }
    }
    // Lantern, cupola and finial.
    for (let x = CX - 6; x <= CX + 6; x++) stone(x, 16, 0.42 + Math.abs(x - CX) / 30);
    for (let y = 9; y <= 15; y++) for (let x = CX - 4; x <= CX + 4; x++) {
      const o = x - CX;
      if (o % 2 !== 0 && y >= 10 && y <= 13) { if (Math.abs(o) === 1) lightAt(x, y, WARM_DEEP, 0.55, 690); else land.set(x, y, RECESS, 0.5); }
      else stone(x, y, 0.5 + (o < 0 ? 0.12 : 0) + Math.abs(o) * 0.03 + (y === 9 ? -0.1 : 0));
    }
    for (let x = CX - 5; x <= CX + 5; x++) stone(x, 8, 0.5 + Math.abs(x - CX) / 30);
    for (const [y, hw] of [[7, 4], [6, 3], [5, 1]]) for (let x = CX - hw; x <= CX + hw; x++) land.set(x, y, mix(LEAD_DARK, x > CX ? LEAD_HI : LEAD, 0.6 + 0.3 * ((x - CX) / (hw + 1))), 0.72);
    land.set(CX, 4, S_MID, 0.75); land.set(CX, 3, S_MID, 0.6); land.set(CX, 2, WARM, 0.6);
    // Floodlamps on the lawn.
    for (const o of [-30, -18, -6, 6, 18, 30]) lightAt(CX + o, GY - 1, WARM_PALE, 1, 720 + o);
  }

  // Bare winter tree, grown by recursive forking.
  function tree(x, y, ang, len, depth, seed, lit) {
    const x1 = x + Math.sin(ang) * len, y1 = y - Math.cos(ang) * len;
    const steps = Math.ceil(len * 1.4);
    for (let i = 0; i <= steps; i++) {
      const px = Math.round(x + (x1 - x) * i / steps), py = Math.round(y + (y1 - y) * i / steps);
      if (py >= GY) continue;
      const glow = lit * smooth(GY - 34, GY, py);
      const c = mix(BARK, BARK_LIT, glow * 0.18);
      const k = py * COLS + px;
      if (depth === 0 && px >= 0 && px < COLS && py >= 0 && land.l[k] > 0.5) {
        // Twigs are finer than a cell: let the stone behind show through.
        land.r[k] *= 0.5; land.g[k] *= 0.46; land.b[k] *= 0.5; land.l[k] *= 0.82;
        continue;
      }
      land.set(px, py, c, depth > 2 ? 0.8 : depth > 0 ? 0.6 : 0.42);
      if (depth > 3) land.set(px + 1, py, mix(BARK, BARK_LIT, glow * 0.5), 0.8);
    }
    if (depth <= 0) return;
    const n = 2 + (hash(seed, depth) < 0.3 && depth > 1 ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const spread = (j - (n - 1) / 2) * 0.74 + (hash(seed + j, depth * 7) - 0.5) * 0.5;
      tree(x1, y1, (ang + spread) * 0.9, len * (0.7 + 0.14 * hash(seed, j + depth * 3)), depth - 1, seed * 3 + j + 1, lit);
    }
  }

  function lampPost(x, top, b) {
    for (let y = top + 3; y < GY; y++) land.set(x, y, IRON, 0.7);
    land.set(x - 1, GY - 1, IRON, 0.7); land.set(x + 1, GY - 1, IRON, 0.7);
    land.set(x - 1, top + 3, IRON, 0.6); land.set(x + 1, top + 3, IRON, 0.6);
    land.set(x - 1, top, IRON, 0.7); land.set(x, top - 1, IRON, 0.6); land.set(x + 1, top, IRON, 0.7); land.set(x, top, IRON, 0.7);
    lamps.push({ x, y: top + 1, b, p: x * 1.7 });
  }

  function build() {
    built = true;
    // Dusk sky: deep blue down through plum to a fading ember band, dimmer on the left.
    for (let y = 0; y < GY; y++) {
      const v = y / GY;
      for (let x = 0; x < COLS; x++) {
        const wf = 0.3 + 0.7 * smooth(40, 215, x);
        let c = v < 0.42 ? mix(SKY_TOP, SKY_MID, (v / 0.42) ** 1.2) : mix(SKY_MID, SKY_PLUM, smooth(0.42, 0.74, v) * (0.6 + 0.4 * wf));
        const ember = smooth(0.52, 0.86, v) ** 1.5 * wf;
        c = mix(c, EMBER, ember * 0.8);
        const g = Math.exp(-(((x - CX) / 62) ** 2) - ((y - 76) / 36) ** 2);
        c = mix(c, FLOOD, g * 0.34);
        const mg = Math.exp(-Math.hypot(x - MX, y - MY) / 8);
        c = mix(c, MOON_GLOW, mg * 0.5);
        sky.set(x, y, c, 0.17 + 0.3 * v * (0.55 + 0.45 * wf) + ember * 0.3 + g * 0.1 + mg * 0.16 + (hash(x, y) - 0.5) * 0.025);
      }
    }
    // Thin waxing crescent.
    for (let y = MY - 6; y <= MY + 6; y++) for (let x = MX - 6; x <= MX + 6; x++) {
      const d = Math.hypot(x - MX, y - MY), d2 = Math.hypot(x - MX + 2.3, y - MY + 1.2);
      if (d < 5.3 && d2 > 4.9) moonCells.push({ k: y * COLS + x, l: 0.98 - 0.25 * smooth(4.2, 5.3, d) });
      else if (d < 5.3) moonCells.push({ k: y * COLS + x, l: -1 });   // earthshine on the dark limb
    }

    skyline();
    houses(-5, 178, 78, 86, WALL_FAR, ROOF_FAR, 0.16, 0.6, 3, 0.36);
    church();
    allSouls();
    schools();
    camera();
    houses(-3, 119, 87, 93, WALL_NEAR, ROOF_NEAR, 0.24, 0.85, 8, 0.44);
    // Low crenellated wall closing the square on the right.
    for (let x = 231; x < COLS; x++) {
      if (x % 3 !== 0) stone(x, 93, 0.9, 0.35);
      for (let y = 94; y < GY; y++) stone(x, y, 0.86 + (y === 94 ? -0.12 : 0) + 0.2 * noise(x * 0.5, y), 0.35);
    }
    tree(155, GY, 0.04, 11, 4, 7, 0.9);
    tree(234, GY, -0.06, 10, 4, 23, 1);
    tree(285, GY, -0.12, 9, 4, 41, 0.7);
    tree(70, GY, 0.05, 8, 4, 59, 0.12);
    lampPost(127, 82, 0.85);
    lampPost(240, 81, 1);

    // Cobbles and standing water.
    for (let y = GY; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const k = y * COLS + x, row = y - GY;
      const jointed = (x + (row & 1) * 2) % 4 === 0 || (row % 3 === 2 && hash(x, y) < 0.5);
      cob[k] = jointed ? 0.5 : 0.78 + 0.22 * hash(x * 3, y * 5);
      puddle[k] = smooth(0.5, 0.66, fbm(x * 0.045 + 3, y * 0.21 + 7, 3));
    }

    for (let i = 0; i < 60; i++) {
      const x = Math.floor(hash(i, 1) * COLS), y = Math.floor(hash(i, 2) ** 1.6 * 46);
      if (land.l[y * COLS + x] > 0 || Math.hypot(x - MX, y - MY) < 9) continue;
      const m = hash(i, 4);
      stars.push({ k: y * COLS + x, p: hash(i, 3) * 6.28, s: 0.6 + hash(i, 6) * 2.2, m, c: m > 0.85 ? MOON : hash(i, 8) > 0.5 ? COOL : hex('#dfe4ff') });
    }
    for (let i = 0; i < 120; i++) drops.push({ x: hash(i, 21) * (COLS + 40) - 40, sp: 52 + hash(i, 22) * 34, ph: hash(i, 23) * 200, len: 4 + (hash(i, 24) < 0.4 ? 1 : 0), a: 0.5 + 0.5 * hash(i, 25) });
  }

  function frame(t, px) {
    if (!built) build();

    // ── Sky with drifting cloud, land over it ──
    const drift = t * 0.016;
    for (let y = 0; y < GY; y++) {
      const v = y / GY, v2 = v * v, top = smooth(0, 9, y);
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x;
        if (land.l[k] > 0) { f.r[k] = land.r[k]; f.g[k] = land.g[k]; f.b[k] = land.b[k]; f.l[k] = land.l[k]; continue; }
        const n = fbm(x * 0.017 - drift + y * 0.006, y * 0.078 + 2, 3);
        let cl = (n - 0.45) * 4.6; cl = cl < 0 ? 0 : cl > 1 ? 1 : cl; cl *= cl * (3 - 2 * cl) * top;
        const wf = 0.3 + 0.7 * smooth(40, 215, x), w = v2 * wf;
        const a = cl * 0.85;
        // Cloud undersides pick up the last of the sunset.
        f.r[k] = sky.r[k] + (CLOUD_COOL[0] + (CLOUD_WARM[0] - CLOUD_COOL[0]) * w - sky.r[k]) * a;
        f.g[k] = sky.g[k] + (CLOUD_COOL[1] + (CLOUD_WARM[1] - CLOUD_COOL[1]) * w - sky.g[k]) * a;
        f.b[k] = sky.b[k] + (CLOUD_COOL[2] + (CLOUD_WARM[2] - CLOUD_COOL[2]) * w - sky.b[k]) * a;
        f.l[k] = sky.l[k] + cl * (0.1 + 0.26 * wf * (0.35 + 0.65 * v));
      }
    }

    for (const s of stars) {
      if (f.l[s.k] > 0.36) continue;   // behind cloud
      const tw = 0.6 + 0.4 * Math.sin(t * s.s + s.p);
      f.r[s.k] = s.c[0]; f.g[s.k] = s.c[1]; f.b[s.k] = s.c[2]; f.l[s.k] = (0.2 + 0.6 * s.m ** 3) * tw;
    }
    for (const m of moonCells) {
      if (land.l[m.k] > 0) continue;
      if (m.l < 0) { f.r[m.k] = 44; f.g[m.k] = 52; f.b[m.k] = 104; f.l[m.k] = 0.3; continue; }
      const veil = clamp((f.l[m.k] - 0.3) * 2);
      f.r[m.k] = MOON[0]; f.g[m.k] = MOON[1]; f.b[m.k] = MOON[2]; f.l[m.k] = m.l * (1 - 0.4 * veil);
    }

    // Rooks wheeling round the spire.
    for (let i = 0; i < 6; i++) {
      const s = 0.8 + 0.4 * hash(i, 61), p = hash(i, 62) * 6.28;
      const bx = Math.round(244 + (15 + 9 * hash(i, 63)) * Math.sin(t * 0.23 * s + p) + 5 * Math.sin(t * 0.11 + p * 2));
      const by = Math.round(22 + 8 * Math.sin(t * 0.31 * s + p * 1.7) + 4 * Math.cos(t * 0.23 * s + p));
      const flap = Math.sin(t * 7 * s + p) > 0 ? -1 : 0;
      f.set(bx, by, BIRD, 0.62); f.set(bx - 1, by + flap, BIRD, 0.5); f.set(bx + 1, by + flap, BIRD, 0.5);
    }

    // ── Windows, and the light each column throws onto the street ──
    accR.fill(0); accG.fill(0); accB.fill(0); accW.fill(0);
    for (const li of lights) {
      const tw = 0.9 + 0.1 * Math.sin(t * li.s + li.p) * Math.sin(t * li.s * 2.7 + li.p * 3);
      const k = li.k, b = li.b * tw;
      f.r[k] = li.c[0]; f.g[k] = li.c[1]; f.b[k] = li.c[2]; f.l[k] = b;
      const w = b * (0.12 + 0.88 * smooth(45, 99, li.y));
      accR[li.x] += li.c[0] * w; accG[li.x] += li.c[1] * w; accB[li.x] += li.c[2] * w; accW[li.x] += w;
    }
    // One study in the gate tower: someone comes and goes.
    const cyc = t % 26, on = smooth(4, 4.5, cyc) * smooth(17.5, 17, cyc);
    if (on > 0.02) for (const k of toggle) {
      const x = k % COLS, b = 0.9 * on;
      f.r[k] = WARM_PALE[0]; f.g[k] = WARM_PALE[1]; f.b[k] = WARM_PALE[2]; f.l[k] = Math.max(f.l[k], b);
      accR[x] += WARM[0] * b * 0.4; accG[x] += WARM[1] * b * 0.4; accB[x] += WARM[2] * b * 0.4; accW[x] += b * 0.4;
    }

    // Street lamps: gas-mantle flicker and a halo in the wet air.
    for (const lp of lamps) {
      const fl = lp.b * (0.9 + 0.07 * Math.sin(t * 3.1 + lp.p) + 0.03 * Math.sin(t * 11.3 + lp.p * 2));
      for (let dy = -11; dy <= 11; dy++) for (let dx = -12; dx <= 12; dx++) {
        const x = lp.x + dx, y = lp.y + dy;
        if (x < 0 || x >= COLS || y < 0 || y >= GY) continue;
        const d = Math.hypot(dx, dy * 1.1), g = Math.exp(-d / 4.2) * fl * 0.8;
        if (g < 0.03) continue;
        const k = y * COLS + x;
        f.r[k] += (WARM[0] - f.r[k] * 0.3) * g * 0.8; f.g[k] += (WARM[1] - f.g[k] * 0.3) * g * 0.7; f.b[k] += (WARM[2] - f.b[k] * 0.3) * g * 0.6;
        f.l[k] = Math.min(1, f.l[k] + g * 0.55);
      }
      for (const [dx, dy, l] of [[0, 0, 1], [-1, 0, 0.8], [1, 0, 0.8], [0, 1, 0.9], [-1, 1, 0.6], [1, 1, 0.6]]) f.set(lp.x + dx, lp.y + dy, WARM_PALE, l * fl);
      for (let dx = -3; dx <= 3; dx++) {
        const x = lp.x + dx; if (x < 0 || x >= COLS) continue;
        const w = fl * 3.2 * Math.exp(-dx * dx / 3);
        accR[x] += WARM[0] * w; accG[x] += WARM[1] * w; accB[x] += WARM[2] * w; accW[x] += w;
      }
    }

    // ── Wet cobbles: a smeared mirror plus long vertical streaks under every light ──
    for (let x = 0; x < COLS; x++) tmpW[x] = (accW[x] * 2 + (accW[x - 1] || 0) + (accW[x + 1] || 0)) * 0.25;
    const ripT = Math.floor(t * 7);
    for (let y = GY; y < ROWS; y++) {
      const dy = y - GY, d = dy / (ROWS - GY - 1);
      const sy = GY - 1 - Math.floor(dy * 2.3);
      const fall = 1 - 0.62 * d;
      for (let x = 0; x < COLS; x++) {
        const k = y * COLS + x, pud = puddle[k], cb = cob[k];
        const sx = x + Math.round(Math.sin(y * 1.9 + x * 0.31 + t * 0.9) * (0.5 + d * 1.3) * (1 - pud * 0.7));
        let r = STREET[0], g = STREET[1], b = STREET[2], l = 0.09 + 0.05 * cb;
        if (sx >= 0 && sx < COLS) {
          const m = sy * COLS + sx, keep = (0.26 + 0.42 * pud) * (1 - 0.4 * d);
          r += f.r[m] * keep; g += f.g[m] * keep; b += f.b[m] * keep;
          l += f.l[m] * keep * (0.5 + 0.5 * cb) * 0.95;
        }
        const w = tmpW[x];
        if (w > 0.02) {
          const wob = 0.58 + 0.42 * Math.sin(y * 2.3 + t * 1.6 + x * 1.1 + Math.sin(x * 0.4 + t * 0.5) * 2);
          const s = Math.min(1, w * 0.5) * fall * wob * (0.6 + 0.4 * pud);
          const aw = accW[x] > 0.01 ? 1 / accW[x] : 0;
          const cr = aw ? accR[x] * aw : WARM[0], cg = aw ? accG[x] * aw : WARM[1], cbl = aw ? accB[x] * aw : WARM[2];
          r += (cr - r) * s; g += (cg - g) * s; b += (cbl - b) * s;
          l = Math.max(l, s * (0.55 + 0.45 * cb) * 0.95);
        }
        // Raindrops ringing the puddles.
        if (hash(x * 7 + ripT * 131, y * 13 + ripT * 17) < 0.0035 + 0.006 * pud) { r += (RAIN[0] - r) * 0.6; g += (RAIN[1] - g) * 0.6; b += (RAIN[2] - b) * 0.6; l = Math.max(l, 0.42); }
        f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l < 0.08 ? 0.08 : l;
      }
    }

    // ── Cyclist, left to right, headlamp sweeping the cobbles ──
    const span = COLS + 70, bx = Math.round(((t * 2.3 + 196) % span) - 30), by = GY + 4;
    for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 20; dx++) {
      const x = bx + 12 + dx, y = by + 5 + dy;
      if (x < 0 || x >= COLS || y >= ROWS) continue;
      const g = Math.exp(-dx / 6) * Math.exp(-(((dy - 2) / (1 + dx * 0.12)) ** 2)) * 0.75;
      const k = y * COLS + x;
      f.r[k] += (WARM_PALE[0] - f.r[k]) * g; f.g[k] += (WARM_PALE[1] - f.g[k]) * g; f.b[k] += (WARM_PALE[2] - f.b[k]) * g;
      f.l[k] = Math.max(f.l[k], g * cob[k]);
    }
    const spin = Math.floor(t * 5) % 2;
    stamp(f, bx, by, RIDER, {
      h: [hex('#e6c4a4'), 0.9], j: [hex('#6f8fd6'), 0.95], '=': [hex('#8f9bc0'), 0.6], l: [hex('#2b3560'), 0.75],
      f: [hex('#9aa4c4'), 0.55], w: [hex('#b4bcdc'), 0.72], L: [hex('#fffbe6'), 1], r: [hex('#ff4a3d'), 0.9],
    });
    f.set(bx + 2, by + 6 + spin, hex('#aab2d0'), 0.45); f.set(bx + 10, by + 7 - spin, hex('#aab2d0'), 0.45);

    // ── Fine slanting rain over everything ──
    for (const dr of drops) {
      const yy = (t * dr.sp + dr.ph) % (ROWS + 12) - 6;
      for (let i = 0; i < dr.len; i++) {
        const y = Math.floor(yy) - i, x = Math.floor(dr.x + (yy - i) * 0.3);
        if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
        const k = y * COLS + x, a = 0.42 * dr.a;
        f.r[k] += (RAIN[0] - f.r[k]) * a; f.g[k] += (RAIN[1] - f.g[k]) * a; f.b[k] += (RAIN[2] - f.b[k]) * a;
        f.l[k] = Math.min(1, f.l[k] + 0.14 * dr.a);
      }
    }
    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 18, ground: '#04050e', still: 8, frame };
}
