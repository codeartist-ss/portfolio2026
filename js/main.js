// ============================================================
// main.js: page behaviour. Works without WebGL; the 3D world
// (world.js + Three.js) is lazy-loaded on top when supported.
// ============================================================

const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------- Calm mode (prefers-reduced-motion + manual toggle) ----------
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
let calm = mqReduce.matches;
try { const saved = localStorage.getItem('sajal-calm'); if (saved !== null) calm = saved === '1'; } catch (e) { /* storage unavailable */ }
const calmBtn = $('#calm-toggle');
let world = null;

function applyCalm() {
  root.classList.toggle('calm', calm);
  calmBtn.setAttribute('aria-pressed', String(calm));
  if (world) world.setCalm(calm);
}
calmBtn.addEventListener('click', () => {
  calm = !calm;
  try { localStorage.setItem('sajal-calm', calm ? '1' : '0'); } catch (e) { /* ignore */ }
  applyCalm();
  toast(calm ? 'Calm mode on: still scenes, no flying.' : 'Calm mode off: let’s drift.');
});
mqReduce.addEventListener?.('change', (e) => { calm = e.matches; applyCalm(); });
applyCalm();

// ---------- Loader ----------
const loader = $('#loader');
const paint = $('#loader-paint');
const pct = $('#loader-pct');
let loadShown = 0;
function setLoad(p) {
  loadShown = Math.max(loadShown, Math.min(1, p));
  const v = Math.round(loadShown * 100);
  paint.style.width = v + '%';
  pct.textContent = v;
}
let loaderDone = false;
function finishLoader() {
  if (loaderDone) return;
  loaderDone = true;
  setLoad(1);
  setTimeout(() => loader.classList.add('is-done'), 250);
}
setLoad(0.08);
document.fonts?.ready.then(() => { setLoad(0.25); measure(); });
setTimeout(finishLoader, 9000); // never trap the content behind the loader

// ---------- Toast ----------
const toastEl = $('#toast');
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 3200);
}

// ---------- Reveal panels ----------
const revealIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } });
}, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
$$('.reveal').forEach((el) => revealIO.observe(el));

// ---------- Stops: map scroll position to a float index the camera follows ----------
const stopEls = $$('[data-stop]');
const stopNames = stopEls.map((el) => el.dataset.stop);
let stopCenters = [];
function measure() {
  const y = window.scrollY;
  stopCenters = stopEls.map((el) => { const r = el.getBoundingClientRect(); return r.top + y + r.height / 2; });
}
function getStopFloat() {
  const c = window.scrollY + window.innerHeight / 2;
  const n = stopCenters.length;
  if (!n) return 0;
  if (c <= stopCenters[0]) return 0;
  for (let i = 0; i < n - 1; i++) {
    const a = stopCenters[i], b = stopCenters[i + 1];
    if (c <= b) return i + (c - a) / Math.max(1, b - a);
  }
  return n - 1;
}
measure();
addEventListener('resize', () => { measure(); world?.resize(); });
addEventListener('load', measure);
if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe(document.body);

// ---------- Nav highlight + experience rail ----------
const navLinks = $$('.topbar__nav a');
const railLinks = $$('#rail a');
const sectionIds = ['about', 'projects', 'experience', 'involvement', 'skills', 'art', 'contact'];
const sectionOf = (name) => {
  if (name === 'about') return 'about';
  if (name.startsWith('p-')) return 'projects';
  if (name.startsWith('x-')) return 'experience';
  if (name === 'involvement' || name === 'awards') return 'involvement';
  if (name === 'skills' || name === 'certs') return 'skills';
  if (name === 'art') return 'art';
  if (name === 'contact') return 'contact';
  return '';
};
let lastNear = -1;
function onFrameUi() {
  const f = getStopFloat();
  const near = Math.round(f);
  if (near !== lastNear) {
    lastNear = near;
    const name = stopNames[near] || '';
    const sec = sectionOf(name);
    navLinks.forEach((a) => a.classList.toggle('is-here', a.getAttribute('href') === '#' + sec && sectionIds.includes(sec)));
    railLinks.forEach((a) => a.classList.toggle('is-here', a.getAttribute('href') === '#' + name));
  }
  requestAnimationFrame(onFrameUi);
}
requestAnimationFrame(onFrameUi);

// ---------- Hover wiring: project exhibits + skill planets ----------
$$('.project').forEach((el) => {
  const name = el.dataset.stop;
  const on = () => world?.setHover(name, true);
  const off = () => world?.setHover(name, false);
  el.addEventListener('pointerenter', on);
  el.addEventListener('pointerleave', off);
  el.addEventListener('focusin', on);
  el.addEventListener('focusout', off);
});
$$('#skill-groups li').forEach((el) => {
  const g = Number(el.dataset.group);
  const on = () => world?.setGroup(g);
  const off = () => world?.setGroup(-1);
  el.addEventListener('pointerenter', on);
  el.addEventListener('pointerleave', off);
  el.addEventListener('focus', on);
  el.addEventListener('blur', off);
});
$('#boing').addEventListener('click', () => {
  if (world) world.boing();
  else toast('Boing! (the 3D trophy is resting on this device)');
});

// ---------- Artwork lightbox ----------
const lb = $('#lightbox');
const lbImg = $('#lightbox-img');
$$('.art__btn').forEach((b) => b.addEventListener('click', () => {
  const img = b.querySelector('img');
  lbImg.src = b.dataset.full; lbImg.alt = img.alt;
  if (lb.showModal) lb.showModal(); else window.open(b.dataset.full, '_blank');
}));
$('#lightbox-close').addEventListener('click', () => lb.close());
lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });

// ---------- Easter egg: type "codeartist" (or tap the handle 5 times) ----------
const SECRET = 'codeartist';
let typed = '';
let source = false;
function toggleSource() {
  source = !source;
  root.classList.toggle('source-mode', source);
  world?.setSource(source);
  toast(source ? 'source mode: the world, unpainted. Type it again to repaint.' : 'Repainted. Welcome back to the daydream.');
}
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
  typed = (typed + e.key.toLowerCase()).slice(-SECRET.length);
  if (typed === SECRET) { typed = ''; toggleSource(); }
});
let taps = [];
$('#handle').addEventListener('click', () => {
  const t = performance.now();
  taps = taps.filter((x) => t - x < 2500);
  taps.push(t);
  if (taps.length >= 5) { taps = []; toggleSource(); }
});

// ---------- Boot the 3D world ----------
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

async function boot() {
  if (!hasWebGL()) {
    root.classList.add('no-webgl');
    finishLoader();
    return;
  }
  try {
    setLoad(0.35);
    const mod = await import('./world.js');
    setLoad(0.5);
    world = await mod.createWorld({
      canvas: $('#world'),
      stopNames,
      getStopFloat,
      calm,
      onProgress: (p) => setLoad(0.5 + p * 0.5),
    });
    if (source) world.setSource(true);
    root.classList.add('world-ready');
  } catch (err) {
    console.warn('3D world unavailable, showing the flat version.', err);
    root.classList.add('no-webgl');
  }
  finishLoader();
}
boot();
