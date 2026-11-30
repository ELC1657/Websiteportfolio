// Packet sniffer: a small office LAN at night as an isometric circuit-city.
// Hosts are glowing blocks on a floor plate, cables run along the two plan
// axes, packets travel them coloured by protocol, and four kinds of incident
// take turns: port scan, ARP spoofing, flood, DNS tunnelling. The bottom strip
// is a scrolling traffic histogram stacked by protocol.

import { Layer, hex, mix, hash, noise, fbm, smooth } from '../kit.js';

const COLS = 200, ROWS = 112, STRIP = 96;      // STRIP: first row of the histogram strip
const OX = 98, OY = 9;                         // screen position of plan origin (u = v = 0)
const PU = 44, PV = 38;                        // office floor plate, in tiles
const NU0 = 16, NU1 = 54, NV0 = -22, NV1 = -6; // the far plate that stands for the internet

const VOID = hex('#04081a'), VOID_GRID = hex('#101d48');
const FLOOR = hex('#0d1d4c'), FLOOR_HI = hex('#152c62'), FLOOR_GRID = hex('#25499a'), RIM = hex('#3d68c8');
const SLAB_L = hex('#14265c'), SLAB_R = hex('#0b1638');
const NETFLOOR = hex('#10143f'), NETGRID = hex('#262f86'), NETGLOW = hex('#2b3aa8');
const CABLE = hex('#24509a'), CABLE_HI = hex('#4f8fe0');
const BODY_T = hex('#8ea6e6'), BODY_L = hex('#4d66b0'), BODY_R = hex('#2b3f7c');
const RACK_T = hex('#5a6fb0'), RACK_L = hex('#293a74'), RACK_R = hex('#18244f');
const PRN_T = hex('#8d9ac2'), PRN_L = hex('#56648f'), PRN_R = hex('#313b63'), PAPER = hex('#eef2ff');
const SW_T = hex('#4a7ad0'), SW_L = hex('#27448a'), SW_R = hex('#162858');
const GW_T = hex('#63c2d8'), GW_L = hex('#2f7896'), GW_R = hex('#184860');
const NET_T = hex('#8088f0'), NET_L = hex('#444cb4'), NET_R = hex('#232a78');
const SCREEN = hex('#a9d9ff'), WHITE = hex('#e8f0ff'), MOTE = hex('#3f6fd8');

// Protocol colours. Red is kept for incidents.
const TLS = hex('#2fe6cc'), TCP = hex('#4c9dff'), DNS = hex('#b684ff'), ARP = hex('#ffc24a'), ICMP = hex('#74ea66');
const PROTO = [TLS, TCP, DNS, ARP, ICMP];
const RED = hex('#ff2f3f'), RED_HOT = hex('#ff7a6a'), TUNNEL = hex('#ff4a9e'), SPOOF = hex('#ff6a38');

// The network: a tree rooted at the gateway. `via` lists the cable's bends
// between a node and its parent.
const NODES = [
  { id: 'gw', kind: 'gw', u: 32, v: 5, w: 3, d: 3, h: 5 },
  { id: 'net', kind: 'hub', u: 32, v: -12, w: 3.5, d: 3.5, h: 23, parent: 'gw', via: [] },
  { id: 'sw1', kind: 'switch', u: 21, v: 17, w: 6, d: 2.5, h: 2, parent: 'gw', via: [[32, 17]] },
  { id: 'sw2', kind: 'switch', u: 9, v: 22, w: 2.5, d: 6, h: 2, parent: 'sw1', via: [[9, 17]] },
  { id: 'ws1', kind: 'ws', u: 3, v: 11, w: 3, d: 3, h: 7, parent: 'sw2', via: [[6, 11], [6, 22]] },
  { id: 'ws2', kind: 'ws', u: 3, v: 18, w: 3, d: 3, h: 9, parent: 'sw2', via: [[6, 18], [6, 22]] },
  { id: 'ws3', kind: 'ws', u: 3, v: 25, w: 3, d: 3, h: 6, parent: 'sw2', via: [[6, 25], [6, 22]] },
  { id: 'ws4', kind: 'ws', u: 3, v: 32, w: 3, d: 3, h: 8, parent: 'sw2', via: [[6, 32], [6, 22]] },
  { id: 'ws5', kind: 'ws', u: 13, v: 31, w: 3, d: 3, h: 7, parent: 'sw2', via: [[13, 27], [9, 27]] },
  { id: 'prn', kind: 'printer', u: 20, v: 33, w: 3.5, d: 3, h: 3, parent: 'sw2', via: [[20, 27], [9, 27]] },
  { id: 'ws6', kind: 'ws', u: 14, v: 5, w: 3, d: 3, h: 8, parent: 'sw1', via: [[14, 10], [21, 10]] },
  { id: 'ws7', kind: 'ws', u: 21, v: 4, w: 3, d: 3, h: 6, parent: 'sw1', via: [] },
  { id: 'ws8', kind: 'ws', u: 27, v: 7, w: 3, d: 3, h: 10, parent: 'sw1', via: [[27, 10], [21, 10]] },
  { id: 'ws9', kind: 'ws', u: 40, v: 11, w: 3, d: 3, h: 7, parent: 'sw1', via: [[40, 17]] },
  { id: 'rk1', kind: 'rack', u: 29, v: 27, w: 3, d: 3, h: 15, parent: 'sw1', via: [[29, 22], [21, 22]] },
  { id: 'rk2', kind: 'rack', u: 33, v: 27, w: 3, d: 3, h: 12, parent: 'sw1', via: [[33, 22], [21, 22]] },
  { id: 'rk3', kind: 'rack', u: 37, v: 27, w: 3, d: 3, h: 17, parent: 'sw1', via: [[37, 22], [21, 22]] },
  { id: 'nas', kind: 'nas', u: 33, v: 34, w: 4.5, d: 3, h: 5, parent: 'sw1', via: [[26, 34], [26, 22], [21, 22]] },
];
const IX = Object.fromEntries(NODES.map((n, i) => [n.id, i]));
const HOSTS = NODES.map((n, i) => i).filter(i => !['gw', 'hub', 'switch'].includes(NODES[i].kind));
const SERVERS = [IX.rk1, IX.rk2, IX.rk3, IX.nas];

