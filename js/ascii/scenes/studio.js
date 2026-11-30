// A home studio desk in Montreux at dusk, seen straight on. The big monitor
// builds two client sites block by block in a loop (a trattoria, then an art
// director's portfolio), a laptop types code beside it, and a phone on a stand
// mirrors the mobile layout. Lake Geneva and the Alps sit in the window.

import { Layer, hex, mix, hash, noise, fbm, clamp, smooth } from '../kit.js';

const COLS = 288, ROWS = 120, DESK = 88, EDGE = 114;   // DESK: back edge of the desk top, EDGE: its front lip
const SX = 154, SY = 37, SW = 80, SH = 46;             // monitor screen
const LX = 118, LY = 69, LW = 31, LH = 21;             // laptop screen (content), sheared
const PX = 240, PY = 82, PW = 10, PH = 19;             // phone screen
const WX0 = 54, WX1 = 120, WY0 = 7, WY1 = 45;          // window glass
const HX = 260, HY = 58;                               // mouth of the lamp shade
const LOOP = 24, HALF = 12;

// Room.
const WALL = hex('#8a5f66'), WALL_HI = hex('#a07072'), WOOD_D = hex('#6a4028'), WOOD_L = hex('#b98052');
const FRAME = hex('#8a6a54'), FRAME_HI = hex('#c9a888');
const AMB = [0.86, 0.64, 0.7], LAMP = [1.3, 0.86, 0.44], LAPC = [0.34, 0.46, 0.72], WINC = [0.3, 0.36, 0.62];
const BULB = hex('#fff0c4'), STEAM = hex('#d4d2e6');
// Window view.
const SKY_TOP = hex('#0e1642'), SKY_MID = hex('#34357a'), SKY_ROSE = hex('#b65c7e'), SKY_PEACH = hex('#e89a76');
const SNOW_LIT = hex('#e6b4c0'), SNOW_SH = hex('#8e9cdc'), ROCK = hex('#1c2252'), HILL = hex('#121a3e');
const LAKE = hex('#1a2458'), SHORE_LIGHT = hex('#ffc27a'), CLOUD = hex('#c9718c');
// Site A: trattoria.
const CREAM = hex('#f0dfba'), NAVBG = hex('#fbf2dc'), TERRA = hex('#cf5230'), TERRA_D = hex('#8f3219');
const OLIVE = hex('#7c8a3a'), OLIVE_D = hex('#2c3a1c'), INK = hex('#3a2416'), INK_SOFT = hex('#b89a76');
const CARD = hex('#fffaea'), MUSTARD = hex('#e6ad3c'), PLATE = hex('#fbf3e0'), CRUST = hex('#dc9c4c');
const SAUCE = hex('#cc3a22'), CHEESE = hex('#f6d470'), SALAMI = hex('#961c18'), BASIL = hex('#3f9a30');
// Site B: art director's portfolio.
const NIGHT = hex('#0c0c12'), WHITE = hex('#f6f3ea'), GREY = hex('#7c7c8a');
const T_BLUE = hex('#2c4cff'), T_PINK = hex('#ff3b80'), T_YELLOW = hex('#ffd338'), T_MINT = hex('#2edca4');
const T_ORANGE = hex('#ff5a28'), T_VIOLET = hex('#8c4cff'), T_TEAL = hex('#1c7cb8'), T_SKY = hex('#74d4ff');
const SEL_A = hex('#2a86ff'), SEL_B = hex('#5cf0ff');
// Editor.
const ED_BG = hex('#151826'), ED_SIDE = hex('#0f111c'), ED_BAR = hex('#1f2436');
const SYN = [hex('#c58af9'), hex('#6fb4ff'), hex('#8fd68a'), hex('#f0a66a'), hex('#aeb6d0'), hex('#f27a9a')];

const ease = a => 1 - (1 - a) ** 3;

// A small off-screen page: colour, level, and a right-hand clip used by the wipes.
function page(w, h) {
  const n = w * h;
  return { w, h, clip: w, r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n), l: new Float32Array(n) };
}
function put(B, x, y, c, l = 1, a = 1) {
  if (x < 0 || x >= B.clip || y < 0 || y >= B.h) return;
  const k = y * B.w + x;
  B.r[k] += (c[0] - B.r[k]) * a; B.g[k] += (c[1] - B.g[k]) * a; B.b[k] += (c[2] - B.b[k]) * a; B.l[k] += (l - B.l[k]) * a;
}
function rect(B, x, y, w, h, c, l = 1, a = 1) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(B, i, j, c, l, a);
}
function disc(B, cx, cy, r, c, l = 1, a = 1) {
  for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
    if (Math.hypot(i - cx, j - cy) <= r) put(B, i, j, c, l, a);
  }
}
// A pizza seen from above on a pale plate.
const TOPPINGS = [[-0.3, -0.25], [0.32, -0.1], [-0.05, 0.36], [0.1, -0.42], [-0.42, 0.18], [0.4, 0.34]];
function pizza(B, cx, cy, R, a) {
  const r1 = R * (0.4 + 0.6 * a);
  for (let j = Math.floor(cy - r1); j <= Math.ceil(cy + r1); j++) for (let i = Math.floor(cx - r1); i <= Math.ceil(cx + r1); i++) {
    const d = Math.hypot(i - cx, j - cy), q = d / r1;
    if (q > 1) continue;
    let c, l = 1;
    if (q > 0.84) { c = PLATE; l = 0.92; }
    else if (q > 0.66) c = CRUST;
    else {
      const n = hash(i * 3 + 1, j * 7 + 2);
      c = n < 0.26 ? SAUCE : n < 0.8 ? CHEESE : PLATE;
      if (n > 0.93) c = BASIL;
      for (const [ox, oy] of TOPPINGS) if (Math.hypot(i - cx - ox * r1, j - cy - oy * r1) < 0.13 * r1 + 0.45) c = SALAMI;
    }
    put(B, i, j, c, l, a);
  }
}
// A small plated dish for the menu cards.
function dish(B, cx, cy, r, food, garnish, a) {
  disc(B, cx, cy, r, PLATE, 1, a);
  disc(B, cx, cy, r - 1.1, food, 1, a);
  put(B, Math.round(cx - 0.5), Math.round(cy - 0.5), garnish, 1, a);
  put(B, Math.round(cx + 0.5), Math.round(cy + 0.5), garnish, 1, a);
}
// A flat colour tile that scales in from its centre; `shape` may recolour cells.
function tile(B, x, y, w, h, c, a, shape) {
  const hw = w / 2 * a, hh = h / 2 * a, mx = x + (w - 1) / 2, my = y + (h - 1) / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (Math.abs(x + i - mx) > hw || Math.abs(y + j - my) > hh) continue;
    const s = shape && a > 0.85 ? shape(i, j) : null;
    put(B, x + i, y + j, s || c, 1, a);
  }
}

