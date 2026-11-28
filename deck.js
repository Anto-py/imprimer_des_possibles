/* ==========================================================================
   Imprimer des possibles · mécanique de la présentation
   Navigation au clavier, au toucher et à la souris ; apparitions pas à pas en
   plein écran ; transitions par couches et par iris ; chapitres, compteur et
   télémétrie.
   ========================================================================== */
(function () {
  'use strict';
  document.documentElement.lang = 'fr';

  const deck = document.getElementById('deck');
  const stage = document.getElementById('stage');
  const frame = document.getElementById('stage-frame');
  const slides = Array.from(frame.querySelectorAll('.slide'));
  const total = slides.length;
  const counter = document.getElementById('counter');
  const progress = document.getElementById('progress');
  const ticks = document.getElementById('progress-ticks');
  const nozzle = document.getElementById('progress-nozzle');
  const telemetry = document.getElementById('telemetry');
  const chapterNav = document.getElementById('chapter-nav');
  const chapterLinks = Array.from(chapterNav.querySelectorAll('.chapter-link'));
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnFull = document.getElementById('btn-fullscreen');
  const printLine = document.getElementById('print-line');
  const irisRing = document.getElementById('iris-ring');
  const launch = document.getElementById('launch-pilot');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const Scenes = window.Scenes || { mountAll() {}, resize() {}, enter() {}, leave() {}, build() {} };

  const W = 1600, H = 900;
  const DURATION = { layers: 900, iris: 1100, back: 380, none: 0 };
  let index = 0, scale = 1, pseudo = false, timer = 0, sceneTimer = 0;
  const builds = new Map();
  const visited = new Set();

  function pad(n) { return String(n).padStart(2, '0'); }

  /* ---- Échelle du cadre ---- */
  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    scale = Math.min(w / W, h / H);
    const x = (w - W * scale) / 2, y = (h - H * scale) / 2;
    frame.style.transform = 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) scale(' + scale.toFixed(5) + ')';
    clearTimeout(sceneTimer);
    sceneTimer = setTimeout(() => Scenes.resize(scale), 140);
  }

  /* ---- Apparitions pas à pas ---- */
  function buildsOn() { return Boolean(document.fullscreenElement) || pseudo; }
  function stepsOf(slide) {
    const values = Array.from(slide.querySelectorAll('[data-build]')).map((el) => Number(el.dataset.build));
    return Array.from(new Set(values)).sort((a, b) => a - b);
  }
  function setBuilds(slide, count, animateNew) {
    const steps = stepsOf(slide);
    const on = buildsOn();
    slide.querySelectorAll('[data-build]').forEach((el) => {
      const shown = !on || steps.indexOf(Number(el.dataset.build)) < count;
      const was = el.classList.contains('built');
      el.classList.toggle('built', shown);
      if (on && animateNew && shown && !was && !reduceMotion.matches) {
        el.classList.remove('just-built');
        void el.offsetWidth;
        el.classList.add('just-built');
        setTimeout(() => el.classList.remove('just-built'), 700);
      }
    });
    builds.set(slide, on ? count : steps.length);
    deck.classList.toggle('builds-on', on);
  }

  /* ---- Navigation ---- */
  function next() {
    const slide = slides[index];
    if (buildsOn()) {
      const steps = stepsOf(slide), done = builds.get(slide) || 0;
      if (done < steps.length) { setBuilds(slide, done + 1, true); return; }
    }
    if (index < total - 1) go(index + 1);
  }
  function prev() {
    const slide = slides[index];
    if (buildsOn()) {
      const done = builds.get(slide) || 0;
      if (done > 0) { setBuilds(slide, done - 1, false); return; }
    }
    if (index > 0) go(index - 1, { back: true });
  }
  function finish() {
    clearTimeout(timer);
    timer = 0;
    frame.removeAttribute('data-transition');
    printLine.style.removeProperty('opacity');
    irisRing.style.removeProperty('opacity');
    slides.forEach((s, i) => {
      s.classList.remove('entering');
      if (i !== index && s.classList.contains('active')) {
        s.classList.remove('active');
        Scenes.leave(s);
      }
    });
  }
  function go(target, opts) {
    const o = opts || {};
    const to = Math.max(0, Math.min(total - 1, target));
    if (to === index && !o.force) return;
    finish();
    const from = slides[index], dest = slides[to];
    const back = Boolean(o.back) || to < index;
    let type = o.transition || (back ? 'back' : (dest.dataset.transition || 'layers'));
    if (reduceMotion.matches || o.instant || from === dest) type = 'none';
    setBuilds(dest, back ? stepsOf(dest).length : 0, false);
    index = to;
    slides.forEach((s) => { s.inert = s !== dest; });
    dest.classList.add('active');
    if (type !== 'none') {
      dest.classList.add('entering');
      void frame.offsetWidth;
      frame.dataset.transition = type;
      timer = setTimeout(finish, DURATION[type] + 40);
    } else {
      finish();
    }
    Scenes.enter(dest, { delay: type === 'none' ? 0 : Math.round(DURATION[type] * 0.55) });
    visited.add(dest.dataset.chapter);
    updateChrome();
    try { history.replaceState(null, '', '#/' + (index + 1)); } catch (err) { /* cadre sans historique */ }
  }

  /* ---- Pupitre : compteur, progression, chapitres, télémétrie ---- */
  function updateChrome() {
    const n = index + 1;
    counter.textContent = pad(n) + ' / ' + pad(total);
    progress.setAttribute('aria-valuenow', String(n));
    progress.setAttribute('aria-valuetext', 'Diapositive ' + n + ' sur ' + total);
    Array.from(ticks.children).forEach((t, i) => {
      t.classList.toggle('is-done', i < index);
      t.classList.toggle('is-now', i === index);
    });
    nozzle.style.left = (((index + 0.5) / total) * 100).toFixed(3) + '%';
    const z = (n * 0.2).toFixed(2).replace('.', ',');
    telemetry.textContent = n === total
      ? 'Terminé · ' + total + ' couches · ' + (total * 0.2).toFixed(1).replace('.', ',') + ' mm'
      : 'Couche ' + pad(n) + '/' + total + ' · Z ' + z + ' mm · buse 220 °C';
    const chapter = slides[index].dataset.chapter;
    chapterLinks.forEach((b) => {
      const c = b.dataset.chapterTarget;
      b.classList.toggle('is-current', c === chapter);
      b.classList.toggle('is-visited', visited.has(c) && c !== chapter);
      if (c === chapter) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }

  /* ---- Plein écran et mode présentation ---- */
  function onPresentChange() {
    const on = buildsOn();
    btnFull.setAttribute('aria-pressed', String(on));
    deck.classList.toggle('is-presenting', on);
    setBuilds(slides[index], on ? 0 : stepsOf(slides[index]).length, false);
  }
  function setPseudo(on) { pseudo = on; onPresentChange(); }
  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (pseudo) { setPseudo(false); return; }
    if (!deck.requestFullscreen) { setPseudo(true); return; }
    deck.requestFullscreen().catch(() => setPseudo(true));
  }
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) pseudo = false;
    onPresentChange();
    fit();
  });

  /* ---- Clavier ---- */
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    const typing = t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]');
    if (typing) {
      if (e.key === 'Escape') t.blur();
      return;
    }
    const onControl = t && t.closest && t.closest('button, a');
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': e.preventDefault(); next(); break;
      case 'ArrowLeft': case 'PageUp': e.preventDefault(); prev(); break;
      case ' ': case 'Spacebar':
        if (onControl) return;
        e.preventDefault();
        if (e.shiftKey) prev(); else next();
        break;
      case 'Home': e.preventDefault(); go(0); break;
      case 'End': e.preventDefault(); go(total - 1); break;
      case 'f': case 'F': e.preventDefault(); toggleFullscreen(); break;
      case 'Escape':
        if (pseudo) { e.preventDefault(); setPseudo(false); }
        break;
      default: break;
    }
  });

  /* ---- Souris et toucher ---- */
  function bind(btn, fn) {
    btn.addEventListener('click', (e) => { fn(); if (e.detail > 0) btn.blur(); });
  }
  bind(btnPrev, prev);
  bind(btnNext, next);
  bind(btnFull, toggleFullscreen);
  chapterLinks.forEach((b) => bind(b, () => {
    const i = slides.findIndex((s) => s.dataset.chapter === b.dataset.chapterTarget);
    if (i >= 0) go(i);
  }));
  if (launch) {
    launch.addEventListener('click', (e) => {
      if (launch.classList.contains('is-launching')) return;
      const after = slides.indexOf(launch.closest('.slide')) + 1;
      if (e.detail > 0) launch.blur();
      if (reduceMotion.matches) { go(after); return; }
      launch.classList.add('is-launching');
      setTimeout(() => { launch.classList.remove('is-launching'); go(after); }, 1450);
    });
  }
  let touchX = null, touchY = null;
  stage.addEventListener('touchstart', (e) => {
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, button, a')) { touchX = null; return; }
    touchX = e.changedTouches[0].clientX;
    touchY = e.changedTouches[0].clientY;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) { if (dx < 0) next(); else prev(); }
  }, { passive: true });

  /* ---- Adresse stable ---- */
  function fromHash() {
    const m = /^#\/(\d+)$/.exec(window.location.hash || '');
    if (!m) return null;
    const n = Number(m[1]);
    return n >= 1 && n <= total ? n - 1 : null;
  }
  window.addEventListener('hashchange', () => {
    const i = fromHash();
    if (i !== null && i !== index) go(i);
  });

  /* ---- Démarrage ---- */
  for (let i = 0; i < total; i++) ticks.appendChild(document.createElement('span'));
  slides.forEach((s) => {
    s.setAttribute('role', 'group');
    s.setAttribute('aria-roledescription', 'diapositive');
  });
  fit();
  Scenes.mountAll(slides);
  Scenes.resize(scale);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(stage);
  window.addEventListener('resize', fit);
  const start = fromHash();
  index = start === null ? 0 : start;
  slides.forEach((s, i) => { s.inert = i !== index; });
  setBuilds(slides[index], stepsOf(slides[index]).length, false);
  slides[index].classList.add('active');
  visited.add(slides[index].dataset.chapter);
  updateChrome();
  Scenes.enter(slides[index], { delay: 250 });
})();
