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