// ── The two sites as lists of blocks, each placed at its own time ──
function menuCard(x, kind) {
  const img = [TERRA, OLIVE, MUSTARD][kind], food = [MUSTARD, hex('#9fc45a'), hex('#6a3a22')][kind], gar = [SAUCE, hex('#fff6e0'), PLATE][kind];
  return (B, a, oy) => {
    rect(B, x, 27 + oy, 23, 16, CARD, 0.95, a);
    rect(B, x + 1, 28 + oy, 21, 7, img, 0.95, a);
    dish(B, x + 11, 31 + oy, 3.2, food, gar, a);
    const a2 = clamp(a * 2 - 1);
    rect(B, x + 2, 36 + oy, 12, 1, INK, 1, a2);
    rect(B, x + 2, 38 + oy, 17, 1, INK_SOFT, 0.85, a2);
    rect(B, x + 2, 40 + oy, 6, 2, TERRA, 1, a2);
    rect(B, x + 17, 40 + oy, 4, 2, OLIVE, 1, a2);
  };
}
const SITE_A = [
  { t: 0.9, x: 0, y: 0, w: 80, h: 6, slide: -3, fn: (B, a, oy) => { rect(B, 0, oy, 80, 5, NAVBG, 0.9, a); rect(B, 0, 5 + oy, 80, 1, INK_SOFT, 0.7, a); } },
  { t: 1.4, x: 2, y: 1, w: 16, h: 4, slide: 0, fn: (B, a) => { disc(B, 4, 2.5, 1.6 * a, TERRA, 1, a); rect(B, 8, 2, Math.round(9 * a), 2, INK, 1, a); } },
  { t: 1.9, x: 42, y: 2, w: 7, h: 2, slide: 0, fn: (B, a) => rect(B, 42, 2, Math.round(7 * a), 2, OLIVE, 1, a) },
  { t: 2.2, x: 51, y: 2, w: 7, h: 2, slide: 0, fn: (B, a) => rect(B, 51, 2, Math.round(7 * a), 2, OLIVE, 1, a) },
  { t: 2.5, x: 60, y: 2, w: 7, h: 2, slide: 0, fn: (B, a) => rect(B, 60, 2, Math.round(7 * a), 2, OLIVE, 1, a) },
  { t: 2.8, x: 69, y: 1, w: 9, h: 4, slide: 0, fn: (B, a) => { rect(B, 69, 1, 9, 4, TERRA, 1, a); rect(B, 71, 2, 5, 2, NAVBG, 1, a); } },
  { t: 3.4, x: 3, y: 7, w: 74, h: 18, slide: 5, fn: (B, a, oy) => {
    for (let j = 0; j < 18; j++) for (let i = 0; i < 74; i++) {
      const v = Math.hypot((i - 50) / 60, (j - 9) / 16);
      put(B, 3 + i, 7 + j + oy, mix(hex('#465a26'), hex('#18220e'), clamp(v * 1.3)), 0.8 - 0.25 * clamp(v), a);
    }
    pizza(B, 58, 15.5 + oy, 8, a);
    disc(B, 72, 10 + oy, 2.3, hex('#e8e2c8'), 1, a); disc(B, 72, 10 + oy, 1.3, hex('#b7c23a'), 1, a);
    disc(B, 43, 21 + oy, 1.6, hex('#e8e2c8'), 1, a); disc(B, 43, 21 + oy, 0.7, SAUCE, 1, a);
  } },
  { t: 4.4, x: 7, y: 10, w: 30, h: 3, slide: 0, fn: (B, a) => rect(B, 7, 10, Math.round(30 * a), 3, NAVBG, 1, a) },
  { t: 4.9, x: 7, y: 14, w: 22, h: 3, slide: 0, fn: (B, a) => rect(B, 7, 14, Math.round(22 * a), 3, NAVBG, 1, a) },
  { t: 5.3, x: 7, y: 18, w: 26, h: 1, slide: 0, fn: (B, a) => rect(B, 7, 18, Math.round(26 * a), 1, hex('#c9c79a'), 0.8, a) },
  { t: 5.7, x: 7, y: 20, w: 13, h: 3, slide: 2, fn: (B, a, oy) => { rect(B, 7, 20 + oy, 13, 3, TERRA, 1, a); rect(B, 10, 21 + oy, 7, 1, NAVBG, 1, a); } },
  { t: 6.5, x: 3, y: 27, w: 23, h: 16, slide: 4, fn: menuCard(3, 0) },
  { t: 7.2, x: 28, y: 27, w: 23, h: 16, slide: 4, fn: menuCard(28, 1) },
  { t: 7.9, x: 54, y: 27, w: 23, h: 16, slide: 4, fn: menuCard(54, 2) },
  { t: 8.6, x: 0, y: 44, w: 80, h: 2, slide: 2, fn: (B, a, oy) => { rect(B, 0, 44 + oy, 80, 2, TERRA_D, 0.95, a); for (let i = 4; i < 30; i += 5) rect(B, i, 44 + oy, 3, 1, hex('#e8b890'), 0.9, a); } },
];
const SITE_B = [
  { t: 0.9, x: 4, y: 3, w: 34, h: 3, fn: (B, a) => rect(B, 4, 3, Math.round(34 * a), 3, WHITE, 1, a) },
  { t: 1.3, x: 4, y: 7, w: 24, h: 3, fn: (B, a) => rect(B, 4, 7, Math.round(24 * a), 3, WHITE, 1, a) },
  { t: 1.7, x: 4, y: 11, w: 16, h: 1, fn: (B, a) => rect(B, 4, 11, Math.round(16 * a), 1, GREY, 0.7, a) },
  { t: 2.1, x: 44, y: 3, w: 9, h: 1, fn: (B, a) => { for (const x of [44, 47, 50]) put(B, x, 3, GREY, 0.85, a); put(B, 53, 3, T_PINK, 1, a); } },
  { t: 2.7, x: 56, y: 7, w: 20, h: 17, fn: (B, a) => tile(B, 56, 7, 20, 17, T_YELLOW, a, (i, j) => (j >= 3 && j <= 13 && i >= 4 && i <= 4 + (j - 3) * 1.1 ? NIGHT : null)) },
  { t: 3.4, x: 4, y: 14, w: 30, h: 20, fn: (B, a) => tile(B, 4, 14, 30, 20, T_BLUE, a, (i, j) => (Math.hypot(i - 17, j - 9.5) < 6.2 ? T_YELLOW : Math.hypot(i - 29, j - 19) < 7 ? T_PINK : null)) },
  { t: 4.1, x: 36, y: 14, w: 18, h: 10, fn: (B, a) => tile(B, 36, 14, 18, 10, T_PINK, a, (i, j) => (Math.hypot(i - 8.5, j - 9) < 6 ? NIGHT : null)) },
  { t: 4.8, x: 36, y: 26, w: 12, h: 18, fn: (B, a) => tile(B, 36, 26, 12, 18, T_MINT, a, (i, j) => (j % 4 === 2 && i >= 2 && i <= (j < 12 ? 9 : 6) ? WHITE : null)) },
  { t: 5.5, x: 50, y: 26, w: 26, h: 10, fn: (B, a) => tile(B, 50, 26, 26, 10, T_ORANGE, a, (i, j) => (Math.hypot(i - 25, j - 9) < 8.2 ? WHITE : null)) },
  { t: 6.1, x: 4, y: 36, w: 14, h: 8, fn: (B, a) => tile(B, 4, 36, 14, 8, T_VIOLET, a, (i, j) => (Math.hypot(i - 4, j - 3.5) < 2.4 ? T_MINT : null)) },
  { t: 6.6, x: 20, y: 36, w: 14, h: 8, fn: (B, a) => tile(B, 20, 36, 14, 8, WHITE, a, (i, j) => (Math.hypot(i - 9.5, j - 3.5) < 2.3 || (j === 6 && i >= 2 && i <= 5) ? NIGHT : null)) },
  { t: 7.1, x: 50, y: 38, w: 26, h: 6, fn: (B, a) => tile(B, 50, 38, 26, 6, T_TEAL, a, (i, j) => (j >= 1 && j <= 4 && (i + j) % 5 < 2 ? T_SKY : null)) },
];
// Mobile layouts for the phone, keyed to the same clock.
const MOB_A = [
  { t: 0.9, fn: (B, a) => { rect(B, 0, 0, 10, 2, NAVBG, 0.9, a); } },
  { t: 1.4, fn: (B, a) => { rect(B, 1, 0, 2, 2, TERRA, 1, a); rect(B, 7, 0, 2, 1, INK, 1, a); rect(B, 7, 1, 2, 1, INK_SOFT, 0.8, a); } },
  { t: 3.4, slide: 2, fn: (B, a, oy) => { rect(B, 1, 3 + oy, 8, 6, hex('#34461e'), 0.8, a); pizza(B, 5, 5.5 + oy, 2.9, a); } },
  { t: 4.4, fn: (B, a) => rect(B, 1, 10, Math.round(7 * a), 1, INK, 1, a) },
  { t: 4.9, fn: (B, a) => rect(B, 1, 11, Math.round(5 * a), 1, INK, 1, a) },
  { t: 5.7, fn: (B, a) => rect(B, 1, 13, 5, 2, TERRA, 1, a) },
  { t: 6.5, slide: 2, fn: (B, a, oy) => { rect(B, 1, 16 + oy, 8, 3, CARD, 0.95, a); rect(B, 1, 16 + oy, 3, 3, TERRA, 1, a); rect(B, 5, 17 + oy, 3, 1, INK, 1, a); } },
];
const MOB_B = [
  { t: 0.9, fn: (B, a) => rect(B, 1, 1, Math.round(7 * a), 1, WHITE, 1, a) },
  { t: 1.3, fn: (B, a) => rect(B, 1, 2, Math.round(5 * a), 1, WHITE, 1, a) },
  { t: 2.1, fn: (B, a) => put(B, 8, 3, T_PINK, 1, a) },
  { t: 2.7, fn: (B, a) => tile(B, 6, 10, 3, 4, T_YELLOW, a) },
  { t: 3.4, fn: (B, a) => tile(B, 1, 4, 8, 5, T_BLUE, a, (i, j) => (Math.hypot(i - 3.5, j - 2) < 1.6 ? T_YELLOW : null)) },
  { t: 4.1, fn: (B, a) => tile(B, 1, 10, 4, 4, T_PINK, a) },
  { t: 4.8, fn: (B, a) => tile(B, 1, 15, 3, 4, T_MINT, a) },
  { t: 5.5, fn: (B, a) => tile(B, 5, 15, 4, 4, T_ORANGE, a) },
];

