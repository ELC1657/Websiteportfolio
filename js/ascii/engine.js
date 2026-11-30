// Dot-matrix renderer (WebGL).
//
// One WebGL context is shared by every scene on the page: each scene draws
// into it and the result is copied to that scene's own 2D canvas. Browsers cap
// the number of live WebGL contexts (as low as 8 on phones), so one context per
// canvas does not scale.
//
// A scene paints a fixed grid of cells: colour plus a brightness level each.
// Every cell is one GPU point sprite, drawn as a dot sized by its level, or as
// a character when ASCII mode is on. Cells sit on springs: the pointer pushes
// them aside at display refresh rate, independent of the scene's own tick, and
// cells under the pointer decode into hex.

const RAMP = ' .:-=+*#%@';
const HEX = '0123456789ABCDEF';
const GLYPHS = RAMP + HEX;
const TILE = 48;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

const VS = `
attribute vec2 aCell; attribute vec2 aOff; attribute vec4 aCol;
uniform vec2 uRes, uOrigin; uniform float uCell; uniform mediump float uMode; uniform vec3 uPtr;
varying vec4 vCol; varying float vLens, vSeed, vSize;
void main() {
  vec2 p = uOrigin + (aCell + 0.5) * uCell + aOff;
  float lens = uPtr.z > 0.0 ? smoothstep(uPtr.z, uPtr.z * 0.3, distance(p, uPtr.xy)) : 0.0;
  vLens = max(lens, clamp(length(aOff) / (uCell * 1.6), 0.0, 1.0));
  vec2 clip = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vSize = uCell * (1.0 + 0.28 * uMode + 0.9 * lens);
  gl_PointSize = aCol.a > 0.003 ? vSize : 0.0;
  vCol = aCol;
  vSeed = fract(sin(dot(aCell, vec2(12.9898, 78.233))) * 43758.5453);
}`;

const FS = `
precision mediump float;
uniform sampler2D uAtlas; uniform float uMode, uTime, uCount;
varying vec4 vCol; varying float vLens, vSeed, vSize;
void main() {
  vec2 pc = gl_PointCoord;
  float level = vCol.a;
  float aa = 1.1 / vSize;
  float r = 0.5 * sqrt(level) * 0.96;
  float dotA = smoothstep(r + aa, r - aa, length(pc - 0.5));
  float rampIdx = floor(level * 9.0 + 0.5);
  float hexIdx = 10.0 + floor(mod(vSeed * 16.0 + floor(uTime * 10.0 + vSeed * 9.0), 16.0));
  float idx = vLens > 0.45 ? hexIdx : rampIdx;
  float glyph = texture2D(uAtlas, vec2((idx + clamp(pc.x, 0.02, 0.98)) / uCount, pc.y)).a;
  float a = mix(dotA, glyph, max(uMode, smoothstep(0.3, 0.55, vLens)));
  vec3 c = vCol.rgb * (1.0 + vLens * 1.1) + vLens * 0.10;
  gl_FragColor = vec4(c * a, a);
}`;