// Incidents: one per slot, in rotation.
const SLOT = 6, LEAD = 1.2, DUR = 3.9, TICK = 0.2;
const SCANNER = IX.ws3, SPOOFER = IX.ws7, VICTIM = IX.rk3, TUNNELER = IX.ws5;
const SPOOFED = [IX.ws1, IX.ws4, IX.ws6, IX.ws9, IX.rk2, IX.prn];

const FONT = {
  L: '100100100100111', I: '111010010010111', V: '101101101101010', E: '111100110100111',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
};

export default function sniffer() {
  const N = COLS * ROWS, NN = NODES.length;
  const base = new Layer(COLS, ROWS), f = new Layer(COLS, ROWS);
  const depth = new Float32Array(N).fill(-1e9);   // front edge (u + v) of whatever block covers a cell
  const owner = new Int16Array(N).fill(-1);       // node index painted there, -2 for scenery blocks
  const accR = new Float32Array(N), accG = new Float32Array(N), accB = new Float32Array(N), accL = new Float32Array(N);
  const act = new Float32Array(NN), hot = new Float32Array(NN);
  const busy = NODES.map(n => (n.kind === 'ws' || n.kind === 'printer' ? 1 : n.kind === 'rack' || n.kind === 'nas' ? 0.6 : 0.22)); // hubs see everything, so they react less
  const isVoid = new Uint8Array(N);
  let leds = [], cells = [], halos = [], ghost = [], paths = [], built = false;

  const px = (u, v) => Math.round(OX + 2 * (u - v));
  const py = (u, v) => Math.round(OY + u + v);

  // Paint one isometric box by inverting the projection per cell, so every
  // cell knows which face it is on and where.
  function paintBox(u0, v0, u1, v1, h, fn) {
    const xa = Math.floor(OX + 2 * (u0 - v1)), xb = Math.ceil(OX + 2 * (u1 - v0));
    const ya = Math.floor(OY + u0 + v0 - h), yb = Math.ceil(OY + u1 + v1);
    for (let y = Math.max(0, ya); y <= yb && y < STRIP - 1; y++) for (let x = Math.max(0, xa); x <= xb && x < COLS; x++) {
      const a = (x - OX) / 2, b = y - OY;
      const tu = (a + b + h) / 2, tv = (b + h - a) / 2;
      if (tu >= u0 && tu <= u1 && tv >= v0 && tv <= v1) { fn(0, tu - u0, tv - v0, h, x, y); continue; }
      const lu = a + v1, lz = lu + v1 - b;
      if (lu >= u0 && lu < u1 && lz >= 0 && lz < h) { fn(1, lu - u0, 0, lz, x, y); continue; }
      const rv = u1 - a, rz = u1 + rv - b;
      if (rv >= v0 && rv <= v1 && rz >= 0 && rz < h) fn(2, rv - v0, 0, rz, x, y);
    }
  }

  function build() {
    built = true;
    const onMain = (u, v) => u >= 0 && u <= PU && v >= 0 && v <= PV;
    const onNet = (u, v) => u >= NU0 && u <= NU1 && v >= NV0 && v <= NV1;
    const m4 = v => v - Math.floor(v / 4) * 4;

    // ── Ground: void, the two plates, their grid and slab edges ──
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const a = (x - OX) / 2, b = y - OY, u = (a + b) / 2, v = (b - a) / 2;
      const line = m4(u) < 0.5 || m4(v) < 0.5;
      const glow = Math.exp(-Math.hypot(x - 190, (y - 26) * 1.6) / 30);  // light from the far city
      let c, l;
      if (onMain(u, v)) {
        const tex = fbm(u * 0.16 + 3, v * 0.16 + 8, 3);
        const server = u > 25.5 && u < 42 && v > 23.5 && v < 37.5;
        c = mix(FLOOR, FLOOR_HI, tex * 0.9 + (server ? 0.5 : 0));
        l = 0.2 + 0.07 * tex;
        if (line) { c = mix(c, FLOOR_GRID, 0.8); l = 0.3; }
        const sub = (m4(u * 2) < 0.5 || m4(v * 2) < 0.5) && !line;
        if (sub) { c = mix(c, FLOOR_GRID, 0.22); l += 0.02; }
        if (server && (u < 26 || u > 41.5 || v < 24 || v > 37)) { c = mix(c, TLS, 0.28); l = 0.3; }
        if (hash(Math.round(u * 4) + 900, Math.round(v * 4)) < 0.012) { c = mix(c, CABLE_HI, 0.6); l = 0.36; } // solder pads
        if (u > PU - 0.5 || v > PV - 0.5) { c = RIM; l = 0.62; }
        else if (u < 0.5 || v < 0.5) { c = mix(FLOOR_GRID, RIM, 0.45); l = 0.4; }
      } else if (onNet(u, v)) {
        c = mix(NETFLOOR, NETGLOW, glow * 0.5); l = 0.2 + 0.1 * glow;
        if (line) { c = mix(c, NETGRID, 0.8); l += 0.08; }
        if (v > NV1 - 0.5 || u < NU0 + 0.5) { c = hex('#6a74e8'); l = 0.6; }
      } else {
        // Slab thickness under the front edges of a plate.
        let side = 0;
        for (let i = 1; i <= 3 && !side; i++) {
          const uu = u - i / 2, vv = v - i / 2;
          if (onMain(uu, vv)) side = vv > PV - 1.6 && uu < PU - 0.01 && a < PU - PV ? 1 : 2;
          else if (onNet(uu, vv)) side = 3;
        }
        if (side) {
          c = side === 1 ? SLAB_L : side === 2 ? SLAB_R : hex('#191d5c'); l = side === 1 ? 0.42 : 0.32;
        } else {
          const far = Math.hypot((x - 100) / 100, (y - 48) / 56);
          if (y < STRIP - 1) isVoid[y * COLS + x] = 1;
          c = mix(VOID, VOID_GRID, line ? 0.9 : 0.0);
          c = mix(c, NETGLOW, glow * 0.42);
          l = (line ? 0.19 : 0.1) + glow * 0.16 - 0.03 * smooth(0.7, 1.2, far);
        }
      }
      const vg = 1 - 0.3 * smooth(0.8, 1.35, Math.hypot((x - 104) / 112, (y - 46) / 62));
      base.set(x, y, [c[0] * vg, c[1] * vg, c[2] * vg], l * (0.6 + 0.4 * vg));
    }

    // ── Cables ──
    const byId = id => NODES[IX[id]];
    for (const n of NODES) {
      if (!n.parent) continue;
      const p = byId(n.parent);
      n.route = [[n.u, n.v], ...n.via, [p.u, p.v]];
      for (let s = 0; s + 1 < n.route.length; s++) {
        const [u0, v0] = n.route[s], [u1, v1] = n.route[s + 1];
        const len = Math.abs(u1 - u0) + Math.abs(v1 - v0);
        for (let i = 0; i <= len * 4; i++) {
          const q = i / (len * 4), u = u0 + (u1 - u0) * q, v = v0 + (v1 - v0) * q;
          const bridge = !onMain(u, v) && !onNet(u, v);
          base.set(px(u, v), py(u, v), bridge ? mix(CABLE, CABLE_HI, 0.5) : CABLE, bridge ? 0.5 : 0.4);
        }
        base.set(px(u1, v1), py(u1, v1), CABLE_HI, 0.62);   // junction
      }
    }

    // ── Blocks, back to front ──
    const boxes = NODES.map((n, i) => ({ i, kind: n.kind, u0: n.u - n.w / 2, v0: n.v - n.d / 2, u1: n.u + n.w / 2, v1: n.v + n.d / 2, h: n.h, seed: i * 37 + 5 }));
    // The far city: towers around the exchange hub.
    let ti = 0;
    for (const u of [19, 23.5, 27.5, 37, 41.5, 46, 50.5]) for (const v of [-20, -16, -12, -8.5]) {
      ti++;
      const jx = (hash(ti, 3) - 0.5) * 1.6, jy = (hash(ti, 4) - 0.5) * 1.2;
      const w = 2.4 + hash(ti, 5) * 1.2, front = u + v > 22;
      const h = Math.round(front ? 4 + hash(ti, 6) * 7 : 7 + hash(ti, 6) * 13);
      if (hash(ti, 7) < 0.12) continue;
      boxes.push({ i: -2, kind: 'tower', u0: u + jx - w / 2, v0: v + jy - w / 2, u1: u + jx + w / 2, v1: v + jy + w / 2, h, seed: ti * 53 });
    }
    boxes.sort((p, q) => (p.u1 + p.v1) - (q.u1 + q.v1));

    const pend = [];
    for (const bx of boxes) {
      const w = bx.u1 - bx.u0, d = bx.v1 - bx.v0, h = bx.h, sd = bx.seed, front = bx.u1 + bx.v1;
      paintBox(bx.u0, bx.v0, bx.u1, bx.v1, h, (face, p, q, z, x, y) => {
        const k = y * COLS + x, zi = Math.floor(z), zt = h - z, pi = Math.floor(p * 2);
        const edge = face === 0 ? (p > w - 0.5 || q > d - 0.5) : (face === 1 ? p >= w - 0.5 : p >= d - 0.5);
        let c, l, led = null;
        const T = (ct, cl, cr) => face === 0 ? ct : face === 1 ? cl : cr;
        switch (bx.kind) {
          case 'ws': {
            c = T(BODY_T, BODY_L, BODY_R); l = T(0.95, 0.84, 0.7);
            if (face === 0 && edge) { c = mix(c, WHITE, 0.4); l = 1; }
            if (face === 0 && Math.abs(p - w / 2) < 0.3 && Math.abs(q - d / 2) < 0.3) led = { c: TLS, b: 1, s: 1.5, m: 0 };
            if (face === 1 && zt > 1 && zt <= 4 && p >= 0.5 && p < w - 0.5) led = { c: mix(SCREEN, hash(sd, 2) < 0.5 ? TLS : WHITE, 0.3), b: 0.95, s: 2.2, m: 0 };
            if (face === 2 && zi % 2 === 0) { c = mix(c, VOID, 0.25); l -= 0.05; }
            if (face !== 0 && zt <= 1) { c = mix(c, WHITE, 0.12); l += 0.06; }
            break;
          }
          case 'rack': {
            c = T(RACK_T, RACK_L, RACK_R); l = T(0.9, 0.8, 0.7);
            if (face === 0) { if (edge) { c = mix(c, WHITE, 0.35); l = 1; } else if ((Math.floor(p * 2) + Math.floor(q * 2)) % 2) c = mix(c, VOID, 0.3); }
            if (face === 1) {
              if (zi % 3 === 2) { c = mix(c, BODY_L, 0.6); l = 0.8; }       // shelf rails
              else if (zi >= 1 && zt > 1 && hash(pi + sd, zi * 7) < 0.5) {
                const r = hash(pi * 3 + sd, zi);
                led = { c: r < 0.45 ? ICMP : r < 0.8 ? TLS : r < 0.93 ? TCP : ARP, b: 0.9, s: 3 + hash(pi, zi + sd) * 9, m: 1 };
              }
            }
            if (face === 2) { if (zi % 3 === 2) c = mix(c, BODY_R, 0.7); if (edge) { c = mix(c, BODY_L, 0.5); l = 0.8; } }
            break;
          }
          case 'nas': {
            c = T(RACK_T, BODY_L, RACK_R); l = T(0.92, 0.82, 0.7);
            if (face === 0 && edge) { c = mix(c, WHITE, 0.4); l = 1; }
            if (face === 1 && pi % 2 === 0 && zi >= 1 && zi <= 3) { c = mix(RACK_L, VOID, 0.3); l = 0.7; if (zi === 3) led = { c: hash(pi, sd) < 0.75 ? TCP : ARP, b: 0.9, s: 2 + hash(pi, 9) * 7, m: 1 }; }
            break;
          }
          case 'printer': {
            c = T(PRN_T, PRN_L, PRN_R); l = T(0.95, 0.84, 0.7);
            if (face === 0 && p > 0.7 && p < w - 0.7 && q > 0.5 && q < d - 0.2) { c = PAPER; l = 0.95; }
            if (face === 1 && zi === 1 && p > 0.5 && p < w - 0.5) { c = mix(PRN_R, VOID, 0.5); l = 0.5; }
            if (face === 2 && zi === 2 && p >= d - 1) led = { c: ICMP, b: 0.9, s: 1.2, m: 0 };
            break;
          }
          case 'switch': {
            c = T(SW_T, SW_L, SW_R); l = T(0.92, 0.82, 0.7);
            if (face === 0 && edge) { c = mix(c, WHITE, 0.4); l = 1; }
            if (face === 0 && !edge && (Math.floor((w > d ? p : q) * 2) % 3 === 0)) c = mix(c, VOID, 0.3);
            if (face === (w > d ? 1 : 2) && zi === 1 && pi % 2 === 1) led = { c: hash(pi, sd) < 0.7 ? ICMP : ARP, b: 1, s: 5 + hash(pi + 1, sd) * 12, m: 1 };
            break;
          }
          case 'gw': {
            c = T(GW_T, GW_L, GW_R); l = T(0.95, 0.84, 0.72);
            if (face === 0 && edge) { c = mix(c, WHITE, 0.45); l = 1; }
            if (face === 1 && zi === 3 && pi % 2 === 1) led = { c: pi === 1 ? ARP : TLS, b: 1, s: 4 + pi * 2, m: 1 };
            if (face === 1 && zi === 1) { c = mix(c, VOID, 0.4); }
            if (face === 2 && zi === 3 && pi % 2 === 1) led = { c: TCP, b: 1, s: 7 + pi, m: 1 };
            break;
          }
          default: { // far-city towers and the exchange hub
            const hub = bx.kind === 'hub';
            c = T(NET_T, NET_L, NET_R); l = T(0.9, 0.78, 0.66);
            if (hub) c = mix(c, TLS, face === 0 ? 0.35 : 0.14);
            if (face === 0 && edge) { c = mix(c, WHITE, 0.4); l = 1; }
            if (face !== 0) {
              const up = z / h; c = mix(c, NETGLOW, 0.25 * (1 - up)); // base sinks into haze
              if (zi % 2 === 1 && zt > 1 && hash(pi * 5 + sd + face * 31, zi) < (hub ? 0.62 : 0.4)) {
                const r = hash(pi + sd, zi * 3 + face);
                led = { c: r < 0.5 ? WHITE : r < 0.75 ? TLS : r < 0.9 ? DNS : TCP, b: face === 1 ? 0.92 : 0.7, s: 0.4 + hash(pi, zi + sd) * 1.6, m: 0 };
              }
              if (hub && zi % 6 === 0) { c = mix(c, TLS, 0.5); l += 0.1; }
            }
          }
        }
        base.set(x, y, c, l);
        depth[k] = front; owner[k] = bx.i;
        if (led) pend.push({ k, o: bx.i, f: front, p: hash(x * 3 + 1, y * 5 + 2) * 6.28, ...led });
      });
    }
    // Antennas and masts.
    const mast = (u, v, h, tall, c, s) => {
      const x = px(u, v), y0 = py(u, v) - h;
      for (let i = 1; i <= tall; i++) { const k = (y0 - i) * COLS + x; if (y0 - i < 0) break; base.set(x, y0 - i, mix(c, VOID, 0.45), 0.5); owner[k] = -2; }
      if (y0 - tall - 1 >= 0) pend.push({ k: (y0 - tall - 1) * COLS + x, o: -3, f: 1e9, p: s, c, b: 1, s: 2.4, m: 2 });
    };
    mast(32.9, 4.2, 5, 4, ARP, 0); mast(31.2, 5.9, 5, 3, TLS, 2);
    mast(32, -12, 23, 3, WHITE, 1);

    // Keep only lights still on top after later blocks were painted.
    leds = pend.filter(e => e.o === -3 || (owner[e.k] === e.o && depth[e.k] === e.f));

    // Per-node cell lists (to brighten a host) and floor halos around it.
    cells = NODES.map(() => []); halos = NODES.map(() => []);
    for (let k = 0; k < STRIP * COLS; k++) if (owner[k] >= 0) cells[owner[k]].push(k);
    NODES.forEach((n, i) => {
      const cx = OX + 2 * (n.u - n.v), cy = OY + n.u + n.v, R = n.kind === 'hub' ? 9 : 6;
      for (let y = Math.max(0, cy - R * 2); y <= Math.min(STRIP - 2, cy + R * 2); y++) for (let x = Math.max(0, cx - R * 3 | 0); x <= Math.min(COLS - 1, cx + R * 3); x++) {
        const k = y * COLS + x;
        if (owner[k] !== -1) continue;
        const dd = Math.hypot((x - cx) / 2.83, (y - cy) / 1.41) / R;
        if (dd < 1) halos[i].push(k, (1 - dd) ** 2);
      }
    });

    // The spoofed gateway's double, drawn per frame.
    const g = NODES[IX.gw], gu = g.u + 4.6, gv = g.v - 0.4;
    paintBox(gu - 1.5, gv - 1.5, gu + 1.5, gv + 1.5, g.h, (face, p, q, z, x, y) => ghost.push(y * COLS + x, face === 0 ? 1.1 : face === 1 ? 0.85 : 0.62, y));

    // Cable paths between every pair of nodes, through the tree.
    const chain = i => { const out = [i]; while (NODES[i].parent) { i = IX[NODES[i].parent]; out.push(i); } return out; };
    for (let a = 0; a < NN; a++) for (let b = 0; b < NN; b++) {
      if (a === b) { paths.push(null); continue; }
      const ca = chain(a), cb = chain(b);
      let ia = ca.length - 1, ib = cb.length - 1;
      while (ia > 0 && ib > 0 && ca[ia - 1] === cb[ib - 1]) { ia--; ib--; }
      const pts = [];
      const push = p => { const q = pts[pts.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p); };
      for (let i = 0; i < ia; i++) NODES[ca[i]].route.forEach(push);
      for (let i = ib - 1; i >= 0; i--) [...NODES[cb[i]].route].reverse().forEach(push);
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]));
      paths.push({ pts, cum, len: cum[cum.length - 1] });
    }
  }

  // Light buffer: each cell keeps the colour of its strongest contribution.
  function lit(k, c, i) {
    if (i > accL[k]) { accL[k] = i; accR[k] = c[0]; accG[k] = c[1]; accB[k] = c[2]; }
  }
  // Deposit light for a point on the floor at plan position (u, v).
  function dot(u, v, c, i) {
    const x = Math.round(OX + 2 * (u - v)), y = Math.round(OY + u + v);
    if (x < 0 || x >= COLS || y < 0 || y >= STRIP - 1) return;
    const k = y * COLS + x;
    if (u + v < depth[k]) return;   // behind a block
    lit(k, c, i);
  }
  const pos = [0, 0];
  function at(path, s) {
    const { pts, cum } = path;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const q = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    pos[0] = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * q; pos[1] = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * q;
  }
  // A packet: bright head with a fading streak behind it.
  function packet(a, b, s, c, tail, gain = 1, touch = 0.5) {
    const path = paths[a * NN + b];
    if (!path || s < 0 || s > path.len) return false;
    for (let j = 0; j <= tail; j++) {
      const sj = s - j * 0.5;
      if (sj < 0) break;
      at(path, sj);
      const i = gain * Math.exp(-j * 1.9 / (tail + 1));
      dot(pos[0], pos[1], c, j === 0 ? i * 1.2 : i * 0.8);
      if (j === 0) { dot(pos[0] + 0.5, pos[1] + 0.5, c, i * 0.22); dot(pos[0] - 0.5, pos[1] - 0.5, c, i * 0.22); }
    }
    if (s < 4) act[a] += (1 - s / 4) * touch;
    if (path.len - s < 4) act[b] += (1 - (path.len - s) / 4) * touch;
    return true;
  }

  function ring(u, v, r, i) {
    if (i <= 0.02) return;
    const cx = OX + 2 * (u - v), cy = OY + u + v, n = Math.max(24, Math.round(r * 16));
    for (let j = 0; j < n; j++) {
      const an = j / n * 6.2832, x = Math.round(cx + 2.83 * r * Math.cos(an)), y = Math.round(cy + 1.41 * r * Math.sin(an));
      if (x < 0 || x >= COLS || y < 0 || y >= STRIP - 1) continue;
      lit(y * COLS + x, RED, i);
    }
  }
  function rings(i, lt, env, rmax = 10) {
    const n = NODES[i];
    for (let j = 0; j < 2; j++) {
      const p = (lt * 0.75 + j * 0.5) % 1, i = (1 - p) ** 1.1 * env * 1.3;
      ring(n.u, n.v, 1.5 + rmax * p, i); ring(n.u, n.v, 1.85 + rmax * p, i * 0.6);
    }
    hot[i] = Math.max(hot[i], env * (0.7 + 0.3 * Math.sin(lt * 9)));
  }

  // Which incident (0..3) is live at time s, and how far into it; -1 when calm.
  const live = { type: -1, lt: 0, env: 0 };
  function incidentAt(s, out) {
    const n = Math.floor(s / SLOT), lt = s - n * SLOT - LEAD;
    out.type = lt >= 0 && lt <= DUR ? ((n % 4) + 4) % 4 : -1;
    out.lt = lt; out.env = smooth(0, 0.35, lt) * smooth(DUR, DUR - 0.5, lt);
    return out;
  }

  function incidents(t) {
    const others = HOSTS.filter(h => h !== SCANNER);
    // The current slot and the one before: packets launched late are still in flight.
    for (let back = 1; back >= 0; back--) {
      const n = Math.floor(t / SLOT) - back;
      if (n < 0) continue;
      const lt = t - n * SLOT - LEAD, type = n % 4, on = lt >= 0 && lt <= DUR;
      if (lt < 0) continue;
      const env = on ? smooth(0, 0.35, lt) * smooth(DUR, DUR - 0.5, lt) : 0;
      if (type === 0) {
        // Port scan: a fan of fast probes, host after host.
        const last = Math.min(Math.floor(lt / 0.045), Math.floor(DUR / 0.045));
        for (let j = Math.max(0, last - 64); j <= last; j++) {
          const target = others[(j * 5 + n) % others.length];
          const s = (lt - j * 0.045) * 27, len = paths[SCANNER * NN + target].len;
          if (packet(SCANNER, target, s, j % 3 === 0 ? RED_HOT : RED, 8, 2, 0.1) && len - s < 3) hot[target] = Math.max(hot[target], 0.22 * (1 - (len - s) / 3));
        }
        if (on) rings(SCANNER, lt, env);
      } else if (type === 1) {
        // ARP spoofing: forged replies fan out, then hosts send their traffic to the impostor.
        const last = Math.min(Math.floor(lt / 0.9), Math.floor(DUR / 0.9));
        for (let j = Math.max(0, last - 3); j <= last; j++) for (const h of HOSTS) if (h !== SPOOFER) packet(SPOOFER, h, (lt - j * 0.9) * 26, mix(ARP, RED, 0.55), 3, 1.5, 0.1);
        const lastD = Math.min(Math.floor((lt - 0.8) / 0.34), Math.floor((DUR - 0.8) / 0.34));
        for (let j = Math.max(0, lastD - 14); j <= lastD; j++) {
          const h = SPOOFED[(j * 5 + n) % SPOOFED.length], tj = lt - 0.8 - j * 0.34, sp = 24;
          const l1 = paths[h * NN + SPOOFER].len;
          if (!packet(h, SPOOFER, tj * sp, SPOOF, 4, 2, 0.2)) packet(SPOOFER, IX.net, tj * sp - l1, SPOOF, 4, 2, 0.2);
        }
        if (on) {
          rings(SPOOFER, lt, env);
          hot[IX.gw] = Math.max(hot[IX.gw], 0.25 * env);
          // The double flickers in and out, torn by scanlines.
          const fl = hash(Math.floor(t * 13), 41);
          if (fl > 0.22) for (let i = 0; i < ghost.length; i += 3) {
            const k = ghost[i], row = ghost[i + 2];
            if (hash(row, Math.floor(t * 9)) < 0.16) continue;
            const s = ghost[i + 1] * env * (0.6 + 0.4 * fl);
            lit(k, s > 0.9 ? RED_HOT : RED, s);
          }
          // Dashed link from the impostor to the double.
          const a = NODES[SPOOFER], g = NODES[IX.gw], gu = g.u + 4.6, gv = g.v - 0.4;
          for (let i = 2; i < 30; i++) {
            if ((i + Math.floor(t * 10)) % 4 > 1) continue;
            const q = i / 30; dot(a.u + (gu - a.u) * q, a.v + (gv - a.v) * q, RED, 0.6 * env);
          }
        }
      } else if (type === 2) {
        // Flood: a dense stream from the uplink into one server.
        const last = Math.min(Math.floor(lt / 0.02), Math.floor(DUR / 0.02));
        for (let j = Math.max(0, last - 115); j <= last; j++) {
          const g = 1.5 + 1.2 * hash(j, n + 5);
          packet(IX.net, VICTIM, (lt - j * 0.02) * 36, g > 2.5 ? RED_HOT : RED, 1, g, 0.05);
        }
        if (on) { rings(IX.net, lt, env, 8); rings(VICTIM, lt + 0.3, env * smooth(1.2, 2, lt), 6); hot[IX.gw] = Math.max(hot[IX.gw], 0.3 * env); }
      } else {
        // DNS tunnelling: a slow, regular drip out through the gateway.
        const last = Math.min(Math.floor(lt / 0.42), Math.floor(DUR / 0.42));
        for (let j = Math.max(0, last - 16); j <= last; j++) packet(TUNNELER, IX.net, (lt - j * 0.42) * 15, TUNNEL, 5, 2.2, 0.3);
        if (on) rings(TUNNELER, lt, env);
      }
    }
  }

  // Ordinary traffic: each slot repeats on its own period and picks a fresh
  // protocol and peer every cycle, so the whole thing is a function of time.
  function traffic(t) {
    for (let i = 0; i < 260; i++) {
      const host = HOSTS[i % HOSTS.length];
      const P = 2.4 + 4.4 * hash(i, 11), tt = t + hash(i, 12) * P + 40, cyc = Math.floor(tt / P), ph = tt - cyc * P;
      const r = hash(i * 31 + 7, cyc), r2 = hash(i * 17 + 3, cyc + 91), r3 = hash(i * 13 + 1, cyc + 57);
      let proto, peer, tail = 4, speed = 9 + 15 * hash(i, 13);
      if (r < 0.34) { proto = 0; peer = r2 < 0.68 ? IX.net : SERVERS[Math.floor(r3 * 4)]; tail = 6; }
      else if (r < 0.60) { proto = 1; peer = r2 < 0.5 ? IX.net : SERVERS[Math.floor(r3 * 4)]; tail = 5; }
      else if (r < 0.78) { proto = 2; peer = r2 < 0.75 ? IX.gw : IX.net; speed *= 1.35; tail = 3; }
      else if (r < 0.89) { proto = 3; peer = HOSTS[Math.floor(r3 * HOSTS.length)]; speed *= 1.2; tail = 2; }
      else { proto = 4; peer = r2 < 0.6 ? IX.gw : IX.net; speed *= 1.1; tail = 3; }
      if (peer === host) continue;
      const out = hash(i + 5, cyc + 13) < 0.5;
      packet(out ? host : peer, out ? peer : host, ph * speed, PROTO[proto], tail, 0.8 + 0.2 * r3);
    }
  }

  // Faint traffic on the grid beyond the plates: the rest of the world, far off.
  function motes(t) {
    for (let i = 0; i < 80; i++) {
      const fixed = 4 * (Math.floor(hash(i, 61) * 44) - 12), along = -70 + ((hash(i, 62) * 180 + t * (3 + 6 * hash(i, 63)) * (i % 4 < 2 ? 1 : -1)) % 180 + 180) % 180;
      const dir = i % 4 < 2 ? 1 : -1;
      for (let j = 0; j < 4; j++) {
        const s = along - j * 0.5 * dir, u = i % 2 ? fixed : s, v = i % 2 ? s : fixed;
        const x = Math.round(OX + 2 * (u - v)), y = Math.round(OY + u + v);
        if (x < 0 || x >= COLS || y < 0 || y >= STRIP - 1) continue;
        const k = y * COLS + x;
        if (isVoid[k]) lit(k, MOTE, 0.55 - j * 0.13);
      }
    }
  }

  // Packets per tick by protocol, as rows of the histogram. Index 5 is incident traffic.
  const rate = new Float32Array(6), probe = { type: -1, lt: 0, env: 0 };
  function rates(T) {
    const s = T * TICK, q = s + 900;
    const j = k => 0.75 + 0.5 * hash(T, k);
    rate[0] = (2.2 + 2.6 * noise(q * 0.31, 1.5)) * j(1);
    rate[1] = (1.2 + 2.0 * noise(q * 0.43, 7.5)) * j(2);
    rate[2] = (0.5 + 1.3 * noise(q * 0.66, 13.5)) * j(3);
    rate[3] = (0.2 + 0.8 * noise(q * 0.9, 19.5)) * j(4);
    rate[4] = (0.2 + 0.7 * noise(q * 0.8, 25.5)) * j(5);
    rate[5] = 0;
    incidentAt(s, probe);
    if (probe.type === 0) rate[5] = (1.4 + 1.8 * (T % 3 === 0)) * probe.env;
    else if (probe.type === 1) { rate[3] += 1.6 * probe.env; rate[5] = 1.5 * probe.env * j(6); }
    else if (probe.type === 2) rate[5] = (3.6 + 2 * hash(T, 9)) * probe.env;
    else if (probe.type === 3) { rate[2] += 1.2 * probe.env; rate[5] = 1.6 * probe.env; }
    return probe;
  }

  function strip(t) {
    const T0 = Math.floor(t / TICK), H = ROWS - STRIP - 2, BOT = ROWS - 1;
    for (let x = 0; x < COLS; x++) {
      const T = T0 - (COLS - 1 - x), pr = rates(T);
      const age = 0.42 + 0.58 * (x / (COLS - 1)) ** 0.8;
      const startTick = pr.type >= 0 && pr.lt < TICK;
      // Rule above the strip, then the incident timeline row.
      f.set(x, STRIP - 1, base.l[(STRIP - 1) * COLS + x] > 0 ? [base.r[(STRIP - 1) * COLS + x], base.g[(STRIP - 1) * COLS + x], base.b[(STRIP - 1) * COLS + x]] : VOID, 0.1);
      f.set(x, STRIP, mix(VOID, FLOOR_GRID, 0.9), 0.3);
      if (pr.type >= 0) f.set(x, STRIP + 1, RED, (startTick ? 1 : 0.55) * age); else f.set(x, STRIP + 1, VOID_GRID, x % 5 === 0 ? 0.22 : 0.1);
      let seg = 0, top = rate[0];
      const total = rate[0] + rate[1] + rate[2] + rate[3] + rate[4] + rate[5];
      for (let j = 0; j < H; j++) {
        const y = BOT - j, k = y * COLS + x;
        while (seg < 5 && j + 0.5 >= top) { seg++; top += rate[seg]; }
        let c, l;
        if (j + 1 <= total) { c = seg === 5 ? RED : PROTO[seg]; l = (j + 1.5 >= top ? 0.86 : 0.62) * age; }
        else if (j < total) { c = rate[5] > 0.3 ? RED : PROTO[seg > 4 ? 4 : seg]; l = (0.2 + 0.6 * (total - j)) * age; }
        else { c = startTick ? RED : VOID_GRID; l = startTick ? (j % 2 ? 0.34 : 0.1) : (j % 4 === 3 ? 0.17 : 0.09); }
        f.r[k] = c[0]; f.g[k] = c[1]; f.b[k] = c[2]; f.l[k] = l;
      }
    }
    // Write head at the right edge.
    for (let y = STRIP + 1; y < ROWS; y++) { const k = y * COLS + COLS - 1; f.r[k] = WHITE[0] * 0.5 + f.r[k] * 0.5; f.g[k] = WHITE[1] * 0.5 + f.g[k] * 0.5; f.b[k] = WHITE[2] * 0.5 + f.b[k] * 0.5; f.l[k] = Math.max(f.l[k], 0.4); }
  }

  function text(x0, y0, s, c, l) {
    for (let i = 0; i < s.length; i++) {
      const g = FONT[s[i]];
      if (g) for (let j = 0; j < 15; j++) if (g[j] === '1') f.set(x0 + i * 4 + j % 3, y0 + (j / 3 | 0), c, l);
    }
  }

  function frame(t, pxl) {
    if (!built) build();
    f.copyFrom(base);
    accL.fill(0); act.fill(0); hot.fill(0);

    motes(t);
    traffic(t);
    incidents(t);
    incidentAt(t, live);

    // Hosts brighten with traffic and redden when implicated.
    for (let i = 0; i < NN; i++) {
      const a = Math.min(1.4, act[i] * busy[i]), h = hot[i], list = cells[i], g = 1 + 0.4 * a;
      for (let j = 0; j < list.length; j++) {
        const k = list[j];
        let r = f.r[k] * g, gg = f.g[k] * g, b = f.b[k] * g;
        if (h > 0) { const lum = (r + gg + b) / 3 + 40; r += (RED[0] * lum / 110 - r) * h; gg += (RED[1] * lum / 110 - gg) * h; b += (RED[2] * lum / 110 - b) * h; }
        f.r[k] = r; f.g[k] = gg; f.b[k] = b; f.l[k] = Math.min(1, f.l[k] * (1 + 0.22 * a + 0.2 * h));
      }
      const hl = halos[i], amt = 0.1 + 0.3 * a + 0.5 * h;
      const hr = h > 0 ? RED[0] : 40, hg = h > 0 ? RED[1] : 110, hb = h > 0 ? RED[2] : 230;
      for (let j = 0; j < hl.length; j += 2) {
        const k = hl[j], w = hl[j + 1] * amt;
        f.r[k] += hr * w; f.g[k] += hg * w; f.b[k] += hb * w; f.l[k] += w * 0.35;
      }
    }

    // Indicator lights: m 0 = slow glow, 1 = activity blink, 2 = beacon.
    for (let i = 0; i < leds.length; i++) {
      const e = leds[i], k = e.k;
      let w;
      if (e.m === 1) w = hash(k, Math.floor(t * e.s + e.p)) > 0.38 ? 1 : 0.3;
      else if (e.m === 2) w = Math.sin(t * e.s + e.p) > 0.3 ? 1 : 0.25;
      else w = 0.8 + 0.2 * Math.sin(t * e.s + e.p);
      const h = e.o >= 0 ? hot[e.o] : 0;
      f.r[k] = e.c[0] + (RED_HOT[0] - e.c[0]) * h; f.g[k] = e.c[1] + (RED_HOT[1] - e.c[1]) * h; f.b[k] = e.c[2] + (RED_HOT[2] - e.c[2]) * h;
      f.l[k] = e.b * w;
    }

    // Packets, rings and the ghost go on as light.
    for (let k = 0, n = (STRIP - 1) * COLS; k < n; k++) {
      const a = accL[k];
      if (a <= 0) continue;
      const m = a > 1 ? 1 : a;
      f.r[k] += (accR[k] - f.r[k]) * m; f.g[k] += (accG[k] - f.g[k]) * m; f.b[k] += (accB[k] - f.b[k]) * m;
      const l = 0.35 + 0.75 * a;
      if (l > f.l[k]) f.l[k] = l > 1 ? 1 : l;
    }

    strip(t);

    // Status: a blinking dot, LIVE, and the alert count.
    const blink = (t % 1.2) < 0.75;
    f.rect(4, 5, 2, 2, ICMP, blink ? 1 : 0.25); f.set(4, 4, ICMP, blink ? 0.5 : 0.15); f.set(5, 7, ICMP, blink ? 0.5 : 0.15);
    text(9, 4, 'LIVE', hex('#9db8ee'), 0.8);
    const count = Math.max(0, Math.floor((t - LEAD) / SLOT) + 1) % 100, on = live.type >= 0;
    const ac = on ? RED : hex('#52689c'), al = on ? 0.75 + 0.25 * Math.sin(t * 10) : 0.6;
    // Warning triangle, then two digits.
    f.set(5, 11, ac, al); f.rect(4, 12, 3, 1, ac, al); f.rect(4, 13, 3, 1, ac, al); f.rect(3, 14, 5, 1, ac, al); f.rect(3, 15, 5, 1, ac, al);
    if (on) { f.set(5, 12, VOID, 0.2); f.set(5, 13, VOID, 0.2); }
    text(9, 11, String(count).padStart(2, '0'), ac, al);

    f.flush(pxl);
  }

  return { cols: COLS, rows: ROWS, fps: 20, ground: '#03060f', still: 3.4, frame };
}
