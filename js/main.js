import { mount, setMode } from './ascii/engine.js';
import photo from './ascii/scenes/photo.js';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ── Scenes: each canvas names its module; loaded on demand ── */
document.querySelectorAll('canvas[data-scene]').forEach(async cv => {
  const mod = await import(`./ascii/scenes/${cv.dataset.scene}.js`);
  const plate = cv.closest('[data-plate]');
  mount(cv, mod.default, {
    fit: cv.dataset.fit || 'width',
    anchor: (cv.dataset.anchor || '0.5,0.5').split(',').map(Number),
    pointerTarget: plate || cv,
  });
});
document.querySelectorAll('canvas[data-photo]').forEach(cv => mount(cv, () => photo(cv.dataset.photo), { radius: 70 }));

/* ── Render mode: dots or characters ── */
const modeBtns = document.querySelectorAll('[data-mode]');
modeBtns.forEach(b => b.addEventListener('click', () => {
  setMode(b.dataset.mode);
  modeBtns.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
}));

/* ── Reveal on scroll ── */
const seen = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } });
}, { threshold: 0.12 });
document.querySelectorAll('.rv').forEach(el => seen.observe(el));

/* ── Location readout in the header follows the section in view ── */
const where = document.getElementById('where');
const spy = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    const next = e.target.dataset.where;
    if (!next || where.dataset.now === next) return;
    where.dataset.now = next;
    if (reduced.matches) { where.textContent = next; return; }
    // Re-type the label one character at a time.
    let i = 0;
    clearInterval(where._timer);
    where._timer = setInterval(() => {
      where.textContent = next.slice(0, ++i);
      if (i >= next.length) clearInterval(where._timer);
    }, 14);
  });
}, { rootMargin: '-40% 0px -55% 0px' });
document.querySelectorAll('[data-where]').forEach(s => spy.observe(s));

/* ── Local time in Montreux ── */
const clock = document.getElementById('clock');
if (clock) {
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' });
  const tick = () => { clock.textContent = fmt.format(new Date()); };
  tick(); setInterval(tick, 20000);
}

/* ── Switching language keeps your place on the page ── */
const sections = [...document.querySelectorAll('main > section')];
function savePlace() {
  const y = scrollY + 1;
  let i = 0;
  sections.forEach((s, n) => { if (s.offsetTop <= y) i = n; });
  const s = sections[i];
  try { sessionStorage.setItem('place', JSON.stringify([i, (y - s.offsetTop) / s.offsetHeight])); } catch {}
}
try {
  const place = JSON.parse(sessionStorage.getItem('place'));
  sessionStorage.removeItem('place');
  const s = place && sections[place[0]];
  if (s) scrollTo({ top: s.offsetTop + place[1] * s.offsetHeight, behavior: 'instant' });
} catch {}

/* ── Language switch: the thumb is a mass on a spring. Tap, drag or flick it. ── */
const lang = document.querySelector('.lang');
if (lang) {
  const thumb = lang.querySelector('.lang-thumb'), opts = [...lang.querySelectorAll('a')];
  const cur = +lang.dataset.cur, other = opts[1 - cur];
  const PAD = 2, K = 320, C = 21;            // spring stiffness and damping: settles with one small overshoot
  let x = cur, v = 0, goal = cur;             // thumb position, 0 = left option, 1 = right
  let press = 0, pv = 0, pressGoal = 0;       // how squeezed the thumb is, sprung as well
  let drag = null, raf = 0, last = 0, leaving = false, releasedAt = 0;

  const travel = () => (lang.clientWidth - PAD * 2) / 2;
  function paint() {
    const w = travel(), stretch = press * 7 + Math.min(9, Math.abs(v) * 1.6);
    // The thumb stretches towards the middle, so it grows away from whichever wall it rests on.
    const pos = Math.max(-0.25, Math.min(1.25, x));
    thumb.style.left = `${PAD + pos * w - stretch * Math.max(0, Math.min(1, x))}px`;
    thumb.style.width = `${w + stretch}px`;
  }
  function go() {
    if (leaving) return;
    leaving = true; savePlace(); location.href = other.href;
  }
  function step(now) {
    raf = 0;
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016); last = now;
    if (!drag) { v += (-K * (x - goal) - C * v) * dt; x += v * dt; }
    pv += (-420 * (press - pressGoal) - 30 * pv) * dt; press += pv * dt;
    paint();
    const still = !drag && Math.abs(x - goal) < 0.004 && Math.abs(v) < 0.04 && Math.abs(press - pressGoal) < 0.01 && Math.abs(pv) < 0.05;
    if (goal !== cur && !drag && (still || now - releasedAt > 420)) go();
    if (!still) raf = requestAnimationFrame(step);
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const choose = g => {
    if (reduced.matches) { x = goal = g; v = 0; paint(); if (g !== cur) go(); return; }
    if (g === goal && g === cur) v += g ? -2.4 : 2.4;   // tapping the side you are on gives it a nudge
    goal = g; releasedAt = performance.now(); wake();
  };

  lang.addEventListener('pointerdown', e => {
    if (leaving || e.button > 0) return;
    lang.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x0: e.clientX, from: x, moved: false, px: e.clientX, pt: e.timeStamp, target: e.target.closest('a') };
    v = 0; pressGoal = 1; wake();
  });
  lang.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (Math.abs(dx) > 3) drag.moved = true;
    if (!drag.moved) return;
    let raw = drag.from + dx / travel();
    if (raw < 0) raw = raw * 0.28; else if (raw > 1) raw = 1 + (raw - 1) * 0.28;   // rubber band past the ends
    const dt = Math.max(1, e.timeStamp - drag.pt) / 1000;
    v = v * 0.4 + ((e.clientX - drag.px) / travel() / dt) * 0.6;                    // velocity it leaves your finger with
    drag.px = e.clientX; drag.pt = e.timeStamp; x = raw; wake();
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; pressGoal = 0;
    if (e.type === 'pointercancel') { goal = cur; wake(); return; }
    if (d.moved) { v = e.timeStamp - d.pt > 80 ? 0 : Math.max(-14, Math.min(14, v)); choose(x + v * 0.12 > 0.5 ? 1 : 0); }   // a flick carries it across
    else choose(d.target ? opts.indexOf(d.target) : 1 - cur);
  };
  lang.addEventListener('pointerup', release);
  lang.addEventListener('pointercancel', release);
  // Pointer input is handled above; a click with no pointer behind it is the keyboard.
  lang.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0) choose(1 - cur); });
  lang.addEventListener('dragstart', e => e.preventDefault());
  addEventListener('resize', paint);
  addEventListener('pageshow', e => { if (e.persisted) { leaving = false; x = goal = cur; v = 0; paint(); } });
  paint();
}