const ARROW = [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3], [3, 3], [0, 4], [2, 4]];

// Paint a site as far as it has got at `tt`. With `sel`, outline the block being placed and move the pointer to it.
function runSite(B, blocks, bg, bgL, tt, t, sel, ptr) {
  rect(B, 0, 0, B.w, B.h, bg, bgL);
  let cur = -1;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (tt < b.t) break;
    const a = ease(clamp((tt - b.t) / 0.55));
    b.fn(B, a, Math.round((1 - a) * (b.slide ?? 0)));
    cur = i;
  }
  if (!sel) return;
  const end = blocks[blocks.length - 1].t + 1.2;
  let cx = B.w + 3, cy = B.h + 3;                       // the pointer leaves by the corner when the build is done
  if (cur >= 0 && tt < end) {
    const b = blocks[cur], march = Math.floor(t * 7);
    const x0 = b.x - 1, y0 = b.y - 1, x1 = b.x + b.w, y1 = b.y + b.h;
    for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) if ((x + y + march) % 4 !== 0) put(B, x, y, sel, 1);
    for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) if ((x + y + march) % 4 !== 0) put(B, x, y, sel, 1);
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) put(B, x, y, ptr, 1);
    const p = cur > 0 ? blocks[cur - 1] : { x: 30, y: 20, w: 0, h: 0 };
    const m = ease(clamp((tt - b.t) / 0.4));
    cx = p.x + p.w + (b.x + b.w - p.x - p.w) * m; cy = p.y + p.h + (b.y + b.h - p.y - p.h) * m;
  } else if (cur >= 0) {
    const b = blocks[cur], m = ease(clamp((tt - end) / 0.8));
    cx = b.x + b.w + (cx - b.x - b.w) * m; cy = b.y + b.h + (cy - b.y - b.h) * m;
  } else return;
  cx = Math.round(cx); cy = Math.round(cy);
  for (const [dx, dy] of ARROW) put(B, cx + dx, cy + dy, ptr, 1);
  put(B, cx + 1, cy, sel, 1); put(B, cx + 3, cy + 4, sel, 1);
}