let atlasCanvas = null;
function atlas() {
  if (atlasCanvas) return atlasCanvas;
  const cv = document.createElement('canvas');
  cv.width = GLYPHS.length * TILE; cv.height = TILE;
  const c = cv.getContext('2d');
  c.font = `700 ${TILE * 0.92}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
  for (let i = 0; i < GLYPHS.length; i++) c.fillText(GLYPHS[i], i * TILE + TILE / 2, TILE / 2 + TILE * 0.05);
  return (atlasCanvas = cv);
}

const mounted = new Set();
let mode = 0; // 0 dots, 1 ASCII characters
export function setMode(m) { mode = m === 'ascii' ? 1 : 0; mounted.forEach(h => h.poke()); }

/* ── The shared context ── */
const shared = { canvas: null, gl: null, u: {}, loc: {}, tex: null, gen: 0, ok: false, failed: false };

function setupShared() {
  const gl = shared.gl;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('dot-matrix shader:', gl.getProgramInfoLog(prog));
    shared.failed = true; shared.ok = false; return;
  }
  gl.useProgram(prog);
  for (const name of ['uRes', 'uOrigin', 'uCell', 'uMode', 'uPtr', 'uAtlas', 'uTime', 'uCount']) shared.u[name] = gl.getUniformLocation(prog, name);
  for (const name of ['aCell', 'aOff', 'aCol']) { shared.loc[name] = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(shared.loc[name]); }
  shared.tex = gl.createTexture();
  loadAtlas();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);
  shared.gen++;          // every scene must rebuild its buffers for this context
  shared.ok = true;
}

function loadAtlas() {
  const gl = shared.gl;
  if (!gl || shared.failed) return;
  gl.bindTexture(gl.TEXTURE_2D, shared.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function ensureShared() {
  if (shared.failed) return false;
  if (!shared.canvas) {
    const cv = shared.canvas = document.createElement('canvas');
    // If the browser takes the context away (GPU reset, memory pressure), ask
    // for it back and rebuild everything when it returns.
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); shared.ok = false; });
    cv.addEventListener('webglcontextrestored', () => { setupShared(); mounted.forEach(h => h.poke()); });
    shared.gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!shared.gl) { shared.failed = true; return false; }
    setupShared();
  }
  return shared.ok;
}

document.fonts?.load('700 32px "JetBrains Mono"').then(() => {
  atlasCanvas = null;
  if (shared.ok) { loadAtlas(); mounted.forEach(h => h.poke()); }
}).catch(() => {});

export function mount(canvas, makeScene, opts = {}) {
  const scene = makeScene();
  const { cols, rows } = scene;
  const {
    fps = scene.fps || 20,
    fit = 'width',            // 'width': canvas takes the grid's aspect ratio. 'cover': grid fills the canvas, cropped.
    anchor = [0.5, 0.5],      // which part of the grid survives a 'cover' crop
    pointerTarget = canvas,
    radius = 95,              // lens / push reach in CSS px
    still = scene.still ?? 5, // time shown when motion is reduced
  } = opts;
  const n = cols * rows;

  const px = { cols, rows, c: new Uint8ClampedArray(n * 4), still: false };
  const off = new Float32Array(n * 2), vel = new Float32Array(n * 2);
  const cells = new Float32Array(n * 2);
  for (let y = 0, k = 0; y < rows; y++) for (let x = 0; x < cols; x++) { cells[k++] = x; cells[k++] = y; }
  if (fit === 'width') canvas.style.aspectRatio = `${cols} / ${rows}`;
  if (scene.ground) canvas.style.background = scene.ground;

  const ctx = canvas.getContext('2d');
  let bufCell = null, bufOff = null, bufCol = null, gen = -1;
  let W = 0, H = 0, dpr = 1, cell = 1, ox = 0, oy = 0;
  let t = 0, lastSim = -1e9, raf = 0, visible = false, painted = false;
  let pointer = null, energy = false, dirty = true, offDirty = true, colDirty = false;

  // (Re)create this scene's buffers in the shared context.
  function ensureBuffers() {
    if (gen === shared.gen) return;
    const gl = shared.gl;
    const make = (data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
    bufCell = make(cells, gl.STATIC_DRAW);
    bufOff = make(off, gl.DYNAMIC_DRAW);
    bufCol = make(px.c, gl.DYNAMIC_DRAW);
    gen = shared.gen; offDirty = false; colDirty = false; dirty = true;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;   // resizing clears the 2D canvas
    cell = fit === 'cover' ? Math.max(W / cols, H / rows) : W / cols;
    ox = (W - cols * cell) * anchor[0]; oy = fit === 'cover' ? (H - rows * cell) * anchor[1] : 0;
    dirty = true;
  }

  function physics() {
    const hasP = !!pointer && !reduced.matches;
    if (!hasP && !energy) return;
    energy = false;
    const R = radius * dpr, pxp = hasP ? pointer.x * dpr : 0, pyp = hasP ? pointer.y * dpr : 0;
    // Only rows within reach of the pointer can gain energy; the rest just settle.
    for (let y = 0; y < rows; y++) {
      const cy = oy + (y + 0.5) * cell;
      const nearRow = hasP && Math.abs(cy - pyp) < R + 30;
      for (let x = 0, k = y * cols * 2; x < cols; x++, k += 2) {
        if (nearRow) {
          const dx = ox + (x + 0.5) * cell + off[k] - pxp, dy = cy + off[k + 1] - pyp;
          const d2 = dx * dx + dy * dy;
          if (d2 < R * R && d2 > 0.0001) {
            const d = Math.sqrt(d2), f = (1 - d / R) ** 2 * 1.25 * dpr;
            vel[k] += (dx / d) * f; vel[k + 1] += (dy / d) * f;
          }
        }
        if (vel[k] !== 0 || vel[k + 1] !== 0 || off[k] !== 0 || off[k + 1] !== 0) {
          vel[k] = (vel[k] - off[k] * 0.07) * 0.84; vel[k + 1] = (vel[k + 1] - off[k + 1] * 0.07) * 0.84;
          off[k] += vel[k]; off[k + 1] += vel[k + 1];
          if (Math.abs(off[k]) + Math.abs(off[k + 1]) + Math.abs(vel[k]) + Math.abs(vel[k + 1]) < 0.04) {
            off[k] = off[k + 1] = vel[k] = vel[k + 1] = 0;
          } else energy = true;
        }
      }
    }
    offDirty = true;
  }

  function draw(now) {
    if (!W || !H || !ensureShared()) return;
    const gl = shared.gl, sc = shared.canvas, u = shared.u, loc = shared.loc;
    // The shared canvas only ever grows, so scenes of different sizes do not thrash it.
    if (sc.width < W || sc.height < H) { sc.width = Math.max(sc.width, W); sc.height = Math.max(sc.height, H); }
    ensureBuffers();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufCell); gl.vertexAttribPointer(loc.aCell, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufOff);
    if (offDirty) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, off); offDirty = false; }
    gl.vertexAttribPointer(loc.aOff, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufCol);
    if (colDirty) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, px.c); colDirty = false; }
    gl.vertexAttribPointer(loc.aCol, 4, gl.UNSIGNED_BYTE, true, 0, 0);

    gl.viewport(0, 0, W, H); gl.scissor(0, 0, W, H);
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uOrigin, ox, oy); gl.uniform1f(u.uCell, cell);
    gl.uniform1f(u.uMode, mode); gl.uniform1f(u.uTime, now / 1000); gl.uniform1f(u.uCount, GLYPHS.length);
    const lens = pointer && !reduced.matches;
    gl.uniform3f(u.uPtr, lens ? pointer.x * dpr : 0, lens ? pointer.y * dpr : 0, lens ? radius * dpr * 0.62 : 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, n);
    if (gl.isContextLost()) return;   // keep the last good picture on screen

    // GL's origin is bottom-left; the drawn region sits at the bottom of the shared canvas.
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(sc, 0, sc.height - H, W, H, 0, 0, W, H);
    dirty = false; painted = true;
  }

  function sim() {
    px.still = reduced.matches;
    scene.frame(reduced.matches ? still : t, px);
    colDirty = true; dirty = true;
  }

  function tick(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (!W) resize();
    if (now - lastSim >= 1000 / fps - 2 && (!reduced.matches || lastSim < 0)) {
      t += reduced.matches || lastSim < 0 ? 0 : Math.min(100, now - lastSim) / 1000;
      lastSim = now; sim();
    }
    physics();
    if (dirty || energy || pointer || !painted) draw(now);
    if (shared.failed) { canvas.classList.add('no-gl'); return; }
    if (!reduced.matches || energy || !painted) raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };

  const ro = new ResizeObserver(() => { resize(); wake(); });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }, { rootMargin: '120px 0px' });
  io.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', () => { lastSim = -1e9; wake(); });

  const move = e => { const r = canvas.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; wake(); };
  const leave = () => { pointer = null; dirty = true; wake(); };
  pointerTarget.addEventListener('pointermove', move, { passive: true });
  pointerTarget.addEventListener('pointerleave', leave);

  const handle = { poke() { dirty = true; painted = false; wake(); } };
  mounted.add(handle);
  return handle;
}