export default function studio() {
  const N = COLS * ROWS;
  const alb = new Layer(COLS, ROWS);      // static: surface colour and dot size of everything in the room
  const view = new Layer(COLS, ROWS);     // static: the dusk view through the window
  const f = new Layer(COLS, ROWS);        // composed frame
  const amb = new Float32Array(N), gM = new Float32Array(N), gL = new Float32Array(N);
  const exR = new Float32Array(N), exG = new Float32Array(N), exB = new Float32Array(N);
  const skyMask = new Uint8Array(N);      // 1 open sky, 2 lake
  const mon = page(SW, SH), mob = page(PW, PH);
  let shoreLights = [], warmCells = [], built = false;

  const paint = (x, y, c, l) => alb.set(x, y, c, l);
  const box = (x, y, w, h, c, l) => alb.rect(x, y, w, h, c, l);
  function shade(x0, y0, x1, y1, amt) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
      const k = y * COLS + x, m = 1 - amt;
      alb.r[k] *= m; alb.g[k] *= m; alb.b[k] *= m; alb.l[k] *= 1 - amt * 0.3;
    }
  }
  function line(x0, y0, x1, y1, c, l) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) paint(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c, l);
  }
  const lapShift = i => Math.round(clamp(i, 0, LW - 1) * 2 / (LW - 1));

  // ── Wall and desk ──
  function room() {
    for (let y = 0; y < DESK; y++) for (let x = 0; x < COLS; x++) {
      const tex = noise(x * 0.3, y * 0.3), fine = hash(x, y);
      const c = mix(WALL, WALL_HI, tex * 0.5);
      const seam = x % 12 === 5 ? 0.9 : 1;                       // faint panel seams
      paint(x, y, [c[0] * seam, c[1] * seam, c[2] * seam], 0.5 + 0.06 * tex + 0.03 * fine);
    }
    for (let y = DESK; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const grain = fbm(x * 0.045 + 3, y * 0.75 + 1, 3), knot = noise(x * 0.02 + 9, y * 0.2);
      let c = mix(WOOD_D, WOOD_L, clamp(grain * 0.8 + knot * 0.3)), l = 0.6 + 0.2 * grain;
      if (y === DESK) { c = mix(c, WOOD_D, 0.7); l *= 0.8; }
      if (y === EDGE) { c = mix(c, hex('#e0aa78'), 0.5); l = 0.78; }
      if (y > EDGE) { c = mix(WOOD_D, hex('#2a160e'), 0.45 + 0.1 * grain); l = 0.5; }
      paint(x, y, c, l);
    }
  }

  // ── Window: frame, mullions, sill, and the lake view beyond ──
  function windowAndView() {
    for (let y = WY0 - 2; y <= WY1 + 2; y++) for (let x = WX0 - 2; x <= WX1 + 2; x++) {
      const inner = x === WX0 - 1 || x === WX1 + 1 || y === WY0 - 1 || y === WY1 + 1;
      paint(x, y, inner ? FRAME_HI : FRAME, inner ? 0.62 : 0.55);
    }
    for (let x = WX0 - 4; x <= WX1 + 4; x++) { paint(x, WY1 + 3, FRAME_HI, 0.66); paint(x, WY1 + 4, FRAME, 0.5); }
    shade(WX0 - 4, WY1 + 5, WX1 + 4, WY1 + 6, 0.3);

    const mid = (WX0 + WX1) >> 1, bar = WY0 + 9, shore = WY0 + 29;
    const PEAKS = [[56, 9, 14], [66, 13, 12], [73, 16, 10], [80, 12, 9], [85, 14, 11], [93, 18, 13], [101, 13, 10], [106, 15, 11], [113, 11, 12], [121, 13, 13]];
    const ridge = x => {
      let h = 5 + 2 * noise(x * 0.12, 3.3);
      for (const [cx, ph, pw] of PEAKS) h = Math.max(h, ph * Math.max(0, 1 - Math.abs(x - cx) / pw) ** 1.15);
      return h + 1.6 * noise(x * 0.45, 9.1) + (hash(x, 5) - 0.5) * 1.2;
    };
    for (let x = WX0; x <= WX1; x++) {
      const h = ridge(x), slope = ridge(x + 1) - ridge(x - 1), top = shore - Math.round(h);
      const h2 = 1.5 + 3.2 * fbm(x * 0.06 + 40, 3, 2), top2 = shore - Math.round(h2);
      for (let y = WY0; y <= WY1; y++) {
        const k = y * COLS + x, v = (y - WY0) / (shore - WY0);
        if (x === mid || y === bar) { paint(x, y, FRAME, 0.55); continue; }
        if (y < shore) {
          let c = v < 0.3 ? mix(SKY_TOP, SKY_MID, v / 0.3) : mix(SKY_MID, SKY_ROSE, smooth(0.3, 0.72, v));
          c = mix(c, SKY_PEACH, smooth(0.6, 1.0, v) * 0.6);
          let l = 0.26 + 0.26 * v;
          if (y >= top2) { c = mix(HILL, SKY_MID, 0.12 * hash(x, y)); l = 0.26; }
          else if (y >= top) {
            const a = (y - top) / Math.max(1, shore - top);           // 0 at the summit
            const lit = slope < -0.3 ? 1 : slope > 0.3 ? 0.08 : 0.55;    // faces turned to the afterglow
            if (a < 0.58 - 0.2 * hash(x, y * 3)) { c = mix(SNOW_SH, SNOW_LIT, lit * (1 - a * 0.5)); l = 0.5 + 0.16 * lit; }
            else { c = mix(ROCK, SKY_ROSE, 0.12 * a); l = 0.36; }
          } else skyMask[k] = 1;
          view.set(x, y, c, l);
        } else {
          const d = (y - shore) / (WY1 - shore);
          const c = mix(mix(SKY_ROSE, LAKE, 0.55 + 0.45 * d), SKY_TOP, d * 0.5);
          view.set(x, y, c, 0.3 - 0.08 * d);
          skyMask[k] = 2;
        }
      }
      if (x !== mid && hash(x, 77) < 0.3) shoreLights.push({ x, y: shore - 1, p: hash(x, 78) * 6.28, s: 0.5 + hash(x, 79) * 2, b: 0.45 + 0.35 * hash(x, 80) });
    }
  }

  // ── Shelf with books and the router, two framed prints ──
  function wallThings() {
    const sy = 24;
    box(150, sy, 84, 2, hex('#9a6c48'), 0.62);
    for (let x = 150; x < 234; x++) paint(x, sy, hex('#c08a5c'), 0.66);
    shade(150, sy + 2, 233, sy + 3, 0.35);
    for (const bx of [158, 225]) { paint(bx, sy + 2, FRAME, 0.55); paint(bx, sy + 3, FRAME, 0.5); paint(bx + 1, sy + 2, FRAME, 0.5); }
    const spines = ['#b6453a', '#2f6f8a', '#e0b050', '#e8dcc0', '#3a4a8a', '#7a8a4a', '#c97a4a', '#5a3a6a', '#d8c8a8', '#a83a52'];
    let x = 153, i = 0;
    while (x < 196) {
      const w = 2 + (hash(i, 31) < 0.35 ? 1 : 0), h = 6 + Math.floor(hash(i, 32) * 5), c = hex(spines[Math.floor(hash(i, 33) * spines.length)]);
      for (let yy = sy - h; yy < sy; yy++) for (let j = 0; j < w; j++) paint(x + j, yy, j === 0 ? c : mix(c, [0, 0, 0], 0.22), 0.74);
      for (let j = 0; j < w; j++) paint(x + j, sy - h + 2, mix(c, hex('#fff0d0'), 0.55), 0.6);     // title band
      x += w + (hash(i, 34) < 0.18 ? 1 : 0); i++;
    }
    // A leaning book, then a flat stack.
    line(198, sy - 1, 201, sy - 8, hex('#2f6f8a'), 0.62); line(199, sy - 1, 202, sy - 8, hex('#245a72'), 0.6);
    for (const [j, col] of [[0, '#e8dcc0'], [1, '#b6453a'], [2, '#3a4a8a']]) box(205 - j, sy - 2 - j * 2, 10 + j, 2, hex(col), 0.62);
    // Router: pale body, two antennae; its LEDs are lit per frame.
    box(219, sy - 3, 13, 3, hex('#cfd0da'), 0.6);
    for (let xx = 219; xx < 232; xx++) paint(xx, sy - 1, hex('#8e90a0'), 0.55);
    for (let j = 0; j < 6; j++) { paint(220, sy - 4 - j, hex('#3a3b46'), 0.55); paint(230, sy - 4 - j, hex('#3a3b46'), 0.55); }

    // Sticky notes beside the monitor.
    for (const [nx, ny, col] of [[134, 42, '#f0d060'], [140, 45, '#f08aa0'], [135, 49, '#8ad0e8'], [142, 52, '#f0d060']]) {
      box(nx, ny, 4, 4, hex(col), 0.6);
      paint(nx + 1, ny + 1, mix(hex(col), INK, 0.6), 0.55); paint(nx + 2, ny + 1, mix(hex(col), INK, 0.6), 0.55); paint(nx + 1, ny + 2, mix(hex(col), INK, 0.6), 0.55);
    }
    // Print one: a poster sun over a blue peak.
    const frame = (x0, y0, w, h) => { box(x0, y0, w, h, hex('#2c1c18'), 0.6); box(x0 + 1, y0 + 1, w - 2, h - 2, hex('#e9dfc8'), 0.62); shade(x0 + 1, y0 + h, x0 + w, y0 + h, 0.3); };
    frame(242, 7, 19, 25);
    for (let y = 10; y < 29; y++) for (let xx = 245; xx < 258; xx++) {
      const peak = 27 - Math.max(0, 9 - Math.abs(xx - 252) * 1.5);
      let c = hex('#efe2c4');
      if (Math.hypot(xx - 250, y - 16) < 4.3) c = hex('#d9542e');
      if (y >= peak) c = y < peak + 2 && Math.abs(xx - 252) < 3 ? hex('#f4f0e6') : hex('#2a4a9a');
      if (y >= 27) c = hex('#1c2a5c');
      paint(xx, y, c, 0.66);
    }
    // Print two: bold stripes and a dot.
    frame(264, 11, 19, 19);
    for (let y = 14; y < 27; y++) for (let xx = 267; xx < 280; xx++) {
      const band = Math.floor((xx - 267 + (y - 14)) / 4) % 3;
      let c = [hex('#16182a'), hex('#e84a7a'), hex('#f0c040')][band];
      if (Math.hypot(xx - 276, y - 17) < 2.6) c = hex('#f4f0e6');
      paint(xx, y, c, 0.66);
    }
  }

  // ── Monitor body, stand; laptop shell; phone; lamp ──
  function monitor() {
    shade(176, 90, 211, 93, 0.45);
    box(SX - 1, SY - 1, SW + 2, SH + 2, hex('#1c1c24'), 0.55);
    box(SX - 1, SY + SH + 1, SW + 2, 1, hex('#3c3c48'), 0.6);
    paint(SX + SW / 2 - 1, SY + SH + 1, hex('#9a9aac'), 0.6); paint(SX + SW / 2, SY + SH + 1, hex('#9a9aac'), 0.6);
    for (let y = SY + SH + 2; y <= 90; y++) for (let x = 190; x <= 197; x++) paint(x, y, mix(hex('#6c6c7c'), hex('#b4b4c4'), (x - 190) / 7), 0.62);
    for (let y = 90; y <= 92; y++) for (let x = 178; x <= 209; x++) {
      const e = ((x - 193.5) / 15.5) ** 2 + ((y - 91) / 1.7) ** 2;
      if (e <= 1) paint(x, y, mix(hex('#8a8a9a'), hex('#c8c8d8'), y === 90 ? 0.9 : 0.2), 0.66);
    }
  }
  function laptop() {
    // Lid with its bezel; the lower edge climbs to the right as the machine is turned to face the chair.
    for (let i = -1; i <= LW; i++) for (let j = -1; j <= LH; j++) paint(LX + i, LY + j - lapShift(i), hex('#5a5c6c'), 0.55);
    // Keyboard deck running forward and to the left.
    for (let r = 0; r <= 7; r++) for (let i = -1; i <= LW + 1; i++) {
      const x = LX + i - Math.round(r * 0.9), y = LY + LH + 1 - lapShift(i) + r;
      let c = hex('#4a4c5a'), l = 0.52;
      if (r === 0) { c = hex('#1a1b22'); l = 0.5; }
      else if (r >= 1 && r <= 4 && i >= 1 && i <= LW - 1) { c = (i + r) % 2 ? hex('#8c8ea2') : hex('#2c2e3a'); l = 0.5; }
      else if (r >= 5 && r <= 6 && i >= 11 && i <= 19) { c = hex('#5c5e6e'); l = 0.5; }
      else if (r === 7) { c = hex('#9a9cae'); l = 0.6; }
      paint(x, y, c, l);
    }
    shade(LX - 9, LY + LH + 9, LX + LW - 6, LY + LH + 9, 0.4);
  }
  function phone() {
    shade(PX - 3, 104, PX + PW + 3, 106, 0.4);
    for (let y = 102; y <= 104; y++) for (let x = PX - 2 - (y - 102); x <= PX + PW + 1 + (y - 102); x++) paint(x, y, hex('#b8a890'), 0.6);
    box(PX - 1, PY - 2, PW + 2, PH + 4, hex('#16161c'), 0.55);
    paint(PX + 4, PY - 1, hex('#3a3a48'), 0.5); paint(PX + 5, PY - 1, hex('#3a3a48'), 0.5);
  }
  function lamp() {
    const brass = hex('#c89a58'), brassD = hex('#7a5a30');
    shade(262, 106, 280, 107, 0.4);
    for (let y = 103; y <= 105; y++) for (let x = 262; x <= 278; x++) {
      if (((x - 270) / 8.5) ** 2 + ((y - 104) / 1.6) ** 2 <= 1) paint(x, y, y === 103 ? brass : brassD, 0.66);
    }
    line(270, 102, 272, 44, brassD, 0.6); line(271, 102, 273, 44, brass, 0.62);
    line(272, 43, 262, 50, brass, 0.62); line(273, 43, 263, 50, brassD, 0.58);
    paint(272, 43, hex('#e8c888'), 0.7); paint(273, 43, hex('#e8c888'), 0.7);
    // Enamel shade.
    for (let y = 50; y <= HY - 1; y++) {
      const half = 2 + (y - 50) * 0.75;
      for (let x = Math.round(HX - half); x <= Math.round(HX + half); x++) {
        const u = (x - HX) / (half + 0.5);
        paint(x, y, mix(hex('#e0602f'), hex('#7a2a16'), clamp(0.3 + u * 0.6 + (HY - 1 - y) * 0.04)), 0.78);
        warmCells.push(y * COLS + x, 0.25 + 0.5 * (y - 50) / 8);
      }
    }
  }

  // ── Things on the desk ──
  function plant() {
    shade(101, 91, 113, 92, 0.4);
    for (let y = 82; y <= 90; y++) {
      const half = 4.2 - (y - 82) * 0.18;
      for (let x = Math.round(106.5 - half); x <= Math.round(106.5 + half); x++) {
        paint(x, y, mix(hex('#8a4a30'), hex('#c8704a'), clamp((x - 102) / 9)), y === 82 ? 0.66 : 0.6);
      }
    }
    for (let i = 0; i < 11; i++) {
      const ang = (i - 5) * 0.27 + (hash(i, 41) - 0.5) * 0.2, len = 10 + hash(i, 42) * 8, bend = (hash(i, 43) - 0.3) * 0.05;
      let x = 106.5 + (i - 5) * 0.5, y = 82, a = ang;
      for (let s = 0; s < len; s++) {
        x += Math.sin(a) * 0.9; y -= Math.cos(a) * 0.9; a += Math.sign(ang || 1) * (0.03 + bend + s * 0.004);
        const w = s > len * 0.3 && s < len * 0.85 ? 1 : 0;
        const c = mix(hex('#3a7a40'), hex('#9ad870'), clamp(0.25 + 0.5 * hash(i, 44) + (x - 106) * 0.03));
        paint(x, y, c, 0.8);
        if (w) paint(x + (ang < 0 ? -1 : 1), y, mix(c, hex('#16301c'), 0.35), 0.6);
      }
    }
  }
  function keyboard() {
    shade(169, 106, 219, 107, 0.45);
    box(170, 98, 48, 8, hex('#3a3b48'), 0.55);
    for (let x = 170; x < 218; x++) paint(x, 98, hex('#6a6c7c'), 0.55);
    for (let y = 99; y <= 104; y++) for (let x = 171; x <= 216; x++) {
      if (y === 104 && x >= 184 && x <= 201) { paint(x, y, hex('#d8dae6'), 0.74); continue; }
      const gapX = x === 204 || x === 208, key = !gapX;
      if (key) paint(x, y, (x + y) % 9 === 0 ? hex('#aeb2c6') : hex('#d4d6e2'), 0.72);
    }
    paint(171, 99, TERRA, 0.78);
    for (let x = 209; x <= 211; x++) paint(x, 104, hex('#f0b860'), 0.74);
  }
  function mouse() {
    shade(223, 105, 229, 106, 0.4);
    for (let y = 99; y <= 104; y++) for (let x = 223; x <= 228; x++) {
      if (((x - 225.5) / 3) ** 2 + ((y - 101.5) / 3.2) ** 2 <= 1) paint(x, y, mix(hex('#e4e4ee'), hex('#9a9aac'), (y - 99) / 6), 0.72);
    }
    paint(225, 100, hex('#5a5a6a'), 0.6);
  }
  function cup() {
    shade(154, 107, 166, 108, 0.45);
    for (let x = 153; x <= 164; x++) paint(x, 107, hex('#d8cab0'), 0.66);          // saucer
    for (let y = 99; y <= 106; y++) for (let x = 155; x <= 162; x++) {
      const inset = y === 106 ? 1 : 0;
      if (x < 155 + inset || x > 162 - inset) continue;
      let c = mix(hex('#f0e6d2'), hex('#b8a88e'), (x - 155) / 9);
      if (y === 102 || y === 103) c = mix(TERRA, TERRA_D, (x - 155) / 8);
      paint(x, y, c, 0.8);
    }
    for (let x = 156; x <= 161; x++) paint(x, 99, hex('#4a2a18'), 0.66);             // coffee
    paint(163, 101, hex('#d0c2a8'), 0.6); paint(164, 102, hex('#d0c2a8'), 0.6); paint(164, 103, hex('#d0c2a8'), 0.6); paint(163, 104, hex('#d0c2a8'), 0.6);
  }
  function notebook() {
    shade(118, 112, 143, 113, 0.4);
    for (let j = 0; j < 10; j++) for (let i = 0; i < 22; i++) {
      const x = 122 + i - Math.round(j * 0.35), y = 102 + j;
      let c = hex('#e6dcc4'), l = 0.68;
      if (i === 0) { c = j % 2 ? hex('#3a3a44') : hex('#b8b8c4'); l = 0.6; }
      else if (j % 2 === 1 && i > 2 && i < 19 - (j * 5) % 7) { c = hex('#8a94b8'); l = 0.62; }
      paint(x, y, c, l);
    }
    line(128, 110, 142, 103, hex('#f0c040'), 0.74);
    paint(127, 110, hex('#f08aa0'), 0.72); paint(143, 103, hex('#e8d0a8'), 0.7); paint(144, 102, hex('#2a2a30'), 0.7);
  }

  // ── Light reaching each cell: room ambient, the two screens, the window, the lamp ──
  function lightMaps() {
    const rectDist = (x, y, x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const k = y * COLS + x, face = y > EDGE ? 0.3 : 1;
      amb[k] = (0.13 + 0.7 * smooth(50, 200, x)) * (y < DESK ? 0.82 + 0.18 * (y / DESK) : 1);
      // Monitor: a halo on the wall behind it and a pool on the desk in front.
      if (y < DESK) gM[k] = 0.62 * Math.exp(-rectDist(x, y, SX - 1, SY - 1, SX + SW, SY + SH + 1) / 10);
      else gM[k] = 1.25 * Math.exp(-Math.max(SX - 4 - x, 0, x - SX - SW - 4) / 14) * Math.exp(-(y - DESK) / 19) * face;
      // Lamp: a cone hanging in the air, a pool on the wood, a soft bloom on the wall.
      const dy = y - HY;
      let q = 0.3 * Math.exp(-Math.hypot(x - HX, (y - HY - 4) * 1.2) / 19);
      if (y < DESK && dy >= 0) {
        const w = 6 + dy * 0.85, cx = HX - dy * 0.12;
        q += 0.42 * smooth(w, w * 0.3, Math.abs(x - cx)) * Math.exp(-dy / 60);
      }
      if (y >= DESK) q += 1.05 * Math.exp(-(((x - HX + 4) / 27) ** 2) - ((y - 101) / 10) ** 2) * face;
      gL[k] = q;
      // Laptop screen and window: small cool spills.
      const dl = rectDist(x, y, LX - 1, LY - 3, LX + LW, LY + LH + 1), a = 0.3 * Math.exp(-dl / 6.5) * face;
      const dw = rectDist(x, y, WX0, WY0, WX1, WY1), b = 0.2 * Math.exp(-dw / 7);
      exR[k] = LAPC[0] * a + WINC[0] * b; exG[k] = LAPC[1] * a + WINC[1] * b; exB[k] = LAPC[2] * a + WINC[2] * b;
    }
    // The shade glows a little from the bulb inside it.
    for (let i = 0; i < warmCells.length; i += 2) { const k = warmCells[i], w = warmCells[i + 1]; exR[k] += 0.9 * w; exG[k] += 0.5 * w; exB[k] += 0.25 * w; }
  }

  function build() {
    built = true;
    room();
    windowAndView();
    wallThings();
    plant();
    monitor();
    laptop();
    phone();
    lamp();
    notebook();
    cup();
    keyboard();
    mouse();
    lightMaps();
  }

  // One line of code as coloured runs: [start, length, colour index] triples.
  function codeLine(n) {
    if (hash(n, 1) < 0.13) return [];
    const depth = [0, 1, 2, 2, 1, 2, 3, 2, 1, 0, 0, 1, 1, 2, 1, 0][n & 15];
    const segs = [], count = 2 + Math.floor(hash(n, 3) * 3);
    let x = depth * 2;
    for (let s = 0; s < count && x < 20; s++) {
      const len = Math.min(21 - x, 2 + Math.floor(hash(n, 10 + s) * 5));
      segs.push([x, len, s === 0 && hash(n, 4) < 0.5 ? 0 : Math.floor(hash(n, 20 + s) * SYN.length)]);
      x += len + 1;
    }
    return segs;
  }

  function editor(t) {
    const per = 1.5, cur = Math.floor(t / per) + 13, typed = Math.floor(((t / per) % 1) * per * 17);
    const top = Math.max(0, 4 * Math.ceil((cur - 16) / 4));
    const blink = (t * 2.2) % 1 < 0.55;
    const cell = (i, j, c, l) => f.set(LX + i, LY + j - lapShift(i), c, l);
    for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
      let c = i < 6 ? ED_SIDE : ED_BG, l = 0.24;
      if (j === 0) { c = ED_BAR; l = 0.28; }
      if (j === LH - 1) { c = hex('#2c4a9a'); l = 0.4; }
      cell(i, j, c, l);
    }
    // Tabs, file tree, status bar.
    for (let i = 7; i < 14; i++) cell(i, 0, hex('#6fb4ff'), 0.5);
    for (let i = 16; i < 21; i++) cell(i, 0, hex('#4a5068'), 0.4);
    for (let j = 2; j < LH - 2; j++) {
      const w = 2 + Math.floor(hash(j, 51) * 3), ind = hash(j, 52) < 0.4 ? 1 : 2;
      if (hash(j, 53) < 0.2) continue;
      for (let i = ind; i < Math.min(5, ind + w); i++) cell(i, j, j === 6 ? hex('#d0d6ee') : hex('#4c5674'), j === 6 ? 0.55 : 0.4);
    }
    for (let i = 1; i < 5; i++) cell(i, LH - 1, hex('#bcd0ff'), 0.5);
    // Code with its line-number gutter.
    for (let j = 1; j < LH - 1; j++) {
      const n = top + j - 1;
      if (n > cur) break;
      cell(6, j, hex('#3c4460'), n === cur ? 0.5 : 0.36);
      const segs = codeLine(n), limit = n === cur ? typed : 99;
      let endX = segs.length ? segs[0][0] : 0;
      for (const [x0, len, ci] of segs) for (let i = x0; i < x0 + len; i++) {
        if (i >= limit) break;
        cell(8 + i, j, SYN[ci], 0.62); endX = i + 1;
      }
      if (n === cur) {
        for (let i = 6; i < LW; i++) { const x = LX + i, y = LY + j - lapShift(i), k = y * COLS + x; if (f.l[k] < 0.3) { f.r[k] = 30; f.g[k] = 35; f.b[k] = 56; f.l[k] = 0.28; } }
        if (blink) cell(8 + Math.min(endX, 21), j, hex('#f4f6ff'), 0.85);
      }
    }
  }

  // Both screens for this moment of the loop, including the wipes between sites.
  function screens(t) {
    const u = t % LOOP, second = u >= HALF, tt = second ? u - HALF : u;
    const prev = second ? [SITE_A, MOB_A, CREAM, 0.84] : [SITE_B, MOB_B, NIGHT, 0.34];
    const next = second ? [SITE_B, MOB_B, NIGHT, 0.34, SEL_B, WHITE] : [SITE_A, MOB_A, CREAM, 0.84, SEL_A, INK];
    for (const [B, idx] of [[mon, 0], [mob, 1]]) {
      B.clip = B.w;
      if (tt < 0.8) {
        runSite(B, prev[idx], prev[2], prev[3], 99, t, null);
        B.clip = Math.round(ease(tt / 0.8) * B.w);
      }
      runSite(B, next[idx], next[2], next[3], tt, t, idx === 0 ? next[4] : null, next[5]);
      if (tt < 0.8 && B.clip < B.w) { const x = B.clip; B.clip = B.w; rect(B, x, 0, idx === 0 ? 2 : 1, B.h, second ? WHITE : TERRA, 1); }
      B.clip = B.w;
    }
  }

  function frame(t, px) {
    if (!built) build();
    screens(t);

    // What the monitor is showing sets the colour and strength of its spill.
    let sr = 0, sg = 0, sb = 0;
    for (let k = 0; k < SW * SH; k++) { const l = mon.l[k]; sr += mon.r[k] * l; sg += mon.g[k] * l; sb += mon.b[k] * l; }
    const inv = 1 / (SW * SH * 255); sr *= inv; sg *= inv; sb *= inv;
    const lum = (sr + sg + sb) / 3;
    const mr = (sr * 0.45 + lum * 0.62) * 1.25 + 0.05, mg = (sg * 0.45 + lum * 0.78) * 1.25 + 0.06, mb = (sb * 0.45 + lum * 1.05) * 1.25 + 0.09;
    const breath = 1 + 0.035 * Math.sin(t * 0.8) + 0.012 * Math.sin(t * 2.7 + 1);
    const lr = LAMP[0] * breath, lg = LAMP[1] * breath, lb = LAMP[2] * breath;

    // ── Light the room ──
    for (let k = 0; k < N; k++) {
      const a = amb[k], m = gM[k], q = gL[k];
      const Lr = AMB[0] * a + exR[k] + mr * m + lr * q, Lg = AMB[1] * a + exG[k] + mg * m + lg * q, Lb = AMB[2] * a + exB[k] + mb * m + lb * q;
      const Lm = Lr > Lg ? (Lr > Lb ? Lr : Lb) : (Lg > Lb ? Lg : Lb);
      f.r[k] = alb.r[k] * Lr; f.g[k] = alb.g[k] * Lg; f.b[k] = alb.b[k] * Lb;
      const l = alb.l[k] * (0.3 + 0.85 * Lm);
      f.l[k] = l < 0.1 ? 0.1 : l > 1 ? 1 : l;
    }

    // ── Window view: drifting cloud bands, lake shimmer, shore lights, a boat ──
    const drift = t * 0.012;
    for (let y = WY0; y <= WY1; y++) for (let x = WX0; x <= WX1; x++) {
      const k = y * COLS + x, m = skyMask[k];
      if (view.l[k] === 0) continue;
      let r = view.r[k], g = view.g[k], b = view.b[k], l = view.l[k];
      if (m === 1) {
        const n = noise(x * 0.07 - drift * 6, y * 0.55 + 3) * 0.7 + noise(x * 0.19 - drift * 9, y * 0.9) * 0.3;
        const cl = smooth(0.52, 0.74, n) * smooth(WY0, WY0 + 6, y) * 0.7;
        r += (CLOUD[0] - r) * cl; g += (CLOUD[1] - g) * cl; b += (CLOUD[2] - b) * cl; l += cl * 0.14;
      } else if (m === 2) {
        const sh = Math.sin(x * 0.9 + y * 2.1 + t * 1.3 + Math.sin(y * 1.7 + t * 0.6) * 2);
        if (sh > 0.72) { r += 40; g += 26; b += 40; l += 0.1; }
      }
      f.r[k] = r; f.g[k] = g; f.b[k] = b; f.l[k] = l;
    }
    for (const s of shoreLights) {
      const tw = 0.75 + 0.25 * Math.sin(t * s.s + s.p);
      f.set(s.x, s.y, SHORE_LIGHT, s.b * tw);
      const k = (s.y + 2) * COLS + s.x;                              // a short reflection on the water
      f.r[k] += (SHORE_LIGHT[0] - f.r[k]) * 0.4; f.g[k] += (SHORE_LIGHT[1] - f.g[k]) * 0.4; f.b[k] += (SHORE_LIGHT[2] - f.b[k]) * 0.4; f.l[k] += 0.08 * tw;
    }
    const bx = Math.round(WX0 + ((t * 0.55 + 20) % (WX1 - WX0 + 12)) - 6), by = WY0 + 33;
    for (const [dx, dy, c, l] of [[0, 0, hex('#fff2c8'), 0.7], [-1, 0, hex('#c8ccea'), 0.45], [1, 0, hex('#ff6a5a'), 0.5], [0, 1, hex('#e8c890'), 0.4], [0, 2, hex('#c8a880'), 0.3]]) {
      const x = bx + dx, y = by + dy;
      if (x >= WX0 && x <= WX1 && skyMask[y * COLS + x] === 2) f.set(x, y, c, l);
    }

    // ── Screens ──
    for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
      const s = j * SW + i, k = (SY + j) * COLS + SX + i;
      f.r[k] = mon.r[s]; f.g[k] = mon.g[s]; f.b[k] = mon.b[s]; f.l[k] = mon.l[s];
    }
    for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
      const s = j * PW + i, k = (PY + j) * COLS + PX + i;
      f.r[k] = mob.r[s]; f.g[k] = mob.g[s]; f.b[k] = mob.b[s]; f.l[k] = mob.l[s] * 0.95;
    }
    editor(t);

    // ── Lamp bulb under the shade, router LEDs ──
    for (let x = HX - 6; x <= HX + 6; x++) {
      const u = Math.abs(x - HX) / 7;
      f.set(x, HY, mix(BULB, hex('#ffb050'), u), (1 - 0.3 * u) * breath * 0.97);
      if (u < 0.6) f.set(x, HY + 1, mix(BULB, hex('#ffb050'), 0.4 + u), 0.6 * breath);
    }
    const led = (Math.sin(t * 9.3) > -0.2 && Math.sin(t * 2.1 + 1) > -0.7) ? 1 : 0.15;
    f.set(221, 22, hex('#4cff7a'), 0.3 + 0.6 * led);
    f.set(223, 22, hex('#4cff7a'), 0.55);
    f.set(225, 22, hex('#ffb040'), (t * 0.7) % 1 < 0.5 ? 0.5 : 0.25);

    // ── Steam curling off the coffee ──
    for (let w = 0; w < 2; w++) for (let h = 0; h < 20; h++) {
      const y = 97 - h, sway = Math.sin(h * 0.42 - t * 1.1 + w * 2.4) * (0.5 + h * 0.13) + Math.sin(t * 0.3 + w) * h * 0.06;
      const x = Math.round(158.5 + w * 1.2 - 0.6 + sway);
      const a = 0.5 * (1 - h / 20) ** 1.2 * (0.55 + 0.45 * Math.sin(h * 0.5 - t * 1.7 + w * 1.3));
      if (a <= 0.02 || x < 0 || x >= COLS) continue;
      const k = y * COLS + x;
      f.r[k] += (STEAM[0] - f.r[k]) * a; f.g[k] += (STEAM[1] - f.g[k]) * a; f.b[k] += (STEAM[2] - f.b[k]) * a;
      f.l[k] = Math.min(1, f.l[k] + a * 0.4);
    }

    f.flush(px);
  }

  return { cols: COLS, rows: ROWS, fps: 18, ground: '#0c0709', still: 10.5, frame };
}
